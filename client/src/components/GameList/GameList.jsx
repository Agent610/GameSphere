import { useEffect, useState } from "react";
import apiRequest from "../../utils/api.js";
import GameCard from "../GameCard/GameCard.jsx";
import "./GameList.css";

const PLATFORMS = ["PlayStation", "Xbox", "Nintendo", "PC", "Mobile"];
const PAGE_LIMIT = 20;

const STATUS_LABELS = {
  next: "Next to Play",
  playing: "Playing",
  completed: "Completed",
};

function GameList() {
  const [games, setGames] = useState([]);
  const [total, setTotal] = useState(0);
  const [searchText, setSearchText] = useState("");
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState("");
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState({});

  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));

  useEffect(() => {
    // Ignores a response that arrives after a newer search has started, so
    // the list never shows results for an old query.
    let ignore = false;

    async function fetchGames() {
      const params = new URLSearchParams({ page, limit: PAGE_LIMIT });

      if (query) {
        params.set("q", query);
      }

      if (platform) {
        params.set("platform", platform);
      }

      try {
        const data = await apiRequest(`/api/games?${params}`);

        if (!ignore) {
          setGames(data.games);
          setTotal(data.pagination.total);
          setError("");
        }
      } catch (error) {
        if (!ignore) {
          setError(error.message);
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }

    fetchGames();

    return () => {
      ignore = true;
    };
  }, [query, platform, page]);

  function handleSearch(event) {
    event.preventDefault();

    setQuery(searchText.trim());
    setPage(1);
    setIsLoading(true);
  }

  function handlePlatformChange(event) {
    setPlatform(event.target.value);
    setPage(1);
    setIsLoading(true);
  }

  function handlePageChange(newPage) {
    setPage(newPage);
    setIsLoading(true);
  }

  function showFeedback(gameId, message) {
    setFeedback((currentFeedback) => ({
      ...currentFeedback,
      [gameId]: message,
    }));
  }

  async function handleAddToLibrary(gameId, status) {
    try {
      await apiRequest("/api/me/games", {
        method: "POST",
        body: JSON.stringify({ gameId, status }),
      });

      showFeedback(gameId, `Added to ${STATUS_LABELS[status]}`);
    } catch (error) {
      showFeedback(
        gameId,
        error.code === "CONFLICT" ? "Already in your library" : error.message,
      );
    }
  }

  async function handleAddToWishlist(gameId) {
    try {
      await apiRequest("/api/me/wishlist", {
        method: "POST",
        body: JSON.stringify({ gameId }),
      });

      showFeedback(gameId, "Added to wishlist");
    } catch (error) {
      showFeedback(
        gameId,
        error.code === "CONFLICT" ? "Already in your wishlist" : error.message,
      );
    }
  }

  return (
    <main className="game-list">
      <h1>Games</h1>

      <form className="game-list-filters" onSubmit={handleSearch}>
        <input
          type="search"
          aria-label="Search games"
          placeholder="Search games"
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
        />

        <select
          aria-label="Filter by platform"
          value={platform}
          onChange={handlePlatformChange}
        >
          <option value="">All platforms</option>
          {PLATFORMS.map((platformName) => (
            <option key={platformName} value={platformName}>
              {platformName}
            </option>
          ))}
        </select>

        <button type="submit">Search</button>
      </form>

      {isLoading && <p className="game-list-status">Loading games...</p>}

      {!isLoading && error && (
        <p className="game-list-status" role="alert">
          {error}
        </p>
      )}

      {!isLoading && !error && games.length === 0 && (
        <p className="game-list-status">No games match your search.</p>
      )}

      {!isLoading && !error && games.length > 0 && (
        <>
          <div className="game-list-grid">
            {games.map((game) => (
              <GameCard
                key={game._id}
                game={game}
                feedback={feedback[game._id]}
                onAddToLibrary={handleAddToLibrary}
                onAddToWishlist={handleAddToWishlist}
              />
            ))}
          </div>

          <nav className="game-list-pagination" aria-label="Pages">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => handlePageChange(page - 1)}
            >
              Previous
            </button>

            <span>
              Page {page} of {totalPages}
            </span>

            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => handlePageChange(page + 1)}
            >
              Next
            </button>
          </nav>
        </>
      )}
    </main>
  );
}

export default GameList;
