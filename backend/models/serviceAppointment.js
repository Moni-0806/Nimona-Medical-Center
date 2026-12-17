import mongoose from "mongoose";

const serviceAppointmentSchema = new mongoose.Schema(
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
      min: 0,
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
    notes: {
      type: String,
      default: "",
      trim: true,
    },
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Service",
      required: true,
      index: true,
    },
    serviceName: {
      type: String,
      required: true,
    },
    serviceImage: {
      url: { type: String, default: "" },
      publicId: { type: String, default: "" },
    },
    fees: {
      type: Number,
      required: true,
      min: 0,
    },
    date: {
      type: String,
      required: true,
    },
    hour: {
      type: Number,
      required: true,
    },
    minute: {
      type: Number,
      required: true,
    },
    ampm: {
      type: String,
      enum: ["AM", "PM"],
      required: true,
    },
    status: {
      type: String,
      enum: ["Pending", "Confirmed", "Rescheduled", "Completed", "Canceled"],
      default: "Pending",
    },
    rescheduledTo: {
      date: { type: String, default: null },
      hour: { type: Number, default: null },
      minute: { type: Number, default: null },
      ampm: {
        type: String,
        enum: ["AM", "PM", null],
        default: null,
      },
    },
    payment: {
      method: {
        type: String,
        enum: ["Cash", "Online"],
        default: "Cash",
      },
      status: {
        type: String,
        enum: ["Pending", "Paid", "Confirmed", "Failed", "Canceled", "Refunded"],
        default: "Pending",
      },
      amount: {
        type: Number,
        required: true,
        min: 0,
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
      paidAt: {
        type: Date,
        default: null,
      },
      sessionId: {
        type: String,
        default: "",
        index: true,
      },
      meta: {
        type: mongoose.Schema.Types.Mixed,
        default: {},
      },
    },
    createdBy: {
      type: String,
      default: null,
      index: true,
    },
  },
  { timestamps: true },
);

serviceAppointmentSchema.index(
  { serviceId: 1, date: 1, hour: 1, minute: 1, ampm: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ["Pending", "Confirmed", "Completed", "Rescheduled"] },
    },
  },
);

serviceAppointmentSchema.index(
  { "payment.txRef": 1 },
  {
    unique: true,
    partialFilterExpression: {
      "payment.txRef": { $type: "string" },
    },
  },
);

export default mongoose.model("ServiceAppointment", serviceAppointmentSchema);
