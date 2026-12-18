"use client";

import { useEffect, useRef, useState } from "react";

export default function VintageKeyIllustration() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [revealState, setRevealState] = useState<"idle" | "pending" | "revealed">(
    "idle"
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReducedMotion || typeof IntersectionObserver === "undefined") {
      setRevealState("revealed");
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.top <= window.innerHeight * 0.92 && rect.bottom >= 0) {
      setRevealState("pending");
      const frame1 = requestAnimationFrame(() => {
        requestAnimationFrame(() => setRevealState("revealed"));
      });
      return () => cancelAnimationFrame(frame1);
    }

    setRevealState("pending");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealState("revealed");
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const stateClass =
    revealState === "pending"
      ? " is-pending"
      : revealState === "revealed"
        ? " is-revealed"
        : "";

  return (
    <div
      ref={containerRef}
      className={`location-cta-key${stateClass}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 180 180"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="location-cta-key__svg"
      >
        <defs>
          <linearGradient
            id="ramodhyaBrassFill"
            x1="36"
            y1="24"
            x2="146"
            y2="162"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#d0aa65" stopOpacity="0.34" />
            <stop offset="55%" stopColor="#b98e46" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#8f6828" stopOpacity="0.28" />
          </linearGradient>
          <linearGradient
            id="ramodhyaBrassStroke"
            x1="32"
            y1="22"
            x2="148"
            y2="160"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#b98e46" />
            <stop offset="50%" stopColor="#946c2b" />
            <stop offset="100%" stopColor="#7a561e" />
          </linearGradient>
        </defs>

        <g transform="rotate(14 102 92)">
          {/* Small vintage brass hotel key tag */}
          <g>
            <path
              d="M57 68 H79 L87 77 V114 L79 122 H57 L49 114 V77 Z"
              fill="url(#ramodhyaBrassFill)"
              stroke="url(#ramodhyaBrassStroke)"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M59 72 H77 L83 79 V112 L77 118 H59 L53 112 V79 Z"
              stroke="#b98e46"
              strokeOpacity="0.55"
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
            <circle
              cx="68"
              cy="78"
              r="3.2"
              fill="#f3e5c9"
              stroke="url(#ramodhyaBrassStroke)"
              strokeWidth="1.4"
            />
            {/* Subtle hotel tag emblem */}
            <path
              d="M68 89 L73 95 L68 101 L63 95 Z"
              fill="#b98e46"
              fillOpacity="0.24"
              stroke="url(#ramodhyaBrassStroke)"
              strokeWidth="1.15"
            />
            <line
              x1="61"
              y1="108"
              x2="75"
              y2="108"
              stroke="#946c2b"
              strokeOpacity="0.55"
              strokeWidth="1.1"
              strokeLinecap="round"
            />
          </g>

          {/* Split jump ring linking bow and tag */}
          <circle
            cx="86"
            cy="61"
            r="8.5"
            stroke="url(#ramodhyaBrassStroke)"
            strokeWidth="1.6"
          />
          <circle
            cx="86"
            cy="61"
            r="6.2"
            stroke="#d0aa65"
            strokeOpacity="0.55"
            strokeWidth="0.85"
          />

          {/* Vintage ornate brass hotel key */}
          <g>
            {/* Ornate bow */}
            <path
              d="M114 21 C124 21 131 28 131 36 C137 38 140 45 137 52 C135 58 128 62 121 61 C119 64 116 66 114 66 C112 66 109 64 107 61 C100 62 93 58 91 52 C88 45 91 38 97 36 C97 28 104 21 114 21 Z"
              fill="url(#ramodhyaBrassFill)"
              stroke="url(#ramodhyaBrassStroke)"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
            {/* Bow inner cutouts */}
            <circle
              cx="114"
              cy="43.5"
              r="11.5"
              stroke="url(#ramodhyaBrassStroke)"
              strokeWidth="1.3"
            />
            <circle
              cx="114"
              cy="43.5"
              r="6.5"
              fill="#f3e5c9"
              stroke="#b98e46"
              strokeOpacity="0.7"
              strokeWidth="1.1"
            />
            <circle cx="114" cy="28" r="2" fill="#946c2b" fillOpacity="0.45" />
            <circle cx="100" cy="45" r="1.8" fill="#946c2b" fillOpacity="0.45" />
            <circle cx="128" cy="45" r="1.8" fill="#946c2b" fillOpacity="0.45" />

            {/* Turned collar */}
            <rect
              x="106.5"
              y="66"
              width="15"
              height="4.5"
              rx="2"
              fill="url(#ramodhyaBrassFill)"
              stroke="url(#ramodhyaBrassStroke)"
              strokeWidth="1.4"
            />
            <rect
              x="108.5"
              y="70.5"
              width="11"
              height="3.5"
              rx="1.5"
              fill="url(#ramodhyaBrassFill)"
              stroke="url(#ramodhyaBrassStroke)"
              strokeWidth="1.25"
            />

            {/* Cylindrical key shaft */}
            <path
              d="M110.5 74 H117.5 V153 C117.5 156 115.8 158 114 158 C112.2 158 110.5 156 110.5 153 Z"
              fill="url(#ramodhyaBrassFill)"
              stroke="url(#ramodhyaBrassStroke)"
              strokeWidth="1.65"
            />
            <line
              x1="112.8"
              y1="76"
              x2="112.8"
              y2="152"
              stroke="#d0aa65"
              strokeOpacity="0.7"
              strokeWidth="0.9"
            />

            {/* Warded bit teeth */}
            <path
              d="M117.5 129 H137 V135 H129 V139 H134 V144 H126 V149 H138 V153 H117.5 Z"
              fill="url(#ramodhyaBrassFill)"
              stroke="url(#ramodhyaBrassStroke)"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </g>
        </g>
      </svg>
    </div>
  );
}
