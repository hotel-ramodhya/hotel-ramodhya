import type {
  AmenityCategory,
  AmenityItem,
  AttractionItem,
  AvailabilityResponse,
  Booking,
  BookingSource,
  DashboardResponse,
  Enquiry,
  EnquiryStatus,
  GoogleReviewItem,
  GoogleReviewsSettings,
  MediaRef,
  PaginationMeta,
  PricingBreakdown,
  RoomTariff,
  RoomType,
  StaffUser,
  UploadedImage,
  WebsiteSettings,
} from "./types";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL?.trim() || "http://localhost:4000"
).replace(/\/+$/, "");

export const SOCKET_URL = (
  process.env.NEXT_PUBLIC_SOCKET_URL?.trim() || API_BASE_URL
).replace(/\/+$/, "");

let inMemoryCsrfToken: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setCsrfToken(token: string | null) {
  inMemoryCsrfToken = token;
}

export function getCsrfToken(): string | null {
  return inMemoryCsrfToken;
}

export function setOnUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorizedCallback = handler;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = "API_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipUnauthorizedHandler?: boolean } = {}
): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers || {});
  headers.set("Accept", "application/json");

  if (options.body && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  if (
    inMemoryCsrfToken &&
    method !== "GET" &&
    method !== "HEAD" &&
    method !== "OPTIONS"
  ) {
    headers.set("X-CSRF-Token", inMemoryCsrfToken);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      method,
      headers,
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      0,
      "Unable to reach the Hotel Ramodhya server. Please check your connection and try again.",
      "NETWORK_ERROR"
    );
  }

  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
    message?: string;
    code?: string;
  };

  if (!response.ok) {
    if (response.status === 401 && !options.skipUnauthorizedHandler) {
      inMemoryCsrfToken = null;
      onUnauthorizedCallback?.();
    }
    throw new ApiError(
      response.status,
      data.error || data.message || `Request failed (${response.status}).`,
      data.code || "API_ERROR"
    );
  }

  return data as T;
}

function extractDownloadFilename(
  contentDisposition: string | null,
  fallback: string
): string {
  if (!contentDisposition) return fallback;
  const match =
    /filename\*=UTF-8''([^;]+)|filename="([^"]+)"|filename=([^;]+)/i.exec(
      contentDisposition
    );
  const raw = match?.[1] || match?.[2] || match?.[3];
  if (!raw) return fallback;
  try {
    return decodeURIComponent(raw.trim());
  } catch {
    return raw.trim();
  }
}

async function downloadPdfFile(
  path: string,
  fallbackFilename: string
): Promise<string> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: "GET",
      headers: { Accept: "application/pdf, application/json" },
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      0,
      "Unable to reach the Hotel Ramodhya server. Please try again.",
      "NETWORK_ERROR"
    );
  }

  if (!response.ok) {
    if (response.status === 401) {
      inMemoryCsrfToken = null;
      onUnauthorizedCallback?.();
    }
    const data = (await response.json().catch(() => ({}))) as {
      error?: string;
      message?: string;
      code?: string;
    };
    throw new ApiError(
      response.status,
      data.error ||
        data.message ||
        `Unable to generate PDF (${response.status}).`,
      data.code || "PDF_ERROR"
    );
  }

  const blob = await response.blob();
  const filename = extractDownloadFilename(
    response.headers.get("content-disposition"),
    fallbackFilename
  );

  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    window.URL.revokeObjectURL(objectUrl);
  }, 1500);

  return filename;
}

