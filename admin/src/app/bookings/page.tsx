"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAdminStore } from "@/components/AdminStoreProvider";
import {
  BookingDetailModal,
  BookingFormModal,
  type BookingCreateDefaults,
} from "@/components/BookingModal";
import { SearchIcon } from "@/components/Icons";
import { RefreshingIndicator, SectionLoader } from "@/components/LoadingState";
import RowActionsMenu from "@/components/RowActionsMenu";
import {
  BookingStatusBadge,
  PaymentStatusBadge,
} from "@/components/StatusBadge";
import { adminApi } from "@/lib/api-client";
import {
  calculateNights,
  formatBookingSource,
  formatCurrencyINR,
  formatShortDate,
} from "@/lib/dates";
import type { Booking, BookingStayStatus, PaginationMeta } from "@/lib/types";

type QuickScopeFilter =
  | "all"
  | "arrivals_today"
  | "departures_today"
  | "upcoming";

function BookingsContent() {
  const searchParams = useSearchParams();
  const { rooms, refreshVersion } = useAdminStore();

  const initialScope =
    (searchParams.get("filter") as QuickScopeFilter) || "all";
  const initialStatus =
    (searchParams.get("status") as BookingStayStatus | "all") || "all";
  const paramBookingId = searchParams.get("bookingId");

  const [search, setSearch] = useState("");
  const [scopeFilter, setScopeFilter] = useState<QuickScopeFilter>(
    ["all", "arrivals_today", "departures_today", "upcoming"].includes(
      initialScope
    )
      ? initialScope
      : "all"
  );
  const [dateFilter, setDateFilter] = useState("");
  const [roomFilter, setRoomFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<BookingStayStatus | "all">(
    initialStatus === "upcoming" ||
      initialStatus === "in_home" ||
      initialStatus === "departured" ||
      initialStatus === "cancelled"
      ? (initialStatus as BookingStayStatus)
      : "all"
  );
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<Booking[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createDefaults, setCreateDefaults] = useState<
    BookingCreateDefaults | undefined
  >(undefined);
  const [activeBooking, setActiveBooking] = useState<Booking | null>(null);
  const [activeMode, setActiveMode] = useState<"view" | "edit">("view");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [downloadingPdfBooking, setDownloadingPdfBooking] =
    useState<Booking | null>(null);
  const [pdfError, setPdfError] = useState<{
    booking: Booking;
    message: string;
  } | null>(null);

  const handleDownloadVoucher = async (booking: Booking) => {
    if (downloadingPdfBooking) return;
    setPdfError(null);
    setDownloadingPdfBooking(booking);
    try {
      await adminApi.downloadBookingVoucherPdf(booking.id, booking.reference);
    } catch (err) {
      setPdfError({
        booking,
        message:
          err instanceof Error
            ? err.message
            : "Unable to generate booking voucher PDF.",
      });
    } finally {
      setDownloadingPdfBooking(null);
    }
  };

  const loadBookings = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await adminApi.listBookings({
        search: search.trim() || undefined,
        scope: scopeFilter,
        date: dateFilter || undefined,
        roomTypeId: roomFilter,
        status: statusFilter,
        page,
        limit: 20,
      });
      setItems(res.items);
      setPagination(res.pagination);
      setHasLoaded(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load bookings."
      );
    } finally {
      setLoading(false);
    }
  }, [search, scopeFilter, dateFilter, roomFilter, statusFilter, page]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings, refreshVersion]);

  useEffect(() => {
    if (!paramBookingId) return;
    adminApi
      .getBooking(paramBookingId)
      .then((res) => {
        setActiveBooking(res.booking);
        setActiveMode("view");
      })
      .catch(() => { });
  }, [paramBookingId]);

  const getRoomName = (roomTypeId: string) =>
    rooms.find((r) => r.id === roomTypeId)?.name || "Room Type";

  const hasActiveFilters =
    Boolean(search) ||
    scopeFilter !== "all" ||
    Boolean(dateFilter) ||
    roomFilter !== "all" ||
    statusFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setScopeFilter("all");
    setDateFilter("");
    setRoomFilter("all");
    setStatusFilter("all");
    setPage(1);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Bookings</h1>
        </div>
        <div className="page-head__actions">
          {loading && hasLoaded ? (
            <RefreshingIndicator label="Refreshing bookings" />
          ) : null}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setCreateDefaults(undefined);
              setCreateOpen(true);
            }}
          >
            New Booking
          </button>
        </div>
      </div>

      {feedback ? (
        <div className="alert alert--success" role="status">
          {feedback}
        </div>
      ) : null}

      {downloadingPdfBooking ? (
        <div className="alert alert--info" role="status">
          Generating PDF… ({downloadingPdfBooking.reference})
        </div>
      ) : null}

      {pdfError ? (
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
          <span>{pdfError.message}</span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={Boolean(downloadingPdfBooking)}
            onClick={() => void handleDownloadVoucher(pdfError.booking)}
          >
            Retry
          </button>
        </div>
      ) : null}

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
            onClick={() => void loadBookings()}
          >
            {loading ? "Retrying..." : "Retry"}
          </button>
        </div>
      ) : null}

      <section className="filter-bar" aria-label="Filter bookings">
        <div className="field">
          <label htmlFor="bk-search" className="field__label">
            Search Guest or Ref
          </label>
          <div className="search-input-wrap">
            <span className="search-input-wrap__icon">
              <SearchIcon />
            </span>
            <input
              id="bk-search"
              type="search"
              className="input"
              placeholder="Name, phone, or HR-1001"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="bk-scope" className="field__label">
            Schedule View
          </label>
          <select
            id="bk-scope"
            className="select"
            value={scopeFilter}
            onChange={(e) => {
              setScopeFilter(e.target.value as QuickScopeFilter);
              setPage(1);
            }}
          >
            <option value="all">All Dates</option>
            <option value="arrivals_today">Arrivals Today</option>
            <option value="departures_today">Departures Today</option>
            <option value="upcoming">Upcoming Confirmed</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="bk-date" className="field__label">
            Date
          </label>
          <input
            id="bk-date"
            type="date"
            className="input"
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className="field">
          <label htmlFor="bk-room-filter" className="field__label">
            Room Type
          </label>
          <select
            id="bk-room-filter"
            className="select"
            value={roomFilter}
            onChange={(e) => {
              setRoomFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Room Types</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="bk-status-filter" className="field__label">
            Status
          </label>
          <select
            id="bk-status-filter"
            className="select"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as BookingStayStatus | "all");
              setPage(1);
            }}
          >
            <option value="all">All Statuses</option>
            <option value="upcoming">Upcoming</option>
            <option value="in_home">In Home</option>
            <option value="departured">Departured</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </section>

      {hasActiveFilters ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <span className="panel__sub">
            Showing {pagination.total} matching booking(s)
          </span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={clearFilters}
          >
            Clear Filters
          </button>
        </div>
      ) : null}

      <section className="panel" aria-label="Bookings list">
        {loading && !hasLoaded ? (
          <SectionLoader label="Loading bookings..." rows={4} />
        ) : items.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state__title">No matching bookings</div>
            <p>
              Try adjusting your filters or create a new phone/walk-in booking.
            </p>
          </div>
        ) : (
          <>
            <div className="table-wrap desktop-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ref &amp; Guest</th>
                    <th>Dates</th>
                    <th>Room &amp; Total</th>
                    <th>Rooms</th>
                    <th>Source</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((booking) => {
                    const nights = calculateNights(
                      booking.checkIn,
                      booking.checkOut
                    );
                    return (
                      <tr key={booking.id}>
                        <td>
                          <div className="cell-primary">
                            {booking.guestName}
                          </div>
                          <div className="cell-secondary">
                            {booking.reference}
                            {booking.phone ? ` · ${booking.phone}` : ""}
                          </div>
                        </td>
                        <td>
                          <div>
                            {formatShortDate(booking.checkIn)} –{" "}
                            {formatShortDate(booking.checkOut)}
                          </div>
                          <div className="cell-secondary">
                            {nights} {nights === 1 ? "night" : "nights"}
                          </div>
                        </td>
                        <td>
                          <div>{getRoomName(booking.roomTypeId)}</div>
                          {booking.pricingSnapshot ? (
                            <div className="cell-secondary">
                              {booking.pricingSnapshot.planCode || "EP"} ·{" "}
                              <strong>
                                {formatCurrencyINR(booking.pricingSnapshot.total)}
                              </strong>{" "}
                              {booking.pricingSnapshot.gstPercent > 0
                                ? "(Incl. GST)"
                                : "(No GST)"}
                              {booking.advancePaid > 0 &&
                              booking.paymentStatus === "partially_paid"
                                ? ` · Paid ${formatCurrencyINR(booking.advancePaid)} · Bal ${formatCurrencyINR(booking.remainingBalance)}`
                                : ""}
                            </div>
                          ) : booking.tariffSnapshot ? (
                            <div className="cell-secondary">
                              {booking.tariffSnapshot.mealPlanCode} ·{" "}
                              {formatCurrencyINR(
                                booking.tariffSnapshot.estimatedTotal
                              )}
                            </div>
                          ) : null}
                        </td>
                        <td>{booking.quantity}</td>
                        <td>
                          <span className="cell-secondary" style={{ color: "var(--ink-dark)", marginTop: 0 }}>
                            {formatBookingSource(booking.source)}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
                            <BookingStatusBadge stayStatus={booking.stayStatus} />
                            <PaymentStatusBadge status={booking.paymentStatus} />
                          </div>
                        </td>
                        <td>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => {
                                setActiveBooking(booking);
                                setActiveMode("view");
                              }}
                            >
                              View
                            </button>
                            {
                              booking.isEditable &&
                                booking.stayStatus !== "departured" &&
                                booking.stayStatus !== "cancelled" ? (
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  onClick={() => {
                                    setActiveBooking(booking);
                                    setActiveMode("edit");
                                  }}
                                >
                                  Edit Dates
                                </button>
                              ) : null
                            }
                            <RowActionsMenu
                              label={`More actions for booking ${booking.reference}`}
                              disabled={downloadingPdfBooking?.id === booking.id}
                              items={[
                                {
                                  label:
                                    downloadingPdfBooking?.id === booking.id
                                      ? "Generating PDF…"
                                      : "Download Voucher",
                                  disabled: Boolean(downloadingPdfBooking),
                                  onSelect: () =>
                                    void handleDownloadVoucher(booking),
                                },
                              ]}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mobile-card-list">
              {items.map((booking) => {
                const nights = calculateNights(
                  booking.checkIn,
                  booking.checkOut
                );
                return (
                  <div key={booking.id} className="record-card">
                    <div className="record-card__top">
                      <div>
                        <div className="cell-primary">{booking.guestName}</div>
                        <div className="cell-secondary">
                          {booking.reference}
                          {booking.phone ? ` · ${booking.phone}` : ""}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <BookingStatusBadge stayStatus={booking.stayStatus} />
                        <PaymentStatusBadge status={booking.paymentStatus} />
                      </div>
                    </div>

                    <div className="record-card__meta">
                      <div className="record-card__kv">
                        <span className="record-card__k">Stay Dates</span>
                        <span className="record-card__v">
                          {formatShortDate(booking.checkIn)} –{" "}
                          {formatShortDate(booking.checkOut)} ({nights}n)
                        </span>
                      </div>
                      <div className="record-card__kv">
                        <span className="record-card__k">Room &amp; Total</span>
                        <span className="record-card__v">
                          {booking.quantity} × {getRoomName(booking.roomTypeId)}
                          {booking.pricingSnapshot
                            ? ` · ${formatCurrencyINR(booking.pricingSnapshot.total)} ${booking.pricingSnapshot.gstPercent > 0 ? "(Incl. GST)" : "(No GST)"}`
                            : booking.tariffSnapshot
                              ? ` · ${formatCurrencyINR(booking.tariffSnapshot.estimatedTotal)}`
                              : ""}
                          {booking.advancePaid > 0 &&
                          booking.paymentStatus === "partially_paid"
                            ? ` · Bal ${formatCurrencyINR(booking.remainingBalance)}`
                            : ""}
                        </span>
                      </div>
                      <div className="record-card__kv">
                        <span className="record-card__k">Source</span>
                        <span className="record-card__v">
                          {formatBookingSource(booking.source)}
                        </span>
                      </div>
                    </div>

                    <div className="record-card__actions">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          setActiveBooking(booking);
                          setActiveMode("view");
                        }}
                      >
                        View Details
                      </button>
                      {
                        booking.isEditable &&
                          booking.stayStatus !== "departured" &&
                          booking.stayStatus !== "cancelled" ? (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => {
                              setActiveBooking(booking);
                              setActiveMode("edit");
                            }}
                          >
                            Edit Dates
                          </button>
                        ) : null
                      }
                      <RowActionsMenu
                        label={`More actions for booking ${booking.reference}`}
                        disabled={downloadingPdfBooking?.id === booking.id}
                        items={[
                          {
                            label:
                              downloadingPdfBooking?.id === booking.id
                                ? "Generating PDF…"
                                : "Download Voucher",
                            disabled: Boolean(downloadingPdfBooking),
                            onSelect: () => void handleDownloadVoucher(booking),
                          },
                        ]}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {pagination.totalPages > 1 ? (
              <div className="pagination-bar">
                <span>
                  Page {pagination.page} of {pagination.totalPages} (
                  {pagination.total} total)
                </span>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={page >= pagination.totalPages}
                    onClick={() =>
                      setPage((p) => Math.min(pagination.totalPages, p + 1))
                    }
                  >
                    Next
                  </button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </section>

      <BookingFormModal
        open={createOpen}
        defaults={createDefaults}
        onClose={() => setCreateOpen(false)}
        onCreated={(created) => {
          setFeedback(
            `Booking ${created.reference} confirmed for ${created.guestName}.`
          );
          void loadBookings();
        }}
      />

      <BookingDetailModal
        booking={activeBooking}
        initialMode={activeMode}
        onClose={() => setActiveBooking(null)}
        onUpdated={(msg) => {
          setFeedback(msg);
          void loadBookings();
        }}
      />
    </>
  );
}

export default function BookingsPage() {
  return (
    <Suspense
      fallback={<div className="panel panel__body">Loading bookings...</div>}
    >
      <BookingsContent />
    </Suspense>
  );
}
