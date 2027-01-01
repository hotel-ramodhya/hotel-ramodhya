import { PaymentStatusBadge } from "@/components/StatusBadge";
import {
  calculateRemainingBalance,
  derivePaymentStatus,
  formatCurrencyINR,
} from "@/lib/dates";
import type { PaymentStatus, PricingBreakdown } from "@/lib/types";

interface PricingBreakdownCardProps {
  pricing: PricingBreakdown;
  title?: string;
  advancePaid?: number;
  remainingBalance?: number;
  paymentStatus?: PaymentStatus;
  showPaymentSummary?: boolean;
}

export function PricingBreakdownCard({
  pricing,
  title,
  advancePaid = 0,
  remainingBalance,
  paymentStatus,
  showPaymentSummary = false,
}: PricingBreakdownCardProps) {
  const stayLabel = `${pricing.nights} ${
    pricing.nights === 1 ? "night" : "nights"
  } × ${pricing.rooms} ${pricing.rooms === 1 ? "room" : "rooms"}`;

  const hasGst = pricing.gstPercent > 0;
  const effectiveBalance =
    remainingBalance !== undefined
      ? remainingBalance
      : calculateRemainingBalance(pricing.total, advancePaid);
  const effectivePaymentStatus =
    paymentStatus ?? derivePaymentStatus(pricing.total, advancePaid);

  const roomRowLabel = pricing.isPackageRate
    ? `Room Price (${pricing.planCode || "Package"})`
    : "Room Price";

  return (
    <div
      style={{
        border: "1px solid var(--border-strong)",
        borderRadius: "var(--radius-sm)",
        backgroundColor: "var(--bg-warm)",
        padding: "12px 14px",
        fontSize: "0.875rem",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          marginBottom: 8,
          paddingBottom: 6,
          borderBottom: "1px solid var(--border)",
          fontWeight: 600,
          color: "var(--ink-dark)",
        }}
      >
        <span>{title || "Live Booking Summary"}</span>
        <span style={{ fontSize: "0.78rem", color: "var(--ink-muted)" }}>
          {stayLabel}
        </span>
      </div>

      <dl
        style={{
          margin: 0,
          display: "flex",
          flexDirection: "column",
          gap: 6,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            color: "var(--ink-body)",
          }}
        >
          <dt>{roomRowLabel}</dt>
          <dd style={{ margin: 0, fontWeight: 500 }}>
            {formatCurrencyINR(pricing.perNightRoomCharge)}
          </dd>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            color: "var(--ink-body)",
          }}
        >
          <dt>
            Number of Nights
            {pricing.rooms > 1 ? ` (× ${pricing.rooms} rooms)` : ""}
          </dt>
          <dd style={{ margin: 0, fontWeight: 500 }}>{pricing.nights}</dd>
        </div>

        {pricing.hasAdditionalTariff ? (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 12,
              color: "var(--ink-body)",
            }}
          >
            <dt>
              Meal plan / tariff ({pricing.planCode || pricing.planLabel || "Add-on"}{" "}
              · {formatCurrencyINR(pricing.perNightTariffCharge)}/night)
            </dt>
            <dd style={{ margin: 0, fontWeight: 500 }}>
              {formatCurrencyINR(pricing.tariffCharge)}
            </dd>
          </div>
        ) : null}

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            paddingTop: 6,
            borderTop: "1px dashed var(--border-strong)",
            color: "var(--ink-dark)",
            fontWeight: 600,
          }}
        >
          <dt>Subtotal</dt>
          <dd style={{ margin: 0 }}>{formatCurrencyINR(pricing.subtotal)}</dd>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            color: "var(--ink-body)",
          }}
        >
          <dt>{hasGst ? `GST (${pricing.gstPercent}%)` : "GST (Not applied)"}</dt>
          <dd style={{ margin: 0 }}>{formatCurrencyINR(pricing.gstAmount)}</dd>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            gap: 12,
            marginTop: 4,
            padding: "8px 10px",
            borderRadius: 4,
            backgroundColor: "var(--accent-soft)",
            border: "1px solid #fed7aa",
            color: "var(--ink-dark)",
            fontWeight: 700,
            fontSize: "0.95rem",
          }}
        >
          <dt>
            Grand Total
            <span
              style={{
                display: "block",
                fontWeight: 500,
                fontSize: "0.75rem",
                color: "var(--ink-muted)",
              }}
            >
              {hasGst
                ? `${formatCurrencyINR(pricing.perNightTotal)}/night incl. ${pricing.gstPercent}% GST`
                : `${formatCurrencyINR(pricing.perNightTotal)}/night · No GST`}
            </span>
          </dt>
          <dd style={{ margin: 0, color: "#9a3412", fontSize: "1.05rem" }}>
            {formatCurrencyINR(pricing.total)}
          </dd>
        </div>

        {showPaymentSummary ? (
          <>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                paddingTop: 6,
                color: "var(--ink-body)",
              }}
            >
              <dt>Advance Paid</dt>
              <dd style={{ margin: 0, fontWeight: 600 }}>
                {formatCurrencyINR(advancePaid)}
              </dd>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                color: "var(--ink-dark)",
                fontWeight: 700,
              }}
            >
              <dt style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <span>Remaining Balance</span>
                <PaymentStatusBadge status={effectivePaymentStatus} />
              </dt>
              <dd
                style={{
                  margin: 0,
                  color:
                    effectiveBalance > 0 ? "#9a3412" : "#166534",
                }}
              >
                {formatCurrencyINR(effectiveBalance)}
              </dd>
            </div>
          </>
        ) : null}
      </dl>
    </div>
  );
}
