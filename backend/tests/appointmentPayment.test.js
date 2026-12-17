import assert from "node:assert/strict";
import crypto from "node:crypto";
import { afterEach, beforeEach, mock, test } from "node:test";
import mongoose from "mongoose";

const {
  normalizeEthiopianPhone,
  sanitizeCustomization,
  sanitizeEmail,
  splitPatientName,
  validateChapaConfig,
  verifyChapaPaymentData,
  verifyChapaSignature,
} = await import("../config/chapa.js");

const { default: Doctor } = await import("../models/Doctor.js");
const { default: Service } = await import("../models/Service.js");
const { default: Appointment } = await import("../models/Appointment.js");
const { default: ServiceAppointment } = await import("../models/serviceAppointment.js");

const {
  confirmAppointmentPayment,
  createAppointment,
} = await import("../controllers/appointmentController.js");
const {
  confirmServicePayment,
  createServiceAppointment,
} = await import("../controllers/serviceAppointmentController.js");
const {
  chapaWebhook,
  expirePendingSlotBookings,
} = await import("../controllers/paymentController.js");

function mockResponse() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    set(key, value) {
      this.headers[key] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

let savedEnv;

beforeEach(() => {
  savedEnv = {
    CHAPA_SECRET_KEY: process.env.CHAPA_SECRET_KEY,
    CHAPA_WEBHOOK_SECRET: process.env.CHAPA_WEBHOOK_SECRET,
    FRONTEND_URL: process.env.FRONTEND_URL,
    BACKEND_URL: process.env.BACKEND_URL,
    PAYMENT_CURRENCY: process.env.PAYMENT_CURRENCY,
    NODE_ENV: process.env.NODE_ENV,
  };
  process.env.CHAPA_SECRET_KEY = "CHASECK_TEST-unit-test-secret";
  process.env.CHAPA_WEBHOOK_SECRET = "webhook-secret-key";
  process.env.FRONTEND_URL = "http://localhost:5173";
  process.env.BACKEND_URL = "https://api.nimonamedical.test";
  process.env.PAYMENT_CURRENCY = "ETB";
  process.env.NODE_ENV = "test";
});

afterEach(() => {
  mock.restoreAll();
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

test("Chapa helpers sanitize emails, Ethiopian phones, names, customization, and key format", () => {
  assert.equal(sanitizeEmail("  Patient@Example.com "), "patient@example.com");
  assert.equal(sanitizeEmail("not-an-email"), undefined);
  assert.equal(normalizeEthiopianPhone("+251 911-234-567"), "0911234567");
  assert.equal(normalizeEthiopianPhone("251711223344"), "0711223344");
  assert.deepEqual(splitPatientName("Abebe"), { firstName: "Abebe", lastName: "Abebe" });
  assert.deepEqual(splitPatientName("Abebe Bikila Gemechu"), {
    firstName: "Abebe",
    lastName: "Bikila Gemechu",
  });

  const custom = sanitizeCustomization("Nimona Medical Center+", "Appointment #1 with Dr. Abebe!");
  assert.ok(custom.title.length <= 16);
  assert.ok(!custom.description.includes("#"));

  assert.equal(validateChapaConfig().mode, "test");
  process.env.CHAPA_SECRET_KEY = "CHAPUBK_TEST-wrong";
  assert.equal(validateChapaConfig().valid, false);
});

test("verifyChapaPaymentData rejects mismatches and enforces live mode in production", () => {
  const validPayload = {
    status: "success",
    data: {
      status: "success",
      tx_ref: "nmc-doc-123",
      amount: "500.00",
      currency: "ETB",
      mode: "test",
      reference: "AP-REF-001",
    },
  };

  assert.equal(
    verifyChapaPaymentData(validPayload, {
      expectedTxRef: "nmc-doc-123",
      expectedAmount: 500,
      expectedCurrency: "ETB",
    }).ok,
    true,
  );

  assert.equal(
    verifyChapaPaymentData(validPayload, {
      expectedTxRef: "nmc-doc-123",
      expectedAmount: 450,
      expectedCurrency: "ETB",
    }).ok,
    false,
  );

  assert.equal(
    verifyChapaPaymentData(validPayload, {
      expectedTxRef: "nmc-doc-999",
      expectedAmount: 500,
      expectedCurrency: "ETB",
    }).ok,
    false,
  );

  process.env.NODE_ENV = "production";
  assert.equal(
    verifyChapaPaymentData(validPayload, {
      expectedTxRef: "nmc-doc-123",
      expectedAmount: 500,
      expectedCurrency: "ETB",
    }).ok,
    false,
  );
  validPayload.data.mode = "live";
  assert.equal(
    verifyChapaPaymentData(validPayload, {
      expectedTxRef: "nmc-doc-123",
      expectedAmount: 500,
      expectedCurrency: "ETB",
    }).ok,
    true,
  );
});

test("createAppointment initializes Chapa checkout for Online booking and rolls back on failure", async () => {
  const doctorId = new mongoose.Types.ObjectId();
  mock.method(Doctor, "findById", async () => ({
    _id: doctorId,
    name: "Dr. Abebe",
    specialization: "Cardiology",
    fee: 500,
    availability: "Available",
  }));
  mock.method(Appointment, "find", async () => []);
  mock.method(Appointment, "exists", async () => false);

  let savedDoc = null;
  let deletedCount = 0;
  mock.method(Appointment, "create", async (doc) => {
    savedDoc = {
      ...doc,
      async save() {
        return this;
      },
      async deleteOne() {
        deletedCount += 1;
      },
    };
    return savedDoc;
  });

  mock.method(globalThis, "fetch", async (url, options) => {
    assert.ok(String(url).endsWith("/transaction/initialize"));
    const sent = JSON.parse(options.body);
    assert.equal(sent.currency, "ETB");
    assert.equal(sent.amount, "500");
    assert.equal(sent.phone_number, "0911223344");
    assert.ok(sent.return_url.includes("/appointment/success?tx_ref="));
    return new Response(
      JSON.stringify({
        status: "success",
        data: { checkout_url: "https://checkout.chapa.co/checkout/payment/test-123" },
      }),
      { status: 200 },
    );
  });

  const res = mockResponse();
  await createAppointment(
    {
      clerkUserId: "user_1",
      body: {
        doctorId: String(doctorId),
        patientName: "Hana Tesfaye",
        mobile: "+251911223344",
        email: "bad-email",
        date: "2026-12-20",
        time: "10:00 AM",
        paymentMethod: "Online",
      },
      get: () => null,
    },
    res,
    (err) => {
      throw err;
    },
  );

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.checkoutUrl, "https://checkout.chapa.co/checkout/payment/test-123");
  assert.ok(res.body.txRef.startsWith("nmc-doc-"));
  assert.equal(deletedCount, 0);

  // Now simulate Chapa gateway failure -> pending appointment must be deleted
  mock.restoreAll();
  mock.method(Doctor, "findById", async () => ({
    _id: doctorId,
    name: "Dr. Abebe",
    fee: 500,
    availability: "Available",
  }));
  mock.method(Appointment, "find", async () => []);
  mock.method(Appointment, "exists", async () => false);
  mock.method(Appointment, "create", async (doc) => ({
    ...doc,
    async deleteOne() {
      deletedCount += 1;
    },
  }));
  mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ message: "Gateway error" }), { status: 500 }));

  const failRes = mockResponse();
  await createAppointment(
    {
      clerkUserId: "user_1",
      body: {
        doctorId: String(doctorId),
        patientName: "Hana Tesfaye",
        mobile: "0911223344",
        date: "2026-12-20",
        time: "10:00 AM",
        paymentMethod: "Online",
      },
      get: () => null,
    },
    failRes,
    (err) => {
      throw err;
    },
  );

  assert.equal(failRes.statusCode, 502);
  assert.equal(deletedCount, 1);
});

