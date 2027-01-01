import type { IAmenity } from "../models/Amenity.js";
import type { IAmenityCategory } from "../models/AmenityCategory.js";
import type { IAttraction } from "../models/Attraction.js";
import type { IBooking } from "../models/Booking.js";
import type { IEnquiry, IPricingSnapshot, ITariffSnapshot } from "../models/Enquiry.js";
import type { IGoogleReview } from "../models/GoogleReview.js";
import type { IRoomTariff } from "../models/RoomTariff.js";
import type { IRoomType } from "../models/RoomType.js";
import {
  DEFAULT_GOOGLE_MAPS_LISTING_URL,
  type IGoogleReviewsSettings,
  type ISiteSettings,
} from "../models/SiteSettings.js";
import type { RoomAvailabilitySource } from "../services/availability.service.js";
import {
  calculateRemainingBalance,
  calculateStayPricing,
  derivePaymentStatus,
  fromPaise,
  toPaise,
  type PricingBreakdown,
} from "../services/pricing.service.js";
import { isTariffExpired, type TariffLike } from "../services/tariff.service.js";
import { deriveBookingStayStatus, getHotelTodayIso } from "./dates.js";

export function serializePricingSnapshot(
  snapshot?: IPricingSnapshot | PricingBreakdown | null
) {
  if (!snapshot) return undefined;
  return {
    currency: snapshot.currency || "INR",
    pricingMode: snapshot.pricingMode,
    nights: snapshot.nights,
    rooms: snapshot.rooms,
    perNightRoomCharge: snapshot.perNightRoomCharge,
    perNightTariffCharge: snapshot.perNightTariffCharge,
    perNightSubtotal: snapshot.perNightSubtotal,
    perNightGstAmount: snapshot.perNightGstAmount,
    perNightTotal: snapshot.perNightTotal,
    roomCharge: snapshot.roomCharge,
    tariffCharge: snapshot.tariffCharge,
    hasAdditionalTariff: Boolean(snapshot.hasAdditionalTariff),
    subtotal: snapshot.subtotal,
    gstRate: snapshot.gstRate,
    gstPercent: snapshot.gstPercent,
    gstAmount: snapshot.gstAmount,
    total: snapshot.total,
    taxInclusiveLabel: snapshot.taxInclusiveLabel || "Incl. 5% GST",
    isPackageRate: Boolean(snapshot.isPackageRate),
    ...(snapshot.planCode ? { planCode: snapshot.planCode } : {}),
    ...(snapshot.planLabel ? { planLabel: snapshot.planLabel } : {}),
  };
}

export function serializeTariffSnapshot(
  snapshot?: ITariffSnapshot | null
) {
  if (!snapshot) return undefined;
  return {
    tariffId: snapshot.tariffId?.toString(),
    mealPlanCode: snapshot.mealPlanCode,
    mealPlanLabel: snapshot.mealPlanLabel,
    inclusions: snapshot.inclusions || [],
    nightlyRate: snapshot.nightlyRate,
    ...(snapshot.pricingMode ? { pricingMode: snapshot.pricingMode } : {}),
    nights: snapshot.nights,
    estimatedTotal: snapshot.estimatedTotal,
    ...(snapshot.subtotal !== undefined ? { subtotal: snapshot.subtotal } : {}),
    ...(snapshot.gstRate !== undefined ? { gstRate: snapshot.gstRate } : {}),
    ...(snapshot.gstPercent !== undefined ? { gstPercent: snapshot.gstPercent } : {}),
    ...(snapshot.gstAmount !== undefined ? { gstAmount: snapshot.gstAmount } : {}),
    ...(snapshot.total !== undefined ? { total: snapshot.total } : {}),
    pricingBasis: snapshot.pricingBasis || "per_room_per_night",
  };
}

export function serializeRoomTariff(
  tariff: IRoomTariff | TariffLike,
  roomNightlyRate = 0,
  nights = 1,
  todayIso: string = getHotelTodayIso()
) {
  const pricingMode = tariff.pricingMode || "package";
  const pricing = calculateStayPricing({
    roomNightlyRate,
    tariffNightlyRate: tariff.nightlyRate,
    tariffPricingMode: pricingMode,
    nights,
    rooms: 1,
    planCode: tariff.mealPlanCode,
    planLabel: tariff.label,
  });
  return {
    id: tariff._id.toString(),
    roomTypeId: tariff.roomTypeId.toString(),
    mealPlanCode: tariff.mealPlanCode,
    label: tariff.label,
    inclusions: tariff.inclusions || [],
    nightlyRate: tariff.nightlyRate,
    pricingMode,
    validFrom: tariff.validFrom || null,
    validTo: tariff.validTo || null,
    isActive: tariff.isActive,
    isExpired: isTariffExpired(tariff, todayIso),
    isDefault: tariff.isDefault,
    sortOrder: tariff.sortOrder,
    pricing,
  };
}

