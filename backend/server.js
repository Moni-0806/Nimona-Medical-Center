import "./config/loadEnv.js";
import express from "express";
import cors from "cors";
import { clerkMiddleware } from "@clerk/express";
import { connectDatabase } from "./config/db.js";

import doctorRoutes from "./routes/doctorRoutes.js";
import serviceRoutes from "./routes/serviceRoutes.js";
import appointmentRoutes from "./routes/appointmentRoutes.js";
import serviceAppointmentRoutes from "./routes/serviceAppointmentRoutes.js";
import adminAuthRoutes from "./routes/adminAuthRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import { stripeWebhook } from "./controllers/stripeController.js";
import {
  chapaCallback,
  chapaWebhook,
  expirePendingBookings,
} from "./controllers/paymentController.js";
import { validateChapaConfig } from "./config/chapa.js";

const app = express();
app.disable("x-powered-by");

app.use(
  cors({
    origin: [
      process.env.FRONTEND_URL,
      process.env.ADMIN_URL,
      "http://localhost:5173",
      "http://localhost:5174",
    ].filter(Boolean),
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "Stripe-Signature",
      "x-chapa-signature",
      "chapa-signature",
      "x-notify-role",
    ],
    maxAge: 86400,
  }),
);

app.post(
  "/api/payments/chapa/webhook",
  express.raw({ type: "application/json" }),
  chapaWebhook,
);
app.get("/api/payments/chapa/callback", chapaCallback);

app.post(
  "/api/stripe/webhook",
  express.raw({ type: "application/json" }),
  stripeWebhook,
);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
const clerkPublishableKey =
  process.env.CLERK_PUBLISHABLE_KEY || process.env.VITE_CLERK_PUBLISHABLE_KEY;
const clerkSecretKey = process.env.CLERK_SECRET_KEY?.trim();
const secretKeyMode = clerkSecretKey?.match(/^sk_(test|live)_/)?.[1];
const publishableKeyMode = clerkPublishableKey?.match(/^pk_(test|live)_/)?.[1];

if (!clerkSecretKey) {
  throw new Error(
    "CLERK_SECRET_KEY is missing; set the Clerk secret key in backend/.env",
  );
}
if (!secretKeyMode) {
  throw new Error(
    "CLERK_SECRET_KEY must start with sk_test_ or sk_live_; use the secret key from Clerk, not the publishable key",
  );
}
if (clerkPublishableKey && !publishableKeyMode) {
  throw new Error("Clerk publishable key must start with pk_test_ or pk_live_");
}
if (publishableKeyMode && secretKeyMode !== publishableKeyMode) {
  throw new Error("Clerk secret and publishable keys must use the same test/live instance");
}
app.use(
  clerkMiddleware({
    secretKey: clerkSecretKey,
    ...(clerkPublishableKey ? { publishableKey: clerkPublishableKey } : {}),
  }),
);

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    status: "healthy",
  });
});

app.use("/api/doctors", doctorRoutes);
app.use("/api/services", serviceRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/service-appointments", serviceAppointmentRoutes);
app.use("/api/admin/auth", adminAuthRoutes);
app.use("/api/notifications", notificationRoutes);

app.use((req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error?.name === "MulterError") {
    return res.status(400).json({ success: false, message: error.message });
  }
  if (error?.name === "ValidationError") {
    return res.status(400).json({
      success: false,
      message: "Invalid request data",
      errors: Object.fromEntries(
        Object.entries(error.errors || {}).map(([key, value]) => [
          key,
          value.message,
        ]),
      ),
    });
  }
  if (error?.name === "CastError") {
    return res.status(400).json({ success: false, message: "Invalid resource identifier" });
  }
  console.error("Request failed:", error?.message || "Unknown error");

  res.status(error.status >= 400 && error.status < 600 ? error.status : 500).json({
    success: false,
    message: error.status >= 400 && error.status < 500 ? error.message : "Server error",
  });
});

const chapaStatus = validateChapaConfig();
if (chapaStatus.warning) {
  console.warn(`Chapa config notice: ${chapaStatus.warning}`);
}

const port = Number(process.env.PORT || 4000);

connectDatabase()
  .then(() => {
    const expiryTimer = setInterval(() => {
      expirePendingBookings().catch((error) => {
        console.error("Expired pending booking cleanup error:", error.message);
      });
    }, 5 * 60 * 1000);
    if (typeof expiryTimer.unref === "function") expiryTimer.unref();

    app.listen(port, () => {
      console.log(`Backend running at http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error("Database connection failed:", error);
    process.exit(1);
  });
