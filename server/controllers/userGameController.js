// The signed-in user's game library ("Completed Games", "Next to Play", ...).
//
// Every function here uses request.user.id, which authMiddleware set from the
// verified token. Because the user id never comes from the URL or body, one
// user cannot read or change another user's library.

import { Game } from "../models/Game.js";
import { User } from "../models/User.js";
import { UserGame } from "../models/UserGame.js";
import { WishlistItem } from "../models/WishlistItem.js";
import { ApiError } from "../utils/ApiError.js";
import { LIBRARY_STATUSES, PLATFORM_GROUPS } from "../utils/constants.js";
import { getPagination } from "../utils/pagination.js";
import {
  optionalDate,
  optionalRating,
  optionalText,
  requireObjectId,
} from "../utils/requestValidation.js";

function validateStatus(value) {
  if (typeof value !== "string" || !LIBRARY_STATUSES.includes(value)) {
    throw new ApiError(
      400,
      "INVALID_STATUS",
      `status must be one of: ${LIBRARY_STATUSES.join(", ")}`,
    );
  }
  return value;
}

// GET /api/me/games?status=
// Responds with { games } - library entries, most recently changed first.
export async function listUserGames(request, response) {
  const filter = { user: request.user.id };
  if (request.query.status !== undefined) {
    if (typeof request.query.status !== "string") {
      throw new ApiError(400, "INVALID_INPUT", "status must be sent once");
    }
    const status = request.query.status.trim();
    if (status) {
      filter.status = validateStatus(status);
    }
  }

  const games = await UserGame.find(filter)
    // Each entry stores only the game's id. populate() fetches the full game so
    // the client gets the title and cover without a second request.
    .populate("game")
    .sort({ updatedAt: -1 });
  response.json({ games });
}

// POST /api/me/games
// Body: { gameId, status?, rating?, notes?, startedAt?, completedAt? }
// Responds 201 with { entry }.
export async function addUserGame(request, response) {
  const gameId = requireObjectId(request.body.gameId, "gameId");
  if (!(await Game.exists({ _id: gameId }))) {
    throw new ApiError(404, "GAME_NOT_FOUND", "Game not found");
  }

  const status =
    request.body.status !== undefined
      ? validateStatus(request.body.status)
      : undefined;
  const rating = optionalRating(request.body.rating, "rating");
  const notes = optionalText(request.body.notes, "notes", 1000);
  let startedAt = optionalDate(request.body.startedAt, "startedAt");
  let completedAt = optionalDate(request.body.completedAt, "completedAt");

  if (status === "playing" && startedAt === undefined) {
    startedAt = new Date();
  }
  if (status === "completed" && completedAt === undefined) {
    completedAt = new Date();
  }

  // Adding a game that is already in the library fails the unique index and
  // becomes a 409 CONFLICT.
  const entry = await UserGame.create({
    user: request.user.id,
    game: gameId,
    status,
    rating,
    notes,
    startedAt,
    completedAt,
  });
  await entry.populate("game");
  response.status(201).json({ entry });
}