export const adminApi = {
  // Auth
  getSession() {
    return apiRequest<{
      authenticated: boolean;
      user: StaffUser;
      csrfToken: string;
    }>("/api/admin/auth/session", { skipUnauthorizedHandler: true });
  },

  login(email: string, password: string) {
    return apiRequest<{ user: StaffUser; csrfToken: string }>(
      "/api/admin/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ email, password }),
        skipUnauthorizedHandler: true,
      }
    );
  },

  logout() {
    return apiRequest<{ ok: boolean }>("/api/admin/auth/logout", {
      method: "POST",
    });
  },

  changePassword(
    currentPassword: string,
    newPassword: string,
    confirmPassword: string
  ) {
    return apiRequest<{ ok: boolean; message: string; csrfToken: string }>(
      "/api/admin/auth/change-password",
      {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      }
    );
  },

  forgotPassword(email: string) {
    return apiRequest<{ ok: boolean; message: string }>(
      "/api/admin/auth/forgot-password",
      {
        method: "POST",
        body: JSON.stringify({ email }),
        skipUnauthorizedHandler: true,
      }
    );
  },

  resetPassword(token: string, newPassword: string) {
    return apiRequest<{ ok: boolean; message: string }>(
      "/api/admin/auth/reset-password",
      {
        method: "POST",
        body: JSON.stringify({ token, newPassword }),
        skipUnauthorizedHandler: true,
      }
    );
  },

  // Dashboard
  getDashboard() {
    return apiRequest<DashboardResponse>("/api/admin/dashboard");
  },

  // Availability
  getAvailability(checkIn: string, checkOut: string) {
    const qs = new URLSearchParams({ checkIn, checkOut }).toString();
    return apiRequest<AvailabilityResponse>(`/api/admin/availability?${qs}`);
  },

  // Bookings
  listBookings(params: {
    search?: string;
    scope?: string;
    date?: string;
    roomTypeId?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params.search) qs.set("search", params.search);
    if (params.scope && params.scope !== "all") qs.set("scope", params.scope);
    if (params.date) qs.set("date", params.date);
    if (params.roomTypeId && params.roomTypeId !== "all") {
      qs.set("roomTypeId", params.roomTypeId);
    }
    if (params.status && params.status !== "all") {
      qs.set("status", params.status);
    }
    if (params.page) qs.set("page", String(params.page));
    if (params.limit) qs.set("limit", String(params.limit));
    return apiRequest<{
      today: string;
      items: Booking[];
      pagination: PaginationMeta;
    }>(`/api/admin/bookings?${qs.toString()}`);
  },

  getBooking(id: string) {
    return apiRequest<{ booking: Booking }>(`/api/admin/bookings/${id}`);
  },

  getBookingQuote(params: {
    roomTypeId: string;
    tariffId?: string;
    enquiryId?: string;
    checkIn: string;
    checkOut: string;
    quantity: number;
    customRoomPrice?: number;
    applyGst?: boolean;
  }) {
    const qs = new URLSearchParams({
      roomTypeId: params.roomTypeId,
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      quantity: String(params.quantity),
    });
    if (params.tariffId) qs.set("tariffId", params.tariffId);
    if (params.enquiryId) qs.set("enquiryId", params.enquiryId);
    if (params.customRoomPrice !== undefined) {
      qs.set("customRoomPrice", String(params.customRoomPrice));
    }
    if (params.applyGst !== undefined) {
      qs.set("applyGst", String(params.applyGst));
    }
    return apiRequest<{
      pricing: PricingBreakdown;
      tariffApplicable: boolean;
      tariffError?: string;
    }>(`/api/admin/bookings/quote?${qs.toString()}`);
  },

  createBooking(payload: {
    guestName: string;
    phone?: string;
    email?: string;
    roomTypeId: string;
    tariffId?: string;
    checkIn: string;
    checkOut: string;
    quantity: number;
    adults?: number;
    children?: number;
    source?: BookingSource;
    internalNotes?: string;
    customRoomPrice?: number;
    applyGst?: boolean;
    advancePaid?: number;
    idempotencyKey?: string;
  }) {
    return apiRequest<{ booking: Booking }>("/api/admin/bookings", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateBooking(
    id: string,
    payload: {
      roomTypeId: string;
      tariffId?: string;
      checkIn: string;
      checkOut: string;
      quantity: number;
      source?: string;
      internalNotes: string;
      customRoomPrice?: number;
      applyGst?: boolean;
    }
  ) {
    return apiRequest<{ booking: Booking }>(`/api/admin/bookings/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  recordBookingPayment(
    id: string,
    payload: {
      amount: number;
      method?: string;
      note?: string;
      idempotencyKey?: string;
    }
  ) {
    return apiRequest<{ booking: Booking }>(`/api/admin/bookings/${id}/payments`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  cancelBooking(id: string) {
    return apiRequest<{ booking: Booking }>(`/api/admin/bookings/${id}/cancel`, {
      method: "POST",
    });
  },

  downloadBookingVoucherPdf(id: string, reference?: string) {
    const safeRef = (reference || id).replace(/[^A-Za-z0-9_-]/g, "-");
    return downloadPdfFile(
      `/api/admin/bookings/${id}/voucher-pdf`,
      `Hotel-Ramodhya-Voucher-${safeRef}.pdf`
    );
  },

  // Enquiries
  listEnquiries(params: {
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params.status && params.status !== "all") {
      qs.set("status", params.status);
    }
    if (params.search) qs.set("search", params.search);
    if (params.page) qs.set("page", String(params.page));
    if (params.limit) qs.set("limit", String(params.limit));
    return apiRequest<{
      items: Enquiry[];
      newCount: number;
      pagination: PaginationMeta;
    }>(`/api/admin/enquiries?${qs.toString()}`);
  },

  getEnquiry(id: string) {
    return apiRequest<{ enquiry: Enquiry }>(`/api/admin/enquiries/${id}`);
  },

  updateEnquiry(
    id: string,
    payload: { status?: EnquiryStatus; internalNotes?: string }
  ) {
    return apiRequest<{ enquiry: Enquiry }>(`/api/admin/enquiries/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  downloadEnquirySummaryPdf(id: string, reference?: string) {
    const safeRef = (reference || id).replace(/[^A-Za-z0-9_-]/g, "-");
    return downloadPdfFile(
      `/api/admin/enquiries/${id}/summary-pdf`,
      `Hotel-Ramodhya-Enquiry-${safeRef}.pdf`
    );
  },

  confirmEnquiryAsBooking(
    id: string,
    payload: {
      guestName: string;
      phone: string;
      email?: string;
      roomTypeId: string;
      tariffId?: string;
      checkIn: string;
      checkOut: string;
      quantity: number;
      adults?: number;
      children?: number;
      internalNotes?: string;
      customRoomPrice?: number;
      applyGst?: boolean;
      advancePaid?: number;
      idempotencyKey?: string;
    }
  ) {
    return apiRequest<{ booking: Booking; enquiry: Enquiry }>(
      `/api/admin/enquiries/${id}/confirm`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  },

  // Rooms
  listRooms() {
    return apiRequest<{ items: RoomType[] }>("/api/admin/rooms");
  },

  createRoom(payload: {
    name: string;
    slug: string;
    isPublished: boolean;
    inventoryCount: number;
    maxAdults: number;
    maxChildren: number;
    bedDetails: string;
    displayedRate: number;
    shortSummary?: string;
    description: string;
    features: string[];
    photos: MediaRef[];
  }) {
    return apiRequest<{ room: RoomType }>("/api/admin/rooms", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateRoom(
    id: string,
    payload: {
      name: string;
      slug: string;
      isPublished: boolean;
      inventoryCount: number;
      maxAdults: number;
      maxChildren: number;
      bedDetails: string;
      displayedRate: number;
      shortSummary?: string;
      description: string;
      features: string[];
      photos: MediaRef[];
    }
  ) {
    return apiRequest<{ room: RoomType }>(`/api/admin/rooms/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  toggleRoomVisibility(id: string) {
    return apiRequest<{ room: RoomType }>(
      `/api/admin/rooms/${id}/toggle-visibility`,
      { method: "POST" }
    );
  },

  // Room Tariffs
  createRoomTariff(
    roomId: string,
    payload: {
      mealPlanCode: string;
      label: string;
      inclusions: string[];
      nightlyRate: number;
      pricingMode?: "package" | "addon";
      validFrom?: string | null;
      validTo?: string | null;
      isActive: boolean;
      isDefault: boolean;
      sortOrder?: number;
    }
  ) {
    return apiRequest<{ tariff: RoomTariff }>(
      `/api/admin/rooms/${roomId}/tariffs`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  },

  updateRoomTariff(
    roomId: string,
    tariffId: string,
    payload: {
      mealPlanCode: string;
      label: string;
      inclusions: string[];
      nightlyRate: number;
      pricingMode?: "package" | "addon";
      validFrom?: string | null;
      validTo?: string | null;
      isActive: boolean;
      isDefault: boolean;
      sortOrder?: number;
    }
  ) {
    return apiRequest<{ tariff: RoomTariff }>(
      `/api/admin/rooms/${roomId}/tariffs/${tariffId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    );
  },

  toggleRoomTariff(roomId: string, tariffId: string) {
    return apiRequest<{ tariff: RoomTariff }>(
      `/api/admin/rooms/${roomId}/tariffs/${tariffId}/toggle`,
      { method: "POST" }
    );
  },

  deleteRoomTariff(roomId: string, tariffId: string) {
    return apiRequest<{ ok: boolean }>(
      `/api/admin/rooms/${roomId}/tariffs/${tariffId}`,
      { method: "DELETE" }
    );
  },

  // Attractions
  listAttractions() {
    return apiRequest<{ items: AttractionItem[] }>("/api/admin/attractions");
  },

  createAttraction(payload: {
    title: string;
    placeName?: string;
    mapDestination?: string;
    mapUrl?: string;
    roadDistanceKm?: number | null;
    subtitle?: string;
    image?: MediaRef | null;
    isPublished: boolean;
    showOnHome: boolean;
  }) {
    return apiRequest<{ attraction: AttractionItem }>(
      "/api/admin/attractions",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  },

  updateAttraction(
    id: string,
    payload: {
      title: string;
      placeName?: string;
      mapDestination?: string;
      mapUrl?: string;
      roadDistanceKm?: number | null;
      subtitle?: string;
      image?: MediaRef | null;
      isPublished: boolean;
      showOnHome: boolean;
    }
  ) {
    return apiRequest<{ attraction: AttractionItem }>(
      `/api/admin/attractions/${id}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    );
  },

  toggleAttractionVisibility(id: string) {
    return apiRequest<{ attraction: AttractionItem }>(
      `/api/admin/attractions/${id}/toggle-visibility`,
      { method: "POST" }
    );
  },

  deleteAttraction(id: string) {
    return apiRequest<{ ok: boolean }>(`/api/admin/attractions/${id}`, {
      method: "DELETE",
    });
  },

  reorderAttractions(orderedIds: string[]) {
    return apiRequest<{ items: AttractionItem[] }>(
      "/api/admin/attractions/reorder",
      {
        method: "POST",
        body: JSON.stringify({ orderedIds }),
      }
    );
  },

  // Amenities & Categories
  listAmenities() {
    return apiRequest<{ categories: AmenityCategory[]; items: AmenityItem[] }>(
      "/api/admin/amenities"
    );
  },

  createAmenity(payload: {
    name: string;
    description: string;
    categoryId: string;
    icon: MediaRef;
    showOnHome: boolean;
    isVisible: boolean;
  }) {
    return apiRequest<{ amenity: AmenityItem }>("/api/admin/amenities", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateAmenity(
    id: string,
    payload: {
      name: string;
      description: string;
      categoryId: string;
      icon: MediaRef;
      showOnHome: boolean;
      isVisible: boolean;
    }
  ) {
    return apiRequest<{ amenity: AmenityItem }>(`/api/admin/amenities/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  deleteAmenity(id: string) {
    return apiRequest<{ ok: boolean }>(`/api/admin/amenities/${id}`, {
      method: "DELETE",
    });
  },

  reorderAmenities(orderedIds: string[]) {
    return apiRequest<{ categories: AmenityCategory[]; items: AmenityItem[] }>(
      "/api/admin/amenities/reorder",
      {
        method: "POST",
        body: JSON.stringify({ orderedIds }),
      }
    );
  },

  createAmenityCategory(payload: { name: string }) {
    return apiRequest<{ category: AmenityCategory }>(
      "/api/admin/amenities/categories",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  },

  updateAmenityCategory(id: string, payload: { name: string }) {
    return apiRequest<{ category: AmenityCategory }>(
      `/api/admin/amenities/categories/${id}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    );
  },

  reorderAmenityCategories(orderedIds: string[]) {
    return apiRequest<{ categories: AmenityCategory[] }>(
      "/api/admin/amenities/categories/reorder",
      {
        method: "POST",
        body: JSON.stringify({ orderedIds }),
      }
    );
  },

  deleteAmenityCategory(id: string) {
    return apiRequest<{ ok: boolean }>(
      `/api/admin/amenities/categories/${id}`,
      {
        method: "DELETE",
      }
    );
  },

  // Settings
  getSettings() {
    return apiRequest<{ settings: WebsiteSettings | null }>("/api/admin/settings");
  },

  updateSettings(payload: WebsiteSettings) {
    return apiRequest<{ settings: WebsiteSettings }>("/api/admin/settings", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  // Google Reviews
  getGoogleReviews() {
    return apiRequest<{
      settings: GoogleReviewsSettings;
      items: GoogleReviewItem[];
    }>("/api/admin/google-reviews");
  },

  updateGoogleReviewsSettings(payload: GoogleReviewsSettings) {
    return apiRequest<{ settings: GoogleReviewsSettings }>(
      "/api/admin/google-reviews/settings",
      {
        method: "PUT",
        body: JSON.stringify(payload),
      }
    );
  },

  createGoogleReview(payload: {
    reviewerName: string;
    rating: number;
    reviewText: string;
    reviewDate?: string;
    isPublished: boolean;
  }) {
    return apiRequest<{ review: GoogleReviewItem }>(
      "/api/admin/google-reviews",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    );
  },

  updateGoogleReview(
    id: string,
    payload: {
      reviewerName: string;
      rating: number;
      reviewText: string;
      reviewDate?: string;
      isPublished: boolean;
    }
  ) {
    return apiRequest<{ review: GoogleReviewItem }>(
      `/api/admin/google-reviews/${id}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    );
  },

  toggleGoogleReviewVisibility(id: string) {
    return apiRequest<{ review: GoogleReviewItem }>(
      `/api/admin/google-reviews/${id}/toggle-visibility`,
      { method: "POST" }
    );
  },

  reorderGoogleReviews(orderedIds: string[]) {
    return apiRequest<{ items: GoogleReviewItem[] }>(
      "/api/admin/google-reviews/reorder",
      {
        method: "POST",
        body: JSON.stringify({ orderedIds }),
      }
    );
  },

  deleteGoogleReview(id: string) {
    return apiRequest<{ ok: boolean }>(`/api/admin/google-reviews/${id}`, {
      method: "DELETE",
    });
  },

  // Media (Cloudinary)
  uploadImage(
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<UploadedImage> {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append("file", file);

      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API_BASE_URL}/api/admin/media/upload`);
      xhr.withCredentials = true;
      xhr.setRequestHeader("Accept", "application/json");
      if (inMemoryCsrfToken) {
        xhr.setRequestHeader("X-CSRF-Token", inMemoryCsrfToken);
      }

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      };

      xhr.onload = () => {
        let parsed: { image?: UploadedImage; error?: string; code?: string } = {};
        try {
          parsed = JSON.parse(xhr.responseText || "{}");
        } catch {
          parsed = {};
        }

        if (xhr.status === 401) {
          inMemoryCsrfToken = null;
          onUnauthorizedCallback?.();
          reject(
            new ApiError(
              401,
              parsed.error || "Session expired. Please sign in again.",
              "UNAUTHORIZED"
            )
          );
          return;
        }

        if (xhr.status >= 200 && xhr.status < 300 && parsed.image) {
          resolve(parsed.image);
        } else {
          reject(
            new ApiError(
              xhr.status,
              parsed.error || "Image upload failed.",
              parsed.code || "UPLOAD_ERROR"
            )
          );
        }
      };

      xhr.onerror = () => {
        reject(
          new ApiError(
            0,
            "Network error while uploading image.",
            "NETWORK_ERROR"
          )
        );
      };

      xhr.send(formData);
    });
  },

  cleanupUnattachedMedia(publicIds: string[]) {
    if (publicIds.length === 0) return Promise.resolve({ deleted: [] });
    return apiRequest<{ deleted: string[] }>("/api/admin/media/cleanup", {
      method: "POST",
      body: JSON.stringify({ publicIds }),
    });
  },
};
