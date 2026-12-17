export interface HeroSlide {
  src: string;
  alt: string;
  label?: string;
  title?: string;
  subtitle?: string;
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

export interface RoomTariffItem {
  id: string;
  mealPlanCode: string;
  label: string;
  inclusions: string[];
  nightlyRate: number;
  pricingMode?: "package" | "addon";
  validFrom?: string | null;
  validTo?: string | null;
  isDefault?: boolean;
  pricing?: PricingBreakdown;
}

export interface RoomItem {
  id?: string;
  slug: string;
  name: string;
  hotelName: string;
  maxAdults?: number;
  maxChildren?: number;
  bedDetails?: string;
  displayedRate?: number;
  displayedPricing?: PricingBreakdown;
  cardImage: string;
  cardImageAlt: string;
  breadcrumbImage: string;
  bookingUrl: string;
  shortSummary: string;
  description: string;
  highlights: string[];
  features: string[];
  galleryImages: { src: string; alt: string; label?: string }[];
  tariffs?: RoomTariffItem[];
  seo: {
    title: string;
    description: string;
    keywords: string;
    ogTitle: string;
    ogDescription: string;
    h1: string;
    h2: string;
  };
}

export const HOME_HERO_SLIDES: HeroSlide[] = [
  {
    src: "/images/uploads/s_4931/hotel_ramodhya_2__9347.webp",
    alt: "Hotel Ramodhya building exterior at night in Ram Path, Ayodhya",
    title: "Comfortable Stays on Ram Path, Ayodhya",
    subtitle:
      "Rooms on Ram Path with convenient access to Shri Ram Mandir, Hanuman Garhi, and Ayodhya Dham.",
  },
  {
    src: "/images/uploads/s_4931/premium_deluxe_room_1__3312.webp",
    alt: "Premium Deluxe Room bed at Hotel Ramodhya",
    title: "Peaceful Rooms for Pilgrims & Families",
    subtitle:
      "Clean, air-conditioned accommodations with 24-hour front desk support and modern essentials on Ram Path.",
  },
  {
    src: "/images/uploads/s_4931/premium_deluxe_room_3__8298.webp",
    alt: "Spacious furnished room interior at Hotel Ramodhya",
    title: "Warm Hospitality in Sacred Ayodhya",
    subtitle:
      "Thoughtfully maintained interiors designed for relaxing rest after temple visits and city exploration.",
  },
];

export const ROOMS: RoomItem[] = [
  {
    slug: "hotel-ramodhya-premium-deluxe-room",
    name: "Premium Deluxe Room",
    hotelName: "Hotel Ramodhya",
    maxAdults: 3,
    maxChildren: 1,
    bedDetails: "Double / King Bed",
    displayedRate: 2400,
    cardImage: "/images/uploads/s_4931/premium_deluxe_room_1__3621.webp",
    cardImageAlt: "Hotel Ramodhya Premium Deluxe Room on Ram Path, Ayodhya",
    breadcrumbImage: "/images/uploads/s_4931/831_premium_deluxe_room_3_.webp",
    bookingUrl:
      "https://live.ipms247.com/booking/roomwisedata.php?hid=hotelramodhya&roomtypeunkid=6186400000000000001",
    shortSummary:
      "Air-conditioned room with Double/King bed, complimentary Wi-Fi, LED TV, and attached private bathroom.",
    description:
      "Clean, air-conditioned room on Ram Path equipped with a Double/King bed, high-speed Wi-Fi, flat-screen TV, and an attached bathroom with hot and cold water. Daily housekeeping and 24-hour front desk assistance are included for pilgrims, families, and business travelers.",
    highlights: [
      "Air Conditioning",
      "Double / King Bed",
      "Free Wi-Fi",
      "Attached Bathroom",
    ],
    features: [
      "Air Conditioning (AC)",
      "Comfortable Double/King Size Bed",
      "Free High-Speed Wi-Fi",
      "Flat-Screen TV",
      "Attached Bathroom with Hot & Cold Water",
      "Fresh Towels & Toiletries",
      "Daily Housekeeping Service",
      "24-Hour Front Desk Assistance",
      "Complimentary Drinking Water",
      "Wardrobe / Clothes Storage",
      "CCTV Security",
      "Iron and Iron Board",
      "Family-Friendly Rooms",
      "Non-Smoking Rooms Available",
      "Extra Mattress Available on Request",
      "Easy Access to Ram Path and Major Attractions in Ayodhya",
    ],
    galleryImages: [
      {
        src: "/images/uploads/s_4931/premium_deluxe_room_1__6177.webp",
        alt: "Premium Deluxe Room bed and headboard at Hotel Ramodhya",
      },
      {
        src: "/images/uploads/s_4931/premium_deluxe_room_2__2262.webp",
        alt: "Premium Deluxe Room interior view at Hotel Ramodhya",
      },
      {
        src: "/images/uploads/s_4931/premium_deluxe_room_3__9433.webp",
        alt: "Premium Deluxe Room seating and lighting at Hotel Ramodhya",
      },
      {
        src: "/images/uploads/s_4931/premium_deluxe_room_5__4702.webp",
        alt: "Premium Deluxe Room furnishings at Hotel Ramodhya",
      },
    ],
    seo: {
      title:
        "Premium Deluxe Room on Ram Path, Ayodhya | Hotel Ramodhya",
      description:
        "View Premium Deluxe Room details at Hotel Ramodhya on Ram Path, Ayodhya. Air-conditioned rooms with complimentary Wi-Fi, attached bathroom, and 24-hour guest support.",
      keywords:
        "Premium Deluxe Room Ram Path Ayodhya, Hotel Ramodhya room booking, deluxe accommodation Ram Path Ayodhya, family friendly rooms Ayodhya",
      ogTitle: "Premium Deluxe Room on Ram Path, Ayodhya | Hotel Ramodhya",
      ogDescription:
        "Explore Premium Deluxe Room features and check date availability at Hotel Ramodhya on Ram Path, Ayodhya.",
      h1: "Premium Deluxe Room",
      h2: "Comfortable Stay on Ram Path, Ayodhya",
    },
  },
];
