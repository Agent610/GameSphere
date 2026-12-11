// Posts, likes, comments, and the social/discover feeds.

import mongoose from "mongoose";
import { Comment } from "../models/Comment.js";
import { Follow } from "../models/Follow.js";
import { Game } from "../models/Game.js";
import { Post } from "../models/Post.js";
import { PostLike } from "../models/PostLike.js";
import { ApiError } from "../utils/ApiError.js";
import { PUBLIC_USER_FIELDS } from "../utils/constants.js";
import { getPagination } from "../utils/pagination.js";
import { requireObjectId, requireText } from "../utils/requestValidation.js";

// A post stores only the ids of its author and game. This swaps those ids for
// the details the client needs to draw a post card: who wrote it, and which
// game it is about. Only public author fields are included (no email).
// It works on both a query (Post.find(...)) and a saved document.
const populatedPost = (target) =>
  target.populate([
    { path: "author", select: PUBLIC_USER_FIELDS },
    { path: "game", select: "title coverUrl" },
  ]);

// Attaches likeCount, commentCount, and likedByMe to a list of Post documents.
async function enrichPosts(posts, viewerId) {
  if (posts.length === 0) {
    return [];
  }

  const postIds = posts.map((post) => post._id);
  const viewerObjectId = viewerId
    ? new mongoose.Types.ObjectId(viewerId)
    : null;

  const [likeCounts, commentCounts, viewerLikes] = await Promise.all([
    PostLike.aggregate([
      { $match: { post: { $in: postIds } } },
      { $group: { _id: "$post", count: { $sum: 1 } } },
    ]),
    Comment.aggregate([
      { $match: { post: { $in: postIds } } },
      { $group: { _id: "$post", count: { $sum: 1 } } },
    ]),
    viewerObjectId
      ? PostLike.find({
          post: { $in: postIds },
          user: viewerObjectId,
        })
          .select("post")
          .lean()
      : [],
  ]);

  const likeMap = new Map(
    likeCounts.map((row) => [String(row._id), row.count]),
  );
  const commentMap = new Map(
    commentCounts.map((row) => [String(row._id), row.count]),
  );
  const likedSet = new Set(viewerLikes.map((row) => String(row.post)));

  return posts.map((post) => {
    const plain = post.toObject();
    const id = String(post._id);
    return {
      ...plain,
      likeCount: likeMap.get(id) ?? 0,
      commentCount: commentMap.get(id) ?? 0,
      likedByMe: likedSet.has(id),
    };
  });
}

// Fetches one page of posts matching `filter`, newest first, with the total
// count for pagination. Shared by the feed, discover, and per-user post list.
async function findPosts(filter, { page, limit, skip }, viewerId) {
  const [posts, total] = await Promise.all([
    populatedPost(
      Post.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    ),
    Post.countDocuments(filter),
  ]);
  return {
    posts: await enrichPosts(posts, viewerId),
    pagination: { page, limit, total },
  };
}

// GET /api/posts/feed?page=&limit=  (requires a token)
// Responds with { posts, pagination }.
// The feed is your own posts plus posts from everyone you follow.
export async function getFeed(request, response) {
  const follows = await Follow.find({ follower: request.user.id })
    .select("following")
    .lean();

  const authorIds = [
    request.user.id,
    ...follows.map((follow) => follow.following),
  ];
  response.json(
    await findPosts(
      { author: { $in: authorIds } },
      getPagination(request.query),
      request.user.id,
    ),
  );
}

// GET /api/posts/discover?page=&limit=
// Responds with { posts, pagination } - newest posts across GameSphere.
export async function getDiscoverPosts(request, response) {
  response.json(
    await findPosts({}, getPagination(request.query), request.user?.id),
  );
}

// GET /api/posts/user/:userId?page=&limit=
// Responds with { posts, pagination } - one user's posts, for a profile page.
export async function getUserPosts(request, response) {
  const userId = requireObjectId(request.params.userId, "userId");
  response.json(
    await findPosts(
      { author: userId },
      getPagination(request.query),
      request.user?.id,
    ),
  );
}

// GET /api/posts/:postId
// Responds with { post }.
export async function getPostById(request, response) {
  const postId = requireObjectId(request.params.postId, "postId");
  const post = await populatedPost(Post.findById(postId));
  if (!post) {
    throw new ApiError(404, "POST_NOT_FOUND", "Post not found");
  }
  const [enriched] = await enrichPosts([post], request.user?.id);
  response.json({ post: enriched });
}

// POST /api/posts  (requires a token)
// Body: { content, gameId? }
// Responds 201 with { post }.
export async function createPost(request, response) {
  const content = requireText(request.body.content, "content", 2000);

  // Linking a game is optional, but if an id is sent it must be a real game.
  let game;
  if (request.body.gameId !== undefined && request.body.gameId !== null) {
    game = requireObjectId(request.body.gameId, "gameId");
    if (!(await Game.exists({ _id: game }))) {
      throw new ApiError(404, "GAME_NOT_FOUND", "Game not found");
    }
  }

  // The author is always the signed-in user, taken from the token.
  const post = await Post.create({ author: request.user.id, content, game });
  await populatedPost(post);
  const [enriched] = await enrichPosts([post], request.user.id);
  response.status(201).json({ post: enriched });
}

