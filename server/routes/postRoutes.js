// Routes mounted at /api/posts (see app.js): posts and the social feed.

import express from "express";
import {
  createComment,
  createPost,
  deleteComment,
  deletePost,
  getDiscoverPosts,
  getFeed,
  getPostById,
  getUserPosts,
  likePost,
  listComments,
  unlikePost,
  updatePost,
} from "../controllers/postController.js";
import authMiddleware, {
  optionalAuthMiddleware,
} from "../middleware/authMiddleware.js";

const router = express.Router();

// The feed is personal (it depends on who you follow), so it requires a token.
router.get("/feed", authMiddleware, getFeed);
router.get("/discover", optionalAuthMiddleware, getDiscoverPosts);

// Anyone can read a user's posts or a single post; optionalAuth fills likedByMe.
router.get("/user/:userId", optionalAuthMiddleware, getUserPosts);
router.get("/:postId", optionalAuthMiddleware, getPostById);

// Writing requires a token. Editing and deleting are further limited to the
// post's author inside the controller.
router.post("/", authMiddleware, createPost);
router.patch("/:postId", authMiddleware, updatePost);
router.delete("/:postId", authMiddleware, deletePost);

// Likes and comments.
router.post("/:postId/like", authMiddleware, likePost);
router.delete("/:postId/like", authMiddleware, unlikePost);
router.get("/:postId/comments", listComments);
router.post("/:postId/comments", authMiddleware, createComment);
router.delete("/:postId/comments/:commentId", authMiddleware, deleteComment);

export default router;
