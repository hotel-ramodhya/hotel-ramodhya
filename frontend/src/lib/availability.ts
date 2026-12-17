import {
  ROOMS,
  type PricingBreakdown,
  type RoomItem,
  type RoomTariffItem,
} from "@/data/rooms";
import { getPublicApiBaseUrl } from "./public-api";

export interface AvailabilityQuery {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  mealPlan?: string;
}

export type RoomAvailabilityStatus =
  | "available"
  | "unavailable"
  | "enquiry_required";

export interface RoomAvailabilityItem {
  room: RoomItem;
  status: RoomAvailabilityStatus;
  note?: string;
}

export type AvailabilityLookupState =
  | "idle"
  | "loading"
  | "available"
  | "fallback"
  | "no_availability"
  | "error";

export interface AvailabilityResult {
  state: Exclude<AvailabilityLookupState, "idle" | "loading">;
  query: AvailabilityQuery;
  nights: number;
  rooms: RoomAvailabilityItem[];
  message: string;
  isLiveBackend: boolean;
}

export interface BookingEnquiryPayload {
  guestName: string;
  phone: string;
  email?: string;
  roomId?: string;
  roomSlug: string;
  roomName: string;
  tariffId?: string;
  mealPlanCode?: string;
  expectedNightlyRate?: number;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  notes?: string;
  website?: string;
  idempotencyKey?: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HOTEL_TZ = "Asia/Kolkata";

const kolkataFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: HOTEL_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function formatIsoDateLocal(date: Date): string {
  return kolkataFormatter.format(date);
}

export function getDefaultAvailabilityDates(): {
  today: string;
  checkIn: string;
  checkOut: string;
} {
  const today = kolkataFormatter.format(new Date());
  return {
    today,
    checkIn: today,
    checkOut: addDays(today, 1),
  };
}

export function addDays(isoDate: string, days: number): string {
  if (!DATE_RE.test(isoDate)) {
    const dt = new Date();
    dt.setDate(dt.getDate() + days);
    return kolkataFormatter.format(dt);
  }
  const [y, m, d] = isoDate.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  const yy = next.getUTCFullYear();
  const mm = String(next.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(next.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function calculateNights(checkIn: string, checkOut: string): number {
  if (!DATE_RE.test(checkIn) || !DATE_RE.test(checkOut)) return 0;
  const [y1, m1, d1] = checkIn.split("-").map(Number);
  const [y2, m2, d2] = checkOut.split("-").map(Number);
  const diffDays = Math.round(
    (Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) /
      (1000 * 60 * 60 * 24)
  );
  return diffDays > 0 ? diffDays : 0;
}

export function validateAvailabilityDates(
  checkIn: string,
  checkOut: string,
  todayStr?: string
): string | null {
  if (!checkIn || !DATE_RE.test(checkIn)) {
    return "Please select a valid check-in date.";
  }
  if (!checkOut || !DATE_RE.test(checkOut)) {
    return "Please select a valid check-out date.";
  }
  const today = todayStr || getDefaultAvailabilityDates().today;
  if (checkIn < today) {
    return "Check-in date cannot be in the past.";
  }
  if (checkOut <= checkIn) {
    return "Check-out date must be after the check-in date.";
  }
  return null;
}

export function formatReadableDate(isoDate: string): string {
  if (!DATE_RE.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function buildAvailabilityQueryParams(
  query: Partial<AvailabilityQuery>
): string {
  const params = new URLSearchParams();
  if (query.checkIn && DATE_RE.test(query.checkIn)) {
    params.set("checkIn", query.checkIn);
  }
  if (query.checkOut && DATE_RE.test(query.checkOut)) {
    params.set("checkOut", query.checkOut);
  }
  if (typeof query.adults === "number" && query.adults > 0) {
    params.set("adults", String(query.adults));
  }
  if (typeof query.children === "number" && query.children >= 0) {
    params.set("children", String(query.children));
  }
  if (query.mealPlan && query.mealPlan.trim()) {
    params.set("mealPlan", query.mealPlan.trim().toUpperCase());
  }
  return params.toString();
}

export function buildRoomsSearchHref(query: Partial<AvailabilityQuery>): string {
  const qs = buildAvailabilityQueryParams(query);
  return qs ? `/rooms?${qs}` : "/rooms";
}

export function buildRoomDetailHref(
  slug: string,
  query?: Partial<AvailabilityQuery>,
  hash?: string
): string {
  const qs = query ? buildAvailabilityQueryParams(query) : "";
  const suffix = hash ? `#${hash.replace(/^#/, "")}` : "";
  return `/${slug}${qs ? `?${qs}` : ""}${suffix}`;
}

export function parseAvailabilityFromParams(
  searchParams: {
    get(name: string): string | null;
  }
): Partial<AvailabilityQuery> & { hasDates: boolean } {
  const checkIn = searchParams.get("checkIn") || "";
  const checkOut = searchParams.get("checkOut") || "";
  const adultsRaw = Number(searchParams.get("adults") || "2");
  const childrenRaw = Number(searchParams.get("children") || "0");
  const mealPlan = (searchParams.get("mealPlan") || "").trim().toUpperCase();

  return {
    checkIn: DATE_RE.test(checkIn) ? checkIn : undefined,
    checkOut: DATE_RE.test(checkOut) ? checkOut : undefined,
    adults:
      Number.isFinite(adultsRaw) && adultsRaw >= 1 && adultsRaw <= 8
        ? adultsRaw
        : 2,
    children:
      Number.isFinite(childrenRaw) && childrenRaw >= 0 && childrenRaw <= 6
        ? childrenRaw
        : 0,
    mealPlan: mealPlan || undefined,
    hasDates:
      DATE_RE.test(checkIn) &&
      DATE_RE.test(checkOut) &&
      calculateNights(checkIn, checkOut) > 0,
  };
}

export function filterTariffsForStayDates(
  tariffs: RoomTariffItem[],
  checkIn?: string,
  checkOut?: string
): RoomTariffItem[] {
  const todayIso = getDefaultAvailabilityDates().today;
  if (!checkIn || !checkOut || calculateNights(checkIn, checkOut) <= 0) {
    return tariffs.filter((t) => !t.validTo || t.validTo >= todayIso);
  }
  const lastNight = addDays(checkOut, -1);
  return tariffs.filter((t) => {
    if (t.validFrom && checkIn < t.validFrom) return false;
    if (t.validTo && lastNight > t.validTo) return false;
    return true;
  });
}

export function formatCurrencyINR(amount: number): string {
  const rounded = Math.round((amount + Number.EPSILON) * 100) / 100;
  const hasFraction = Math.abs(rounded - Math.round(rounded)) >= 0.005;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(rounded);
}

/**
 * Fallback helper used only when static fallback catalog data has no backend pricing attached.
 */
export function resolvePricingBreakdown(
  room: Pick<RoomItem, "displayedRate" | "displayedPricing"> | undefined,
  tariff?: Pick<
    RoomTariffItem,
    "nightlyRate" | "pricingMode" | "mealPlanCode" | "label" | "pricing"
  >,
  nights = 1,
  rooms = 1
): PricingBreakdown {
  const safeNights = Math.max(1, nights);
  const safeRooms = Math.max(1, rooms);

  if (
    tariff?.pricing &&
    tariff.pricing.nights === safeNights &&
    tariff.pricing.rooms === safeRooms
  ) {
    return tariff.pricing;
  }
  if (
    !tariff &&
    room?.displayedPricing &&
    room.displayedPricing.nights === safeNights &&
    room.displayedPricing.rooms === safeRooms
  ) {
    return room.displayedPricing;
  }

  const baseRate = room?.displayedRate ?? 0;
  const mode = tariff
    ? tariff.pricingMode === "addon"
      ? "addon"
      : "package"
    : "room_only";
  const pnRoomPaise = Math.round(
    (mode === "package" && tariff ? tariff.nightlyRate : baseRate) * 100
  );
  const pnTariffPaise =
    mode === "addon" && tariff ? Math.round(tariff.nightlyRate * 100) : 0;
  const pnSubtotalPaise = pnRoomPaise + pnTariffPaise;
  const gstRate = 0.05;
  const pnGstPaise = Math.round(pnSubtotalPaise * gstRate);
  const pnTotalPaise = pnSubtotalPaise + pnGstPaise;

  const roomChargePaise = pnRoomPaise * safeNights * safeRooms;
  const tariffChargePaise = pnTariffPaise * safeNights * safeRooms;
  const subtotalPaise = roomChargePaise + tariffChargePaise;
  const gstPaise = Math.round(subtotalPaise * gstRate);
  const totalPaise = subtotalPaise + gstPaise;

  return {
    currency: "INR",
    pricingMode: mode,
    nights: safeNights,
    rooms: safeRooms,
    perNightRoomCharge: pnRoomPaise / 100,
    perNightTariffCharge: pnTariffPaise / 100,
    perNightSubtotal: pnSubtotalPaise / 100,
    perNightGstAmount: pnGstPaise / 100,
    perNightTotal: pnTotalPaise / 100,
    roomCharge: roomChargePaise / 100,
    tariffCharge: tariffChargePaise / 100,
    hasAdditionalTariff: tariffChargePaise > 0,
    subtotal: subtotalPaise / 100,
    gstRate,
    gstPercent: 5,
    gstAmount: gstPaise / 100,
    total: totalPaise / 100,
    taxInclusiveLabel: "Incl. 5% GST",
    isPackageRate: mode === "package",
    planCode: tariff?.mealPlanCode || "EP",
    planLabel: tariff?.label || "Room Only (EP)",
  };
}

export async function lookupAvailability(
  query: AvailabilityQuery,
  options?: {
    signal?: AbortSignal;
    previewState?: string | null;
  }
): Promise<AvailabilityResult> {
  const nights = calculateNights(query.checkIn, query.checkOut);
  const explicitUrl = process.env.NEXT_PUBLIC_AVAILABILITY_API_URL?.trim();
  const apiUrl = explicitUrl || `${getPublicApiBaseUrl()}/api/public/availability`;

  if (options?.previewState === "empty") {
    return {
      state: "no_availability",
      query,
      nights,
      rooms: [],
      isLiveBackend: false,
      message:
        "No rooms matched your selected dates. Please try different dates or contact our front desk directly for assistance.",
    };
  }

  if (options?.previewState === "error") {
    return {
      state: "error",
      query,
      nights,
      rooms: [],
      isLiveBackend: false,
      message:
        "We could not complete the availability check right now. Please try again or contact our reservation desk directly.",
    };
  }

  try {
    const qs = buildAvailabilityQueryParams(query);
    const separator = apiUrl.includes("?") ? "&" : "?";
    const response = await fetch(`${apiUrl}${separator}${qs}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: options?.signal,
    });

    if (!response.ok) {
      const errData = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      return {
        state: "error",
        query,
        nights,
        rooms: [],
        isLiveBackend: true,
        message:
          errData.error ||
          "Live availability lookup is temporarily unavailable. Please try again or send a booking enquiry directly.",
      };
    }

    const data = (await response.json()) as {
      availableRoomSlugs?: string[];
      unavailableRoomSlugs?: string[];
      rooms?: Array<{
        slug: string;
        status: "available" | "unavailable";
        note?: string;
        room?: RoomItem;
      }>;
      message?: string;
    };

    const availableSet = new Set(data.availableRoomSlugs || []);
    const liveItems: RoomAvailabilityItem[] = (data.rooms || [])
      .filter((entry) => entry.status === "available" && entry.room)
      .map((entry) => ({
        room: entry.room!,
        status: "available",
        note: entry.note,
      }));

    const fallbackItems: RoomAvailabilityItem[] =
      liveItems.length > 0
        ? liveItems
        : ROOMS.filter((room) => availableSet.has(room.slug)).map((room) => ({
            room,
            status: "available",
          }));

    if (fallbackItems.length === 0) {
      return {
        state: "no_availability",
        query,
        nights,
        rooms: [],
        isLiveBackend: true,
        message:
          data.message ||
          "All rooms are currently sold out for the selected dates. Please adjust your check-in/check-out dates or contact our desk for assistance.",
      };
    }

    return {
      state: "available",
      query,
      nights,
      isLiveBackend: true,
      message:
        data.message ||
        `Rooms available for ${formatReadableDate(
          query.checkIn
        )} – ${formatReadableDate(query.checkOut)} (${nights} ${
          nights === 1 ? "night" : "nights"
        }).`,
      rooms: fallbackItems,
    };
  } catch (err) {
    if ((err as Error)?.name === "AbortError") {
      throw err;
    }
    return {
      state: "error",
      query,
      nights,
      rooms: [],
      isLiveBackend: true,
      message:
        "Unable to reach the availability service right now. Please try again or contact Hotel Ramodhya directly.",
    };
  }
}

export async function submitBookingEnquiry(
  payload: BookingEnquiryPayload
): Promise<{
  mode: "backend" | "fallback";
  ok: boolean;
  code?: string;
  availableTariffs?: RoomTariffItem[];
  reference?: string;
  pricing?: PricingBreakdown;
  message: string;
}> {
  const explicitUrl = process.env.NEXT_PUBLIC_ENQUIRY_API_URL?.trim();
  const apiUrl = explicitUrl || `${getPublicApiBaseUrl()}/api/public/enquiries`;

  try {
    const res = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      reference?: string;
      pricing?: PricingBreakdown;
      message?: string;
      error?: string;
      code?: string;
      details?: {
        availableTariffs?: RoomTariffItem[];
      };
    };

    if (!res.ok) {
      return {
        mode: "backend",
        ok: false,
        code: data.code,
        availableTariffs: data.details?.availableTariffs,
        message:
          data.error ||
          data.message ||
          "Could not submit your booking enquiry right now. You can retry below or send via WhatsApp/Email.",
      };
    }

    return {
      mode: "backend",
      ok: true,
      reference: data.reference,
      pricing: data.pricing,
      message:
        data.message ||
        "Your booking enquiry has been received by our front desk team, who will confirm availability separately.",
    };
  } catch {
    return {
      mode: "backend",
      ok: false,
      message:
        "Network error while sending enquiry. Your details are preserved — please retry or send via WhatsApp/Email below.",
    };
  }
}
