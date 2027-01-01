import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import type { IBooking } from "../models/Booking.js";
import type {
  EnquiryStatus,
  IEnquiry,
  IPricingSnapshot,
  ITariffSnapshot,
} from "../models/Enquiry.js";
import type { ISiteSettings } from "../models/SiteSettings.js";
import {
  calculateRemainingBalance,
  derivePaymentStatus,
  fromPaise,
  toPaise,
  type PaymentStatus,
} from "../services/pricing.service.js";
import { calculateNights } from "../utils/dates.js";

const COLORS = {
  ink: "#2C1B12",
  muted: "#5C483B",
  subtle: "#7A6454",
  ivory: "#FAF4E8",
  ivoryDeep: "#F4E7CE",
  surface: "#FFFDF9",
  orange: "#B94912",
  goldBorder: "#C8AD7F",
  hairline: "#DFCFB3",
  greenText: "#1D6B42",
  greenBg: "#ECF7F0",
  greenBorder: "#7BB894",
  redText: "#9E2A2B",
  redBg: "#FDEEEE",
  redBorder: "#DF9C9C",
  amberText: "#8D5410",
  amberBg: "#FDF4E6",
  amberBorder: "#D9B679",
} as const;

function resolveAssetPath(...segments: string[]): string | null {
  const candidates = [
    path.resolve(__dirname, "../../assets", ...segments),
    path.resolve(process.cwd(), "assets", ...segments),
    path.resolve(process.cwd(), "backend/assets", ...segments),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function formatInr(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  const formatted = Number.isInteger(rounded)
    ? Math.round(rounded).toLocaleString("en-IN")
    : rounded.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  return `₹${formatted}`;
}

function formatStayIsoDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const dt = new Date(`${isoDate}T12:00:00+05:30`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(dt);
}

function formatRecordDate(value: Date | string | null | undefined): string {
  if (!value) return "";
  const dt = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(dt.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(dt);
}

function formatSourceLabel(source: string | undefined): string {
  const normalized = (source || "").trim();
  if (!normalized) return "";
  if (normalized === "website") return "Website";
  if (normalized === "walk_in") return "Walk-in";
  if (normalized === "phone") return "Phone / Reception";
  if (normalized === "direct") return "Direct";
  return normalized;
}

function formatEnquiryStatusLabel(
  status: EnquiryStatus,
  hasLinkedBooking: boolean
): string {
  if (hasLinkedBooking || status === "confirmed") return "Confirmed";
  if (status === "contacted") return "Contacted";
  if (status === "closed") return "Closed";
  return "New";
}

interface PdfTemplateData {
  kind: "booking" | "enquiry";
  documentTitle: string;
  referenceLabel: string;
  dateLabel: string;
  reference: string;
  recordDate: string;
  statusLabel: string;
  statusTone: "confirmed" | "cancelled" | "enquiry";
  introNote?: string;
  statusBanner?: {
    text: string;
    tone: "cancelled" | "info" | "confirmed";
  };
  cancelledDate?: string;
  guestName: string;
  phone?: string;
  email?: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  roomName: string;
  roomCount?: number;
  adults: number;
  children: number;
  mealPlanLabel?: string;
  bookedVia?: string;
  specialRequests?: string;
  pricingSnapshot?: IPricingSnapshot;
  tariffSnapshot?: ITariffSnapshot;
  advancePaid?: number;
  remainingBalance?: number;
  paymentStatusLabel?: string;
  hotel: {
    name: string;
    address: string;
    phoneLine: string;
    email?: string;
    checkInTime: string;
    checkOutTime: string;
    earlyCheckInPolicy: string;
    cancellationPolicy: string;
  };
}

function buildHotelHeaderInfo(
  settings?: ISiteSettings | null
): PdfTemplateData["hotel"] {
  const name = settings?.hotelName?.trim() || "Hotel Ramodhya";
  const address =
    settings?.address?.trim() || "Jalpa Colony, Rampath, Ayodhya - 224001";
  const phones = [
    settings?.phonePrimary?.trim(),
    settings?.phoneSecondary?.trim(),
  ].filter(Boolean);
  const phoneLine = phones.join(" · ");

  return {
    name,
    address,
    phoneLine: phoneLine || "+919196292606",
    email: settings?.email?.trim() || undefined,
    checkInTime: settings?.checkInTime?.trim() || "12:00 PM",
    checkOutTime: settings?.checkOutTime?.trim() || "10:00 AM",
    earlyCheckInPolicy: settings?.earlyCheckInPolicy?.trim() || "",
    cancellationPolicy: settings?.cancellationPolicy?.trim() || "",
  };
}

function formatPaymentStatusLabel(status: PaymentStatus): string {
  if (status === "paid") return "Paid";
  if (status === "partially_paid") return "Partially Paid";
  return "Unpaid";
}

export function buildBookingPdfData(params: {
  booking: IBooking;
  roomName: string;
  settings?: ISiteSettings | null;
}): PdfTemplateData {
  const { booking, roomName, settings } = params;
  const isCancelled = booking.status === "cancelled";
  const nights =
    booking.pricingSnapshot?.nights ||
    booking.tariffSnapshot?.nights ||
    Math.max(1, calculateNights(booking.checkIn, booking.checkOut));

  const mealPlanLabel =
    booking.pricingSnapshot?.planLabel ||
    booking.tariffSnapshot?.mealPlanLabel ||
    undefined;

  const cancelledDate = isCancelled
    ? formatRecordDate(booking.cancelledAt)
    : undefined;

  const grandTotal =
    booking.pricingSnapshot?.total ??
    booking.tariffSnapshot?.estimatedTotal ??
    0;
  const advancePaid = fromPaise(toPaise(booking.advancePaid ?? 0));
  const remainingBalance =
    booking.remainingBalance !== undefined && booking.remainingBalance !== null
      ? fromPaise(toPaise(booking.remainingBalance))
      : calculateRemainingBalance(grandTotal, advancePaid);
  const paymentStatus =
    booking.paymentStatus ?? derivePaymentStatus(grandTotal, advancePaid);

  return {
    kind: "booking",
    documentTitle: isCancelled
      ? "Cancelled Booking Summary"
      : "Booking Confirmation Voucher",
    referenceLabel: "VOUCHER NO.",
    dateLabel: "BOOKING DATE",
    reference: booking.reference,
    recordDate: formatRecordDate(booking.createdAt),
    statusLabel: isCancelled ? "Cancelled" : "Confirmed",
    statusTone: isCancelled ? "cancelled" : "confirmed",
    introNote: isCancelled
      ? undefined
      : "This is to confirm the booking details as per the information below:",
    statusBanner: isCancelled
      ? {
        tone: "cancelled",
        text: `CANCELLED: This booking has been cancelled${cancelledDate ? ` on ${cancelledDate}` : ""} and is no longer an active confirmation.`,
      }
      : undefined,
    cancelledDate: cancelledDate || undefined,
    guestName: booking.guestName.trim(),
    phone: booking.phone?.trim() || undefined,
    email: booking.email?.trim() || undefined,
    checkIn: booking.checkIn,
    checkOut: booking.checkOut,
    nights,
    roomName,
    roomCount: booking.quantity,
    adults: booking.adults,
    children: booking.children,
    mealPlanLabel,
    bookedVia: formatSourceLabel(booking.source) || undefined,
    pricingSnapshot: booking.pricingSnapshot,
    tariffSnapshot: booking.tariffSnapshot,
    advancePaid,
    remainingBalance,
    paymentStatusLabel: formatPaymentStatusLabel(paymentStatus),
    hotel: buildHotelHeaderInfo(settings),
  };
}

export function buildEnquiryPdfData(params: {
  enquiry: IEnquiry;
  roomName: string;
  linkedBookingReference?: string;
  settings?: ISiteSettings | null;
}): PdfTemplateData {
  const { enquiry, roomName, linkedBookingReference, settings } = params;
  const hasLinkedBooking = Boolean(enquiry.linkedBookingId);
  const statusLabel = formatEnquiryStatusLabel(enquiry.status, hasLinkedBooking);
  const nights =
    enquiry.pricingSnapshot?.nights ||
    enquiry.tariffSnapshot?.nights ||
    Math.max(1, calculateNights(enquiry.checkIn, enquiry.checkOut));

  const mealPlanLabel =
    enquiry.pricingSnapshot?.planLabel ||
    enquiry.tariffSnapshot?.mealPlanLabel ||
    undefined;

  let statusBanner: PdfTemplateData["statusBanner"];
  if (hasLinkedBooking || enquiry.status === "confirmed") {
    statusBanner = {
      tone: "confirmed",
      text: `Booking Confirmed: This enquiry is linked to booking ${linkedBookingReference || "in our system"}. Please use the Booking Confirmation Voucher for check-in.`,
    };
  } else if (enquiry.status === "closed") {
    statusBanner = {
      tone: "info",
      text: "Enquiry Closed: No confirmed booking has been issued from this enquiry.",
    };
  } else {
    statusBanner = {
      tone: "info",
      text: `Enquiry Status: ${statusLabel} — Booking is yet to be confirmed. Final confirmation is issued once reception confirms availability.`,
    };
  }

  return {
    kind: "enquiry",
    documentTitle: "Room Enquiry Summary",
    referenceLabel: "ENQUIRY NO.",
    dateLabel: "ENQUIRY DATE",
    reference: enquiry.reference,
    recordDate: formatRecordDate(enquiry.createdAt),
    statusLabel,
    statusTone:
      hasLinkedBooking || enquiry.status === "confirmed" ? "confirmed" : "enquiry",
    statusBanner,
    guestName: enquiry.guestName.trim(),
    phone: enquiry.phone?.trim() || undefined,
    email: enquiry.email?.trim() || undefined,
    checkIn: enquiry.checkIn,
    checkOut: enquiry.checkOut,
    nights,
    roomName: roomName || enquiry.preferredRoomName?.trim() || "Preferred Room",
    adults: enquiry.adults,
    children: enquiry.children,
    mealPlanLabel,
    specialRequests: enquiry.specialRequests?.trim() || undefined,
    pricingSnapshot: enquiry.pricingSnapshot,
    tariffSnapshot: enquiry.tariffSnapshot,
    hotel: buildHotelHeaderInfo(settings),
  };
}

function registerFonts(doc: PDFKit.PDFDocument) {
  const sansPath =
    resolveAssetPath("fonts", "segoeui.ttf") || "C:\\Windows\\Fonts\\segoeui.ttf";
  const sansBoldPath =
    resolveAssetPath("fonts", "segoeuib.ttf") || "C:\\Windows\\Fonts\\segoeuib.ttf";
  const serifPath =
    resolveAssetPath("fonts", "georgia.ttf") || "C:\\Windows\\Fonts\\georgia.ttf";
  const serifBoldPath =
    resolveAssetPath("fonts", "georgiab.ttf") || "C:\\Windows\\Fonts\\georgiab.ttf";

  const hasSans = fs.existsSync(sansPath) && fs.existsSync(sansBoldPath);
  const hasSerif = fs.existsSync(serifPath) && fs.existsSync(serifBoldPath);

  if (hasSans) {
    doc.registerFont("Sans", sansPath);
    doc.registerFont("SansBold", sansBoldPath);
  }
  if (hasSerif) {
    doc.registerFont("Serif", serifPath);
    doc.registerFont("SerifBold", serifBoldPath);
  }

  return {
    sans: hasSans ? "Sans" : "Helvetica",
    sansBold: hasSans ? "SansBold" : "Helvetica-Bold",
    serif: hasSerif ? "Serif" : "Times-Roman",
    serifBold: hasSerif ? "SerifBold" : "Times-Bold",
  };
}

export async function renderGuestDocumentPdf(
  data: PdfTemplateData
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const marginX = 40;
    const marginTop = 36;
    const marginBottom = 36;
    const doc = new PDFDocument({
      size: "A4",
      margins: {
        top: marginTop,
        bottom: marginBottom,
        left: marginX,
        right: marginX,
      },
      info: {
        Title: `${data.documentTitle} - ${data.reference}`,
        Author: data.hotel.name,
        Subject: `${data.documentTitle} for ${data.guestName}`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const fonts = registerFonts(doc);
    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const contentWidth = pageWidth - marginX * 2;
    const contentBottom = pageHeight - marginBottom;

    const drawPageChrome = () => {
      doc.save();
      doc.rect(0, 0, pageWidth, pageHeight).fill(COLORS.ivory);
      doc
        .roundedRect(20, 20, pageWidth - 40, pageHeight - 40, 4)
        .lineWidth(0.9)
        .strokeColor(COLORS.goldBorder)
        .stroke();
      doc.rect(20, 20, pageWidth - 40, 4).fill(COLORS.orange);
      doc.restore();
    };

    drawPageChrome();
    doc.on("pageAdded", () => {
      drawPageChrome();
      doc.y = marginTop;
    });

    const ensureSpace = (neededHeight: number) => {
      if (doc.y + neededHeight > contentBottom) {
        doc.addPage();
        doc.y = marginTop;
      }
    };

    const logoPath = resolveAssetPath("ramodhya-logo.png");
    const headerTop = marginTop;
    const logoSize = 72;
    const rightBlockX = marginX + (logoPath ? 120 : 0);
    const rightBlockW = marginX + contentWidth - rightBlockX;
    const metaLabelW = 68;
    const metaValW = rightBlockW - metaLabelW - 8;
    if (logoPath) {
      doc.save();
      doc
        .circle(marginX + 12 + logoSize / 2, headerTop + logoSize / 2 + 2, logoSize / 2 + 2)
        .fillAndStroke(COLORS.surface, COLORS.goldBorder);
      doc
        .circle(marginX + 12 + logoSize / 2, headerTop + logoSize / 2 + 2, logoSize / 2)
        .clip();
      doc.image(logoPath, marginX + 12, headerTop + 2, {
        width: logoSize,
        height: logoSize,
      });
      doc.restore();
    }
    let hCursor = headerTop;
    doc
      .font(fonts.serifBold)
      .fontSize(16.5)
      .fillColor(COLORS.ink)
      .text(data.hotel.name.toUpperCase(), rightBlockX, hCursor, { width: rightBlockW });
    hCursor = doc.y + 4;
    const headerContactRows: Array<{ label: string; value: string }> = [
      { label: "Address", value: data.hotel.address },
      { label: "Mobile No.", value: data.hotel.phoneLine },
    ];
    if (data.hotel.email) {
      headerContactRows.push({ label: "Email", value: data.hotel.email });
    }
    headerContactRows.push({
      label: "Timings",
      value: `Check-in ${data.hotel.checkInTime} · Check-out ${data.hotel.checkOutTime}`,
    });

    for (const row of headerContactRows) {
      doc.font(fonts.sans).fontSize(8.8);
      const valH = doc.heightOfString(row.value, { width: metaValW });
      doc
        .font(fonts.sansBold)
        .fontSize(8.6)
        .fillColor(COLORS.muted)
        .text(`${row.label}:`, rightBlockX, hCursor, { width: metaLabelW });
      doc
        .font(fonts.sans)
        .fontSize(8.8)
        .fillColor(COLORS.ink)
        .text(row.value, rightBlockX + metaLabelW + 6, hCursor, {
          width: metaValW,
        });
      hCursor += Math.max(13, valH + 2);
    }

    doc
      .font(fonts.sansBold)
      .fontSize(8.4)
      .fillColor(COLORS.orange)
      .text("ramodhya.com", rightBlockX, hCursor + 1, {
        width: rightBlockW,
        link: "https://ramodhya.com/",
      });
    hCursor += 14;

    doc.y = Math.max(headerTop + logoSize + 10, hCursor + 6);
    // 2. TITLE + 3-BOX META ROW (Voucher No., Booking Date, Check-in Date)
    // =========================================================================
    const titleColor =
      data.statusTone === "cancelled" ? COLORS.redText : COLORS.orange;
    doc.font(fonts.serifBold)
      .fontSize(16)
      .fillColor(titleColor)
      .text(data.documentTitle.toUpperCase(), marginX, doc.y, {
        width: contentWidth,
        align: "center",
      });
    const titleRuleY = doc.y + 3;
    doc
      .moveTo(marginX + 60, titleRuleY)
      .lineTo(marginX + contentWidth - 60, titleRuleY)
      .lineWidth(1)
      .strokeColor(COLORS.goldBorder)
      .stroke();
    doc.y = titleRuleY + 12;
    const threeBoxes: Array<{ label: string; value: string }> = [
      { label: data.referenceLabel, value: data.reference },
      { label: data.dateLabel, value: data.recordDate || "—" },
      { label: "CHECK-IN DATE", value: formatStayIsoDate(data.checkIn) },
    ];

    const boxGap = 10;
    const boxW = (contentWidth - boxGap * 2) / 3;
    const outerBoxH = 48;
    const boxesY = doc.y;

    threeBoxes.forEach((item, idx) => {
      const bx = marginX + idx * (boxW + boxGap);
      doc
        .roundedRect(bx, boxesY, boxW, outerBoxH, 7)
        .fillAndStroke(COLORS.surface, COLORS.goldBorder);

      doc
        .font(fonts.sansBold)
        .fontSize(7.8)
        .fillColor(COLORS.muted)
        .text(item.label, bx + 8, boxesY + 6, {
          width: boxW - 16,
          align: "center",
        });

      doc
        .roundedRect(bx + 10, boxesY + 20, boxW - 20, 21, 4)
        .fillAndStroke(COLORS.ivory, COLORS.hairline);
      doc
        .font(fonts.sansBold)
        .fontSize(9.8)
        .fillColor(COLORS.ink)
        .text(item.value, bx + 12, boxesY + 24.5, {
          width: boxW - 24,
          align: "center",
        });
    });
    doc.y = boxesY + outerBoxH + 12;
    if (data.statusBanner) {
      const bannerTheme =
        data.statusBanner.tone === "cancelled"
          ? { fg: COLORS.redText, bg: COLORS.redBg, border: COLORS.redBorder }
          : data.statusBanner.tone === "confirmed"
            ? { fg: COLORS.greenText, bg: COLORS.greenBg, border: COLORS.greenBorder }
            : { fg: COLORS.amberText, bg: COLORS.amberBg, border: COLORS.amberBorder };
      doc.font(fonts.sansBold).fontSize(8.8);
      const textH = doc.heightOfString(data.statusBanner.text, {
        width: contentWidth - 22,
      });
      const bH = textH + 12;
      ensureSpace(bH + 10);
      const by = doc.y;
      doc
        .roundedRect(marginX, by, contentWidth, bH, 4)
        .fillAndStroke(bannerTheme.bg, bannerTheme.border);
      doc
        .font(fonts.sansBold)
        .fontSize(8.8)
        .fillColor(bannerTheme.fg)
        .text(data.statusBanner.text, marginX + 11, by + 6, { width: contentWidth - 22 });
      doc.y = by + bH + 10;
    } else if (data.introNote) {
      doc
        .font(fonts.sansBold)
        .fontSize(9.2)
        .fillColor(COLORS.ink)
        .text(data.introNote, marginX, doc.y, { width: contentWidth });
      doc.y += 8;
    }
    interface TableRow {
      label: string;
      value: string;
      isStatusBadge?: boolean;
    }

    const detailRows: TableRow[] = [];
    if (data.bookedVia) {
      detailRows.push({ label: "BOOKED BY", value: data.bookedVia });
    }
    detailRows.push({ label: "GUEST NAME", value: data.guestName });
    if (data.phone) {
      detailRows.push({ label: "CONTACT PHONE", value: data.phone });
    }
    if (data.email) {
      detailRows.push({ label: "EMAIL ADDRESS", value: data.email });
    }
    detailRows.push(
      {
        label: "CHECK-IN DATE",
        value: `${formatStayIsoDate(data.checkIn)} (${data.hotel.checkInTime})`,
      },
      {
        label: "CHECK-OUT DATE",
        value: `${formatStayIsoDate(data.checkOut)} (${data.hotel.checkOutTime})`,
      },
    );
    const paxText =
      data.children > 0
        ? `${data.adults} ${data.adults === 1 ? "Adult" : "Adults"}, ${data.children} ${data.children === 1 ? "Child" : "Children"}`
        : `${data.adults} ${data.adults === 1 ? "Adult" : "Adults"}`;
    const roomCountPart =
      typeof data.roomCount === "number" && data.roomCount > 0
        ? ` · ${data.roomCount} ${data.roomCount === 1 ? "Room" : "Rooms"}`
        : "";
    const nightsPart = ` (${data.nights} ${data.nights === 1 ? "Night" : "Nights"})`;

    detailRows.push(
      {
        label: "GUESTS & ROOMS",
        value: `${paxText}${roomCountPart}${nightsPart}`,
      },
      { label: "ROOM TYPE", value: data.roomName }
    );

    if (data.mealPlanLabel) {
      detailRows.push({ label: "MEAL PLAN", value: data.mealPlanLabel });
    }
    if (data.specialRequests) {
      detailRows.push({
        label: "SPECIAL REQUESTS",
        value: data.specialRequests,
      });
    }
    detailRows.push({
      label: data.kind === "enquiry" ? "ENQUIRY STATUS" : "BOOKING STATUS",
      value: data.statusLabel,
      isStatusBadge: true,
    });
    const drawSectionHeading = (title: string) => {
      ensureSpace(34);
      const y = doc.y;
      doc
        .font(fonts.serifBold)
        .fontSize(12)
        .fillColor(COLORS.ink)
        .text(title, marginX, y);
      const lineY = y + 17;
      doc
        .moveTo(marginX, lineY)
        .lineTo(marginX + contentWidth, lineY)
        .lineWidth(0.75)
        .strokeColor(COLORS.goldBorder)
        .stroke();
      doc.y = lineY + 8;
    };
    const labelColW = 178;
    const valueColW = contentWidth - labelColW;

    drawSectionHeading("Guest & Stay Details");
    for (let i = 0; i < detailRows.length; i++) {
      const row = detailRows[i];
      doc.font(fonts.sansBold).fontSize(9.2);
      const valTextH = row.isStatusBadge
        ? 18
        : doc.heightOfString(row.value, { width: valueColW - 24 });
      const rowH = Math.max(23, valTextH + 10);

      ensureSpace(rowH + 2);
      const ry = doc.y;
      // Cell backgrounds + gold grid lines
      doc
        .rect(marginX, ry, labelColW, rowH)
        .fillAndStroke(COLORS.ivoryDeep, COLORS.goldBorder);
      doc
        .rect(marginX + labelColW, ry, valueColW, rowH)
        .fillAndStroke(COLORS.surface, COLORS.goldBorder);
      doc
        .font(fonts.sansBold)
        .fontSize(8.2)
        .fillColor(COLORS.muted)
        .text(row.label, marginX + 12, ry + (rowH - 10) / 2, {
          width: labelColW - 20,
        });
      // Right value (pill badge for status)
      if (row.isStatusBadge) {
        const badgeTheme =
          data.statusTone === "cancelled"
            ? { fg: COLORS.redText, bg: COLORS.redBg, border: COLORS.redBorder }
            : data.statusTone === "confirmed"
              ? { fg: COLORS.greenText, bg: COLORS.greenBg, border: COLORS.greenBorder }
              : { fg: COLORS.amberText, bg: COLORS.amberBg, border: COLORS.amberBorder };
        const labelUpper = row.value.toUpperCase();
        doc.font(fonts.sansBold).fontSize(8.5);
        const pillW = Math.max(92, doc.widthOfString(labelUpper) + 28);
        const pillH = 18;
        const px = marginX + labelColW + 12;
        const py = ry + (rowH - pillH) / 2;
        doc.roundedRect(px, py, pillW, pillH, 4).fillAndStroke(badgeTheme.bg, badgeTheme.border);
        doc.font(fonts.sansBold)
          .fontSize(8.4)
          .fillColor(badgeTheme.fg)
          .text(labelUpper, px, py + 3.5, {
            width: pillW,
            align: "center",
          });
      } else {
        doc
          .font(row.label === "GUEST NAME" ? fonts.sansBold : fonts.sans)
          .fontSize(9.2)
          .fillColor(COLORS.ink)
          .text(
            row.value,
            marginX + labelColW + 12,
            ry + (rowH - valTextH) / 2 - 0.5,
            { width: valueColW - 24 }
          );
      }
      doc.y = ry + rowH;
    }
    doc.y += 12;
    const pricing = data.pricingSnapshot;
    const tariff = data.tariffSnapshot;

    if (pricing || tariff) {
      drawSectionHeading(
        data.kind === "enquiry" ? "Quoted Stay Pricing" : "Stay Price Breakdown"
      );
      const totalAmount = pricing ? pricing.total : tariff!.estimatedTotal;
      const advanceAmount = data.advancePaid ?? 0;
      const balanceAmount =
        data.statusTone === "cancelled"
          ? 0
          : data.remainingBalance !== undefined
            ? data.remainingBalance
            : Math.max(0, totalAmount - advanceAmount);

      // Build concise GST & rate breakdown summary line
      let gstSummaryLine = "";
      if (pricing) {
        const unitDesc = `${pricing.nights} ${pricing.nights === 1 ? "night" : "nights"} × ${pricing.rooms} ${pricing.rooms === 1 ? "room" : "rooms"}`;
        const parts: string[] = [];
        if (pricing.pricingMode === "package" || pricing.isPackageRate) {
          parts.push(`Package: ${formatInr(pricing.roomCharge)} · ${unitDesc}`);
        } else {
          parts.push(`Room: ${formatInr(pricing.roomCharge)} · ${unitDesc}`);
          if (pricing.tariffCharge > 0 || pricing.hasAdditionalTariff) {
            parts.push(`Tariff: ${formatInr(pricing.tariffCharge)}`);
          }
        }
        parts.push(`Subtotal: ${formatInr(pricing.subtotal)}`);
        parts.push(
          pricing.gstPercent > 0
            ? `GST (${pricing.gstPercent}%): ${formatInr(pricing.gstAmount)}`
            : `GST: ₹0 (Not applied)`
        );
        parts.push(`Grand Total: ${formatInr(pricing.total)}`);
        gstSummaryLine = parts.join("   ·   ");
      } else if (tariff) {
        gstSummaryLine = `Saved Quote (${tariff.mealPlanLabel}, pre-GST record): ${formatInr(tariff.estimatedTotal)}`;
      }
      doc.font(fonts.sans).fontSize(8.4);
      const gstH = doc.heightOfString(gstSummaryLine, { width: contentWidth - 24 });
      if (data.kind === "booking") {
        const gstStripH = gstSummaryLine ? Math.max(22, gstH + 12) : 0;
        const payRowH = 58;
        const cardH = payRowH + gstStripH;
        ensureSpace(cardH + 14);

        const py = doc.y;
        doc
          .roundedRect(marginX, py, contentWidth, cardH, 7)
          .fillAndStroke(COLORS.surface, COLORS.goldBorder);
        const thirdW = contentWidth / 3;
        const payStatusUpper = (data.paymentStatusLabel || "Unpaid").toUpperCase();
        const paymentColumns = [
          {
            title: "TOTAL AMOUNT",
            value: formatInr(totalAmount),
            sub: pricing
              ? pricing.gstPercent > 0
                ? `Incl. ${pricing.gstPercent}% GST`
                : "GST Not Applied (₹0)"
              : "Saved quote",
            color: COLORS.ink,
            subColor: COLORS.muted,
          },
          {
            title: "ADVANCE PAID",
            value: formatInr(advanceAmount),
            sub:
              advanceAmount > 0
                ? `(${payStatusUpper})`
                : "(UNPAID)",
            color: COLORS.ink,
            subColor: advanceAmount > 0 ? COLORS.greenText : COLORS.muted,
          },
          {
            title:
              data.statusTone === "cancelled"
                ? "BALANCE DUE"
                : "REMAINING BALANCE",
            value:
              data.statusTone === "cancelled"
                ? formatInr(0)
                : formatInr(balanceAmount),
            sub:
              data.statusTone === "cancelled"
                ? "(CANCELLED)"
                : balanceAmount === 0 && advanceAmount > 0
                  ? "(PAID IN FULL)"
                  : "(BALANCE DUE)",
            color:
              data.statusTone === "cancelled"
                ? COLORS.muted
                : balanceAmount === 0 && advanceAmount > 0
                  ? COLORS.greenText
                  : COLORS.orange,
            subColor:
              data.statusTone === "cancelled"
                ? COLORS.muted
                : balanceAmount === 0 && advanceAmount > 0
                  ? COLORS.greenText
                  : COLORS.redText,
          },
        ];

        paymentColumns.forEach((col, idx) => {
          const cx = marginX + idx * thirdW;
          if (idx > 0) {
            doc
              .moveTo(cx, py + 8)
              .lineTo(cx, py + payRowH - 6)
              .lineWidth(0.6)
              .strokeColor(COLORS.hairline)
              .stroke();
          }
          doc
            .font(fonts.sansBold)
            .fontSize(7.8)
            .fillColor(COLORS.muted)
            .text(col.title, cx + 6, py + 7, {
              width: thirdW - 12,
              align: "center",
            });
          doc
            .font(fonts.sansBold)
            .fontSize(13)
            .fillColor(col.color)
            .text(col.value, cx + 6, py + 20, {
              width: thirdW - 12,
              align: "center",
            });
          doc
            .font(fonts.sansBold)
            .fontSize(7.2)
            .fillColor(col.subColor)
            .text(col.sub, cx + 6, py + 39, {
              width: thirdW - 12,
              align: "center",
            });
        });

        if (gstSummaryLine) {
          doc
            .moveTo(marginX + 10, py + payRowH)
            .lineTo(marginX + contentWidth - 10, py + payRowH)
            .lineWidth(0.6)
            .strokeColor(COLORS.hairline)
            .stroke();
          doc
            .font(fonts.sans)
            .fontSize(8)
            .fillColor(COLORS.muted)
            .text(gstSummaryLine, marginX + 10, py + payRowH + 5.5, {
              width: contentWidth - 20,
              align: "center",
            });
        }

        doc.y = py + cardH + 12;
      } else {
        const cardH = Math.max(44, 30 + gstH);
        ensureSpace(cardH + 14);
        const py = doc.y;
        doc
          .roundedRect(marginX, py, contentWidth, cardH, 7)
          .fillAndStroke(COLORS.surface, COLORS.goldBorder);
        doc.font(fonts.sansBold)
          .fontSize(8)
          .fillColor(COLORS.muted)
          .text("QUOTED STAY PRICING", marginX + 12, py + 7);
        doc
          .font(fonts.sansBold)
          .fontSize(10.5)
          .fillColor(COLORS.orange)
          .text(
            `Estimated Total: ${formatInr(totalAmount)}`,
            marginX + contentWidth - 190,
            py + 6,
            { width: 178, align: "right" }
          );
        doc
          .font(fonts.sans)
          .fontSize(8.4)
          .fillColor(COLORS.ink)
          .text(gstSummaryLine, marginX + 12, py + 23, {
            width: contentWidth - 24,
          });
        doc.y = py + cardH + 12;
      }
    }
    const termsLines: string[] = [
      `1. Standard Check-in is ${data.hotel.checkInTime} and Check-out is ${data.hotel.checkOutTime}.`,
    ];
    if (data.hotel.earlyCheckInPolicy) {
      termsLines.push(`2. ${data.hotel.earlyCheckInPolicy}`);
    } else {
      termsLines.push(
        "2. Early check-in and late check-out are subject to room availability. Valid government ID proof is mandatory at check-in."
      );
    }
    if (data.hotel.cancellationPolicy && data.statusTone !== "cancelled") {
      termsLines.push(`3. Cancellation Policy: ${data.hotel.cancellationPolicy}`);
    }
    termsLines.push(
      `${termsLines.length + 1}. For any arrival or booking assistance, please contact reception on ${data.hotel.phoneLine}.`
    );
    const termsBody = termsLines.join("\n");
    doc.font(fonts.sans).fontSize(8);
    const termsBodyH = doc.heightOfString(termsBody, {
      width: contentWidth,
      lineGap: 2,
    });
    const closingLine = "Thank you for choosing Hotel Ramodhya.";
    const welcomePrefix = "We’d love to welcome you again · ";
    const domainLabel = "ramodhya.com";
    const footerBlockH = 24 + termsBodyH + 46;
    ensureSpace(footerBlockH);
    const fy = Math.max(doc.y + 4, contentBottom - footerBlockH);
    doc
      .moveTo(marginX, fy)
      .lineTo(marginX + contentWidth, fy)
      .lineWidth(0.8)
      .strokeColor(COLORS.goldBorder)
      .stroke();

    doc
      .font(fonts.sansBold)
      .fontSize(8.4)
      .fillColor(COLORS.ink)
      .text("TERMS & CONDITIONS", marginX, fy + 8);

    doc
      .font(fonts.sans)
      .fontSize(8)
      .fillColor(COLORS.muted)
      .text(termsBody, marginX, fy + 21, {
        width: contentWidth,
        lineGap: 2,
      });

    doc
      .font(fonts.serifBold)
      .fontSize(10.5)
      .fillColor(COLORS.orange)
      .text(closingLine, marginX, fy + 26 + termsBodyH + 5, {
        width: contentWidth,
        align: "center",
      });

    doc.font(fonts.sans).fontSize(8.4);
    const prefixW = doc.widthOfString(welcomePrefix);
    doc.font(fonts.sansBold).fontSize(8.4);
    const domainW = doc.widthOfString(domainLabel);
    const welcomeStartX = marginX + (contentWidth - (prefixW + domainW)) / 2;
    const welcomeY = fy + 26 + termsBodyH + 22;

    doc
      .font(fonts.sans)
      .fontSize(8.4)
      .fillColor(COLORS.muted)
      .text(welcomePrefix, welcomeStartX, welcomeY, { lineBreak: false });
    doc
      .font(fonts.sansBold)
      .fontSize(8.4)
      .fillColor(COLORS.orange)
      .text(domainLabel, welcomeStartX + prefixW, welcomeY, {
        link: "https://ramodhya.com/",
        lineBreak: false,
      });

    doc.end();
  });
}
