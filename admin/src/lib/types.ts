export interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: "Front Desk" | "Manager";
}

export interface MediaRef {
  url: string;
  publicId?: string;
  alt: string;
  label?: string;
  width?: number;
  height?: number;
}

export type PricingMode = "room_only" | "package" | "addon";

export interface PricingBreakdown {
  currency: "INR";
  pricingMode: PricingMode;
  nights: number;
  rooms: number;
  perNightRoomCharge: number;
  perNightTariffCharge: number;
  perNightSubtotal: number;
  perNightGstAmount: number;
  perNightTotal: number;
  roomCharge: number;
  tariffCharge: number;
  hasAdditionalTariff: boolean;
  subtotal: number;
  gstRate: number;
  gstPercent: number;
  gstAmount: number;
  total: number;
  taxInclusiveLabel: string;
  isPackageRate: boolean;
  planCode?: string;
  planLabel?: string;
}

export interface RoomTariff {
  id: string;
  roomTypeId: string;
  mealPlanCode: string;
  label: string;
  inclusions: string[];
  nightlyRate: number;
  pricingMode?: "package" | "addon";
  validFrom: string | null;
  validTo: string | null;
  isActive: boolean;
  isExpired?: boolean;
  isDefault: boolean;
  sortOrder: number;
  pricing?: PricingBreakdown;
}

export interface TariffSnapshot {
  tariffId?: string;
  mealPlanCode: string;
  mealPlanLabel: string;
  inclusions: string[];
  nightlyRate: number;
  pricingMode?: "package" | "addon";
  nights: number;
  estimatedTotal: number;
  subtotal?: number;
  gstRate?: number;
  gstPercent?: number;
  gstAmount?: number;
  total?: number;
  pricingBasis: "per_room_per_night";
}

export interface RoomType {
  id: string;
  slug: string;
  name: string;
  hotelName: string;
  isPublished: boolean;
  inventoryCount: number;
  maxAdults: number;
  maxChildren: number;
  bedDetails: string;
  displayedRate: number;
  displayedPricing?: PricingBreakdown;
  shortSummary: string;
  description: string;
  highlights: string[];
  features: string[];
  photos: MediaRef[];
  sortOrder: number;
  peakBooked: number;
  peakDate: string | null;
  tariffs?: RoomTariff[];
}

export type BookingStatus = "confirmed" | "cancelled";
export type BookingStayStatus =
  | "upcoming"
  | "in_home"
  | "departured"
  | "cancelled";
export type BookingSource = string;
export type PaymentStatus = "unpaid" | "partially_paid" | "paid";

export interface BookingPaymentRecord {
  id: string;
  amount: number;
  method: string;
  note: string;
  recordedAt: string;
}

export interface Booking {
  id: string;
  reference: string;
  guestName: string;
  phone: string;
  email: string;
  roomTypeId: string;
  tariffSnapshot?: TariffSnapshot;
  pricingSnapshot?: PricingBreakdown;
  customPrice?: number;
  applyGst: boolean;
  advancePaid: number;
  remainingBalance: number;
  paymentStatus: PaymentStatus;
  payments: BookingPaymentRecord[];
  checkIn: string;
  checkOut: string;
  quantity: number;
  adults: number;
  children: number;
  status: BookingStatus;
  stayStatus: BookingStayStatus;
  isEditable: boolean;
  source: BookingSource;
  linkedEnquiryId?: string;
  internalNotes: string;
  createdAt: string;
  updatedAt: string;
}

export type EnquiryStatus = "new" | "contacted" | "confirmed" | "closed";

export interface Enquiry {
  id: string;
  reference: string;
  guestName: string;
  phone: string;
  email: string;
  roomTypeId: string;
  roomSlug: string;
  preferredRoomName: string;
  tariffSnapshot?: TariffSnapshot;
  pricingSnapshot?: PricingBreakdown;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  specialRequests: string;
  internalNotes: string;
  status: EnquiryStatus;
  linkedBookingId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AmenityCategory {
  id: string;
  name: string;
  sortOrder: number;
  amenityCount?: number;
}

export interface AmenityItem {
  id: string;
  name: string;
  description: string;
  categoryId: string;
  categoryName?: string;
  icon: MediaRef;
  showOnHome: boolean;
  isVisible: boolean;
  sortOrder: number;
}

export interface HeroSlideItem {
  id: string;
  url: string;
  publicId?: string;
  alt: string;
  title: string;
  subtitle: string;
  sortOrder: number;
}

export interface GalleryItem {
  id: string;
  url: string;
  publicId?: string;
  alt: string;
  showOnHome: boolean;
  sortOrder: number;
}

export interface AttractionItem {
  id: string;
  title: string;
  placeName: string;
  mapDestination: string;
  mapUrl: string;
  roadDistanceKm: number | null;
  subtitle: string;
  image: MediaRef | null;
  isPublished: boolean;
  showOnHome: boolean;
  sortOrder: number;
}

export interface GoogleReviewsSettings {
  showOnHome: boolean;
  overallRating: number;
  totalReviewCount: number | null;
  mapsListingUrl: string;
  writeReviewUrl: string;
}

export interface GoogleReviewItem {
  id: string;
  reviewerName: string;
  rating: number;
  reviewText: string;
  reviewDate: string;
  isPublished: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface WebsiteSettings {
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
  heroSlides: HeroSlideItem[];
  gallery: GalleryItem[];
  googleReviews?: GoogleReviewsSettings;
}

export type AvailabilityStatus = "available" | "limited" | "sold_out";

export interface NightAvailability {
  date: string;
  booked: number;
  available: number;
}

export interface RoomAvailabilitySummary {
  room: RoomType;
  totalRooms: number;
  maxBooked: number;
  available: number;
  status: AvailabilityStatus;
  limitingNight: string | null;
  nightBreakdown: NightAvailability[];
}

export interface AvailabilityResponse {
  today: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  rooms: RoomAvailabilitySummary[];
  matrixDays: string[];
  sevenDayGrid: Array<{
    roomTypeId: string;
    name: string;
    isPublished: boolean;
    totalRooms: number;
    nights: NightAvailability[];
  }>;
}

export interface DashboardResponse {
  today: string;
  counts: {
    arrivalsToday: number;
    departuresToday: number;
    upcomingConfirmed: number;
    newEnquiries: number;
  };
  arrivalsToday: Booking[];
  departuresToday: Booking[];
  upcomingConfirmed: Booking[];
  recentEnquiries: Enquiry[];
  tonightAvailability: Array<{
    roomTypeId: string;
    name: string;
    isPublished: boolean;
    totalRooms: number;
    maxBooked: number;
    available: number;
    status: AvailabilityStatus;
  }>;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface UploadedImage {
  publicId: string;
  secureUrl: string;
  width?: number;
  height?: number;
  format?: string;
  bytes?: number;
}