// PATCH /api/me/games/:entryId
// Body: any of { status, rating, notes, startedAt, completedAt }
// Send `null` for rating, notes, startedAt, or completedAt to clear it.
// Responds with the updated { entry }.
// Typical use: moving a game from "next" to "playing" to "completed".
export async function updateUserGame(request, response) {
  const entryId = requireObjectId(request.params.entryId, "entryId");

  const set = {};
  const unset = {};

  if (request.body.status !== undefined) {
    set.status = validateStatus(request.body.status);
  }
  if (request.body.rating !== undefined) {
    const rating = optionalRating(request.body.rating, "rating", {
      allowNull: true,
    });
    if (rating === null) unset.rating = 1;
    else set.rating = rating;
  }
  if (request.body.notes !== undefined) {
    const notes = optionalText(request.body.notes, "notes", 1000, {
      allowNull: true,
    });
    if (notes === null) unset.notes = 1;
    else set.notes = notes;
  }
  if (request.body.startedAt !== undefined) {
    const startedAt = optionalDate(request.body.startedAt, "startedAt", {
      allowNull: true,
    });
    if (startedAt === null) unset.startedAt = 1;
    else set.startedAt = startedAt;
  }
  if (request.body.completedAt !== undefined) {
    const completedAt = optionalDate(request.body.completedAt, "completedAt", {
      allowNull: true,
    });
    if (completedAt === null) unset.completedAt = 1;
    else set.completedAt = completedAt;
  }

  if (Object.keys(set).length === 0 && Object.keys(unset).length === 0) {
    throw new ApiError(
      400,
      "INVALID_INPUT",
      "Provide at least one library field",
    );
  }

  // The filter requires BOTH the entry id and the signed-in user. If the entry
  // belongs to someone else nothing matches, and they get the same 404 as for an
  // entry that does not exist.
  const existing = await UserGame.findOne({
    _id: entryId,
    user: request.user.id,
  });
  if (!existing) {
    throw new ApiError(
      404,
      "LIBRARY_ENTRY_NOT_FOUND",
      "Library entry not found",
    );
  }

  if (
    set.status === "playing" &&
    request.body.startedAt === undefined &&
    !existing.startedAt
  ) {
    set.startedAt = new Date();
  }
  if (
    set.status === "completed" &&
    request.body.completedAt === undefined &&
    !existing.completedAt
  ) {
    set.completedAt = new Date();
  }

  const update = {};
  if (Object.keys(set).length) update.$set = set;
  if (Object.keys(unset).length) update.$unset = unset;

  const entry = await UserGame.findOneAndUpdate(
    { _id: entryId, user: request.user.id },
    update,
    { returnDocument: "after", runValidators: true },
  ).populate("game");

  response.json({ entry });
}

// DELETE /api/me/games/:entryId
// Responds 204.
export async function removeUserGame(request, response) {
  const entryId = requireObjectId(request.params.entryId, "entryId");
  const result = await UserGame.deleteOne({
    _id: entryId,
    user: request.user.id,
  });
  // deletedCount is 0 when nothing matched: wrong id, or someone else's entry.
  if (!result.deletedCount) {
    throw new ApiError(
      404,
      "LIBRARY_ENTRY_NOT_FOUND",
      "Library entry not found",
    );
  }

  response.status(204).end();
}

// GET /api/me/recommendations?limit=  (requires a token)
// Suggests catalog games matching the user's preferred platform and favorite
// genres, excluding games already in their library or wishlist.
export async function getRecommendations(request, response) {
  const { limit } = getPagination({ limit: request.query.limit ?? "12" });
  const userId = request.user.id;

  const [user, libraryEntries, wishlistItems] = await Promise.all([
    User.findById(userId).select("platform").lean(),
    UserGame.find({ user: userId })
      .select("game rating")
      .populate("game", "genres")
      .lean(),
    WishlistItem.find({ user: userId }).select("game").lean(),
  ]);

  const excludeIds = [
    ...libraryEntries.map((entry) => entry.game?._id).filter(Boolean),
    ...wishlistItems.map((item) => item.game),
  ];

  // Collect genres from the user's library, weighting highly-rated games.
  const genreScores = new Map();
  for (const entry of libraryEntries) {
    const weight = entry.rating ? entry.rating : 5;
    for (const genre of entry.game?.genres ?? []) {
      genreScores.set(genre, (genreScores.get(genre) ?? 0) + weight);
    }
  }
  const topGenres = [...genreScores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([genre]) => genre);

  const filter = {};
  if (excludeIds.length > 0) {
    filter._id = { $nin: excludeIds };
  }
  if (user?.platform && Object.hasOwn(PLATFORM_GROUPS, user.platform)) {
    filter.platforms = { $in: PLATFORM_GROUPS[user.platform] };
  }
  if (topGenres.length > 0) {
    filter.genres = { $in: topGenres };
  }

  let games = await Game.find(filter)
    .select("-description")
    .sort({ totalRatingCount: -1, totalRating: -1, _id: 1 })
    .limit(limit);

  // Fall back to platform-only or overall popular if genre filter was too narrow.
  if (games.length === 0 && topGenres.length > 0) {
    delete filter.genres;
    games = await Game.find(filter)
      .select("-description")
      .sort({ totalRatingCount: -1, totalRating: -1, _id: 1 })
      .limit(limit);
  }

  response.json({ games });
}
