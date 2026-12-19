"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import GuestCountControl from "@/components/GuestCountControl";
import BrandedLoader from "@/components/BrandedLoader";
import {
  addDays,
  buildRoomsSearchHref,
  formatReadableDate,
  getDefaultAvailabilityDates,
  lookupAvailability,
  validateAvailabilityDates,
  type AvailabilityQuery,
  type AvailabilityResult,
} from "@/lib/availability";

interface AvailabilityBarProps {
  id?: string;
  initialCheckIn?: string;
  initialCheckOut?: string;
  initialAdults?: number;
  initialChildren?: number;
  floating?: boolean;
  heading?: string;
  subtitle?: string;
  onResultsReady?: (query: AvailabilityQuery, result: AvailabilityResult) => void;
  onAfterViewRooms?: () => void;
}

export default function AvailabilityBar({
  id = "check-availability",
  initialCheckIn,
  initialCheckOut,
  initialAdults = 2,
  initialChildren = 0,
  heading = "Find your dates",
  subtitle = "Choose your dates and guests to check room availability.",
  onResultsReady,
  onAfterViewRooms,
}: AvailabilityBarProps) {
  const router = useRouter();
  const baseId = useId();
  const checkInInputRef = useRef<HTMLInputElement | null>(null);
  const searchBtnRef = useRef<HTMLButtonElement | null>(null);
  const dialogPrimaryBtnRef = useRef<HTMLButtonElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);

  const [today, setToday] = useState("");
  const [checkIn, setCheckIn] = useState(initialCheckIn || "");
  const [checkOut, setCheckOut] = useState(initialCheckOut || "");
  const [adults, setAdults] = useState(initialAdults);
  const [children, setChildren] = useState(initialChildren);
  const [error, setError] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [activeQuery, setActiveQuery] = useState<AvailabilityQuery | null>(null);
  const [dialogResult, setDialogResult] = useState<AvailabilityResult | null>(
    null
  );

  useEffect(() => {
    const defaults = getDefaultAvailabilityDates();
    setToday(defaults.today);
    setCheckIn(initialCheckIn || defaults.checkIn);
    setCheckOut(initialCheckOut || defaults.checkOut);
    setAdults(initialAdults);
    setChildren(initialChildren);
  }, [initialCheckIn, initialCheckOut, initialAdults, initialChildren]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const closeDialog = useCallback((focusTarget: "checkin" | "search" | "none" = "search") => {
    abortControllerRef.current?.abort();
    setSearching(false);
    setDialogOpen(false);
    if (focusTarget === "checkin") {
      requestAnimationFrame(() => checkInInputRef.current?.focus());
    } else if (focusTarget === "search") {
      requestAnimationFrame(() => searchBtnRef.current?.focus());
    }
  }, []);

  useEffect(() => {
    if (!dialogOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeDialog("search");
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [dialogOpen, closeDialog]);

  useEffect(() => {
    if (dialogOpen && !searching && dialogResult) {
      requestAnimationFrame(() => dialogPrimaryBtnRef.current?.focus());
    }
  }, [dialogOpen, searching, dialogResult]);

  const minCheckOut = checkIn
    ? addDays(checkIn, 1)
    : today
      ? addDays(today, 1)
      : "";

  const handleCheckInChange = (nextCheckIn: string) => {
    setCheckIn(nextCheckIn);
    setError(null);
    if (nextCheckIn && (!checkOut || checkOut <= nextCheckIn)) {
      setCheckOut(addDays(nextCheckIn, 1));
    }
  };

  const runSearch = useCallback(
    async (query: AvailabilityQuery) => {
      if (searching) return;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const reqId = requestSeqRef.current + 1;
      requestSeqRef.current = reqId;

      setActiveQuery(query);
      setDialogResult(null);
      setSearching(true);
      setDialogOpen(true);

      try {
        const res = await lookupAvailability(query, {
          signal: controller.signal,
        });
        if (requestSeqRef.current !== reqId) return;
        setDialogResult(res);
        setSearching(false);
        if (onResultsReady && (res.state === "available" || res.state === "no_availability")) {
          onResultsReady(query, res);
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        if (requestSeqRef.current !== reqId) return;
        setDialogResult({
          state: "error",
          query,
          nights: 0,
          rooms: [],
          isLiveBackend: true,
          message:
            "Unable to check room availability right now. Please try again.",
        });
        setSearching(false);
      }
    },
    [searching, onResultsReady]
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (searching) return;

    const validationError = validateAvailabilityDates(
      checkIn,
      checkOut,
      today || undefined
    );
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    void runSearch({ checkIn, checkOut, adults, children });
  };

  const handleViewRooms = () => {
    if (!activeQuery) return;
    setDialogOpen(false);
    if (onResultsReady) {
      if (dialogResult) {
        onResultsReady(activeQuery, dialogResult);
      }
      onAfterViewRooms?.();
    } else {
      router.push(`${buildRoomsSearchHref(activeQuery)}#rooms-results`);
    }
  };

  return (
    <section
      id={id}
      aria-label="Check room availability"
      className="availability-band"
    >
      <div className="site-container">
        <div className="availability-band__head">
          <h2 className="availability-band__title">{heading}</h2>
          <div className="availability-band__rule" />
          <p className="availability-band__subtitle">{subtitle}</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="availability-card"
          noValidate
        >
          <div className="availability-grid">
            <div className="availability-field">
              <label htmlFor={`${baseId}-checkin`} className="availability-label">
                Check-in
              </label>
              <input
                ref={checkInInputRef}
                id={`${baseId}-checkin`}
                name="checkIn"
                type="date"
                className="availability-input"
                value={checkIn}
                min={today || undefined}
                onChange={(e) => handleCheckInChange(e.target.value)}
                required
              />
            </div>

            <div className="availability-field">
              <label htmlFor={`${baseId}-checkout`} className="availability-label">
                Check-out
              </label>
              <input
                id={`${baseId}-checkout`}
                name="checkOut"
                type="date"
                className="availability-input"
                value={checkOut}
                min={minCheckOut || undefined}
                onChange={(e) => {
                  setCheckOut(e.target.value);
                  setError(null);
                }}
                required
              />
            </div>

            <GuestCountControl
              label="Adults"
              value={adults}
              min={1}
              max={30}
              onChange={setAdults}
              className="availability-field"
            />

            <GuestCountControl
              label="Children"
              value={children}
              min={0}
              max={15}
              onChange={setChildren}
              className="availability-field"
            />

            <div className="availability-submit-wrap">
              <button
                ref={searchBtnRef}
                type="submit"
                className="btn btn-primary availability-btn"
                disabled={searching}
              >
                {searching ? "Checking..." : "Search"}
              </button>
            </div>
          </div>

          {error ? (
            <p className="availability-error" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      </div>

      {dialogOpen ? (
        <div
          className="avail-dialog-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDialog("search");
          }}
        >
          <div
            className="avail-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${baseId}-dialog-title`}
          >
            <div className="avail-dialog__head">
              <h3 id={`${baseId}-dialog-title`} className="avail-dialog__title">
                {searching
                  ? "Checking Availability"
                  : dialogResult?.state === "available"
                    ? "Rooms Available"
                    : dialogResult?.state === "no_availability"
                      ? "No Rooms Available"
                      : "Availability Check"}
              </h3>
              <button
                type="button"
                className="avail-dialog__close"
                aria-label="Close availability dialog"
                onClick={() => closeDialog("search")}
              >
                <i className="fas fa-times" aria-hidden="true" />
              </button>
            </div>

            <div className="avail-dialog__body">
              {activeQuery ? (
                <div className="avail-dialog__dates">
                  {formatReadableDate(activeQuery.checkIn)} –{" "}
                  {formatReadableDate(activeQuery.checkOut)} ·{" "}
                  {activeQuery.adults} Adult
                  {activeQuery.adults === 1 ? "" : "s"}
                  {activeQuery.children > 0
                    ? `, ${activeQuery.children} Child${activeQuery.children === 1 ? "" : "ren"
                    }`
                    : ""}
                </div>
              ) : null}

              {searching ? (
                <BrandedLoader label="Checking availability" compact />
              ) : dialogResult?.state === "available" ? (
                <p className="avail-dialog__summary">
                  {dialogResult.rooms.length} room{" "}
                  {dialogResult.rooms.length === 1 ? "category" : "categories"}{" "}
                  available for your {dialogResult.nights}-night stay. Compare
                  options and meal plans below.
                </p>
              ) : dialogResult?.state === "no_availability" ? (
                <p className="avail-dialog__summary">
                  No rooms available for these dates. Please choose different
                  dates or adjust your stay window.
                </p>
              ) : (
                <p className="avail-dialog__summary" role="alert">
                  {dialogResult?.message ||
                    "We could not complete the availability check right now."}
                </p>
              )}
            </div>

            {!searching && dialogResult ? (
              <div className="avail-dialog__actions">
                {dialogResult.state === "available" ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => closeDialog("search")}
                    >
                      Close
                    </button>
                    <button
                      ref={dialogPrimaryBtnRef}
                      type="button"
                      className="btn btn-primary"
                      onClick={handleViewRooms}
                    >
                      View rooms
                    </button>
                  </>
                ) : dialogResult.state === "no_availability" ? (
                  <>
                    <button
                      ref={dialogPrimaryBtnRef}
                      type="button"
                      className="btn btn-primary"
                      onClick={() => closeDialog("checkin")}
                    >
                      Change dates
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => closeDialog("checkin")}
                    >
                      Change dates
                    </button>
                    <button
                      ref={dialogPrimaryBtnRef}
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        if (activeQuery) void runSearch(activeQuery);
                      }}
                    >
                      Retry
                    </button>
                  </>
                )}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
