"use client";

import { useEffect, useId, useState, type ChangeEvent, type KeyboardEvent } from "react";

interface GuestCountControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  className?: string;
}

export default function GuestCountControl({
  label,
  value,
  min,
  max,
  onChange,
  className = "",
}: GuestCountControlProps) {
  const inputId = useId();
  const guestName = label.toLowerCase();
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const clampValue = (num: number) => Math.max(min, Math.min(max, num));

  const commitDraft = () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      setDraft(String(value));
      return;
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (Number.isNaN(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = clampValue(parsed);
    setDraft(String(clamped));
    if (clamped !== value) {
      onChange(clamped);
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/\D/g, "");
    setDraft(digitsOnly);
    if (!digitsOnly) return;
    const parsed = Number.parseInt(digitsOnly, 10);
    if (!Number.isNaN(parsed) && parsed >= min && parsed <= max) {
      onChange(parsed);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitDraft();
    }
  };

  const stepBy = (delta: number) => {
    const parsed = draft.trim() ? Number.parseInt(draft.trim(), 10) : value;
    const base = Number.isNaN(parsed) ? value : clampValue(parsed);
    const next = clampValue(base + delta);
    setDraft(String(next));
    if (next !== value) {
      onChange(next);
    }
  };

  return (
    <div className={`guest-counter ${className}`.trim()}>
      <label htmlFor={inputId} className="guest-counter__label">
        {label}
      </label>
      <div className="guest-counter__controls" role="group" aria-label={`${label} count`}>
        <button
          type="button"
          className="guest-counter__button"
          aria-label={`Decrease ${guestName}`}
          disabled={value <= min}
          onClick={() => stepBy(-1)}
        >
          −
        </button>
        <input
          id={inputId}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          className="guest-counter__value"
          aria-label={`${label} count`}
          value={draft}
          onChange={handleInputChange}
          onBlur={commitDraft}
          onKeyDown={handleKeyDown}
        />
        <button
          type="button"
          className="guest-counter__button"
          aria-label={`Increase ${guestName}`}
          disabled={value >= max}
          onClick={() => stepBy(1)}
        >
          +
        </button>
      </div>
    </div>
  );
}
