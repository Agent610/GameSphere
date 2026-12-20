import { useEffect, useState } from "react";
import Login from "../../pages/Login/Login.jsx";
import Register from "../../pages/Register/Register.jsx";
import "./App.css";
import apiRequest from "../../utils/api.js";
import { Routes, Route, Navigate, useNavigate } from "react-router-dom";
import AuthenticatedLayout from "../AuthenticatedLayout/AuthenticatedLayout.jsx";
import Profile from "../Profile/Profile.jsx";
import Feed from "../Feed/Feed.jsx";
import GameList from "../GameList/GameList.jsx";
import UserProfile from "../UserProfile/UserProfile.jsx";
import NewsPanel from "../NewsPanel/NewsPanel.jsx";
import PublicLayout from "../PublicLayout/PublicLayout.jsx";
import FindGamers from "../FindGamers/FindGamers.jsx";
import GameDetail from "../GameDetail/GameDetail.jsx";

function App() {
  const [message, setMessage] = useState("");
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const navigate = useNavigate();

  useEffect(() => {
    async function restoreSession() {
      const token = localStorage.getItem("token");

      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const data = await apiRequest("/api/auth/me");
        setUser(data.user);
      } catch {
        localStorage.removeItem("token");
        setUser(null);
      } finally {
        setLoading(false);
      }
    }

    restoreSession();
  }, []);

  async function handleRegister(event) {
    event.preventDefault();

    const formData = Object.fromEntries(new FormData(event.target));

    const { firstName, lastName, platform, email, password } = formData;

    try {
      const data = await apiRequest("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          firstName,
          lastName,
          platform,
          email,
          password,
        }),
      });

      localStorage.setItem("token", data.token);
      setUser(data.user);

      setMessage("Account created successfully!");
      navigate("/");
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function handleLogin(event) {
    event.preventDefault();

    const formData = Object.fromEntries(new FormData(event.target));

    const { name, password } = formData;

    try {
      const data = await apiRequest("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          name,
          password,
        }),
      });

      localStorage.setItem("token", data.token);
      setUser(data.user);
      setMessage("Welcome back!");
      navigate("/");
    } catch (error) {
      setMessage(error.message);
    }
  }

  function handleLogout() {
    localStorage.removeItem("token");
    setUser(null);
    setMessage("");
    navigate("/login");
  }

  if (loading) {
    return <p>Loading your profile...</p>;
  }

  return (
    <div className="app">
      {message && (
        <p className="app-message" role="alert">
          {message}
        </p>
      )}
      <Routes>
        <Route element={<PublicLayout user={user} onLogout={handleLogout} />}>
          <Route path="/news" element={<NewsPanel />} />
        </Route>
        <Route
          path="/login"
          element={
            user ? (
              <Navigate to="/" replace />
            ) : (
              <Login
                onLogin={handleLogin}
                onCreateAccount={() => {
                  setMessage("");
                  navigate("/register");
                }}
              />
            )
          }
        />
        <Route
          path="/register"
          element={
            user ? (
              <Navigate to="/" replace />
            ) : (
              <Register
                onRegister={handleRegister}
                onBackToLogin={() => {
                  setMessage("");
                  navigate("/login");
                }}
              />
            )
          }
        />
        <Route
          element={
            user ? (
              <AuthenticatedLayout user={user} onLogout={handleLogout} />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        >
          <Route
            path="/"
            element={
              <div className="home-layout">
                <Feed user={user} />
                <NewsPanel />
              </div>
            }
          />

          <Route path="/games" element={<GameList />} />
          <Route path="/games/:gameId" element={<GameDetail />} />
          <Route path="/users" element={<FindGamers />} />
          <Route
            path="/profile"
            element={<Profile user={user} onUserUpdate={setUser} />}
          />
          <Route path="/users/:userId" element={<UserProfile user={user} />} />
        </Route>

        <Route
          path="*"
          element={<Navigate to={user ? "/" : "/login"} replace />}
        />
      </Routes>
    </div>
  );
}

export default App;
