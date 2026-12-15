"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useAdminStore } from "@/components/AdminStoreProvider";
import { CloseIcon } from "@/components/Icons";
import { BookingStatusBadge } from "@/components/StatusBadge";
import { adminApi } from "@/lib/api-client";
import {
  addDays,
  calculateNights,
  formatCurrencyINR,
  formatDisplayDate,
} from "@/lib/dates";
import type {
  Booking,
  BookingSource,
  Enquiry,
  RoomAvailabilitySummary,
} from "@/lib/types";

export interface BookingCreateDefaults {
  roomTypeId?: string;
  checkIn?: string;
  checkOut?: string;
  source?: Exclude<BookingSource, "enquiry">;
  fromEnquiry?: Enquiry;
}

interface BookingFormModalProps {
  open: boolean;
  onClose: () => void;
  defaults?: BookingCreateDefaults;
  onCreated?: (booking: Booking) => void;
}

export function BookingFormModal({
  open,
  onClose,
  defaults,
  onCreated,
}: BookingFormModalProps) {
  const { rooms, today, notifyBookingsChanged, notifyEnquiriesChanged } =
    useAdminStore();

  const initialEnquiry = defaults?.fromEnquiry;
  const fallbackRoomId =
    initialEnquiry?.roomTypeId ||
    defaults?.roomTypeId ||
    rooms[0]?.id ||
    "";

  const [guestName, setGuestName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [roomTypeId, setRoomTypeId] = useState(fallbackRoomId);
  const [tariffId, setTariffId] = useState<string>("");
  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState(addDays(today, 1));
  const [quantity, setQuantity] = useState(1);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [source, setSource] = useState<Exclude<BookingSource, "enquiry">>("phone");
  const [internalNotes, setInternalNotes] = useState("");
  const [liveAvail, setLiveAvail] = useState<RoomAvailabilitySummary | null>(
    null
  );
  const [checkingAvail, setCheckingAvail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (defaults?.fromEnquiry) {
      const enq = defaults.fromEnquiry;
      const initialRoom = enq.roomTypeId || rooms[0]?.id || "";
      setGuestName(enq.guestName);
      setPhone(enq.phone);
      setEmail(enq.email);
      setRoomTypeId(initialRoom);
      // Empty tariffId preserves the enquiry's quoted tariffSnapshot unless changed by staff
      setTariffId("");
      setCheckIn(enq.checkIn);
      setCheckOut(enq.checkOut);
      setQuantity(1);
      setAdults(enq.adults);
      setChildren(enq.children);
      setInternalNotes(
        enq.specialRequests ? `Guest request: ${enq.specialRequests}` : ""
      );
    } else {
      const start = defaults?.checkIn || today;
      const end =
        defaults?.checkOut && defaults.checkOut > start
          ? defaults.checkOut
          : addDays(start, 1);
      const initialRoomId = defaults?.roomTypeId || rooms[0]?.id || "";
      const initialRoom = rooms.find((r) => r.id === initialRoomId);
      const activeTariffs = (initialRoom?.tariffs || []).filter(
        (t) => t.isActive
      );
      const defaultTariff =
        activeTariffs.find((t) => t.isDefault) || activeTariffs[0];

      setGuestName("");
      setPhone("");
      setEmail("");
      setRoomTypeId(initialRoomId);
      setTariffId(defaultTariff?.id || "");
      setCheckIn(start);
      setCheckOut(end);
      setQuantity(1);
      setAdults(2);
      setChildren(0);
      setSource(defaults?.source || "phone");
      setInternalNotes("");
    }
    setError(null);
  }, [open, defaults, rooms, today]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !roomTypeId || !checkIn || !checkOut || checkOut <= checkIn) {
      setLiveAvail(null);
      return;
    }
    let active = true;
    setCheckingAvail(true);
    adminApi
      .getAvailability(checkIn, checkOut)
      .then((res) => {
        if (!active) return;
        const match =
          res.rooms.find((item) => item.room.id === roomTypeId) || null;
        setLiveAvail(match);
      })
      .catch(() => {
        if (active) setLiveAvail(null);
      })
      .finally(() => {
        if (active) setCheckingAvail(false);
      });

    return () => {
      active = false;
    };
  }, [open, roomTypeId, checkIn, checkOut]);

  if (!open) return null;

  const selectedRoom = rooms.find((r) => r.id === roomTypeId);
  const activeRoomTariffs = (selectedRoom?.tariffs || []).filter(
    (t) => t.isActive
  );
  const quotedSnapshot =
    initialEnquiry?.tariffSnapshot &&
      (!initialEnquiry.roomTypeId || initialEnquiry.roomTypeId === roomTypeId)
      ? initialEnquiry.tariffSnapshot
      : undefined;
  const selectedTariff = tariffId
    ? activeRoomTariffs.find((t) => t.id === tariffId)
    : undefined;
  const effectiveNightlyRate = selectedTariff
    ? selectedTariff.nightlyRate
    : quotedSnapshot
      ? quotedSnapshot.nightlyRate
      : selectedRoom?.displayedRate ?? 0;
  const nights = calculateNights(checkIn, checkOut);

  const handleCheckInChange = (nextCheckIn: string) => {
    setCheckIn(nextCheckIn);
    setError(null);
    if (nextCheckIn && (!checkOut || checkOut <= nextCheckIn)) {
      setCheckOut(addDays(nextCheckIn, 1));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (!guestName.trim()) {
      setError("Guest name is required.");
      return;
    }
    if (!phone.trim() || phone.trim().length < 7) {
      setError("Please enter a valid contact phone number.");
      return;
    }
    if (!roomTypeId) {
      setError("Please select a room type.");
      return;
    }

    setSubmitting(true);
    try {
      let created: Booking;
      if (initialEnquiry) {
        const res = await adminApi.confirmEnquiryAsBooking(initialEnquiry.id, {
          guestName: guestName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          roomTypeId,
          ...(tariffId ? { tariffId } : {}),
          checkIn,
          checkOut,
          quantity,
          adults,
          children,
          internalNotes: internalNotes.trim(),
        });
        created = res.booking;
        await notifyEnquiriesChanged();
      } else {
        const res = await adminApi.createBooking({
          guestName: guestName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          roomTypeId,
          ...(tariffId ? { tariffId } : {}),
          checkIn,
          checkOut,
          quantity,
          adults,
          children,
          source,
          internalNotes: internalNotes.trim(),
        });
        created = res.booking;
        notifyBookingsChanged();
      }

      onCreated?.(created);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to confirm booking."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        className="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-form-modal-title"
      >
        <div className="modal-head">
          <h2 id="booking-form-modal-title" className="modal-head__title">
            {initialEnquiry
              ? `Confirm Enquiry ${initialEnquiry.reference} as Booking`
              : "New Booking"}
          </h2>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Close booking form"
            disabled={submitting}
            onClick={onClose}
          >
            <CloseIcon />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body" noValidate>
          {initialEnquiry ? (
            <div className="alert alert--info">
              Converting website enquiry from{" "}
              <strong>{initialEnquiry.guestName}</strong>
            </div>
          ) : null}

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="bk-guest-name" className="field__label">
                Guest Name *
              </label>
              <input
                id="bk-guest-name"
                type="text"
                className="input"
                placeholder="Full name"
                value={guestName}
                onChange={(e) => {
                  setGuestName(e.target.value);
                  if (error) setError(null);
                }}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="bk-phone" className="field__label">
                Phone Number *
              </label>
              <input
                id="bk-phone"
                type="tel"
                className="input"
                placeholder="+91 98XXXXXXXX"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (error) setError(null);
                }}
                required
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="bk-email" className="field__label">
                Email (optional)
              </label>
              <input
                id="bk-email"
                type="email"
                className="input"
                placeholder="guest@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="bk-source" className="field__label">
                Booking Source
              </label>
              {initialEnquiry ? (
                <input
                  id="bk-source"
                  type="text"
                  className="input"
                  value={`Website Enquiry (${initialEnquiry.reference})`}
                  readOnly
                />
              ) : (
                <select
                  id="bk-source"
                  className="select"
                  value={source}
                  onChange={(e) =>
                    setSource(e.target.value as Exclude<BookingSource, "enquiry">)
                  }
                >
                  <option value="phone">Phone</option>
                  <option value="walk_in">Walk-in</option>
                  <option value="direct">Direct Desk</option>
                </select>
              )}
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="bk-checkin" className="field__label">
                Check-in Date *
              </label>
              <input
                id="bk-checkin"
                type="date"
                className="input"
                min={today}
                value={checkIn}
                onChange={(e) => handleCheckInChange(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="bk-checkout" className="field__label">
                Check-out Date *
              </label>
              <input
                id="bk-checkout"
                type="date"
                className="input"
                min={addDays(checkIn || today, 1)}
                value={checkOut}
                onChange={(e) => {
                  setCheckOut(e.target.value);
                  if (error) setError(null);
                }}
                required
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="bk-room-type" className="field__label">
                Room Type *
              </label>
              <select
                id="bk-room-type"
                className="select"
                value={roomTypeId}
                onChange={(e) => {
                  const nextRoomId = e.target.value;
                  setRoomTypeId(nextRoomId);
                  if (initialEnquiry && nextRoomId === initialEnquiry.roomTypeId) {
                    setTariffId("");
                  } else {
                    const nextRoom = rooms.find((r) => r.id === nextRoomId);
                    const nextActive = (nextRoom?.tariffs || []).filter(
                      (t) => t.isActive
                    );
                    const def =
                      nextActive.find((t) => t.isDefault) || nextActive[0];
                    setTariffId(def?.id || "");
                  }
                  if (error) setError(null);
                }}
              >
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name} ({formatCurrencyINR(room.displayedRate)}/night)
                    {!room.isPublished ? " [Hidden]" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="bk-quantity" className="field__label">
                Rooms Quantity *
              </label>
              <input
                id="bk-quantity"
                type="number"
                min={1}
                max={50}
                className="input"
                value={quantity}
                onChange={(e) => {
                  setQuantity(Math.max(1, Number(e.target.value) || 1));
                  if (error) setError(null);
                }}
                required
              />
            </div>
          </div>

          {quotedSnapshot || activeRoomTariffs.length > 0 ? (
            <div className="field">
              <label htmlFor="bk-tariff" className="field__label">
                Meal Plan / Tariff
              </label>
              <select
                id="bk-tariff"
                className="select"
                value={tariffId}
                onChange={(e) => setTariffId(e.target.value)}
              >
                {quotedSnapshot ? (
                  <option value="">
                    Keep Enquiry Quote: {quotedSnapshot.mealPlanLabel} (
                    {formatCurrencyINR(quotedSnapshot.nightlyRate)}/night)
                  </option>
                ) : (
                  <option value="">
                    Indicative Room Rate (
                    {formatCurrencyINR(selectedRoom?.displayedRate ?? 0)}/night)
                  </option>
                )}
                {activeRoomTariffs.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label} — {formatCurrencyINR(t.nightlyRate)}/night
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {checkingAvail ? (
            <div className="alert alert--info" role="status">
              Checking current availability...
            </div>
          ) : liveAvail ? (
            <div
              className={`alert ${liveAvail.available >= quantity
                ? "alert--info"
                : "alert--warning"
                }`}
              role="status"
            >
              <strong>
                {liveAvail.available} of {liveAvail.totalRooms}
              </strong>{" "}
              {selectedRoom?.name} room(s) available for {nights}{" "}
              {nights === 1 ? "night" : "nights"} ({formatDisplayDate(checkIn)}{" "}
              – {formatDisplayDate(checkOut)}).
              {selectedRoom && nights > 0 ? (
                <span>
                  {" "}
                  Estimated tariff:{" "}
                  <strong>
                    {formatCurrencyINR(effectiveNightlyRate * nights * quantity)}
                  </strong>
                  .
                </span>
              ) : null}
            </div>
          ) : null}

          <div className="field">
            <label htmlFor="bk-notes" className="field__label">
              Internal Notes
            </label>
            <textarea
              id="bk-notes"
              className="textarea"
              placeholder="Arrival time, ID notes, floor preference, extra mattress..."
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
            />
          </div>

          {error ? (
            <div className="alert alert--error" role="alert">
              {error}
            </div>
          ) : null}

          <div className="modal-foot" style={{ margin: "0 -18px -18px" }}>
            <button
              type="button"
              className="btn btn-outline"
              disabled={submitting}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? "Confirming..." : "Confirm Booking"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface BookingDetailModalProps {
  booking: Booking | null;
  initialMode?: "view" | "edit";
  onClose: () => void;
  onUpdated?: (message: string) => void;
}

export function BookingDetailModal({
  booking,
  initialMode = "view",
  onClose,
  onUpdated,
}: BookingDetailModalProps) {
  const { rooms, today, notifyBookingsChanged } = useAdminStore();
  const [currentBooking, setCurrentBooking] = useState<Booking | null>(booking);
  const [mode, setMode] = useState<"view" | "edit">(initialMode);
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  const [roomTypeId, setRoomTypeId] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [internalNotes, setInternalNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCurrentBooking(booking);
    if (!booking) return;
    setMode(initialMode);
    setConfirmingCancel(false);
    setRoomTypeId(booking.roomTypeId);
    setCheckIn(booking.checkIn);
    setCheckOut(booking.checkOut);
    setQuantity(booking.quantity);
    setInternalNotes(booking.internalNotes);
    setError(null);
  }, [booking, initialMode]);

  useEffect(() => {
    if (!currentBooking) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [currentBooking, submitting, onClose]);

  if (!currentBooking) return null;

  const roomType = rooms.find((r) => r.id === currentBooking.roomTypeId);
  const nights = calculateNights(
    currentBooking.checkIn,
    currentBooking.checkOut
  );

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);

    try {
      const res = await adminApi.updateBooking(currentBooking.id, {
        roomTypeId,
        checkIn,
        checkOut,
        quantity,
        internalNotes,
      });
      setCurrentBooking(res.booking);
      notifyBookingsChanged();
      onUpdated?.(
        `Updated booking ${res.booking.reference} for ${res.booking.guestName}.`
      );
      setMode("view");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save booking changes."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await adminApi.cancelBooking(currentBooking.id);
      setCurrentBooking(res.booking);
      notifyBookingsChanged();
      onUpdated?.(
        `Cancelled booking ${res.booking.reference} and released room inventory.`
      );
      setConfirmingCancel(false);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not cancel booking."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        className="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-detail-title"
      >
        <div className="modal-head">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h2 id="booking-detail-title" className="modal-head__title">
              {currentBooking.reference} · {currentBooking.guestName}
            </h2>
            <BookingStatusBadge stayStatus={currentBooking.stayStatus} />
          </div>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Close booking details"
            disabled={submitting}
            onClick={onClose}
          >
            <CloseIcon />
          </button>
        </div>

        {mode === "view" ? (
          <>
            <div className="modal-body">
              <div className="detail-grid">
                <div>
                  <div className="record-card__k">Guest Contact</div>
                  <div className="record-card__v">{currentBooking.phone}</div>
                  {currentBooking.email ? (
                    <div className="cell-secondary">{currentBooking.email}</div>
                  ) : null}
                </div>
                <div>
                  <div className="record-card__k">Source</div>
                  <div
                    className="record-card__v"
                    style={{ textTransform: "capitalize" }}
                  >
                    {currentBooking.source.replace("_", "-")}
                  </div>
                </div>
                <div>
                  <div className="record-card__k">Stay Dates</div>
                  <div className="record-card__v">
                    {formatDisplayDate(currentBooking.checkIn)} –{" "}
                    {formatDisplayDate(currentBooking.checkOut)}
                  </div>
                  <div className="cell-secondary">
                    {nights} {nights === 1 ? "night" : "nights"}
                  </div>
                </div>
                <div>
                  <div className="record-card__k">Room Allocation</div>
                  <div className="record-card__v">
                    {currentBooking.quantity} × {roomType?.name || "Room Type"}
                  </div>
                  {currentBooking.tariffSnapshot ? (
                    <div className="cell-secondary">
                      {currentBooking.tariffSnapshot.mealPlanLabel} ·{" "}
                      {formatCurrencyINR(
                        currentBooking.tariffSnapshot.nightlyRate
                      )}
                      /night · Quoted total:{" "}
                      {formatCurrencyINR(
                        currentBooking.tariffSnapshot.estimatedTotal
                      )}
                    </div>
                  ) : roomType ? (
                    <div className="cell-secondary">
                      Est. total:{" "}
                      {formatCurrencyINR(
                        roomType.displayedRate *
                        nights *
                        currentBooking.quantity
                      )}
                    </div>
                  ) : null}
                </div>
              </div>

              <div>
                <div className="record-card__k" style={{ marginBottom: 4 }}>
                  Internal Notes
                </div>
                <div className="alert alert--info">
                  {currentBooking.internalNotes || "No internal notes recorded."}
                </div>
              </div>

              {currentBooking.stayStatus === "departured" ? (
                <div className="alert alert--info" role="status">
                  This stay has passed its checkout boundary and is read-only.
                </div>
              ) : null}

              {confirmingCancel ? (
                <div className="alert alert--error" role="alert">
                  <strong>Cancel booking {currentBooking.reference}?</strong> This
                  will release{" "}
                  <strong>
                    {currentBooking.quantity} {roomType?.name || "room"}(s)
                  </strong>{" "}
                  for {formatDisplayDate(currentBooking.checkIn)} –{" "}
                  {formatDisplayDate(currentBooking.checkOut)}.
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      marginTop: 10,
                      flexWrap: "wrap",
                    }}
                  >
                    <button
                      type="button"
                      className="btn btn-danger-solid btn-sm"
                      disabled={submitting}
                      onClick={() => void handleConfirmCancel()}
                    >
                      {submitting ? "Cancelling..." : "Confirm Cancellation"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={submitting}
                      onClick={() => setConfirmingCancel(false)}
                    >
                      Keep Booking
                    </button>
                  </div>
                </div>
              ) : null}

              {error ? (
                <div className="alert alert--error" role="alert">
                  {error}
                </div>
              ) : null}
            </div>

            <div className="modal-foot">
              {currentBooking.isEditable &&
                currentBooking.stayStatus !== "departured" &&
                currentBooking.stayStatus !== "cancelled" &&
                !confirmingCancel ? (
                <>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => setConfirmingCancel(true)}
                  >
                    Cancel Booking
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setError(null);
                      setMode("edit");
                    }}
                  >
                    Edit Dates
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={onClose}
                >
                  Close
                </button>
              )}
            </div>
          </>
        ) : (
          <form onSubmit={handleSaveEdit} className="modal-body" noValidate>
            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="edit-checkin" className="field__label">
                  Check-in Date *
                </label>
                <input
                  id="edit-checkin"
                  type="date"
                  className="input"
                  min={
                    currentBooking.checkIn < today
                      ? currentBooking.checkIn
                      : today
                  }
                  value={checkIn}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCheckIn(val);
                    setError(null);
                    if (val && (!checkOut || checkOut <= val)) {
                      setCheckOut(addDays(val, 1));
                    }
                  }}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="edit-checkout" className="field__label">
                  Check-out Date *
                </label>
                <input
                  id="edit-checkout"
                  type="date"
                  className="input"
                  min={addDays(checkIn || today, 1)}
                  value={checkOut}
                  onChange={(e) => {
                    setCheckOut(e.target.value);
                    setError(null);
                  }}
                  required
                />
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="edit-room-type" className="field__label">
                  Room Type *
                </label>
                <select
                  id="edit-room-type"
                  className="select"
                  value={roomTypeId}
                  onChange={(e) => {
                    setRoomTypeId(e.target.value);
                    setError(null);
                  }}
                >
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="edit-quantity" className="field__label">
                  Rooms Quantity *
                </label>
                <input
                  id="edit-quantity"
                  type="number"
                  min={1}
                  max={50}
                  className="input"
                  value={quantity}
                  onChange={(e) => {
                    setQuantity(Math.max(1, Number(e.target.value) || 1));
                    setError(null);
                  }}
                  required
                />
              </div>
            </div>

            <div className="alert alert--info">
              Changes are verified transactionally on the server. If the
              requested dates or quantity conflict with capacity, your existing
              reservation remains intact.
            </div>

            <div className="field">
              <label htmlFor="edit-notes" className="field__label">
                Internal Notes
              </label>
              <textarea
                id="edit-notes"
                className="textarea"
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
              />
            </div>

            {error ? (
              <div className="alert alert--error" role="alert">
                {error}
              </div>
            ) : null}

            <div className="modal-foot" style={{ margin: "0 -18px -18px" }}>
              <button
                type="button"
                className="btn btn-outline"
                disabled={submitting}
                onClick={() => {
                  setError(null);
                  setRoomTypeId(currentBooking.roomTypeId);
                  setCheckIn(currentBooking.checkIn);
                  setCheckOut(currentBooking.checkOut);
                  setQuantity(currentBooking.quantity);
                  setInternalNotes(currentBooking.internalNotes);
                  setMode("view");
                }}
              >
                Discard Changes
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting}
              >
                {submitting ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
