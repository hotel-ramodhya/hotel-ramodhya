import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { publicEnquiryRateLimiter } from "../middleware/rateLimit.js";
import { Amenity } from "../models/Amenity.js";
import { AmenityCategory } from "../models/AmenityCategory.js";
import { Attraction, type IAttraction } from "../models/Attraction.js";
import { nextReferenceNumber } from "../models/Counter.js";
import { Enquiry } from "../models/Enquiry.js";
import { GoogleReview } from "../models/GoogleReview.js";
import { RoomType, type IRoomType } from "../models/RoomType.js";
import { SiteSettings, type ISiteSettings } from "../models/SiteSettings.js";
import { emitEnquiryCreated } from "../realtime/socket.js";
import {
  calculateAvailabilityForRooms,
  type RoomAvailabilitySource,
} from "../services/availability.service.js";
import {
  buildTariffSnapshot,
  getActiveTariffsForRoom,
  getTariffsForRoomsMap,
  isTariffCurrentlyValid,
  type TariffLike,
} from "../services/tariff.service.js";
import { calculateStayPricing } from "../services/pricing.service.js";
import {
  calculateNights,
  formatReadableDate,
  getHotelTodayIso,
  isValidIsoDate,
  validateStayDates,
} from "../utils/dates.js";
import {
  AppError,
  asyncHandler,
  NotFoundError,
} from "../utils/errors.js";
import {
  serializeGoogleReviewsSettings,
  serializePricingSnapshot,
  serializePublicGoogleReview,
  serializePublicTariff,
} from "../utils/serializers.js";

const router = Router();

const publicEnquirySchema = z.object({
  guestName: z.string().trim().min(2, "Please enter your full name.").max(120),
  phone: z
    .string()
    .trim()
    .min(7, "Please enter a valid contact or WhatsApp phone number.")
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
  roomId: z
    .string()
    .trim()
    .max(120)
    .nullish()
    .transform((val) => val || undefined),
  roomSlug: z.string().trim().max(140).optional().default(""),
  roomName: z.string().trim().max(140).optional().default(""),
  tariffId: z
    .string()
    .trim()
    .max(120)
    .nullish()
    .transform((val) => val || undefined),
  mealPlanCode: z
    .string()
    .trim()
    .toUpperCase()
    .max(30)
    .nullish()
    .transform((val) => val || undefined),
  expectedNightlyRate: z.coerce.number().min(0).optional(),
  checkIn: z.string().trim(),
  checkOut: z.string().trim(),
  adults: z.coerce.number().int().min(1).max(20).default(2),
  children: z.coerce.number().int().min(0).max(20).default(0),
  notes: z
    .string()
    .trim()
    .max(1000)
    .nullish()
    .transform((val) => val ?? ""),
  specialRequests: z
    .string()
    .trim()
    .max(1000)
    .nullish()
    .transform((val) => val ?? ""),
  website: z.string().optional().default(""),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
});

function serializePublicRoom(
  room: RoomAvailabilitySource,
  tariffs: TariffLike[] = [],
  nights = 1,
  useCurrentValidity = true
) {
  const todayIso = getHotelTodayIso();
  const preferredPool = useCurrentValidity
    ? tariffs.filter((t) => isTariffCurrentlyValid(t, todayIso))
    : tariffs;
  const candidateTariffs = preferredPool.length > 0 ? preferredPool : tariffs;
  const preferredTariff =
    candidateTariffs.find((t) => t.isDefault) ||
    candidateTariffs.find((t) => t.mealPlanCode === "EP") ||
    candidateTariffs[0];
  const displayedPricing = calculateStayPricing({
    roomNightlyRate: room.displayedRate,
    tariffNightlyRate: preferredTariff?.nightlyRate,
    tariffPricingMode: preferredTariff?.pricingMode,
    nights,
    rooms: 1,
    planCode: preferredTariff?.mealPlanCode || "EP",
    planLabel: preferredTariff?.label || "Room Only (EP)",
  });
  return {
    id: room._id.toString(),
    slug: room.slug,
    name: room.name,
    hotelName: room.hotelName,
    maxAdults: room.maxAdults,
    maxChildren: room.maxChildren,
    bedDetails: room.bedDetails,
    displayedRate: room.displayedRate,
    displayedPricing,
    shortSummary: room.shortSummary,
    description: room.description,
    highlights: room.highlights,
    features: room.features,
    cardImage: room.photos[0]?.url || "",
    cardImageAlt: room.photos[0]?.alt || room.name,
    breadcrumbImage: room.breadcrumbImage?.url || room.photos[0]?.url || "",
    bookingUrl: room.bookingUrl || "",
    galleryImages: room.photos.map((p) => ({
      src: p.url,
      alt: p.alt || room.name,
      label: p.label || "",
    })),
    tariffs: tariffs.map((t) =>
      serializePublicTariff(t, room.displayedRate, nights)
    ),
    seo: room.seo,
  };
}

