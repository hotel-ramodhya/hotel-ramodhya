import { cache } from "react";
import type { AmenityCategoryGroup, AmenityItem } from "@/data/amenities";
import { ATTRACTIONS, type AttractionItem } from "@/data/attractions";
import { FULL_GALLERY_IMAGES, HOME_GALLERY_IMAGES, type GalleryImage } from "@/data/gallery";
import {
  HOME_HERO_SLIDES,
  ROOMS,
  type HeroSlide,
  type PricingBreakdown,
  type RoomItem,
  type RoomTariffItem,
} from "@/data/rooms";
import { SITE_CONFIG } from "@/data/site";

export interface PublicSiteSettings {
  name: string;
  locality: string;
  shortAddress: string;
  address: string;
  phonePrimary: string;
  phoneSecondary: string;
  email: string;
  whatsappUrl: string;
  directionsUrl: string;
  mapsEmbedUrl: string;
  priceRange: string;
  footerAbout: string;
  checkInTime: string;
  checkOutTime: string;
  earlyCheckInPolicy: string;
  cancellationPolicy: string;
  logo: string;
  brandLogo: string;
  ogImage: string;
  legalTagline: string;
  poweredByUrl: string;
  region: string;
  postalCode: string;
  country: string;
  geo: {
    latitude: string;
    longitude: string;
  };
  sameAs: readonly string[];
  heroSlides: HeroSlide[];
  homeGallery: GalleryImage[];
  fullGallery: GalleryImage[];
}

export interface PublicRoomsCatalogResult {
  ok: boolean;
  rooms: RoomItem[];
  error?: string;
}
export interface PublicAmenitiesResult {
  ok: boolean;
  categories: AmenityCategoryGroup[];
  amenities: AmenityItem[];
  homeAmenities: AmenityItem[];
  error?: string;
}

export interface PublicGoogleReviewItem {
  id: string;
  reviewerName: string;
  rating: number;
  reviewText: string;
  reviewDate: string;
}

export interface PublicGoogleReviewsData {
  showOnHome: boolean;
  overallRating: number;
  totalReviewCount: number | null;
  mapsListingUrl: string;
  writeReviewUrl: string;
  reviews: PublicGoogleReviewItem[];
}

export interface PublicBootstrapData {
  rooms: RoomItem[];
  amenityCategories: AmenityCategoryGroup[];
  homeAmenities: AmenityItem[];
  allAmenities: AmenityItem[];
  amenitiesOk: boolean;
  amenitiesError?: string;
  attractions: AttractionItem[];
  settings: PublicSiteSettings;
  googleReviews: PublicGoogleReviewsData;
}

async function fetchJson<T>(path: string, timeoutMs = 8000): Promise<T | null> {
  const baseUrl = getPublicApiBaseUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}${path}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const DEFAULT_GOOGLE_MAPS_LISTING_URL =
  "https://maps.app.goo.gl/4hv3N1WHDKXTx2iW8";

function getFallbackGoogleReviews(): PublicGoogleReviewsData {
  return {
    showOnHome: false,
    overallRating: 4.6,
    totalReviewCount: null,
    mapsListingUrl: DEFAULT_GOOGLE_MAPS_LISTING_URL,
    writeReviewUrl: "",
    reviews: [],
  };
}

