import { Amenity } from "../models/Amenity.js";
import { AmenityCategory } from "../models/AmenityCategory.js";
import { Attraction } from "../models/Attraction.js";
import { Counter } from "../models/Counter.js";
import { RoomTariff } from "../models/RoomTariff.js";
import { RoomType } from "../models/RoomType.js";
import { SiteSettings } from "../models/SiteSettings.js";

const DEFAULT_AMENITY_CATEGORIES = [
  { name: "Room Comfort", sortOrder: 1 },
  { name: "Hotel Services", sortOrder: 2 },
  { name: "Guest Convenience", sortOrder: 3 },
] as const;

const DEFAULT_AMENITIES = [
  {
    name: "Air Conditioning",
    description: "Individually controlled climate cooling in every guest room.",
    categoryName: "Room Comfort",
    iconUrl: "/images/uploads/s_4931/263_air_conditioner.png",
    showOnHome: true,
    isVisible: true,
    sortOrder: 1,
  },
  {
    name: "Free High-Speed Wi-Fi",
    description: "Complimentary wireless internet across rooms and lobby.",
    categoryName: "Guest Convenience",
    iconUrl: "/images/uploads/s_4931/362_free_wifi.png",
    showOnHome: true,
    isVisible: true,
    sortOrder: 2,
  },
  {
    name: "24/7 Front Desk Assistance",
    description: "Round-the-clock reception support for arrivals and travel help.",
    categoryName: "Hotel Services",
    iconUrl: "/images/uploads/s_4931/233_desk.png",
    showOnHome: true,
    isVisible: true,
    sortOrder: 3,
  },
  {
    name: "Daily Housekeeping",
    description: "Regular room cleaning and fresh linen service.",
    categoryName: "Hotel Services",
    iconUrl: "/images/uploads/s_4931/620_housekeeping.png",
    showOnHome: true,
    isVisible: true,
    sortOrder: 4,
  },
  {
    name: "Attached Private Bathrooms",
    description: "Clean private washrooms equipped with modern fixtures.",
    categoryName: "Room Comfort",
    iconUrl: "/images/uploads/s_4931/506_bathroom.png",
    showOnHome: true,
    isVisible: true,
    sortOrder: 5,
  },
  {
    name: "Hot & Cold Water Supply",
    description: "Continuous hot and cold running water for guest comfort.",
    categoryName: "Room Comfort",
    iconUrl: "/images/uploads/s_4931/720_water_tap__1_.png",
    showOnHome: false,
    isVisible: true,
    sortOrder: 6,
  },
  {
    name: "LED TV with Entertainment Channels",
    description: "Flat-screen television in every guest room.",
    categoryName: "Room Comfort",
    iconUrl: "/images/uploads/s_4931/474_tv.png",
    showOnHome: false,
    isVisible: true,
    sortOrder: 7,
  },
  {
    name: "Complimentary Drinking Water",
    description: "Fresh bottled drinking water replenished daily.",
    categoryName: "Room Comfort",
    iconUrl: "/images/uploads/s_4931/959_water_bottle__2_.png",
    showOnHome: false,
    isVisible: true,
    sortOrder: 8,
  },
  {
    name: "Family-Friendly Accommodation",
    description: "Spacious rooms with extra mattress availability on request.",
    categoryName: "Room Comfort",
    iconUrl: "/images/uploads/s_4931/786_beds.png",
    showOnHome: false,
    isVisible: true,
    sortOrder: 9,
  },
  {
    name: "CCTV Security & Safety Monitoring",
    description: "Monitored common areas and secure premises 24 hours a day.",
    categoryName: "Hotel Services",
    iconUrl: "/images/uploads/s_4931/5_security_camera.png",
    showOnHome: false,
    isVisible: true,
    sortOrder: 10,
  },
  {
    name: "Travel Assistance & Local Information",
    description: "Guidance for Shri Ram Mandir darshan and Ayodhya sightseeing.",
    categoryName: "Guest Convenience",
    iconUrl: "/images/uploads/s_4931/429_arches.png",
    showOnHome: false,
    isVisible: true,
    sortOrder: 11,
  },
  {
    name: "Easy Access to Major Attractions",
    description: "Convenient Ram Path location near temples and transit hubs.",
    categoryName: "Guest Convenience",
    iconUrl: "/images/uploads/s_4931/520_airport.png",
    showOnHome: false,
    isVisible: true,
    sortOrder: 12,
  },
  {
    name: "Clean and Hygienic Environment",
    description: "Sanitized interiors and peaceful rest after city visits.",
    categoryName: "Hotel Services",
    iconUrl: "/images/uploads/s_4931/634_river.png",
    showOnHome: false,
    isVisible: true,
    sortOrder: 13,
  },
  {
    name: "Friendly and Professional Staff",
    description: "Attentive hospitality for pilgrims, families, and travelers.",
    categoryName: "Hotel Services",
    iconUrl: "/images/uploads/s_4931/756_staff.png",
    showOnHome: false,
    isVisible: true,
    sortOrder: 14,
  },
  {
    name: "Check-in & Check-out Assistance",
    description: "Smooth arrival and luggage support at reception.",
    categoryName: "Hotel Services",
    iconUrl: "/images/uploads/s_4931/351_information_desk__1_.png",
    showOnHome: false,
    isVisible: true,
    sortOrder: 15,
  },
  {
    name: "Elevator",
    description: "Lift access to upper room floors for seniors and families.",
    categoryName: "Hotel Services",
    iconUrl: "/images/uploads/s_4931/850_elevator1.png",
    showOnHome: false,
    isVisible: true,
    sortOrder: 16,
  },
];

