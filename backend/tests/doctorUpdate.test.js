import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";

process.env.DOCTOR_JWT_SECRET = "unit-test-doctor-signing-secret-that-is-long-enough";

const { default: Doctor } = await import("../models/Doctor.js");
const { updateDoctor } = await import("../controllers/doctorController.js");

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

function createFakeDoctor(overrides = {}) {
  const doc = {
    _id: new mongoose.Types.ObjectId(),
    email: "doctor@nimona.test",
    password: bcrypt.hashSync("oldpass123", 4),
    name: "Dr. Hana",
    specialization: "Cardiology",
    experience: "8 years",
    qualifications: "MD",
    location: "Addis Ababa",
    about: "Heart specialist",
    fee: 500,
    availability: "Available",
    schedule: new Map([["2026-12-20", ["02:00 PM", "09:00 AM"]]]),
    success: "98%",
    patients: "1200+",
    rating: 4.8,
    imageUrl: null,
    imagePublicId: null,
    saveCount: 0,
    async save() {
      this.saveCount += 1;
      return this;
    },
    toObject() {
      return {
        _id: this._id,
        email: this.email,
        password: this.password,
        name: this.name,
        specialization: this.specialization,
        experience: this.experience,
        qualifications: this.qualifications,
        location: this.location,
        about: this.about,
        fee: this.fee,
        availability: this.availability,
        schedule: this.schedule,
        success: this.success,
        patients: this.patients,
        rating: this.rating,
        imageUrl: this.imageUrl,
      };
    },
    ...overrides,
  };
  return doc;
}

afterEach(() => {
  mock.restoreAll();
});

test("doctor self-update requires currentPassword to change email", async () => {
  const doctor = createFakeDoctor();
  mock.method(Doctor, "findById", () => ({
    select: async () => doctor,
  }));
  mock.method(Doctor, "exists", async () => false);

  const res = mockResponse();
  await updateDoctor(
    {
      params: { id: String(doctor._id) },
      doctorId: String(doctor._id),
      body: { email: "newemail@nimona.test" },
    },
    res,
    (err) => {
      throw err;
    },
  );

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.success, false);
  assert.equal(res.body.field, "currentPassword");
  assert.equal(doctor.saveCount, 0);
});

test("doctor self-update rejects wrong currentPassword when changing password", async () => {
  const doctor = createFakeDoctor();
  mock.method(Doctor, "findById", () => ({
    select: async () => doctor,
  }));

  const res = mockResponse();
  await updateDoctor(
    {
      params: { id: String(doctor._id) },
      doctorId: String(doctor._id),
      body: {
        currentPassword: "wrongpassword",
        password: "newpassword123",
        confirmPassword: "newpassword123",
      },
    },
    res,
    (err) => {
      throw err;
    },
  );

  assert.equal(res.statusCode, 403);
  assert.equal(res.body.success, false);
  assert.equal(res.body.field, "currentPassword");
  assert.equal(doctor.saveCount, 0);
});

test("doctor self-update updates profile, email, password, and sorts schedule chronologically", async () => {
  const doctor = createFakeDoctor();
  mock.method(Doctor, "findById", () => ({
    select: async () => doctor,
  }));
  mock.method(Doctor, "exists", async () => false);

  const res = mockResponse();
  await updateDoctor(
    {
      params: { id: String(doctor._id) },
      doctorId: String(doctor._id),
      body: {
        name: "Dr. Hana Bekele",
        email: " HANA.NEW@NIMONA.TEST ",
        currentPassword: "oldpass123",
        password: "newpass456",
        confirmPassword: "newpass456",
        fee: "650",
        rating: "4.9",
        schedule: JSON.stringify({
          "2026-12-20": ["02:00 PM", "09:00 AM", "01:30 PM", "09:00 AM"],
        }),
      },
    },
    res,
    (err) => {
      throw err;
    },
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.name, "Dr. Hana Bekele");
  assert.equal(res.body.data.email, "hana.new@nimona.test");
  assert.equal(res.body.data.password, undefined);
  assert.equal(doctor.password, "newpass456");
  assert.deepEqual(res.body.data.schedule["2026-12-20"], [
    "09:00 AM",
    "01:30 PM",
    "02:00 PM",
  ]);
  assert.ok(res.body.token);
  assert.equal(doctor.saveCount, 1);
});

test("doctor self-update rejects invalid email format and mismatched passwords", async () => {
  const doctor = createFakeDoctor();
  mock.method(Doctor, "findById", () => ({
    select: async () => doctor,
  }));

  const badEmailRes = mockResponse();
  await updateDoctor(
    {
      params: { id: String(doctor._id) },
      doctorId: String(doctor._id),
      body: { email: "not-an-email" },
    },
    badEmailRes,
    (err) => {
      throw err;
    },
  );
  assert.equal(badEmailRes.statusCode, 400);
  assert.equal(badEmailRes.body.field, "email");

  const mismatchRes = mockResponse();
  await updateDoctor(
    {
      params: { id: String(doctor._id) },
      doctorId: String(doctor._id),
      body: {
        currentPassword: "oldpass123",
        password: "newpass456",
        confirmPassword: "differentpass",
      },
    },
    mismatchRes,
    (err) => {
      throw err;
    },
  );
  assert.equal(mismatchRes.statusCode, 400);
  assert.equal(mismatchRes.body.field, "confirmPassword");
});

test("doctor self-update allows non-credential edits without currentPassword", async () => {
  const doctor = createFakeDoctor();
  mock.method(Doctor, "findById", () => ({
    select: async () => doctor,
  }));

  const res = mockResponse();
  await updateDoctor(
    {
      params: { id: String(doctor._id) },
      doctorId: String(doctor._id),
      body: {
        email: "doctor@nimona.test",
        location: "Bole, Addis Ababa",
        availability: "Unavailable",
      },
    },
    res,
    (err) => {
      throw err;
    },
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.location, "Bole, Addis Ababa");
  assert.equal(res.body.data.availability, "Unavailable");
  assert.equal(res.body.token, undefined);
  assert.equal(doctor.saveCount, 1);
});
