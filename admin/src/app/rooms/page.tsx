"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useAdminStore } from "@/components/AdminStoreProvider";
import { CloseIcon } from "@/components/Icons";
import { MultiImageUploadField } from "@/components/ImageUploadField";
import { RefreshingIndicator, SectionLoader } from "@/components/LoadingState";
import RowActionsMenu from "@/components/RowActionsMenu";
import { RoomVisibilityBadge } from "@/components/StatusBadge";
import { adminApi } from "@/lib/api-client";
import {
  formatCurrencyINR,
  formatDisplayDate,
  isTariffExpired,
  isValidIsoDate,
} from "@/lib/dates";
import type { MediaRef, RoomTariff, RoomType } from "@/lib/types";

interface RoomEditorState {
  mode: "create" | "edit";
  roomId?: string;
}

interface TariffEditorState {
  mode: "create" | "edit";
  room: RoomType;
  tariffId?: string;
}

const TARIFF_PRESETS: Record<
  "EP" | "CP" | "MAP",
  { label: string; inclusions: string[] }
> = {
  EP: {
    label: "Room Only (EP)",
    inclusions: [
      "Air-conditioned guest room",
      "Complimentary high-speed Wi-Fi",
      "Daily housekeeping & bottled drinking water",
    ],
  },
  CP: {
    label: "Room with Breakfast (CP)",
    inclusions: [
      "Air-conditioned guest room",
      "Morning breakfast included",
      "Complimentary high-speed Wi-Fi",
    ],
  },
  MAP: {
    label: "Room with Breakfast & Dinner (MAP)",
    inclusions: [
      "Air-conditioned guest room",
      "Morning breakfast & evening dinner included",
      "Complimentary high-speed Wi-Fi",
    ],
  },
};

