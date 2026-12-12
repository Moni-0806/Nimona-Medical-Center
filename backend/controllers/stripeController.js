import { stripe } from "../config/stripe.js";
import {
  updatePaymentFromWebhook,
} from "./appointmentController.js";
import {
  updateServicePaymentFromWebhook,
} from "./serviceAppointmentController.js";

export async function stripeWebhook(req, res) {
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) {
    return res.status(503).json({
      success: false,
      message: "Stripe webhook is not configured",
    });
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      req.get("stripe-signature"),
      process.env.STRIPE_WEBHOOK_SECRET,
    );
  } catch {
    return res.status(400).json({
      success: false,
      message: "Invalid Stripe webhook signature",
    });
  }

  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const session = event.data.object;
    await Promise.all([
      updatePaymentFromWebhook(session),
      updateServicePaymentFromWebhook(session),
    ]);
  }
  return res.json({ received: true });
}
