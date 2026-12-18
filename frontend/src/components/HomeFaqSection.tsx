import Image from "next/image";
import Link from "next/link";
import FaqAccordion from "@/components/FaqAccordion";
import type { FaqItem } from "@/data/faqs";
import { HOME_GALLERY_IMAGES, type GalleryImage } from "@/data/gallery";

interface HomeFaqSectionProps {
  faqs: FaqItem[];
  photo?: GalleryImage;
}

export default function HomeFaqSection({ faqs, photo }: HomeFaqSectionProps) {
  if (!faqs || faqs.length === 0) return null;

  const displayPhoto = photo?.src ? photo : HOME_GALLERY_IMAGES[0];

  return (
    <section
      className="section section--ivory home-faq-section"
      aria-label="Frequently Asked Questions"
    >
      <div className="site-container">
        <div className="home-faq-grid">
          <div className="home-faq-intro" data-aos="fade-up">
            <h2 className="section-title">Frequently Asked Questions</h2>
            <div className="section-rule" />
            <p className="home-faq-intro__copy">
              Quick answers on check-in timings, guest ID requirements, and
              amenities at Hotel Ramodhya.
            </p>

            <div className="home-faq-intro__media">
              <Image
                src={displayPhoto.src}
                alt={displayPhoto.alt || "Hotel Ramodhya on Ram Path, Ayodhya"}
                width={760}
                height={500}
                sizes="(max-width: 1024px) 100vw, 44vw"
                className="home-faq-intro__img"
              />
            </div>
          </div>

          <div className="home-faq-panel">
            <FaqAccordion faqs={faqs} />
          </div>

          <div className="home-faq-cta">
            <Link href="/faqs" className="btn btn-outline">
              View all FAQs{" "}
              <i className="fas fa-arrow-right" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
