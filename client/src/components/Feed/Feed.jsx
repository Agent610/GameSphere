import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import apiRequest from "../../utils/api.js";
import PostCard from "../PostCard/PostCard.jsx";
import "./Feed.css";

const MAX_POST_LENGTH = 2000;

function Feed({ user }) {
  const [posts, setPosts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [newContent, setNewContent] = useState("");
  const [isPosting, setIsPosting] = useState(false);
  const [postError, setPostError] = useState("");

  const [gameSearch, setGameSearch] = useState("");
  const [games, setGames] = useState([]);
  const [selectedGame, setSelectedGame] = useState(null);
  const [isSearchingGames, setIsSearchingGames] = useState(false);

  const trimmedLength = newContent.trim().length;

  const canPost =
    trimmedLength > 0 && trimmedLength <= MAX_POST_LENGTH && !isPosting;

  useEffect(() => {
    if (!gameSearch.trim()) {
      setGames([]);
      return;
    }

    const timeoutId = setTimeout(async () => {
      setIsSearchingGames(true);

      try {
        const data = await apiRequest(
          `/api/games?=${encodeURIComponent(gameSearch.trim())}`,
        );

        setGames(data.games || []);
      } catch (error) {
        console.error("Failed to search games:", error);
        setGames([]);
      } finally {
        setIsSearchingGames(false);
      }
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [gameSearch]);

  useEffect(() => {
    async function fetchFeed() {
      try {
        const data = await apiRequest("/api/posts/feed");
        setPosts(data.posts);
      } catch (error) {
        setError(error.message);
      } finally {
        setIsLoading(false);
      }
    }

    fetchFeed();
  }, []);

  async function handleCreatePost(event) {
    event.preventDefault();

    setIsPosting(true);
    setPostError("");

    try {
      const data = await apiRequest("/api/posts", {
        method: "POST",
        body: JSON.stringify({
          content: newContent.trim(),
          gameId: selectedGame?._id || null,
        }),
      });

      // The newest post goes first, matching the feed's newest-first order.
      setPosts((currentPosts) => [data.post, ...currentPosts]);
      setNewContent("");
      setSelectedGame(null);
      setGameSearch("");
      setGames([]);
    } catch (error) {
      setPostError(error.message);
    } finally {
      setIsPosting(false);
    }
  }

  // PostCard catches the error from these two and shows it on the card.
  async function handleUpdatePost(postId, content, gameId) {
    const data = await apiRequest(`/api/posts/${postId}`, {
      method: "PATCH",
      body: JSON.stringify({ content, gameId }),
    });

    setPosts((currentPosts) =>
      currentPosts.map((post) => (post._id === postId ? data.post : post)),
    );
  }

  async function handleDeletePost(postId) {
    await apiRequest(`/api/posts/${postId}`, {
      method: "DELETE",
    });

    setPosts((currentPosts) =>
      currentPosts.filter((post) => post._id !== postId),
    );
  }

  return (
    <main className="feed">
      <h1>Welcome back, {user.firstName}!</h1>

      <form className="feed-new-post" onSubmit={handleCreatePost}>
        <label htmlFor="new-post">Share what you're playing</label>
        <textarea
          id="new-post"
          placeholder="What are you playing today?"
          value={newContent}
          onChange={(event) => setNewContent(event.target.value)}
          rows={3}
        />

        <div className="feed-game-picker">
          <label htmlFor="game-search">Include a game (optional)</label>

          <input
            id="game-search"
            type="text"
            placeholder="Search games...."
            value={gameSearch}
            onChange={(event) => {
              setGameSearch(event.target.value);
              setSelectedGame(null);
            }}
          />

          {isSearchingGames && <p>Please Wait, Searching for games ....</p>}

          {games.length > 0 && !selectedGame && (
            <ul>
              {games.map((game) => (
                <li key={game._id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedGame(game);
                      setGameSearch(game.title);
                      setGames([]);
                    }}
                  >
                    {game.title}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {selectedGame && (
            <p>
              Selected game: <strong>{selectedGame.title}</strong>
              <button
                type="button"
                onClick={() => {
                  setSelectedGame(null);
                  setGameSearch("");
                }}
              >
                Remove game
              </button>
            </p>
          )}
        </div>

        <div className="feed-new-post-footer">
          <span
            className={
              trimmedLength > MAX_POST_LENGTH
                ? "feed-count feed-count-over"
                : "feed-count"
            }
          >
            {trimmedLength} / {MAX_POST_LENGTH}
          </span>

          <button type="submit" disabled={!canPost}>
            {isPosting ? "Posting..." : "Post"}
          </button>
        </div>

        {postError && (
          <p className="feed-error" role="alert">
            {postError}
          </p>
        )}
      </form>

      {isLoading && <p className="feed-status">Loading your feed...</p>}

      {!isLoading && error && (
        <p className="feed-status" role="alert">
          {error}
        </p>
      )}

      {!isLoading && !error && posts.length === 0 && (
        <div className="feed-empty">
          <h2>Your feed is empty</h2>
          <p>
            Share your first post above, or follow other players to see what
            they're playing. Start by browsing the{" "}
            <Link to="/games">game catalog</Link>.
          </p>
        </div>
      )}

      {!isLoading && !error && posts.length > 0 && (
        <div className="feed-posts">
          {posts.map((post) => (
            <PostCard
              key={post._id}
              post={post}
              isOwner={post.author._id === user._id}
              onUpdate={handleUpdatePost}
              onDelete={handleDeletePost}
            />
          ))}
        </div>
      )}
    </main>
  );
}

export default Feed;
