import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { runWithTransaction } from "../config/db.js";
import {
  requireAdminAuth,
  requireCsrfProtection,
} from "../middleware/auth.js";
import { GoogleReview } from "../models/GoogleReview.js";
import {
  DEFAULT_GOOGLE_MAPS_LISTING_URL,
  SiteSettings,
} from "../models/SiteSettings.js";
import { seedDefaultHotelData } from "../services/seed.service.js";
import { isValidIsoDate } from "../utils/dates.js";
import {
  asyncHandler,
  BadRequestError,
  NotFoundError,
} from "../utils/errors.js";
import {
  serializeAdminGoogleReview,
  serializeGoogleReviewsSettings,
} from "../utils/serializers.js";

const router = Router();

router.use(requireAdminAuth, requireCsrfProtection);

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

const googleReviewsSettingsSchema = z.object({
  showOnHome: z.boolean().default(false),
  overallRating: z.preprocess(
    (val) => (typeof val === "string" ? val.trim() : val),
    z.coerce
      .number({ invalid_type_error: "Overall Google rating must be a number." })
      .min(1, "Overall Google rating must be between 1.0 and 5.0.")
      .max(5, "Overall Google rating must be between 1.0 and 5.0.")
      .refine(
        (val) => Math.abs(val * 10 - Math.round(val * 10)) < 1e-6,
        "Overall Google rating can have at most one decimal place."
      )
      .transform((val) => Math.round(val * 10) / 10)
  ),
  totalReviewCount: z
    .preprocess((val) => {
      if (val === "" || val === null || val === undefined) return null;
      return typeof val === "string" ? Number(val.trim()) : Number(val);
    }, z.number({ invalid_type_error: "Total review count must be a whole number." }).int("Total review count must be a whole number.").min(0, "Total review count cannot be negative.").max(10000000).nullable())
    .default(null),
  mapsListingUrl: z
    .string()
    .trim()
    .max(600)
    .default(DEFAULT_GOOGLE_MAPS_LISTING_URL)
    .transform((val) => val || DEFAULT_GOOGLE_MAPS_LISTING_URL)
    .refine(isValidHttpUrl, "Please enter a valid Google Maps listing URL (http:// or https://)."),
  writeReviewUrl: z
    .string()
    .trim()
    .max(600)
    .optional()
    .default("")
    .refine(
      (val) => !val || isValidHttpUrl(val),
      'Please enter a valid "Write a Google review" URL (http:// or https://).'
    ),
});

const googleReviewInputSchema = z.object({
  reviewerName: z
    .string()
    .trim()
    .min(1, "Reviewer display name is required.")
    .max(120),
  rating: z.coerce
    .number({ invalid_type_error: "Rating must be a whole number from 1 to 5." })
    .int("Rating must be a whole number from 1 to 5.")
    .min(1, "Rating must be between 1 and 5 stars.")
    .max(5, "Rating must be between 1 and 5 stars."),
  reviewText: z
    .string()
    .trim()
    .min(1, "Review text is required.")
    .max(2000),
  reviewDate: z
    .string()
    .trim()
    .max(40)
    .optional()
    .default("")
    .refine(
      (val) => !val || isValidIsoDate(val),
      "Review date must be a valid date (YYYY-MM-DD)."
    ),
  isPublished: z.boolean().default(true),
});

const reorderSchema = z.object({
  orderedIds: z.array(z.string().trim().min(1)).min(1),
});

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    let settings = await SiteSettings.findOne({ key: "primary" });
    if (!settings) {
      await seedDefaultHotelData();
      settings = await SiteSettings.findOne({ key: "primary" });
    }
    const items = await GoogleReview.find({}).sort({ sortOrder: 1, createdAt: 1 });
    res.json({
      settings: serializeGoogleReviewsSettings(settings?.googleReviews),
      items: items.map(serializeAdminGoogleReview),
    });
  })
);

