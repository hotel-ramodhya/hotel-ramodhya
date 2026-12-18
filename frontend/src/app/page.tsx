import type { Metadata } from "next";
import HomeVideoHero from "@/components/HomeVideoHero";
import AvailabilityBar from "@/components/AvailabilityBar";
import HomeAboutShowcase from "@/components/HomeAboutShowcase";
import HomeRoomShowcase from "@/components/HomeRoomShowcase";
import HomeHighlightsSection from "@/components/HomeHighlightsSection";
import GallerySlider from "@/components/GallerySlider";
import LocationContactSection from "@/components/LocationContactSection";
import HowToReachSection from "@/components/HowToReachSection";
import HomeGoogleReviewsSection from "@/components/HomeGoogleReviewsSection";
import HomeFaqSection from "@/components/HomeFaqSection";
import JsonLd from "@/components/JsonLd";
import { FAQS } from "@/data/faqs";
import { SITE_URL } from "@/data/site";
import { fetchPublicAmenities, fetchPublicBootstrap } from "@/lib/public-api";
import {
  absoluteUrl,
  breadcrumbNode,
  buildMetadata,
  hotelNode,
  organizationNode,
  websiteNode,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildMetadata({
  path: "/",
  title: "Hotel Ramodhya | Comfortable Hotel on Ram Path, Ayodhya",
  description:
    "Stay at Hotel Ramodhya in Jalpa Colony, Ram Path, Ayodhya. Clean air-conditioned rooms, modern amenities, and convenient access to Shri Ram Mandir and major landmarks.",
  keywords:
    "Hotel Ramodhya Ayodhya, hotel on Ram Path Ayodhya, stay near Shri Ram Mandir, family hotel Ayodhya, Premium Deluxe Room Ram Path",
  ogTitle: "Hotel Ramodhya | Comfortable Stay on Ram Path, Ayodhya",
  ogDescription:
    "Discover comfortable rooms, modern amenities, and warm hospitality at Hotel Ramodhya on Ram Path, Ayodhya.",
});

export default async function HomePage() {
  const [{ rooms, attractions, settings, googleReviews }, amenitiesResult] =
    await Promise.all([
      fetchPublicBootstrap(),
      fetchPublicAmenities(),
    ]);
  const homeAttractionsFiltered = attractions.filter((a) => a.showOnHome);
  const homeAttractions =
    homeAttractionsFiltered.length > 0
      ? homeAttractionsFiltered
      : attractions.slice(0, 4);
  const homeFaqs = FAQS.slice(0, 4);
  const hotelOrigin = `${settings.name}, ${settings.geo.latitude}, ${settings.geo.longitude}`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        ...hotelNode(),
        brand: { "@id": `${SITE_URL}/#organization` },
        mainEntityOfPage: { "@id": `${SITE_URL}/#webpage` },
      },
      organizationNode(),
      websiteNode(),
      {
        "@type": "WebPage",
        "@id": `${SITE_URL}/#webpage`,
        url: SITE_URL,
        name: settings.name,
        inLanguage: "en",
        isPartOf: { "@id": `${SITE_URL}/#website` },
        about: { "@id": `${SITE_URL}/#hotel` },
        primaryImageOfPage: {
          "@type": "ImageObject",
          url: absoluteUrl(settings.ogImage),
        },
        potentialAction: {
          "@type": "ReserveAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${SITE_URL}/rooms`,
          },
          result: {
            "@type": "LodgingReservation",
            name: "Room Booking",
          },
        },
      },
      breadcrumbNode("/", [{ name: "Home", path: "/" }]),
    ],
  };

  return (
    <>
      <JsonLd data={jsonLd} />

      <main id="main-content">
        {/* 1. Full-height Vertical Video Hero */}
        <HomeVideoHero />

        {/* 2. Warm Bronze Availability Search Band */}
        <AvailabilityBar id="check-availability" />

        {/* 3. Soft Gold About Showcase */}
        <HomeAboutShowcase settings={settings} />

        {/* 4. Dark Bronze Room Showcase */}
        <HomeRoomShowcase rooms={rooms} settings={settings} />

        {/* 5. White Facilities & Nearby Landmarks */}
        <HomeHighlightsSection
          amenities={amenitiesResult.homeAmenities}
          amenitiesOk={amenitiesResult.ok}
          amenitiesError={amenitiesResult.error}
          attractions={homeAttractions}
          hotelOrigin={hotelOrigin}
        />

        {/* 6. Soft Gold Property Gallery */}
        <GallerySlider
          images={settings.homeGallery}
          heading="Property Gallery"
          description="Explore real photos of our exterior, reception lobby, and guest rooms."
          variant="warm"
          headingAs="h2"
          showViewAllLink
        />

        {/* 7. White Contact & Room Enquiry CTA */}
        <LocationContactSection settings={settings} variant="white" />

        <HowToReachSection
          address={settings.address}
          hotelName={settings.name}
        />

        {/* 8. Guest Google Reviews */}
        <HomeGoogleReviewsSection googleReviews={googleReviews} />

        {/* 9. Warm Ivory Frequently Asked Questions */}
        <HomeFaqSection faqs={homeFaqs} photo={settings.homeGallery[0]} />
      </main>
    </>
  );
}
