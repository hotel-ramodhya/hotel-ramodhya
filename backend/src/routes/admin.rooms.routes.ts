import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { runWithTransaction } from "../config/db.js";
import {
  requireAdminAuth,
  requireCsrfProtection,
} from "../middleware/auth.js";
import { RoomTariff } from "../models/RoomTariff.js";
import { RoomType } from "../models/RoomType.js";
import {
  getPeakConfirmedCommitment,
  getPeakConfirmedCommitmentsForRooms,
  lockRoomTypesInOrder,
} from "../services/availability.service.js";
import {
  markMediaAttached,
  safelyDeleteUnreferencedAssets,
} from "../services/media.service.js";
import {
  getTariffsForRoomsMap,
  syncRoomDisplayedRateFromTariffs,
} from "../services/tariff.service.js";
import {
  formatReadableDate,
  getHotelTodayIso,
  isValidIsoDate,
} from "../utils/dates.js";
import {
  asyncHandler,
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../utils/errors.js";
import {
  serializeAdminRoom,
  serializeRoomTariff,
} from "../utils/serializers.js";

const router = Router();

router.use(requireAdminAuth, requireCsrfProtection);

const photoSchema = z.object({
  url: z.string().trim().min(1, "Photo URL is required.").max(1000),
  publicId: z.string().trim().max(300).optional(),
  alt: z.string().trim().max(300).optional().default(""),
  label: z.string().trim().max(120).optional().default(""),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});

const roomInputSchema = z.object({
  name: z.string().trim().min(1, "Room name is required.").max(140),
  slug: z
    .string()
    .trim()
    .min(1, "Room slug is required.")
    .max(140)
    .transform((val) =>
      val
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
    )
    .refine((val) => val.length > 0, { message: "A valid room slug is required." }),
  isPublished: z.boolean().default(true),
  inventoryCount: z.coerce.number().int().min(0).max(500),
  maxAdults: z.coerce.number().int().min(1).max(20).default(2),
  maxChildren: z.coerce.number().int().min(0).max(20).default(1),
  bedDetails: z.string().trim().max(120).optional().default("Double / King Bed"),
  displayedRate: z.coerce.number().min(0).max(1000000),
  shortSummary: z.string().trim().max(500).optional().default(""),
  description: z.string().trim().max(4000).optional().default(""),
  highlights: z.array(z.string().trim().min(1).max(100)).max(12).optional(),
  features: z.array(z.string().trim().min(1).max(200)).max(40).default([]),
  photos: z.array(photoSchema).max(20).default([]),
  sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
});

const tariffInputSchema = z.object({
  mealPlanCode: z
    .string()
    .trim()
    .min(1, "Meal plan code is required (e.g. EP, CP, MAP).")
    .max(20)
    .transform((v) => v.toUpperCase()),
  label: z.string().trim().min(1, "Plan label is required.").max(120),
  inclusions: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  nightlyRate: z.coerce.number().min(0).max(1000000),
  pricingMode: z.enum(["package", "addon"]).optional().default("package"),
  validFrom: z
    .string()
    .trim()
    .nullish()
    .transform((v) => v || null),
  validTo: z
    .string()
    .trim()
    .nullish()
    .transform((v) => v || null),
  isActive: z.boolean().default(true),
  isDefault: z.boolean().default(false),
  sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
});

function validateTariffDates(validFrom: string | null, validTo: string | null) {
  if (validFrom && !isValidIsoDate(validFrom)) {
    throw new BadRequestError("Valid-from date must be a valid calendar date (YYYY-MM-DD).");
  }
  if (validTo && !isValidIsoDate(validTo)) {
    throw new BadRequestError("Valid-to date must be a valid calendar date (YYYY-MM-DD).");
  }
  if (validFrom && validTo && validTo < validFrom) {
    throw new BadRequestError(
      "Tariff end date cannot be earlier than start date."
    );
  }
}

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    const today = getHotelTodayIso();
    const rooms = await RoomType.find({}).sort({ sortOrder: 1, createdAt: 1 });
    const roomIds = rooms.map((r) => r._id.toString());

    const [commitmentsMap, tariffsMap] = await Promise.all([
      getPeakConfirmedCommitmentsForRooms(roomIds, today),
      getTariffsForRoomsMap(roomIds, { activeOnly: false }),
    ]);

    const serialized = rooms.map((room) => {
      const id = room._id.toString();
      return serializeAdminRoom(
        room,
        commitmentsMap.get(id),
        tariffsMap.get(id) || []
      );
    });

    res.json({ items: serialized });
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const parsed = roomInputSchema.parse(req.body);
    const existingSlug = await RoomType.findOne({ slug: parsed.slug });
    if (existingSlug) {
      throw new ConflictError("Another room type already uses this URL slug.");
    }

    const totalRooms = await RoomType.countDocuments();
    const room = await runWithTransaction(async (session) => {
      const [created] = await RoomType.create(
        [
          {
            slug: parsed.slug,
            name: parsed.name,
            hotelName: "Hotel Ramodhya",
            isPublished: parsed.isPublished,
            inventoryCount: parsed.inventoryCount,
            maxAdults: parsed.maxAdults,
            maxChildren: parsed.maxChildren,
            bedDetails: parsed.bedDetails || "Double / King Bed",
            displayedRate: Math.round(parsed.displayedRate),
            shortSummary:
              parsed.shortSummary ||
              parsed.description.slice(0, 220) ||
              `${parsed.name} at Hotel Ramodhya on Ram Path, Ayodhya.`,
            description: parsed.description,
            highlights:
              parsed.highlights && parsed.highlights.length > 0
                ? parsed.highlights
                : parsed.features.slice(0, 4),
            features: parsed.features,
            photos: parsed.photos,
            breadcrumbImage: parsed.photos[0],
            seo: {
              title: `${parsed.name} on Ram Path, Ayodhya | Hotel Ramodhya`,
              description:
                parsed.shortSummary ||
                `${parsed.name} at Hotel Ramodhya on Ram Path, Ayodhya.`,
              keywords: `${parsed.name} Ayodhya, Hotel Ramodhya`,
              ogTitle: `${parsed.name} | Hotel Ramodhya`,
              ogDescription:
                parsed.shortSummary ||
                `Explore ${parsed.name} details and check availability at Hotel Ramodhya.`,
              h1: parsed.name,
              h2: "Comfortable Stay on Ram Path, Ayodhya",
            },
            sortOrder: parsed.sortOrder ?? totalRooms + 1,
          },
        ],
        { session }
      );

      await markMediaAttached(
        parsed.photos.map((p) => p.publicId),
        session
      );
      return created;
    });

    res.status(201).json({
      room: serializeAdminRoom(room, { peakBooked: 0, peakDate: null }, []),
    });
  })
);

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || "");
    if (!mongoose.isValidObjectId(id)) {
      throw new NotFoundError("Room type not found.");
    }

    const parsed = roomInputSchema.parse(req.body);
    const today = getHotelTodayIso();

    const duplicateSlug = await RoomType.findOne({
      slug: parsed.slug,
      _id: { $ne: id },
    });
    if (duplicateSlug) {
      throw new ConflictError("Another room type already uses this URL slug.");
    }

    const { updated, removedPublicIds, commitment } = await runWithTransaction(
      async (session) => {
        const locked = await lockRoomTypesInOrder([id], session);
        const existing = locked.get(id)!;

        const peak = await getPeakConfirmedCommitment(id, today, session);
        if (parsed.inventoryCount < peak.peakBooked) {
          throw new ConflictError(
            `Cannot reduce inventory to ${parsed.inventoryCount}. ${
              peak.peakBooked
            } room(s) are already confirmed${
              peak.peakDate ? ` on ${formatReadableDate(peak.peakDate)}` : ""
            }.`
          );
        }

        const oldPublicIds = (existing.photos || [])
          .map((p) => p.publicId)
          .filter((pid): pid is string => Boolean(pid));
        const newPublicIdSet = new Set(
          parsed.photos
            .map((p) => p.publicId)
            .filter((pid): pid is string => Boolean(pid))
        );
        const removed = oldPublicIds.filter((pid) => !newPublicIdSet.has(pid));

        existing.slug = parsed.slug;
        existing.name = parsed.name;
        existing.isPublished = parsed.isPublished;
        existing.inventoryCount = parsed.inventoryCount;
        existing.maxAdults = parsed.maxAdults;
        existing.maxChildren = parsed.maxChildren;
        existing.bedDetails = parsed.bedDetails || existing.bedDetails;
        existing.displayedRate = Math.round(parsed.displayedRate);
        existing.shortSummary =
          parsed.shortSummary ||
          existing.shortSummary ||
          parsed.description.slice(0, 220);
        existing.description = parsed.description;
        existing.features = parsed.features;
        existing.highlights =
          parsed.highlights && parsed.highlights.length > 0
            ? parsed.highlights
            : parsed.features.slice(0, 4);
        existing.photos = parsed.photos;
        existing.breadcrumbImage = parsed.photos[0] || undefined;
        if (parsed.sortOrder !== undefined) {
          existing.sortOrder = parsed.sortOrder;
        }

        await existing.save({ session });
        await markMediaAttached(
          parsed.photos.map((p) => p.publicId),
          session
        );

        return {
          updated: existing,
          removedPublicIds: removed,
          commitment: peak,
        };
      }
    );

    await safelyDeleteUnreferencedAssets(removedPublicIds);
    const tariffs = await RoomTariff.find({ roomTypeId: updated._id }).sort({
      sortOrder: 1,
      createdAt: 1,
    });

    res.json({ room: serializeAdminRoom(updated, commitment, tariffs) });
  })
);