export function serializePublicTariff(
  tariff: IRoomTariff | TariffLike,
  roomNightlyRate = 0,
  nights = 1
) {
  const pricingMode = tariff.pricingMode || "package";
  const pricing = calculateStayPricing({
    roomNightlyRate,
    tariffNightlyRate: tariff.nightlyRate,
    tariffPricingMode: pricingMode,
    nights,
    rooms: 1,
    planCode: tariff.mealPlanCode,
    planLabel: tariff.label,
  });
  return {
    id: tariff._id.toString(),
    mealPlanCode: tariff.mealPlanCode,
    label: tariff.label,
    inclusions: tariff.inclusions || [],
    nightlyRate: tariff.nightlyRate,
    pricingMode,
    validFrom: tariff.validFrom || null,
    validTo: tariff.validTo || null,
    isDefault: tariff.isDefault,
    pricing,
  };
}

export function serializeBooking(
  booking: IBooking,
  checkOutTime?: string | null,
  now: Date = new Date()
) {
  const { stayStatus, isEditable } = deriveBookingStayStatus(
    booking,
    checkOutTime,
    now
  );
  const pricingSnapshot = serializePricingSnapshot(booking.pricingSnapshot);
  const tariffSnapshot = serializeTariffSnapshot(booking.tariffSnapshot);
  const grandTotal =
    pricingSnapshot?.total ?? tariffSnapshot?.estimatedTotal ?? 0;
  const advancePaid = fromPaise(toPaise(booking.advancePaid ?? 0));
  const remainingBalance =
    booking.remainingBalance !== undefined && booking.remainingBalance !== null
      ? fromPaise(toPaise(booking.remainingBalance))
      : calculateRemainingBalance(grandTotal, advancePaid);
  const applyGst =
    booking.applyGst !== undefined
      ? Boolean(booking.applyGst)
      : pricingSnapshot
        ? pricingSnapshot.gstRate > 0
        : true;
  const paymentStatus =
    booking.paymentStatus ?? derivePaymentStatus(grandTotal, advancePaid);

  return {
    id: booking._id.toString(),
    reference: booking.reference,
    guestName: booking.guestName,
    phone: booking.phone,
    email: booking.email || "",
    roomTypeId: booking.roomTypeId.toString(),
    tariffSnapshot,
    pricingSnapshot,
    customPrice:
      booking.customPrice !== undefined && booking.customPrice !== null
        ? booking.customPrice
        : undefined,
    applyGst,
    advancePaid,
    remainingBalance,
    paymentStatus,
    payments: (booking.payments || []).map((p) => ({
      id: p._id.toString(),
      amount: fromPaise(toPaise(p.amount)),
      method: p.method || "Advance",
      note: p.note || "",
      recordedAt:
        p.recordedAt instanceof Date
          ? p.recordedAt.toISOString()
          : new Date(p.recordedAt).toISOString(),
    })),
    checkIn: booking.checkIn,
    checkOut: booking.checkOut,
    quantity: booking.quantity,
    adults: booking.adults,
    children: booking.children,
    status: booking.status,
    stayStatus,
    isEditable,
    source: booking.source,
    linkedEnquiryId: booking.linkedEnquiryId?.toString(),
    internalNotes: booking.internalNotes || "",
    createdAt: booking.createdAt.toISOString(),
    updatedAt: booking.updatedAt.toISOString(),
  };
}

export function serializeEnquiry(enquiry: IEnquiry) {
  return {
    id: enquiry._id.toString(),
    reference: enquiry.reference,
    guestName: enquiry.guestName,
    phone: enquiry.phone,
    email: enquiry.email || "",
    roomTypeId: enquiry.roomTypeId?.toString() || "",
    roomSlug: enquiry.roomSlug || "",
    preferredRoomName: enquiry.preferredRoomName || "",
    tariffSnapshot: serializeTariffSnapshot(enquiry.tariffSnapshot),
    pricingSnapshot: serializePricingSnapshot(enquiry.pricingSnapshot),
    checkIn: enquiry.checkIn,
    checkOut: enquiry.checkOut,
    adults: enquiry.adults,
    children: enquiry.children,
    specialRequests: enquiry.specialRequests || "",
    internalNotes: enquiry.internalNotes || "",
    status: enquiry.status,
    linkedBookingId: enquiry.linkedBookingId?.toString(),
    createdAt: enquiry.createdAt.toISOString(),
    updatedAt: enquiry.updatedAt.toISOString(),
  };
}

