import type { PricingBreakdown } from "@/data/rooms";
import { formatCurrencyINR } from "@/lib/availability";

interface PricingBreakdownCardProps {
  pricing: PricingBreakdown;
  variant?: "light" | "soft";
  compact?: boolean;
}

export default function PricingBreakdownCard({
  pricing,
  variant = "light",
  compact = false,
}: PricingBreakdownCardProps) {
  const stayLabel = `${pricing.nights} ${
    pricing.nights === 1 ? "night" : "nights"
  }${
    pricing.rooms > 1
      ? ` × ${pricing.rooms} ${pricing.rooms === 1 ? "room" : "rooms"}`
      : ""
  }`;

  const roomRowLabel = pricing.isPackageRate
    ? `Room & plan (${pricing.planCode || "Package"})`
    : "Room charge";

  return (
    <div
      className={`pricing-breakdown pricing-breakdown--${variant}${
        compact ? " pricing-breakdown--compact" : ""
      }`}
    >
      <div className="pricing-breakdown__head">
        <span>Stay price breakdown</span>
        <span>{stayLabel}</span>
      </div>

      <dl className="pricing-breakdown__rows">
        <div className="pricing-breakdown__row">
          <dt>
            {roomRowLabel}
            {pricing.nights > 1 || pricing.rooms > 1 ? (
              <small>
                {" "}
                ({formatCurrencyINR(pricing.perNightRoomCharge)}/night)
              </small>
            ) : null}
          </dt>
          <dd>{formatCurrencyINR(pricing.roomCharge)}</dd>
        </div>

        {pricing.hasAdditionalTariff ? (
          <div className="pricing-breakdown__row">
            <dt>
              Meal plan / tariff ({pricing.planCode || pricing.planLabel || "Add-on"})
              {pricing.nights > 1 || pricing.rooms > 1 ? (
                <small>
                  {" "}
                  ({formatCurrencyINR(pricing.perNightTariffCharge)}/night)
                </small>
              ) : null}
            </dt>
            <dd>{formatCurrencyINR(pricing.tariffCharge)}</dd>
          </div>
        ) : null}

        <div className="pricing-breakdown__row pricing-breakdown__row--subtotal">
          <dt>Subtotal before GST</dt>
          <dd>{formatCurrencyINR(pricing.subtotal)}</dd>
        </div>

        <div className="pricing-breakdown__row">
          <dt>GST ({pricing.gstPercent}%)</dt>
          <dd>{formatCurrencyINR(pricing.gstAmount)}</dd>
        </div>

        <div className="pricing-breakdown__row pricing-breakdown__row--total">
          <dt>
            Total including GST
            {pricing.nights > 1 || pricing.rooms > 1 ? (
              <small>
                {" "}
                ({formatCurrencyINR(pricing.perNightTotal)}/night incl. GST)
              </small>
            ) : null}
          </dt>
          <dd>{formatCurrencyINR(pricing.total)}</dd>
        </div>
      </dl>
    </div>
  );
}
