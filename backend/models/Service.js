import mongoose from "mongoose";

const serviceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    about: {
      type: String,
      default: "",
    },
    shortDescription: {
      type: String,
      default: "",
    },
    price: {
      type: Number,
      default: 0,
      min: 0,
    },
    available: {
      type: Boolean,
      default: true,
    },
    imageUrl: {
      type: String,
      default: null,
    },
    imagePublicId: {
      type: String,
      default: null,
    },
    dates: {
      type: [String],
      default: [],
    },
    slots: {
      type: Map,
      of: [String],
      default: {},
    },
    instructions: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true },
);

export default mongoose.model("Service", serviceSchema);
