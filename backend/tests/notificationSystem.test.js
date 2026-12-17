import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { afterEach, beforeEach, mock, test } from "node:test";
import mongoose from "mongoose";

const { default: Doctor } = await import("../models/Doctor.js");
const { default: Notification } = await import("../models/Notification.js");
const { createDoctorToken } = await import("../middleware/auth.js");
const { createAdminToken } = await import("../middleware/adminAuth.js");
const { requireNotificationAuth } = await import("../middleware/notificationAuth.js");
const {
  createNotification,
  deleteNotification,
  getMyNotifications,
  getSubscriberCount,
  markAllNotificationsRead,
  markNotificationRead,
  streamNotifications,
} = await import("../controllers/notificationController.js");

function mockResponse() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    setHeader(name, value) {
      this.headers[name] = value;
    },
  };
}

let savedEnv;

beforeEach(() => {
  savedEnv = {
    ADMIN_JWT_SECRET: process.env.ADMIN_JWT_SECRET,
    DOCTOR_JWT_SECRET: process.env.DOCTOR_JWT_SECRET,
  };
  process.env.ADMIN_JWT_SECRET = "0123456789abcdef0123456789abcdef";
  process.env.DOCTOR_JWT_SECRET = "fedcba9876543210fedcba9876543210";
});

afterEach(() => {
  mock.restoreAll();
});

test("requireNotificationAuth isolates admin, doctor, and invalid role tokens", async () => {
  const doctorId = String(new mongoose.Types.ObjectId());
  const adminToken = createAdminToken("admin@nimonamedical.com");
  const doctorToken = createDoctorToken(doctorId);

  mock.method(Doctor, "exists", async () => true);

  const adminReq = {
    get: (h) => (h.toLowerCase() === "authorization" ? `Bearer ${adminToken}` : ""),
    query: {},
  };
  const adminRes = mockResponse();
  let adminNext = false;
  await requireNotificationAuth(adminReq, adminRes, () => {
    adminNext = true;
  });
  assert.equal(adminNext, true);
  assert.equal(adminReq.notifyRole, "admin");
  assert.equal(adminReq.notifyRecipientId, "admin");

  const docReq = {
    get: (h) => {
      if (h.toLowerCase() === "authorization") return `Bearer ${doctorToken}`;
      if (h.toLowerCase() === "x-notify-role") return "doctor";
      return "";
    },
    query: {},
  };
  const docRes = mockResponse();
  let docNext = false;
  await requireNotificationAuth(docReq, docRes, () => {
    docNext = true;
  });
  assert.equal(docNext, true);
  assert.equal(docReq.notifyRole, "doctor");
  assert.equal(docReq.notifyRecipientId, doctorId);

  // Doctor token must be rejected when requesting admin notification stream
  const mismatchedReq = {
    get: (h) => {
      if (h.toLowerCase() === "authorization") return `Bearer ${doctorToken}`;
      if (h.toLowerCase() === "x-notify-role") return "admin";
      return "";
    },
    query: {},
  };
  const mismatchedRes = mockResponse();
  await requireNotificationAuth(mismatchedReq, mismatchedRes, () => {
    throw new Error("Should not allow doctor token for admin stream");
  });
  assert.equal(mismatchedRes.statusCode, 401);
});

