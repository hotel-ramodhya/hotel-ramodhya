"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAdminStore } from "@/components/AdminStoreProvider";
import { CloseIcon, DownloadIcon } from "@/components/Icons";
import { PricingBreakdownCard } from "@/components/PricingBreakdownCard";
import {
  BookingStatusBadge,
  PaymentStatusBadge,
} from "@/components/StatusBadge";
import { adminApi } from "@/lib/api-client";
import {
  addDays,
  calculateNights,
  calculateRemainingBalance,
  calculateStayPricingLocal,
  derivePaymentStatus,
  formatBookingSource,
  formatCurrencyINR,
  formatDisplayDate,
  fromPaise,
  isTariffApplicableForDates,
  toPaise,
} from "@/lib/dates";
import type {
  Booking,
  BookingSource,
  Enquiry,
  RoomAvailabilitySummary,
  RoomType,
  TariffSnapshot,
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

function createRequestKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function resolveDefaultRoomRate(params: {
  room?: RoomType;
  tariffId: string;
  quotedSnapshot?: TariffSnapshot;
}): number {
  const { room, tariffId, quotedSnapshot } = params;
  if (tariffId) {
    const match = room?.tariffs?.find((t) => t.id === tariffId);
    if (match) {
      return match.pricingMode === "addon"
        ? room?.displayedRate ?? 0
        : match.nightlyRate;
    }
  }
  if (quotedSnapshot) {
    return quotedSnapshot.pricingMode === "addon"
      ? room?.displayedRate ?? 0
      : quotedSnapshot.nightlyRate;
  }
  return room?.displayedRate ?? 0;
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
  const [source, setSource] = useState<BookingSource>("");
  const [internalNotes, setInternalNotes] = useState("");

  const [roomPriceInput, setRoomPriceInput] = useState("");
  const [applyGst, setApplyGst] = useState(true);
  const [advancePaidInput, setAdvancePaidInput] = useState("0");
  const [idempotencyKey, setIdempotencyKey] = useState("");

  const [liveAvail, setLiveAvail] = useState<RoomAvailabilitySummary | null>(
    null
  );
  const [checkingAvail, setCheckingAvail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setIdempotencyKey(createRequestKey());

    if (defaults?.fromEnquiry) {
      const enq = defaults.fromEnquiry;
      const initialRoomId = enq.roomTypeId || rooms[0]?.id || "";
      const initialRoom = rooms.find((r) => r.id === initialRoomId);
      const snapshot =
        enq.tariffSnapshot &&
        (!enq.roomTypeId || enq.roomTypeId === initialRoomId)
          ? enq.tariffSnapshot
          : undefined;
      const defaultRate = resolveDefaultRoomRate({
        room: initialRoom,
        tariffId: "",
        quotedSnapshot: snapshot,
      });

      setGuestName(enq.guestName);
      setPhone(enq.phone);
      setEmail(enq.email);
      setRoomTypeId(initialRoomId);
      setTariffId("");
      setCheckIn(enq.checkIn);
      setCheckOut(enq.checkOut);
      setQuantity(1);
      setAdults(enq.adults);
      setChildren(enq.children);
      setRoomPriceInput(String(defaultRate));
      setApplyGst(
        enq.pricingSnapshot ? enq.pricingSnapshot.gstRate > 0 : true
      );
      setAdvancePaidInput("0");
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
      const validTariffs = (initialRoom?.tariffs || []).filter((t) =>
        isTariffApplicableForDates(t, start, end, today)
      );
      const defaultTariff =
        validTariffs.find((t) => t.isDefault) ||
        validTariffs.find((t) => t.mealPlanCode === "EP") ||
        validTariffs[0];
      const defaultRate = resolveDefaultRoomRate({
        room: initialRoom,
        tariffId: defaultTariff?.id || "",
      });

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
      setRoomPriceInput(String(defaultRate));
      setApplyGst(true);
      setAdvancePaidInput("0");
      setSource(defaults?.source || "");
      setInternalNotes("");
    }
    setError(null);
  }, [open, defaults, rooms, today]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, submitting, onClose]);

  useEffect(() => {
    if (!open || !roomTypeId || !checkIn || !checkOut || checkOut <= checkIn) {
      setLiveAvail(null);
      return;
    }
    let active = true;
    setCheckingAvail(true);
    adminApi
      .getAvailability(checkIn, checkOut)
      .then((availRes) => {
        if (!active) return;
        const match =
          availRes.rooms.find((item) => item.room.id === roomTypeId) || null;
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

  const selectedRoom = rooms.find((r) => r.id === roomTypeId);
  const validRoomTariffs = useMemo(
    () =>
      (selectedRoom?.tariffs || []).filter((t) =>
        isTariffApplicableForDates(t, checkIn, checkOut, today)
      ),
    [selectedRoom, checkIn, checkOut, today]
  );

  const quotedSnapshot =
    initialEnquiry?.tariffSnapshot &&
    (!initialEnquiry.roomTypeId || initialEnquiry.roomTypeId === roomTypeId)
      ? initialEnquiry.tariffSnapshot
      : undefined;

  // Clear invalid/expired tariff selection if dates change
  useEffect(() => {
    if (!open || !tariffId) return;
    if (!validRoomTariffs.some((t) => t.id === tariffId)) {
      let nextTariffId = "";
      if (!(initialEnquiry && roomTypeId === initialEnquiry.roomTypeId)) {
        const fallback =
          validRoomTariffs.find((t) => t.isDefault) ||
          validRoomTariffs.find((t) => t.mealPlanCode === "EP") ||
          validRoomTariffs[0];
        nextTariffId = fallback?.id || "";
      }
      setTariffId(nextTariffId);
      setRoomPriceInput(
        String(
          resolveDefaultRoomRate({
            room: selectedRoom,
            tariffId: nextTariffId,
            quotedSnapshot,
          })
        )
      );
    }
  }, [
    open,
    roomTypeId,
    tariffId,
    validRoomTariffs,
    selectedRoom,
    quotedSnapshot,
    initialEnquiry,
  ]);

  const nights = Math.max(1, calculateNights(checkIn, checkOut));
  const selectedTariff = tariffId
    ? selectedRoom?.tariffs?.find((t) => t.id === tariffId)
    : undefined;

  const defaultRate = resolveDefaultRoomRate({
    room: selectedRoom,
    tariffId,
    quotedSnapshot,
  });

  const rawPrice = Number(roomPriceInput);
  const hasValidRoomPrice =
    roomPriceInput.trim() !== "" && Number.isFinite(rawPrice) && rawPrice >= 0;
  const effectiveRoomPrice = hasValidRoomPrice ? fromPaise(toPaise(rawPrice)) : 0;

  const livePricing = useMemo(() => {
    if (!selectedRoom) return null;
    if (selectedTariff) {
      const mode = selectedTariff.pricingMode || "package";
      return calculateStayPricingLocal({
        roomNightlyRate:
          mode === "addon" ? effectiveRoomPrice : selectedRoom.displayedRate,
        tariffNightlyRate:
          mode === "package" ? effectiveRoomPrice : selectedTariff.nightlyRate,
        tariffPricingMode: mode,
        nights,
        rooms: quantity,
        applyGst,
        planCode: selectedTariff.mealPlanCode,
        planLabel: selectedTariff.label,
      });
    }
    if (quotedSnapshot) {
      const mode = quotedSnapshot.pricingMode || "package";
      return calculateStayPricingLocal({
        roomNightlyRate:
          mode === "addon" ? effectiveRoomPrice : selectedRoom.displayedRate,
        tariffNightlyRate:
          mode === "package" ? effectiveRoomPrice : quotedSnapshot.nightlyRate,
        tariffPricingMode: mode,
        nights,
        rooms: quantity,
        applyGst,
        planCode: quotedSnapshot.mealPlanCode,
        planLabel: quotedSnapshot.mealPlanLabel,
      });
    }
    return calculateStayPricingLocal({
      roomNightlyRate: effectiveRoomPrice,
      nights,
      rooms: quantity,
      applyGst,
      planCode: "EP",
      planLabel: "Room Only (EP)",
    });
  }, [
    selectedRoom,
    selectedTariff,
    quotedSnapshot,
    effectiveRoomPrice,
    nights,
    quantity,
    applyGst,
  ]);

  if (!open) return null;

  const rawAdvance =
    advancePaidInput.trim() === "" ? 0 : Number(advancePaidInput);
  const advanceIsNegative = Number.isFinite(rawAdvance) && rawAdvance < 0;
  const advanceIsValidNumber =
    advancePaidInput.trim() === "" ||
    (Number.isFinite(rawAdvance) && rawAdvance >= 0);
  const parsedAdvance = advanceIsValidNumber
    ? fromPaise(toPaise(rawAdvance))
    : 0;
  const grandTotal = livePricing?.total ?? 0;
  const advanceExceedsTotal =
    livePricing !== null && toPaise(parsedAdvance) > toPaise(grandTotal);
  const safeAdvanceForSummary = Math.min(parsedAdvance, grandTotal);
  const remainingBalance = calculateRemainingBalance(
    grandTotal,
    safeAdvanceForSummary
  );
  const paymentStatus = derivePaymentStatus(grandTotal, safeAdvanceForSummary);
  const isCustomPriceModified =
    hasValidRoomPrice && toPaise(effectiveRoomPrice) !== toPaise(defaultRate);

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
    const trimmedPhone = phone.trim();
    if (initialEnquiry && !trimmedPhone) {
      setError("Please enter a valid contact phone number.");
      return;
    }
    if (trimmedPhone && trimmedPhone.length < 7) {
      setError("Please enter a valid contact phone number.");
      return;
    }
    if (!roomTypeId) {
      setError("Please select a room type.");
      return;
    }
    if (!hasValidRoomPrice) {
      setError("Please enter a valid room price (₹0 or more).");
      return;
    }
    if (!advanceIsValidNumber || advanceIsNegative) {
      setError("Advance payment cannot be negative.");
      return;
    }
    if (advanceExceedsTotal) {
      setError(
        `Advance payment cannot exceed the grand total (${formatCurrencyINR(grandTotal)}).`
      );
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
          customRoomPrice: effectiveRoomPrice,
          applyGst,
          advancePaid: parsedAdvance,
          idempotencyKey,
        });
        created = res.booking;
        await notifyEnquiriesChanged();
      } else {
        const trimmedSource = source.trim();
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
          ...(trimmedSource ? { source: trimmedSource } : {}),
          internalNotes: internalNotes.trim(),
          customRoomPrice: effectiveRoomPrice,
          applyGst,
          advancePaid: parsedAdvance,
          idempotencyKey,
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
                {initialEnquiry ? "Phone Number *" : "Phone Number (optional)"}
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
                required={Boolean(initialEnquiry)}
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
                <input
                  id="bk-source"
                  type="text"
                  className="input"
                  maxLength={80}
                  placeholder="Walk-in, Phone, WhatsApp"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                />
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
                  const nextRoom = rooms.find((r) => r.id === nextRoomId);
                  let nextTariffId = "";
                  if (!(initialEnquiry && nextRoomId === initialEnquiry.roomTypeId)) {
                    const nextValid = (nextRoom?.tariffs || []).filter((t) =>
                      isTariffApplicableForDates(t, checkIn, checkOut, today)
                    );
                    const def =
                      nextValid.find((t) => t.isDefault) ||
                      nextValid.find((t) => t.mealPlanCode === "EP") ||
                      nextValid[0];
                    nextTariffId = def?.id || "";
                  }
                  setTariffId(nextTariffId);
                  const nextQuoteSnap =
                    initialEnquiry?.tariffSnapshot &&
                    (!initialEnquiry.roomTypeId ||
                      initialEnquiry.roomTypeId === nextRoomId)
                      ? initialEnquiry.tariffSnapshot
                      : undefined;
                  setRoomPriceInput(
                    String(
                      resolveDefaultRoomRate({
                        room: nextRoom,
                        tariffId: nextTariffId,
                        quotedSnapshot: nextQuoteSnap,
                      })
                    )
                  );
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

          <div className="form-grid-2">
            {quotedSnapshot || validRoomTariffs.length > 0 ? (
              <div className="field">
                <label htmlFor="bk-tariff" className="field__label">
                  Meal Plan / Tariff
                </label>
                <select
                  id="bk-tariff"
                  className="select"
                  value={tariffId}
                  onChange={(e) => {
                    const nextTariff = e.target.value;
                    setTariffId(nextTariff);
                    setRoomPriceInput(
                      String(
                        resolveDefaultRoomRate({
                          room: selectedRoom,
                          tariffId: nextTariff,
                          quotedSnapshot,
                        })
                      )
                    );
                    if (error) setError(null);
                  }}
                >
                  {quotedSnapshot ? (
                    <option value="">
                      Keep Enquiry Quote: {quotedSnapshot.mealPlanLabel} (
                      {formatCurrencyINR(quotedSnapshot.nightlyRate)}/night)
                    </option>
                  ) : (
                    <option value="">
                      Room Only (EP) —{" "}
                      {formatCurrencyINR(selectedRoom?.displayedRate ?? 0)}
                      /night
                    </option>
                  )}
                  {validRoomTariffs.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label} —{" "}
                      {formatCurrencyINR(
                        t.pricing?.perNightTotal ?? t.nightlyRate
                      )}
                      /night (Incl. GST)
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="field">
                <label htmlFor="bk-tariff-readonly" className="field__label">
                  Meal Plan / Tariff
                </label>
                <input
                  id="bk-tariff-readonly"
                  type="text"
                  className="input"
                  value="Room Only (EP)"
                  readOnly
                />
              </div>
            )}

            <div className="field">
              <label htmlFor="bk-room-price" className="field__label">
                Room Price (₹ / night) *
              </label>
              <input
                id="bk-room-price"
                type="number"
                min={0}
                step="any"
                className="input"
                value={roomPriceInput}
                onChange={(e) => {
                  setRoomPriceInput(e.target.value);
                  if (error) setError(null);
                }}
                required
              />
              {isCustomPriceModified ? (
                <div className="cell-secondary" style={{ marginTop: 4 }}>
                  Default rate: {formatCurrencyINR(defaultRate)}/night ·{" "}
                  <button
                    type="button"
                    style={{
                      border: 0,
                      background: "none",
                      padding: 0,
                      color: "var(--accent)",
                      fontWeight: 600,
                      cursor: "pointer",
                      fontSize: "inherit",
                    }}
                    onClick={() => setRoomPriceInput(String(defaultRate))}
                  >
                    Reset to default
                  </button>
                </div>
              ) : (
                <div className="cell-secondary" style={{ marginTop: 4 }}>
                  Custom price applies to this booking only.
                </div>
              )}
            </div>
          </div>

          <div className="form-grid-2" style={{ alignItems: "start" }}>
            <div className="field">
              <label htmlFor="bk-advance-paid" className="field__label">
                Advance Payment (₹)
              </label>
              <input
                id="bk-advance-paid"
                type="number"
                min={0}
                max={grandTotal > 0 ? grandTotal : undefined}
                step="any"
                placeholder="0"
                className="input"
                value={advancePaidInput}
                onChange={(e) => {
                  setAdvancePaidInput(e.target.value);
                  if (error) setError(null);
                }}
              />
              {advanceIsNegative ? (
                <div
                  className="cell-secondary"
                  style={{ color: "#991b1b", marginTop: 4 }}
                >
                  Advance payment cannot be negative.
                </div>
              ) : advanceExceedsTotal ? (
                <div
                  className="cell-secondary"
                  style={{ color: "#991b1b", marginTop: 4 }}
                >
                  Cannot exceed grand total ({formatCurrencyINR(grandTotal)}).
                </div>
              ) : null}
            </div>

            <div className="field" style={{ paddingTop: 22 }}>
              <label
                htmlFor="bk-apply-gst"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  cursor: "pointer",
                  fontWeight: 600,
                  color: "var(--ink-dark)",
                  fontSize: "0.9rem",
                }}
              >
                <input
                  id="bk-apply-gst"
                  type="checkbox"
                  checked={applyGst}
                  onChange={(e) => {
                    setApplyGst(e.target.checked);
                    if (error) setError(null);
                  }}
                />
                <span>Apply GST</span>
              </label>
              <div className="cell-secondary" style={{ marginTop: 4 }}>
                {applyGst
                  ? "5% GST added to booking subtotal."
                  : "GST set to ₹0 for this booking."}
              </div>
            </div>
          </div>

          {checkingAvail ? (
            <div className="alert alert--info" role="status">
              Checking current availability...
            </div>
          ) : liveAvail ? (
            <div
              className={`alert ${
                liveAvail.available >= quantity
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
            </div>
          ) : null}

          {livePricing ? (
            <PricingBreakdownCard
              pricing={livePricing}
              title="Live Booking Summary"
              advancePaid={safeAdvanceForSummary}
              remainingBalance={remainingBalance}
              paymentStatus={paymentStatus}
              showPaymentSummary
            />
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
  const [tariffId, setTariffId] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [source, setSource] = useState("");
  const [internalNotes, setInternalNotes] = useState("");
  const [editRoomPriceInput, setEditRoomPriceInput] = useState("");
  const [editApplyGst, setEditApplyGst] = useState(true);

  const [recordingPayment, setRecordingPayment] = useState(false);
  const [paymentAmountInput, setPaymentAmountInput] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [paymentNote, setPaymentNote] = useState("");
  const [paymentKey, setPaymentKey] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    setCurrentBooking(booking);
    if (!booking) return;
    const room = rooms.find((r) => r.id === booking.roomTypeId);
    const currentUnitPrice =
      booking.customPrice ??
      booking.pricingSnapshot?.perNightRoomCharge ??
      booking.tariffSnapshot?.nightlyRate ??
      room?.displayedRate ??
      0;

    setMode(initialMode);
    setConfirmingCancel(false);
    setRoomTypeId(booking.roomTypeId);
    setTariffId("");
    setCheckIn(booking.checkIn);
    setCheckOut(booking.checkOut);
    setQuantity(booking.quantity);
    setSource(booking.source || "");
    setInternalNotes(booking.internalNotes);
    setEditRoomPriceInput(String(currentUnitPrice));
    setEditApplyGst(
      booking.applyGst ??
        (booking.pricingSnapshot ? booking.pricingSnapshot.gstRate > 0 : true)
    );
    setRecordingPayment(false);
    setPaymentAmountInput("");
    setPaymentMethod("Cash");
    setPaymentNote("");
    setPaymentKey("");
    setError(null);
    setDownloadingPdf(false);
    setPdfError(null);
  }, [booking, initialMode, rooms]);

  useEffect(() => {
    if (!currentBooking) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting && !savingPayment) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [currentBooking, submitting, savingPayment, onClose]);

  const editRoom = rooms.find((r) => r.id === roomTypeId);
  const editTariff = tariffId
    ? editRoom?.tariffs?.find((t) => t.id === tariffId)
    : undefined;
  const editNights = Math.max(1, calculateNights(checkIn, checkOut));
  const rawEditPrice = Number(editRoomPriceInput);
  const hasValidEditPrice =
    editRoomPriceInput.trim() !== "" &&
    Number.isFinite(rawEditPrice) &&
    rawEditPrice >= 0;
  const effectiveEditPrice = hasValidEditPrice
    ? fromPaise(toPaise(rawEditPrice))
    : 0;

  const editPreviewPricing = useMemo(() => {
    if (!currentBooking || mode !== "edit" || !editRoom) return null;
    if (editTariff) {
      const m = editTariff.pricingMode || "package";
      return calculateStayPricingLocal({
        roomNightlyRate:
          m === "addon" ? effectiveEditPrice : editRoom.displayedRate,
        tariffNightlyRate:
          m === "package" ? effectiveEditPrice : editTariff.nightlyRate,
        tariffPricingMode: m,
        nights: editNights,
        rooms: quantity,
        applyGst: editApplyGst,
        planCode: editTariff.mealPlanCode,
        planLabel: editTariff.label,
      });
    }
    if (currentBooking.tariffSnapshot && roomTypeId === currentBooking.roomTypeId) {
      const m = currentBooking.tariffSnapshot.pricingMode || "package";
      return calculateStayPricingLocal({
        roomNightlyRate:
          m === "addon" ? effectiveEditPrice : editRoom.displayedRate,
        tariffNightlyRate:
          m === "package"
            ? effectiveEditPrice
            : currentBooking.tariffSnapshot.nightlyRate,
        tariffPricingMode: m,
        nights: editNights,
        rooms: quantity,
        applyGst: editApplyGst,
        planCode: currentBooking.tariffSnapshot.mealPlanCode,
        planLabel: currentBooking.tariffSnapshot.mealPlanLabel,
      });
    }
    return calculateStayPricingLocal({
      roomNightlyRate: effectiveEditPrice,
      nights: editNights,
      rooms: quantity,
      applyGst: editApplyGst,
      planCode: "EP",
      planLabel: "Room Only (EP)",
    });
  }, [
    currentBooking,
    mode,
    editRoom,
    editTariff,
    roomTypeId,
    editNights,
    quantity,
    effectiveEditPrice,
    editApplyGst,
  ]);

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

    if (!hasValidEditPrice) {
      setError("Please enter a valid room price (₹0 or more).");
      return;
    }
    if (
      editPreviewPricing &&
      toPaise(currentBooking.advancePaid) > toPaise(editPreviewPricing.total)
    ) {
      setError(
        `Grand total (${formatCurrencyINR(editPreviewPricing.total)}) cannot be less than advance already paid (${formatCurrencyINR(currentBooking.advancePaid)}).`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await adminApi.updateBooking(currentBooking.id, {
        roomTypeId,
        ...(tariffId ? { tariffId } : {}),
        checkIn,
        checkOut,
        quantity,
        ...(source.trim() ? { source: source.trim() } : {}),
        internalNotes,
        customRoomPrice: effectiveEditPrice,
        applyGst: editApplyGst,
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

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (savingPayment) return;
    setError(null);

    const parsedAmount = Number(paymentAmountInput);
    if (!paymentAmountInput.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Please enter a valid payment amount greater than ₹0.");
      return;
    }
    const cleanAmount = fromPaise(toPaise(parsedAmount));
    if (toPaise(cleanAmount) > toPaise(currentBooking.remainingBalance)) {
      setError(
        `Payment cannot exceed the remaining balance (${formatCurrencyINR(currentBooking.remainingBalance)}).`
      );
      return;
    }

    setSavingPayment(true);
    try {
      const res = await adminApi.recordBookingPayment(currentBooking.id, {
        amount: cleanAmount,
        method: paymentMethod,
        note: paymentNote.trim(),
        idempotencyKey: paymentKey || createRequestKey(),
      });
      setCurrentBooking(res.booking);
      setRecordingPayment(false);
      setPaymentAmountInput("");
      setPaymentNote("");
      notifyBookingsChanged();
      onUpdated?.(
        `Recorded payment of ${formatCurrencyINR(cleanAmount)} for ${res.booking.reference}.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to record payment."
      );
    } finally {
      setSavingPayment(false);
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

  const handleDownloadVoucher = async () => {
    if (!currentBooking || downloadingPdf) return;
    setPdfError(null);
    setDownloadingPdf(true);
    try {
      await adminApi.downloadBookingVoucherPdf(
        currentBooking.id,
        currentBooking.reference
      );
    } catch (err) {
      setPdfError(
        err instanceof Error
          ? err.message
          : "Unable to generate booking voucher PDF."
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting && !savingPayment) {
          onClose();
        }
      }}
    >
      <div
        className="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-detail-title"
      >
        <div className="modal-head">
          <div className="modal-head__title-group">
            <h2 id="booking-detail-title" className="modal-head__title">
              {currentBooking.reference} · {currentBooking.guestName}
            </h2>
            <BookingStatusBadge stayStatus={currentBooking.stayStatus} />
            <PaymentStatusBadge status={currentBooking.paymentStatus} />
          </div>
          <div className="modal-head__actions">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={downloadingPdf}
              onClick={() => void handleDownloadVoucher()}
            >
              <DownloadIcon />
              {downloadingPdf ? "Generating PDF…" : "Download Voucher"}
            </button>
            <button
              type="button"
              className="modal-close-btn"
              aria-label="Close booking details"
              disabled={submitting || savingPayment}
              onClick={onClose}
            >
              <CloseIcon />
            </button>
          </div>
        </div>

        {pdfError ? (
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
            <span>{pdfError}</span>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={downloadingPdf}
              onClick={() => void handleDownloadVoucher()}
            >
              Retry
            </button>
          </div>
        ) : null}

        {mode === "view" ? (
          <>
            <div className="modal-body">
              <div className="detail-grid">
                <div>
                  <div className="record-card__k">Guest Contact</div>
                  {currentBooking.phone ? (
                    <div className="record-card__v">{currentBooking.phone}</div>
                  ) : null}
                  {currentBooking.email ? (
                    <div className="cell-secondary">{currentBooking.email}</div>
                  ) : !currentBooking.phone ? (
                    <div className="cell-secondary" style={{ marginTop: 0 }}>
                      Not provided
                    </div>
                  ) : null}
                </div>
                <div>
                  <div className="record-card__k">Source</div>
                  <div className="record-card__v">
                    {formatBookingSource(currentBooking.source)}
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
                      /night
                    </div>
                  ) : null}
                </div>
              </div>

              {currentBooking.pricingSnapshot ? (
                <PricingBreakdownCard
                  pricing={currentBooking.pricingSnapshot}
                  title="Saved Booking Summary"
                  advancePaid={currentBooking.advancePaid}
                  remainingBalance={currentBooking.remainingBalance}
                  paymentStatus={currentBooking.paymentStatus}
                  showPaymentSummary
                />
              ) : currentBooking.tariffSnapshot ? (
                <div className="alert alert--info">
                  Saved quote (pre-GST record):{" "}
                  <strong>
                    {formatCurrencyINR(
                      currentBooking.tariffSnapshot.estimatedTotal
                    )}
                  </strong>{" "}
                  ({currentBooking.tariffSnapshot.mealPlanLabel}) · Advance Paid:{" "}
                  <strong>{formatCurrencyINR(currentBooking.advancePaid)}</strong>{" "}
                  · Balance:{" "}
                  <strong>
                    {formatCurrencyINR(currentBooking.remainingBalance)}
                  </strong>
                </div>
              ) : roomType ? (
                <div className="alert alert--info">
                  Legacy room estimate (pre-GST record):{" "}
                  <strong>
                    {formatCurrencyINR(
                      roomType.displayedRate * nights * currentBooking.quantity
                    )}
                  </strong>
                </div>
              ) : null}

              {currentBooking.payments && currentBooking.payments.length > 0 ? (
                <div>
                  <div className="record-card__k" style={{ marginBottom: 6 }}>
                    Payment History
                  </div>
                  <div
                    style={{
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius-sm)",
                      padding: "8px 12px",
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                      fontSize: "0.85rem",
                    }}
                  >
                    {currentBooking.payments.map((pay) => (
                      <div
                        key={pay.id}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 10,
                          flexWrap: "wrap",
                        }}
                      >
                        <span>
                          <strong>{formatCurrencyINR(pay.amount)}</strong> ·{" "}
                          {pay.method}
                          {pay.note ? ` (${pay.note})` : ""}
                        </span>
                        <span className="cell-secondary" style={{ marginTop: 0 }}>
                          {new Date(pay.recordedAt).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {currentBooking.stayStatus !== "cancelled" &&
              currentBooking.remainingBalance > 0 ? (
                <div>
                  {!recordingPayment ? (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => {
                        setError(null);
                        setPaymentAmountInput(
                          String(currentBooking.remainingBalance)
                        );
                        setPaymentMethod("Cash");
                        setPaymentNote("");
                        setPaymentKey(createRequestKey());
                        setRecordingPayment(true);
                      }}
                    >
                      Record Payment
                    </button>
                  ) : (
                    <form
                      onSubmit={handleRecordPayment}
                      style={{
                        border: "1px solid var(--border-strong)",
                        borderRadius: "var(--radius-sm)",
                        backgroundColor: "var(--bg-warm)",
                        padding: 12,
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                      }}
                      noValidate
                    >
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: "0.875rem",
                          color: "var(--ink-dark)",
                        }}
                      >
                        Record Payment (Remaining:{" "}
                        {formatCurrencyINR(currentBooking.remainingBalance)})
                      </div>
                      <div className="form-grid-2">
                        <div className="field">
                          <label htmlFor="pay-amount" className="field__label">
                            Amount (₹) *
                          </label>
                          <input
                            id="pay-amount"
                            type="number"
                            min={1}
                            max={currentBooking.remainingBalance}
                            step="any"
                            className="input"
                            value={paymentAmountInput}
                            onChange={(e) => {
                              setPaymentAmountInput(e.target.value);
                              if (error) setError(null);
                            }}
                            required
                          />
                        </div>
                        <div className="field">
                          <label htmlFor="pay-method" className="field__label">
                            Method
                          </label>
                          <select
                            id="pay-method"
                            className="select"
                            value={paymentMethod}
                            onChange={(e) => setPaymentMethod(e.target.value)}
                          >
                            <option value="Cash">Cash</option>
                            <option value="UPI">UPI</option>
                            <option value="Card">Card</option>
                            <option value="Bank Transfer">Bank Transfer</option>
                          </select>
                        </div>
                      </div>
                      <div className="field">
                        <label htmlFor="pay-note" className="field__label">
                          Payment Note (optional)
                        </label>
                        <input
                          id="pay-note"
                          type="text"
                          className="input"
                          maxLength={300}
                          placeholder="Receipt ref or desk note"
                          value={paymentNote}
                          onChange={(e) => setPaymentNote(e.target.value)}
                        />
                      </div>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button
                          type="submit"
                          className="btn btn-primary btn-sm"
                          disabled={savingPayment}
                        >
                          {savingPayment ? "Saving..." : "Save Payment"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={savingPayment}
                          onClick={() => setRecordingPayment(false)}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ) : null}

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
                    Edit Booking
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
                    const nextRoomId = e.target.value;
                    setRoomTypeId(nextRoomId);
                    setTariffId("");
                    const nextRoom = rooms.find((r) => r.id === nextRoomId);
                    setEditRoomPriceInput(String(nextRoom?.displayedRate ?? 0));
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

            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="edit-source" className="field__label">
                  Booking Source
                </label>
                <input
                  id="edit-source"
                  type="text"
                  className="input"
                  maxLength={80}
                  placeholder="Walk-in, Phone, WhatsApp"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="edit-tariff" className="field__label">
                  Meal Plan / Tariff
                </label>
                <select
                  id="edit-tariff"
                  className="select"
                  value={tariffId}
                  onChange={(e) => {
                    const nextTariff = e.target.value;
                    setTariffId(nextTariff);
                    const nextRate = resolveDefaultRoomRate({
                      room: editRoom,
                      tariffId: nextTariff,
                      quotedSnapshot:
                        !nextTariff &&
                        roomTypeId === currentBooking.roomTypeId
                          ? currentBooking.tariffSnapshot
                          : undefined,
                    });
                    setEditRoomPriceInput(String(nextRate));
                    setError(null);
                  }}
                >
                  <option value="">
                    {currentBooking.tariffSnapshot &&
                    roomTypeId === currentBooking.roomTypeId
                      ? `Keep current plan (${currentBooking.tariffSnapshot.mealPlanLabel})`
                      : "Room Only (EP)"}
                  </option>
                  {(
                    rooms
                      .find((r) => r.id === roomTypeId)
                      ?.tariffs?.filter((t) =>
                        isTariffApplicableForDates(t, checkIn, checkOut, today)
                      ) || []
                  ).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label} —{" "}
                      {formatCurrencyINR(
                        t.pricing?.perNightTotal ?? t.nightlyRate
                      )}
                      /night (Incl. GST)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-grid-2" style={{ alignItems: "center" }}>
              <div className="field">
                <label htmlFor="edit-room-price" className="field__label">
                  Room Price (₹ / night) *
                </label>
                <input
                  id="edit-room-price"
                  type="number"
                  min={0}
                  step="any"
                  className="input"
                  value={editRoomPriceInput}
                  onChange={(e) => {
                    setEditRoomPriceInput(e.target.value);
                    setError(null);
                  }}
                  required
                />
              </div>

              <div className="field" style={{ paddingTop: 18 }}>
                <label
                  htmlFor="edit-apply-gst"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    cursor: "pointer",
                    fontWeight: 600,
                    color: "var(--ink-dark)",
                    fontSize: "0.9rem",
                  }}
                >
                  <input
                    id="edit-apply-gst"
                    type="checkbox"
                    checked={editApplyGst}
                    onChange={(e) => {
                      setEditApplyGst(e.target.checked);
                      setError(null);
                    }}
                  />
                  <span>Apply GST</span>
                </label>
              </div>
            </div>

            {editPreviewPricing ? (
              <PricingBreakdownCard
                pricing={editPreviewPricing}
                title="Updated Booking Summary"
                advancePaid={currentBooking.advancePaid}
                remainingBalance={calculateRemainingBalance(
                  editPreviewPricing.total,
                  currentBooking.advancePaid
                )}
                paymentStatus={derivePaymentStatus(
                  editPreviewPricing.total,
                  currentBooking.advancePaid
                )}
                showPaymentSummary
              />
            ) : null}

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
                  const unitPrice =
                    currentBooking.customPrice ??
                    currentBooking.pricingSnapshot?.perNightRoomCharge ??
                    currentBooking.tariffSnapshot?.nightlyRate ??
                    roomType?.displayedRate ??
                    0;
                  setError(null);
                  setRoomTypeId(currentBooking.roomTypeId);
                  setTariffId("");
                  setCheckIn(currentBooking.checkIn);
                  setCheckOut(currentBooking.checkOut);
                  setQuantity(currentBooking.quantity);
                  setSource(currentBooking.source || "");
                  setInternalNotes(currentBooking.internalNotes);
                  setEditRoomPriceInput(String(unitPrice));
                  setEditApplyGst(currentBooking.applyGst);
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
