// A "like" on a post: `user` liked `post`.
// Stored in its own collection so a post with many likes does not bloat the
// Post document, and a compound unique index prevents double-likes.

import mongoose from "mongoose";

const { Schema, model } = mongoose;

const postLikeSchema = new Schema(
  {
    post: { type: Schema.Types.ObjectId, ref: "Post", required: true },
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

postLikeSchema.index({ post: 1, user: 1 }, { unique: true });
postLikeSchema.index({ user: 1 });

export const PostLike = model("PostLike", postLikeSchema);
