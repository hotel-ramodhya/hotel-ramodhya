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
import {
  Enquiry,
  type IPricingSnapshot,
  type ITariffSnapshot,
} from "../models/Enquiry.js";
import { RoomTariff } from "../models/RoomTariff.js";
import { RoomType } from "../models/RoomType.js";
import { SiteSettings } from "../models/SiteSettings.js";
import {
  buildEnquiryPdfData,
  renderGuestDocumentPdf,
} from "../services/pdf.service.js";
import {
  assertRoomCapacityAvailable,
  lockRoomTypesInOrder,
} from "../services/availability.service.js";
import {
  calculateRemainingBalance,
  calculateStayPricing,
  derivePaymentStatus,
  fromPaise,
  HOTEL_TAX_CONFIG,
  toPaise,
} from "../services/pricing.service.js";
import {
  buildTariffSnapshot,
  isTariffApplicableForDates,
} from "../services/tariff.service.js";
import {
  calculateNights,
  getHotelTodayIso,
  validateStayDates,
} from "../utils/dates.js";
import {
  asyncHandler,
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../utils/errors.js";
import { serializeBooking, serializeEnquiry } from "../utils/serializers.js";

const router = Router();

router.use(requireAdminAuth, requireCsrfProtection);

const updateEnquirySchema = z.object({
  status: z.enum(["new", "contacted", "confirmed", "closed"]).optional(),
  internalNotes: z.string().trim().max(2000).optional(),
});

const optionalNonNegativeAmount = z.preprocess((val) => {
  if (val === "" || val === null || val === undefined) return undefined;
  return val;
}, z.coerce.number({ invalid_type_error: "Amount must be a valid number." }).finite("Amount must be a valid number.").min(0, "Amount cannot be negative.").max(10000000, "Amount exceeds maximum allowed limit.").optional());

const confirmEnquirySchema = z.object({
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
  quantity: z.coerce.number().int().min(1).max(50).default(1),
  adults: z.coerce.number().int().min(1).max(30).optional().default(2),
  children: z.coerce.number().int().min(0).max(30).optional().default(0),
  internalNotes: z.string().trim().max(2000).optional().default(""),
  customRoomPrice: optionalNonNegativeAmount,
  applyGst: z.boolean().optional().default(true),
  advancePaid: optionalNonNegativeAmount,
  idempotencyKey: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((val) => val || undefined),
});

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    const status = String(req.query.status || "all").trim();
    const search = String(req.query.search || "").trim();
    const page = Math.max(1, Number(req.query.page || 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25) || 25));

    const query: Record<string, unknown> = {};
    if (
      status === "new" ||
      status === "contacted" ||
      status === "confirmed" ||
      status === "closed"
    ) {
      query.status = status;
    }

    if (search) {
      const re = new RegExp(escapeRegex(search), "i");
      query.$or = [
        { guestName: re },
        { phone: re },
        { reference: re },
        { email: re },
      ];
    }

    const [total, items, newCount] = await Promise.all([
      Enquiry.countDocuments(query),
      Enquiry.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Enquiry.countDocuments({ status: "new" }),
    ]);

    res.json({
      items: items.map(serializeEnquiry),
      newCount,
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
  "/:id/summary-pdf",
  asyncHandler(async (req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    const id = String(req.params.id || "");
    if (!mongoose.isValidObjectId(id)) {
      throw new NotFoundError("Enquiry not found.");
    }

    const [enquiry, settingsDoc] = await Promise.all([
      Enquiry.findById(id),
      SiteSettings.findOne({ key: "primary" }),
    ]);
    if (!enquiry) {
      throw new NotFoundError("Enquiry not found.");
    }

    const [roomType, linkedBooking] = await Promise.all([
      enquiry.roomTypeId
        ? RoomType.findById(enquiry.roomTypeId).select("name").lean()
        : Promise.resolve(null),
      enquiry.linkedBookingId
        ? Booking.findById(enquiry.linkedBookingId).select("reference").lean()
        : Promise.resolve(null),
    ]);

    const pdfData = buildEnquiryPdfData({
      enquiry,
      roomName: roomType?.name || enquiry.preferredRoomName || "Preferred Room",
      linkedBookingReference: linkedBooking?.reference,
      settings: settingsDoc,
    });
    const pdfBuffer = await renderGuestDocumentPdf(pdfData);

    const safeRef = (enquiry.reference || enquiry._id.toString()).replace(
      /[^A-Za-z0-9_-]/g,
      "-"
    );

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Hotel-Ramodhya-Enquiry-${safeRef}.pdf"`
    );
    res.send(pdfBuffer);
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    const id = String(req.params.id || "");
    if (!mongoose.isValidObjectId(id)) {
      throw new NotFoundError("Enquiry not found.");
    }
    const enquiry = await Enquiry.findById(id);
    if (!enquiry) {
      throw new NotFoundError("Enquiry not found.");
    }
    res.json({ enquiry: serializeEnquiry(enquiry) });
  })
);

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || "");
    if (!mongoose.isValidObjectId(id)) {
      throw new NotFoundError("Enquiry not found.");
    }
    const parsed = updateEnquirySchema.parse(req.body);

    const existing = await Enquiry.findById(id);
    if (!existing) {
      throw new NotFoundError("Enquiry not found.");
    }

    if (
      parsed.status === "confirmed" &&
      !existing.linkedBookingId &&
      existing.status !== "confirmed"
    ) {
      throw new BadRequestError(
        "Use \"Confirm as Booking\" so availability is checked and a linked reservation is created."
      );
    }

    if (
      existing.linkedBookingId &&
      parsed.status &&
      parsed.status !== "confirmed"
    ) {
      throw new ConflictError(
        "This enquiry is linked to a confirmed booking and cannot be moved to another status."
      );
    }

    if (parsed.status !== undefined) existing.status = parsed.status;
    if (parsed.internalNotes !== undefined) {
      existing.internalNotes = parsed.internalNotes;
    }

    await existing.save();
    res.json({ enquiry: serializeEnquiry(existing) });
  })
);

