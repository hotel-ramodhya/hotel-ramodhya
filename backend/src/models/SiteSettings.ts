import mongoose, { Schema, type Document } from "mongoose";

export const DEFAULT_GOOGLE_MAPS_LISTING_URL =
  "https://maps.app.goo.gl/4hv3N1WHDKXTx2iW8";

export interface IGoogleReviewsSettings {
  showOnHome: boolean;
  overallRating: number;
  totalReviewCount: number | null;
  mapsListingUrl: string;
  writeReviewUrl: string;
}

export interface IHeroSlideItem {
  id: string;
  url: string;
  publicId?: string;
  alt: string;
  title: string;
  subtitle: string;
  sortOrder: number;
}

export interface IGalleryPhotoItem {
  id: string;
  url: string;
  publicId?: string;
  alt: string;
  showOnHome: boolean;
  sortOrder: number;
}

export interface ISiteSettings extends Document {
  key: string;
  hotelName: string;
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
  heroSlides: IHeroSlideItem[];
  gallery: IGalleryPhotoItem[];
  googleReviews?: IGoogleReviewsSettings;
  createdAt: Date;
  updatedAt: Date;
}

const heroSlideSchema = new Schema<IHeroSlideItem>(
  {
    id: { type: String, required: true },
    url: { type: String, required: true },
    publicId: { type: String },
    alt: { type: String, default: "" },
    title: { type: String, default: "" },
    subtitle: { type: String, default: "" },
    sortOrder: { type: Number, default: 0 },
  },
  { _id: false }
);

const galleryPhotoSchema = new Schema<IGalleryPhotoItem>(
  {
    id: { type: String, required: true },
    url: { type: String, required: true },
    publicId: { type: String },
    alt: { type: String, default: "" },
    showOnHome: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
  },
  { _id: false }
);

const googleReviewsSettingsSchema = new Schema<IGoogleReviewsSettings>(
  {
    showOnHome: { type: Boolean, default: false },
    overallRating: { type: Number, default: 4.6, min: 1, max: 5 },
    totalReviewCount: { type: Number, default: null, min: 0 },
    mapsListingUrl: {
      type: String,
      default: DEFAULT_GOOGLE_MAPS_LISTING_URL,
      trim: true,
    },
    writeReviewUrl: { type: String, default: "", trim: true },
  },
  { _id: false }
);

const siteSettingsSchema = new Schema<ISiteSettings>(
  {
    key: { type: String, required: true, unique: true, default: "primary" },
    hotelName: { type: String, required: true },
    locality: { type: String, default: "Ram Path, Ayodhya" },
    shortAddress: { type: String, required: true },
    address: { type: String, required: true },
    phonePrimary: { type: String, required: true },
    phoneSecondary: { type: String, default: "" },
    email: { type: String, required: true },
    whatsappUrl: { type: String, default: "" },
    directionsUrl: { type: String, default: "" },
    mapsEmbedUrl: { type: String, default: "" },
    priceRange: { type: String, default: "2000 Rs.-2500 Rs." },
    footerAbout: { type: String, default: "" },
    checkInTime: { type: String, required: true },
    checkOutTime: { type: String, required: true },
    earlyCheckInPolicy: { type: String, default: "" },
    cancellationPolicy: { type: String, default: "" },
    heroSlides: { type: [heroSlideSchema], default: [] },
    gallery: { type: [galleryPhotoSchema], default: [] },
    googleReviews: {
      type: googleReviewsSettingsSchema,
      default: () => ({
        showOnHome: false,
        overallRating: 4.6,
        totalReviewCount: null,
        mapsListingUrl: DEFAULT_GOOGLE_MAPS_LISTING_URL,
        writeReviewUrl: "",
      }),
    },
  },
  { timestamps: true }
);

export const SiteSettings = mongoose.model<ISiteSettings>(
  "SiteSettings",
  siteSettingsSchema
);
