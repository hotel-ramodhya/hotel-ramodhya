import Link from "next/link";
import Image from "next/image";
import {
  FOOTER_POLICY_LINKS,
  SITE_CONFIG,
} from "@/data/site";
import type { PublicSiteSettings } from "@/lib/public-api";

export default function SiteFooter({
  settings,
}: {
  settings?: PublicSiteSettings;
}) {
  const year = new Date().getFullYear();
  const hotelName = settings?.name || SITE_CONFIG.name;
  const locality = settings?.locality || SITE_CONFIG.locality;
  const footerAbout = settings?.footerAbout || SITE_CONFIG.footerAbout;
  const whatsappUrl = settings?.whatsappUrl || SITE_CONFIG.whatsappUrl;
  const directionsUrl = settings?.directionsUrl || SITE_CONFIG.directionsUrl;
  const mapsEmbedUrl = settings?.mapsEmbedUrl || SITE_CONFIG.mapsEmbedUrl;
  const address = settings?.address || SITE_CONFIG.address;
  const phonePrimary = settings?.phonePrimary || SITE_CONFIG.phonePrimary;
  const phoneSecondary = settings?.phoneSecondary || SITE_CONFIG.phoneSecondary;
  const email = settings?.email || SITE_CONFIG.email;
  const checkInTime = settings?.checkInTime || SITE_CONFIG.checkInTime;
  const checkOutTime = settings?.checkOutTime || SITE_CONFIG.checkOutTime;
  const logo = settings?.logo || SITE_CONFIG.logo;

  return (
    <footer className="site-footer">
      <div className="site-container site-footer__grid">
        <div className="site-footer__brand">
          <div className="site-footer__logo-row">
            <Image
              src={logo}
              alt={`${hotelName} Logo`}
              width={48}
              height={48}
              className="site-footer__logo"
            />
            <div>
              <h3 className="site-footer__title">{hotelName}</h3>
              <p className="site-footer__loc">{locality}</p>
            </div>
          </div>
          <p className="site-footer__about">{footerAbout}</p>
          <div className="site-footer__quick-actions">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="site-footer__pill"
            >
              <i className="fab fa-whatsapp" aria-hidden="true" /> WhatsApp Desk
            </a>
            <a
              href={directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="site-footer__pill"
            >
              <i className="fas fa-directions" aria-hidden="true" /> Directions
            </a>
          </div>
          <nav className="site-footer__socials" aria-label="Social media">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Contact Hotel Ramodhya on WhatsApp"
              title="WhatsApp"
            >
              <i className="fab fa-whatsapp" aria-hidden="true" />
            </a>
          </nav>
        </div>

        <div className="site-footer__col">
          <h4 className="site-footer__heading">Contact</h4>
          <ul className="site-footer__contact">
            <li>
              <i className="fas fa-map-marker-alt" aria-hidden="true" />
              <span>{address}</span>
            </li>
            <li>
              <i className="fas fa-phone-alt" aria-hidden="true" />
              <span>
                <a href={`tel:${phonePrimary}`}>{phonePrimary}</a>
                {phoneSecondary ? (
                  <>
                    <br />
                    <a href={`tel:${phoneSecondary}`}>{phoneSecondary}</a>
                  </>
                ) : null}
              </span>
            </li>
            <li>
              <i className="fas fa-envelope" aria-hidden="true" />
              <a href={`mailto:${email}`}>{email}</a>
            </li>
            <li>
              <i className="far fa-clock" aria-hidden="true" />
              <span>
                Check-in: {checkInTime} · Check-out: {checkOutTime}
              </span>
            </li>
          </ul>
        </div>

        <div className="site-footer__col">
          <h4 className="site-footer__heading">Policies</h4>
          <ul className="site-footer__links">
            {FOOTER_POLICY_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} title={link.title}>
                  <i className="fas fa-chevron-right" aria-hidden="true" />
                  <span>{link.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="site-footer__col">
          <h4 className="site-footer__heading">Our Location</h4>
          <div className="site-footer__map-box">
            <iframe
              src={mapsEmbedUrl}
              className="site-footer__map-frame"
              width="100%"
              height="196"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              title="Hotel Ramodhya on Google Maps"
            />
          </div>
        </div>
      </div>

      <div className="site-footer__bottom">
        <div className="site-container site-footer__bottom-inner">
          <p>
            © <span id="footerDate">{year}</span> {hotelName}. All Rights
            Reserved. | Powered by{" "}
            <a
              href={SITE_CONFIG.poweredByUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {SITE_CONFIG.legalTagline}
            </a>
          </p>
          <div className="site-footer__bottom-links">
            <Link href="/rooms">Check Availability</Link>
            <Link href="/faqs">FAQs</Link>
            <Link href="/privacy-policy">Privacy</Link>
            <Link href="/terms-and-conditions">Terms</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