router.post(
  "/:id/confirm",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id || "");
    if (!mongoose.isValidObjectId(id)) {
      throw new NotFoundError("Enquiry not found.");
    }

    const parsed = confirmEnquirySchema.parse(req.body);
    if (!mongoose.isValidObjectId(parsed.roomTypeId)) {
      throw new BadRequestError("Please select a valid room type.");
    }
    validateStayDates(parsed.checkIn, parsed.checkOut);
    const today = getHotelTodayIso();
    if (parsed.checkIn < today) {
      throw new BadRequestError("Check-in date cannot be in the past.");
    }

    const result = await runWithTransaction(async (session) => {
      const enquiry = await Enquiry.findById(id).session(session);
      if (!enquiry) {
        throw new NotFoundError("Enquiry not found.");
      }
      if (enquiry.linkedBookingId || enquiry.status === "confirmed") {
        throw new ConflictError(
          "This enquiry has already been confirmed and linked to a booking."
        );
      }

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

      const nights = calculateNights(parsed.checkIn, parsed.checkOut);
      const gstRate = parsed.applyGst ? HOTEL_TAX_CONFIG.gstRate : 0;
      const customRoomPrice =
        parsed.customRoomPrice !== undefined
          ? fromPaise(toPaise(parsed.customRoomPrice))
          : undefined;
      const advancePaid = fromPaise(toPaise(parsed.advancePaid ?? 0));

      let tariffSnapshot: ITariffSnapshot | undefined;
      let pricingSnapshot: IPricingSnapshot;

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
        if (!isTariffApplicableForDates(tariff, parsed.checkIn, parsed.checkOut)) {
          throw new BadRequestError(
            "Selected tariff plan is inactive or does not cover the full stay dates."
          );
        }
        const pricingMode = tariff.pricingMode || "package";
        const effectiveRoomRate =
          pricingMode === "addon" && customRoomPrice !== undefined
            ? customRoomPrice
            : roomType.displayedRate;
        const effectiveTariffRate =
          pricingMode === "package" && customRoomPrice !== undefined
            ? customRoomPrice
            : tariff.nightlyRate;

        pricingSnapshot = calculateStayPricing({
          roomNightlyRate: effectiveRoomRate,
          tariffNightlyRate: effectiveTariffRate,
          tariffPricingMode: pricingMode,
          nights,
          rooms: parsed.quantity,
          planCode: tariff.mealPlanCode,
          planLabel: tariff.label,
          gstRate,
        });
        tariffSnapshot = buildTariffSnapshot(
          { ...tariff.toObject(), nightlyRate: effectiveTariffRate },
          nights,
          parsed.quantity,
          pricingSnapshot
        );
      } else if (
        enquiry.tariffSnapshot &&
        (!enquiry.roomTypeId ||
          enquiry.roomTypeId.toString() === roomType._id.toString())
      ) {
        const sameQuoteScope =
          Boolean(enquiry.pricingSnapshot) &&
          enquiry.checkIn === parsed.checkIn &&
          enquiry.checkOut === parsed.checkOut &&
          parsed.quantity === 1 &&
          customRoomPrice === undefined &&
          parsed.applyGst ===
            ((enquiry.pricingSnapshot?.gstRate ?? HOTEL_TAX_CONFIG.gstRate) > 0);

        if (sameQuoteScope && enquiry.pricingSnapshot) {
          pricingSnapshot = enquiry.pricingSnapshot;
          tariffSnapshot = enquiry.tariffSnapshot;
        } else {
          const pricingMode = enquiry.tariffSnapshot.pricingMode || "package";
          const baseRoomRate =
            pricingMode === "addon" && customRoomPrice !== undefined
              ? customRoomPrice
              : enquiry.pricingSnapshot?.perNightRoomCharge ?? roomType.displayedRate;
          const baseTariffRate =
            pricingMode === "package" && customRoomPrice !== undefined
              ? customRoomPrice
              : enquiry.tariffSnapshot.nightlyRate;

          pricingSnapshot = calculateStayPricing({
            roomNightlyRate: baseRoomRate,
            tariffNightlyRate: baseTariffRate,
            tariffPricingMode: pricingMode,
            nights,
            rooms: parsed.quantity,
            planCode: enquiry.tariffSnapshot.mealPlanCode,
            planLabel: enquiry.tariffSnapshot.mealPlanLabel,
            gstRate,
          });
          tariffSnapshot = {
            tariffId: enquiry.tariffSnapshot.tariffId,
            mealPlanCode: enquiry.tariffSnapshot.mealPlanCode,
            mealPlanLabel: enquiry.tariffSnapshot.mealPlanLabel,
            inclusions: [...(enquiry.tariffSnapshot.inclusions || [])],
            nightlyRate: baseTariffRate,
            pricingMode,
            nights,
            estimatedTotal: pricingSnapshot.total,
            subtotal: pricingSnapshot.subtotal,
            gstRate: pricingSnapshot.gstRate,
            gstPercent: pricingSnapshot.gstPercent,
            gstAmount: pricingSnapshot.gstAmount,
            total: pricingSnapshot.total,
            pricingBasis: "per_room_per_night",
          };
        }
      } else {
        pricingSnapshot = calculateStayPricing({
          roomNightlyRate:
            customRoomPrice !== undefined
              ? customRoomPrice
              : roomType.displayedRate,
          nights,
          rooms: parsed.quantity,
          planCode: "EP",
          planLabel: "Room Only (EP)",
          gstRate,
        });
      }

      if (toPaise(advancePaid) > toPaise(pricingSnapshot.total)) {
        throw new BadRequestError(
          `Advance payment cannot exceed the grand total (${pricingSnapshot.total}).`
        );
      }

      const remainingBalance = calculateRemainingBalance(
        pricingSnapshot.total,
        advancePaid
      );
      const paymentStatus = derivePaymentStatus(
        pricingSnapshot.total,
        advancePaid
      );

      const reference = await nextReferenceNumber(
        "booking",
        "HR",
        1000,
        session
      );

      const [booking] = await Booking.create(
        [
          {
            reference,
            ...(parsed.idempotencyKey
              ? { createIdempotencyKey: parsed.idempotencyKey }
              : {}),
            guestName: parsed.guestName,
            phone: parsed.phone,
            email: parsed.email,
            roomTypeId: roomType._id,
            tariffSnapshot,
            pricingSnapshot,
            ...(customRoomPrice !== undefined
              ? { customPrice: customRoomPrice }
              : {}),
            applyGst: parsed.applyGst,
            advancePaid,
            remainingBalance,
            paymentStatus,
            payments:
              advancePaid > 0
                ? [
                    {
                      amount: advancePaid,
                      method: "Advance",
                      note: "Initial advance payment",
                      idempotencyKey: "initial-advance",
                      recordedAt: new Date(),
                    },
                  ]
                : [],
            checkIn: parsed.checkIn,
            checkOut: parsed.checkOut,
            quantity: parsed.quantity,
            adults: parsed.adults,
            children: parsed.children,
            status: "confirmed",
            source: "enquiry",
            linkedEnquiryId: enquiry._id,
            internalNotes: parsed.internalNotes,
          },
        ],
        { session }
      );

      enquiry.status = "confirmed";
      enquiry.linkedBookingId = booking._id;
      await enquiry.save({ session });

      return { booking, enquiry };
    });

    const settingsDoc = await SiteSettings.findOne({ key: "primary" })
      .select("checkOutTime")
      .lean();

    res.status(201).json({
      booking: serializeBooking(result.booking, settingsDoc?.checkOutTime),
      enquiry: serializeEnquiry(result.enquiry),
    });
  })
);

export default router;
