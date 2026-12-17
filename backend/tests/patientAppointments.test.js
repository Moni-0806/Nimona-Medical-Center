import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import mongoose from "mongoose";

const { default: Doctor } = await import("../models/Doctor.js");
const { default: Service } = await import("../models/Service.js");
const { default: Appointment } = await import("../models/Appointment.js");
const { default: ServiceAppointment } = await import("../models/serviceAppointment.js");

const {
  cancelMyAppointment,
  rescheduleMyAppointment,
} = await import("../controllers/appointmentController.js");
const {
  cancelMyServiceAppointment,
  rescheduleMyServiceAppointment,
} = await import("../controllers/serviceAppointmentController.js");

function mockResponse() {
  return {
    statusCode: 200,
    body: null,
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

afterEach(() => {
  mock.restoreAll();
});

test("cancelMyAppointment allows owner to cancel pending/paid booking and blocks others or completed", async () => {
  const id = String(new mongoose.Types.ObjectId());
  const pendingBooking = {
    _id: id,
    createdBy: "patient_1",
    status: "Pending",
    payment: { method: "Cash", status: "Pending" },
    async save() {
      return this;
    },
  };

  mock.method(Appointment, "findById", async () => pendingBooking);

  const forbiddenRes = mockResponse();
  await cancelMyAppointment(
    { params: { id }, clerkUserId: "other_patient" },
    forbiddenRes,
    (err) => {
      throw err;
    },
  );
  assert.equal(forbiddenRes.statusCode, 403);

  const okRes = mockResponse();
  await cancelMyAppointment(
    { params: { id }, clerkUserId: "patient_1" },
    okRes,
    (err) => {
      throw err;
    },
  );
  assert.equal(okRes.statusCode, 200);
  assert.equal(okRes.body.appointment.status, "Canceled");
  assert.equal(okRes.body.appointment.payment.status, "Canceled");

  const paidBooking = {
    _id: id,
    createdBy: "patient_1",
    status: "Confirmed",
    payment: { method: "Online", status: "Paid" },
    async save() {
      return this;
    },
  };
  mock.restoreAll();
  mock.method(Appointment, "findById", async () => paidBooking);
  const paidCancelRes = mockResponse();
  await cancelMyAppointment(
    { params: { id }, clerkUserId: "patient_1" },
    paidCancelRes,
    (err) => {
      throw err;
    },
  );
  assert.equal(paidCancelRes.statusCode, 200);
  assert.equal(paidCancelRes.body.appointment.status, "Canceled");
  assert.equal(paidCancelRes.body.appointment.payment.status, "Paid");

  const completedBooking = {
    _id: id,
    createdBy: "patient_1",
    status: "Completed",
    payment: { method: "Cash", status: "Paid" },
  };
  mock.restoreAll();
  mock.method(Appointment, "findById", async () => completedBooking);
  const completedRes = mockResponse();
  await cancelMyAppointment(
    { params: { id }, clerkUserId: "patient_1" },
    completedRes,
    (err) => {
      throw err;
    },
  );
  assert.equal(completedRes.statusCode, 400);
});

test("rescheduleMyAppointment updates owner schedule and rejects conflicts or non-owners", async () => {
  const id = String(new mongoose.Types.ObjectId());
  const doctorId = new mongoose.Types.ObjectId();
  const booking = {
    _id: id,
    createdBy: "patient_1",
    doctorId,
    date: "2026-12-20",
    time: "10:00 AM",
    status: "Confirmed",
    async save() {
      return this;
    },
  };

  mock.method(Appointment, "findById", async () => booking);
  mock.method(Doctor, "findById", async () => ({
    _id: doctorId,
    availability: "Available",
  }));
  mock.method(Appointment, "find", async () => []);
  mock.method(Appointment, "exists", async () => false);

  const okRes = mockResponse();
  await rescheduleMyAppointment(
    {
      params: { id },
      clerkUserId: "patient_1",
      body: { date: "2026-12-22", time: "2:30 PM" },
    },
    okRes,
    (err) => {
      throw err;
    },
  );
  assert.equal(okRes.statusCode, 200);
  assert.equal(okRes.body.appointment.status, "Rescheduled");
  assert.equal(okRes.body.appointment.date, "2026-12-22");
  assert.equal(okRes.body.appointment.time, "2:30 PM");

  mock.restoreAll();
  mock.method(Appointment, "findById", async () => booking);
  mock.method(Doctor, "findById", async () => ({
    _id: doctorId,
    availability: "Available",
  }));
  mock.method(Appointment, "find", async () => []);
  mock.method(Appointment, "exists", async () => true);

  const conflictRes = mockResponse();
  await rescheduleMyAppointment(
    {
      params: { id },
      clerkUserId: "patient_1",
      body: { date: "2026-12-23", time: "3:00 PM" },
    },
    conflictRes,
    (err) => {
      throw err;
    },
  );
  assert.equal(conflictRes.statusCode, 409);

  const forbiddenRes = mockResponse();
  await rescheduleMyAppointment(
    {
      params: { id },
      clerkUserId: "stranger",
      body: { date: "2026-12-23", time: "3:00 PM" },
    },
    forbiddenRes,
    (err) => {
      throw err;
    },
  );
  assert.equal(forbiddenRes.statusCode, 403);
});

test("cancelMyServiceAppointment and rescheduleMyServiceAppointment enforce ownership and slot availability", async () => {
  const id = String(new mongoose.Types.ObjectId());
  const serviceId = new mongoose.Types.ObjectId();
  const svcBooking = {
    _id: id,
    createdBy: "patient_2",
    serviceId,
    date: "2026-12-21",
    hour: 9,
    minute: 0,
    ampm: "AM",
    status: "Pending",
    payment: { method: "Cash", status: "Pending" },
    async save() {
      return this;
    },
  };

  mock.method(ServiceAppointment, "findById", async () => svcBooking);
  mock.method(Service, "findById", async () => ({
    _id: serviceId,
    available: true,
  }));
  mock.method(ServiceAppointment, "find", async () => []);
  mock.method(ServiceAppointment, "exists", async () => false);

  const rescheduleRes = mockResponse();
  await rescheduleMyServiceAppointment(
    {
      params: { id },
      clerkUserId: "patient_2",
      body: { date: "2026-12-24", time: "11:15 AM" },
    },
    rescheduleRes,
    (err) => {
      throw err;
    },
  );
  assert.equal(rescheduleRes.statusCode, 200);
  assert.equal(rescheduleRes.body.appointment.status, "Rescheduled");
  assert.equal(rescheduleRes.body.appointment.hour, 11);
  assert.equal(rescheduleRes.body.appointment.minute, 15);
  assert.equal(rescheduleRes.body.appointment.ampm, "AM");

  const cancelRes = mockResponse();
  await cancelMyServiceAppointment(
    { params: { id }, clerkUserId: "patient_2" },
    cancelRes,
    (err) => {
      throw err;
    },
  );
  assert.equal(cancelRes.statusCode, 200);
  assert.equal(cancelRes.body.appointment.status, "Canceled");
  assert.equal(cancelRes.body.appointment.payment.status, "Canceled");
});
