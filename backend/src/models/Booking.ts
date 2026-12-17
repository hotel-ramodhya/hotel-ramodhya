import mongoose, { Schema, type Document, type Types } from "mongoose";
import {
  pricingSnapshotSchema,
  tariffSnapshotSchema,
  type IPricingSnapshot,
  type ITariffSnapshot,
} from "./Enquiry.js";

export type BookingStatus = "confirmed" | "cancelled";
export type BookingSource = string;

export interface IBooking extends Document {
  reference: string;
  guestName: string;
  phone: string;
  email: string;
  roomTypeId: Types.ObjectId;
  tariffSnapshot?: ITariffSnapshot;
  pricingSnapshot?: IPricingSnapshot;
  checkIn: string;
  checkOut: string;
  quantity: number;
  adults: number;
  children: number;
  status: BookingStatus;
  source: BookingSource;
  linkedEnquiryId?: Types.ObjectId;
  internalNotes: string;
  cancelledAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const bookingSchema = new Schema<IBooking>(
  {
    reference: { type: String, required: true, unique: true, trim: true },
    guestName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, default: "", trim: true },
    roomTypeId: {
      type: Schema.Types.ObjectId,
      ref: "RoomType",
      required: true,
      index: true,
    },
    tariffSnapshot: { type: tariffSnapshotSchema, default: undefined },
    pricingSnapshot: { type: pricingSnapshotSchema, default: undefined },
    checkIn: { type: String, required: true, index: true },
    checkOut: { type: String, required: true, index: true },
    quantity: { type: Number, required: true, min: 1 },
    adults: { type: Number, required: true, min: 1, default: 2 },
    children: { type: Number, required: true, min: 0, default: 0 },
    status: {
      type: String,
      enum: ["confirmed", "cancelled"],
      default: "confirmed",
      index: true,
    },
    source: {
      type: String,
      trim: true,
      maxlength: 80,
      default: "Direct",
    },
    linkedEnquiryId: {
      type: Schema.Types.ObjectId,
      ref: "Enquiry",
      default: undefined,
    },
    internalNotes: { type: String, default: "", trim: true },
    cancelledAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Compound index for fast availability range queries and admin filters
bookingSchema.index({ roomTypeId: 1, status: 1, checkIn: 1, checkOut: 1 });
bookingSchema.index({ status: 1, checkIn: 1, createdAt: -1 });
bookingSchema.index({ status: 1, checkOut: 1 });

// Unique link preventing duplicate bookings from the same enquiry even under concurrency
bookingSchema.index(
  { linkedEnquiryId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      linkedEnquiryId: { $exists: true, $type: "objectId" },
    },
  }
);

export const Booking = mongoose.model<IBooking>("Booking", bookingSchema);
