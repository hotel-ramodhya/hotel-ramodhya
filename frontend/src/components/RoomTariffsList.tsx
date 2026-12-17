import type { RoomItem, RoomTariffItem } from "@/data/rooms";
import {
  filterTariffsForStayDates,
  formatCurrencyINR,
  formatReadableDate,
  resolvePricingBreakdown,
} from "@/lib/availability";
import PricingBreakdownCard from "@/components/PricingBreakdownCard";

export default function RoomTariffsList({
  tariffs,
  room,
  nights = 1,
  checkIn,
  checkOut,
}: {
  tariffs?: RoomTariffItem[];
  room?: Pick<RoomItem, "displayedRate" | "displayedPricing">;
  nights?: number;
  checkIn?: string;
  checkOut?: string;
}) {
  const validTariffs = filterTariffsForStayDates(
    tariffs || [],
    checkIn,
    checkOut
  );
  if (validTariffs.length === 0) return null;

  return (
    <div style={{ marginTop: "24px", marginBottom: "24px" }}>
      <h2>Available Meal Plans &amp; Tariffs</h2>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: "14px",
          marginTop: "12px",
        }}
      >
          {
            validTariffs.map((plan) => {
              const pricing = resolvePricingBreakdown(room, plan, nights, 1);
              return (
                <div
                  key={plan.id}
                  className="prose-card prose-card--soft"
                  style={{
                    padding: "18px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "baseline",
                      gap: "8px",
                    }}
                  >
                    <strong style={{ color: "var(--ink-dark)" }}>{plan.label}</strong>
                    <span
                      style={{
                        fontWeight: 700,
                        color: "var(--accent-text)",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {formatCurrencyINR(pricing.perNightTotal)} / night
                    </span>
                  </div>

                  <div
                    style={{
                      fontSize: "0.82rem",
                      color: "var(--ink-muted)",
                      display: "flex",
                      justifyContent: "space-between",
                      gap: "8px",
                      flexWrap: "wrap",
                    }}
                  >
                    <span>{pricing.taxInclusiveLabel}</span>
                    {plan.validFrom || plan.validTo ? (
                      <span>
                        Valid{" "}
                        {plan.validFrom ? formatReadableDate(plan.validFrom) : "Any"} –{" "}
                        {plan.validTo ? formatReadableDate(plan.validTo) : "Any"}
                      </span>
                    ) : null}
                  </div>

                  <PricingBreakdownCard pricing={pricing} variant="light" compact />
                </div>
              );
            })
          }
      </div>
    </div>
  );
}