const INITIAL_CATEGORY_BY_AMENITY_NAME = new Map<string, string>(
  DEFAULT_AMENITIES.map((item) => [item.name.toLowerCase(), item.categoryName])
);

export async function ensureAmenityCategoriesAndBackfill(): Promise<void> {
  const existingCategoryCount = await AmenityCategory.countDocuments();
  if (existingCategoryCount === 0) {
    await AmenityCategory.insertMany(
      DEFAULT_AMENITY_CATEGORIES.map((cat) => ({
        name: cat.name,
        normalizedName: cat.name.toLowerCase(),
        sortOrder: cat.sortOrder,
      }))
    );
  }

  const uncategorized = await Amenity.find({
    $or: [{ categoryId: { $exists: false } }, { categoryId: null }],
  }).select("_id name");

  if (uncategorized.length === 0) return;

  const categories = await AmenityCategory.find({}).sort({
    sortOrder: 1,
    createdAt: 1,
  });
  if (categories.length === 0) return;

  const byNormName = new Map(
    categories.map((c) => [c.normalizedName, c._id])
  );
  const fallbackId =
    byNormName.get("guest convenience") || categories[0]._id;

  await Promise.all(
    uncategorized.map((item) => {
      const targetName =
        INITIAL_CATEGORY_BY_AMENITY_NAME.get(item.name.trim().toLowerCase()) ||
        "";
      const categoryId =
        (targetName ? byNormName.get(targetName.toLowerCase()) : undefined) ||
        fallbackId;
      return Amenity.updateOne(
        { _id: item._id },
        { $set: { categoryId } }
      );
    })
  );
}

