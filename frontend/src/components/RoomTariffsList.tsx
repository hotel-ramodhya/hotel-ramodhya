import type { RoomTariffItem } from "@/data/rooms";

export default function RoomTariffsList({
  tariffs,
}: {
  tariffs?: RoomTariffItem[];
}) {
  if (!tariffs || tariffs.length === 0) return null;

  return (
    <div style={{ marginTop: "24px", marginBottom: "24px" }}>
      <h2>Available Meal Plans &amp; Tariffs</h2>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: "12px",
          marginTop: "12px",
        }}
      >
        {tariffs.map((plan) => {
          return (
            <div
              key={plan.id}
              className="prose-card prose-card--soft"
              style={{ padding: "18px" }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                  gap: "8px",
                  marginBottom: "8px",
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
                  ₹{plan.nightlyRate.toLocaleString("en-IN")} / night
                </span>
              </div>

              {/* Plans Includes */}
              {/* {plan.inclusions.length > 0 ? (
              <ul
                style={{
                  margin: 0,
                  paddingLeft: "18px",
                  fontSize: "0.9rem",
                  color: "var(--ink-body)",
                }}
              >
                {plan.inclusions.map((inc) => (
                  <li key={inc}>{inc}</li>
                ))}
              </ul>
            ) : null} */}
            </div>
          );
        })}
      </div>
    </div>
  );
}