router.post(
  "/:id/toggle-visibility",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || "");
    if (!mongoose.isValidObjectId(id)) {
      throw new NotFoundError("Room type not found.");
    }

    const room = await RoomType.findById(id);
    if (!room) {
      throw new NotFoundError("Room type not found.");
    }

    room.isPublished = !room.isPublished;
    await room.save();

    const [commitment, tariffs] = await Promise.all([
      getPeakConfirmedCommitment(id, getHotelTodayIso()),
      RoomTariff.find({ roomTypeId: room._id }).sort({
        sortOrder: 1,
        createdAt: 1,
      }),
    ]);
    res.json({ room: serializeAdminRoom(room, commitment, tariffs) });
  })
);

router.post(
  "/:roomId/tariffs",
  asyncHandler(async (req, res) => {
    const roomId = String(req.params.roomId || "");
    if (!mongoose.isValidObjectId(roomId)) {
      throw new NotFoundError("Room type not found.");
    }

    const room = await RoomType.findById(roomId);
    if (!room) {
      throw new NotFoundError("Room type not found.");
    }

    const parsed = tariffInputSchema.parse(req.body);
    validateTariffDates(parsed.validFrom, parsed.validTo);

    const existingCount = await RoomTariff.countDocuments({
      roomTypeId: room._id,
    });

    const created = await runWithTransaction(async (session) => {
      if (parsed.isDefault) {
        await RoomTariff.updateMany(
          { roomTypeId: room._id, isDefault: true },
          { $set: { isDefault: false } },
          { session }
        );
      }

      const [tariff] = await RoomTariff.create(
        [
          {
            roomTypeId: room._id,
            mealPlanCode: parsed.mealPlanCode,
            label: parsed.label,
            inclusions: parsed.inclusions,
            nightlyRate: Math.round(parsed.nightlyRate),
            pricingMode: parsed.pricingMode,
            validFrom: parsed.validFrom,
            validTo: parsed.validTo,
            isActive: parsed.isActive,
            isDefault: parsed.isDefault,
            sortOrder: parsed.sortOrder ?? existingCount + 1,
          },
        ],
        { session }
      );

      await syncRoomDisplayedRateFromTariffs(room._id, session);
      return tariff;
    });

    res
      .status(201)
      .json({ tariff: serializeRoomTariff(created, room.displayedRate) });
  })
);