const DEFAULT_ATTRACTIONS = [
  {
    title: "Shri Ram Mandir",
    placeName: "Shri Ram Janmabhoomi Mandir, Ayodhya",
    mapDestination: "Shri Ram Janmabhoomi Mandir, Ayodhya",
    subtitle: "Ram Path, Ayodhya",
    imageUrl: "/images/uploads/s_4931/801.jpg",
    imageAlt: "Shri Ram Mandir in Ayodhya Pictures",
    mapUrl: "https://maps.app.goo.gl/ue2ATTjegwYqdUy56",
    showOnHome: true,
    isPublished: true,
    sortOrder: 1,
  },
  {
    title: "Hanuman Garhi",
    placeName: "Hanuman Garhi, Ayodhya",
    mapDestination: "Hanuman Garhi, Ayodhya",
    subtitle: "Ram Path, Ayodhya",
    imageUrl: "/images/uploads/s_4931/5282.jpeg",
    imageAlt: "Hanuman Garhi in Ayodhya Pictures",
    mapUrl: "https://maps.app.goo.gl/FWnkb35DSQwXZy9dA",
    showOnHome: true,
    isPublished: true,
    sortOrder: 2,
  },
  {
    title: "Kanak Bhawan",
    placeName: "Kanak Bhawan, Ayodhya",
    mapDestination: "Kanak Bhawan, Ayodhya",
    subtitle: "Ram Path, Ayodhya",
    imageUrl: "/images/uploads/s_4931/2283.jfif",
    imageAlt: "Kanak Bhawan in Ayodhya Pictures",
    mapUrl: "https://maps.app.goo.gl/qnUK3WRrLSFcyT489",
    showOnHome: true,
    isPublished: true,
    sortOrder: 3,
  },
  {
    title: "Dashrath Mahal",
    placeName: "Dashrath Mahal, Ayodhya",
    mapDestination: "Dashrath Mahal, Ayodhya",
    subtitle: "Ram Path, Ayodhya",
    imageUrl: "/images/uploads/s_4931/4304.jpg",
    imageAlt: "Dashrath Mahal in Ayodhya Pictures",
    mapUrl: "https://maps.app.goo.gl/275cYk9q573D1K4BA",
    showOnHome: false,
    isPublished: true,
    sortOrder: 4,
  },
  {
    title: "Saryu River & Saryu Ghat",
    placeName: "Saryu Ghat, Ayodhya",
    mapDestination: "Saryu Ghat, Ayodhya",
    subtitle: "Ram Path, Ayodhya",
    imageUrl: "/images/uploads/s_4931/1165.jpg",
    imageAlt: "Saryu River & Saryu Ghat in Ayodhya Pictures",
    mapUrl: "https://maps.app.goo.gl/vVH6vRo6hp5jQhvH8",
    showOnHome: false,
    isPublished: true,
    sortOrder: 5,
  },
  {
    title: "Ram Ki Paidi",
    placeName: "Ram Ki Paidi, Ayodhya",
    mapDestination: "Ram Ki Paidi, Ayodhya",
    subtitle: "Ram Path, Ayodhya",
    imageUrl: "/images/uploads/s_4931/1966.jfif",
    imageAlt: "Ram Ki Paidi in Ayodhya Pictures",
    mapUrl: "https://maps.app.goo.gl/Gyu74WmrEhsUy1xU8",
    showOnHome: false,
    isPublished: true,
    sortOrder: 6,
  },
  {
    title: "Nageshwarnath Temple",
    placeName: "Nageshwarnath Temple, Ayodhya",
    mapDestination: "Nageshwarnath Temple, Ayodhya",
    subtitle: "Ram Path, Ayodhya",
    imageUrl: "/images/uploads/s_4931/1207.png",
    imageAlt: "Nageshwarnath Temple in Ayodhya Pictures",
    mapUrl: "https://maps.app.goo.gl/xxDoaeM9cZZVHDeN8",
    showOnHome: false,
    isPublished: true,
    sortOrder: 7,
  },
  {
    title: "Tulsi Smarak Bhawan",
    placeName: "Tulsi Smarak Bhawan, Ayodhya",
    mapDestination: "Tulsi Smarak Bhawan, Ayodhya",
    subtitle: "Ram Path, Ayodhya",
    imageUrl: "/images/uploads/s_4931/1408.jpg",
    imageAlt: "Tulsi Smarak Bhawan in Ayodhya Pictures",
    mapUrl: "https://maps.app.goo.gl/Weik4ULEczfWiFCi6",
    showOnHome: false,
    isPublished: true,
    sortOrder: 8,
  },
  {
    title: "Guptar Ghat",
    placeName: "Guptar Ghat, Ayodhya",
    mapDestination: "Guptar Ghat, Ayodhya",
    subtitle: "Ram Path, Ayodhya",
    imageUrl: "/images/uploads/s_4931/7729.jfif",
    imageAlt: "Guptar Ghat in Ayodhya Pictures",
    mapUrl: "https://maps.app.goo.gl/jXX9QcUPocWF6Aho7",
    showOnHome: false,
    isPublished: true,
    sortOrder: 9,
  },
  {
    title: "Ayodhya Dham Railway Station",
    placeName: "Ayodhya Dham Junction Railway Station",
    mapDestination: "Ayodhya Dham Junction Railway Station",
    subtitle: "Ram Path, Ayodhya",
    imageUrl: "/images/uploads/s_4931/18110.jpg",
    imageAlt: "Ayodhya Dham Railway Station in Ayodhya Pictures",
    mapUrl: "https://maps.app.goo.gl/mN2P4j4p1Vo8N5BfA",
    showOnHome: false,
    isPublished: true,
    sortOrder: 10,
  },
  {
    title: "Maharishi Valmiki International Airport",
    placeName: "Maharishi Valmiki International Airport, Ayodhya",
    mapDestination: "Maharishi Valmiki International Airport, Ayodhya",
    subtitle: "Ram Path, Ayodhya",
    imageUrl: "/images/uploads/s_4931/93311.webp",
    imageAlt: "Maharishi Valmiki International Airport in Ayodhya Pictures",
    mapUrl: "https://maps.app.goo.gl/NULKFD6cqmN7vgQM6",
    showOnHome: false,
    isPublished: true,
    sortOrder: 11,
  },
];

