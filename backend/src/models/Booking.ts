import mongoose, { Schema, type Document, type Types } from "mongoose";
import type { PaymentStatus } from "../services/pricing.service.js";
import {
  pricingSnapshotSchema,
  tariffSnapshotSchema,
  type IPricingSnapshot,
  type ITariffSnapshot,
} from "./Enquiry.js";

export type BookingStatus = "confirmed" | "cancelled";
export type BookingSource = string;

export interface IBookingPayment {
  _id: Types.ObjectId;
  amount: number;
  method: string;
  note: string;
  idempotencyKey?: string;
  recordedAt: Date;
}

const bookingPaymentSchema = new Schema<IBookingPayment>(
  {
    amount: { type: Number, required: true, min: 0 },
    method: { type: String, trim: true, maxlength: 40, default: "Advance" },
    note: { type: String, trim: true, maxlength: 300, default: "" },
    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: 120,
      default: undefined,
    },
    recordedAt: { type: Date, default: () => new Date() },
  },
  { _id: true }
);

export interface IBooking extends Document {
  reference: string;
  createIdempotencyKey?: string;
  guestName: string;
  phone: string;
  email: string;
  roomTypeId: Types.ObjectId;
  tariffSnapshot?: ITariffSnapshot;
  pricingSnapshot?: IPricingSnapshot;
  customPrice?: number;
  applyGst: boolean;
  advancePaid: number;
  remainingBalance: number;
  paymentStatus: PaymentStatus;
  payments: IBookingPayment[];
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
    createIdempotencyKey: {
      type: String,
      trim: true,
      maxlength: 120,
      default: undefined,
    },
    guestName: { type: String, required: true, trim: true },
    phone: { type: String, default: "", trim: true },
    email: { type: String, default: "", trim: true },
    roomTypeId: {
      type: Schema.Types.ObjectId,
      ref: "RoomType",
      required: true,
      index: true,
    },
    tariffSnapshot: { type: tariffSnapshotSchema, default: undefined },
    pricingSnapshot: { type: pricingSnapshotSchema, default: undefined },
    customPrice: { type: Number, min: 0, default: undefined },
    applyGst: { type: Boolean, default: true },
    advancePaid: { type: Number, min: 0, default: 0 },
    remainingBalance: { type: Number, min: 0, default: 0 },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "partially_paid", "paid"] satisfies PaymentStatus[],
      default: "unpaid",
      index: true,
    },
    payments: { type: [bookingPaymentSchema], default: [] },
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

bookingSchema.index(
  { createIdempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      createIdempotencyKey: { $exists: true, $type: "string" },
    },
  }
);

export const Booking = mongoose.model<IBooking>("Booking", bookingSchema);