router.patch(
  "/:roomId/tariffs/:tariffId",
  asyncHandler(async (req, res) => {
    const roomId = String(req.params.roomId || "");
    const tariffId = String(req.params.tariffId || "");
    if (
      !mongoose.isValidObjectId(roomId) ||
      !mongoose.isValidObjectId(tariffId)
    ) {
      throw new NotFoundError("Tariff not found.");
    }

    const parsed = tariffInputSchema.parse(req.body);
    validateTariffDates(parsed.validFrom, parsed.validTo);

    const updated = await runWithTransaction(async (session) => {
      const tariff = await RoomTariff.findOne({
        _id: tariffId,
        roomTypeId: roomId,
      }).session(session);

      if (!tariff) {
        throw new NotFoundError("Tariff not found.");
      }

      if (parsed.isDefault) {
        await RoomTariff.updateMany(
          { roomTypeId: roomId, _id: { $ne: tariff._id }, isDefault: true },
          { $set: { isDefault: false } },
          { session }
        );
      }

      tariff.mealPlanCode = parsed.mealPlanCode;
      tariff.label = parsed.label;
      tariff.inclusions = parsed.inclusions;
      tariff.nightlyRate = Math.round(parsed.nightlyRate);
      tariff.pricingMode = parsed.pricingMode;
      tariff.validFrom = parsed.validFrom;
      tariff.validTo = parsed.validTo;
      tariff.isActive = parsed.isActive;
      tariff.isDefault = parsed.isDefault;
      if (parsed.sortOrder !== undefined) {
        tariff.sortOrder = parsed.sortOrder;
      }

      await tariff.save({ session });
      await syncRoomDisplayedRateFromTariffs(roomId, session);
      return tariff;
    });

    const room = await RoomType.findById(roomId).select("displayedRate").lean();
    res.json({
      tariff: serializeRoomTariff(updated, room?.displayedRate ?? 0),
    });
  })
);