type PublicAttractionSource = Pick<
  IAttraction,
  | "title"
  | "placeName"
  | "mapDestination"
  | "mapUrl"
  | "roadDistanceKm"
  | "subtitle"
  | "image"
  | "showOnHome"
> & { _id: mongoose.Types.ObjectId };

function serializePublicAttraction(attraction: PublicAttractionSource) {
  return {
    id: attraction._id.toString(),
    title: attraction.title,
    placeName: attraction.placeName,
    mapDestination: attraction.mapDestination,
    mapUrl: attraction.mapUrl,
    roadDistanceKm:
      typeof attraction.roadDistanceKm === "number" &&
      Number.isFinite(attraction.roadDistanceKm)
        ? attraction.roadDistanceKm
        : null,
    subtitle: attraction.subtitle,
    image: attraction.image?.url || "",
    imageAlt: attraction.image?.alt || attraction.title,
    showOnHome: attraction.showOnHome,
  };
}

type PublicSettingsSource = Pick<
  ISiteSettings,
  | "hotelName"
  | "locality"
  | "shortAddress"
  | "address"
  | "phonePrimary"
  | "phoneSecondary"
  | "email"
  | "whatsappUrl"
  | "directionsUrl"
  | "mapsEmbedUrl"
  | "priceRange"
  | "footerAbout"
  | "checkInTime"
  | "checkOutTime"
  | "earlyCheckInPolicy"
  | "cancellationPolicy"
  | "heroSlides"
  | "gallery"
>;

function serializePublicSettings(settings: PublicSettingsSource | null) {
  if (!settings) return null;
  return {
    hotelName: settings.hotelName,
    locality: settings.locality,
    shortAddress: settings.shortAddress,
    address: settings.address,
    phonePrimary: settings.phonePrimary,
    phoneSecondary: settings.phoneSecondary,
    email: settings.email,
    whatsappUrl: settings.whatsappUrl,
    directionsUrl: settings.directionsUrl,
    mapsEmbedUrl: settings.mapsEmbedUrl,
    priceRange: settings.priceRange,
    footerAbout: settings.footerAbout,
    checkInTime: settings.checkInTime,
    checkOutTime: settings.checkOutTime,
    earlyCheckInPolicy: settings.earlyCheckInPolicy,
    cancellationPolicy: settings.cancellationPolicy,
    heroSlides: [...settings.heroSlides]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((s) => ({
        src: s.url,
        alt: s.alt,
        title: s.title,
        subtitle: s.subtitle,
      })),
    gallery: [...settings.gallery]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((g) => ({
        src: g.url,
        alt: g.alt,
        showOnHome: g.showOnHome,
      })),
  };
}

