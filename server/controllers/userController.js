// Public profiles, plus editing and deleting your own account.
// (Signing up and logging in are in authController.js.)

import mongoose from "mongoose";
import { Comment } from "../models/Comment.js";
import { User } from "../models/User.js";
import { UserGame } from "../models/UserGame.js";
import { WishlistItem } from "../models/WishlistItem.js";
import { Follow } from "../models/Follow.js";
import { Post } from "../models/Post.js";
import { PostLike } from "../models/PostLike.js";
import { ApiError } from "../utils/ApiError.js";
import {
  LIBRARY_STATUSES,
  PLATFORMS,
  PUBLIC_USER_FIELDS,
} from "../utils/constants.js";
import { escapeRegex, getPagination } from "../utils/pagination.js";
import {
  requireObjectId,
  requireText,
  USERNAME_PATTERN,
} from "../utils/requestValidation.js";

// What anyone may see on a profile page. Email is deliberately not included.
const profileFields = `${PUBLIC_USER_FIELDS} createdAt`;

// GET /api/users?q=&page=&limit=
// Search or browse public user profiles. Responds with { users, pagination }.
export async function listUsers(request, response) {
  const { page, limit, skip } = getPagination(request.query);
  let q;
  if (request.query.q !== undefined) {
    if (typeof request.query.q !== "string") {
      throw new ApiError(400, "INVALID_INPUT", "q must be sent once");
    }
    q = request.query.q.trim() || undefined;
    if (q && q.length > 64) {
      throw new ApiError(400, "INVALID_INPUT", "q is too long");
    }
  }

  const filter = {};
  if (q) {
    const pattern = { $regex: escapeRegex(q), $options: "i" };
    filter.$or = [
      { username: pattern },
      { firstName: pattern },
      { lastName: pattern },
    ];
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .select(PUBLIC_USER_FIELDS)
      .sort({ username: 1, _id: 1 })
      .skip(skip)
      .limit(limit),
    User.countDocuments(filter),
  ]);

  response.json({ users, pagination: { page, limit, total } });
}

// GET /api/users/:userId
// Responds with { user }.
export async function getUserById(request, response) {
  const userId = requireObjectId(request.params.userId, "userId");
  const user = await User.findById(userId).select(profileFields);
  if (!user) {
    throw new ApiError(404, "USER_NOT_FOUND", "User not found");
  }

  response.json({ user });
}

// PATCH /api/users/me  (requires a token)
// Body: any of { firstName, lastName, platform, username }
// Responds with the updated { user }.
export async function updateProfile(request, response) {
  // Copy across only the fields a user is allowed to change. Passing
  // request.body straight to the database would let a client overwrite anything,
  // including passwordHash.
  const updates = {};
  for (const field of ["firstName", "lastName", "platform", "username"]) {
    if (request.body[field] !== undefined) {
      updates[field] = requireText(request.body[field], field, 64);
    }
  }

  if (Object.keys(updates).length === 0) {
    throw new ApiError(
      400,
      "INVALID_INPUT",
      "Provide at least one profile field",
    );
  }

  // Same rules as registration.
  if (updates.username !== undefined) {
    updates.username = updates.username.toLowerCase();
    if (!USERNAME_PATTERN.test(updates.username)) {
      throw new ApiError(
        400,
        "INVALID_USERNAME",
        "Username must be 3 to 32 valid characters",
      );
    }
  }
  if (updates.platform !== undefined && !PLATFORMS.includes(updates.platform)) {
    throw new ApiError(
      400,
      "INVALID_PLATFORM",
      "Choose a supported gaming platform",
    );
  }

  // The id comes from the verified token, never from the request, so a user can
  // only ever edit their own profile.
  //   returnDocument: "after" - return the document as it is after the update
  //   runValidators           - apply the schema rules to updates too
  // A username that is already taken fails the unique index and becomes a 409
  // CONFLICT in errorMiddleware.
  const user = await User.findByIdAndUpdate(request.user.id, updates, {
    returnDocument: "after",
    runValidators: true,
  }).select(profileFields);
  if (!user) {
    throw new ApiError(404, "USER_NOT_FOUND", "User not found");
  }

  response.json({ user });
}

