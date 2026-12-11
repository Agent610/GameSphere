import { useState } from "react";
import { Link } from "react-router-dom";
import "./PostCard.css";

const MAX_POST_LENGTH = 2000;

function formatPostDate(dateString) {
  return new Date(dateString).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function PostCard({ post, isOwner, onUpdate, onDelete }) {
  const [isEditing, setIsEditing] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [editContent, setEditContent] = useState(post.content);
  const [error, setError] = useState("");

  const trimmedLength = editContent.trim().length;
  const canSave = trimmedLength > 0 && trimmedLength <= MAX_POST_LENGTH;

  // Your own name opens your Profile page. On /users/<your id> the page
  // would offer to follow yourself.
  const authorLink = isOwner ? "/profile" : `/users/${post.author._id}`;

  function handleStartEdit() {
    setEditContent(post.content);
    setError("");
    setIsEditing(true);
  }

  async function handleSave(event) {
    event.preventDefault();

    try {
      await onUpdate(post._id, editContent.trim());
      setIsEditing(false);
      setError("");
    } catch (error) {
      setError(error.message);
    }
  }

  async function handleDelete() {
    try {
      await onDelete(post._id);
    } catch (error) {
      setError(error.message);
      setIsConfirmingDelete(false);
    }
  }

  return (
    <article className="post-card">
      <header className="post-card-header">
        <Link to={authorLink} className="post-card-author">
          {post.author.firstName} {post.author.lastName}
        </Link>

        <time className="post-card-date" dateTime={post.createdAt}>
          {formatPostDate(post.createdAt)}
        </time>
      </header>

      {isEditing ? (
        <form className="post-card-edit" onSubmit={handleSave}>
          <textarea
            aria-label="Edit post"
            value={editContent}
            onChange={(event) => setEditContent(event.target.value)}
            rows={4}
          />

          <div className="post-card-buttons">
            <span className="post-card-count">
              {trimmedLength} / {MAX_POST_LENGTH}
            </span>

            <button type="submit" disabled={!canSave}>
              Save
            </button>

            <button
              type="button"
              className="post-card-button-secondary"
              onClick={() => setIsEditing(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <p className="post-card-content">{post.content}</p>
      )}

      {post.game && (
        <div className="post-card-game">
          {post.game.coverUrl && (
            <img src={post.game.coverUrl} alt="" loading="lazy" />
          )}
          <span>{post.game.title}</span>
        </div>
      )}

      {error && (
        <p className="post-card-error" role="alert">
          {error}
        </p>
      )}

      {isOwner && !isEditing && (
        <div className="post-card-buttons">
          {isConfirmingDelete ? (
            <>
              <span>Delete this post?</span>

              <button
                type="button"
                className="post-card-button-danger"
                onClick={handleDelete}
              >
                Yes
              </button>

              <button
                type="button"
                className="post-card-button-secondary"
                onClick={() => setIsConfirmingDelete(false)}
              >
                Cancel
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="post-card-button-secondary"
                onClick={handleStartEdit}
              >
                Edit
              </button>

              <button
                type="button"
                className="post-card-button-secondary"
                onClick={() => setIsConfirmingDelete(true)}
              >
                Delete
              </button>
            </>
          )}
        </div>
      )}
    </article>
  );
}

export default PostCard;
