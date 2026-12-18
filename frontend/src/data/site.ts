export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || "https://ramodhya.com";

export const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID ?? "GTM-NDPKQT8B";

export interface NavItem {
  label: string;
  href: string;
  title: string;
  ariaLabel: string;
  mobileClass?: string;
}

export const SITE_CONFIG = {
  name: "Hotel Ramodhya",
  legalTagline: "Abuzar Hindi",
  poweredByUrl: "https://abuzar-hindi.vercel.app/",
  locality: "Ram Path, Ayodhya",
  region: "Uttar Pradesh",
  postalCode: "224001",
  country: "IN",
  address: "Jalpa Colony, Rampath, Ayodhya - 224001",
  shortAddress: "Jalpa Colony, Ram Path, Ayodhya - 224001",
  phonePrimary: "+919196292606",
  phoneSecondary: "05278428647",
  email: "ramodhyafzd@gmail.com",
  whatsappUrl: "https://wa.me/+919196292606",
  // bookingUrl: "https://live.ipms247.com/booking/book-rooms-hotelramodhya",
  directionsUrl: "https://maps.app.goo.gl/4hv3N1WHDKXTx2iW8",
  logo: "/images/uploads/s_4931/ramodhya-logo-1.webp",
  brandLogo: "/images/uploads/s_4931/hotel-ramodhya-logo.webp",
  ogImage: "/images/uploads/s_4931/hotel_ramodhya_2__9347.webp",
  mapsEmbedUrl:
    "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3562.046937592255!2d82.1804063!3d26.774773699999997!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x399a07f48b4ce811%3A0xb41a7f07f1386ea5!2sHotel%20Ramodhya!5e0!3m2!1sen!2sin!4v1782463134753!5m2!1sen!2sin",
  geo: {
    latitude: "26.7747737",
    longitude: "82.1804063",
  },
  checkInTime: "12:00 PM",
  checkOutTime: "10:00 AM",
  priceRange: "2000 Rs.-2500 Rs.",
  sameAs: ["https://www.booking.com/hotel/in/ramodhya.html"],
  footerAbout:
    "Hotel Ramodhya offers a comfortable and welcoming stay on Ram Path in Ayodhya for pilgrims, families, and travelers seeking convenience and relaxation near the city's revered temples and landmarks.",
} as const;

export const MAIN_NAV_LINKS: NavItem[] = [
  {
    label: "Home",
    href: "/",
    title: "Hotel Ramodhya Homepage in Ram Path, Ayodhya",
    ariaLabel: "Hotel Ramodhya Homepage",
  },
  {
    label: "About",
    href: "/about",
    title: "About Hotel Ramodhya in Ram Path, Ayodhya",
    ariaLabel: "About Hotel Ramodhya",
  },
  {
    label: "Rooms",
    href: "/rooms",
    title: "Rooms at Hotel Ramodhya in Ram Path, Ayodhya",
    ariaLabel: "Rooms at Hotel Ramodhya",
  },
  {
    label: "Amenities",
    href: "/amenities",
    title: "Amenities at Hotel Ramodhya in Ram Path, Ayodhya",
    ariaLabel: "Amenities at Hotel Ramodhya",
  },
  {
    label: "Gallery",
    href: "/gallery",
    title: "Gallery of Hotel Ramodhya in Ram Path, Ayodhya",
    ariaLabel: "Gallery of Hotel Ramodhya",
  },
  {
    label: "Attractions",
    href: "/attractions",
    title: "Nearby Attractions from Hotel Ramodhya, Ayodhya",
    ariaLabel: "Nearby Attractions in Ayodhya",
  },
  {
    label: "Contact",
    href: "/contactus",
    title: "Contact Hotel Ramodhya in Ram Path, Ayodhya",
    ariaLabel: "Contact Hotel Ramodhya",
  },
];

export const FOOTER_QUICK_LINKS: NavItem[] = [
  ...MAIN_NAV_LINKS.slice(0, 6),
  {
    label: "Blogs",
    href: "/blogs",
    title: "Travel Guides and Blogs | Hotel Ramodhya Ayodhya",
    ariaLabel: "Hotel Ramodhya Travel Blog",
  },
  {
    label: "FAQs",
    href: "/faqs",
    title: "Frequently Asked Questions | Hotel Ramodhya Ayodhya",
    ariaLabel: "Hotel Ramodhya FAQs",
  },
  MAIN_NAV_LINKS[6],
];

export const FOOTER_POLICY_LINKS: NavItem[] = [
  {
    label: "Privacy Policy",
    href: "/privacy-policy",
    title: "Privacy Policy of Hotel Ramodhya, Ayodhya",
    ariaLabel: "Privacy policy of Hotel Ramodhya",
  },
  {
    label: "Terms of Service",
    href: "/terms-and-conditions",
    title: "Terms and Conditions of Hotel Ramodhya, Ayodhya",
    ariaLabel: "Terms and conditions of Hotel Ramodhya",
  },
  {
    label: "Cancellation Policy",
    href: "/cancellation-policy",
    title: "Cancellation Policy of Hotel Ramodhya, Ayodhya",
    ariaLabel: "Cancellation policy of Hotel Ramodhya",
  },
];
