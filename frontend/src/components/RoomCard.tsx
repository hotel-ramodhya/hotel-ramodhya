"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import type { RoomItem } from "@/data/rooms";
import {
  buildRoomDetailHref,
  calculateNights,
  filterTariffsForStayDates,
  formatCurrencyINR,
  resolvePricingBreakdown,
  type AvailabilityQuery,
  type RoomAvailabilityStatus,
} from "@/lib/availability";

interface RoomCardProps {
  room: RoomItem;
  availabilityQuery?: Partial<AvailabilityQuery>;
  availabilityStatus?: RoomAvailabilityStatus;
  availabilityNote?: string;
}

export default function RoomCard({
  room,
  availabilityQuery,
  availabilityStatus,
  availabilityNote,
}: RoomCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const tariffs = filterTariffsForStayDates(
    room.tariffs || [],
    availabilityQuery?.checkIn,
    availabilityQuery?.checkOut
  );
  const defaultTariff = tariffs.find((t) => t.isDefault) || tariffs[0];
  const stayNights =
    availabilityQuery?.checkIn && availabilityQuery?.checkOut
      ? calculateNights(availabilityQuery.checkIn, availabilityQuery.checkOut)
      : 0;
  const pricing = resolvePricingBreakdown(
    room,
    defaultTariff,
    stayNights > 0 ? stayNights : 1,
    1
  );
  const displayNightlyRate = pricing.perNightTotal;

  const queryWithPlan: Partial<AvailabilityQuery> | undefined = defaultTariff
    ? { ...(availabilityQuery || {}), mealPlan: defaultTariff.mealPlanCode }
    : availabilityQuery;

  const detailHref = buildRoomDetailHref(room.slug, queryWithPlan);
  const enquiryHref = buildRoomDetailHref(
    room.slug,
    queryWithPlan,
    "booking-enquiry"
  );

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
    <article className="room-row" data-aos="fade-up">
      <div className="room-row__media">
        {!imgFailed && room.cardImage ? (
          <Image
            src={room.cardImage}
            alt={room.cardImageAlt}
            title={room.cardImageAlt}
            width={860}
            height={540}
            sizes="(max-width: 1024px) 100vw, 55vw"
            className="room-row__img"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="room-row__img-fallback">
            <i className="fas fa-bed fa-2x" aria-hidden="true" />
            <span>{room.name}</span>
          </div>
        )}
        {availabilityStatus === "available" ? (
          <span className="room-row__status room-row__status--available">
            Available for selected dates
          </span>
        ) : availabilityStatus === "enquiry_required" ? (
          <span className="room-row__status">Enquiry available</span>
        ) : null}
      </div>

      <div className="room-row__body">
        <div className="room-row__top">
          <div>
            <h3 className="room-row__title">{room.name}</h3>
            <p className="room-row__meta">
              {room.hotelName} · Ram Path, Ayodhya
            </p>
          </div>
          {displayNightlyRate > 0 ? (
            <div className="room-row__rate">
              <div className="room-row__rate-val">
                {formatCurrencyINR(displayNightlyRate)}
              </div>
              <p className="room-row__rate-label">
                per night · {pricing.taxInclusiveLabel}
                {tariffs.length > 1
                  ? ` (${defaultTariff?.mealPlanCode || "EP"} · ${tariffs.length} plans)`
                  : ""}
              </p>
              {stayNights > 0 ? (
                <p className="room-row__rate-sub">
                  {formatCurrencyINR(pricing.total)} total for {stayNights}{" "}
                  {stayNights === 1 ? "night" : "nights"} (Incl. GST)
                </p>
              ) : (
                <p className="room-row__rate-sub">
                  Base {formatCurrencyINR(pricing.perNightSubtotal)} +{" "}
                  {formatCurrencyINR(pricing.perNightGstAmount)} GST
                </p>
              )}
            </div>
          ) : null}
        </div>

        {occupancyParts.length > 0 || room.bedDetails ? (
          <div className="room-row__specs">
            {occupancyParts.length > 0 ? (
              <span className="room-row__spec">
                <i className="fas fa-user-friends" aria-hidden="true" />
                <span>{occupancyParts.join(", ")}</span>
              </span>
            ) : null}
            {room.bedDetails ? (
              <span className="room-row__spec">
                <i className="fas fa-bed" aria-hidden="true" />
                <span>{room.bedDetails}</span>
              </span>
            ) : null}
          </div>
        ) : null}

        <ul className="room-row__highlights" aria-label="Room highlights">
          {room.highlights.slice(0, 4).map((item) => (
            <li key={item} className="room-row__highlight-item">
              <i className="fas fa-check" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        {tariffs.length > 0 ? (
          <p className="room-row__note">
            Meal plans (Incl. GST):{" "}
            {tariffs
              .map((t) => {
                const planPricing = resolvePricingBreakdown(room, t, 1, 1);
                return `${t.mealPlanCode} (${formatCurrencyINR(planPricing.perNightTotal)}/night)`;
              })
              .join(" · ")}
          </p>
        ) : null}

        {availabilityNote ? (
          <p className="room-row__note">{availabilityNote}</p>
        ) : null}

        <div className="room-row__actions">
          <Link href={detailHref} className="btn btn-primary">
            View room
          </Link>
          <Link href={enquiryHref} className="btn btn-outline-light">
            Send booking enquiry
          </Link>
        </div>
      </div>
    </article>
  );
}
