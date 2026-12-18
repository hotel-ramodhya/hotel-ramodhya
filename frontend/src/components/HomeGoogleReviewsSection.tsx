"use client";

import { useState } from "react";
import type { PublicGoogleReviewsData } from "@/lib/public-api";
import { formatReadableDate } from "@/lib/availability";

const INITIAL_VISIBLE_COUNT = 4;

function StarRow({
  rating,
  size = "md",
}: {
  rating: number;
  size?: "md" | "lg";
}) {
  const fullStars = Math.floor(rating);
  const hasHalf = rating - fullStars >= 0.4;

  return (
    <span
      className={`home-reviews-stars home-reviews-stars--${size}`}
      aria-label={`${rating} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        if (star <= fullStars) {
          return <i key={star} className="fas fa-star" aria-hidden="true" />;
        }
        if (star === fullStars + 1 && hasHalf) {
          return (
            <i key={star} className="fas fa-star-half-alt" aria-hidden="true" />
          );
        }
        return <i key={star} className="far fa-star" aria-hidden="true" />;
      })}
    </span>
  );
}

export default function HomeGoogleReviewsSection({
  googleReviews,
}: {
  googleReviews: PublicGoogleReviewsData;
}) {
  const [showAll, setShowAll] = useState(false);

  if (!googleReviews.showOnHome) {
    return null;
  }

  const publishedReviews = googleReviews.reviews || [];
  const visibleReviews = showAll
    ? publishedReviews
    : publishedReviews.slice(0, INITIAL_VISIBLE_COUNT);
  const hasMore = publishedReviews.length > INITIAL_VISIBLE_COUNT;

  return (
    <section
      className="section section--white home-reviews-section"
      aria-label="Guest reviews"
    >
      <div className="site-container">
        <div className="home-reviews-summary">
          <div className="home-reviews-summary__main">
            <h2 className="section-title">Guest reviews</h2>
            <div className="section-rule" />

            <div className="home-reviews-rating">
              <StarRow rating={googleReviews.overallRating} size="lg" />
              <span className="home-reviews-rating__value">
                {googleReviews.overallRating.toFixed(1)} / 5
              </span>
            </div>

            {typeof googleReviews.totalReviewCount === "number" ? (
              <p className="home-reviews-summary__count">
                Based on{" "}
                {googleReviews.totalReviewCount.toLocaleString("en-IN")} Google{" "}
                {googleReviews.totalReviewCount === 1 ? "review" : "reviews"}
              </p>
            ) : null}
          </div>

          <div className="home-reviews-actions">
            {googleReviews.writeReviewUrl ? (
              <a
                href={googleReviews.writeReviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
              >
                Write a Google review{" "}
                <i className="fas fa-external-link-alt" aria-hidden="true" />
              </a>
            ) : null}

            {googleReviews.mapsListingUrl ? (
              <a
                href={googleReviews.mapsListingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-outline"
              >
                View on Google Maps{" "}
                <i className="fas fa-external-link-alt" aria-hidden="true" />
              </a>
            ) : null}
          </div>
        </div>

        {publishedReviews.length > 0 ? (
          <>
            <p className="home-reviews-label">Selected Google reviews</p>

            <div className="home-reviews-grid">
              {visibleReviews.map((review) => (
                <article key={review.id} className="home-review-card">
                  <div className="home-review-card__top">
                    <div>
                      <h3 className="home-review-card__author">
                        {review.reviewerName}
                      </h3>
                      {review.reviewDate ? (
                        <p className="home-review-card__date">
                          {formatReadableDate(review.reviewDate)}
                        </p>
                      ) : null}
                    </div>
                    <StarRow rating={review.rating} size="md" />
                  </div>

                  <p className="home-review-card__text">{review.reviewText}</p>
                </article>
              ))}
            </div>

            {hasMore ? (
              <div className="home-reviews-more">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setShowAll((prev) => !prev)}
                >
                  {showAll ? "Show fewer" : "Show more"}
                </button>
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  );
}