function mapGoogleReviewsDto(
  dto?: Partial<PublicGoogleReviewsData> | null
): PublicGoogleReviewsData {
  if (!dto) return getFallbackGoogleReviews();
  const ratingNum = Number(dto.overallRating ?? 4.6);
  const overallRating = Number.isFinite(ratingNum)
    ? Math.min(5, Math.max(1, Math.round(ratingNum * 10) / 10))
    : 4.6;
  const totalReviewCount =
    typeof dto.totalReviewCount === "number" &&
    Number.isInteger(dto.totalReviewCount) &&
    dto.totalReviewCount >= 0
      ? dto.totalReviewCount
      : null;

  return {
    showOnHome: Boolean(dto.showOnHome),
    overallRating,
    totalReviewCount,
    mapsListingUrl: dto.mapsListingUrl?.trim() || DEFAULT_GOOGLE_MAPS_LISTING_URL,
    writeReviewUrl: dto.writeReviewUrl?.trim() || "",
    reviews: Array.isArray(dto.reviews)
      ? dto.reviews.map((r) => ({
          id: String(r.id),
          reviewerName: String(r.reviewerName || ""),
          rating: Math.max(1, Math.min(5, Math.round(Number(r.rating) || 5))),
          reviewText: String(r.reviewText || ""),
          reviewDate: String(r.reviewDate || ""),
        }))
      : [],
  };
}

export const fetchPublicBootstrap = cache(async (): Promise<PublicBootstrapData> => {
  const data = await fetchJson<{
    rooms?: BackendRoomDto[];
    amenityCategories?: BackendAmenityCategoryDto[];
    amenities?: BackendAmenityDto[];
    attractions?: BackendAttractionDto[];
    settings?: BackendSettingsDto | null;
    googleReviews?: Partial<PublicGoogleReviewsData> | null;
  }>("/api/public/bootstrap");

  if (!data) {
    return {
      rooms: ROOMS,
      amenityCategories: [],
      homeAmenities: [],
      allAmenities: [],
      amenitiesOk: false,
      amenitiesError: "Unable to load hotel amenities right now. Please try again.",
      attractions: ATTRACTIONS,
      settings: getFallbackSettings(),
      googleReviews: getFallbackGoogleReviews(),
    };
  }

  const rooms = data.rooms ? data.rooms.map(mapRoomDto) : ROOMS;
  const amenitiesOk = Array.isArray(data.amenities);
  const allAmenities: AmenityItem[] = amenitiesOk
    ? (data.amenities || []).map(mapAmenityDto)
    : [];
  const amenityCategories = Array.isArray(data.amenityCategories)
    ? mapAmenityCategories(data.amenityCategories)
    : [];
  const homeAmenities = amenitiesOk ? extractHomeAmenities(allAmenities) : [];

  const attractions: AttractionItem[] =
    data.attractions && data.attractions.length > 0
      ? data.attractions.map(mapAttractionDto)
      : data.attractions
      ? []
      : ATTRACTIONS;

  return {
    rooms,
    amenityCategories,
    homeAmenities,
    allAmenities,
    amenitiesOk,
    amenitiesError: amenitiesOk
      ? undefined
      : "Unable to load hotel amenities right now. Please try again.",
    attractions,
    settings: mapSettingsDto(data.settings ?? null),
    googleReviews: mapGoogleReviewsDto(data.googleReviews),
  };
});

