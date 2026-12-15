import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import apiRequest from "../../utils/api.js";
import "./UserProfile.css";

function UserProfile({ user }) {
  const { userId } = useParams();

  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [isLoadingPosts, setIsLoadingPosts] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);

  useEffect(() => {
    async function fetchProfile() {
      try {
        const data = await apiRequest(`/api/users/${userId}`);
        setProfile(data.user);
      } catch (error) {
        console.error("Failed to load user profile:", error);
      }
    }

    fetchProfile();
  }, [userId]);

  useEffect(() => {
    async function fetchPosts() {
      try {
        const data = await apiRequest(`/api/posts/user/${userId}`);
        setPosts(data.posts);
      } catch (error) {
        console.error("Failed to load user posts:", error);
      } finally {
        setIsLoadingPosts(false);
      }
    }

    fetchPosts();
  }, [userId]);

  useEffect(() => {
    async function checkFollowing() {
      try {
        const data = await apiRequest(`/api/users/${user._id}/following`);

        const following = data.users.some(
          (followedUser) => followedUser._id === userId,
        );

        setIsFollowing(following);
      } catch (error) {
        console.error("Failed to check following status:", error);
      }
    }

    if (user?._id && userId) {
      checkFollowing();
    }
  }, [user, userId]);

  async function handleFollowToggle() {
    try {
      await apiRequest(`/api/users/${userId}/follow`, {
        method: isFollowing ? "DELETE" : "POST",
      });

      setIsFollowing((currentStatus) => !currentStatus);
    } catch (error) {
      console.error("Failed to update follow status:", error);
    }
  }

  return (
    <section className="user-profile">
      <Link to="/users">Back to Find Gamers</Link>

      <h1>
        {profile
          ? `${profile.firstName} ${profile.lastName}`
          : "Loading profile ..."}
      </h1>

      {profile && (
        <>
          <p>Username: {profile.username}</p>
          <p>Platform: {profile.platform}</p>

          <button onClick={handleFollowToggle}>
            {isFollowing ? "Unfollow" : "Follow"}
          </button>
        </>
      )}

      <div className="user-posts">
        <h2>Posts</h2>
        {isLoadingPosts ? (
          <p>Loading posts...</p>
        ) : (
          <>
            {posts.length > 0 ? (
              posts.map((post) => (
                <div key={post._id} className="user-post">
                  <p>{post.content}</p>
                </div>
              ))
            ) : (
              <p>This user hasn't posted anything yet.</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export default UserProfile;
