import Image from "next/image";
import { SITE_CONFIG } from "@/data/site";

const TRAVEL_MODES = [
  {
    title: "By Air",
    description:
      "Fly to Maharishi Valmiki International Airport, Ayodhya, and take a taxi to Hotel Ramodhya. You can also fly to Lucknow and continue by road.",
    icon: "fas fa-plane",
    photo: "/images/uploads/s_4931/93311.webp",
    photoAlt: "Maharishi Valmiki International Airport in Ayodhya",
  },
  {
    title: "By Rail",
    description:
      "Arrive at Ayodhya Dham Junction or Ayodhya Cantt. Take a taxi or auto-rickshaw to Hotel Ramodhya on Ram Path.",
    icon: "fas fa-train",
    photo: "/images/uploads/s_4931/18110.jpg",
    photoAlt: "Ayodhya Dham Junction Railway Station",
  },
  {
    title: "By Road",
    description:
      "Ayodhya is connected by road from Lucknow, Varanasi, Prayagraj and Gorakhpur. Set Hotel Ramodhya as your destination when travelling by car or taxi.",
    icon: "fas fa-road",
    photo: "/images/uploads/s_4931/hotel_ramodhya_2__4455.webp",
    photoAlt: "Hotel Ramodhya on Ram Path, Ayodhya",
  },
] as const ;

export default function HowToReachSection({
  address,
  hotelName,
}: {
  address?: string;
  hotelName?: string;
}) {
  const resolvedAddress = address?.trim() || SITE_CONFIG.address;
  const resolvedHotelName = hotelName?.trim() || SITE_CONFIG.name;

  return (
      <section
        className="section section--warm"
        aria-label="How to reach Hotel Ramodhya"
      >
        <div className="site-container">
          <div className="section-header section-header--center">
            <h2 className="section-title">How to Reach Hotel Ramodhya</h2>
            <div className="section-rule" />
              <p className="section-subtitle">Find us on Ram Path, Ayodhya.</p>
              <p className="how-to-reach__address">
                <strong>{resolvedHotelName}</strong> · {resolvedAddress}
              </p>
          </div>

          <div className="how-to-reach__grid">
                {TRAVEL_MODES.map((mode) => (
                  <article className="how-to-reach__card" key={mode.title}>
                    <Image
                      src={mode.photo}
                      alt={mode.photoAlt}
                      fill
                      sizes="(max-width: 768px) 100vw, 33vw"
                      className="how-to-reach__bg"
                      aria-hidden="true"
                    />
                    <div className="how-to-reach__overlay" aria-hidden="true" />

                    <div className="how-to-reach__content">
                      <span className="how-to-reach__icon-wrap" aria-hidden="true">
                        <i className={`${mode.icon} how-to-reach__icon`} />
                      </span>
                      <h3>{mode.title}</h3>
                      <p>{mode.description}</p>
                      <a
                        href={SITE_CONFIG.directionsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="how-to-reach__link"
                      >
                        Get directions{" "}
                        <i className="fas fa-arrow-right" aria-hidden="true" />
                      </a>
                    </div>
                  </article>
                ))}
              </div>
      </div>
      </section>
      );
}
