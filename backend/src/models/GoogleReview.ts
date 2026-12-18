import mongoose, { Schema, type Document } from "mongoose";

export interface IGoogleReview extends Document {
  reviewerName: string;
  rating: number;
  reviewText: string;
  reviewDate: string;
  isPublished: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const googleReviewSchema = new Schema<IGoogleReview>(
  {
    reviewerName: { type: String, required: true, trim: true, maxlength: 120 },
    rating: { type: Number, required: true, min: 1, max: 5 },
    reviewText: { type: String, required: true, trim: true, maxlength: 2000 },
    reviewDate: { type: String, default: "", trim: true, maxlength: 40 },
    isPublished: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

googleReviewSchema.index({ sortOrder: 1, createdAt: 1 });
googleReviewSchema.index({ isPublished: 1, sortOrder: 1, createdAt: 1 });

export const GoogleReview = mongoose.model<IGoogleReview>(
  "GoogleReview",
  googleReviewSchema
);