test("streamNotifications delivers real-time SSE notifications only to the matching recipient", async () => {
  const doctorA = String(new mongoose.Types.ObjectId());
  const doctorB = String(new mongoose.Types.ObjectId());

  const makeStreamPair = (role, recipientId) => {
    const req = new EventEmitter();
    req.notifyRole = role;
    req.notifyRecipientId = recipientId;
    const chunks = [];
    const res = {
      headers: {},
      setHeader(k, v) {
        this.headers[k] = v;
      },
      flushHeaders() {},
      write(chunk) {
        chunks.push(chunk);
        return true;
      },
    };
    return { req, res, chunks };
  };

  const streamA = makeStreamPair("doctor", doctorA);
  const streamB = makeStreamPair("doctor", doctorB);
  const streamAdmin = makeStreamPair("admin", "admin");

  streamNotifications(streamA.req, streamA.res);
  streamNotifications(streamB.req, streamB.res);
  streamNotifications(streamAdmin.req, streamAdmin.res);

  assert.equal(getSubscriberCount("doctor", doctorA), 1);
  assert.equal(getSubscriberCount("doctor", doctorB), 1);
  assert.equal(getSubscriberCount("admin", "admin"), 1);

  mock.method(Notification, "create", async (doc) => ({
    _id: new mongoose.Types.ObjectId(),
    ...doc,
    read: false,
    createdAt: new Date(),
  }));

  await createNotification({
    recipientRole: "doctor",
    recipientId: doctorA,
    type: "success",
    category: "appointment",
    title: "New Patient Appointment",
    message: "Abebe booked 10:00 AM",
    link: `/doctor-admin/${doctorA}/appointments`,
  });

  const payloadA = streamA.chunks.join("");
  const payloadB = streamB.chunks.join("");
  const payloadAdmin = streamAdmin.chunks.join("");

  assert.ok(payloadA.includes("event: notification"));
  assert.ok(payloadA.includes("New Patient Appointment"));
  assert.equal(payloadB.includes("New Patient Appointment"), false);
  assert.equal(payloadAdmin.includes("New Patient Appointment"), false);

  streamA.req.emit("close");
  streamB.req.emit("close");
  streamAdmin.req.emit("close");
  assert.equal(getSubscriberCount("doctor", doctorA), 0);
  assert.equal(getSubscriberCount("doctor", doctorB), 0);
  assert.equal(getSubscriberCount("admin", "admin"), 0);
});

test("Notification REST endpoints strictly scope reads, updates, and deletes to caller role and id", async () => {
  const notifId = String(new mongoose.Types.ObjectId());
  let capturedListFilter = null;

  mock.method(Notification, "find", (filter) => {
    capturedListFilter = filter;
    return {
      sort: () => ({
        skip: () => ({
          limit: async () => [
            {
              _id: notifId,
              recipientRole: "patient",
              recipientId: "clerk_user_1",
              type: "info",
              title: "Appointment Rescheduled",
              message: "Moved to Friday",
              read: false,
              createdAt: new Date(),
            },
          ],
        }),
      }),
    };
  });
  mock.method(Notification, "countDocuments", async () => 1);

  const listRes = mockResponse();
  await getMyNotifications(
    { notifyRole: "patient", notifyRecipientId: "clerk_user_1", query: {} },
    listRes,
    (err) => {
      throw err;
    },
  );
  assert.equal(listRes.statusCode, 200);
  assert.deepEqual(capturedListFilter, {
    recipientRole: "patient",
    recipientId: "clerk_user_1",
  });
  assert.equal(listRes.body.unreadCount, 1);
  assert.equal(listRes.body.notifications.length, 1);

  let capturedUpdateFilter = null;
  mock.method(Notification, "findOneAndUpdate", async (filter) => {
    capturedUpdateFilter = filter;
    return null;
  });

  const wrongUserReadRes = mockResponse();
  await markNotificationRead(
    {
      params: { id: notifId },
      notifyRole: "patient",
      notifyRecipientId: "other_patient",
    },
    wrongUserReadRes,
    (err) => {
      throw err;
    },
  );
  assert.equal(wrongUserReadRes.statusCode, 404);
  assert.equal(capturedUpdateFilter.recipientId, "other_patient");

  mock.method(Notification, "updateMany", async () => ({ modifiedCount: 2 }));
  const readAllRes = mockResponse();
  await markAllNotificationsRead(
    { notifyRole: "patient", notifyRecipientId: "clerk_user_1" },
    readAllRes,
    (err) => {
      throw err;
    },
  );
  assert.equal(readAllRes.statusCode, 200);
  assert.equal(readAllRes.body.modifiedCount, 2);

  mock.method(Notification, "findOneAndDelete", async (filter) => {
    assert.equal(filter.recipientRole, "patient");
    assert.equal(filter.recipientId, "clerk_user_1");
    return { _id: notifId };
  });
  const deleteRes = mockResponse();
  await deleteNotification(
    {
      params: { id: notifId },
      notifyRole: "patient",
      notifyRecipientId: "clerk_user_1",
    },
    deleteRes,
    (err) => {
      throw err;
    },
  );
  assert.equal(deleteRes.statusCode, 200);
  assert.equal(deleteRes.body.success, true);
});