router.put(
  "/settings",
  asyncHandler(async (req, res) => {
    const parsed = googleReviewsSettingsSchema.parse(req.body);
    let existing = await SiteSettings.findOne({ key: "primary" });
    if (!existing) {
      await seedDefaultHotelData();
      existing = await SiteSettings.findOne({ key: "primary" });
    }

    const updated = await SiteSettings.findOneAndUpdate(
      { key: "primary" },
      {
        $set: {
          googleReviews: {
            showOnHome: parsed.showOnHome,
            overallRating: parsed.overallRating,
            totalReviewCount: parsed.totalReviewCount,
            mapsListingUrl: parsed.mapsListingUrl,
            writeReviewUrl: parsed.writeReviewUrl,
          },
        },
      },
      { new: true }
    );

    res.json({
      settings: serializeGoogleReviewsSettings(updated?.googleReviews),
    });
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const parsed = googleReviewInputSchema.parse(req.body);
    const created = await runWithTransaction(async (session) => {
      const existing = await GoogleReview.find({})
        .sort({ sortOrder: 1, createdAt: 1 })
        .select("_id")
        .session(session)
        .lean();

      if (existing.length > 0) {
        await GoogleReview.bulkWrite(
          existing.map((doc, idx) => ({
            updateOne: {
              filter: { _id: doc._id },
              update: { $set: { sortOrder: idx + 2 } },
            },
          })),
          { session }
        );
      }

      const [doc] = await GoogleReview.create(
        [
          {
            reviewerName: parsed.reviewerName,
            rating: parsed.rating,
            reviewText: parsed.reviewText,
            reviewDate: parsed.reviewDate,
            isPublished: parsed.isPublished,
            sortOrder: 1,
          },
        ],
        { session }
      );
      return doc;
    });

    res.status(201).json({ review: serializeAdminGoogleReview(created) });
  })
);

router.post(
  "/reorder",
  asyncHandler(async (req, res) => {
    const { orderedIds } = reorderSchema.parse(req.body);
    for (const id of orderedIds) {
      if (!mongoose.isValidObjectId(id)) {
        throw new BadRequestError("Invalid review ID in reorder list.");
      }
    }
    if (new Set(orderedIds).size !== orderedIds.length) {
      throw new BadRequestError("Duplicate review IDs in reorder list.");
    }

    const items = await runWithTransaction(async (session) => {
      const existing = await GoogleReview.find({})
        .sort({ sortOrder: 1, createdAt: 1 })
        .select("_id")
        .session(session)
        .lean();
      const existingSet = new Set(existing.map((d) => d._id.toString()));
      const validRequested = orderedIds.filter((id) => existingSet.has(id));
      const requestedSet = new Set(validRequested);
      const remainingIds = existing
        .map((d) => d._id.toString())
        .filter((id) => !requestedSet.has(id));
      const finalOrder = [...validRequested, ...remainingIds];

      if (finalOrder.length > 0) {
        await GoogleReview.bulkWrite(
          finalOrder.map((id, index) => ({
            updateOne: {
              filter: { _id: new mongoose.Types.ObjectId(id) },
              update: { $set: { sortOrder: index + 1 } },
            },
          })),
          { session }
        );
      }

      return GoogleReview.find({})
        .sort({ sortOrder: 1, createdAt: 1 })
        .session(session);
    });

    res.json({ items: items.map(serializeAdminGoogleReview) });
  })
);

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || "");
    if (!mongoose.isValidObjectId(id)) {
      throw new NotFoundError("Review not found.");
    }

    const parsed = googleReviewInputSchema.parse(req.body);
    const existing = await GoogleReview.findById(id);
    if (!existing) {
      throw new NotFoundError("Review not found.");
    }

    existing.reviewerName = parsed.reviewerName;
    existing.rating = parsed.rating;
    existing.reviewText = parsed.reviewText;
    existing.reviewDate = parsed.reviewDate;
    existing.isPublished = parsed.isPublished;
    await existing.save();

    res.json({ review: serializeAdminGoogleReview(existing) });
  })
);

router.post(
  "/:id/toggle-visibility",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || "");
    if (!mongoose.isValidObjectId(id)) {
      throw new NotFoundError("Review not found.");
    }

    const existing = await GoogleReview.findById(id);
    if (!existing) {
      throw new NotFoundError("Review not found.");
    }

    existing.isPublished = !existing.isPublished;
    await existing.save();

    res.json({ review: serializeAdminGoogleReview(existing) });
  })
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || "");
    if (!mongoose.isValidObjectId(id)) {
      throw new NotFoundError("Review not found.");
    }

    const deleted = await runWithTransaction(async (session) => {
      const removed = await GoogleReview.findByIdAndDelete(id).session(session);
      if (!removed) return null;

      const remaining = await GoogleReview.find({})
        .sort({ sortOrder: 1, createdAt: 1 })
        .select("_id")
        .session(session)
        .lean();

      if (remaining.length > 0) {
        await GoogleReview.bulkWrite(
          remaining.map((doc, idx) => ({
            updateOne: {
              filter: { _id: doc._id },
              update: { $set: { sortOrder: idx + 1 } },
            },
          })),
          { session }
        );
      }

      return removed;
    });

    if (!deleted) {
      throw new NotFoundError("Review not found.");
    }

    res.json({ ok: true });
  })
);

export default router;