export default function RoomsPage() {
  const { today, notifyRoomsChanged, refreshVersion } = useAdminStore();

  const [rooms, setRooms] = useState<RoomType[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [togglingRoomId, setTogglingRoomId] = useState<string | null>(null);
  const [togglingTariffId, setTogglingTariffId] = useState<string | null>(null);

  const [editor, setEditor] = useState<RoomEditorState | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [isPublished, setIsPublished] = useState(true);
  const [inventoryCount, setInventoryCount] = useState(1);
  const [maxAdults, setMaxAdults] = useState(2);
  const [maxChildren, setMaxChildren] = useState(1);
  const [bedDetails, setBedDetails] = useState("Double / King Bed");
  const [displayedRate, setDisplayedRate] = useState(2400);
  const [shortSummary, setShortSummary] = useState("");
  const [description, setDescription] = useState("");
  const [featuresText, setFeaturesText] = useState("");
  const [photos, setPhotos] = useState<MediaRef[]>([]);
  const [editPeakInfo, setEditPeakInfo] = useState<{
    peakBooked: number;
    peakDate: string | null;
  } | null>(null);

  const pendingPublicIdsRef = useRef<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [tariffEditor, setTariffEditor] = useState<TariffEditorState | null>(
    null
  );
  const [mealPlanCode, setMealPlanCode] = useState("EP");
  const [tariffLabel, setTariffLabel] = useState("");
  const [tariffRate, setTariffRate] = useState(2400);
  const [tariffPricingMode, setTariffPricingMode] = useState<"package" | "addon">(
    "package"
  );
  const [tariffInclusionsText, setTariffInclusionsText] = useState("");
  const [tariffValidFrom, setTariffValidFrom] = useState("");
  const [tariffValidTo, setTariffValidTo] = useState("");
  const [tariffActive, setTariffActive] = useState(true);
  const [tariffDefault, setTariffDefault] = useState(false);
  const [tariffSubmitting, setTariffSubmitting] = useState(false);
  const [tariffError, setTariffError] = useState<string | null>(null);
  const [confirmDeleteTariff, setConfirmDeleteTariff] = useState<{
    room: RoomType;
    tariff: RoomTariff;
  } | null>(null);

  const loadRooms = useCallback(async () => {
    setLoadError(null);
    setLoading(true);
    try {
      const res = await adminApi.listRooms();
      setRooms(res.items);
      setHasLoaded(true);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Failed to load room types."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms, refreshVersion]);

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

  const openCreateModal = () => {
    pendingPublicIdsRef.current.clear();
    setEditor({ mode: "create" });
    setName("");
    setSlug("");
    setIsPublished(true);
    setInventoryCount(2);
    setMaxAdults(2);
    setMaxChildren(1);
    setBedDetails("Double / King Bed");
    setDisplayedRate(2400);
    setShortSummary("");
    setDescription("");
    setFeaturesText(
      "Air Conditioning, Free High-Speed Wi-Fi, Flat-Screen LED TV, Attached Bathroom"
    );
    setPhotos([]);
    setEditPeakInfo(null);
    setError(null);
  };

  const openEditModal = (room: RoomType) => {
    pendingPublicIdsRef.current.clear();
    setEditor({ mode: "edit", roomId: room.id });
    setName(room.name);
    setSlug(room.slug);
    setIsPublished(room.isPublished);
    setInventoryCount(room.inventoryCount);
    setMaxAdults(room.maxAdults);
    setMaxChildren(room.maxChildren);
    setBedDetails(room.bedDetails);
    setDisplayedRate(room.displayedRate);
    setShortSummary(room.shortSummary);
    setDescription(room.description);
    setFeaturesText(room.features.join("\n"));
    setPhotos(room.photos);
    setEditPeakInfo({
      peakBooked: room.peakBooked,
      peakDate: room.peakDate,
    });
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);

    const features = featuresText
      .split(/\n|,/)
      .map((item) => item.trim())
      .filter(Boolean);

    const payload = {
      name,
      slug,
      isPublished,
      inventoryCount,
      maxAdults,
      maxChildren,
      bedDetails,
      displayedRate,
      shortSummary,
      description,
      features,
      photos,
    };

    try {
      const keepIds = new Set(
        photos.map((p) => p.publicId).filter((id): id is string => Boolean(id))
      );
      if (editor?.mode === "create") {
        const res = await adminApi.createRoom(payload);
        pendingPublicIdsRef.current.clear();
        await cleanupPendingUploads(keepIds);
        setFeedback(`Added room type "${res.room.name}".`);
        setEditor(null);
      } else if (editor?.mode === "edit" && editor.roomId) {
        const res = await adminApi.updateRoom(editor.roomId, payload);
        pendingPublicIdsRef.current.clear();
        await cleanupPendingUploads(keepIds);
        setFeedback(`Saved updates for "${res.room.name}".`);
        setEditor(null);
      }
      await loadRooms();
      await notifyRoomsChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save room changes."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openAddTariff = (room: RoomType, presetCode: "EP" | "CP" | "MAP" = "CP") => {
    const preset = TARIFF_PRESETS[presetCode];
    setTariffEditor({ mode: "create", room });
    setMealPlanCode(presetCode);
    setTariffLabel(preset.label);
    setTariffRate(room.displayedRate || 2400);
    setTariffPricingMode("package");
    setTariffInclusionsText(preset.inclusions.join("\n"));
    setTariffValidFrom("");
    setTariffValidTo("");
    setTariffActive(true);
    setTariffDefault(false);
    setTariffError(null);
  };

  const openEditTariff = (room: RoomType, tariff: RoomTariff) => {
    setTariffEditor({ mode: "edit", room, tariffId: tariff.id });
    setMealPlanCode(tariff.mealPlanCode);
    setTariffLabel(tariff.label);
    setTariffRate(tariff.nightlyRate);
    setTariffPricingMode(tariff.pricingMode || "package");
    setTariffInclusionsText((tariff.inclusions || []).join("\n"));
    setTariffValidFrom(tariff.validFrom || "");
    setTariffValidTo(tariff.validTo || "");
    setTariffActive(tariff.isActive);
    setTariffDefault(tariff.isDefault);
    setTariffError(null);
  };

  const handleApplyTariffPreset = (code: "EP" | "CP" | "MAP") => {
    const preset = TARIFF_PRESETS[code];
    setMealPlanCode(code);
    setTariffLabel(preset.label);
    setTariffInclusionsText(preset.inclusions.join("\n"));
  };

  const handleSaveTariff = async (e: FormEvent) => {
    e.preventDefault();
    if (!tariffEditor || tariffSubmitting) return;
    setTariffError(null);

    if (!mealPlanCode.trim()) {
      setTariffError("Meal plan code (e.g. EP, CP, MAP) is required.");
      return;
    }
    if (!tariffLabel.trim()) {
      setTariffError("Plan label is required.");
      return;
    }
    if (tariffRate < 0 || !Number.isFinite(tariffRate)) {
      setTariffError("Please enter a valid nightly rate.");
      return;
    }
    const cleanFrom = tariffValidFrom.trim();
    const cleanTo = tariffValidTo.trim();
    if (cleanFrom && !isValidIsoDate(cleanFrom)) {
      setTariffError("Valid From must be a valid calendar date (YYYY-MM-DD).");
      return;
    }
    if (cleanTo && !isValidIsoDate(cleanTo)) {
      setTariffError("Valid To must be a valid calendar date (YYYY-MM-DD).");
      return;
    }
    if (cleanFrom && cleanTo && cleanTo < cleanFrom) {
      setTariffError("Tariff end date cannot be earlier than start date.");
      return;
    }

    const inclusions = tariffInclusionsText
      .split(/\n|,/)
      .map((item) => item.trim())
      .filter(Boolean);

    setTariffSubmitting(true);
    try {
      const payload = {
        mealPlanCode: mealPlanCode.trim().toUpperCase(),
        label: tariffLabel.trim(),
        inclusions,
        nightlyRate: Math.round(tariffRate),
        pricingMode: tariffPricingMode,
        validFrom: cleanFrom || null,
        validTo: cleanTo || null,
        isActive: tariffActive,
        isDefault: tariffDefault,
      };

      if (tariffEditor.mode === "create") {
        const res = await adminApi.createRoomTariff(
          tariffEditor.room.id,
          payload
        );
        setFeedback(
          `Added ${res.tariff.mealPlanCode} tariff (${formatCurrencyINR(res.tariff.nightlyRate)}/night) for "${tariffEditor.room.name}".`
        );
      } else if (tariffEditor.tariffId) {
        const res = await adminApi.updateRoomTariff(
          tariffEditor.room.id,
          tariffEditor.tariffId,
          payload
        );
        setFeedback(
          `Updated ${res.tariff.mealPlanCode} tariff (${formatCurrencyINR(res.tariff.nightlyRate)}/night) for "${tariffEditor.room.name}".`
        );
      }

      setTariffEditor(null);
      await loadRooms();
      await notifyRoomsChanged();
    } catch (err) {
      setTariffError(
        err instanceof Error ? err.message : "Could not save tariff."
      );
    } finally {
      setTariffSubmitting(false);
    }
  };

  const handleToggleTariff = async (room: RoomType, tariff: RoomTariff) => {
    if (togglingTariffId) return;
    setLoadError(null);
    setTogglingTariffId(tariff.id);
    try {
      const res = await adminApi.toggleRoomTariff(room.id, tariff.id);
      setFeedback(
        `${res.tariff.label} for "${room.name}" is now ${res.tariff.isActive ? "active" : "inactive"
        }.`
      );
      await loadRooms();
      await notifyRoomsChanged();
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Could not toggle tariff."
      );
    } finally {
      setTogglingTariffId(null);
    }
  };

  const handleDeleteTariff = async () => {
    if (!confirmDeleteTariff || tariffSubmitting) return;
    setTariffSubmitting(true);
    try {
      await adminApi.deleteRoomTariff(
        confirmDeleteTariff.room.id,
        confirmDeleteTariff.tariff.id
      );
      setFeedback(
        `Removed ${confirmDeleteTariff.tariff.label} from "${confirmDeleteTariff.room.name}".`
      );
      setConfirmDeleteTariff(null);
      await loadRooms();
      await notifyRoomsChanged();
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Could not delete tariff."
      );
    } finally {
      setTariffSubmitting(false);
    }
  };

  const handleToggleVisibility = async (room: RoomType) => {
    if (togglingRoomId) return;
    setLoadError(null);
    setTogglingRoomId(room.id);
    try {
      const res = await adminApi.toggleRoomVisibility(room.id);
      setFeedback(
        res.room.isPublished
          ? `"${res.room.name}" is now published on the guest website.`
          : `"${res.room.name}" is now hidden from the guest website. Existing bookings remain intact.`
      );
      await loadRooms();
      await notifyRoomsChanged();
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Failed to update visibility."
      );
    } finally {
      setTogglingRoomId(null);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-head__title">Rooms</h1>
        </div>
        <div className="page-head__actions">
          {loading && hasLoaded ? (
            <RefreshingIndicator label="Refreshing room types" />
          ) : null}
          <button
            type="button"
            className="btn btn-primary"
            onClick={openCreateModal}
          >
            Add Room Type
          </button>
        </div>
      </div>

      {feedback ? (
        <div className="alert alert--success" role="status">
          {feedback}
        </div>
      ) : null}

      {loadError ? (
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
          <span>{loadError}</span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={loading}
            onClick={() => void loadRooms()}
          >
            {loading ? "Retrying..." : "Retry"}
          </button>
        </div>
      ) : null}

      {loading && !hasLoaded ? (
        <div className="panel">
          <SectionLoader label="Loading room types..." rows={3} />
        </div>
      ) : rooms.length === 0 ? (
        <div className="panel empty-state">
          <div className="empty-state__title">No room types configured</div>
          <p>Add your first room type to publish it on the guest website.</p>
        </div>
      ) : (
        <section className="rooms-grid" aria-label="Room types">
          {rooms.map((room) => {
            const heroPhoto = room.photos[0];
            return (
              <article key={room.id} className="room-admin-card">
                <div className="room-admin-card__media">
                  {heroPhoto ? (
                    <img
                      src={heroPhoto.url}
                      alt={heroPhoto.alt || room.name}
                      className="room-admin-card__img"
                    />
                  ) : null}
                </div>

                <div className="room-admin-card__body">
                  <div className="room-admin-card__top">
                    <div>
                      <h2
                        style={{
                          fontSize: "1.0625rem",
                          fontWeight: 700,
                          color: "var(--ink-dark)",
                        }}
                      >
                        {room.name}
                      </h2>
                    </div>
                    <RoomVisibilityBadge isPublished={room.isPublished} />
                  </div>

                  <p style={{ fontSize: "0.875rem", color: "grey", fontFamily: "var(--font-secondary)" }} className="italic">
                    {(room.shortSummary || room.description).slice(0, 50)}....
                  </p>

                  <div className="room-admin-card__specs">
                    <div>
                      <div className="record-card__k">Displayed Rate</div>
                      <div className="record-card__v">
                        {formatCurrencyINR(room.displayedRate)} / night
                      </div>
                      {room.displayedPricing ? (
                        <div className="cell-secondary">
                          {formatCurrencyINR(
                            room.displayedPricing.perNightTotal
                          )}{" "}
                          (Incl. {room.displayedPricing.gstPercent}% GST)
                        </div>
                      ) : null}
                    </div>
                    <div>
                      <div className="record-card__k">Total Inventory</div>
                      <div className="record-card__v">
                        {room.inventoryCount} room(s)
                      </div>
                    </div>
                    <div>
                      <div className="record-card__k">Occupancy &amp; Beds</div>
                      <div className="record-card__v">
                        {room.maxAdults}A, {room.maxChildren}C ·{" "}
                        {room.bedDetails}
                      </div>
                    </div>
                    <div>
                      <div className="record-card__k">Peak Confirmed</div>
                      <div className="record-card__v">
                        {room.peakBooked} room(s)/night
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      borderTop: "1px solid var(--border)",
                      paddingTop: 12,
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        flexWrap: "wrap",
                      }}
                    >
                      <span className="record-card__k">
                        Tariffs &amp; Meal Plans ({(room.tariffs || []).length})
                      </span>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => openAddTariff(room, "CP")}
                      >
                        + Add Plan
                      </button>
                    </div>

                    {(room.tariffs || []).length === 0 ? (
                      <div className="cell-secondary">
                        No meal plans configured yet (using indicative rate{" "}
                        {formatCurrencyINR(room.displayedRate)}/night).
                      </div>
                    ) : (
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 6,
                        }}
                      >
                                {(room.tariffs || []).map((t) => {
                                  const expired =
                                    t.isExpired ?? isTariffExpired(t.validTo, today);
                                  return (
                                    <div
                                      key={t.id}
                                      style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        alignItems: "center",
                                        gap: 8,
                                        padding: "8px 10px",
                                        borderRadius: 6,
                                        background: "var(--bg-warm)",
                                        border: "1px solid var(--border)",
                                        flexWrap: "wrap",
                                      }}
                                    >
                                      <div>
                                        <div className="cell-primary">
                                          {t.mealPlanCode} ·{" "}
                                          {formatCurrencyINR(t.nightlyRate)}/night
                                          {t.pricingMode === "addon" ? " (Add-on)" : ""}
                                          {t.pricing
                                            ? ` → ${formatCurrencyINR(
                                              t.pricing.perNightTotal
                                            )} Incl. GST`
                                            : ""}
                                          {t.isDefault && !expired ? " (Default)" : ""}
                                        </div>
                                        <div className="cell-secondary">
                                          {t.label}
                                          {t.validFrom || t.validTo
                                            ? ` · ${t.validFrom || "Any"} to ${t.validTo || "Any"}`
                                            : ""}
                                        </div>
                                      </div>
                                        <div className="row-actions">
                                          {expired ? (
                                            <span className="badge badge--sold_out">
                                              Expired
                                            </span>
                                          ) : null}
                                          <button
                                            type="button"
                                            className={`badge ${t.isActive && !expired
                                                ? "badge--published"
                                                : "badge--hidden"
                                              }`}
                                            style={{ cursor: "pointer" }}
                                            disabled={togglingTariffId === t.id}
                                            onClick={() => void handleToggleTariff(room, t)}
                                          >
                                            {togglingTariffId === t.id
                                              ? "Updating..."
                                              : t.isActive
                                                ? "Active"
                                                : "Inactive"}
                                          </button>
                                          <RowActionsMenu
                                            label={`${room.name}, ${t.label}`}
                                            items={[
                                              {
                                                label: "Edit",
                                                onSelect: () => openEditTariff(room, t),
                                              },
                                              {
                                                label: "Remove",
                                                destructive: true,
                                                onSelect: () =>
                                                  setConfirmDeleteTariff({
                                                    room,
                                                    tariff: t,
                                                  }),
                                              },
                                            ]}
                                          />
                                        </div>
                                      </div>
                                );
                        })}
                              </div>
                    )}
                            </div>

                            <div
                              style={{
                                display: "flex",
                                gap: 8,
                                marginTop: "auto",
                                flexWrap: "wrap",
                              }}
                            >
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => openEditModal(room)}
                              >
                                Edit Room
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                disabled={togglingRoomId === room.id}
                                onClick={() => void handleToggleVisibility(room)}
                              >
                                {togglingRoomId === room.id
                                  ? "Updating..."
                                  : room.isPublished
                                    ? "Hide Listing"
                                    : "Publish Listing"}
                              </button>
                            </div>
                          </div>
              </article>
                    );
          })}
                  </section>
      )}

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
                        aria-labelledby="room-editor-title"
                      >
                        <div className="modal-head">
                          <h2 id="room-editor-title" className="modal-head__title">
                            {editor.mode === "create" ? "Add Room Type" : "Edit Room Type"}
                          </h2>
                          <button
                            type="button"
                            className="modal-close-btn"
                            aria-label="Close room editor"
                            disabled={submitting}
                            onClick={() => void closeEditor()}
                          >
                            <CloseIcon />
                          </button>
                        </div>

                        <form onSubmit={handleSubmit} className="modal-body" noValidate>
                          <div className="">
                            <div className="field">
                              <label htmlFor="rm-name" className="field__label">
                                Room Name *
                              </label>
                              <input
                                id="rm-name"
                                type="text"
                                className="input"
                                placeholder="e.g. Executive Deluxe Room"
                                value={name}
                                onChange={(e) => {
                                  setName(e.target.value);
                                  if (editor.mode === "create") {
                                    setSlug(
                                      e.target.value
                                        .toLowerCase()
                                        .trim()
                                        .replace(/[^a-z0-9]+/g, "-")
                                        .replace(/^-+|-+$/g, "")
                                    );
                                  }
                                }}
                                required
                              />
                            </div>
                          </div>

                          <div className="form-grid-2">
                            <div className="field">
                              <label htmlFor="rm-rate" className="field__label">
                                Displayed Rate (INR / night) *
                              </label>
                              <input
                                id="rm-rate"
                                type="number"
                                min={0}
                                step={50}
                                className="input"
                                value={displayedRate}
                                onChange={(e) =>
                                  setDisplayedRate(Number(e.target.value) || 0)
                                }
                                required
                              />
                            </div>

                            <div className="field">
                              <label htmlFor="rm-inventory" className="field__label">
                                Inventory Quantity *
                              </label>
                              <input
                                id="rm-inventory"
                                type="number"
                                min={0}
                                max={500}
                                className="input"
                                value={inventoryCount}
                                onChange={(e) => {
                                  setInventoryCount(
                                    Math.max(0, Number(e.target.value) || 0)
                                  );
                                  if (error) setError(null);
                                }}
                                required
                              />
                              {editPeakInfo && editPeakInfo.peakBooked > 0 ? (
                                <span className="field__hint">
                                  Minimum allowed: {editPeakInfo.peakBooked} (confirmed on{" "}
                                  {editPeakInfo.peakDate
                                    ? formatDisplayDate(editPeakInfo.peakDate)
                                    : "upcoming stay"}
                                  )
                                </span>
                              ) : null}
                            </div>
                          </div>

                          <div className="form-grid-2">
                            <div className="field">
                              <label htmlFor="rm-adults" className="field__label">
                                Max Adults
                              </label>
                              <input
                                id="rm-adults"
                                type="number"
                                min={1}
                                max={20}
                                className="input"
                                value={maxAdults}
                                onChange={(e) =>
                                  setMaxAdults(Math.max(1, Number(e.target.value) || 1))
                                }
                              />
                            </div>

                            <div className="field">
                              <label htmlFor="rm-children" className="field__label">
                                Max Children
                              </label>
                              <input
                                id="rm-children"
                                type="number"
                                min={0}
                                max={20}
                                className="input"
                                value={maxChildren}
                                onChange={(e) =>
                                  setMaxChildren(Math.max(0, Number(e.target.value) || 0))
                                }
                              />
                            </div>
                          </div>

                          <div className="">
                            <div className="field">
                              <label htmlFor="rm-beds" className="field__label">
                                Bed Details
                              </label>
                              <input
                                id="rm-beds"
                                type="text"
                                className="input"
                                value={bedDetails}
                                onChange={(e) => setBedDetails(e.target.value)}
                              />
                            </div>
                          </div>

                          <div className="field">
                            <label htmlFor="rm-desc" className="field__label">
                              Description
                            </label>
                            <textarea
                              id="rm-desc"
                              className="textarea"
                              value={description}
                              onChange={(e) => setDescription(e.target.value)}
                            />
                          </div>

                          <div className="field">
                            <label htmlFor="rm-features" className="field__label">
                              Room-Specific Amenities
                            </label>
                            <textarea
                              id="rm-features"
                              className="textarea"
                              value={featuresText}
                              onChange={(e) => setFeaturesText(e.target.value)}
                            />
                          </div>

                          <MultiImageUploadField
                            label="Room Photos"
                            items={photos}
                            onChange={setPhotos}
                            onTrackUpload={(publicId) =>
                              pendingPublicIdsRef.current.add(publicId)
                            }
                            defaultAltPrefix={name || "Hotel Ramodhya Room"}
                            renderExtraFields={(_photo, idx) => (
                              <div className="field">
                                <label
                                  htmlFor={`rm-photo-label-${idx}`}
                                  className="field__label"
                                >
                                  Photo label
                                </label>
                                <input
                                  id={`rm-photo-label-${idx}`}
                                  type="text"
                                  className="input"
                                  maxLength={120}
                                  placeholder="e.g. Bedroom"
                                  value={photos[idx]?.label || ""}
                                  onChange={(e) =>
                                    setPhotos((current) =>
                                      current.map((photo, index) =>
                                        index === idx
                                          ? { ...photo, label: e.target.value }
                                          : photo
                                      )
                                    )
                                  }
                                />
                              </div>
                            )}
                          />

                          {error ? (
                            <div className="alert alert--error" role="alert">
                              {error}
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
                                  ? "Create Room Type"
                                  : "Save Room"}
                            </button>
                          </div>
                        </form>
                      </div>
                    </div>
                  ) : null}

                  {tariffEditor ? (
                    <div
                      className="modal-backdrop"
                      role="presentation"
                      onClick={(e) => {
                        if (e.target === e.currentTarget && !tariffSubmitting) {
                          setTariffEditor(null);
                        }
                      }}
                    >
                      <div
                        className="modal-dialog"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="tariff-editor-title"
                      >
                        <div className="modal-head">
                          <h2 id="tariff-editor-title" className="modal-head__title">
                            {tariffEditor.mode === "create"
                              ? `Add Tariff Plan · ${tariffEditor.room.name}`
                              : `Edit Tariff Plan · ${tariffEditor.room.name}`}
                          </h2>
                          <button
                            type="button"
                            className="modal-close-btn"
                            aria-label="Close tariff editor"
                            disabled={tariffSubmitting}
                            onClick={() => setTariffEditor(null)}
                          >
                            <CloseIcon />
                          </button>
                        </div>

                        <form onSubmit={handleSaveTariff} className="modal-body" noValidate>
                          <div>
                            <div className="field__label" style={{ marginBottom: 6 }}>
                              Quick Meal Plan Presets
                            </div>
                            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                              {(["EP", "CP", "MAP"] as const).map((code) => (
                                <button
                                  key={code}
                                  type="button"
                                  className={`btn btn-sm ${mealPlanCode === code ? "btn-primary" : "btn-outline"
                                    }`}
                                  onClick={() => handleApplyTariffPreset(code)}
                                >
                                  {code} ({code === "EP" ? "Room Only" : code === "CP" ? "Breakfast" : "Breakfast & Dinner"})
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="form-grid-2">
                            <div className="field">
                              <label htmlFor="tf-code" className="field__label">
                                Meal Plan Code *
                              </label>
                              <input
                                id="tf-code"
                                type="text"
                                className="input"
                                placeholder="EP, CP, or MAP"
                                value={mealPlanCode}
                                onChange={(e) =>
                                  setMealPlanCode(e.target.value.toUpperCase())
                                }
                                required
                              />
                            </div>

                            <div className="field">
                              <label htmlFor="tf-rate" className="field__label">
                                Nightly Rate (INR per room/night) *
                              </label>
                              <input
                                id="tf-rate"
                                type="number"
                                min={0}
                                step={50}
                                className="input"
                                value={tariffRate}
                                onChange={(e) =>
                                  setTariffRate(Math.max(0, Number(e.target.value) || 0))
                                }
                                required
                              />
                            </div>
                          </div>

                          <div className="field">
                            <label htmlFor="tf-label" className="field__label">
                              Guest-Facing Plan Label *
                            </label>
                            <input
                              id="tf-label"
                              type="text"
                              className="input"
                              placeholder="e.g. Room with Breakfast (CP)"
                              value={tariffLabel}
                              onChange={(e) => setTariffLabel(e.target.value)}
                              required
                            />
                          </div>

                          <div className="field">
                            <label htmlFor="tf-inclusions" className="field__label">
                              Inclusions (one per line)
                            </label>
                            <textarea
                              id="tf-inclusions"
                              className="textarea"
                              placeholder="Morning breakfast included&#10;Complimentary Wi-Fi"
                              value={tariffInclusionsText}
                              onChange={(e) => setTariffInclusionsText(e.target.value)}
                            />
                          </div>

                          <div className="form-grid-2">
                            <div className="field">
                              <label htmlFor="tf-from" className="field__label">
                                Valid From (optional)
                              </label>
                              <input
                                id="tf-from"
                                type="date"
                                className="input"
                                value={tariffValidFrom}
                                onChange={(e) => setTariffValidFrom(e.target.value)}
                              />
                            </div>

                            <div className="field">
                              <label htmlFor="tf-to" className="field__label">
                                Valid To (optional, last night)
                              </label>
                              <input
                                id="tf-to"
                                type="date"
                                className="input"
                                value={tariffValidTo}
                                onChange={(e) => setTariffValidTo(e.target.value)}
                              />
                            </div>
                          </div>

                            <div className="form-grid-2">
                              <div className="field">
                                <label htmlFor="tf-active" className="field__label">
                                  Plan Status
                                </label>
                                <select
                                  id="tf-active"
                                  className="select"
                                  value={tariffActive ? "active" : "inactive"}
                                  onChange={(e) =>
                                    setTariffActive(e.target.value === "active")
                                  }
                                >
                                  <option value="active">Active (Selectable by guests)</option>
                                  <option value="inactive">Inactive (Hidden from guests)</option>
                                </select>
                              </div>

                              <div className="field">
                                <label htmlFor="tf-mode" className="field__label">
                                  Pricing Rule
                                </label>
                                <select
                                  id="tf-mode"
                                  className="select"
                                  value={tariffPricingMode}
                                  onChange={(e) =>
                                    setTariffPricingMode(
                                      e.target.value === "addon" ? "addon" : "package"
                                    )
                                  }
                                >
                                  <option value="package">Full Room + Meal Package</option>
                                  <option value="addon">Additional Meal Add-on (+ Base Rate)</option>
                                </select>
                              </div>
                            </div>

                            <label
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 8,
                                fontSize: "0.875rem",
                                fontWeight: 500,
                                color: "var(--ink-dark)",
                                cursor: "pointer",
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={tariffDefault}
                                onChange={(e) => setTariffDefault(e.target.checked)}
                              />
                              <span>Set as default meal plan for this room</span>
                            </label>

                            {isTariffExpired(tariffValidTo, today) ? (
                              <div className="alert alert--warning" role="status">
                                This tariff expired on{" "}
                                <strong>{formatDisplayDate(tariffValidTo)}</strong> and will
                                not apply to current or future guest stays until Valid To is
                                updated or cleared.
                              </div>
                            ) : null}

                            {tariffError ? (
                              <div className="alert alert--error" role="alert">
                                {tariffError}
                              </div>
                            ) : null}

                            <div className="modal-foot" style={{ margin: "0 -18px -18px" }}>
                              <button
                                type="button"
                                className="btn btn-outline"
                                disabled={tariffSubmitting}
                                onClick={() => setTariffEditor(null)}
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                className="btn btn-primary"
                                disabled={tariffSubmitting}
                              >
                                {tariffSubmitting ? "Saving..." : "Save Tariff Plan"}
                              </button>
                            </div>
                        </form>
                      </div>
                    </div>
                  ) : null}

                  {confirmDeleteTariff ? (
                    <div
                      className="modal-backdrop"
                      role="presentation"
                      onClick={(e) => {
                        if (e.target === e.currentTarget && !tariffSubmitting) {
                          setConfirmDeleteTariff(null);
                        }
                      }}
                    >
                      <div
                        className="modal-dialog modal-dialog--sm"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="tariff-delete-title"
                      >
                        <div className="modal-head">
                          <h2 id="tariff-delete-title" className="modal-head__title">
                            Remove Tariff Plan
                          </h2>
                          <button
                            type="button"
                            className="modal-close-btn"
                            aria-label="Close delete confirmation"
                            disabled={tariffSubmitting}
                            onClick={() => setConfirmDeleteTariff(null)}
                          >
                            <CloseIcon />
                          </button>
                        </div>
                        <div className="modal-body">
                          <p>
                            Remove <strong>{confirmDeleteTariff.tariff.label}</strong> from{" "}
                            <strong>{confirmDeleteTariff.room.name}</strong>? Existing
                            enquiries and bookings will keep their quoted snapshot.
                          </p>
                        </div>
                        <div className="modal-foot">
                          <button
                            type="button"
                            className="btn btn-outline"
                            disabled={tariffSubmitting}
                            onClick={() => setConfirmDeleteTariff(null)}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger-solid"
                            disabled={tariffSubmitting}
                            onClick={() => void handleDeleteTariff()}
                          >
                            {tariffSubmitting ? "Removing..." : "Remove Plan"}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </>
                );
}