async function fetchGroupedPublicAmenities() {
  const [categories, amenities] = await Promise.all([
    AmenityCategory.find({})
      .sort({ sortOrder: 1, createdAt: 1 })
      .select("_id name sortOrder")
      .lean(),
    Amenity.find({ isVisible: true })
      .sort({ sortOrder: 1, createdAt: 1 })
      .select("_id name description categoryId icon.url showOnHome")
      .lean(),
  ]);

  const categoryNameById = new Map(
    categories.map((c) => [c._id.toString(), c.name])
  );
  const grouped = new Map<
    string,
    Array<{
      id: string;
      name: string;
      description: string;
      icon: string;
      showOnHome: boolean;
      categoryId: string;
      categoryName: string;
    }>
  >();

  const flatAmenities = amenities.map((a) => {
    const catId = a.categoryId?.toString() || "";
    const catName = categoryNameById.get(catId) || "";
    const serialized = {
      id: a._id.toString(),
      name: a.name,
      description: a.description || "",
      icon: a.icon.url,
      showOnHome: Boolean(a.showOnHome),
      categoryId: catId,
      categoryName: catName,
    };
    if (catId && categoryNameById.has(catId)) {
      const list = grouped.get(catId) || [];
      list.push(serialized);
      grouped.set(catId, list);
    }
    return serialized;
  });

  const amenityCategories = categories
    .map((c) => ({
      id: c._id.toString(),
      name: c.name,
      sortOrder: c.sortOrder,
      amenities: grouped.get(c._id.toString()) || [],
    }))
    .filter((cat) => cat.amenities.length > 0);

  return { amenityCategories, amenities: flatAmenities };
}

router.get(
  "/health",
  asyncHandler(async (_req, res) => {
    res.json({
      ok: true,
      timezone: "Asia/Kolkata",
      today: getHotelTodayIso(),
    });
  })
);

function serializePublicGoogleReviewsPayload(
  settings: Pick<ISiteSettings, "googleReviews"> | null,
  publishedReviews: Array<{
    _id: mongoose.Types.ObjectId;
    reviewerName: string;
    rating: number;
    reviewText: string;
    reviewDate: string;
  }>
) {
  const displaySettings = serializeGoogleReviewsSettings(settings?.googleReviews);
  return {
    ...displaySettings,
    reviews: displaySettings.showOnHome
      ? publishedReviews.map(serializePublicGoogleReview)
      : [],
  };
}

router.get(
  "/api/public/bootstrap",
  asyncHandler(async (_req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    const [rooms, amenitiesPayload, attractions, settings, publishedReviews] =
      await Promise.all([
        RoomType.find({ isPublished: true })
          .sort({ sortOrder: 1, createdAt: 1 })
          .lean(),
        fetchGroupedPublicAmenities(),
        Attraction.find({ isPublished: true })
          .sort({ sortOrder: 1, createdAt: 1 })
          .lean(),
        SiteSettings.findOne({ key: "primary" }).lean(),
        GoogleReview.find({ isPublished: true })
          .sort({ sortOrder: 1, createdAt: 1 })
          .select("_id reviewerName rating reviewText reviewDate")
          .lean(),
      ]);

    const tariffsMap = await getTariffsForRoomsMap(
      rooms.map((r) => r._id),
      { activeOnly: true }
    );

    res.json({
      rooms: rooms.map((r) =>
        serializePublicRoom(r, tariffsMap.get(r._id.toString()) || [])
      ),
      amenityCategories: amenitiesPayload.amenityCategories,
      amenities: amenitiesPayload.amenities,
      attractions: attractions.map(serializePublicAttraction),
      settings: serializePublicSettings(settings),
      googleReviews: serializePublicGoogleReviewsPayload(
        settings,
        publishedReviews
      ),
    });
  })
);

router.get(
  "/api/public/google-reviews",
  asyncHandler(async (_req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    const [settings, publishedReviews] = await Promise.all([
      SiteSettings.findOne({ key: "primary" }).select("googleReviews").lean(),
      GoogleReview.find({ isPublished: true })
        .sort({ sortOrder: 1, createdAt: 1 })
        .select("_id reviewerName rating reviewText reviewDate")
        .lean(),
    ]);

    res.json({
      googleReviews: serializePublicGoogleReviewsPayload(
        settings,
        publishedReviews
      ),
    });
  })
);

router.get(
  "/api/public/rooms",
  asyncHandler(async (_req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    const rooms = await RoomType.find({ isPublished: true })
      .sort({
        sortOrder: 1,
        createdAt: 1,
      })
      .lean();
    const tariffsMap = await getTariffsForRoomsMap(
      rooms.map((r) => r._id),
      { activeOnly: true }
    );
    res.json({
      rooms: rooms.map((r) =>
        serializePublicRoom(r, tariffsMap.get(r._id.toString()) || [])
      ),
    });
  })
);

