import mongoose, { Schema, type Document, type Types } from "mongoose";
import type { PricingBreakdown, PricingMode } from "../services/pricing.service.js";

export type EnquiryStatus = "new" | "contacted" | "confirmed" | "closed";

export type IPricingSnapshot = PricingBreakdown;

export const pricingSnapshotSchema = new Schema<IPricingSnapshot>(
  {
    currency: { type: String, enum: ["INR"], default: "INR" },
    pricingMode: {
      type: String,
      enum: ["room_only", "package", "addon"] satisfies PricingMode[],
      default: "room_only",
    },
    nights: { type: Number, required: true, min: 1 },
    rooms: { type: Number, required: true, min: 1, default: 1 },
    perNightRoomCharge: { type: Number, required: true, min: 0 },
    perNightTariffCharge: { type: Number, required: true, min: 0, default: 0 },
    perNightSubtotal: { type: Number, required: true, min: 0 },
    perNightGstAmount: { type: Number, required: true, min: 0 },
    perNightTotal: { type: Number, required: true, min: 0 },
    roomCharge: { type: Number, required: true, min: 0 },
    tariffCharge: { type: Number, required: true, min: 0, default: 0 },
    hasAdditionalTariff: { type: Boolean, required: true, default: false },
    subtotal: { type: Number, required: true, min: 0 },
    gstRate: { type: Number, required: true, min: 0 },
    gstPercent: { type: Number, required: true, min: 0 },
    gstAmount: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
    taxInclusiveLabel: { type: String, required: true, default: "Incl. 5% GST" },
    isPackageRate: { type: Boolean, required: true, default: false },
    planCode: { type: String, trim: true, uppercase: true },
    planLabel: { type: String, trim: true },
  },
  { _id: false }
);

export interface ITariffSnapshot {
  tariffId?: Types.ObjectId;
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

export const tariffSnapshotSchema = new Schema<ITariffSnapshot>(
  {
    tariffId: {
      type: Schema.Types.ObjectId,
      ref: "RoomTariff",
      default: undefined,
    },
    mealPlanCode: { type: String, required: true, trim: true, uppercase: true },
    mealPlanLabel: { type: String, required: true, trim: true },
    inclusions: { type: [String], default: [] },
    nightlyRate: { type: Number, required: true, min: 0 },
    pricingMode: {
      type: String,
      enum: ["package", "addon"],
      default: undefined,
    },
    nights: { type: Number, required: true, min: 1 },
    estimatedTotal: { type: Number, required: true, min: 0 },
    subtotal: { type: Number, min: 0, default: undefined },
    gstRate: { type: Number, min: 0, default: undefined },
    gstPercent: { type: Number, min: 0, default: undefined },
    gstAmount: { type: Number, min: 0, default: undefined },
    total: { type: Number, min: 0, default: undefined },
    pricingBasis: {
      type: String,
      enum: ["per_room_per_night"],
      default: "per_room_per_night",
    },
  },
  { _id: false }
);

export interface IEnquiry extends Document {
  reference: string;
  idempotencyKey?: string;
  guestName: string;
  phone: string;
  email: string;
  roomTypeId?: Types.ObjectId;
  roomSlug: string;
  preferredRoomName: string;
  tariffSnapshot?: ITariffSnapshot;
  pricingSnapshot?: IPricingSnapshot;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  specialRequests: string;
  internalNotes: string;
  status: EnquiryStatus;
  linkedBookingId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const enquirySchema = new Schema<IEnquiry>(
  {
    reference: { type: String, required: true, unique: true, trim: true },
    idempotencyKey: { type: String, trim: true, default: undefined },
    guestName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, default: "", trim: true },
    roomTypeId: {
      type: Schema.Types.ObjectId,
      ref: "RoomType",
      default: undefined,
    },
    roomSlug: { type: String, default: "", trim: true },
    preferredRoomName: { type: String, default: "", trim: true },
    tariffSnapshot: { type: tariffSnapshotSchema, default: undefined },
    pricingSnapshot: { type: pricingSnapshotSchema, default: undefined },
    checkIn: { type: String, required: true },
    checkOut: { type: String, required: true },
    adults: { type: Number, required: true, min: 1, default: 2 },
    children: { type: Number, required: true, min: 0, default: 0 },
    specialRequests: { type: String, default: "", trim: true },
    internalNotes: { type: String, default: "", trim: true },
    status: {
      type: String,
      enum: ["new", "contacted", "confirmed", "closed"],
      default: "new",
      index: true,
    },
    linkedBookingId: {
      type: Schema.Types.ObjectId,
      ref: "Booking",
      default: undefined,
    },
  },
  { timestamps: true }
);

// Idempotency key deduplicates double-clicks / retries on public enquiry submission
enquirySchema.index(
  { idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      idempotencyKey: { $exists: true, $type: "string" },
    },
  }
);

enquirySchema.index({ createdAt: -1 });
enquirySchema.index({ status: 1, createdAt: -1 });

export const Enquiry = mongoose.model<IEnquiry>("Enquiry", enquirySchema);
