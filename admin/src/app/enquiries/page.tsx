"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAdminStore } from "@/components/AdminStoreProvider";
import { BookingFormModal } from "@/components/BookingModal";
import { CloseIcon, DownloadIcon, SearchIcon } from "@/components/Icons";
import { RefreshingIndicator, SectionLoader } from "@/components/LoadingState";
import { PricingBreakdownCard } from "@/components/PricingBreakdownCard";
import RowActionsMenu from "@/components/RowActionsMenu";
import { EnquiryStatusBadge } from "@/components/StatusBadge";
import { adminApi } from "@/lib/api-client";
import {
  calculateNights,
  formatCurrencyINR,
  formatDisplayDate,
  formatShortDate,
} from "@/lib/dates";
import type { Enquiry, EnquiryStatus, PaginationMeta } from "@/lib/types";

function EnquiriesContent() {
  const searchParams = useSearchParams();
  const { rooms, refreshVersion, setNewEnquiryCount, notifyEnquiriesChanged } =
    useAdminStore();

  const initialStatus =
    (searchParams.get("status") as EnquiryStatus | "all") || "all";
  const paramEnquiryId = searchParams.get("enquiryId");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<EnquiryStatus | "all">(
    ["all", "new", "contacted", "confirmed", "closed"].includes(initialStatus)
      ? initialStatus
      : "all"
  );
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<Enquiry[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedEnquiry, setSelectedEnquiry] = useState<Enquiry | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [savingDetail, setSavingDetail] = useState(false);
  const [confirmEnquiry, setConfirmEnquiry] = useState<Enquiry | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [downloadingPdfEnquiry, setDownloadingPdfEnquiry] =
    useState<Enquiry | null>(null);
  const [listPdfError, setListPdfError] = useState<{
    enquiry: Enquiry;
    message: string;
  } | null>(null);
  const [modalDownloadingPdf, setModalDownloadingPdf] = useState(false);
  const [modalPdfError, setModalPdfError] = useState<string | null>(null);

  const loadEnquiries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listEnquiries({
        status: statusFilter,
        search: search.trim() || undefined,
        page,
        limit: 20,
      });
      setItems(res.items);
      setPagination(res.pagination);
      setNewEnquiryCount(res.newCount);
      setHasLoaded(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load enquiries."
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, page, setNewEnquiryCount]);

  useEffect(() => {
    void loadEnquiries();
  }, [loadEnquiries, refreshVersion]);

  useEffect(() => {
    if (!paramEnquiryId) return;
    adminApi
      .getEnquiry(paramEnquiryId)
      .then((res) => {
        setSelectedEnquiry(res.enquiry);
        setNotesDraft(res.enquiry.internalNotes);
        setActionError(null);
      })
      .catch(() => { });
  }, [paramEnquiryId]);

  useEffect(() => {
    if (!selectedEnquiry) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !savingDetail) setSelectedEnquiry(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [selectedEnquiry, savingDetail]);

  const getRoomName = (roomTypeId: string, fallback: string) =>
    rooms.find((r) => r.id === roomTypeId)?.name || fallback || "Room Type";

  const handleOpenEnquiry = (enq: Enquiry) => {
    setSelectedEnquiry(enq);
    setNotesDraft(enq.internalNotes);
    setActionError(null);
    setModalPdfError(null);
    setModalDownloadingPdf(false);
  };

  const handleDownloadListEnquiryPdf = async (enq: Enquiry) => {
    if (downloadingPdfEnquiry) return;
    setListPdfError(null);
    setDownloadingPdfEnquiry(enq);
    try {
      await adminApi.downloadEnquirySummaryPdf(enq.id, enq.reference);
    } catch (err) {
      setListPdfError({
        enquiry: enq,
        message:
          err instanceof Error
            ? err.message
            : "Unable to generate enquiry PDF.",
      });
    } finally {
      setDownloadingPdfEnquiry(null);
    }
  };

  const handleDownloadModalEnquiryPdf = async () => {
    if (!selectedEnquiry || modalDownloadingPdf) return;
    setModalPdfError(null);
    setModalDownloadingPdf(true);
    try {
      await adminApi.downloadEnquirySummaryPdf(
        selectedEnquiry.id,
        selectedEnquiry.reference
      );
    } catch (err) {
      setModalPdfError(
        err instanceof Error
          ? err.message
          : "Unable to generate enquiry PDF."
      );
    } finally {
      setModalDownloadingPdf(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedEnquiry) return;
    setActionError(null);
    setSavingDetail(true);
    try {
      const res = await adminApi.updateEnquiry(selectedEnquiry.id, {
        internalNotes: notesDraft,
      });
      setSelectedEnquiry(res.enquiry);
      setFeedback(`Saved internal notes for ${res.enquiry.reference}.`);
      await loadEnquiries();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not save notes."
      );
    } finally {
      setSavingDetail(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Enquiries</h1>
        </div>
        {loading && hasLoaded ? (
          <div className="page-head__actions">
            <RefreshingIndicator label="Refreshing enquiries" />
          </div>
        ) : null}
      </div>

      {feedback ? (
        <div className="alert alert--success" role="status">
          {feedback}
        </div>
      ) : null}

      {downloadingPdfEnquiry ? (
        <div className="alert alert--info" role="status">
          Generating PDF… ({downloadingPdfEnquiry.reference})
        </div>
      ) : null}

      {listPdfError ? (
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
          <span>{listPdfError.message}</span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={Boolean(downloadingPdfEnquiry)}
            onClick={() => void handleDownloadListEnquiryPdf(listPdfError.enquiry)}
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
            onClick={() => void loadEnquiries()}
          >
            {loading ? "Retrying..." : "Retry"}
          </button>
        </div>
      ) : null}

      <section
        className="filter-bar"
        style={{
          gridTemplateColumns: "minmax(220px, 1.5fr) minmax(180px, 1fr) auto",
        }}
        aria-label="Filter enquiries"
      >
        <div className="field">
          <label htmlFor="enq-search" className="field__label">
            Search Enquiries
          </label>
          <div className="search-input-wrap">
            <span className="search-input-wrap__icon">
              <SearchIcon />
            </span>
            <input
              id="enq-search"
              type="search"
              className="input"
              placeholder="Guest name, phone, or ENQ-2001"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="enq-status-filter" className="field__label">
            Status
          </label>
          <select
            id="enq-status-filter"
            className="select"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as EnquiryStatus | "all");
              setPage(1);
            }}
          >
            <option value="all">All Statuses</option>
            <option value="new">New</option>
            <option value="contacted">Contacted</option>
            <option value="confirmed">Confirmed</option>
            <option value="closed">Closed</option>
          </select>
        </div>

        {search || statusFilter !== "all" ? (
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              setSearch("");
              setStatusFilter("all");
              setPage(1);
            }}
          >
            Clear Filters
          </button>
        ) : (
          <div />
        )}
      </section>

      <section className="panel" aria-label="Enquiries list">
        {loading && !hasLoaded ? (
          <SectionLoader label="Loading enquiries..." rows={4} />
        ) : items.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state__title">No matching enquiries</div>
            <p>Try clearing the status filter or search query.</p>
          </div>
        ) : (
          <>
            <div className="table-wrap desktop-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Guest</th>
                    <th>Dates &amp; Guests</th>
                    <th>Preferred Room</th>
                    <th>Special Requests</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((enq) => {
                    const nights = calculateNights(enq.checkIn, enq.checkOut);
                    return (
                      <tr key={enq.id}>
                        <td>
                          <div className="cell-primary">{enq.guestName}</div>
                          <div className="cell-secondary">
                            {enq.reference} · {enq.phone}
                          </div>
                        </td>
                        <td>
                          <div>
                            {formatShortDate(enq.checkIn)} –{" "}
                            {formatShortDate(enq.checkOut)} ({nights}n)
                          </div>
                          <div className="cell-secondary">
                            {enq.adults} Adult(s)
                            {enq.children > 0
                              ? `, ${enq.children} Child(ren)`
                              : ""}
                          </div>
                        </td>
                        <td>
                          <div>
                            {getRoomName(enq.roomTypeId, enq.preferredRoomName)}
                          </div>
                          {enq.pricingSnapshot ? (
                            <div className="cell-secondary">
                              {enq.pricingSnapshot.planCode || "EP"} ·{" "}
                              <strong>
                                {formatCurrencyINR(enq.pricingSnapshot.total)}
                              </strong>{" "}
                              (Incl. GST)
                            </div>
                          ) : enq.tariffSnapshot ? (
                            <div className="cell-secondary">
                              {enq.tariffSnapshot.mealPlanCode} ·{" "}
                              {formatCurrencyINR(enq.tariffSnapshot.nightlyRate)}
                              /night
                            </div>
                          ) : null}
                        </td>
                        <td style={{ maxWidth: 260 }}>
                          <div className="cell-secondary" style={{ marginTop: 0 }}>
                            {enq.specialRequests || "—"}
                          </div>
                        </td>
                        <td>
                          <EnquiryStatusBadge status={enq.status} />
                          {enq.linkedBookingId ? (
                            <div className="cell-secondary">
                              <Link
                                href={`/bookings?bookingId=${enq.linkedBookingId}`}
                                style={{
                                  color: "var(--accent)",
                                  fontWeight: 600,
                                }}
                              >
                                {/* View Booking */}
                              </Link>
                            </div>
                          ) : null}
                        </td>
                        <td>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => handleOpenEnquiry(enq)}
                            >
                              Details
                            </button>
                            {!enq.linkedBookingId &&
                              enq.status !== "confirmed" ? (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => setConfirmEnquiry(enq)}
                              >
                                Confirm as Booking
                              </button>
                            ) : enq.linkedBookingId ? (
                              <Link
                                href={`/bookings?bookingId=${enq.linkedBookingId}`}
                                className="btn btn-outline btn-sm"
                              >
                                View Booking
                              </Link>
                            ) : null}
                            <RowActionsMenu
                              label={`More actions for enquiry ${enq.reference}`}
                              disabled={downloadingPdfEnquiry?.id === enq.id}
                              items={[
                                {
                                  label:
                                    downloadingPdfEnquiry?.id === enq.id
                                      ? "Generating PDF…"
                                      : "Download Enquiry PDF",
                                  disabled: Boolean(downloadingPdfEnquiry),
                                  onSelect: () =>
                                    void handleDownloadListEnquiryPdf(enq),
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
              {items.map((enq) => {
                const nights = calculateNights(enq.checkIn, enq.checkOut);
                return (
                  <div key={enq.id} className="record-card">
                    <div className="record-card__top">
                      <div>
                        <div className="cell-primary">{enq.guestName}</div>
                        <div className="cell-secondary">
                          {enq.reference} · {enq.phone}
                        </div>
                      </div>
                      <EnquiryStatusBadge status={enq.status} />
                    </div>

                    <div className="record-card__meta">
                      <div className="record-card__kv">
                        <span className="record-card__k">Stay Dates</span>
                        <span className="record-card__v">
                          {formatShortDate(enq.checkIn)} –{" "}
                          {formatShortDate(enq.checkOut)} ({nights}n)
                        </span>
                      </div>
                      <div className="record-card__kv">
                        <span className="record-card__k">Room &amp; Guests</span>
                        <span className="record-card__v">
                          {getRoomName(enq.roomTypeId, enq.preferredRoomName)}
                          {enq.pricingSnapshot
                            ? ` (${enq.pricingSnapshot.planCode || "EP"} · ${formatCurrencyINR(
                                enq.pricingSnapshot.total
                              )} Incl. GST)`
                            : enq.tariffSnapshot
                              ? ` (${enq.tariffSnapshot.mealPlanCode} · ${formatCurrencyINR(
                                  enq.tariffSnapshot.nightlyRate
                                )}/n)`
                              : ""}{" "}
                          · {enq.adults}A{enq.children > 0 ? ` ${enq.children}C` : ""}
                        </span>
                      </div>
                    </div>

                    {enq.specialRequests ? (
                      <div className="cell-secondary">
                        Request: {enq.specialRequests}
                      </div>
                    ) : null}

                    <div className="record-card__actions">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handleOpenEnquiry(enq)}
                      >
                        Details
                      </button>
                      {!enq.linkedBookingId && enq.status !== "confirmed" ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => setConfirmEnquiry(enq)}
                        >
                          Confirm as Booking
                        </button>
                      ) : enq.linkedBookingId ? (
                        <Link
                          href={`/bookings?bookingId=${enq.linkedBookingId}`}
                          className="btn btn-outline btn-sm"
                        >
                          View Booking
                        </Link>
                      ) : null}
                      <RowActionsMenu
                        label={`More actions for enquiry ${enq.reference}`}
                        disabled={downloadingPdfEnquiry?.id === enq.id}
                        items={[
                          {
                            label:
                              downloadingPdfEnquiry?.id === enq.id
                                ? "Generating PDF…"
                                : "Download Enquiry PDF",
                            disabled: Boolean(downloadingPdfEnquiry),
                            onSelect: () =>
                              void handleDownloadListEnquiryPdf(enq),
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

      {selectedEnquiry ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingDetail) {
              setSelectedEnquiry(null);
            }
          }}
        >
          <div
            className="modal-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="enquiry-detail-title"
          >
            <div className="modal-head">
              <div className="modal-head__title-group">
                <h2 id="enquiry-detail-title" className="modal-head__title">
                  {selectedEnquiry.reference} · {selectedEnquiry.guestName}
                </h2>
                <EnquiryStatusBadge status={selectedEnquiry.status} />
              </div>
              <div className="modal-head__actions">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={modalDownloadingPdf}
                  onClick={() => void handleDownloadModalEnquiryPdf()}
                >
                  <DownloadIcon />
                  {modalDownloadingPdf
                    ? "Generating PDF…"
                    : "Download Enquiry PDF"}
                </button>
                <button
                  type="button"
                  className="modal-close-btn"
                  aria-label="Close enquiry details"
                  disabled={savingDetail}
                  onClick={() => setSelectedEnquiry(null)}
                >
                  <CloseIcon />
                </button>
              </div>
            </div>

            {modalPdfError ? (
              <div
                className="alert alert--error"
                role="alert"
                style={{
                  margin: "12px 18px 0",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 10,
                  flexWrap: "wrap",
                }}
              >
                <span>{modalPdfError}</span>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={modalDownloadingPdf}
                  onClick={() => void handleDownloadModalEnquiryPdf()}
                >
                  Retry
                </button>
              </div>
            ) : null}

            <div className="modal-body">
              <div className="detail-grid">
                <div>
                  <div className="record-card__k">Contact Details</div>
                  <div className="record-card__v">{selectedEnquiry.phone}</div>
                  <div className="cell-secondary">
                    {selectedEnquiry.email || "No email provided"}
                  </div>
                </div>
                <div>
                  <div className="record-card__k">Stay &amp; Guests</div>
                  <div className="record-card__v">
                    {formatDisplayDate(selectedEnquiry.checkIn)} –{" "}
                    {formatDisplayDate(selectedEnquiry.checkOut)}
                  </div>
                  <div className="cell-secondary">
                    {selectedEnquiry.adults} Adult(s),{" "}
                    {selectedEnquiry.children} Child(ren)
                  </div>
                </div>
                <div>
                  <div className="record-card__k">Preferred Room &amp; Plan</div>
                  <div className="record-card__v">
                    {getRoomName(
                      selectedEnquiry.roomTypeId,
                      selectedEnquiry.preferredRoomName
                    )}
                  </div>
                  {selectedEnquiry.pricingSnapshot ? (
                    <div className="cell-secondary">
                      {selectedEnquiry.pricingSnapshot.planLabel ||
                        selectedEnquiry.tariffSnapshot?.mealPlanLabel ||
                        "Room Only (EP)"}
                    </div>
                  ) : selectedEnquiry.tariffSnapshot ? (
                    <div className="cell-secondary">
                      {selectedEnquiry.tariffSnapshot.mealPlanLabel} ·{" "}
                      {formatCurrencyINR(
                        selectedEnquiry.tariffSnapshot.nightlyRate
                      )}
                      /night (Saved quote:{" "}
                      {formatCurrencyINR(
                        selectedEnquiry.tariffSnapshot.estimatedTotal
                      )}
                      )
                    </div>
                  ) : null}
                </div>
                <div>
                  <div className="record-card__k">Received</div>
                  <div className="record-card__v">
                    {new Date(selectedEnquiry.createdAt).toLocaleDateString(
                      "en-IN",
                      { day: "numeric", month: "short", year: "numeric" }
                    )}
                  </div>
                </div>
              </div>

              {selectedEnquiry.pricingSnapshot ? (
                <PricingBreakdownCard
                  pricing={selectedEnquiry.pricingSnapshot}
                  title="Quoted Enquiry Breakdown (Incl. GST)"
                />
              ) : null}

              <div>
                <div className="record-card__k" style={{ marginBottom: 4 }}>
                  Guest Special Requests
                </div>
                <div className="alert alert--info">
                  {selectedEnquiry.specialRequests || "None provided"}
                </div>
              </div>
              <div className="field">
                <label htmlFor="enq-internal-notes" className="field__label">
                  Internal Staff Notes
                </label>
                <textarea
                  id="enq-internal-notes"
                  className="textarea"
                  placeholder="Call outcome, quoted tariff, follow-up reminder..."
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                />
              </div>

              {actionError ? (
                <div className="alert alert--error" role="alert">
                  {actionError}
                </div>
              ) : null}
            </div>

            <div className="modal-foot">
              <button
                type="button"
                className="btn btn-outline"
                disabled={savingDetail}
                onClick={() => void handleSaveNotes()}
              >
                {savingDetail ? "Saving..." : "Save Notes"}
              </button>
              {!selectedEnquiry.linkedBookingId &&
                selectedEnquiry.status !== "confirmed" ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={savingDetail}
                  onClick={() => {
                    const target = selectedEnquiry;
                    setSelectedEnquiry(null);
                    setConfirmEnquiry(target);
                  }}
                >
                  Confirm as Booking
                </button>
              ) : selectedEnquiry.linkedBookingId ? (
                <Link
                  href={`/bookings?bookingId=${selectedEnquiry.linkedBookingId}`}
                  className="btn btn-primary"
                >
                  Open Linked Booking
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <BookingFormModal
        open={Boolean(confirmEnquiry)}
        defaults={
          confirmEnquiry ? { fromEnquiry: confirmEnquiry } : undefined
        }
        onClose={() => setConfirmEnquiry(null)}
        onCreated={(booking) => {
          setFeedback(
            `Enquiry ${confirmEnquiry?.reference} confirmed and linked to booking ${booking.reference}.`
          );
          setConfirmEnquiry(null);
          void loadEnquiries();
        }}
      />
    </>
  );
}

export default function EnquiriesPage() {
  return (
    <Suspense
      fallback={<div className="panel panel__body">Loading enquiries...</div>}
    >
      <EnquiriesContent />
    </Suspense>
  );
}