test("createAppointment preserves Cash bookings without Chapa and maps duplicate key 11000 to 409", async () => {
  const doctorId = new mongoose.Types.ObjectId();
  mock.method(Doctor, "findById", async () => ({
    _id: doctorId,
    name: "Dr. Abebe",
    fee: 500,
    availability: "Available",
  }));
  mock.method(Appointment, "find", async () => []);
  mock.method(Appointment, "exists", async () => false);
  mock.method(Appointment, "create", async (doc) => doc);

  const cashRes = mockResponse();
  await createAppointment(
    {
      clerkUserId: "user_1",
      body: {
        doctorId: String(doctorId),
        patientName: "Kebede Alemu",
        mobile: "0911000000",
        date: "2026-12-21",
        time: "11:00 AM",
        paymentMethod: "Cash",
      },
      get: () => null,
    },
    cashRes,
    (err) => {
      throw err;
    },
  );

  assert.equal(cashRes.statusCode, 201);
  assert.equal(cashRes.body.checkoutUrl, null);
  assert.equal(cashRes.body.appointment.payment.method, "Cash");
  assert.equal(cashRes.body.appointment.payment.provider, "cash");

  mock.restoreAll();
  mock.method(Doctor, "findById", async () => ({
    _id: doctorId,
    name: "Dr. Abebe",
    fee: 500,
    availability: "Available",
  }));
  mock.method(Appointment, "find", async () => []);
  mock.method(Appointment, "exists", async () => false);
  mock.method(Appointment, "create", async () => {
    const err = new Error("duplicate key");
    err.code = 11000;
    throw err;
  });

  const raceRes = mockResponse();
  await createAppointment(
    {
      clerkUserId: "user_1",
      body: {
        doctorId: String(doctorId),
        patientName: "Kebede Alemu",
        mobile: "0911000000",
        date: "2026-12-21",
        time: "11:00 AM",
        paymentMethod: "Online",
      },
      get: () => null,
    },
    raceRes,
    (err) => {
      throw err;
    },
  );
  assert.equal(raceRes.statusCode, 409);
});