// DELETE /api/users/me  (requires a token)
// Responds 204 (success, nothing to return).
export async function deleteAccount(request, response) {
  const userId = request.user.id;
  const userPostIds = await Post.find({ author: userId }).distinct("_id");

  // MongoDB does not delete related documents for us, so remove everything that
  // belongs to this user first. Otherwise their posts would stay in other
  // people's feeds with no author, and follower counts would include a ghost.
  await Promise.all([
    UserGame.deleteMany({ user: userId }),
    WishlistItem.deleteMany({ user: userId }),
    // Both directions: people they follow, and people following them.
    Follow.deleteMany({ $or: [{ follower: userId }, { following: userId }] }),
    PostLike.deleteMany({
      $or: [{ user: userId }, { post: { $in: userPostIds } }],
    }),
    Comment.deleteMany({
      $or: [{ author: userId }, { post: { $in: userPostIds } }],
    }),
    Post.deleteMany({ author: userId }),
  ]);
  // The account goes last, so if a step above fails the user can still sign in
  // and try again.
  await User.findByIdAndDelete(userId);
  response.status(204).end();
}

// GET /api/users/:userId/games?status=
// Public read-only view of another user's game library.
export async function getUserGames(request, response) {
  const userId = requireObjectId(request.params.userId, "userId");
  if (!(await User.exists({ _id: userId }))) {
    throw new ApiError(404, "USER_NOT_FOUND", "User not found");
  }

  const filter = { user: userId };
  if (request.query.status !== undefined) {
    if (typeof request.query.status !== "string") {
      throw new ApiError(400, "INVALID_INPUT", "status must be sent once");
    }
    const status = request.query.status.trim();
    if (status) {
      if (!LIBRARY_STATUSES.includes(status)) {
        throw new ApiError(
          400,
          "INVALID_STATUS",
          `status must be one of: ${LIBRARY_STATUSES.join(", ")}`,
        );
      }
      filter.status = status;
    }
  }

  const games = await UserGame.find(filter)
    .populate("game", "title coverUrl platforms genres")
    .sort({ updatedAt: -1 });
  response.json({ games });
}

// GET /api/users/:userId/stats
// Public summary stats for a user profile.
export async function getUserStats(request, response) {
  const userId = requireObjectId(request.params.userId, "userId");
  if (!(await User.exists({ _id: userId }))) {
    throw new ApiError(404, "USER_NOT_FOUND", "User not found");
  }

  const userObjectId = new mongoose.Types.ObjectId(userId);
  const [libraryAgg, wishlistCount, followersCount, followingCount, postsCount] =
    await Promise.all([
      UserGame.aggregate([
        { $match: { user: userObjectId } },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            ratedCount: {
              $sum: { $cond: [{ $isNumber: "$rating" }, 1, 0] },
            },
            ratingSum: {
              $sum: { $cond: [{ $isNumber: "$rating" }, "$rating", 0] },
            },
          },
        },
      ]),
      WishlistItem.countDocuments({ user: userId }),
      Follow.countDocuments({ following: userId }),
      Follow.countDocuments({ follower: userId }),
      Post.countDocuments({ author: userId }),
    ]);

  const statusCounts = { next: 0, playing: 0, completed: 0 };
  let totalRated = 0;
  let totalRatingSum = 0;
  for (const row of libraryAgg) {
    if (row._id in statusCounts) {
      statusCounts[row._id] = row.count;
    }
    totalRated += row.ratedCount;
    totalRatingSum += row.ratingSum;
  }

  response.json({
    stats: {
      library: {
        ...statusCounts,
        total:
          statusCounts.next + statusCounts.playing + statusCounts.completed,
        averageRating:
          totalRated > 0
            ? Number((totalRatingSum / totalRated).toFixed(2))
            : null,
      },
      wishlist: wishlistCount,
      followers: followersCount,
      following: followingCount,
      posts: postsCount,
    },
  });
}
