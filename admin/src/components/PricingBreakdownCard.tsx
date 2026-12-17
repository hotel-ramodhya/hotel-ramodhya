import { formatCurrencyINR } from "@/lib/dates";
import type { PricingBreakdown } from "@/lib/types";

interface PricingBreakdownCardProps {
  pricing: PricingBreakdown;
  title?: string;
}

export function PricingBreakdownCard({
  pricing,
  title,
}: PricingBreakdownCardProps) {
  const stayLabel = `${pricing.nights} ${
    pricing.nights === 1 ? "night" : "nights"
  } × ${pricing.rooms} ${pricing.rooms === 1 ? "room" : "rooms"}`;

  const roomRowLabel = pricing.isPackageRate
    ? `Room & plan (${pricing.planCode || "Package"})`
    : "Room charge";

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
        <span>{title || "Pricing Breakdown"}</span>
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
          <dt>
            {roomRowLabel} ({formatCurrencyINR(pricing.perNightRoomCharge)}/night)
          </dt>
          <dd style={{ margin: 0, fontWeight: 500 }}>
            {formatCurrencyINR(pricing.roomCharge)}
          </dd>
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
          <dt>Subtotal before GST</dt>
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
          <dt>GST ({pricing.gstPercent}%)</dt>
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
            Total including GST
            <span
              style={{
                display: "block",
                fontWeight: 500,
                fontSize: "0.75rem",
                color: "var(--ink-muted)",
              }}
            >
              {formatCurrencyINR(pricing.perNightTotal)}/night incl. GST
            </span>
          </dt>
          <dd style={{ margin: 0, color: "#9a3412", fontSize: "1.05rem" }}>
            {formatCurrencyINR(pricing.total)}
          </dd>
        </div>
      </dl>
    </div>
  );
}
