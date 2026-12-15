import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { runWithTransaction } from "../config/db.js";
import {
  requireAdminAuth,
  requireCsrfProtection,
} from "../middleware/auth.js";
import { Booking } from "../models/Booking.js";
import { nextReferenceNumber } from "../models/Counter.js";
import type { ITariffSnapshot } from "../models/Enquiry.js";
import { RoomTariff } from "../models/RoomTariff.js";
import { SiteSettings } from "../models/SiteSettings.js";
import {
  assertRoomCapacityAvailable,
  lockRoomTypesInOrder,
} from "../services/availability.service.js";
import { buildTariffSnapshot } from "../services/tariff.service.js";
import {
  buildBookingStayStatusFilter,
  calculateNights,
  deriveBookingStayStatus,
  getHotelTodayIso,
  validateStayDates,
} from "../utils/dates.js";
import {
  asyncHandler,
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../utils/errors.js";
import { serializeBooking } from "../utils/serializers.js";

const router = Router();

router.use(requireAdminAuth, requireCsrfProtection);

const createBookingSchema = z.object({
  guestName: z.string().trim().min(1, "Guest name is required.").max(120),
  phone: z
    .string()
    .trim()
    .min(7, "Please enter a valid contact phone number.")
    .max(30),
  email: z
    .string()
    .trim()
    .max(160)
    .nullish()
    .transform((val) => val ?? "")
    .refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
      message: "Please enter a valid email address.",
    }),
  roomTypeId: z.string().trim().min(1, "Room type is required."),
  tariffId: z
    .string()
    .trim()
    .max(120)
    .nullish()
    .transform((val) => val || undefined),
  checkIn: z.string().trim(),
  checkOut: z.string().trim(),
  quantity: z.coerce.number().int().min(1).max(50),
  adults: z.coerce.number().int().min(1).max(30).optional().default(2),
  children: z.coerce.number().int().min(0).max(30).optional().default(0),
  source: z.enum(["phone", "walk_in", "direct"]).optional().default("phone"),
  internalNotes: z.string().trim().max(2000).optional().default(""),
});

