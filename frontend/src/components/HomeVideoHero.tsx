"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

const HERO_VIDEO_SRC = "/videos/ramodhya.webm";
const HERO_POSTER_SRC = "/images/ramodhya-hero-poster.jpg";

export default function HomeVideoHero() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const applyMotionPreference = (reduced: boolean) => {
      setPrefersReducedMotion(reduced);
      const video = videoRef.current;
      if (!video) return;
      if (reduced) {
        video.pause();
        setIsPlaying(false);
      } else if (!userPaused) {
        video
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      }
    };

    applyMotionPreference(mq.matches);

    const onChange = (event: MediaQueryListEvent) => {
      applyMotionPreference(event.matches);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [userPaused]);

  const handleTogglePlayback = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      setUserPaused(false);
      video
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      setUserPaused(true);
      video.pause();
      setIsPlaying(false);
    }
  };

  return (
    <section className="hero-video" aria-label="Welcome to Hotel Ramodhya">
      {/* Subtle still backdrop from the footage fills wide viewports harmoniously */}
      <div
        className="hero-video__ambient"
        aria-hidden="true"
        style={{ backgroundImage: `url(${HERO_POSTER_SRC})` }}
      />

      <div className="site-container hero-video__grid">
        <div className="hero-video__copy">
          <h1 className="hero-editorial__title">
            <span className="hero-editorial__title-line">
              A comfortable stay
            </span>{" "}
            <span className="hero-editorial__title-line">
              on Ram Path, Ayodhya
            </span>
          </h1>
          <p className="hero-editorial__desc">
            Rest well, just moments from Ayodhya&apos;s sacred landmarks.
          </p>

          <div className="hero-editorial__actions">
            <a href="#check-availability" className="btn btn-primary">
              Check availability
            </a>
            <Link href="/attractions" className="text-link text-link--light">
              Explore Ayodhya{" "}
              <i className="fas fa-arrow-right" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="hero-video__media-col">
          <div
            className="hero-video__panel-bg"
            aria-hidden="true"
            style={{ backgroundImage: `url(${HERO_POSTER_SRC})` }}
          />
          <div className="hero-video__frame">
            <video
              ref={videoRef}
              className="hero-video__el"
              src={HERO_VIDEO_SRC}
              poster={HERO_POSTER_SRC}
              muted
              playsInline
              loop
              preload="metadata"
              autoPlay={!prefersReducedMotion}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              aria-label="Hotel Ramodhya entrance and property tour video"
            />
            <div className="hero-video__scrim" aria-hidden="true" />
            <button
              type="button"
              className="hero-video__toggle"
              onClick={handleTogglePlayback}
              aria-label={
                isPlaying ? "Pause background video" : "Play background video"
              }
              aria-pressed={!isPlaying}
              title={isPlaying ? "Pause video" : "Play video"}
            >
              <i
                className={`fas ${isPlaying ? "fa-pause" : "fa-play"}`}
                aria-hidden="true"
              />
              <span>{isPlaying ? "Pause" : "Play"}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
