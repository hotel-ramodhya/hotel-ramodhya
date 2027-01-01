import type { PaymentStatus, PricingBreakdown } from "./types";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const HOTEL_TIMEZONE = "Asia/Kolkata";

const kolkataFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: HOTEL_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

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
 * Hotel-local today (YYYY-MM-DD) in Asia/Kolkata.
 */
export function getTodayIso(): string {
  return kolkataFormatter.format(new Date());
}

export function addDays(isoDate: string, days: number): string {
  if (!isValidIsoDate(isoDate)) {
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
  if (!isValidIsoDate(checkIn) || !isValidIsoDate(checkOut)) return 0;
  const [y1, m1, d1] = checkIn.split("-").map(Number);
  const [y2, m2, d2] = checkOut.split("-").map(Number);
  const diff = Math.round(
    (Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) /
      (1000 * 60 * 60 * 24)
  );
  return diff > 0 ? diff : 0;
}

export function formatDisplayDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatShortDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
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

export function isTariffExpired(
  validTo?: string | null,
  todayIso: string = getTodayIso()
): boolean {
  const trimmed = validTo?.trim();
  return Boolean(trimmed && trimmed < todayIso);
}

export function isTariffApplicableForDates(
  tariff: { isActive: boolean; validFrom?: string | null; validTo?: string | null },
  checkIn?: string,
  checkOut?: string,
  todayIso: string = getTodayIso()
): boolean {
  if (!tariff.isActive) return false;
  const validFrom = tariff.validFrom?.trim() || null;
  const validTo = tariff.validTo?.trim() || null;
  if (!checkIn || !checkOut) {
    return !isTariffExpired(validTo, todayIso);
  }
  const nights = calculateNights(checkIn, checkOut);
  if (nights <= 0) return false;
  const lastNight = addDays(checkOut, -1);
  if (validFrom && checkIn < validFrom) return false;
  if (validTo && lastNight > validTo) return false;
  return true;
}

export function formatBookingSource(source?: string | null): string {
  const raw = (source || "").trim();
  if (!raw) return "Direct";
  const legacyMap: Record<string, string> = {
    walk_in: "Walk-in",
    phone: "Phone",
    direct: "Direct Desk",
    enquiry: "Website Enquiry",
  };
  return legacyMap[raw] || raw;
}

export const ADMIN_GST_RATE = 0.05;
export const ADMIN_GST_PERCENT = 5;

export function toPaise(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.round((amount + Number.EPSILON) * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export function calculateRemainingBalance(
  grandTotal: number,
  advancePaid: number
): number {
  return fromPaise(Math.max(0, toPaise(grandTotal) - toPaise(advancePaid)));
}

export function derivePaymentStatus(
  grandTotal: number,
  advancePaid: number
): PaymentStatus {
  const totalPaise = toPaise(grandTotal);
  const paidPaise = toPaise(advancePaid);
  if (paidPaise <= 0) return "unpaid";
  if (paidPaise >= totalPaise) return "paid";
  return "partially_paid";
}

export function calculateStayPricingLocal(input: {
  roomNightlyRate: number;
  tariffNightlyRate?: number;
  tariffPricingMode?: "package" | "addon";
  nights: number;
  rooms: number;
  applyGst: boolean;
  planCode?: string;
  planLabel?: string;
}): PricingBreakdown {
  const safeNights = Math.max(1, Math.floor(input.nights) || 1);
  const safeRooms = Math.max(1, Math.floor(input.rooms) || 1);
  const gstRate = input.applyGst ? ADMIN_GST_RATE : 0;
  const gstPercent = input.applyGst ? ADMIN_GST_PERCENT : 0;

  let pricingMode: PricingBreakdown["pricingMode"] = "room_only";
  let perNightRoomPaise = toPaise(input.roomNightlyRate);
  let perNightTariffPaise = 0;

  if (
    input.tariffNightlyRate !== undefined &&
    Number.isFinite(input.tariffNightlyRate)
  ) {
    if (input.tariffPricingMode === "addon") {
      pricingMode = "addon";
      perNightRoomPaise = toPaise(input.roomNightlyRate);
      perNightTariffPaise = toPaise(input.tariffNightlyRate);
    } else {
      pricingMode = "package";
      perNightRoomPaise = toPaise(input.tariffNightlyRate);
      perNightTariffPaise = 0;
    }
  }

  const perNightSubtotalPaise = perNightRoomPaise + perNightTariffPaise;
  const perNightGstPaise = Math.round(perNightSubtotalPaise * gstRate);
  const perNightTotalPaise = perNightSubtotalPaise + perNightGstPaise;

  const roomChargePaise = perNightRoomPaise * safeNights * safeRooms;
  const tariffChargePaise = perNightTariffPaise * safeNights * safeRooms;
  const subtotalPaise = roomChargePaise + tariffChargePaise;
  const gstPaise = Math.round(subtotalPaise * gstRate);
  const totalPaise = subtotalPaise + gstPaise;

  return {
    currency: "INR",
    pricingMode,
    nights: safeNights,
    rooms: safeRooms,
    perNightRoomCharge: fromPaise(perNightRoomPaise),
    perNightTariffCharge: fromPaise(perNightTariffPaise),
    perNightSubtotal: fromPaise(perNightSubtotalPaise),
    perNightGstAmount: fromPaise(perNightGstPaise),
    perNightTotal: fromPaise(perNightTotalPaise),
    roomCharge: fromPaise(roomChargePaise),
    tariffCharge: fromPaise(tariffChargePaise),
    hasAdditionalTariff: tariffChargePaise > 0,
    subtotal: fromPaise(subtotalPaise),
    gstRate,
    gstPercent,
    gstAmount: fromPaise(gstPaise),
    total: fromPaise(totalPaise),
    taxInclusiveLabel:
      gstPercent > 0 ? `Incl. ${gstPercent}% GST` : "No GST applied",
    isPackageRate: pricingMode === "package",
    ...(input.planCode ? { planCode: input.planCode } : {}),
    ...(input.planLabel ? { planLabel: input.planLabel } : {}),
  };
}
