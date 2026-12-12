import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import mongoose from "mongoose";

const { default: Doctor } = await import("../models/Doctor.js");
const { default: Appointment } = await import("../models/Appointment.js");
const { getDoctors } = await import("../controllers/doctorController.js");
const { updateAppointment } = await import(
  "../controllers/appointmentController.js"
);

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

test("getDoctors aggregates earnings for paid and completed non-canceled appointments", async () => {
  const doctorId = new mongoose.Types.ObjectId();
  let capturedPipeline = null;

  mock.method(Doctor, "find", () => ({
    sort: () => ({
      skip: () => ({
        limit: () => ({
          lean: async () => [
            {
              _id: doctorId,
              name: "Dr. Abiy",
              specialization: "Cardiology",
              fee: 500,
              availability: "Available",
            },
          ],
        }),
      }),
    }),
  }));
  mock.method(Doctor, "countDocuments", async () => 1);
  mock.method(Appointment, "aggregate", async (pipeline) => {
    capturedPipeline = pipeline;
    return [
      {
        _id: doctorId,
        appointmentsTotal: 3,
        appointmentsCompleted: 2,
        appointmentsCanceled: 0,
        earnings: 1000,
      },
    ];
  });

  const res = mockResponse();
  await getDoctors({ query: {} }, res, (err) => {
    throw err;
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data[0].earnings, 1000);
  const earningsSum = capturedPipeline[1].$group.earnings.$sum;
  assert.deepEqual(earningsSum.$cond[0], {
    $and: [
      { $ne: ["$status", "Canceled"] },
      {
        $or: [
          { $eq: ["$payment.status", "Paid"] },
          { $eq: ["$status", "Completed"] },
        ],
      },
    ],
  });
});

test("updateAppointment marks pending Cash payment as Paid when Completed", async () => {
  const doctorId = new mongoose.Types.ObjectId();
  const appointmentId = String(new mongoose.Types.ObjectId());
  const fakeAppointment = {
    _id: appointmentId,
    doctorId,
    status: "Pending",
    payment: { method: "Cash", status: "Pending", amount: 500 },
    paidAt: null,
    async save() {
      return this;
    },
  };

  mock.method(Appointment, "findById", async () => fakeAppointment);

  const res = mockResponse();
  await updateAppointment(
    {
      params: { id: appointmentId },
      doctorId: String(doctorId),
      body: { status: "Completed" },
    },
    res,
    (err) => {
      throw err;
    },
  );

  assert.equal(res.statusCode, 200);
  assert.equal(fakeAppointment.status, "Completed");
  assert.equal(fakeAppointment.payment.status, "Paid");
  assert.ok(fakeAppointment.paidAt instanceof Date);
});
