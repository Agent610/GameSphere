import { useState } from "react";
import apiRequest from "../../utils/api.js";
import { Link } from "react-router-dom";
import "./FindGamers.css";

function FindGamers() {
  const [searchQuery, setSearchQuery] = useState("");
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState("");

  async function handleSearch(event) {
    event.preventDefault();

    setHasSearched(true);
    setIsLoading(true);
    setError("");

    try {
      const data = await apiRequest(
        `/api/users?q=${encodeURIComponent(searchQuery)}&page=1&limit=20`,
      );

      setUsers(data.users);
    } catch (error) {
      console.error("Failed to search users:", error);
      setError("Unable to search for gamers. Try again later.");
      setUsers([]);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="find-gamers">
      <h1>Find Gamers</h1>
      <p>Search for other GameSphere users.</p>

      <form onSubmit={handleSearch}>
        <input
          type="text"
          placeholder="Search by name or username..."
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
        />

        <button type="submit">Search</button>
      </form>
      {isLoading && <p>Searching for gamers...</p>}

      {error && <p role="alert">{error}</p>}
      {hasSearched && !isLoading && !error && users.length === 0 && (
        <p>No gamers found. Try searching again.</p>
      )}

      {users.map((foundUser) => (
        <p key={foundUser._id}>
          <Link to={`/users/${foundUser._id}`}>
            {foundUser.firstName} {foundUser.lastName} (@{foundUser.username})
          </Link>
        </p>
      ))}
    </main>
  );
}

export default FindGamers;