export function serializeAdminRoom(
  room: IRoomType | RoomAvailabilitySource,
  peakCommitment?: { peakBooked: number; peakDate: string | null },
  tariffs?: Array<IRoomTariff | TariffLike>,
  nights = 1
) {
  const todayIso = getHotelTodayIso();
  const activeValidTariffs = (tariffs || []).filter(
    (t) => t.isActive && !isTariffExpired(t, todayIso)
  );
  const preferredTariff =
    activeValidTariffs.find((t) => t.isDefault) ||
    activeValidTariffs.find((t) => t.mealPlanCode === "EP") ||
    activeValidTariffs[0];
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
    isPublished: room.isPublished,
    inventoryCount: room.inventoryCount,
    maxAdults: room.maxAdults,
    maxChildren: room.maxChildren,
    bedDetails: room.bedDetails,
    displayedRate: room.displayedRate,
    displayedPricing,
    shortSummary: room.shortSummary,
    description: room.description,
    highlights: room.highlights,
    features: room.features,
    photos: room.photos.map((p) => ({
      url: p.url,
      publicId: p.publicId,
      alt: p.alt,
      label: p.label || "",
      width: p.width,
      height: p.height,
    })),
    sortOrder: room.sortOrder,
    peakBooked: peakCommitment?.peakBooked ?? 0,
    peakDate: peakCommitment?.peakDate ?? null,
    tariffs: tariffs
      ? tariffs.map((t) =>
          serializeRoomTariff(t, room.displayedRate, nights, todayIso)
        )
      : undefined,
  };
}

export function serializeAmenityCategory(
  category: Pick<IAmenityCategory, "_id" | "name" | "sortOrder">,
  amenityCount?: number
) {
  return {
    id: category._id.toString(),
    name: category.name,
    sortOrder: category.sortOrder,
    ...(amenityCount !== undefined ? { amenityCount } : {}),
  };
}

export function serializeAmenity(
  amenity: IAmenity,
  categoryName?: string
) {
  return {
    id: amenity._id.toString(),
    name: amenity.name,
    description: amenity.description,
    categoryId: amenity.categoryId?.toString() || "",
    ...(categoryName !== undefined ? { categoryName } : {}),
    icon: {
      url: amenity.icon.url,
      publicId: amenity.icon.publicId,
      alt: amenity.icon.alt,
      width: amenity.icon.width,
      height: amenity.icon.height,
    },
    showOnHome: amenity.showOnHome,
    isVisible: amenity.isVisible,
    sortOrder: amenity.sortOrder,
  };
}

export function serializeAttraction(attraction: IAttraction) {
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
    image: attraction.image
      ? {
          url: attraction.image.url,
          publicId: attraction.image.publicId,
          alt: attraction.image.alt,
          width: attraction.image.width,
          height: attraction.image.height,
        }
      : null,
    isPublished: attraction.isPublished,
    showOnHome: attraction.showOnHome,
    sortOrder: attraction.sortOrder,
  };
}

export function serializeGoogleReviewsSettings(
  googleReviews?: Partial<IGoogleReviewsSettings> | null
) {
  const rawRating = Number(googleReviews?.overallRating ?? 4.6);
  const clampedRating = Number.isFinite(rawRating)
    ? Math.min(5, Math.max(1, Math.round(rawRating * 10) / 10))
    : 4.6;
  const rawCount = googleReviews?.totalReviewCount;
  const totalReviewCount =
    typeof rawCount === "number" && Number.isInteger(rawCount) && rawCount >= 0
      ? rawCount
      : null;

  return {
    showOnHome: Boolean(googleReviews?.showOnHome),
    overallRating: clampedRating,
    totalReviewCount,
    mapsListingUrl:
      googleReviews?.mapsListingUrl?.trim() || DEFAULT_GOOGLE_MAPS_LISTING_URL,
    writeReviewUrl: googleReviews?.writeReviewUrl?.trim() || "",
  };
}

export function serializeAdminGoogleReview(review: IGoogleReview) {
  return {
    id: review._id.toString(),
    reviewerName: review.reviewerName,
    rating: review.rating,
    reviewText: review.reviewText,
    reviewDate: review.reviewDate || "",
    isPublished: Boolean(review.isPublished),
    sortOrder: review.sortOrder,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString(),
  };
}

export function serializePublicGoogleReview(
  review: Pick<
    IGoogleReview,
    "_id" | "reviewerName" | "rating" | "reviewText" | "reviewDate"
  >
) {
  return {
    id: review._id.toString(),
    reviewerName: review.reviewerName,
    rating: review.rating,
    reviewText: review.reviewText,
    reviewDate: review.reviewDate || "",
  };
}

export function serializeAdminSettings(settings: ISiteSettings) {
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
    heroSlides: [...settings.heroSlides].sort(
      (a, b) => a.sortOrder - b.sortOrder
    ),
    gallery: [...settings.gallery].sort((a, b) => a.sortOrder - b.sortOrder),
    googleReviews: serializeGoogleReviewsSettings(settings.googleReviews),
  };
}