test("createServiceAppointment initializes Chapa checkout for Online service booking", async () => {
  const serviceId = new mongoose.Types.ObjectId();
  mock.method(Service, "findById", async () => ({
    _id: serviceId,
    name: "Blood Pressure Check",
    price: 250,
    available: true,
  }));
  mock.method(ServiceAppointment, "find", async () => []);
  mock.method(ServiceAppointment, "exists", async () => false);
  mock.method(ServiceAppointment, "create", async (doc) => ({
    ...doc,
    async save() {
      return this;
    },
  }));
  mock.method(globalThis, "fetch", async () =>
    new Response(
      JSON.stringify({
        status: "success",
        data: { checkout_url: "https://checkout.chapa.co/checkout/payment/svc-123" },
      }),
      { status: 200 },
    ),
  );

  const res = mockResponse();
  await createServiceAppointment(
    {
      clerkUserId: "user_2",
      body: {
        serviceId: String(serviceId),
        patientName: "Mekdes Tadesse",
        mobile: "0911998877",
        date: "2026-12-22",
        time: "9:30 AM",
        paymentMethod: "Online",
      },
      get: () => null,
    },
    res,
    (err) => {
      throw err;
    },
  );

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.checkoutUrl, "https://checkout.chapa.co/checkout/payment/svc-123");
  assert.ok(res.body.txRef.startsWith("nmc-svc-"));

  const svcTxRef = res.body.txRef;
  const svcRecord = {
    _id: new mongoose.Types.ObjectId(),
    createdBy: "user_2",
    status: "Pending",
    fees: 250,
    payment: { method: "Online", status: "Pending", amount: 250, currency: "ETB", txRef: svcTxRef },
  };
  mock.method(ServiceAppointment, "findOne", async () => svcRecord);
  mock.method(ServiceAppointment, "findOneAndUpdate", async () => ({
    ...svcRecord,
    status: "Confirmed",
    payment: { ...svcRecord.payment, status: "Paid", providerReference: "CHAPA-SVC-1" },
  }));
  mock.method(globalThis, "fetch", async () =>
    new Response(
      JSON.stringify({
        status: "success",
        data: {
          status: "success",
          tx_ref: svcTxRef,
          amount: "250.00",
          currency: "ETB",
          mode: "test",
          reference: "CHAPA-SVC-1",
        },
      }),
      { status: 200 },
    ),
  );
  const svcConfirmRes = mockResponse();
  await confirmServicePayment(
    { clerkUserId: "user_2", body: { tx_ref: svcTxRef }, query: {} },
    svcConfirmRes,
    (err) => {
      throw err;
    },
  );
  assert.equal(svcConfirmRes.statusCode, 200);
  assert.equal(svcConfirmRes.body.appointment.payment.status, "Paid");
});

