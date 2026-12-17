import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import BreadcrumbBanner from "@/components/BreadcrumbBanner";
import HeroSlider from "@/components/HeroSlider";
import BookingEnquiryForm from "@/components/BookingEnquiryForm";
import JsonLd from "@/components/JsonLd";
import { ROOMS } from "@/data/rooms";
import { SITE_URL } from "@/data/site";
import { fetchPublicBootstrap, fetchPublicRoomBySlug } from "@/lib/public-api";
import { calculateNights } from "@/lib/availability";
import {
  absoluteUrl,
  breadcrumbNode,
  buildMetadata,
  hotelNode,
  organizationNode,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

const staticRoom = ROOMS[0];

export const metadata: Metadata = buildMetadata({
  path: `/${staticRoom.slug}`,
  title: staticRoom.seo.title,
  description: staticRoom.seo.description,
  keywords: staticRoom.seo.keywords,
  ogTitle: staticRoom.seo.ogTitle,
  ogDescription: staticRoom.seo.ogDescription,
  ogImage: staticRoom.galleryImages[0]?.src,
});

export default async function PremiumDeluxeRoomPage({
  searchParams,
}: {
  searchParams: Promise<{ checkIn?: string; checkOut?: string }>;
}) {
  const queryParams = await searchParams;
  const queryCheckIn =
    typeof queryParams?.checkIn === "string" ? queryParams.checkIn : undefined;
  const queryCheckOut =
    typeof queryParams?.checkOut === "string" ? queryParams.checkOut : undefined;
  const hasQueryDates = Boolean(
    queryCheckIn &&
    queryCheckOut &&
    calculateNights(queryCheckIn, queryCheckOut) > 0
  );

  const [{ rooms, settings }, liveRoom] = await Promise.all([
    fetchPublicBootstrap(),
    fetchPublicRoomBySlug(
      staticRoom.slug,
      hasQueryDates ? queryCheckIn : undefined,
      hasQueryDates ? queryCheckOut : undefined
    ),
  ]);

  const room =
    liveRoom ||
    rooms.find((r) => r.slug === staticRoom.slug) ||
    null;

  if (!room) {
    notFound();
  }

  const pageUrl = absoluteUrl(`/${room.slug}`);
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${pageUrl}#webpage`,
        url: pageUrl,
        name: room.name,
        isPartOf: { "@id": `${SITE_URL}/#website` },
        about: { "@id": `${SITE_URL}/#hotel` },
        breadcrumb: { "@id": `${pageUrl}#breadcrumb` },
      },
      breadcrumbNode(`/${room.slug}`, [
        { name: "Home", path: "/" },
        { name: "Rooms", path: "/rooms" },
        { name: room.name, path: `/${room.slug}` },
      ]),
      {
        "@type": "HotelRoom",
        "@id": `${pageUrl}#room`,
        name: room.name,
        description: room.description,
        url: pageUrl,
        image: room.galleryImages.map((img) => absoluteUrl(img.src)),
        amenityFeature: room.features.slice(0, 8).map((feat) => ({
          "@type": "LocationFeatureSpecification",
          name: feat,
          value: true,
        })),
        containedInPlace: { "@id": `${SITE_URL}/#hotel` },
      },
      hotelNode(),
      organizationNode(),
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />

      <BreadcrumbBanner
        title={room.name}
        subtitle={room.seo.h2 || "Comfortable stay on Ram Path, Ayodhya"}
      />

      <main id="main-content" className="section section--white">
        <div className="site-container">
          <div style={{ marginBottom: 40 }}>
            <HeroSlider slides={room.galleryImages} showOverlay={false} />

            <div className="room-detail-summary">
              {typeof room.maxAdults === "number" ? (
                <span>
                  <strong>Occupancy:</strong> Up to {room.maxAdults} adults
                  {room.maxChildren ? `, ${room.maxChildren} child(ren)` : ""}
                </span>
              ) : null}
              {room.bedDetails ? (
                <span>
                  <strong>Bedding:</strong> {room.bedDetails}
                </span>
              ) : null}
              <span>
                <strong>Check-in / Out:</strong> {settings.checkInTime} / {settings.checkOutTime}
              </span>
            </div>
          </div>

          <div className="room-detail-layout">
            <div className="room-detail-info">
              <div data-aos="fade-up">
                <h2>{room.name}</h2>
                <p>{room.description}</p>

                <h2>Room features</h2>
                <ul className="features-checklist">
                  {room.features.map((feat) => (
                    <li key={feat}>
                      <i className="fas fa-check-circle" aria-hidden="true" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <div className="prose-card prose-card--soft" style={{ padding: "24px", marginTop: "24px" }}>
                  <h3>Stay policies &amp; timings</h3>
                  <ul>
                    <li>
                      <strong>Standard Check-In:</strong> {settings.checkInTime}
                    </li>
                    <li>
                      <strong>Standard Check-Out:</strong> {settings.checkOutTime}
                    </li>
                    <li>
                      <strong>Identification:</strong> {settings.earlyCheckInPolicy}
                    </li>
                    <li>
                      See our{" "}
                      <Link href="/cancellation-policy">Cancellation Policy</Link> and{" "}
                      <Link href="/terms-and-conditions">Terms of Service</Link>{" "}
                      for full booking guidelines.
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            <aside className="room-detail-sticky" aria-label="Booking enquiry">
              <Suspense
                fallback={
                  <div className="enquiry-card">
                    <p>Loading booking enquiry form...</p>
                  </div>
                }
              >
                <BookingEnquiryForm
                  key={room.slug}
                  defaultRoomSlug={room.slug}
                  lockedRoom={room}
                  rooms={rooms}
                  heading={`Enquire for ${room.name}`}
                  description=""
                  bookingEngineUrl={room.bookingUrl}
                  contactInfo={{
                    name: settings.name,
                    phonePrimary: settings.phonePrimary,
                    email: settings.email,
                    whatsappUrl: settings.whatsappUrl,
                  }}
                />
              </Suspense>
            </aside>
          </div>
        </div>
      </main>
    </>
  );
}