export async function fetchPublicAmenities(
  signal?: AbortSignal
): Promise<PublicAmenitiesResult> {
  const baseUrl = getPublicApiBaseUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  const activeSignal = signal || controller.signal;

  try {
    const res = await fetch(`${baseUrl}/api/public/amenities`, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: activeSignal,
    });
    if (!res.ok) {
      return {
        ok: false,
        categories: [],
        amenities: [],
        homeAmenities: [],
        error: "Unable to load hotel amenities right now. Please try again.",
      };
    }

    const data = (await res.json()) as {
      amenityCategories?: BackendAmenityCategoryDto[];
      amenities?: BackendAmenityDto[];
    };
    const categories = mapAmenityCategories(data.amenityCategories);
    const amenities = (data.amenities || []).map(mapAmenityDto);

    return {
      ok: true,
      categories,
      amenities,
      homeAmenities: extractHomeAmenities(amenities),
    };
  } catch (err) {
    if ((err as Error)?.name === "AbortError" && signal?.aborted) {
      throw err;
    }
    return {
      ok: false,
      categories: [],
      amenities: [],
      homeAmenities: [],
      error: "Unable to reach the hotel server to load amenities. Please try again.",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchPublicRoomsCatalog(
  signal?: AbortSignal
): Promise<PublicRoomsCatalogResult> {
  const baseUrl = getPublicApiBaseUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  const activeSignal = signal || controller.signal;

  try {
    const res = await fetch(`${baseUrl}/api/public/rooms`, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: activeSignal,
    });
    if (!res.ok) {
      return {
        ok: false,
        rooms: [],
        error: "Unable to load rooms right now. Please try again.",
      };
    }
    const data = (await res.json()) as { rooms?: BackendRoomDto[] };
    return {
      ok: true,
      rooms: (data.rooms || []).map(mapRoomDto),
    };
  } catch (err) {
    if ((err as Error)?.name === "AbortError" && signal?.aborted) {
      throw err;
    }
    return {
      ok: false,
      rooms: [],
      error: "Unable to reach the hotel server to load rooms. Please try again.",
    };
  } finally {
    clearTimeout(timer);
  }
}

export function getPublicApiBaseUrl(): string {
  const serverUrl = process.env.BACKEND_API_URL?.trim();
  const publicUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  return (serverUrl || publicUrl || "http://localhost:4000").replace(
    /\/+$/,
    ""
  );
}

interface BackendRoomDto {
  id?: string;
  slug: string;
  name: string;
  hotelName?: string;
  maxAdults?: number;
  maxChildren?: number;
  bedDetails?: string;
  displayedRate?: number;
  displayedPricing?: PricingBreakdown;
  cardImage?: string;
  cardImageAlt?: string;
  breadcrumbImage?: string;
  bookingUrl?: string;
  shortSummary?: string;
  description?: string;
  highlights?: string[];
  features?: string[];
  galleryImages?: { src: string; alt: string; label?: string }[];
  tariffs?: RoomTariffItem[];
  seo?: RoomItem["seo"];
}

interface BackendAmenityDto {
  id?: string;
  name: string;
  description?: string;
  icon: string;
  showOnHome: boolean;
  categoryId?: string;
  categoryName?: string;
}

interface BackendAmenityCategoryDto {
  id: string;
  name: string;
  sortOrder: number;
  amenities?: BackendAmenityDto[];
}

function mapAmenityDto(dto: BackendAmenityDto): AmenityItem {
  return {
    id: dto.id,
    name: dto.name,
    description: dto.description || "",
    icon: dto.icon || "",
    categoryId: dto.categoryId,
    categoryName: dto.categoryName,
    showOnHome: Boolean(dto.showOnHome),
  };
}

function mapAmenityCategories(
  categories?: BackendAmenityCategoryDto[]
): AmenityCategoryGroup[] {
  if (!Array.isArray(categories)) return [];
  return categories
    .map((category) => ({
      id: category.id,
      name: category.name,
      sortOrder: Number(category.sortOrder ?? 0),
      amenities: Array.isArray(category.amenities)
        ? category.amenities.map(mapAmenityDto)
        : [],
    }))
    .filter((category) => category.amenities.length > 0);
}

function extractHomeAmenities(amenities: AmenityItem[]): AmenityItem[] {
  const flagged = amenities.filter((amenity) => amenity.showOnHome);
  return (flagged.length > 0 ? flagged : amenities).slice(0, 6);
}

interface BackendAttractionDto {
  id: string;
  title: string;
  placeName?: string;
  mapDestination?: string;
  mapUrl?: string;
  roadDistanceKm?: number | null;
  subtitle?: string;
  image?: string;
  imageAlt?: string;
  showOnHome?: boolean;
}

interface BackendSettingsDto {
  hotelName?: string;
  locality?: string;
  shortAddress?: string;
  address?: string;
  phonePrimary?: string;
  phoneSecondary?: string;
  email?: string;
  whatsappUrl?: string;
  directionsUrl?: string;
  mapsEmbedUrl?: string;
  priceRange?: string;
  footerAbout?: string;
  checkInTime?: string;
  checkOutTime?: string;
  earlyCheckInPolicy?: string;
  cancellationPolicy?: string;
  heroSlides?: HeroSlide[];
  gallery?: Array<{ src: string; alt: string; showOnHome?: boolean }>;
}

function mapRoomDto(dto: BackendRoomDto): RoomItem {
  const fallback = ROOMS.find((r) => r.slug === dto.slug) || ROOMS[0];
  return {
    id: dto.id,
    slug: dto.slug,
    name: dto.name,
    hotelName: dto.hotelName || SITE_CONFIG.name,
    maxAdults: dto.maxAdults ?? fallback?.maxAdults ?? 2,
    maxChildren: dto.maxChildren ?? fallback?.maxChildren ?? 1,
    bedDetails: dto.bedDetails || fallback?.bedDetails || "Double / King Bed",
    displayedRate: dto.displayedRate ?? fallback?.displayedRate ?? 2400,
    displayedPricing: dto.displayedPricing,
    cardImage:
      dto.cardImage ||
      dto.galleryImages?.[0]?.src ||
      fallback?.cardImage ||
      "/images/uploads/s_4931/premium_deluxe_room_1__3621.webp",
    cardImageAlt: dto.cardImageAlt || dto.name,
    breadcrumbImage:
      dto.breadcrumbImage ||
      dto.cardImage ||
      fallback?.breadcrumbImage ||
      "/images/uploads/s_4931/831_premium_deluxe_room_3_.webp",
    bookingUrl: dto.bookingUrl || fallback?.bookingUrl || "",
    shortSummary: dto.shortSummary || dto.description || "",
    description: dto.description || dto.shortSummary || "",
    highlights:
      dto.highlights && dto.highlights.length > 0
        ? dto.highlights
        : (dto.features || []).slice(0, 4),
    features: dto.features || [],
    galleryImages:
      dto.galleryImages && dto.galleryImages.length > 0
        ? dto.galleryImages
        : [
            {
              src:
                dto.cardImage ||
                fallback?.cardImage ||
                "/images/uploads/s_4931/premium_deluxe_room_1__3621.webp",
              alt: dto.name,
            },
          ],
    tariffs: dto.tariffs || [],
    seo: dto.seo || {
      title: `${dto.name} | ${SITE_CONFIG.name}`,
      description: dto.shortSummary || dto.description || "",
      keywords: `${dto.name}, Hotel Ramodhya, Ayodhya`,
      ogTitle: `${dto.name} | ${SITE_CONFIG.name}`,
      ogDescription: dto.shortSummary || "",
      h1: dto.name,
      h2: "Comfortable Stay on Ram Path, Ayodhya",
    },
  };
}

function mapAttractionDto(dto: BackendAttractionDto): AttractionItem {
  return {
    id: dto.id,
    title: dto.title,
    placeName: dto.placeName || dto.mapDestination || dto.title,
    mapDestination: dto.mapDestination || dto.placeName || dto.title,
    roadDistanceKm:
      typeof dto.roadDistanceKm === "number" &&
      Number.isFinite(dto.roadDistanceKm)
        ? dto.roadDistanceKm
        : null,
    subtitle: dto.subtitle || "Ram Path, Ayodhya",
    image: dto.image || "",
    alt: dto.imageAlt || dto.title,
    mapUrl: dto.mapUrl || "",
    showOnHome: Boolean(dto.showOnHome),
  };
}

function getFallbackSettings(): PublicSiteSettings {
  return {
    name: SITE_CONFIG.name,
    locality: SITE_CONFIG.locality,
    shortAddress: SITE_CONFIG.shortAddress,
    address: SITE_CONFIG.address,
    phonePrimary: SITE_CONFIG.phonePrimary,
    phoneSecondary: SITE_CONFIG.phoneSecondary,
    email: SITE_CONFIG.email,
    whatsappUrl: SITE_CONFIG.whatsappUrl,
    directionsUrl: SITE_CONFIG.directionsUrl,
    mapsEmbedUrl: SITE_CONFIG.mapsEmbedUrl,
    priceRange: SITE_CONFIG.priceRange,
    footerAbout: SITE_CONFIG.footerAbout,
    checkInTime: SITE_CONFIG.checkInTime,
    checkOutTime: SITE_CONFIG.checkOutTime,
    earlyCheckInPolicy:
      "Early check-in and late check-out are subject to room availability; valid government-issued photo ID proof is mandatory for all guests at check-in.",
    cancellationPolicy:
      "Free cancellation window and refund terms apply as per our Cancellation Policy.",
    logo: SITE_CONFIG.logo,
    brandLogo: SITE_CONFIG.brandLogo,
    ogImage: SITE_CONFIG.ogImage,
    legalTagline: SITE_CONFIG.legalTagline,
    poweredByUrl: SITE_CONFIG.poweredByUrl,
    region: SITE_CONFIG.region,
    postalCode: SITE_CONFIG.postalCode,
    country: SITE_CONFIG.country,
    geo: SITE_CONFIG.geo,
    sameAs: SITE_CONFIG.sameAs,
    heroSlides: HOME_HERO_SLIDES,
    homeGallery: HOME_GALLERY_IMAGES,
    fullGallery: FULL_GALLERY_IMAGES,
  };
}

function mapSettingsDto(dto: BackendSettingsDto | null): PublicSiteSettings {
  const base = getFallbackSettings();
  if (!dto) return base;

  const fullGallery: GalleryImage[] =
    dto.gallery && dto.gallery.length > 0
      ? dto.gallery.map((g) => ({ src: g.src, alt: g.alt }))
      : base.fullGallery;

  const homeGalleryFiltered =
    dto.gallery && dto.gallery.length > 0
      ? dto.gallery
          .filter((g) => g.showOnHome)
          .map((g) => ({ src: g.src, alt: g.alt }))
      : [];

  const homeGallery =
    homeGalleryFiltered.length > 0
      ? homeGalleryFiltered
      : fullGallery.slice(0, 4);

  return {
    ...base,
    name: dto.hotelName || base.name,
    locality: dto.locality || base.locality,
    shortAddress: dto.shortAddress || base.shortAddress,
    address: dto.address || base.address,
    phonePrimary: dto.phonePrimary || base.phonePrimary,
    phoneSecondary: dto.phoneSecondary || base.phoneSecondary,
    email: dto.email || base.email,
    whatsappUrl: dto.whatsappUrl || base.whatsappUrl,
    directionsUrl: dto.directionsUrl || base.directionsUrl,
    mapsEmbedUrl: dto.mapsEmbedUrl || base.mapsEmbedUrl,
    priceRange: dto.priceRange || base.priceRange,
    footerAbout: dto.footerAbout || base.footerAbout,
    checkInTime: dto.checkInTime || base.checkInTime,
    checkOutTime: dto.checkOutTime || base.checkOutTime,
    earlyCheckInPolicy: dto.earlyCheckInPolicy || base.earlyCheckInPolicy,
    cancellationPolicy: dto.cancellationPolicy || base.cancellationPolicy,
    heroSlides:
      dto.heroSlides && dto.heroSlides.length > 0
        ? dto.heroSlides
        : base.heroSlides,
    homeGallery,
    fullGallery,
  };
}

export async function fetchPublicRoomBySlug(
  slug: string,
  checkIn?: string,
  checkOut?: string
): Promise<RoomItem | null> {
  const qs = new URLSearchParams();
  if (checkIn) qs.set("checkIn", checkIn);
  if (checkOut) qs.set("checkOut", checkOut);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  const data = await fetchJson<{ room?: BackendRoomDto }>(
    `/api/public/rooms/${encodeURIComponent(slug)}${suffix}`
  );
  if (data?.room) {
    return mapRoomDto(data.room);
  }
  return null;
}
