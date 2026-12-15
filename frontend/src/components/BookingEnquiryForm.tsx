"use client";

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { ROOMS, type RoomItem, type RoomTariffItem } from "@/data/rooms";
import { SITE_CONFIG } from "@/data/site";
import {
  addDays,
  calculateNights,
  filterTariffsForStayDates,
  formatReadableDate,
  getDefaultAvailabilityDates,
  parseAvailabilityFromParams,
  submitBookingEnquiry,
  validateAvailabilityDates,
} from "@/lib/availability";
import { getPublicApiBaseUrl } from "@/lib/public-api";
import GuestCountControl from "@/components/GuestCountControl";

interface BookingEnquiryFormProps {
  defaultRoomSlug?: string;
  rooms?: RoomItem[];
  heading?: string;
  description?: string;
  bookingEngineUrl?: string;
  contactInfo?: {
    name: string;
    phonePrimary: string;
    email: string;
    whatsappUrl: string;
  };
}

function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `enq-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REMEMBER_STORAGE_KEY = "ramodhya_guest_details_v1";

interface RememberedGuestDetails {
  guestName: string;
  phone: string;
  email: string;
}

export default function BookingEnquiryForm({
  defaultRoomSlug,
  rooms = ROOMS,
  heading = "Send Booking Enquiry",
  description = "Share your stay dates and contact details. Our front desk team will confirm room availability and assist with your reservation.",
  bookingEngineUrl,
  contactInfo,
}: BookingEnquiryFormProps) {
  const formId = useId();
  const searchParams = useSearchParams();
  const parsed = parseAvailabilityFromParams(searchParams);

  const hotelName = contactInfo?.name || SITE_CONFIG.name;
  const phonePrimary = contactInfo?.phonePrimary || SITE_CONFIG.phonePrimary;
  const contactEmail = contactInfo?.email || SITE_CONFIG.email;
  const whatsappUrl = contactInfo?.whatsappUrl || SITE_CONFIG.whatsappUrl;

  const availableRooms = rooms.length > 0 ? rooms : ROOMS;
  const initialRoomSlug = defaultRoomSlug || availableRooms[0]?.slug || "";

  const [today, setToday] = useState("");
  const [guestName, setGuestName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [roomSlug, setRoomSlug] = useState(initialRoomSlug);
  const [checkIn, setCheckIn] = useState(parsed.checkIn || "");
  const [checkOut, setCheckOut] = useState(parsed.checkOut || "");
  const [adults, setAdults] = useState(parsed.adults ?? 2);
  const [children, setChildren] = useState(parsed.children ?? 0);
  const [selectedTariffId, setSelectedTariffId] = useState<string>("");
  const [liveTariffsOverride, setLiveTariffsOverride] = useState<{
    key: string;
    tariffs: RoomTariffItem[];
  } | null>(null);
  const [notes, setNotes] = useState("");
  const [websiteHoneypot, setWebsiteHoneypot] = useState("");
  const [rememberDetails, setRememberDetails] = useState(false);
  const [hasSavedDetails, setHasSavedDetails] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const idempotencyKeyRef = useRef<string>(createIdempotencyKey());
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitOutcome, setSubmitOutcome] = useState<{
    mode: "backend" | "fallback";
    ok: boolean;
    reference?: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    const defaults = getDefaultAvailabilityDates();
    setToday(defaults.today);
    setCheckIn(parsed.checkIn || defaults.checkIn);
    setCheckOut(parsed.checkOut || defaults.checkOut);
    setAdults(parsed.adults ?? 2);
    setChildren(parsed.children ?? 0);
  }, [parsed.checkIn, parsed.checkOut, parsed.adults, parsed.children]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(REMEMBER_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as Partial<RememberedGuestDetails>;
      if (saved.guestName) setGuestName(saved.guestName);
      if (saved.phone) setPhone(saved.phone);
      if (saved.email) setEmail(saved.email);
      if (saved.guestName || saved.phone || saved.email) {
        setRememberDetails(true);
        setHasSavedDetails(true);
      }
    } catch {
      // Ignore storage read errors in restricted environments
    }
  }, []);

  useEffect(() => {
    if (!availableRooms.some((r) => r.slug === roomSlug) && availableRooms[0]) {
      setRoomSlug(availableRooms[0].slug);
    }
  }, [availableRooms, roomSlug]);

  const selectedRoom =
    availableRooms.find((r) => r.slug === roomSlug) || availableRooms[0];

  const tariffCacheKey = `${selectedRoom?.slug || ""}|${checkIn}|${checkOut}`;

  // Fetch up-to-date tariffs for the chosen room & dates from the backend
  useEffect(() => {
    if (!selectedRoom?.slug) return;
    const controller = new AbortController();
    const qs = new URLSearchParams();
    if (checkIn && checkOut && checkOut > checkIn) {
      qs.set("checkIn", checkIn);
      qs.set("checkOut", checkOut);
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : "";

    fetch(
      `${getPublicApiBaseUrl()}/api/public/rooms/${encodeURIComponent(
        selectedRoom.slug
      )}${suffix}`,
      {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: controller.signal,
      }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { room?: { tariffs?: RoomTariffItem[] } } | null) => {
        if (data?.room?.tariffs) {
          setLiveTariffsOverride({
            key: tariffCacheKey,
            tariffs: data.room.tariffs,
          });
        }
      })
      .catch(() => { });

    return () => controller.abort();
  }, [selectedRoom?.slug, checkIn, checkOut, tariffCacheKey]);

  const activeTariffs = useMemo(() => {
    const base =
      liveTariffsOverride && liveTariffsOverride.key === tariffCacheKey
        ? liveTariffsOverride.tariffs
        : selectedRoom?.tariffs || [];
    return filterTariffsForStayDates(base, checkIn, checkOut);
  }, [liveTariffsOverride, tariffCacheKey, selectedRoom?.tariffs, checkIn, checkOut]);

  // Keep selectedTariffId valid & aligned with URL mealPlan param or default
  useEffect(() => {
    if (activeTariffs.length === 0) {
      setSelectedTariffId("");
      return;
    }
    if (selectedTariffId && activeTariffs.some((t) => t.id === selectedTariffId)) {
      return;
    }
    const fromParam = parsed.mealPlan
      ? activeTariffs.find((t) => t.mealPlanCode === parsed.mealPlan)
      : undefined;
    const defaultPlan =
      fromParam || activeTariffs.find((t) => t.isDefault) || activeTariffs[0];
    setSelectedTariffId(defaultPlan?.id || "");
  }, [activeTariffs, selectedTariffId, parsed.mealPlan]);

  const selectedTariff = activeTariffs.find((t) => t.id === selectedTariffId);

  const markFormChanged = () => {
    if (error) setError(null);
    if (submitOutcome) {
      if (submitOutcome.ok || submitOutcome.mode === "backend") {
        idempotencyKeyRef.current = createIdempotencyKey();
      }
      setSubmitOutcome(null);
    }
  };

  const nights = calculateNights(checkIn, checkOut);
  const minCheckOut = checkIn
    ? addDays(checkIn, 1)
    : today
      ? addDays(today, 1)
      : "";

  const handleCheckInChange = (val: string) => {
    setCheckIn(val);
    setError(null);
    markFormChanged();
    if (val && (!checkOut || checkOut <= val)) {
      setCheckOut(addDays(val, 1));
    }
  };

  const buildDirectSummaryText = () => {
    const stayDates =
      checkIn && checkOut
        ? `${formatReadableDate(checkIn)} to ${formatReadableDate(checkOut)} (${nights} ${nights === 1 ? "night" : "nights"
        })`
        : "Flexible dates";
    return [
      `Booking Enquiry — ${hotelName}`,
      `Guest Name: ${guestName || "Guest"}`,
      `Phone: ${phone || "Not provided"}`,
      email.trim() ? `Email: ${email.trim()}` : null,
      `Room Type: ${selectedRoom?.name || "Premium Deluxe Room"}`,
      selectedTariff
        ? `Meal Plan: ${selectedTariff.label} (₹${selectedTariff.nightlyRate.toLocaleString("en-IN")}/night)`
        : null,
      `Dates: ${stayDates}`,
      `Guests: ${adults} Adult(s), ${children} Child(ren)`,
      notes.trim() ? `Notes: ${notes.trim()}` : null,
    ]
      .filter(Boolean)
      .join("\n");
  };

  const submitCurrentEnquiry = async () => {
    if (websiteHoneypot || submitting) return;

    if (guestName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (!phone.trim() || phone.trim().length < 7) {
      setError("Please enter a valid contact or WhatsApp phone number.");
      return;
    }
    const trimmedEmail = email.trim();
    if (trimmedEmail && !EMAIL_RE.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    const dateError = validateAvailabilityDates(
      checkIn,
      checkOut,
      today || undefined
    );
    if (dateError) {
      setError(dateError);
      return;
    }

    if (activeTariffs.length > 0 && !selectedTariff) {
      setError("Please select an available meal plan before submitting.");
      return;
    }

    setError(null);
    setSubmitting(true);
    const outcome = await submitBookingEnquiry({
      guestName: guestName.trim(),
      phone: phone.trim(),
      email: trimmedEmail,
      roomSlug: selectedRoom?.slug || roomSlug,
      roomName: selectedRoom?.name || "Premium Deluxe Room",
      ...(selectedTariff
        ? {
          tariffId: selectedTariff.id,
          mealPlanCode: selectedTariff.mealPlanCode,
          expectedNightlyRate: selectedTariff.nightlyRate,
        }
        : {}),
      checkIn,
      checkOut,
      adults,
      children,
      notes: notes.trim(),
      website: websiteHoneypot,
      idempotencyKey: idempotencyKeyRef.current,
    });
    setSubmitting(false);

    if (
      !outcome.ok &&
      (outcome.code === "TARIFF_UNAVAILABLE" ||
        outcome.code === "TARIFF_CHANGED")
    ) {
      if (outcome.availableTariffs) {
        setLiveTariffsOverride({
          key: tariffCacheKey,
          tariffs: outcome.availableTariffs,
        });
        const refreshed = filterTariffsForStayDates(
          outcome.availableTariffs,
          checkIn,
          checkOut
        );
        if (outcome.code === "TARIFF_UNAVAILABLE") {
          setSelectedTariffId(refreshed[0]?.id || "");
        }
      }
      idempotencyKeyRef.current = createIdempotencyKey();
      setError(outcome.message);
      return;
    }

    if (outcome.ok) {
      try {
        if (rememberDetails) {
          const payload: RememberedGuestDetails = {
            guestName: guestName.trim(),
            phone: phone.trim(),
            email: trimmedEmail,
          };
          window.localStorage.setItem(
            REMEMBER_STORAGE_KEY,
            JSON.stringify(payload)
          );
          setHasSavedDetails(true);
        } else {
          window.localStorage.removeItem(REMEMBER_STORAGE_KEY);
          setHasSavedDetails(false);
        }
      } catch {
        // Ignore storage write errors
      }
    }

    setSubmitOutcome(outcome);
  };

  const handleClearSavedDetails = () => {
    try {
      window.localStorage.removeItem(REMEMBER_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setRememberDetails(false);
    setHasSavedDetails(false);
    setGuestName("");
    setPhone("");
    setEmail("");
    setSavedNotice("Saved details cleared from this device.");
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await submitCurrentEnquiry();
  };

  const summaryText = buildDirectSummaryText();
  const whatsappEnquiryHref = `${whatsappUrl}?text=${encodeURIComponent(
    summaryText
  )}`;
  const mailtoEnquiryHref = `mailto:${contactEmail}?subject=${encodeURIComponent(
    `Booking Enquiry: ${selectedRoom?.name || hotelName} (${checkIn || "Dates"} - ${checkOut || ""})`
  )}&body=${encodeURIComponent(summaryText)}`;

  const summaryPlanLabel = selectedTariff
    ? ` · ${selectedTariff.mealPlanCode} (₹${selectedTariff.nightlyRate.toLocaleString("en-IN")}/n)`
    : "";

  return (
    <div id="booking-enquiry" className="enquiry-card">
      <div className="enquiry-card__header">
        <h3 className="enquiry-card__title">{heading}</h3>
        <p className="enquiry-card__desc">{description}</p>
      </div>

      <form onSubmit={handleSubmit} className="enquiry-form" noValidate>
        <div className="enquiry-honeypot" aria-hidden="true">
          <label htmlFor={`${formId}-website`}>Leave blank</label>
          <input
            id={`${formId}-website`}
            tabIndex={-1}
            autoComplete="off"
            value={websiteHoneypot}
            onChange={(e) => setWebsiteHoneypot(e.target.value)}
          />
        </div>

        <div className="enquiry-form__row">
          <div className="enquiry-form__field">
            <label htmlFor={`${formId}-name`}>Full Name *</label>
            <input
              id={`${formId}-name`}
              type="text"
              required
              minLength={2}
              placeholder="Your full name"
              value={guestName}
              onChange={(e) => {
                setGuestName(e.target.value);
                markFormChanged();
              }}
            />
          </div>

          <div className="enquiry-form__field">
            <label htmlFor={`${formId}-phone`}>Phone *</label>
            <input
              id={`${formId}-phone`}
              type="tel"
              required
              minLength={7}
              placeholder="+91 9XXXXXXXXX"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                markFormChanged();
              }}
            />
          </div>
        </div>

        <details
          className="enquiry-details enquiry-details--stay"
          open={!parsed.hasDates || activeTariffs.length > 1}
        >
          <summary>
            <span>
              <strong>Stay details</strong>
              <small>
                {formatReadableDate(checkIn)} – {formatReadableDate(checkOut)} ·{" "}
                {selectedRoom?.name || "Room"}
                {summaryPlanLabel} · {adults} adult
                {adults === 1 ? "" : "s"}
                {children > 0
                  ? `, ${children} child${children === 1 ? "" : "ren"}`
                  : ""}
              </small>
            </span>
            <i className="fas fa-chevron-down" aria-hidden="true" />
          </summary>
          <div className="enquiry-details__content">
            <div className="enquiry-form__row">
              <div className="enquiry-form__field">
                <label htmlFor={`${formId}-room`}>Room type</label>
                <select
                  id={`${formId}-room`}
                  value={roomSlug}
                  onChange={(e) => {
                    setRoomSlug(e.target.value);
                    setSelectedTariffId("");
                    markFormChanged();
                  }}
                >
                  {availableRooms.map((r) => (
                    <option key={r.slug} value={r.slug}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <GuestCountControl
                label="Adults"
                value={adults}
                min={1}
                max={30}
                onChange={(value) => {
                  setAdults(value);
                  markFormChanged();
                }}
                className="enquiry-form__field guest-counter--enquiry"
              />
            </div>

            <div className="enquiry-form__row">
              <div className="enquiry-form__field">
                <label htmlFor={`${formId}-checkin`}>Check-in date *</label>
                <input
                  id={`${formId}-checkin`}
                  type="date"
                  required
                  min={today || undefined}
                  value={checkIn}
                  onChange={(e) => handleCheckInChange(e.target.value)}
                />
              </div>
              <div className="enquiry-form__field">
                <label htmlFor={`${formId}-checkout`}>Check-out date *</label>
                <input
                  id={`${formId}-checkout`}
                  type="date"
                  required
                  min={minCheckOut || undefined}
                  value={checkOut}
                  onChange={(e) => {
                    setCheckOut(e.target.value);
                    setError(null);
                    markFormChanged();
                  }}
                />
              </div>
            </div>

            <div className="enquiry-form__row">
              <GuestCountControl
                label="Children"
                value={children}
                min={0}
                max={15}
                onChange={(value) => {
                  setChildren(value);
                  markFormChanged();
                }}
                className="enquiry-form__field guest-counter--enquiry"
              />

              {activeTariffs.length > 0 ? (
                <div className="enquiry-form__field">
                  <label htmlFor={`${formId}-tariff`}>Meal plan / tariff</label>
                  <select
                    id={`${formId}-tariff`}
                    value={selectedTariffId}
                    onChange={(e) => {
                      setSelectedTariffId(e.target.value);
                      markFormChanged();
                    }}
                  >
                    {activeTariffs.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label} — ₹{t.nightlyRate.toLocaleString("en-IN")}
                        /night
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>

            {selectedTariff ? (
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: 6,
                  background: "#ffffff",
                  border: "1px solid var(--border-strong)",
                  fontSize: "0.875rem",
                }}
              >
                <div style={{ fontWeight: 600, color: "var(--ink-dark)" }}>
                  {selectedTariff.label}: ₹
                  {selectedTariff.nightlyRate.toLocaleString("en-IN")} / night
                  {nights > 0
                    ? ` · Est. ₹${(
                      selectedTariff.nightlyRate * nights
                    ).toLocaleString("en-IN")} for ${nights} ${nights === 1 ? "night" : "nights"
                    }`
                    : ""}
                </div>
                {/* {selectedTariff.inclusions.length > 0 ? (
                  <div style={{ color: "var(--ink-muted)", marginTop: 4 }}>
                    Includes: {selectedTariff.inclusions.join(" · ")}
                  </div>
                ) : null} */}
              </div>
            ) : null}
          </div>
        </details>

        <details className="enquiry-details">
          <summary>
            <span>
              <strong>Optional details</strong>
              <small>Email or a note for our reception team</small>
            </span>
            <i className="fas fa-chevron-down" aria-hidden="true" />
          </summary>
          <div className="enquiry-details__content">
            <div className="enquiry-form__field">
              <label htmlFor={`${formId}-email`}>Email address (optional)</label>
              <input
                id={`${formId}-email`}
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  markFormChanged();
                }}
              />
            </div>
            <div className="enquiry-form__field">
              <label htmlFor={`${formId}-notes`}>
                Special requests (optional)
              </label>
              <textarea
                id={`${formId}-notes`}
                rows={3}
                placeholder="Arrival time or anything else we should know"
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  markFormChanged();
                }}
              />
            </div>
          </div>
        </details>

        <div className="enquiry-remember-box">
          <label className="enquiry-remember-check">
            <input
              type="checkbox"
              checked={rememberDetails}
              onChange={(e) => {
                setRememberDetails(e.target.checked);
                setSavedNotice(null);
              }}
            />
            <span>Remember my details on this device</span>
          </label>
          {hasSavedDetails ? (
            <button
              type="button"
              className="enquiry-remember-clear"
              onClick={handleClearSavedDetails}
            >
              Clear saved details
            </button>
          ) : null}
        </div>

        {savedNotice ? (
          <p className="field__hint" role="status" style={{ fontSize: "0.85rem", color: "var(--accent-text)" }}>
            {savedNotice}
          </p>
        ) : null}

        {error ? (
          <p className="enquiry-form__error" role="alert">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          className="btn btn-primary enquiry-form__submit"
          disabled={submitting}
        >
          {submitting ? "Sending Enquiry..." : "Send Booking Enquiry"}
        </button>
      </form>

      {submitOutcome ? (
        <div
          className={`enquiry-result${submitOutcome.ok ? " enquiry-result--ready" : " enquiry-result--error"
            }`}
          role="status"
        >
          <h4>
            {submitOutcome.ok
              ? submitOutcome.reference
                ? `Enquiry Received (${submitOutcome.reference})`
                : "Enquiry Received"
              : "Submission Failed"}
          </h4>
          <p>{submitOutcome.message}</p>
          <div className="enquiry-result__actions">
            {!submitOutcome.ok ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={submitting}
                onClick={() => void submitCurrentEnquiry()}
              >
                Retry Submission
              </button>
            ) : null}
            <a
              href={whatsappEnquiryHref}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary"
            >
              <i className="fab fa-whatsapp" aria-hidden="true" /> Send via WhatsApp
            </a>
            <a href={mailtoEnquiryHref} className="btn btn-outline">
              <i className="far fa-envelope" aria-hidden="true" /> Send via Email
            </a>
          </div>
        </div>
      ) : null}

      <div className="enquiry-card__footer">
        <p>
          Need immediate assistance? Call{" "}
          <a href={`tel:${phonePrimary}`}>{phonePrimary}</a> or{" "}
          <a
            href={bookingEngineUrl || SITE_CONFIG.bookingUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            open our online booking desk
          </a>
          .
        </p>
      </div>
    </div>
  );
}
