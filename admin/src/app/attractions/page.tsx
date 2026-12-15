"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useAdminStore } from "@/components/AdminStoreProvider";
import { CloseIcon } from "@/components/Icons";
import { SingleImageUploadField } from "@/components/ImageUploadField";
import { RefreshingIndicator, SectionLoader } from "@/components/LoadingState";
import OrderControls from "@/components/OrderControls";
import RowActionsMenu from "@/components/RowActionsMenu";
import { RoomVisibilityBadge } from "@/components/StatusBadge";
import { adminApi } from "@/lib/api-client";
import type { AttractionItem, MediaRef } from "@/lib/types";

interface AttractionEditorState {
  mode: "create" | "edit";
  attractionId?: string;
}

function buildDirectionsPreviewUrl(item: {
  title: string;
  placeName: string;
  mapDestination: string;
}): string {
  const dest = item.mapDestination || item.placeName || item.title;
  const qs = new URLSearchParams({
    api: "1",
    origin: "Hotel Ramodhya, 26.7747737, 82.1804063",
    destination: dest,
  });
  return `https://www.google.com/maps/dir/?${qs.toString()}`;
}

export default function AttractionsPage() {
  const { refreshVersion } = useAdminStore();

  const [items, setItems] = useState<AttractionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [editor, setEditor] = useState<AttractionEditorState | null>(null);
  const [title, setTitle] = useState("");
  const [placeName, setPlaceName] = useState("");
  const [mapDestination, setMapDestination] = useState("");
  const [mapUrl, setMapUrl] = useState("");
  const [roadDistanceInput, setRoadDistanceInput] = useState("");
  const [subtitle, setSubtitle] = useState("Ram Path, Ayodhya");
  const [image, setImage] = useState<MediaRef | null>(null);
  const [isPublished, setIsPublished] = useState(true);
  const [showOnHome, setShowOnHome] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState<AttractionItem | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const pendingPublicIdsRef = useRef<Set<string>>(new Set());

  const loadAttractions = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await adminApi.listAttractions();
      setItems(res.items);
      setHasLoaded(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load attractions."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAttractions();
  }, [loadAttractions, refreshVersion]);

  const cleanupPendingUploads = useCallback(async (keepPublicIds?: Set<string>) => {
    const ids = Array.from(pendingPublicIdsRef.current).filter(
      (id) => !keepPublicIds?.has(id)
    );
    pendingPublicIdsRef.current.clear();
    if (ids.length > 0) {
      await adminApi.cleanupUnattachedMedia(ids).catch(() => { });
    }
  }, []);

  const closeEditor = useCallback(async () => {
    setEditor(null);
    await cleanupPendingUploads();
  }, [cleanupPendingUploads]);

  useEffect(() => {
    if (!editor) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) void closeEditor();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [editor, submitting, closeEditor]);

  useEffect(() => {
    const pendingIds = pendingPublicIdsRef.current;
    return () => {
      const ids = Array.from(pendingIds);
      if (ids.length > 0) {
        void adminApi.cleanupUnattachedMedia(ids).catch(() => { });
      }
    };
  }, []);

  const openCreate = () => {
    pendingPublicIdsRef.current.clear();
    setEditor({ mode: "create" });
    setTitle("");
    setPlaceName("");
    setMapDestination("");
    setMapUrl("");
    setRoadDistanceInput("");
    setSubtitle("Ram Path, Ayodhya");
    setImage(null);
    setIsPublished(true);
    setShowOnHome(false);
    setModalError(null);
  };

  const openEdit = (item: AttractionItem) => {
    pendingPublicIdsRef.current.clear();
    setEditor({ mode: "edit", attractionId: item.id });
    setTitle(item.title);
    setPlaceName(item.placeName);
    setMapDestination(item.mapDestination);
    setMapUrl(item.mapUrl);
    setRoadDistanceInput(
      item.roadDistanceKm !== null && item.roadDistanceKm !== undefined
        ? String(item.roadDistanceKm)
        : ""
    );
    setSubtitle(item.subtitle || "Ram Path, Ayodhya");
    setImage(item.image);
    setIsPublished(item.isPublished);
    setShowOnHome(item.showOnHome);
    setModalError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setModalError(null);

    if (!title.trim()) {
      setModalError("Attraction name is required.");
      return;
    }
    if (!mapDestination.trim() && !placeName.trim() && !mapUrl.trim()) {
      setModalError(
        "Please provide a map destination name or Google Maps link."
      );
      return;
    }

    const trimmedDist = roadDistanceInput.trim();
    let roadDistanceKm: number | null = null;
    if (trimmedDist !== "") {
      const parsedDist = Number(trimmedDist);
      if (!Number.isFinite(parsedDist) || parsedDist < 0) {
        setModalError("Road distance must be a positive number in km.");
        return;
      }
      roadDistanceKm = parsedDist;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        placeName: placeName.trim() || mapDestination.trim() || title.trim(),
        mapDestination:
          mapDestination.trim() || placeName.trim() || title.trim(),
        mapUrl: mapUrl.trim(),
        roadDistanceKm,
        subtitle: subtitle.trim() || "Ram Path, Ayodhya",
        image: image
          ? {
            ...image,
            alt: image.alt || `${title.trim()} in Ayodhya`,
          }
          : null,
        isPublished,
        showOnHome,
      };

      if (editor?.mode === "create") {
        const res = await adminApi.createAttraction(payload);
        setFeedback(`Added attraction "${res.attraction.title}".`);
      } else if (editor?.mode === "edit" && editor.attractionId) {
        const res = await adminApi.updateAttraction(
          editor.attractionId,
          payload
        );
        setFeedback(`Updated attraction "${res.attraction.title}".`);
      }

      const keep = new Set<string>(
        image?.publicId ? [image.publicId] : []
      );
      await cleanupPendingUploads(keep);
      setEditor(null);
      await loadAttractions();
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Could not save attraction."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    const reordered = [...items];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    setItems(reordered);

    try {
      const res = await adminApi.reorderAttractions(reordered.map((i) => i.id));
      setItems(res.items);
      setFeedback("Updated attraction display order.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to reorder attractions."
      );
      await loadAttractions();
    }
  };

  const handleToggleVisibility = async (item: AttractionItem) => {
    setError(null);
    try {
      const res = await adminApi.toggleAttractionVisibility(item.id);
      setFeedback(
        res.attraction.isPublished
          ? `"${res.attraction.title}" is now published on the guest website.`
          : `"${res.attraction.title}" is now hidden from the guest website.`
      );
      await loadAttractions();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update visibility."
      );
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete || submitting) return;
    setSubmitting(true);
    try {
      await adminApi.deleteAttraction(confirmDelete.id);
      setFeedback(`Removed attraction "${confirmDelete.title}".`);
      setConfirmDelete(null);
      await loadAttractions();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete attraction."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Attractions &amp; Directions</h1>
        </div>
        <div className="page-head__actions">
          {loading && hasLoaded ? (
            <RefreshingIndicator label="Refreshing attractions" />
          ) : null}
          <button
            type="button"
            className="btn btn-primary"
            onClick={openCreate}
          >
            Add Attraction
          </button>
        </div>
      </div>

      {feedback ? (
        <div className="alert alert--success" role="status">
          {feedback}
        </div>
      ) : null}

      {error ? (
        <div
          className="alert alert--error"
          role="alert"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <span>{error}</span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={loading}
            onClick={() => void loadAttractions()}
          >
            {loading ? "Retrying..." : "Retry"}
          </button>
        </div>
      ) : null}

      <section className="panel" aria-label="Attractions list">
        {loading && !hasLoaded ? (
          <SectionLoader label="Loading attractions..." rows={4} />
        ) : items.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state__title">No attractions configured</div>
            <p>
              Add temples, ghats, or transit hubs to show directions from Hotel
              Ramodhya.
            </p>
          </div>
        ) : (
          <>
            <div className="table-wrap desktop-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Attraction</th>
                    <th>Distance &amp; Directions</th>
                    <th>Home</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, idx) => (
                    <tr key={item.id}>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <OrderControls
                          position={idx + 1}
                          count={items.length}
                          label={item.title}
                          onMove={(direction) =>
                            void handleMove(idx, direction)
                          }
                        />
                      </td>
                      <td>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                          }}
                        >
                          {item.image?.url ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={item.image.url}
                              alt=""
                              width={52}
                              height={38}
                              style={{
                                width: 52,
                                height: 38,
                                objectFit: "cover",
                                borderRadius: 4,
                                flexShrink: 0,
                              }}
                            />
                          ) : null}
                          <div>
                            <div className="cell-primary">{item.title}</div>
                            <div className="cell-secondary">
                              {item.mapDestination || item.placeName}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="cell-primary">
                          {item.roadDistanceKm !== null
                            ? `Approx. ${item.roadDistanceKm} km`
                            : "Distance not set"}
                        </div>
                        <div className="cell-secondary">
                          <a
                            href={buildDirectionsPreviewUrl(item)}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ color: "var(--accent)", fontWeight: 600 }}
                          >
                            Test Directions &rarr;
                          </a>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`badge ${item.showOnHome
                            ? "badge--confirmed"
                            : "badge--closed"
                            }`}
                        >
                          {item.showOnHome ? "On Home" : "Attractions Page"}
                        </span>
                      </td>
                      <td>
                        <RoomVisibilityBadge isPublished={item.isPublished} />
                      </td>
                      <td>
                        <RowActionsMenu
                          label={item.title}
                          items={[
                            { label: "Edit", onSelect: () => openEdit(item) },
                            {
                              label: item.isPublished ? "Hide" : "Publish",
                              onSelect: () =>
                                void handleToggleVisibility(item),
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

            <div className="mobile-card-list">
              {items.map((item, idx) => (
                <div key={item.id} className="record-card">
                  <div className="record-card__top">
                    <div>
                      <div className="cell-primary">
                        {item.title}
                      </div>
                      <div className="cell-secondary">
                        {item.roadDistanceKm !== null
                          ? `Approx. ${item.roadDistanceKm} km`
                          : "Distance not set"}
                      </div>
                    </div>
                    <RoomVisibilityBadge isPublished={item.isPublished} />
                  </div>

                  <div className="record-card__actions">
                    <OrderControls
                      position={idx + 1}
                      count={items.length}
                      label={item.title}
                      onMove={(direction) =>
                        void handleMove(idx, direction)
                      }
                    />
                    <RowActionsMenu
                      label={item.title}
                      items={[
                        { label: "Edit", onSelect: () => openEdit(item) },
                        {
                          label: item.isPublished ? "Hide" : "Publish",
                          onSelect: () =>
                            void handleToggleVisibility(item),
                        },
                        {
                          label: "Delete",
                          destructive: true,
                          onSelect: () => setConfirmDelete(item),
                        },
                      ]}
                    />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {editor ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) void closeEditor();
          }}
        >
          <div
            className="modal-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="attraction-editor-title"
          >
            <div className="modal-head">
              <h2 id="attraction-editor-title" className="modal-head__title">
                {editor.mode === "create"
                  ? "Add Attraction"
                  : "Edit Attraction"}
              </h2>
              <button
                type="button"
                className="modal-close-btn"
                aria-label="Close attraction editor"
                disabled={submitting}
                onClick={() => void closeEditor()}
              >
                <CloseIcon />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="modal-body" noValidate>
              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="att-title" className="field__label">
                    Attraction Name *
                  </label>
                  <input
                    id="att-title"
                    type="text"
                    className="input"
                    placeholder="e.g. Shri Ram Mandir"
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      if (modalError) setModalError(null);
                    }}
                    required
                  />
                </div>

                <div className="field">
                  <label htmlFor="att-subtitle" className="field__label">
                    Location Label
                  </label>
                  <input
                    id="att-subtitle"
                    type="text"
                    className="input"
                    placeholder="Ram Path, Ayodhya"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="att-map-url" className="field__label">
                    Google Maps Place Link (optional)
                  </label>
                  <input
                    id="att-map-url"
                    type="url"
                    className="input"
                    placeholder="https://maps.app.goo.gl/..."
                    value={mapUrl}
                    onChange={(e) => setMapUrl(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label htmlFor="att-distance" className="field__label">
                    Verified Road Distance (km, optional)
                  </label>
                  <input
                    id="att-distance"
                    type="number"
                    min={0}
                    step={0.1}
                    className="input"
                    placeholder="Leave blank if unverified"
                    value={roadDistanceInput}
                    onChange={(e) => setRoadDistanceInput(e.target.value)}
                  />
                  <span className="field__hint">
                    Approximate km is shown on the guest site only when entered.
                  </span>
                </div>
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="att-visibility" className="field__label">
                    Website Visibility
                  </label>
                  <select
                    id="att-visibility"
                    className="select"
                    value={isPublished ? "published" : "hidden"}
                    onChange={(e) =>
                      setIsPublished(e.target.value === "published")
                    }
                  >
                    <option value="published">Published (Visible on site)</option>
                    <option value="hidden">Hidden from website</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="att-home" className="field__label">
                    Home Page Highlight
                  </label>
                  <select
                    id="att-home"
                    className="select"
                    value={showOnHome ? "yes" : "no"}
                    onChange={(e) => setShowOnHome(e.target.value === "yes")}
                  >
                    <option value="no">Attractions page only</option>
                    <option value="yes">Also show on Home page</option>
                  </select>
                </div>
              </div>

              <SingleImageUploadField
                label="Attraction Photo"
                value={image}
                onChange={setImage}
                onTrackUpload={(publicId) =>
                  pendingPublicIdsRef.current.add(publicId)
                }
                allowRemove
                defaultAlt={title || "Ayodhya landmark"}
              />

              {modalError ? (
                <div className="alert alert--error" role="alert">
                  {modalError}
                </div>
              ) : null}

              <div className="modal-foot" style={{ margin: "0 -18px -18px" }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={submitting}
                  onClick={() => void closeEditor()}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submitting}
                >
                  {submitting
                    ? "Saving..."
                    : editor.mode === "create"
                      ? "Create Attraction"
                      : "Save Attraction"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {confirmDelete ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) {
              setConfirmDelete(null);
            }
          }}
        >
          <div
            className="modal-dialog modal-dialog--sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="attraction-delete-title"
          >
            <div className="modal-head">
              <h2 id="attraction-delete-title" className="modal-head__title">
                Delete Attraction
              </h2>
              <button
                type="button"
                className="modal-close-btn"
                aria-label="Close delete confirmation"
                disabled={submitting}
                onClick={() => setConfirmDelete(null)}
              >
                <CloseIcon />
              </button>
            </div>
            <div className="modal-body">
              <p>
                Remove <strong>{confirmDelete.title}</strong> from nearby
                attractions?
              </p>
            </div>
            <div className="modal-foot">
              <button
                type="button"
                className="btn btn-outline"
                disabled={submitting}
                onClick={() => setConfirmDelete(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger-solid"
                disabled={submitting}
                onClick={() => void handleDelete()}
              >
                {submitting ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
