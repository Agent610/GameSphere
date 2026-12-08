// A comment on a social feed post.

import mongoose from "mongoose";

const { Schema, model } = mongoose;

const commentSchema = new Schema(
  {
    post: { type: Schema.Types.ObjectId, ref: "Post", required: true },
    author: { type: Schema.Types.ObjectId, ref: "User", required: true },
    content: { type: String, required: true, trim: true, maxlength: 1000 },
  },
  { timestamps: true },
);

// Listing comments on a post, oldest first (or newest first).
commentSchema.index({ post: 1, createdAt: 1 });
commentSchema.index({ author: 1 });

export const Comment = model("Comment", commentSchema);
