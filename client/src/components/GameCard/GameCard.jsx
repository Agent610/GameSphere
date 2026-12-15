import { useState } from "react";
import "./GameCard.css";
import { Link } from "react-router-dom";

function GameCard({ game, feedback, onAddToLibrary, onAddToWishlist }) {
  const [status, setStatus] = useState("next");
  const [coverFailed, setCoverFailed] = useState(false);

  const showCover = game.coverUrl && !coverFailed;

  return (
    <article className="game-card">
      {showCover ? (
        <img
          className="game-card-cover"
          src={game.coverUrl}
          alt={`${game.title} cover`}
          loading="lazy"
          onError={() => setCoverFailed(true)}
        />
      ) : (
        <div className="game-card-placeholder" aria-hidden="true">
          No cover
        </div>
      )}

      <div className="game-card-body">
        <h3 className="game-card-title">
          <Link to={`/games/${game._id}`}>{game.title}</Link>
        </h3>

        {game.platforms?.length > 0 && (
          <p className="game-card-detail">{game.platforms.join(", ")}</p>
        )}

        {game.genres?.length > 0 && (
          <p className="game-card-detail">{game.genres.join(", ")}</p>
        )}

        <div className="game-card-actions">
          <div className="game-card-library">
            <select
              aria-label={`Library status for ${game.title}`}
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="next">Next to Play</option>
              <option value="playing">Playing</option>
              <option value="completed">Completed</option>
            </select>

            <button
              type="button"
              className="game-card-button"
              onClick={() => onAddToLibrary(game._id, status)}
            >
              Add to library
            </button>
          </div>

          <button
            type="button"
            className="game-card-button game-card-button-secondary"
            onClick={() => onAddToWishlist(game._id)}
          >
            Add to wishlist
          </button>
        </div>

        {feedback && (
          <p className="game-card-feedback" role="status">
            {feedback}
          </p>
        )}
      </div>
    </article>
  );
}

export default GameCard;
