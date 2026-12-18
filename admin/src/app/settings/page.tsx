"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useAdminStore } from "@/components/AdminStoreProvider";
import GoogleReviewsTab from "@/components/GoogleReviewsTab";
import { MultiImageUploadField } from "@/components/ImageUploadField";
import { RefreshingIndicator, SectionLoader } from "@/components/LoadingState";
import { adminApi } from "@/lib/api-client";
import type { MediaRef, WebsiteSettings } from "@/lib/types";

type SettingsTabKey = "general" | "google-reviews";

export default function SettingsPage() {
  const { refreshVersion } = useAdminStore();

  const [activeTab, setActiveTab] = useState<SettingsTabKey>("general");
  const [savedSnapshot, setSavedSnapshot] = useState<WebsiteSettings | null>(
    null
  );
  const [draft, setDraft] = useState<WebsiteSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const pendingPublicIdsRef = useRef<Set<string>>(new Set());

  const loadSettings = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await adminApi.getSettings();
      setSavedSnapshot(res.settings);
      setDraft(res.settings);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load website settings."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("tab") === "google-reviews") {
        setActiveTab("google-reviews");
      }
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings, refreshVersion]);

  const handleSelectTab = (tab: SettingsTabKey) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (tab === "google-reviews") {
        url.searchParams.set("tab", "google-reviews");
      } else {
        url.searchParams.delete("tab");
      }
      window.history.replaceState(null, "", url.toString());
    }
  };

  const cleanupPendingUploads = useCallback(async (keepPublicIds?: Set<string>) => {
    const ids = Array.from(pendingPublicIdsRef.current).filter(
      (id) => !keepPublicIds?.has(id)
    );
    pendingPublicIdsRef.current.clear();
    if (ids.length > 0) {
      await adminApi.cleanupUnattachedMedia(ids).catch(() => { });
    }
  }, []);

  useEffect(() => {
    const pendingIds = pendingPublicIdsRef.current;
    return () => {
      const ids = Array.from(pendingIds);
      if (ids.length > 0) {
        void adminApi.cleanupUnattachedMedia(ids).catch(() => { });
      }
    };
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft || submitting) return;
    setError(null);
    setSavedMessage(null);
    setSubmitting(true);

    try {
      const res = await adminApi.updateSettings(draft);
      const keepIds = new Set<string>();
      for (const g of res.settings.gallery) {
        if (g.publicId) keepIds.add(g.publicId);
      }
      for (const s of res.settings.heroSlides) {
        if (s.publicId) keepIds.add(s.publicId);
      }
      await cleanupPendingUploads(keepIds);
      setSavedSnapshot(res.settings);
      setDraft(res.settings);
      setSavedMessage("Website settings saved.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save website settings."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevert = async () => {
    if (savedSnapshot) {
      setDraft(savedSnapshot);
    }
    setError(null);
    setSavedMessage(null);
    await cleanupPendingUploads();
  };

  if (loading && !draft) {
    return (
      <div className="panel">
        <SectionLoader label="Loading website settings..." rows={4} />
      </div>
    );
  }

  if (!draft) {
    return (
      <div className="panel panel__body">
        <div className="alert alert--error" role="alert">
          {error || "Website settings could not be loaded."}
        </div>
        <button
          type="button"
          className="btn btn-outline"
          style={{ marginTop: 12 }}
          onClick={() => void loadSettings()}
        >
          Retry
        </button>
      </div>
    );
  }

  const galleryAsMedia: MediaRef[] = draft.gallery.map((g) => ({
    url: g.url,
    publicId: g.publicId,
    alt: g.alt,
  }));

  const heroSlidesAsMedia: MediaRef[] = draft.heroSlides.map((s) => ({
    url: s.url,
    publicId: s.publicId,
    alt: s.alt,
  }));

  const handleGalleryMediaChange = (nextMedia: MediaRef[]) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        gallery: nextMedia.map((m, idx) => {
          const existing = prev.gallery.find(
            (g) =>
              (m.publicId && g.publicId === m.publicId) || g.url === m.url
          );
          return {
            id:
              existing?.id ||
              `gal-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
            url: m.url,
            publicId: m.publicId,
            alt: m.alt,
            showOnHome: existing?.showOnHome ?? idx < 4,
            sortOrder: idx + 1,
          };
        }),
      };
    });
    setSavedMessage(null);
  };

  const handleHeroSlidesMediaChange = (nextMedia: MediaRef[]) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        heroSlides: nextMedia.map((m, idx) => {
          const existing = prev.heroSlides.find(
            (s) =>
              (m.publicId && s.publicId === m.publicId) || s.url === m.url
          );
          return {
            id:
              existing?.id ||
              `hero-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
            url: m.url,
            publicId: m.publicId,
            alt: m.alt,
            title: existing?.title || "",
            subtitle: existing?.subtitle || "",
            sortOrder: idx + 1,
          };
        }),
      };
    });
    setSavedMessage(null);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Website Settings</h1>
        </div>
        {activeTab === "general" ? (
          <div className="page-head__actions">
            {loading ? (
              <RefreshingIndicator label="Refreshing website settings" />
            ) : null}
            <button
              type="button"
              className="btn btn-outline"
              disabled={submitting}
              onClick={() => void handleRevert()}
            >
              Revert Unsaved
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={submitting}
              onClick={(e) => void handleSave(e as unknown as FormEvent)}
            >
              {submitting ? "Saving..." : "Save Settings"}
            </button>
          </div>
        ) : null}
      </div>

      <div className="settings-tabs" role="tablist" aria-label="Website settings sections">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "general"}
          className={`settings-tab${activeTab === "general" ? " is-active" : ""}`}
          onClick={() => handleSelectTab("general")}
        >
          General &amp; Media
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "google-reviews"}
          className={`settings-tab${activeTab === "google-reviews" ? " is-active" : ""}`}
          onClick={() => handleSelectTab("google-reviews")}
        >
          Google Reviews
        </button>
      </div>

      {activeTab === "google-reviews" ? (
        <GoogleReviewsTab />
      ) : (
        <form
          onSubmit={handleSave}
          noValidate
          style={{ display: "flex", flexDirection: "column", gap: 20 }}
        >

      {error ? (
        <div className="alert alert--error" role="alert">
          {error}
        </div>
      ) : null}

      {savedMessage ? (
        <div className="alert alert--success" role="status">
          {savedMessage}
        </div>
      ) : null}

      <section className="panel" aria-labelledby="settings-contact-heading">
        <div className="panel__head">
          <div>
            <h2 id="settings-contact-heading" className="panel__title">
              Hotel Contact Details
            </h2>
          </div>
        </div>
        <div className="panel__body settings-grid">
          <div className="field">
            <label htmlFor="st-hotel-name" className="field__label">
              Hotel Name *
            </label>
            <input
              id="st-hotel-name"
              type="text"
              className="input"
              value={draft.hotelName}
              onChange={(e) =>
                setDraft({ ...draft, hotelName: e.target.value })
              }
              required
            />
          </div>

          <div className="field">
            <label htmlFor="st-email" className="field__label">
              Public Contact Email *
            </label>
            <input
              id="st-email"
              type="email"
              className="input"
              value={draft.email}
              onChange={(e) => setDraft({ ...draft, email: e.target.value })}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="st-phone-primary" className="field__label">
              Primary Phone / WhatsApp *
            </label>
            <input
              id="st-phone-primary"
              type="tel"
              className="input"
              value={draft.phonePrimary}
              onChange={(e) =>
                setDraft({ ...draft, phonePrimary: e.target.value })
              }
              required
            />
          </div>

          <div className="field">
            <label htmlFor="st-phone-secondary" className="field__label">
              Landline / Secondary Phone
            </label>
            <input
              id="st-phone-secondary"
              type="tel"
              className="input"
              value={draft.phoneSecondary}
              onChange={(e) =>
                setDraft({ ...draft, phoneSecondary: e.target.value })
              }
            />
          </div>

          <div className="field">
            <label htmlFor="st-short-address" className="field__label">
              Short Location Label
            </label>
            <input
              id="st-short-address"
              type="text"
              className="input"
              value={draft.shortAddress}
              onChange={(e) =>
                setDraft({ ...draft, shortAddress: e.target.value })
              }
            />
          </div>

          <div className="field">
            <label htmlFor="st-whatsapp" className="field__label">
              WhatsApp Link
            </label>
            <input
              id="st-whatsapp"
              type="url"
              className="input"
              value={draft.whatsappUrl}
              onChange={(e) =>
                setDraft({ ...draft, whatsappUrl: e.target.value })
              }
            />
          </div>

          <div className="field" style={{ gridColumn: "1 / -1" }}>
            <label htmlFor="st-full-address" className="field__label">
              Full Street Address
            </label>
            <input
              id="st-full-address"
              type="text"
              className="input"
              value={draft.address}
              onChange={(e) => setDraft({ ...draft, address: e.target.value })}
            />
          </div>
        </div>
      </section>

      <section className="panel" aria-labelledby="settings-times-heading">
        <div className="panel__head">
          <div>
            <h2 id="settings-times-heading" className="panel__title">
              Check-in / Check-out &amp; Guest Policies
            </h2>
          </div>
        </div>
        <div className="panel__body settings-grid">
          <div className="field">
            <label htmlFor="st-checkin-time" className="field__label">
              Check-in Time *
            </label>
            <input
              id="st-checkin-time"
              type="text"
              className="input"
              value={draft.checkInTime}
              onChange={(e) =>
                setDraft({ ...draft, checkInTime: e.target.value })
              }
              required
            />
          </div>

          <div className="field">
            <label htmlFor="st-checkout-time" className="field__label">
              Check-out Time *
            </label>
            <input
              id="st-checkout-time"
              type="text"
              className="input"
              value={draft.checkOutTime}
              onChange={(e) =>
                setDraft({ ...draft, checkOutTime: e.target.value })
              }
              required
            />
          </div>

          <div className="field">
            <label htmlFor="st-early-policy" className="field__label">
              Check-in &amp; ID Policy
            </label>
            <textarea
              id="st-early-policy"
              className="textarea"
              value={draft.earlyCheckInPolicy}
              onChange={(e) =>
                setDraft({ ...draft, earlyCheckInPolicy: e.target.value })
              }
            />
          </div>

          <div className="field">
            <label htmlFor="st-cancel-policy" className="field__label">
              Cancellation &amp; Refund Summary
            </label>
            <textarea
              id="st-cancel-policy"
              className="textarea"
              value={draft.cancellationPolicy}
              onChange={(e) =>
                setDraft({ ...draft, cancellationPolicy: e.target.value })
              }
            />
          </div>
        </div>
      </section>

      <section className="panel" aria-labelledby="settings-hero-heading">
        <div className="panel__head">
          <div>
            <h2 id="settings-hero-heading" className="panel__title">
              Homepage Hero Slides
            </h2>
          </div>
        </div>
        <div className="panel__body">
          <MultiImageUploadField
            label="Hero Banner Photos"
            items={heroSlidesAsMedia}
            onChange={handleHeroSlidesMediaChange}
            onTrackUpload={(publicId) =>
              pendingPublicIdsRef.current.add(publicId)
            }
            defaultAltPrefix="Hotel Ramodhya Hero"
          />
        </div>
      </section>

      <section className="panel" aria-labelledby="settings-gallery-heading">
        <div className="panel__head">
          <div>
            <h2 id="settings-gallery-heading" className="panel__title">
              Gallery Photos
            </h2>
          </div>
        </div>
        <div className="panel__body">
          <MultiImageUploadField
            label="Property Gallery"
            items={galleryAsMedia}
            onChange={handleGalleryMediaChange}
            onTrackUpload={(publicId) =>
              pendingPublicIdsRef.current.add(publicId)
            }
            defaultAltPrefix="Hotel Ramodhya"
            renderExtraFields={(_item, idx) => {
              const galItem = draft.gallery[idx];
              if (!galItem) return null;
              return (
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: "0.8125rem",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={galItem.showOnHome}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setDraft((prev) =>
                        prev
                          ? {
                            ...prev,
                            gallery: prev.gallery.map((g, i) =>
                              i === idx ? { ...g, showOnHome: checked } : g
                            ),
                          }
                          : prev
                      );
                    }}
                  />
                  <span>Show on Home page</span>
                </label>
              );
            }}
          />
        </div>
      </section>

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={submitting}
        >
          {submitting ? "Saving..." : "Save Settings"}
        </button>
      </div>
    </form>
      )}
    </div>
  );
}
