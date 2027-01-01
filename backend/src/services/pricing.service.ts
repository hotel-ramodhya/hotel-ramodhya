export type PricingMode = "room_only" | "package" | "addon";

export const HOTEL_TAX_CONFIG = {
  currency: "INR" as const,
  gstEnabled: true,
  gstRate: 0.05,
  gstPercent: 5,
  gstLabel: "GST (5%)",
  /**
   * Hotel Ramodhya room & meal-plan rates are stored pre-tax,
   * and 5% GST is added on top of the stay subtotal.
   */
  pricesIncludeGst: false,
} as const;

export interface PricingBreakdown {
  currency: "INR";
  pricingMode: PricingMode;
  nights: number;
  rooms: number;
  perNightRoomCharge: number;
  perNightTariffCharge: number;
  perNightSubtotal: number;
  perNightGstAmount: number;
  perNightTotal: number;
  roomCharge: number;
  tariffCharge: number;
  hasAdditionalTariff: boolean;
  subtotal: number;
  gstRate: number;
  gstPercent: number;
  gstAmount: number;
  total: number;
  taxInclusiveLabel: string;
  isPackageRate: boolean;
  planCode?: string;
  planLabel?: string;
}

export interface CalculateStayPricingInput {
  roomNightlyRate: number;
  tariffNightlyRate?: number;
  tariffPricingMode?: "package" | "addon";
  nights?: number;
  rooms?: number;
  planCode?: string;
  planLabel?: string;
  ratesIncludeGst?: boolean;
  gstRate?: number;
}

export function toPaise(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.round((amount + Number.EPSILON) * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

/**
 * Shared hotel pricing calculation using exact integer paise internally.
 * - Existing EP/CP/MAP tariffs are complete package rates (`tariffPricingMode === "package"`)
 *   and already include the room charge, so room charge is not counted twice.
 * - Add-on tariffs (`tariffPricingMode === "addon"`) add on top of `roomNightlyRate`.
 * - Applies nights and room count before computing 5% GST on the stay subtotal.
 * - Supports reconciling tax-inclusive base rates if `ratesIncludeGst` is ever enabled.
 */
export function calculateStayPricing(
  input: CalculateStayPricingInput
): PricingBreakdown {
  const safeNights = Math.max(1, Math.floor(Number(input.nights) || 1));
  const safeRooms = Math.max(1, Math.floor(Number(input.rooms) || 1));
  const gstRate =
    input.gstRate !== undefined
      ? Math.max(0, input.gstRate)
      : HOTEL_TAX_CONFIG.gstEnabled
        ? HOTEL_TAX_CONFIG.gstRate
        : 0;
  const gstPercent = Math.round(gstRate * 10000) / 100;
  const ratesIncludeGst =
    input.ratesIncludeGst ?? HOTEL_TAX_CONFIG.pricesIncludeGst;

  let pricingMode: PricingMode;
  let perNightRoomPaise = 0;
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
  } else {
    pricingMode = "room_only";
    perNightRoomPaise = toPaise(input.roomNightlyRate);
    perNightTariffPaise = 0;
  }

  let perNightSubtotalPaise: number;
  let perNightGstPaise: number;
  let perNightTotalPaise: number;
  let roomChargePaise: number;
  let tariffChargePaise: number;
  let subtotalPaise: number;
  let gstPaise: number;
  let totalPaise: number;

  if (ratesIncludeGst && gstRate > 0) {
    const perNightGrossPaise = perNightRoomPaise + perNightTariffPaise;
    perNightSubtotalPaise = Math.round(perNightGrossPaise / (1 + gstRate));
    perNightGstPaise = perNightGrossPaise - perNightSubtotalPaise;
    perNightTotalPaise = perNightGrossPaise;

    const stayGrossPaise = perNightGrossPaise * safeNights * safeRooms;
    subtotalPaise = Math.round(stayGrossPaise / (1 + gstRate));
    gstPaise = stayGrossPaise - subtotalPaise;
    totalPaise = stayGrossPaise;

    if (perNightGrossPaise > 0 && perNightTariffPaise > 0) {
      roomChargePaise = Math.round(
        (subtotalPaise * perNightRoomPaise) / perNightGrossPaise
      );
      tariffChargePaise = subtotalPaise - roomChargePaise;
    } else {
      roomChargePaise = subtotalPaise;
      tariffChargePaise = 0;
    }

    if (perNightGrossPaise > 0 && perNightTariffPaise > 0) {
      const pnRoom = Math.round(
        (perNightSubtotalPaise * perNightRoomPaise) / perNightGrossPaise
      );
      perNightTariffPaise = perNightSubtotalPaise - pnRoom;
      perNightRoomPaise = pnRoom;
    } else {
      perNightRoomPaise = perNightSubtotalPaise;
      perNightTariffPaise = 0;
    }
  } else {
    perNightSubtotalPaise = perNightRoomPaise + perNightTariffPaise;
    perNightGstPaise = Math.round(perNightSubtotalPaise * gstRate);
    perNightTotalPaise = perNightSubtotalPaise + perNightGstPaise;

    roomChargePaise = perNightRoomPaise * safeNights * safeRooms;
    tariffChargePaise = perNightTariffPaise * safeNights * safeRooms;
    subtotalPaise = roomChargePaise + tariffChargePaise;
    gstPaise = Math.round(subtotalPaise * gstRate);
    totalPaise = subtotalPaise + gstPaise;
  }

  return {
    currency: HOTEL_TAX_CONFIG.currency,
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

export type PaymentStatus = "unpaid" | "partially_paid" | "paid";

export function calculateRemainingBalance(
  grandTotal: number,
  advancePaid: number
): number {
  const totalPaise = toPaise(grandTotal);
  const paidPaise = toPaise(advancePaid);
  return fromPaise(Math.max(0, totalPaise - paidPaise));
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