const updateBookingSchema = z.object({
  guestName: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().min(7).max(30).optional(),
  email: z
    .string()
    .trim()
    .max(160)
    .nullish()
    .refine((val) => val === undefined || val === null || !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
      message: "Please enter a valid email address.",
    }),
  roomTypeId: z.string().trim().min(1, "Room type is required."),
  tariffId: z
    .string()
    .trim()
    .max(120)
    .nullish()
    .transform((val) => val || undefined),
  checkIn: z.string().trim(),
  checkOut: z.string().trim(),
  quantity: z.coerce.number().int().min(1).max(50),
  internalNotes: z.string().trim().max(2000).optional().default(""),
});

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    const now = new Date();
    const today = getHotelTodayIso(now);
    const settingsDoc = await SiteSettings.findOne({ key: "primary" })
      .select("checkOutTime")
      .lean();
    const checkOutTime = settingsDoc?.checkOutTime || "10:00 AM";

    const search = String(req.query.search || "").trim();
    const scope = String(req.query.scope || "all").trim();
    const date = String(req.query.date || "").trim();
    const roomTypeId = String(req.query.roomTypeId || "all").trim();
    const status = String(req.query.status || "all").trim();
    const page = Math.max(1, Number(req.query.page || 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25) || 25));

    const query: Record<string, unknown> = {};
    if (search) {
      const re = new RegExp(escapeRegex(search), "i");
      query.$or = [
        { guestName: re },
        { phone: re },
        { reference: re },
        { email: re },
      ];
    }

    const statusFilterClause = buildBookingStayStatusFilter(
      status,
      checkOutTime,
      now
    );
    if (statusFilterClause) {
      Object.assign(query, statusFilterClause);
    }

    if (roomTypeId !== "all") {
      if (!mongoose.isValidObjectId(roomTypeId)) {
        throw new BadRequestError("Invalid room type filter.");
      }
      query.roomTypeId = roomTypeId;
    }

    if (scope === "arrivals_today") {
      query.status = "confirmed";
      query.checkIn = today;
    } else if (scope === "departures_today") {
      query.status = "confirmed";
      query.checkOut = today;
    } else if (scope === "upcoming") {
      query.status = "confirmed";
      query.checkOut = { $gt: today };
    }

    if (date) {
      query.$and = [
        ...(Array.isArray(query.$and) ? query.$and : []),
        {
          $or: [
            { checkIn: { $lte: date }, checkOut: { $gt: date } },
            { checkIn: date },
            { checkOut: date },
          ],
        },
      ];
    }

    const [total, items] = await Promise.all([
      Booking.countDocuments(query),
      Booking.find(query)
        .sort({ checkIn: 1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    res.json({
      today,
      checkOutTime,
      items: items.map((b) => serializeBooking(b, checkOutTime, now)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    const id = String(req.params.id || "");
    if (!mongoose.isValidObjectId(id)) {
      throw new NotFoundError("Booking not found.");
    }
    const [booking, settingsDoc] = await Promise.all([
      Booking.findById(id),
      SiteSettings.findOne({ key: "primary" }).select("checkOutTime").lean(),
    ]);
    if (!booking) {
      throw new NotFoundError("Booking not found.");
    }
    res.json({
      booking: serializeBooking(booking, settingsDoc?.checkOutTime),
    });
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const parsed = createBookingSchema.parse(req.body);
    if (!mongoose.isValidObjectId(parsed.roomTypeId)) {
      throw new BadRequestError("Please select a valid room type.");
    }
    validateStayDates(parsed.checkIn, parsed.checkOut);

    const settingsDoc = await SiteSettings.findOne({ key: "primary" })
      .select("checkOutTime")
      .lean();
    const checkOutTime = settingsDoc?.checkOutTime || "10:00 AM";

    const created = await runWithTransaction(async (session) => {
      const lockedRooms = await lockRoomTypesInOrder(
        [parsed.roomTypeId],
        session
      );
      const roomType = lockedRooms.get(parsed.roomTypeId)!;

      await assertRoomCapacityAvailable(
        roomType,
        parsed.checkIn,
        parsed.checkOut,
        parsed.quantity,
        session
      );

      let tariffSnapshot: ITariffSnapshot | undefined;
      if (parsed.tariffId) {
        if (!mongoose.isValidObjectId(parsed.tariffId)) {
          throw new BadRequestError("Please select a valid tariff plan.");
        }
        const tariff = await RoomTariff.findOne({
          _id: parsed.tariffId,
          roomTypeId: roomType._id,
        }).session(session);
        if (!tariff) {
          throw new BadRequestError(
            "Selected tariff plan does not belong to this room type."
          );
        }
        const nights = calculateNights(parsed.checkIn, parsed.checkOut);
        tariffSnapshot = buildTariffSnapshot(tariff, nights, parsed.quantity);
      }

      const reference = await nextReferenceNumber(
        "booking",
        "HR",
        1000,
        session
      );

      const [doc] = await Booking.create(
        [
          {
            reference,
            guestName: parsed.guestName,
            phone: parsed.phone,
            email: parsed.email,
            roomTypeId: roomType._id,
            tariffSnapshot,
            checkIn: parsed.checkIn,
            checkOut: parsed.checkOut,
            quantity: parsed.quantity,
            adults: parsed.adults,
            children: parsed.children,
            status: "confirmed",
            source: parsed.source,
            internalNotes: parsed.internalNotes,
          },
        ],
        { session }
      );
      return doc;
    });

    res.status(201).json({ booking: serializeBooking(created, checkOutTime) });
  })
);

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || "");
    if (!mongoose.isValidObjectId(id)) {
      throw new NotFoundError("Booking not found.");
    }

    const parsed = updateBookingSchema.parse(req.body);
    if (!mongoose.isValidObjectId(parsed.roomTypeId)) {
      throw new BadRequestError("Please select a valid room type.");
    }

    const now = new Date();
    const today = getHotelTodayIso(now);
    const settingsDoc = await SiteSettings.findOne({ key: "primary" })
      .select("checkOutTime")
      .lean();
    const checkOutTime = settingsDoc?.checkOutTime || "10:00 AM";

    const updated = await runWithTransaction(async (session) => {
      const existing = await Booking.findById(id).session(session);
      if (!existing) {
        throw new NotFoundError("Booking not found.");
      }
      const { stayStatus } = deriveBookingStayStatus(
        existing,
        checkOutTime,
        now
      );
      if (stayStatus === "cancelled") {
        throw new ConflictError("Cancelled bookings cannot be modified.");
      }
      if (stayStatus === "departured") {
        throw new ConflictError(
          "Departured are read-only and cannot be edited."
        );
      }

      const allowPastCheckIn =
        existing.checkIn < today && parsed.checkIn === existing.checkIn;
      validateStayDates(parsed.checkIn, parsed.checkOut, { allowPastCheckIn });

      const lockedRooms = await lockRoomTypesInOrder(
        [existing.roomTypeId.toString(), parsed.roomTypeId],
        session
      );
      const targetRoom = lockedRooms.get(parsed.roomTypeId)!;

      await assertRoomCapacityAvailable(
        targetRoom,
        parsed.checkIn,
        parsed.checkOut,
        parsed.quantity,
        session,
        existing._id.toString()
      );

      if (parsed.guestName !== undefined) existing.guestName = parsed.guestName;
      if (parsed.phone !== undefined) existing.phone = parsed.phone;
      if (parsed.email !== undefined) existing.email = parsed.email ?? "";

      const nights = calculateNights(parsed.checkIn, parsed.checkOut);
      const roomChanged =
        existing.roomTypeId.toString() !== targetRoom._id.toString();

      if (parsed.tariffId) {
        if (!mongoose.isValidObjectId(parsed.tariffId)) {
          throw new BadRequestError("Please select a valid tariff plan.");
        }
        const tariff = await RoomTariff.findOne({
          _id: parsed.tariffId,
          roomTypeId: targetRoom._id,
        }).session(session);
        if (!tariff) {
          throw new BadRequestError(
            "Selected tariff plan does not belong to this room type."
          );
        }
        existing.tariffSnapshot = buildTariffSnapshot(
          tariff,
          nights,
          parsed.quantity
        );
      } else if (existing.tariffSnapshot && !roomChanged) {
        existing.tariffSnapshot = {
          tariffId: existing.tariffSnapshot.tariffId,
          mealPlanCode: existing.tariffSnapshot.mealPlanCode,
          mealPlanLabel: existing.tariffSnapshot.mealPlanLabel,
          inclusions: [...(existing.tariffSnapshot.inclusions || [])],
          nightlyRate: existing.tariffSnapshot.nightlyRate,
          nights,
          estimatedTotal:
            existing.tariffSnapshot.nightlyRate * nights * parsed.quantity,
          pricingBasis: "per_room_per_night",
        };
      } else if (roomChanged) {
        existing.tariffSnapshot = undefined;
      }

      existing.roomTypeId = targetRoom._id;
      existing.checkIn = parsed.checkIn;
      existing.checkOut = parsed.checkOut;
      existing.quantity = parsed.quantity;
      existing.internalNotes = parsed.internalNotes;

      await existing.save({ session });
      return existing;
    });

    res.json({ booking: serializeBooking(updated, checkOutTime, now) });
  })
);