router.post(
  "/:roomId/tariffs/:tariffId/toggle",
  asyncHandler(async (req, res) => {
    const roomId = String(req.params.roomId || "");
    const tariffId = String(req.params.tariffId || "");
    if (
      !mongoose.isValidObjectId(roomId) ||
      !mongoose.isValidObjectId(tariffId)
    ) {
      throw new NotFoundError("Tariff not found.");
    }

    const updated = await runWithTransaction(async (session) => {
      const tariff = await RoomTariff.findOne({
        _id: tariffId,
        roomTypeId: roomId,
      }).session(session);
      if (!tariff) {
        throw new NotFoundError("Tariff not found.");
      }

      tariff.isActive = !tariff.isActive;
      await tariff.save({ session });
      await syncRoomDisplayedRateFromTariffs(roomId, session);
      return tariff;
    });

    const room = await RoomType.findById(roomId).select("displayedRate").lean();
    res.json({
      tariff: serializeRoomTariff(updated, room?.displayedRate ?? 0),
    });
  })
);

router.delete(
  "/:roomId/tariffs/:tariffId",
  asyncHandler(async (req, res) => {
    const roomId = String(req.params.roomId || "");
    const tariffId = String(req.params.tariffId || "");
    if (
      !mongoose.isValidObjectId(roomId) ||
      !mongoose.isValidObjectId(tariffId)
    ) {
      throw new NotFoundError("Tariff not found.");
    }

    await runWithTransaction(async (session) => {
      const deleted = await RoomTariff.findOneAndDelete({
        _id: tariffId,
        roomTypeId: roomId,
      }).session(session);
      if (!deleted) {
        throw new NotFoundError("Tariff not found.");
      }
      await syncRoomDisplayedRateFromTariffs(roomId, session);
    });

    res.json({ ok: true });
  })
);

export default router;
