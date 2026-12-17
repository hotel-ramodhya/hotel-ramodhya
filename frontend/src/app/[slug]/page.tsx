import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Image from "next/image";
import BreadcrumbBanner from "@/components/BreadcrumbBanner";
import HeroSlider from "@/components/HeroSlider";
import BookingEnquiryForm from "@/components/BookingEnquiryForm";
import JsonLd from "@/components/JsonLd";
import { BLOG_ARTICLES } from "@/data/blogs";
import { SITE_CONFIG, SITE_URL } from "@/data/site";
import { fetchPublicBootstrap, fetchPublicRoomBySlug } from "@/lib/public-api";
import { calculateNights } from "@/lib/availability";
import {
  absoluteUrl,
  breadcrumbNode,
  buildMetadata,
  hotelNode,
  organizationNode,
  websiteNode,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return BLOG_ARTICLES.map((article) => ({
    slug: article.slug,
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = BLOG_ARTICLES.find((a) => a.slug === slug);
  if (article) {
    return buildMetadata({
      path: `/${article.slug}`,
      title: article.seo.title,
      description: article.seo.description,
      keywords: article.seo.keywords,
      ogTitle: article.seo.ogTitle,
      ogDescription: article.seo.ogDescription,
      ogType: "article",
      ogImage: article.featuredImage,
    });
  }

  const room = await fetchPublicRoomBySlug(slug);
  if (room) {
    const seoMatchesRoom =
      room.seo.h1?.trim().toLowerCase() === room.name.trim().toLowerCase();
    return buildMetadata({
      path: `/${room.slug}`,
      title:
        (seoMatchesRoom ? room.seo.title : "") ||
        `${room.name} on Ram Path, Ayodhya | ${SITE_CONFIG.name}`,
      description: room.seo.description || room.shortSummary,
      keywords: room.seo.keywords,
      ogTitle:
        (seoMatchesRoom ? room.seo.ogTitle : "") ||
        `${room.name} | ${SITE_CONFIG.name}`,
      ogDescription: room.seo.ogDescription || room.shortSummary,
      ogImage: room.galleryImages[0]?.src,
    });
  }

  return {};
}

export default async function DynamicSlugPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ checkIn?: string; checkOut?: string }>;
}) {
  const [{ slug }, queryParams] = await Promise.all([params, searchParams]);
  const queryCheckIn =
    typeof queryParams?.checkIn === "string" ? queryParams.checkIn : undefined;
  const queryCheckOut =
    typeof queryParams?.checkOut === "string" ? queryParams.checkOut : undefined;
  const article = BLOG_ARTICLES.find((a) => a.slug === slug);

  if (article) {
    const pageUrl = absoluteUrl(`/${article.slug}`);
    const jsonLd = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebPage",
          "@id": `${pageUrl}#webpage`,
          url: pageUrl,
          name: article.cardTitle,
          isPartOf: { "@id": `${SITE_URL}/#website` },
          about: { "@id": `${SITE_URL}/#hotel` },
          breadcrumb: { "@id": `${pageUrl}#breadcrumb` },
        },
        breadcrumbNode(`/${article.slug}`, [
          { name: "Home", path: "/" },
          { name: "Blogs", path: "/blogs" },
          { name: article.cardTitle, path: `/${article.slug}` },
        ]),
        {
          "@type": "BlogPosting",
          "@id": `${pageUrl}#article`,
          headline: article.cardTitle,
          description: article.seo.description,
          image: absoluteUrl(article.featuredImage),
          datePublished: article.datePublished,
          dateModified: article.datePublished,
          author: {
            "@type": "Organization",
            name: SITE_CONFIG.name,
          },
          publisher: { "@id": `${SITE_URL}/#organization` },
          mainEntityOfPage: { "@id": `${pageUrl}#webpage` },
        },
        hotelNode(),
        organizationNode(),
        websiteNode(),
      ],
    };

    return (
      <>
        <JsonLd data={jsonLd} />

        <BreadcrumbBanner
          title={article.seo.h1}
          subtitle={article.seo.h2}
        />

        <main id="main-content" className="section section--white">
          <div className="site-container prose-container">
            <article className="prose-card" data-aos="fade-up">
              <Image
                src={article.featuredImage}
                alt={article.featuredImageAlt}
                title={article.featuredImageAlt}
                className="article-featured-img"
                width={1260}
                height={700}
                sizes="(max-width: 767px) 100vw, 880px"
                priority
              />

              <div dangerouslySetInnerHTML={{ __html: article.contentHtml }} />

              <div
                style={{
                  marginTop: "32px",
                  paddingTop: "24px",
                  borderTop: "1px solid var(--border)",
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "12px",
                }}
              >
                <Link
                  href="/rooms"
                  className="btn btn-primary"
                >
                  Check Availability
                </Link>
                <Link
                  href="/blogs"
                  className="btn btn-outline"
                >
                  Back to All Articles
                </Link>
              </div>
            </article>
          </div>
        </main>
      </>
    );
  }

  const hasQueryDates = Boolean(
    queryCheckIn &&
    queryCheckOut &&
    calculateNights(queryCheckIn, queryCheckOut) > 0
  );

  const [room, { rooms, settings }] = await Promise.all([
    fetchPublicRoomBySlug(
      slug,
      hasQueryDates ? queryCheckIn : undefined,
      hasQueryDates ? queryCheckOut : undefined
    ),
    fetchPublicBootstrap(),
  ]);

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

                {room.features.length > 0 ? (
                  <>
                    <h2>Room features</h2>
                    <ul className="features-checklist">
                      {room.features.map((feat) => (
                        <li key={feat}>
                          <i
                            className="fas fa-check-circle"
                            aria-hidden="true"
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}

                <div
                  className="prose-card prose-card--soft"
                  style={{ padding: "24px", marginTop: "24px" }}
                >
                  <h3>Stay Policies &amp; Timings</h3>
                  <ul>
                    <li>
                      <strong>Standard Check-In:</strong> {settings.checkInTime}
                    </li>
                    <li>
                      <strong>Standard Check-Out:</strong>{" "}
                      {settings.checkOutTime}
                    </li>
                    <li>
                      <strong>Identification:</strong>{" "}
                      {settings.earlyCheckInPolicy}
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
