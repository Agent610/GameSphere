import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import apiRequest from "../../utils/api.js";
import "./GameDetail.css";

function GameDetail() {
  const { gameId } = useParams();
  const [game, setGame] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("next");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    async function fetchGame() {
      try {
        const data = await apiRequest(`/api/games/${gameId}`);
        setGame(data.game);
      } catch (error) {
        console.error("Failed to load game:", error);
        setError("Unable to load game. Try again later.");
      } finally {
        setIsLoading(false);
      }
    }

    fetchGame();
  }, [gameId]);

  async function handleAddToLibrary() {
    try {
      await apiRequest("/api/me/games", {
        method: "POST",
        body: JSON.stringify({ gameId, status }),
      });

      setFeedback(
        `Added to ${
          status === "next"
            ? "Next to Play"
            : status === "playing"
              ? "Playing"
              : "Completed"
        }`,
      );
    } catch (error) {
      setFeedback(
        error.code === "CONFLICT" ? "Already in your library" : error.message,
      );
    }
  }

  async function handleAddToWishlist() {
    try {
      await apiRequest("/api/me/wishlist", {
        method: "POST",
        body: JSON.stringify({ gameId }),
      });

      setFeedback("Added to wishlist");
    } catch (error) {
      setFeedback(
        error.code === "CONFLICT" ? "Already in your library" : error.message,
      );
    }
  }

  if (isLoading) {
    return <p>Loading game details...</p>;
  }

  if (error) {
    return <p role="alert">{error}</p>;
  }

  if (!game) {
    return <p>Game not found.</p>;
  }

  return (
    <main className="game-detail">
      <Link to="/games" className="game-detail-back">
        ← Back to Games
      </Link>
      <h1>{game.title}</h1>

      {game.coverUrl && (
        <img
          className="game-detail-cover"
          src={game.coverUrl}
          alt={`${game.title} cover`}
        />
      )}

      <section className="game-detail-info">
        <h2>About this game</h2>
        <p>{game.description || "No Description available."}</p>
        <p>
          <strong>Release Date:</strong>
          {""}
          {game.releaseDate
            ? new Date(game.releaseDate).toLocaleDateString()
            : "Unknown"}
        </p>
        <p>
          <strong>Rating:</strong>
          {""}
          {game.totalRating ?? "Not rated"}
        </p>
        <p>
          <strong>Rating Count:</strong>
          {""}
          {game.totalRatingCount ?? 0}
        </p>
        {game.igdbUrl && (
          <p>
            <a href={game.igdbUrl} target="_blank" rel="noreferrer">
              View on IGDB
            </a>
          </p>
        )}
        <div className="game-detail-actions">
          <h2>Add to your collection</h2>

          <select
            aria-label="Choose library status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="next">Next to Play</option>
            <option value="playing">Playing</option>
            <option value="completed">Completed</option>
          </select>

          <button type="button" onClick={handleAddToLibrary}>
            Add to Library
          </button>
          <button type="button" onClick={handleAddToWishlist}>
            Add to Wishlist
          </button>

          {feedback && <p role="status">{feedback}</p>}
        </div>
      </section>
    </main>
  );
}

export default GameDetail;
