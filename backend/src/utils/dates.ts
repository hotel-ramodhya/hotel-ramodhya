import { BadRequestError } from "./errors.js";

export const HOTEL_TIMEZONE = "Asia/Kolkata";
export const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const kolkataDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: HOTEL_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const kolkataDateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: HOTEL_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export type BookingStayStatus =
  | "upcoming"
  | "in_home"
  | "departured"
  | "cancelled";

export function getHotelTimeParts(now: Date = new Date()): {
  dateIso: string;
  minutesSinceMidnight: number;
} {
  const parts = kolkataDateTimeFormatter.formatToParts(now);
  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value || "00";
  const year = get("year");
  const month = get("month");
  const day = get("day");
  const rawHour = Number(get("hour"));
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(get("minute"));
  return {
    dateIso: `${year}-${month}-${day}`,
    minutesSinceMidnight: hour * 60 + minute,
  };
}

export function parseCheckOutTimeMinutes(
  checkOutTime?: string | null
): number {
  const defaultMinutes = 10 * 60; // 10:00 AM fallback
  if (!checkOutTime || !checkOutTime.trim()) return defaultMinutes;

  const match = checkOutTime
    .trim()
    .match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!match) return defaultMinutes;

  let hour = Number(match[1]);
  const minute = Number(match[2] ?? "0");
  const meridiem = match[3]?.toUpperCase();

  if (!Number.isFinite(hour) || !Number.isFinite(minute) || minute < 0 || minute > 59) {
    return defaultMinutes;
  }

  if (meridiem) {
    if (hour < 1 || hour > 12) return defaultMinutes;
    if (meridiem === "AM") {
      if (hour === 12) hour = 0;
    } else if (meridiem === "PM") {
      if (hour !== 12) hour += 12;
    }
  } else if (hour < 0 || hour > 23) {
    return defaultMinutes;
  }

  return hour * 60 + minute;
}

export function deriveBookingStayStatus(
  booking: { status: string; checkIn: string; checkOut: string },
  checkOutTime?: string | null,
  now: Date = new Date()
): { stayStatus: BookingStayStatus; isEditable: boolean } {
  if (booking.status === "cancelled") {
    return { stayStatus: "cancelled", isEditable: false };
  }

  const { dateIso: todayIso, minutesSinceMidnight: nowMinutes } =
    getHotelTimeParts(now);
  const checkOutMinutes = parseCheckOutTimeMinutes(checkOutTime);
  const pastCheckoutToday =
    todayIso === booking.checkOut && nowMinutes >= checkOutMinutes;

  if (todayIso > booking.checkOut || pastCheckoutToday) {
    return { stayStatus: "departured", isEditable: false };
  }

  if (todayIso < booking.checkIn) {
    return { stayStatus: "upcoming", isEditable: true };
  }

  return { stayStatus: "in_home", isEditable: true };
}

export function buildBookingStayStatusFilter(
  stayStatusFilter: string,
  checkOutTime?: string | null,
  now: Date = new Date()
): Record<string, unknown> | null {
  const { dateIso: todayIso, minutesSinceMidnight: nowMinutes } =
    getHotelTimeParts(now);
  const checkOutMinutes = parseCheckOutTimeMinutes(checkOutTime);
  const pastCheckoutBoundaryPassed = nowMinutes >= checkOutMinutes;

  if (stayStatusFilter === "cancelled") {
    return { status: "cancelled" };
  }
  if (stayStatusFilter === "confirmed") {
    return { status: "confirmed" };
  }
  if (stayStatusFilter === "upcoming") {
    return { status: "confirmed", checkIn: { $gt: todayIso } };
  }
  if (stayStatusFilter === "in_home") {
    return {
      status: "confirmed",
      checkIn: { $lte: todayIso },
      checkOut: pastCheckoutBoundaryPassed
        ? { $gt: todayIso }
        : { $gte: todayIso },
    };
  }
  if (stayStatusFilter === "departured") {
    return {
      status: "confirmed",
      checkOut: pastCheckoutBoundaryPassed
        ? { $lte: todayIso }
        : { $lt: todayIso },
    };
  }
  return null;
}

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Returns today's calendar date (YYYY-MM-DD) in hotel-local timezone (Asia/Kolkata).
 */
export function getHotelTodayIso(now: Date = new Date()): string {
  return kolkataDateFormatter.format(now);
}

export function addDays(isoDate: string, days: number): string {
  if (!isValidIsoDate(isoDate)) {
    throw new BadRequestError("Invalid calendar date.");
  }
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function calculateNights(checkIn: string, checkOut: string): number {
  if (!isValidIsoDate(checkIn) || !isValidIsoDate(checkOut)) return 0;
  const [y1, m1, d1] = checkIn.split("-").map(Number);
  const [y2, m2, d2] = checkOut.split("-").map(Number);
  const diff = Math.round(
    (Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) /
    (1000 * 60 * 60 * 24)
  );
  return diff > 0 ? diff : 0;
}

/**
 * Enumerates every night occupied by [checkIn, checkOut).
 * Checkout day itself is NOT occupied so same-day turnover is permitted.
 */
export function enumerateStayNights(checkIn: string, checkOut: string): string[] {
  const nights = calculateNights(checkIn, checkOut);
  const result: string[] = [];
  for (let i = 0; i < nights; i += 1) {
    result.push(addDays(checkIn, i));
  }
  return result;
}

export function validateStayDates(
  checkIn: string,
  checkOut: string,
  options?: { allowPastCheckIn?: boolean; maxNights?: number }
): void {
  if (!isValidIsoDate(checkIn)) {
    throw new BadRequestError("Please provide a valid check-in date (YYYY-MM-DD).");
  }
  if (!isValidIsoDate(checkOut)) {
    throw new BadRequestError("Please provide a valid check-out date (YYYY-MM-DD).");
  }
  if (!options?.allowPastCheckIn) {
    const today = getHotelTodayIso();
    if (checkIn < today) {
      throw new BadRequestError("Check-in date cannot be in the past.");
    }
  }
  if (checkOut <= checkIn) {
    throw new BadRequestError("Check-out date must be after the check-in date.");
  }
  const nights = calculateNights(checkIn, checkOut);
  const maxNights = options?.maxNights ?? 60;
  if (nights > maxNights) {
    throw new BadRequestError(`Stay duration cannot exceed ${maxNights} nights.`);
  }
}

export function formatReadableDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
