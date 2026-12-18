"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useAdminStore } from "@/components/AdminStoreProvider";
import { CloseIcon } from "@/components/Icons";
import { RefreshingIndicator, SectionLoader } from "@/components/LoadingState";
import OrderControls from "@/components/OrderControls";
import RowActionsMenu from "@/components/RowActionsMenu";
import { RoomVisibilityBadge } from "@/components/StatusBadge";
import { adminApi } from "@/lib/api-client";
import { formatDisplayDate } from "@/lib/dates";
import type { GoogleReviewItem, GoogleReviewsSettings } from "@/lib/types";

const DEFAULT_MAPS_LISTING_URL = "https://maps.app.goo.gl/4hv3N1WHDKXTx2iW8";

interface ReviewEditorState {
  mode: "create" | "edit";
  reviewId?: string;
}

function renderStars(rating: number): string {
  const clamped = Math.max(1, Math.min(5, Math.round(rating)));
  return "★".repeat(clamped) + "☆".repeat(5 - clamped);
}

export default function GoogleReviewsTab() {
  const { refreshVersion } = useAdminStore();

  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [showOnHome, setShowOnHome] = useState(false);
  const [overallRatingInput, setOverallRatingInput] = useState("4.6");
  const [totalCountInput, setTotalCountInput] = useState("");
  const [mapsListingUrl, setMapsListingUrl] = useState(DEFAULT_MAPS_LISTING_URL);
  const [writeReviewUrl, setWriteReviewUrl] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);

  const [items, setItems] = useState<GoogleReviewItem[]>([]);
  const [editor, setEditor] = useState<ReviewEditorState | null>(null);
  const [reviewerName, setReviewerName] = useState("");
  const [reviewRating, setReviewRating] = useState("5");
  const [reviewText, setReviewText] = useState("");
  const [reviewDate, setReviewDate] = useState("");
  const [reviewPublished, setReviewPublished] = useState(true);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<GoogleReviewItem | null>(
    null
  );

  const applySettings = useCallback((settings: GoogleReviewsSettings) => {
    setShowOnHome(Boolean(settings.showOnHome));
    setOverallRatingInput(
      Number.isFinite(settings.overallRating)
        ? settings.overallRating.toFixed(1)
        : "4.6"
    );
    setTotalCountInput(
      settings.totalReviewCount !== null &&
        settings.totalReviewCount !== undefined
        ? String(settings.totalReviewCount)
        : ""
    );
    setMapsListingUrl(settings.mapsListingUrl || DEFAULT_MAPS_LISTING_URL);
    setWriteReviewUrl(settings.writeReviewUrl || "");
  }, []);

  const loadData = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await adminApi.getGoogleReviews();
      applySettings(res.settings);
      setItems(res.items);
      setHasLoaded(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load Google Reviews settings."
      );
    } finally {
      setLoading(false);
    }
  }, [applySettings]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshVersion]);

  useEffect(() => {
    if (!editor) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submittingReview) setEditor(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [editor, submittingReview]);

  const handleSaveDisplaySettings = async (e: FormEvent) => {
    e.preventDefault();
    if (savingSettings) return;
    setError(null);
    setFeedback(null);

    const parsedRating = Number(overallRatingInput.trim());
    if (
      !Number.isFinite(parsedRating) ||
      parsedRating < 1 ||
      parsedRating > 5 ||
      Math.abs(parsedRating * 10 - Math.round(parsedRating * 10)) > 1e-6
    ) {
      setError(
        "Overall Google rating must be between 1.0 and 5.0 with at most one decimal place."
      );
      return;
    }

    const trimmedCount = totalCountInput.trim();
    let totalReviewCount: number | null = null;
    if (trimmedCount !== "") {
      const parsedCount = Number(trimmedCount);
      if (!Number.isInteger(parsedCount) || parsedCount < 0) {
        setError(
          "Total Google review count must be a non-negative whole number."
        );
        return;
      }
      totalReviewCount = parsedCount;
    }

    const trimmedMapsUrl =
      mapsListingUrl.trim() || DEFAULT_MAPS_LISTING_URL;

    setSavingSettings(true);
    try {
      const res = await adminApi.updateGoogleReviewsSettings({
        showOnHome,
        overallRating: Math.round(parsedRating * 10) / 10,
        totalReviewCount,
        mapsListingUrl: trimmedMapsUrl,
        writeReviewUrl: writeReviewUrl.trim(),
      });
      applySettings(res.settings);
      setFeedback("Google Reviews display settings saved.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save Google Reviews settings."
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const openCreate = () => {
    setEditor({ mode: "create" });
    setReviewerName("");
    setReviewRating("5");
    setReviewText("");
    setReviewDate("");
    setReviewPublished(true);
    setModalError(null);
  };

  const openEdit = (item: GoogleReviewItem) => {
    setEditor({ mode: "edit", reviewId: item.id });
    setReviewerName(item.reviewerName);
    setReviewRating(String(item.rating));
    setReviewText(item.reviewText);
    setReviewDate(item.reviewDate || "");
    setReviewPublished(item.isPublished);
    setModalError(null);
  };

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingReview) return;
    setModalError(null);

    if (!reviewerName.trim()) {
      setModalError("Reviewer display name is required.");
      return;
    }
    const parsedRating = Number(reviewRating);
    if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      setModalError("Star rating must be a whole number from 1 to 5.");
      return;
    }
    if (!reviewText.trim()) {
      setModalError("Review text is required.");
      return;
    }

    setSubmittingReview(true);
    try {
      const payload = {
        reviewerName: reviewerName.trim(),
        rating: parsedRating,
        reviewText: reviewText.trim(),
        reviewDate: reviewDate.trim(),
        isPublished: reviewPublished,
      };
      if (editor?.mode === "create") {
        const res = await adminApi.createGoogleReview(payload);
        setFeedback(`Added review from "${res.review.reviewerName}".`);
      } else if (editor?.mode === "edit" && editor.reviewId) {
        const res = await adminApi.updateGoogleReview(editor.reviewId, payload);
        setFeedback(`Updated review from "${res.review.reviewerName}".`);
      }
      setEditor(null);
      await loadData();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Could not save review."
      );
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    const reordered = [...items];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    setItems(reordered);
    setError(null);

    try {
      const res = await adminApi.reorderGoogleReviews(
        reordered.map((item) => item.id)
      );
      setItems(res.items);
      setFeedback("Updated Google reviews display order.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to reorder reviews."
      );
      await loadData();
    }
  };

  const handleToggleVisibility = async (item: GoogleReviewItem) => {
    setError(null);
    setFeedback(null);
    try {
      const res = await adminApi.toggleGoogleReviewVisibility(item.id);
      setFeedback(
        res.review.isPublished
          ? `Published review from "${res.review.reviewerName}".`
          : `Hid review from "${res.review.reviewerName}".`
      );
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update review status."
      );
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete || submittingReview) return;
    setSubmittingReview(true);
    setError(null);
    try {
      await adminApi.deleteGoogleReview(confirmDelete.id);
      setFeedback(`Deleted review from "${confirmDelete.reviewerName}".`);
      setConfirmDelete(null);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete review."
      );
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading && !hasLoaded) {
    return (
      <div className="panel">
        <SectionLoader label="Loading Google Reviews settings..." rows={4} />
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {error ? (
        <div className="alert alert--error" role="alert">
          {error}
        </div>
      ) : null}

      {feedback ? (
        <div className="alert alert--success" role="status">
          {feedback}
        </div>
      ) : null}

      <section className="panel" aria-labelledby="gr-settings-heading">
        <div className="panel__head">
          <div>
            <h2 id="gr-settings-heading" className="panel__title">
              Google Reviews Display Settings
            </h2>
          </div>
          {loading && hasLoaded ? (
            <RefreshingIndicator label="Refreshing Google Reviews" />
          ) : null}
        </div>

        <form onSubmit={handleSaveDisplaySettings} noValidate>
          <div className="panel__body settings-grid">
            <div className="field" style={{ gridColumn: "1 / -1" }}>
              <label
                htmlFor="gr-show-on-home"
                className="google-reviews-toggle"
              >
                <input
                  id="gr-show-on-home"
                  type="checkbox"
                  checked={showOnHome}
                  onChange={(e) => setShowOnHome(e.target.checked)}
                />
                <span>Show reviews section on homepage</span>
              </label>
            </div>

            <div className="field">
              <label htmlFor="gr-overall-rating" className="field__label">
                Google rating (1.0 – 5.0) *
              </label>
              <input
                id="gr-overall-rating"
                type="number"
                min="1"
                max="5"
                step="0.1"
                className="input"
                value={overallRatingInput}
                onChange={(e) => setOverallRatingInput(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="gr-total-count" className="field__label">
                Total Google review count (optional)
              </label>
              <input
                id="gr-total-count"
                type="number"
                min="0"
                step="1"
                placeholder="e.g. 148"
                className="input"
                value={totalCountInput}
                onChange={(e) => setTotalCountInput(e.target.value)}
              />
            </div>

            <div className="field" style={{ gridColumn: "1 / -1" }}>
              <label htmlFor="gr-maps-url" className="field__label">
                Google Maps listing URL *
              </label>
              <input
                id="gr-maps-url"
                type="url"
                className="input"
                value={mapsListingUrl}
                onChange={(e) => setMapsListingUrl(e.target.value)}
                placeholder={DEFAULT_MAPS_LISTING_URL}
                required
              />
            </div>

            <div className="field" style={{ gridColumn: "1 / -1" }}>
              <label htmlFor="gr-write-url" className="field__label">
                Write a Google review URL (optional)
              </label>
              <input
                id="gr-write-url"
                type="url"
                className="input"
                value={writeReviewUrl}
                onChange={(e) => setWriteReviewUrl(e.target.value)}
                placeholder="https://g.page/r/..."
              />
            </div>

            <div
              style={{
                gridColumn: "1 / -1",
                display: "flex",
                justifyContent: "flex-end",
              }}
            >
              <button
                type="submit"
                className="btn btn-primary"
                disabled={savingSettings}
              >
                {savingSettings ? "Saving..." : "Save Display Settings"}
              </button>
            </div>
          </div>
        </form>
      </section>

      <section className="panel" aria-labelledby="gr-list-heading">
        <div className="panel__head">
          <div>
            <h2 id="gr-list-heading" className="panel__title">
              Selected Google Reviews ({items.length})
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={openCreate}
          >
            Add Review
          </button>
        </div>

        {items.length === 0 ? (
          <div className="panel__body">
            <p className="cell-secondary">
              No reviews saved yet. Click &ldquo;Add Review&rdquo; to enter a
              guest review from your Google listing.
            </p>
          </div>
        ) : (
          <>
            <div className="table-wrap desktop-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Reviewer</th>
                    <th>Rating</th>
                    <th>Review</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, idx) => (
                    <tr key={item.id}>
                      <td>
                        <OrderControls
                          position={idx + 1}
                          count={items.length}
                          label={`review from ${item.reviewerName}`}
                          onMove={(dir) => void handleMove(idx, dir)}
                        />
                      </td>
                      <td>
                        <div className="cell-primary">{item.reviewerName}</div>
                      </td>
                      <td>
                        <span
                          className="google-review-stars"
                          aria-label={`${item.rating} out of 5 stars`}
                        >
                          {renderStars(item.rating)}
                        </span>
                      </td>
                      <td style={{ maxWidth: 380 }}>
                        <p className="google-review-excerpt">
                          {item.reviewText}
                        </p>
                      </td>
                      <td>
                        {item.reviewDate
                          ? formatDisplayDate(item.reviewDate)
                          : "—"}
                      </td>
                      <td>
                        <RoomVisibilityBadge isPublished={item.isPublished} />
                      </td>
                      <td>
                        <RowActionsMenu
                          label={`review from ${item.reviewerName}`}
                          items={[
                            {
                              label: "Edit",
                              onSelect: () => openEdit(item),
                            },
                            {
                              label: item.isPublished ? "Hide" : "Publish",
                              onSelect: () => void handleToggleVisibility(item),
                            },
                            {
                              label: "Delete",
                              destructive: true,
                              onSelect: () => setConfirmDelete(item),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mobile-card-list" style={{ padding: 14 }}>
              {items.map((item, idx) => (
                <article key={item.id} className="mobile-card">
                  <div className="mobile-card__head">
                    <div>
                      <div className="cell-primary">{item.reviewerName}</div>
                      <div className="google-review-stars">
                        {renderStars(item.rating)}
                      </div>
                    </div>
                    <RoomVisibilityBadge isPublished={item.isPublished} />
                  </div>
                  <p className="google-review-excerpt">{item.reviewText}</p>
                  {item.reviewDate ? (
                    <div className="cell-secondary">
                      {formatDisplayDate(item.reviewDate)}
                    </div>
                  ) : null}
                  <div className="mobile-card__foot">
                    <OrderControls
                      position={idx + 1}
                      count={items.length}
                      label={`review from ${item.reviewerName}`}
                      onMove={(dir) => void handleMove(idx, dir)}
                    />
                    <RowActionsMenu
                      label={`review from ${item.reviewerName}`}
                      items={[
                        {
                          label: "Edit",
                          onSelect: () => openEdit(item),
                        },
                        {
                          label: item.isPublished ? "Hide" : "Publish",
                          onSelect: () => void handleToggleVisibility(item),
                        },
                        {
                          label: "Delete",
                          destructive: true,
                          onSelect: () => setConfirmDelete(item),
                        },
                      ]}
                    />
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>

      {editor ? (
        <div className="modal-backdrop" role="presentation">
          <div
            className="modal-dialog modal-dialog--sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-editor-title"
          >
            <div className="modal-head">
              <h2 id="review-editor-title" className="modal-head__title">
                {editor.mode === "create"
                  ? "Add Google Review"
                  : "Edit Google Review"}
              </h2>
              <button
                type="button"
                className="modal-close-btn"
                aria-label="Close review editor"
                disabled={submittingReview}
                onClick={() => setEditor(null)}
              >
                <CloseIcon />
              </button>
            </div>

            <form onSubmit={handleSubmitReview} noValidate>
              <div
                className="modal-body"
                style={{ display: "flex", flexDirection: "column", gap: 14 }}
              >
                {modalError ? (
                  <div className="alert alert--error" role="alert">
                    {modalError}
                  </div>
                ) : null}

                <div className="field">
                  <label htmlFor="gr-rev-name" className="field__label">
                    Reviewer display name *
                  </label>
                  <input
                    id="gr-rev-name"
                    type="text"
                    className="input"
                    value={reviewerName}
                    onChange={(e) => setReviewerName(e.target.value)}
                    placeholder="e.g. Rajesh Verma"
                    required
                  />
                </div>

                <div className="settings-grid">
                  <div className="field">
                    <label htmlFor="gr-rev-rating" className="field__label">
                      Star rating *
                    </label>
                    <select
                      id="gr-rev-rating"
                      className="select"
                      value={reviewRating}
                      onChange={(e) => setReviewRating(e.target.value)}
                    >
                      <option value="5">5 Stars (★★★★★)</option>
                      <option value="4">4 Stars (★★★★☆)</option>
                      <option value="3">3 Stars (★★★☆☆)</option>
                      <option value="2">2 Stars (★★☆☆☆)</option>
                      <option value="1">1 Star (★☆☆☆☆)</option>
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor="gr-rev-date" className="field__label">
                      Review date (optional)
                    </label>
                    <input
                      id="gr-rev-date"
                      type="date"
                      className="input"
                      value={reviewDate}
                      onChange={(e) => setReviewDate(e.target.value)}
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="gr-rev-text" className="field__label">
                    Review text *
                  </label>
                  <textarea
                    id="gr-rev-text"
                    className="textarea"
                    rows={4}
                    value={reviewText}
                    onChange={(e) => setReviewText(e.target.value)}
                    placeholder="Copy the guest's review text from your Google listing..."
                    required
                  />
                </div>

                <label className="google-reviews-toggle">
                  <input
                    type="checkbox"
                    checked={reviewPublished}
                    onChange={(e) => setReviewPublished(e.target.checked)}
                  />
                  <span>Publish on guest homepage</span>
                </label>
              </div>

              <div className="modal-foot">
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={submittingReview}
                  onClick={() => setEditor(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submittingReview}
                >
                  {submittingReview
                    ? "Saving..."
                    : editor.mode === "create"
                      ? "Add Review"
                      : "Save Review"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {confirmDelete ? (
        <div className="modal-backdrop" role="presentation">
          <div
            className="modal-dialog modal-dialog--sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-delete-title"
          >
            <div className="modal-head">
              <h2 id="review-delete-title" className="modal-head__title">
                Delete Google Review
              </h2>
              <button
                type="button"
                className="modal-close-btn"
                aria-label="Cancel delete"
                disabled={submittingReview}
                onClick={() => setConfirmDelete(null)}
              >
                <CloseIcon />
              </button>
            </div>
            <div className="modal-body">
              <p>
                Remove the saved review from{" "}
                <strong>{confirmDelete.reviewerName}</strong>? This action
                cannot be undone.
              </p>
            </div>
            <div className="modal-foot">
              <button
                type="button"
                className="btn btn-outline"
                disabled={submittingReview}
                onClick={() => setConfirmDelete(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={submittingReview}
                onClick={() => void handleDelete()}
              >
                {submittingReview ? "Deleting..." : "Delete Review"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
