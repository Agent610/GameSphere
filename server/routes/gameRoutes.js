// Routes mounted at /api/games (see app.js): the shared game catalog.

import express from "express";
import {
  createGame,
  getGame,
  getGameReviews,
  listGames,
  listGenres,
} from "../controllers/gameController.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

// Anyone can browse the catalog; adding a game requires a token.
router.get("/", listGames);
router.post("/", authMiddleware, createGame);
// Must come before /:gameId, or "genres" would be read as a game id.
router.get("/genres", listGenres);
router.get("/:gameId/reviews", getGameReviews);
router.get("/:gameId", getGame);

export default router;
