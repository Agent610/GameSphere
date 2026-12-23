import { useEffect, useState } from "react";
import apiRequest from "../../utils/api.js";
import "./Profile.css";

function Profile({ user, onUserUpdate }) {
  const [library, setLibrary] = useState([]);
  const [wishlist, setWishlist] = useState([]);
  const [isLoadingLibrary, setIsLoadingLibrary] = useState(true);
  const [isLoadingWishlist, setIsLoadingWishlist] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState("");
  const [profileError, setProfileError] = useState("");
  const [libraryError, setLibraryError] = useState("");
  const [wishlistError, setWishlistError] = useState("");

  const [profileForm, setProfileForm] = useState({
    firstName: user.firstName,
    lastName: user.lastName,
    platform: user.platform,
    username: user.username,
  });

  const completedGames = library.filter(
    (entry) => entry.status === "completed",
  );

  const playingGames = library.filter((entry) => entry.status === "playing");

  const nextToPlayGames = library.filter((entry) => entry.status === "next");

  async function handleStatusChange(entryId, newStatus) {
    setLibraryError("");

    try {
      await apiRequest(`/api/me/games/${entryId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus }),
      });

      const data = await apiRequest("/api/me/games");
      setLibrary(data.games);
    } catch (error) {
      setLibraryError(error.message || "Failed to update game status.");
    }
  }

  async function handleLibraryUpdate(entryId, updates) {
    setLibraryError("");

    try {
      const data = await apiRequest(`/api/me/games/${entryId}`, {
        method: "PATCH",
        body: JSON.stringify(updates),
      });

      setLibrary((currentLibrary) =>
        currentLibrary.map((entry) =>
          entry._id === entryId ? data.entry : entry,
        ),
      );
    } catch (error) {
      setLibraryError(error.message || "Failed to update library entry.");
    }
  }

  async function handleRemoveGame(entryId) {
    setLibraryError("");

    try {
      await apiRequest(`/api/me/games/${entryId}`, {
        method: "DELETE",
      });

      setLibrary((currentLibrary) =>
        currentLibrary.filter((entry) => entry._id !== entryId),
      );
    } catch (error) {
      setLibraryError(error.message || "Failed to remove game.");
    }
  }

  async function handleRemoveWishlistItem(itemId) {
    setWishlistError("");

    try {
      await apiRequest(`/api/me/wishlist/${itemId}`, {
        method: "DELETE",
      });

      setWishlist((currentWishlist) =>
        currentWishlist.filter((item) => item._id !== itemId),
      );
    } catch (error) {
      setWishlistError(error.message || "Failed to remove wishlist item.");
    }
  }

  async function handleProfileUpdate(event) {
    event.preventDefault();

    setProfileSuccess("");
    setProfileError("");

    try {
      const data = await apiRequest("/api/users/me", {
        method: "PATCH",
        body: JSON.stringify(profileForm),
      });

      onUserUpdate(data.user);

      setProfileSuccess("Profile updated successfully!");
      setIsEditing(false);
    } catch (error) {
      setProfileError(error.message || "Failed to update profile.");
    }
  }

  function handleProfileChange(event) {
    const { name, value } = event.target;

    setProfileForm((currentForm) => ({
      ...currentForm,
      [name]: value,
    }));
  }

  useEffect(() => {
    async function fetchLibrary() {
      try {
        const data = await apiRequest("/api/me/games");
        setLibrary(data.games);
      } catch (error) {
        setLibraryError(error.message || "Failed to load game library.");
      } finally {
        setIsLoadingLibrary(false);
      }
    }

    async function fetchWishList() {
      try {
        const data = await apiRequest("/api/me/wishlist");
        setWishlist(data.items);
      } catch (error) {
        setWishlistError(error.message || "Failed to load wishlist.");
      } finally {
        setIsLoadingWishlist(false);
      }
    }

    fetchLibrary();
    fetchWishList();
  }, []);

  return (
    <section className="profile">
      <h1>My Profile</h1>
      {profileSuccess && (
        <p className="profile-success" role="status">
          {profileSuccess}
        </p>
      )}

      <div className="profile-info">
        <div className="profile-info-item">
          <h2>Name</h2>
          <p>
            {profileForm.firstName} {profileForm.lastName}
          </p>
        </div>

        <div className="profile-info-item">
          <h2>Username</h2>
          <p>{profileForm.username}</p>
        </div>

        <div className="profile-info-item">
          <h2>Platform</h2>
          <p>{profileForm.platform}</p>
        </div>
      </div>

      <div className="profile-edit">
        <button onClick={() => setIsEditing(true)}>Edit Profile</button>

        {isEditing && (
          <div className="profile-modal-overlay">
            <div className="profile-modal">
              <h2>Edit Profile</h2>
              {profileError && (
                <p className="profile-error" role="alert">
                  {profileError}
                </p>
              )}

              <form onSubmit={handleProfileUpdate}>
                <label>
                  First Name
                  <input
                    type="text"
                    name="firstName"
                    value={profileForm.firstName}
                    onChange={handleProfileChange}
                  />
                </label>

                <label>
                  Last Name
                  <input
                    type="text"
                    name="lastName"
                    value={profileForm.lastName}
                    onChange={handleProfileChange}
                  />
                </label>

                <label>
                  Platform
                  <input
                    type="text"
                    name="platform"
                    value={profileForm.platform}
                    onChange={handleProfileChange}
                  />
                </label>

                <label>
                  Username
                  <input
                    type="text"
                    name="username"
                    value={profileForm.username}
                    onChange={handleProfileChange}
                  />
                </label>

                <button type="submit">Save Changes</button>
                <button type="button" onClick={() => setIsEditing(false)}>
                  Cancel
                </button>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* --Completed */}
      <div className="profile-library">
        <h2>My Game Library</h2>
        {libraryError && (
          <p className="profile-error" role="alert">
            {libraryError}
          </p>
        )}

        <div className="library-summary">
          <div>
            <strong>{completedGames.length}</strong>
            <span>Completed</span>
          </div>

          <div>
            <strong>{playingGames.length}</strong>
            <span>Playing</span>
          </div>

          <div>
            <strong>{nextToPlayGames.length}</strong>
            <span>Next to Play</span>
          </div>
        </div>

        {isLoadingLibrary ? (
          <p>Loading your library...</p>
        ) : (
          <>
            <div className="library-group">
              <h3>Completed</h3>
              {completedGames.length > 0 ? (
                completedGames.map((entry) => (
                  <div key={entry._id} className="library-game">
                    {entry.game.coverUrl && (
                      <img
                        className="library-game-cover"
                        src={entry.game.coverUrl}
                        alt={`${entry.game.title} cover`}
                      />
                    )}

                    <h4>{entry.game.title}</h4>

                    {entry.completedAt && (
                      <p className="library-date">
                        Completed:{" "}
                        {new Date(entry.completedAt).toLocaleDateString()}
                      </p>
                    )}

                    <p key={entry._id}>{entry.game.title}</p>
                    <div className="library-rating">
                      <label htmlFor={`rating-${entry._id}`}>
                        Your Rating:
                      </label>

                      <select
                        id={`rating-${entry._id}`}
                        value={entry.rating ?? ""}
                        onChange={(event) =>
                          handleLibraryUpdate(entry._id, {
                            rating: event.target.value
                              ? Number(event.target.value)
                              : null,
                          })
                        }
                      >
                        <option value="">Not Rated</option>
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((rating) => (
                          <option key={rating} value={rating}>
                            {rating}/10
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          handleLibraryUpdate(entry._id, { rating: null })
                        }
                      >
                        Clear Rating
                      </button>
                    </div>

                    <div className="library-notes">
                      <label htmlFor={`notes-${entry._id}`}>
                        Personal Notes:
                      </label>

                      <textarea
                        id={`notes-${entry._id}`}
                        value={entry.notes ?? ""}
                        maxLength={1000}
                        placeholder="Write your thoughts on this game..."
                        onChange={(event) =>
                          setLibrary((currentLibrary) =>
                            currentLibrary.map((gameEntry) =>
                              gameEntry._id === entry._id
                                ? { ...gameEntry, notes: event.target.value }
                                : gameEntry,
                            ),
                          )
                        }
                        onBlur={(event) =>
                          handleLibraryUpdate(entry._id, {
                            notes: event.target.value.trim() || null,
                          })
                        }
                      />

                      <button
                        type="button"
                        onClick={() =>
                          handleLibraryUpdate(entry._id, { notes: null })
                        }
                      >
                        Clear Notes
                      </button>
                    </div>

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
                <p>No completed games yet, play some games !</p>
              )}
            </div>

            {/*Playing*/}
            <div className="library-group">
              <h3>Playing</h3>
              {playingGames.length > 0 ? (
                playingGames.map((entry) => (
                  <div key={entry._id} className="library-game">
                    {entry.game.coverUrl && (
                      <img
                        className="library-game-cover"
                        src={entry.game.coverUrl}
                        alt={`${entry.game.title} cover`}
                      />
                    )}

                    <h4>{entry.game.title}</h4>

                    {entry.startedAt && (
                      <p className="library-date">
                        Started:{" "}
                        {new Date(entry.startedAt).toLocaleDateString()}
                      </p>
                    )}

                    <p>{entry.game.title}</p>
                    <div className="library-rating">
                      <label htmlFor={`rating-${entry._id}`}>
                        Your Rating:
                      </label>

                      <select
                        id={`rating-${entry._id}`}
                        value={entry.rating ?? ""}
                        onChange={(event) =>
                          handleLibraryUpdate(entry._id, {
                            rating: event.target.value
                              ? Number(event.target.value)
                              : null,
                          })
                        }
                      >
                        <option value="">Not Rated</option>
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((rating) => (
                          <option key={rating} value={rating}>
                            {rating}/10
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          handleLibraryUpdate(entry._id, { rating: null })
                        }
                      >
                        Clear Rating
                      </button>
                    </div>

                    <div className="library-notes">
                      <label htmlFor={`notes-${entry._id}`}>
                        Personal Notes:
                      </label>

                      <textarea
                        id={`notes-${entry._id}`}
                        value={entry.notes ?? ""}
                        maxLength={1000}
                        placeholder="Write your thoughts on this game..."
                        onChange={(event) =>
                          setLibrary((currentLibrary) =>
                            currentLibrary.map((gameEntry) =>
                              gameEntry._id === entry._id
                                ? { ...gameEntry, notes: event.target.value }
                                : gameEntry,
                            ),
                          )
                        }
                        onBlur={(event) =>
                          handleLibraryUpdate(entry._id, {
                            notes: event.target.value.trim() || null,
                          })
                        }
                      />

                      <button
                        type="button"
                        onClick={() =>
                          handleLibraryUpdate(entry._id, { notes: null })
                        }
                      >
                        Clear Notes
                      </button>
                    </div>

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
            {/*Next to Play*/}
            <div className="library-group">
              <h3>Next to Play</h3>
              {nextToPlayGames.length > 0 ? (
                nextToPlayGames.map((entry) => (
                  <div key={entry._id} className="library-game">
                    {entry.game.coverUrl && (
                      <img
                        className="library-game-cover"
                        src={entry.game.coverUrl}
                        alt={`${entry.game.title} cover`}
                      />
                    )}

                    <p>{entry.game.title}</p>
                    <div className="library-notes">
                      <label htmlFor={`notes-${entry._id}`}>
                        Personal Notes:
                      </label>

                      <textarea
                        id={`notes-${entry._id}`}
                        value={entry.notes ?? ""}
                        maxLength={1000}
                        placeholder="Write your thoughts on this game..."
                        onChange={(event) =>
                          setLibrary((currentLibrary) =>
                            currentLibrary.map((gameEntry) =>
                              gameEntry._id === entry._id
                                ? { ...gameEntry, notes: event.target.value }
                                : gameEntry,
                            ),
                          )
                        }
                        onBlur={(event) =>
                          handleLibraryUpdate(entry._id, {
                            notes: event.target.value.trim() || null,
                          })
                        }
                      />

                      <button
                        type="button"
                        onClick={() =>
                          handleLibraryUpdate(entry._id, { notes: null })
                        }
                      >
                        Clear Notes
                      </button>
                    </div>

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
          </>
        )}
      </div>

      {/*Wishlist*/}
      <div className="profile-wishlist">
        <h2>My Wishlist</h2>
        {wishlistError && (
          <p className="profile-error" role="alert">
            {wishlistError}
          </p>
        )}
        {isLoadingWishlist ? (
          <p>Loading your wishlist...</p>
        ) : (
          <>
            {wishlist.length > 0 ? (
              wishlist.map((item) => (
                <div key={item._id} className="wishlist-item">
                  {item.game.coverUrl && (
                    <img
                      className="library-game-cover"
                      src={item.game.coverUrl}
                      alt={`${item.game.title} cover`}
                    />
                  )}

                  <p>{item.game.title}</p>

                  <button onClick={() => handleRemoveWishlistItem(item._id)}>
                    Remove
                  </button>
                </div>
              ))
            ) : (
              <p>Your wishlist is currently empty.</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export default Profile;
