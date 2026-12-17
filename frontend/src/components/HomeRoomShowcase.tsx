"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import type { RoomItem } from "@/data/rooms";
import {
  filterTariffsForStayDates,
  formatCurrencyINR,
  resolvePricingBreakdown,
} from "@/lib/availability";
import type { PublicSiteSettings } from "@/lib/public-api";

function RoomShowcaseRow({
  room,
  checkInTime,
  checkOutTime,
}: {
  room: RoomItem;
  checkInTime: string;
  checkOutTime: string;
}) {
  const photos =
    room.galleryImages && room.galleryImages.length > 0
      ? room.galleryImages
      : [{ src: room.cardImage, alt: room.cardImageAlt }];

  const [photoIdx, setPhotoIdx] = useState(0);
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});
  const currentPhoto = photos[photoIdx] || photos[0];
  const currentImgFailed = Boolean(currentPhoto && failedSrcs[currentPhoto.src]);

  const tariffs = filterTariffsForStayDates(room.tariffs || []);
  const defaultTariff =
    tariffs.find((t) => t.isDefault) || tariffs[0];
  const pricing = resolvePricingBreakdown(room, defaultTariff, 1, 1);
  const displayNightlyRate = pricing.perNightTotal;

  const occupancyParts: string[] = [];
  if (typeof room.maxAdults === "number") {
    occupancyParts.push(
      `Up to ${room.maxAdults} ${room.maxAdults === 1 ? "adult" : "adults"}`
    );
  }
  if (typeof room.maxChildren === "number" && room.maxChildren > 0) {
    occupancyParts.push(
      `${room.maxChildren} ${room.maxChildren === 1 ? "child" : "children"}`
    );
  }

  return (
    <article className="room-showcase" data-aos="fade-up">
      <div className="room-showcase__gallery">
        <div className="room-showcase__stage">
          {!currentImgFailed && currentPhoto?.src ? (
            <Image
              src={currentPhoto.src}
              alt={currentPhoto.alt || room.name}
              width={880}
              height={550}
              sizes="(max-width: 1024px) 100vw, 55vw"
              className="room-showcase__img"
              onError={() =>
                setFailedSrcs((prev) => ({
                  ...prev,
                  [currentPhoto.src]: true,
                }))
              }
            />
          ) : (
            <div className="room-row__img-fallback">
              <i className="fas fa-bed fa-2x" aria-hidden="true" />
              <span>{room.name}</span>
            </div>
          )}
        </div>

        {photos.length > 1 ? (
          <div className="room-showcase__tabs" role="tablist" aria-label={`${room.name} photos`}>
            {photos.map((photo, idx) => (
              <button
                key={`${photo.src}-${idx}`}
                type="button"
                role="tab"
                aria-selected={idx === photoIdx}
                className={`room-showcase__tab${idx === photoIdx ? " is-active" : ""}`}
                onClick={() => setPhotoIdx(idx)}
              >
                {photo.label?.trim() || `Photo ${idx + 1}`}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="room-showcase__panel">
        <div className="room-showcase__top">
          <div>
            <h3 className="room-showcase__name">{room.name}</h3>
            <p className="room-showcase__loc">{room.hotelName} · Ram Path, Ayodhya</p>
          </div>
          {displayNightlyRate > 0 ? (
            <div className="room-showcase__rate">
              <div className="room-showcase__rate-val">
                {formatCurrencyINR(displayNightlyRate)}
              </div>
              <p className="room-showcase__rate-label">
                per night · {pricing.taxInclusiveLabel}
                {tariffs.length > 1
                  ? ` (${defaultTariff?.mealPlanCode || "EP"} · ${tariffs.length} plans)`
                  : ""}
              </p>
              <p className="room-showcase__rate-sub">
                Base {formatCurrencyINR(pricing.perNightSubtotal)} +{" "}
                {formatCurrencyINR(pricing.perNightGstAmount)} GST
              </p>
            </div>
          ) : null}
        </div>

        <div className="room-showcase__facts">
          <div className="room-showcase__fact">
            <span className="room-showcase__fact-label">Occupancy</span>
            <span className="room-showcase__fact-val">
              {occupancyParts.length > 0 ? occupancyParts.join(", ") : "Up to 3 adults"}
            </span>
          </div>
          <div className="room-showcase__fact">
            <span className="room-showcase__fact-label">Bedding</span>
            <span className="room-showcase__fact-val">
              {room.bedDetails || "Double / King Bed"}
            </span>
          </div>
          <div className="room-showcase__fact">
            <span className="room-showcase__fact-label">Check-in / Out</span>
            <span className="room-showcase__fact-val">
              {checkInTime} / {checkOutTime}
            </span>
          </div>
          <div className="room-showcase__fact">
            <span className="room-showcase__fact-label">Guest Policy</span>
            <span className="room-showcase__fact-val">Govt. photo ID at check-in</span>
          </div>
        </div>

        {room.highlights.length > 0 ? (
          <ul className="room-showcase__highlights" aria-label="Room highlights">
            {room.highlights.slice(0, 4).map((item) => (
              <li key={item}>
                <i className="fas fa-check" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="room-showcase__actions">
          <Link href={`/${room.slug}#booking-enquiry`} className="btn btn-primary">
            Send Booking Enquiry
          </Link>
          <Link href={`/${room.slug}`} className="text-link text-link--light">
            Room details &amp; policies{" "}
            <i className="fas fa-arrow-right" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}

export default function HomeRoomShowcase({
  rooms,
  settings,
}: {
  rooms: RoomItem[];
  settings: PublicSiteSettings;
}) {
  return (
    <section
      className="section section--dark"
      aria-label="Our Accommodation"
    >
      <div className="site-container">
        <div className="section-header section-header--center" data-aos="fade-down">
          <h2 className="section-title">Explore Our Rooms</h2>
          <div className="section-rule" />
          <p className="section-subtitle">
            Air-conditioned accommodations on Ram Path with attached bathrooms,
            complimentary Wi-Fi, and 24-hour reception support.
          </p>
        </div>

        <div className="room-showcase-list">
          {rooms.map((room) => (
            <RoomShowcaseRow
              key={room.slug}
              room={room}
              checkInTime={settings.checkInTime}
              checkOutTime={settings.checkOutTime}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