router.get(
  "/api/public/rooms/:slug",
  asyncHandler(async (req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    const slug = String(req.params.slug || "").toLowerCase();
    const room = await RoomType.findOne({ slug, isPublished: true }).lean();
    if (!room) {
      throw new NotFoundError("Room not found.");
    }

    const checkIn = String(req.query.checkIn || "").trim();
    const checkOut = String(req.query.checkOut || "").trim();
    const hasValidDates =
      isValidIsoDate(checkIn) &&
      isValidIsoDate(checkOut) &&
      checkOut > checkIn;
    const nights = hasValidDates ? calculateNights(checkIn, checkOut) : 1;

    const tariffs = await getActiveTariffsForRoom(
      room._id,
      hasValidDates ? checkIn : undefined,
      hasValidDates ? checkOut : undefined
    );

    const availabilityList = hasValidDates
      ? await calculateAvailabilityForRooms([room], checkIn, checkOut)
      : [];
    const roomAvailability = availabilityList[0];

    res.json({
      room: serializePublicRoom(room, tariffs, nights, !hasValidDates),
      ...(roomAvailability
        ? {
            availability: {
              status: roomAvailability.available > 0 ? "available" : "unavailable",
              available: roomAvailability.available,
              note:
                roomAvailability.available === 0
                  ? "Sold out for selected dates"
                  : roomAvailability.available === 1
                  ? "Limited availability — send a booking enquiry to confirm"
                  : "Available for selected dates",
            },
          }
        : {}),
    });
  })
);

router.get(
  "/api/public/availability",
  asyncHandler(async (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");

    const checkIn = String(req.query.checkIn || "").trim();
    const checkOut = String(req.query.checkOut || "").trim();
    const adults = Math.max(1, Math.min(20, Number(req.query.adults || 2) || 2));
    const children = Math.max(
      0,
      Math.min(20, Number(req.query.children || 0) || 0)
    );

    validateStayDates(checkIn, checkOut);
    const nights = calculateNights(checkIn, checkOut);

    const publishedRooms = await RoomType.find({ isPublished: true })
      .sort({
        sortOrder: 1,
        createdAt: 1,
      })
      .lean();

    const [summaries, tariffsMap] = await Promise.all([
      calculateAvailabilityForRooms(publishedRooms, checkIn, checkOut),
      getTariffsForRoomsMap(
        publishedRooms.map((r) => r._id),
        { activeOnly: true, checkIn, checkOut }
      ),
    ]);

    const availableRoomSlugs = summaries
      .filter((s) => s.available > 0)
      .map((s) => s.roomType.slug);
    const unavailableRoomSlugs = summaries
      .filter((s) => s.available === 0)
      .map((s) => s.roomType.slug);

    const roomsPayload = summaries.map((s) => ({
      slug: s.roomType.slug,
      name: s.roomType.name,
      status: s.available > 0 ? "available" : "unavailable",
      note:
        s.available === 0
          ? "Sold out for selected dates"
          : s.available === 1
          ? "Limited availability — send a booking enquiry to confirm"
          : "Available for booking enquiry",
      room: serializePublicRoom(
        s.roomType,
        tariffsMap.get(s.roomType._id.toString()) || [],
        nights,
        false
      ),
    }));

    const message =
      availableRoomSlugs.length > 0
        ? `Rooms available for ${formatReadableDate(
            checkIn
          )} – ${formatReadableDate(checkOut)} (${nights} ${
            nights === 1 ? "night" : "nights"
          }). Select a room to send a booking enquiry.`
        : `No rooms are available for ${formatReadableDate(
            checkIn
          )} – ${formatReadableDate(
            checkOut
          )}. Please adjust your dates or contact our front desk directly.`;

    res.json({
      query: { checkIn, checkOut, adults, children },
      nights,
      availableRoomSlugs,
      unavailableRoomSlugs,
      rooms: roomsPayload,
      message,
    });
  })
);