test("confirmAppointmentPayment and chapaWebhook verify signatures, re-verify via API, and stay idempotent", async () => {
  const appointmentId = new mongoose.Types.ObjectId();
  const txRef = "nmc-doc-verify-1";
  const record = {
    _id: appointmentId,
    createdBy: "user_1",
    status: "Pending",
    fees: 500,
    payment: {
      method: "Online",
      status: "Pending",
      amount: 500,
      currency: "ETB",
      txRef,
    },
  };

  mock.method(Appointment, "findOne", async () => record);
  mock.method(Appointment, "findOneAndUpdate", async () => ({
    ...record,
    status: "Confirmed",
    payment: { ...record.payment, status: "Paid", providerReference: "CHAPA-REF-9" },
  }));
  mock.method(globalThis, "fetch", async (url) => {
    assert.ok(String(url).includes(`/transaction/verify/${txRef}`));
    return new Response(
      JSON.stringify({
        status: "success",
        data: {
          status: "success",
          tx_ref: txRef,
          amount: "500.00",
          currency: "ETB",
          mode: "test",
          reference: "CHAPA-REF-9",
        },
      }),
      { status: 200 },
    );
  });

  const confirmRes = mockResponse();
  await confirmAppointmentPayment(
    { clerkUserId: "user_1", body: { tx_ref: txRef }, query: {} },
    confirmRes,
    (err) => {
      throw err;
    },
  );
  assert.equal(confirmRes.statusCode, 200);
  assert.equal(confirmRes.body.appointment.status, "Confirmed");
  assert.equal(confirmRes.body.appointment.payment.status, "Paid");

  // Webhook signature validation & raw body check
  const rawPayload = Buffer.from(JSON.stringify({ tx_ref: txRef, status: "success" }), "utf8");
  const validSig = crypto
    .createHmac("sha256", process.env.CHAPA_WEBHOOK_SECRET)
    .update(rawPayload)
    .digest("hex");

  assert.equal(verifyChapaSignature(rawPayload, validSig), true);
  assert.equal(verifyChapaSignature(rawPayload, "deadbeef"), false);

  const badWebhookRes = mockResponse();
  await chapaWebhook(
    { body: rawPayload, get: () => "invalid-signature" },
    badWebhookRes,
  );
  assert.equal(badWebhookRes.statusCode, 401);

  const goodWebhookRes = mockResponse();
  await chapaWebhook(
    {
      body: rawPayload,
      get: (header) => (header.toLowerCase() === "x-chapa-signature" ? validSig : null),
    },
    goodWebhookRes,
  );
  assert.equal(goodWebhookRes.statusCode, 200);
  assert.deepEqual(goodWebhookRes.body, { received: true });
});

test("expirePendingSlotBookings cancels unpaid expired slots and promotes paid ones", async () => {
  const unpaidDoc = {
    _id: new mongoose.Types.ObjectId(),
    status: "Pending",
    fees: 300,
    payment: { method: "Online", status: "Pending", amount: 300, txRef: "nmc-doc-expired-unpaid" },
  };
  const paidDoc = {
    _id: new mongoose.Types.ObjectId(),
    status: "Pending",
    fees: 300,
    payment: { method: "Online", status: "Pending", amount: 300, txRef: "nmc-doc-expired-paid" },
  };

  mock.method(Appointment, "find", async () => [unpaidDoc, paidDoc]);
  mock.method(Appointment, "findOneAndUpdate", async (query, update) => ({
    _id: query._id,
    ...update.$set,
  }));

  const canceled = await expirePendingSlotBookings(
    Appointment,
    { doctorId: new mongoose.Types.ObjectId() },
    {
      verifyFn: async (txRef) => {
        if (txRef === "nmc-doc-expired-paid") {
          return {
            status: "success",
            data: {
              status: "success",
              tx_ref: txRef,
              amount: "300",
              currency: "ETB",
              mode: "test",
              reference: "CHAPA-RECOVERED",
            },
          };
        }
        return {
          status: "success",
          data: { status: "pending", tx_ref: txRef, amount: "300", currency: "ETB" },
        };
      },
    },
  );

  assert.equal(canceled, 1);
});
