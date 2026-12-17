import mongoose from "mongoose";

const appointmentSchema = new mongoose.Schema(
  {
    patientName: {
      type: String,
      required: true,
      trim: true,
    },
    mobile: {
      type: String,
      required: true,
      trim: true,
    },
    age: {
      type: Number,
      default: null,
    },
    gender: {
      type: String,
      enum: ["", "Male", "Female", "Other"],
      default: "",
    },
    email: {
      type: String,
      default: "",
      trim: true,
    },
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Doctor",
      required: true,
      index: true,
    },
    doctorName: {
      type: String,
      default: "",
    },
    speciality: {
      type: String,
      default: "",
    },
    doctorImage: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },
    date: {
      type: String,
      required: true,
    },
    time: {
      type: String,
      required: true,
    },
    fees: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    status: {
      type: String,
      enum: ["Pending", "Confirmed", "Completed", "Canceled", "Rescheduled"],
      default: "Pending",
    },
    rescheduledTo: {
      date: { type: String, default: null },
      time: { type: String, default: null },
    },
    payment: {
      method: {
        type: String,
        enum: ["Cash", "Online"],
        default: "Cash",
      },
      status: {
        type: String,
        enum: ["Pending", "Paid", "Failed", "Refunded", "Canceled"],
        default: "Pending",
      },
      amount: {
        type: Number,
        default: 0,
      },
      provider: {
        type: String,
        enum: ["", "chapa", "stripe", "cash", "free"],
        default: "",
      },
      providerId: {
        type: String,
        default: "",
      },
      providerReference: {
        type: String,
        default: "",
      },
      txRef: {
        type: String,
        default: null,
      },
      currency: {
        type: String,
        default: "ETB",
      },
      mode: {
        type: String,
        enum: ["", "test", "live"],
        default: "",
      },
      checkoutUrl: {
        type: String,
        default: "",
      },
      expiresAt: {
        type: Date,
        default: null,
        index: true,
      },
      meta: {
        type: mongoose.Schema.Types.Mixed,
        default: {},
      },
    },
    sessionId: {
      type: String,
      default: null,
      index: true,
    },
    paidAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: String,
      default: null,
      index: true,
    },
    owner: {
      type: String,
      default: null,
    },
    notes: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { timestamps: true },
);

appointmentSchema.index(
  { doctorId: 1, date: 1, time: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ["Pending", "Confirmed", "Completed", "Rescheduled"] },
    },
  },
);

appointmentSchema.index(
  { "payment.txRef": 1 },
  {
    unique: true,
    partialFilterExpression: {
      "payment.txRef": { $type: "string" },
    },
  },
);

export default mongoose.model("Appointment", appointmentSchema);
