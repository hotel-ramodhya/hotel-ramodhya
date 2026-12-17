"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useAdminStore } from "@/components/AdminStoreProvider";
import {
  BookingFormModal,
  type BookingCreateDefaults,
} from "@/components/BookingModal";
import { CalendarIcon } from "@/components/Icons";
import { RefreshingIndicator, SectionLoader } from "@/components/LoadingState";
import { AvailabilityStatusBadge } from "@/components/StatusBadge";
import { adminApi } from "@/lib/api-client";
import {
  addDays,
  formatCurrencyINR,
  formatDisplayDate,
  formatShortDate,
} from "@/lib/dates";
import type { AvailabilityResponse } from "@/lib/types";

export default function AvailabilityPage() {
  const { today, refreshVersion } = useAdminStore();

  const [checkInInput, setCheckInInput] = useState(today);
  const [checkOutInput, setCheckOutInput] = useState(addDays(today, 2));
  const [appliedCheckIn, setAppliedCheckIn] = useState(today);
  const [appliedCheckOut, setAppliedCheckOut] = useState(addDays(today, 2));

  const [data, setData] = useState<AvailabilityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [bookingDefaults, setBookingDefaults] = useState<
    BookingCreateDefaults | undefined
  >(undefined);
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const fetchAvailability = useCallback(
    async (start: string, end: string) => {
      setLoading(true);
      setError(null);
      try {
        const res = await adminApi.getAvailability(start, end);
        setData(res);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load availability."
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void fetchAvailability(appliedCheckIn, appliedCheckOut);
  }, [appliedCheckIn, appliedCheckOut, fetchAvailability, refreshVersion]);

  const applyRange = (start: string, end: string) => {
    setCheckInInput(start);
    setCheckOutInput(end);
    setAppliedCheckIn(start);
    setAppliedCheckOut(end);
  };

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    if (!checkInInput || !checkOutInput || checkOutInput <= checkInInput) {
      setError("Check-out date must be after the check-in date.");
      return;
    }
    setAppliedCheckIn(checkInInput);
    setAppliedCheckOut(checkOutInput);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Availability</h1>
        </div>
        {loading && data ? (
          <div className="page-head__actions">
            <RefreshingIndicator label="Checking availability" />
          </div>
        ) : null}
      </div>

      {feedback ? (
        <div className="alert alert--success" role="status">
          {feedback}
        </div>
      ) : null}

      <form
        onSubmit={handleSearch}
        className="availability-search-bar"
        aria-label="Check stay dates"
        noValidate
      >
        <div className="field">
          <label htmlFor="avail-checkin" className="field__label">
            Check-in Date
          </label>
          <input
            id="avail-checkin"
            type="date"
            className="input"
            min={today}
            value={checkInInput}
            onChange={(e) => {
              const val = e.target.value;
              setCheckInInput(val);
              setError(null);
              if (val && (!checkOutInput || checkOutInput <= val)) {
                setCheckOutInput(addDays(val, 1));
              }
            }}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="avail-checkout" className="field__label">
            Check-out Date
          </label>
          <input
            id="avail-checkout"
            type="date"
            className="input"
            min={addDays(checkInInput || today, 1)}
            value={checkOutInput}
            onChange={(e) => {
              setCheckOutInput(e.target.value);
              setError(null);
            }}
            required
          />
        </div>

        <button type="submit" className="btn btn-primary" disabled={loading}>
          <CalendarIcon />
          <span>{loading ? "Checking..." : "Check Dates"}</span>
        </button>

        <div className="availability-presets">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => applyRange(today, addDays(today, 1))}
          >
            Tonight
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => applyRange(addDays(today, 2), addDays(today, 4))}
          >
            +2 Days
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => applyRange(addDays(today, 4), addDays(today, 6))}
          >
            +4 Days
          </button>
        </div>
      </form>

      {error ? (
        <div
          className="alert alert--error"
          role="alert"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <span>{error}</span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={loading}
            onClick={() => void fetchAvailability(appliedCheckIn, appliedCheckOut)}
          >
            {loading ? "Retrying..." : "Retry"}
          </button>
        </div>
      ) : null}

      {loading && !data ? (
        <div className="panel">
          <SectionLoader label="Checking room availability..." rows={3} />
        </div>
      ) : null}

      {data ? (
        <>
          <div className="panel">
            <div className="panel__head">
              <div>
                <h2 className="panel__title">
                  Availability for {formatDisplayDate(data.checkIn)} –{" "}
                  {formatDisplayDate(data.checkOut)}
                </h2>
                <p className="panel__sub">
                  {data.nights} {data.nights === 1 ? "night" : "nights"}
                </p>
              </div>
            </div>

            <div className="panel__body">
              <div className="availability-cards">
                {data.rooms.map((summary) => (
                  <article
                    key={summary.room.id}
                    className="avail-room-card"
                    aria-label={summary.room.name}
                  >
                    <div className="avail-room-card__head">
                      <div>
                        <h3 className="avail-room-card__title">
                          {summary.room.name}
                        </h3>
                        <div className="cell-secondary">
                          {formatCurrencyINR(
                            summary.room.displayedPricing?.perNightTotal ??
                              summary.room.displayedRate
                          )}{" "}
                          / night (Incl. GST) ·{" "}
                          {summary.room.displayedPricing
                            ? `Stay: ${formatCurrencyINR(
                                summary.room.displayedPricing.total
                              )} · `
                            : ""}
                          {summary.room.isPublished
                            ? "Published"
                            : "Hidden on site"}
                        </div>
                      </div>
                      <AvailabilityStatusBadge
                        status={summary.status}
                        available={summary.available}
                      />
                    </div>

                    <div className="avail-metrics">
                      <div>
                        <div className="avail-metric__label">Total</div>
                        <div className="avail-metric__val">
                          {summary.totalRooms}
                        </div>
                      </div>
                      <div>
                        <div className="avail-metric__label">Peak Booked</div>
                        <div className="avail-metric__val">
                          {summary.maxBooked}
                        </div>
                      </div>
                      <div>
                        <div className="avail-metric__label">Available</div>
                        <div className="avail-metric__val">
                          {summary.available}
                        </div>
                      </div>
                    </div>

                    <div>
                      <div
                        className="record-card__k"
                        style={{ marginBottom: 6 }}
                      >
                        Nightly Breakdown
                      </div>
                      <div className="night-pills">
                        {summary.nightBreakdown.map((night) => (
                          <span
                            key={night.date}
                            className={`night-pill${night.available === 0 ? " night-pill--full" : ""
                              }`}
                          >
                            {formatShortDate(night.date)}: {night.available}{" "}
                            free
                          </span>
                        ))}
                      </div>
                    </div>

                    <div style={{ marginTop: "auto" }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ width: "100%" }}
                        disabled={summary.available === 0}
                        onClick={() => {
                          setBookingDefaults({
                            roomTypeId: summary.room.id,
                            checkIn: data.checkIn,
                            checkOut: data.checkOut,
                          });
                          setBookingModalOpen(true);
                        }}
                      >
                        {summary.available === 0
                          ? "Sold Out for Selected Dates"
                          : "New Booking"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </div>

          <section
            className="panel desktop-calendar-panel"
            aria-labelledby="seven-day-grid-heading"
          >
            <div className="panel__head">
              <div>
                <h2 id="seven-day-grid-heading" className="panel__title">
                  7-Night Availability Grid (from{" "}
                  {formatDisplayDate(data.checkIn)})
                </h2>
              </div>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Room Type</th>
                    <th>Total</th>
                    {data.matrixDays.map((day) => (
                      <th key={day}>{formatShortDate(day)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.sevenDayGrid.map((row) => (
                    <tr key={row.roomTypeId}>
                      <td>
                        <div className="cell-primary">{row.name}</div>
                        {!row.isPublished ? (
                          <div className="cell-secondary">Hidden on website</div>
                        ) : null}
                      </td>
                      <td>{row.totalRooms}</td>
                      {row.nights.map((night) => (
                        <td key={night.date}>
                          <span
                            className={`badge ${night.available === 0
                              ? "badge--sold_out"
                              : night.available === 1
                                ? "badge--limited"
                                : "badge--available"
                              }`}
                          >
                            {night.available}/{row.totalRooms}
                          </span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}

      <BookingFormModal
        open={bookingModalOpen}
        defaults={bookingDefaults}
        onClose={() => setBookingModalOpen(false)}
        onCreated={(created) => {
          setFeedback(
            `Booking ${created.reference} confirmed for ${created.guestName}. Inventory updated.`
          );
          void fetchAvailability(appliedCheckIn, appliedCheckOut);
        }}
      />
    </>
  );
}
