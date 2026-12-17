import mongoose, { Schema, type Document, type Types } from "mongoose";

export type TariffPricingMode = "package" | "addon";

export interface IRoomTariff extends Document {
  roomTypeId: Types.ObjectId;
  mealPlanCode: string;
  label: string;
  inclusions: string[];
  nightlyRate: number;
  pricingMode: TariffPricingMode;
  validFrom?: string | null;
  validTo?: string | null;
  isActive: boolean;
  isDefault: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const roomTariffSchema = new Schema<IRoomTariff>(
  {
    roomTypeId: {
      type: Schema.Types.ObjectId,
      ref: "RoomType",
      required: true,
      index: true,
    },
    mealPlanCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    label: {
      type: String,
      required: true,
      trim: true,
    },
    inclusions: {
      type: [String],
      default: [],
    },
    nightlyRate: {
      type: Number,
      required: true,
      min: 0,
    },
    pricingMode: {
      type: String,
      enum: ["package", "addon"],
      default: "package",
    },
    validFrom: {
      type: String,
      default: null,
      trim: true,
    },
    validTo: {
      type: String,
      default: null,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

roomTariffSchema.index({ roomTypeId: 1, isActive: 1, sortOrder: 1 });
roomTariffSchema.index({ roomTypeId: 1, mealPlanCode: 1 });

export const RoomTariff = mongoose.model<IRoomTariff>(
  "RoomTariff",
  roomTariffSchema
);