router.get(
  "/api/public/amenities",
  asyncHandler(async (_req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    const payload = await fetchGroupedPublicAmenities();
    res.json(payload);
  })
);

router.get(
  "/api/public/attractions",
  asyncHandler(async (_req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    const attractions = await Attraction.find({ isPublished: true })
      .sort({
        sortOrder: 1,
        createdAt: 1,
      })
      .lean();
    res.json({
      attractions: attractions.map(serializePublicAttraction),
    });
  })
);

router.get(
  "/api/public/gallery",
  asyncHandler(async (_req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    const settings = await SiteSettings.findOne({ key: "primary" }).lean();
    const gallery = settings
      ? [...settings.gallery]
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((g) => ({
            src: g.url,
            alt: g.alt,
            showOnHome: g.showOnHome,
          }))
      : [];
    res.json({ gallery });
  })
);

router.get(
  "/api/public/settings",
  asyncHandler(async (_req, res) => {
    res.setHeader("Cache-Control", "no-store, private");
    const settings = await SiteSettings.findOne({ key: "primary" }).lean();
    res.json({ settings: serializePublicSettings(settings) });
  })
);

router.post(
  "/api/public/enquiries",
  publicEnquiryRateLimiter,
  asyncHandler(async (req, res) => {
    const parsed = publicEnquirySchema.parse(req.body);

    // Honeypot triggered -> silently return success without creating record
    if (parsed.website && parsed.website.trim().length > 0) {
      res.status(200).json({
        ok: true,
        message:
          "Thank you. Your booking enquiry has been received by our front desk team.",
      });
      return;
    }

    validateStayDates(parsed.checkIn, parsed.checkOut);
    const nights = calculateNights(parsed.checkIn, parsed.checkOut);

    if (parsed.idempotencyKey) {
      const existing = await Enquiry.findOne({
        idempotencyKey: parsed.idempotencyKey,
      }).select("reference");
      if (existing) {
        res.status(200).json({
          ok: true,
          deduplicated: true,
          reference: existing.reference,
          message:
            "Your booking enquiry has been received by our front desk team, who will confirm availability separately.",
        });
        return;
      }
    }

    let matchedRoom = null;
    if (parsed.roomId) {
      if (mongoose.isValidObjectId(parsed.roomId)) {
        matchedRoom = await RoomType.findOne({
          _id: parsed.roomId,
          isPublished: true,
        });
      }
      if (!matchedRoom) {
        throw new AppError(
          409,
          "The selected room type is no longer available on our website. Please select another room type and try again.",
          "ROOM_UNAVAILABLE"
        );
      }
    } else if (parsed.roomSlug) {
      matchedRoom = await RoomType.findOne({
        slug: parsed.roomSlug,
        isPublished: true,
      });
    }

    if ((parsed.roomId || parsed.roomSlug) && !matchedRoom) {
      throw new AppError(
        409,
        "The selected room type is no longer available on our website. Please select another room type and try again.",
        "ROOM_UNAVAILABLE"
      );
    }

    const activeTariffs = matchedRoom
      ? await getActiveTariffsForRoom(
          matchedRoom._id,
          parsed.checkIn,
          parsed.checkOut
        )
      : [];

    let chosenTariff: TariffLike | undefined;
    if (parsed.tariffId) {
      if (!mongoose.isValidObjectId(parsed.tariffId)) {
        throw new AppError(
          409,
          "The selected meal plan is no longer available for your stay dates. Please select an available plan and submit again.",
          "TARIFF_UNAVAILABLE",
          {
            availableTariffs: activeTariffs.map((t) =>
              serializePublicTariff(t, matchedRoom?.displayedRate ?? 0, nights)
            ),
          }
        );
      }
      chosenTariff = activeTariffs.find(
        (t) => t._id.toString() === parsed.tariffId
      );
      if (!chosenTariff) {
        throw new AppError(
          409,
          "The selected meal plan is no longer available for your stay dates. Please choose an available plan and submit again.",
          "TARIFF_UNAVAILABLE",
          {
            availableTariffs: activeTariffs.map((t) =>
              serializePublicTariff(t, matchedRoom?.displayedRate ?? 0, nights)
            ),
          }
        );
      }
      if (
        parsed.expectedNightlyRate !== undefined &&
        Math.round(parsed.expectedNightlyRate) !==
          Math.round(chosenTariff.nightlyRate)
      ) {
        throw new AppError(
          409,
          `The rate for ${chosenTariff.label} was updated to ₹${chosenTariff.nightlyRate.toLocaleString("en-IN")}/night. Please review the updated plan rate and submit again.`,
          "TARIFF_CHANGED",
          {
            availableTariffs: activeTariffs.map((t) =>
              serializePublicTariff(t, matchedRoom?.displayedRate ?? 0, nights)
            ),
          }
        );
      }
    } else if (parsed.mealPlanCode) {
      chosenTariff = activeTariffs.find(
        (t) => t.mealPlanCode === parsed.mealPlanCode
      );
      if (!chosenTariff && activeTariffs.length > 0) {
        throw new AppError(
          409,
          "The selected meal plan is no longer available for your stay dates. Please choose an available plan and submit again.",
          "TARIFF_UNAVAILABLE",
          {
            availableTariffs: activeTariffs.map((t) =>
              serializePublicTariff(t, matchedRoom?.displayedRate ?? 0, nights)
            ),
          }
        );
      }
    } else if (activeTariffs.length > 0) {
      chosenTariff =
        activeTariffs.find((t) => t.isDefault) || activeTariffs[0];
    }

    const pricingSnapshot = matchedRoom
      ? calculateStayPricing({
          roomNightlyRate: matchedRoom.displayedRate,
          tariffNightlyRate: chosenTariff?.nightlyRate,
          tariffPricingMode: chosenTariff?.pricingMode,
          nights,
          rooms: 1,
          planCode: chosenTariff?.mealPlanCode || "EP",
          planLabel: chosenTariff?.label || "Room Only (EP)",
        })
      : undefined;

    const tariffSnapshot = chosenTariff
      ? buildTariffSnapshot(chosenTariff, nights, 1, pricingSnapshot)
      : undefined;

    const specialRequests = parsed.notes || parsed.specialRequests;
    const reference = await nextReferenceNumber("enquiry", "ENQ", 2000);

    try {
      const created = await Enquiry.create({
        reference,
        idempotencyKey: parsed.idempotencyKey,
        guestName: parsed.guestName,
        phone: parsed.phone,
        email: parsed.email,
        roomTypeId: matchedRoom?._id,
        roomSlug: matchedRoom?.slug || parsed.roomSlug,
        preferredRoomName:
          matchedRoom?.name || parsed.roomName || "Premium Deluxe Room",
        tariffSnapshot,
        pricingSnapshot,
        checkIn: parsed.checkIn,
        checkOut: parsed.checkOut,
        adults: parsed.adults,
        children: parsed.children,
        specialRequests,
        status: "new",
      });

      emitEnquiryCreated({
        enquiryId: created._id.toString(),
        reference: created.reference,
        createdAt: created.createdAt.toISOString(),
      });

      res.status(201).json({
        ok: true,
        deduplicated: false,
        reference: created.reference,
        pricing: serializePricingSnapshot(created.pricingSnapshot),
        message:
          "Your booking enquiry has been received by Hotel Ramodhya. Our reception team will review availability and confirm separately.",
      });
    } catch (err) {
      // Handle race on identical idempotencyKey
      if (
        parsed.idempotencyKey &&
        err &&
        typeof err === "object" &&
        "code" in err &&
        (err as { code?: number }).code === 11000
      ) {
        const existing = await Enquiry.findOne({
          idempotencyKey: parsed.idempotencyKey,
        }).select("reference");
        if (existing) {
          res.status(200).json({
            ok: true,
            deduplicated: true,
            reference: existing.reference,
            message:
              "Your booking enquiry has been received by our front desk team, who will confirm availability separately.",
          });
          return;
        }
      }
      throw err;
    }
  })
);

export default router;
