"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

const INTRO_KEY = "ramodhya-intro-shown";

export default function FirstLoadIntro() {
  const [visible, setVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(INTRO_KEY)) {
        setVisible(false);
        return;
      }
      window.sessionStorage.setItem(INTRO_KEY, "true");
    } catch {
      // Play the intro for this page load when session storage is unavailable.
    }

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reducedMotion) {
      setVisible(false);
      return;
    }

    const timer = window.setTimeout(() => setLeaving(true), 900);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;

  return (
    <div
      className={`first-load-intro${leaving ? " is-leaving" : ""}`}
      role="status"
      aria-live="polite"
      onTransitionEnd={(event) => {
        if (event.target === event.currentTarget && leaving) setVisible(false);
      }}
    >
      <Image
        src="/images/uploads/s_4931/ramodhya-logo-1.webp"
        alt=""
        aria-hidden="true"
        width={160}
        height={160}
        priority
        className="first-load-intro__logo"
      />
    </div>
  );
}