// PATCH /api/posts/:postId  (requires a token; author only)
// Body: any of { content, gameId }. Send "gameId": null to remove the game link.
// Responds with the updated { post }.
export async function updatePost(request, response) {
  const postId = requireObjectId(request.params.postId, "postId");

  // MongoDB changes a field with $set and removes one with $unset, so collect
  // the two kinds of change separately.
  const set = {};
  const unset = {};
  if (request.body.content !== undefined) {
    set.content = requireText(request.body.content, "content", 2000);
  }
  if (request.body.gameId !== undefined) {
    if (request.body.gameId === null) {
      unset.game = 1;
    } else {
      set.game = requireObjectId(request.body.gameId, "gameId");
      if (!(await Game.exists({ _id: set.game }))) {
        throw new ApiError(404, "GAME_NOT_FOUND", "Game not found");
      }
    }
  }
  if (Object.keys(set).length === 0 && Object.keys(unset).length === 0) {
    throw new ApiError(400, "INVALID_INPUT", "Provide post content or gameId");
  }

  // Only include the operators that have something to do.
  const update = {};
  if (Object.keys(set).length) update.$set = set;
  if (Object.keys(unset).length) update.$unset = unset;

  // Filtering on the author as well as the id is the permission check: if the
  // post belongs to someone else nothing matches, and they get a 404.
  const post = await Post.findOneAndUpdate(
    { _id: postId, author: request.user.id },
    update,
    { returnDocument: "after", runValidators: true },
  );
  if (!post) {
    throw new ApiError(404, "POST_NOT_FOUND", "Post not found");
  }

  await populatedPost(post);
  const [enriched] = await enrichPosts([post], request.user.id);
  response.json({ post: enriched });
}

// DELETE /api/posts/:postId  (requires a token; author only)
// Responds 204.
export async function deletePost(request, response) {
  const postId = requireObjectId(request.params.postId, "postId");
  const result = await Post.deleteOne({ _id: postId, author: request.user.id });
  if (!result.deletedCount) {
    throw new ApiError(404, "POST_NOT_FOUND", "Post not found");
  }

  await Promise.all([
    PostLike.deleteMany({ post: postId }),
    Comment.deleteMany({ post: postId }),
  ]);
  response.status(204).end();
}

// POST /api/posts/:postId/like  (requires a token)
// Idempotent: liking twice does not fail or double-count. Responds 204.
export async function likePost(request, response) {
  const postId = requireObjectId(request.params.postId, "postId");
  if (!(await Post.exists({ _id: postId }))) {
    throw new ApiError(404, "POST_NOT_FOUND", "Post not found");
  }

  await PostLike.updateOne(
    { post: postId, user: request.user.id },
    { $setOnInsert: { post: postId, user: request.user.id } },
    { upsert: true },
  );
  response.status(204).end();
}

// DELETE /api/posts/:postId/like  (requires a token)
// Idempotent: unliking when not liked still succeeds. Responds 204.
export async function unlikePost(request, response) {
  const postId = requireObjectId(request.params.postId, "postId");
  await PostLike.deleteOne({ post: postId, user: request.user.id });
  response.status(204).end();
}

// GET /api/posts/:postId/comments?page=&limit=
// Responds with { comments, pagination }.
export async function listComments(request, response) {
  const postId = requireObjectId(request.params.postId, "postId");
  if (!(await Post.exists({ _id: postId }))) {
    throw new ApiError(404, "POST_NOT_FOUND", "Post not found");
  }

  const { page, limit, skip } = getPagination(request.query);
  const [comments, total] = await Promise.all([
    Comment.find({ post: postId })
      .populate("author", PUBLIC_USER_FIELDS)
      .sort({ createdAt: 1, _id: 1 })
      .skip(skip)
      .limit(limit),
    Comment.countDocuments({ post: postId }),
  ]);

  response.json({ comments, pagination: { page, limit, total } });
}

// POST /api/posts/:postId/comments  (requires a token)
// Body: { content }
// Responds 201 with { comment }.
export async function createComment(request, response) {
  const postId = requireObjectId(request.params.postId, "postId");
  const content = requireText(request.body.content, "content", 1000);

  if (!(await Post.exists({ _id: postId }))) {
    throw new ApiError(404, "POST_NOT_FOUND", "Post not found");
  }

  const comment = await Comment.create({
    post: postId,
    author: request.user.id,
    content,
  });
  await comment.populate("author", PUBLIC_USER_FIELDS);
  response.status(201).json({ comment });
}

// DELETE /api/posts/:postId/comments/:commentId  (requires a token)
// Allowed for the comment's author or the post's author. Responds 204.
export async function deleteComment(request, response) {
  const postId = requireObjectId(request.params.postId, "postId");
  const commentId = requireObjectId(request.params.commentId, "commentId");

  const [post, comment] = await Promise.all([
    Post.findById(postId).select("author"),
    Comment.findOne({ _id: commentId, post: postId }).select("author"),
  ]);
  if (!post) {
    throw new ApiError(404, "POST_NOT_FOUND", "Post not found");
  }
  if (!comment) {
    throw new ApiError(404, "COMMENT_NOT_FOUND", "Comment not found");
  }

  const isCommentAuthor = String(comment.author) === request.user.id;
  const isPostAuthor = String(post.author) === request.user.id;
  if (!isCommentAuthor && !isPostAuthor) {
    throw new ApiError(404, "COMMENT_NOT_FOUND", "Comment not found");
  }

  await Comment.deleteOne({ _id: commentId });
  response.status(204).end();
}
