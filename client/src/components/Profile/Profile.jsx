import { useEffect, useState } from "react";
import apiRequest from "../../utils/api.js";
import "./Profile.css";

function Profile({ user }) {
  const [library, setLibrary] = useState([]);

  const completedGames = library.filter(
    (entry) => entry.status === "completed",
  );

  const playingGames = library.filter((entry) => entry.status === "playing");

  const nextToPlayGames = library.filter((entry) => entry.status === "next");

  async function handleStatusChange(entryId, newStatus) {
    try {
      await apiRequest(`/api/me/games/${entryId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus }),
      });

      const data = await apiRequest("/api/me/games");
      setLibrary(data.games);
    } catch (error) {
      console.error("Failed to update game status:", error);
    }
  }

  async function handleRemoveGame(entryId) {
    try {
      await apiRequest(`/api/me/games/${entryId}`, {
        method: "DELETE",
      });

      setLibrary((currentLibrary) =>
        currentLibrary.filter((entry) => entry._id !== entryId),
      );
    } catch (error) {
      console.error("Failed to remove game:", error);
    }
  }

  useEffect(() => {
    async function fetchLibrary() {
      try {
        const data = await apiRequest("/api/me/games");
        setLibrary(data.games);
      } catch (error) {
        console.error("Failed to load game library:", error);
      }
    }

    fetchLibrary();
  }, []);

  return (
    <section className="profile">
      <h1>My Profile</h1>

      <div className="profile-info">
        <div className="profile-info-item">
          <h2>Name</h2>
          <p>
            {user.firstName} {user.lastName}
          </p>
        </div>

        <div className="profile-info-item">
          <h2>Username</h2>
          <p>{user.username}</p>
        </div>

        <div className="profile-info-item">
          <h2>Platform</h2>
          <p>{user.platform}</p>
        </div>
      </div>

      <div className="profile-library">
        <h2>My Game Library</h2>
        <div className="library-group">
          <h3>Completed</h3>
          {completedGames.length > 0 ? (
            completedGames.map((entry) => (
              <div key={entry._id} className="library-game">
                <p key={entry._id}>{entry.game.title}</p>

                <select
                  value={entry.status}
                  onChange={(event) =>
                    handleStatusChange(entry._id, event.target.value)
                  }
                >
                  <option value="next">"Next to Play</option>
                  <option value="playing">Playing</option>
                  <option value="completed">Completed</option>
                </select>
                <button onClick={() => handleRemoveGame(entry._id)}>
                  Remove
                </button>
              </div>
            ))
          ) : (
            <p>No completed games yet, play some games !</p>
          )}
        </div>

        <div className="library-group">
          <h3>Playing</h3>
          {playingGames.length > 0 ? (
            playingGames.map((entry) => (
              <div key={entry._id} className="library-game">
                <p>{entry.game.title}</p>

                <select
                  value={entry.status}
                  onChange={(event) =>
                    handleStatusChange(entry._id, event.target.value)
                  }
                >
                  <option value="next">Next to Play</option>
                  <option value="playing">Playing</option>
                  <option value="completed">Completed</option>
                </select>

                <button onClick={() => handleRemoveGame(entry._id)}>
                  Remove
                </button>
              </div>
            ))
          ) : (
            <p>No games currently being played.</p>
          )}
        </div>

        <div className="library-group">
          <h3>Next to Play</h3>
          {nextToPlayGames.length > 0 ? (
            nextToPlayGames.map((entry) => (
              <div key={entry._id} className="library-game">
                <p>{entry.game.title}</p>

                <select
                  value={entry.status}
                  onChange={(event) =>
                    handleStatusChange(entry._id, event.target.value)
                  }
                >
                  <option value="next">Next to Play</option>
                  <option value="playing">Playing</option>
                  <option value="completed">Completed</option>
                </select>

                <button onClick={() => handleRemoveGame(entry._id)}>
                  Remove
                </button>
              </div>
            ))
          ) : (
            <p>No games in your upcoming list.</p>
          )}
        </div>
      </div>
    </section>
  );
}

export default Profile;