router.post(
  "/:id/cancel",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || "");
    if (!mongoose.isValidObjectId(id)) {
      throw new NotFoundError("Booking not found.");
    }

    const now = new Date();
    const settingsDoc = await SiteSettings.findOne({ key: "primary" })
      .select("checkOutTime")
      .lean();
    const checkOutTime = settingsDoc?.checkOutTime || "10:00 AM";

    const cancelled = await runWithTransaction(async (session) => {
      const existing = await Booking.findById(id).session(session);
      if (!existing) {
        throw new NotFoundError("Booking not found.");
      }
      const { stayStatus } = deriveBookingStayStatus(
        existing,
        checkOutTime,
        now
      );
      if (stayStatus === "cancelled") {
        throw new ConflictError("This booking is already cancelled.");
      }
      if (stayStatus === "departured") {
        throw new ConflictError(
          "Departured are read-only and cannot be cancelled."
        );
      }

      await lockRoomTypesInOrder([existing.roomTypeId.toString()], session);

      const updated = await Booking.findOneAndUpdate(
        { _id: existing._id, status: "confirmed" },
        { $set: { status: "cancelled", cancelledAt: new Date() } },
        { new: true, session }
      );
      if (!updated) {
        throw new ConflictError("This booking is already cancelled.");
      }
      return updated;
    });

    res.json({ booking: serializeBooking(cancelled, checkOutTime, now) });
  })
);

export default router;
