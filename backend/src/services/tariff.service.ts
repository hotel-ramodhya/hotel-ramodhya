import type { ClientSession, Types } from "mongoose";
import type { ITariffSnapshot } from "../models/Enquiry.js";
import { RoomTariff, type IRoomTariff } from "../models/RoomTariff.js";
import { RoomType } from "../models/RoomType.js";
import { enumerateStayNights, getHotelTodayIso } from "../utils/dates.js";
import type { PricingBreakdown } from "./pricing.service.js";

export type TariffLike = Pick<
  IRoomTariff,
  | "_id"
  | "roomTypeId"
  | "mealPlanCode"
  | "label"
  | "inclusions"
  | "nightlyRate"
  | "pricingMode"
  | "validFrom"
  | "validTo"
  | "isActive"
  | "isDefault"
  | "sortOrder"
>;

export function isTariffExpired(
  tariff: Pick<IRoomTariff, "validTo">,
  todayIso: string = getHotelTodayIso()
): boolean {
  const validTo = tariff.validTo?.trim() || null;
  return Boolean(validTo && validTo < todayIso);
}

export function isTariffCurrentlyValid(
  tariff: Pick<IRoomTariff, "isActive" | "validFrom" | "validTo">,
  todayIso: string = getHotelTodayIso()
): boolean {
  if (!tariff.isActive) return false;
  const validFrom = tariff.validFrom?.trim() || null;
  const validTo = tariff.validTo?.trim() || null;
  if (validFrom && todayIso < validFrom) return false;
  if (validTo && todayIso > validTo) return false;
  return true;
}

export function isTariffApplicableForDates(
  tariff: Pick<IRoomTariff, "isActive" | "validFrom" | "validTo">,
  checkIn?: string,
  checkOut?: string,
  todayIso: string = getHotelTodayIso()
): boolean {
  if (!tariff.isActive) return false;
  const validFrom = tariff.validFrom?.trim() || null;
  const validTo = tariff.validTo?.trim() || null;

  if (!checkIn || !checkOut) {
    return !isTariffExpired({ validTo }, todayIso);
  }

  const nights = enumerateStayNights(checkIn, checkOut);
  if (nights.length === 0) return false;

  for (const night of nights) {
    if (validFrom && night < validFrom) {
      return false;
    }
    if (validTo && night > validTo) {
      return false;
    }
  }
  return true;
}

export async function getTariffsForRoomsMap(
  roomTypeIds: Array<string | Types.ObjectId>,
  options?: {
    activeOnly?: boolean;
    checkIn?: string;
    checkOut?: string;
    session?: ClientSession;
  }
): Promise<Map<string, TariffLike[]>> {
  const map = new Map<string, TariffLike[]>();
  if (roomTypeIds.length === 0) return map;

  const query: Record<string, unknown> = {
    roomTypeId: { $in: roomTypeIds },
  };
  if (options?.activeOnly) {
    query.isActive = true;
  }

  const docs = await RoomTariff.find(query)
    .sort({ sortOrder: 1, createdAt: 1 })
    .session(options?.session ?? null)
    .lean<TariffLike[]>();

  const todayIso = getHotelTodayIso();
  for (const doc of docs) {
    if (
      options?.activeOnly &&
      !isTariffApplicableForDates(
        doc,
        options.checkIn,
        options.checkOut,
        todayIso
      )
    ) {
      continue;
    }
    const key = doc.roomTypeId.toString();
    const list = map.get(key) || [];
    list.push(doc);
    map.set(key, list);
  }

  return map;
}

export async function getActiveTariffsForRoom(
  roomTypeId: string | Types.ObjectId,
  checkIn?: string,
  checkOut?: string
): Promise<TariffLike[]> {
  const map = await getTariffsForRoomsMap([roomTypeId], {
    activeOnly: true,
    checkIn,
    checkOut,
  });
  return map.get(roomTypeId.toString()) || [];
}

export function buildTariffSnapshot(
  tariff: Pick<
    IRoomTariff,
    "_id" | "mealPlanCode" | "label" | "inclusions" | "nightlyRate" | "pricingMode"
  >,
  nights: number,
  quantity = 1,
  pricing?: PricingBreakdown
): ITariffSnapshot {
  const safeNights = Math.max(1, nights);
  const safeQty = Math.max(1, quantity);
  return {
    tariffId: tariff._id as Types.ObjectId,
    mealPlanCode: tariff.mealPlanCode,
    mealPlanLabel: tariff.label,
    inclusions: [...(tariff.inclusions || [])],
    nightlyRate: tariff.nightlyRate,
    pricingMode: tariff.pricingMode || "package",
    nights: safeNights,
    estimatedTotal: pricing
      ? pricing.total
      : tariff.nightlyRate * safeNights * safeQty,
    ...(pricing
      ? {
          subtotal: pricing.subtotal,
          gstRate: pricing.gstRate,
          gstPercent: pricing.gstPercent,
          gstAmount: pricing.gstAmount,
          total: pricing.total,
        }
      : {}),
    pricingBasis: "per_room_per_night",
  };
}

export async function syncRoomDisplayedRateFromTariffs(
  roomTypeId: string | Types.ObjectId,
  session?: ClientSession
): Promise<void> {
  const activeTariffs = await RoomTariff.find({
    roomTypeId,
    isActive: true,
  })
    .sort({ isDefault: -1, nightlyRate: 1, sortOrder: 1 })
    .session(session ?? null);

  const todayIso = getHotelTodayIso();
  const nonExpired = activeTariffs.filter(
    (t) => !isTariffExpired(t, todayIso) && (t.pricingMode || "package") !== "addon"
  );
  if (nonExpired.length === 0) return;

  const currentlyValid = nonExpired.filter((t) =>
    isTariffCurrentlyValid(t, todayIso)
  );
  const candidates = currentlyValid.length > 0 ? currentlyValid : nonExpired;

  const preferred =
    candidates.find((t) => t.isDefault) ||
    candidates.find((t) => t.mealPlanCode === "EP") ||
    candidates[0];

  await RoomType.updateOne(
    { _id: roomTypeId },
    { $set: { displayedRate: Math.round(preferred.nightlyRate) } },
    { session }
  );
}