/**
 * Idempotently seeds initial hotel catalog & website settings only when collections are empty.
 * Safe to run repeatedly without overwriting live admin or booking records.
 */
export async function seedDefaultHotelData(): Promise<{
  roomsSeeded: number;
  tariffsSeeded: number;
  amenitiesSeeded: number;
  attractionsSeeded: number;
  settingsSeeded: boolean;
}> {
  let roomsSeeded = 0;
  let tariffsSeeded = 0;
  let amenitiesSeeded = 0;
  let attractionsSeeded = 0;
  let settingsSeeded = false;

  const existingRoomsCount = await RoomType.countDocuments();
  if (existingRoomsCount === 0) {
    await RoomType.create({
      slug: "hotel-ramodhya-premium-deluxe-room",
      name: "Premium Deluxe Room",
      hotelName: "Hotel Ramodhya",
      isPublished: true,
      inventoryCount: 8,
      maxAdults: 3,
      maxChildren: 1,
      bedDetails: "Double / King Bed",
      displayedRate: 2400,
      shortSummary:
        "Elegantly designed air-conditioned accommodation with comfortable double/king-size bedding, complimentary Wi-Fi, flat-screen TV, and attached private bathroom.",
      description:
        "Enjoy a comfortable and relaxing stay in our elegantly designed rooms featuring modern amenities, premium bedding, air conditioning, complimentary Wi-Fi, LED TV, attached bathroom, daily housekeeping, and 24-hour assistance. Perfect for business and leisure travelers seeking comfort, convenience, and exceptional hospitality.",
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
      photos: [
        {
          url: "/images/uploads/s_4931/premium_deluxe_room_1__3621.webp",
          alt: "Hotel Ramodhya Premium Deluxe Room on Ram Path, Ayodhya",
        },
        {
          url: "/images/uploads/s_4931/premium_deluxe_room_1__6177.webp",
          alt: "Premium Deluxe Room bed and headboard at Hotel Ramodhya",
        },
        {
          url: "/images/uploads/s_4931/premium_deluxe_room_2__2262.webp",
          alt: "Premium Deluxe Room interior view at Hotel Ramodhya",
        },
        {
          url: "/images/uploads/s_4931/premium_deluxe_room_3__9433.webp",
          alt: "Premium Deluxe Room seating and lighting at Hotel Ramodhya",
        },
        {
          url: "/images/uploads/s_4931/premium_deluxe_room_5__4702.webp",
          alt: "Premium Deluxe Room furnishings at Hotel Ramodhya",
        },
      ],
      breadcrumbImage: {
        url: "/images/uploads/s_4931/831_premium_deluxe_room_3_.webp",
        alt: "Premium Deluxe Room at Hotel Ramodhya",
      },
      bookingUrl:
        "https://live.ipms247.com/booking/roomwisedata.php?hid=hotelramodhya&roomtypeunkid=6186400000000000001",
      seo: {
        title: "Premium Deluxe Room on Ram Path, Ayodhya | Hotel Ramodhya",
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
      sortOrder: 1,
    });
    roomsSeeded = 1;
  }

  const existingTariffsCount = await RoomTariff.countDocuments();
  if (existingTariffsCount === 0) {
    const allRooms = await RoomType.find({}).sort({ sortOrder: 1, createdAt: 1 });
    if (allRooms.length > 0) {
      await RoomTariff.insertMany(
        allRooms.map((room) => ({
          roomTypeId: room._id,
          mealPlanCode: "EP",
          label: "Room Only (EP)",
          inclusions: [
            "Air-conditioned guest room",
            "Complimentary high-speed Wi-Fi",
            "Daily housekeeping & bottled drinking water",
          ],
          nightlyRate: Math.max(0, Math.round(room.displayedRate || 2400)),
          validFrom: null,
          validTo: null,
          isActive: true,
          isDefault: true,
          sortOrder: 1,
        }))
      );
      tariffsSeeded = allRooms.length;
    }
  }

  await ensureAmenityCategoriesAndBackfill();

  const existingAmenitiesCount = await Amenity.countDocuments();
  if (existingAmenitiesCount === 0) {
    const categories = await AmenityCategory.find({}).sort({
      sortOrder: 1,
      createdAt: 1,
    });
    const byNormName = new Map(
      categories.map((c) => [c.normalizedName, c._id])
    );
    const fallbackCategoryId = categories[0]._id;

    await Amenity.insertMany(
      DEFAULT_AMENITIES.map((item) => ({
        name: item.name,
        description: item.description,
        categoryId:
          byNormName.get(item.categoryName.toLowerCase()) ||
          fallbackCategoryId,
        icon: { url: item.iconUrl, alt: item.name },
        showOnHome: item.showOnHome,
        isVisible: item.isVisible,
        sortOrder: item.sortOrder,
      }))
    );
    amenitiesSeeded = DEFAULT_AMENITIES.length;
  }

  const existingAttractionsCount = await Attraction.countDocuments();
  if (existingAttractionsCount === 0) {
    await Attraction.insertMany(
      DEFAULT_ATTRACTIONS.map((item) => ({
        title: item.title,
        placeName: item.placeName,
        mapDestination: item.mapDestination,
        mapUrl: item.mapUrl,
        roadDistanceKm: null,
        subtitle: item.subtitle,
        image: { url: item.imageUrl, alt: item.imageAlt },
        showOnHome: item.showOnHome,
        isPublished: item.isPublished,
        sortOrder: item.sortOrder,
      }))
    );
    attractionsSeeded = DEFAULT_ATTRACTIONS.length;
  }

  const existingSettings = await SiteSettings.findOne({ key: "primary" });
  if (!existingSettings) {
    await SiteSettings.create({
      key: "primary",
      hotelName: "Hotel Ramodhya",
      locality: "Ram Path, Ayodhya",
      shortAddress: "Jalpa Colony, Ram Path, Ayodhya - 224001",
      address:
        "Jalpa Colony, Rampath, Ayodhya - 224001",
      phonePrimary: "+919196292606",
      phoneSecondary: "05278428647",
      email: "ramodhyafzd@gmail.com",
      whatsappUrl: "https://wa.me/+919196292606",
      directionsUrl: "https://maps.app.goo.gl/4hv3N1WHDKXTx2iW8",
      mapsEmbedUrl:
        "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3562.046937592255!2d82.1804063!3d26.774773699999997!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x399a07f48b4ce811%3A0xb41a7f07f1386ea5!2sHotel%20Ramodhya!5e0!3m2!1sen!2sin!4v1782463134753!5m2!1sen!2sin",
      priceRange: "2000 Rs.-2500 Rs.",
      footerAbout:
        "Hotel Ramodhya offers a comfortable and welcoming stay on Ram Path in Ayodhya for pilgrims, families, and travelers seeking convenience and relaxation near the city's revered temples and landmarks.",
      checkInTime: "12:00 PM",
      checkOutTime: "10:00 AM",
      earlyCheckInPolicy:
        "Early check-in and late check-out are subject to room availability. Valid government-issued photo ID is mandatory for all guests at check-in.",
      cancellationPolicy:
        "Free cancellation up to 7 days before check-in (25+ days: 100%, 15–24 days: 70%, 7–14 days: 50%). Less than 7 days or no-show may incur applicable charges.",
      heroSlides: [
        {
          id: "hero-1",
          url: "/images/uploads/s_4931/hotel_ramodhya_2__9347.webp",
          alt: "Hotel Ramodhya building exterior at night in Ram Path, Ayodhya",
          title: "Comfortable Stays on Ram Path, Ayodhya",
          subtitle:
            "Rooms on Ram Path with convenient access to Shri Ram Mandir, Hanuman Garhi, and Ayodhya Dham.",
          sortOrder: 1,
        },
        {
          id: "hero-2",
          url: "/images/uploads/s_4931/premium_deluxe_room_1__3312.webp",
          alt: "Premium Deluxe Room bed at Hotel Ramodhya",
          title: "Peaceful Rooms for Pilgrims & Families",
          subtitle:
            "Clean, air-conditioned accommodations with 24-hour front desk support and modern essentials on Ram Path.",
          sortOrder: 2,
        },
        {
          id: "hero-3",
          url: "/images/uploads/s_4931/premium_deluxe_room_3__8298.webp",
          alt: "Spacious furnished room interior at Hotel Ramodhya",
          title: "Warm Hospitality in Sacred Ayodhya",
          subtitle:
            "Thoughtfully maintained interiors designed for relaxing rest after temple visits and city exploration.",
          sortOrder: 3,
        },
      ],
      gallery: [
        {
          id: "gal-1",
          url: "/images/uploads/s_4931/hotel_ramodhya_1__9774.webp",
          alt: "Hotel Ramodhya exterior elevation view in Ayodhya",
          showOnHome: true,
          sortOrder: 1,
        },
        {
          id: "gal-2",
          url: "/images/uploads/s_4931/hotel_ramodhya_2__4455.webp",
          alt: "Hotel Ramodhya facade illuminated at night",
          showOnHome: true,
          sortOrder: 2,
        },
        {
          id: "gal-3",
          url: "/images/uploads/s_4931/hotel_ramodhya_1__4126.webp",
          alt: "Hotel Ramodhya reception desk and lobby interior",
          showOnHome: true,
          sortOrder: 3,
        },
        {
          id: "gal-4",
          url: "/images/uploads/s_4931/hotel_ramodhya_2__5508.webp",
          alt: "Hotel Ramodhya reception seating area",
          showOnHome: true,
          sortOrder: 4,
        },
        {
          id: "gal-5",
          url: "/images/uploads/s_4931/premium_deluxe_room_1__9294.webp",
          alt: "Premium Deluxe Room bed setup at Hotel Ramodhya",
          showOnHome: false,
          sortOrder: 5,
        },
        {
          id: "gal-6",
          url: "/images/uploads/s_4931/premium_deluxe_room_3__9225.webp",
          alt: "Premium Deluxe Room seating corner at Hotel Ramodhya",
          showOnHome: false,
          sortOrder: 6,
        },
        {
          id: "gal-7",
          url: "/images/uploads/s_4931/premium_deluxe_room_2__7906.webp",
          alt: "Premium Deluxe Room interior view at Hotel Ramodhya",
          showOnHome: false,
          sortOrder: 7,
        },
        {
          id: "gal-8",
          url: "/images/uploads/s_4931/washroom_6__2080.webp",
          alt: "Private attached bathroom at Hotel Ramodhya",
          showOnHome: false,
          sortOrder: 8,
        },
      ],
    });
    settingsSeeded = true;
  }

  await Counter.updateOne(
    { _id: "booking" },
    { $setOnInsert: { seq: 1000 } },
    { upsert: true }
  );
  await Counter.updateOne(
    { _id: "enquiry" },
    { $setOnInsert: { seq: 2000 } },
    { upsert: true }
  );

  return {
    roomsSeeded,
    tariffsSeeded,
    amenitiesSeeded,
    attractionsSeeded,
    settingsSeeded,
  };
}
