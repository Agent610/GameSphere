import "./Profile.css";

function Profile({ user }) {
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
    </section>
  );
}

export default Profile;
