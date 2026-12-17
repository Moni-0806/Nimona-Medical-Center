import bcrypt from "bcryptjs";
import Doctor from "../models/Doctor.js";
import Appointment from "../models/Appointment.js";
import { createDoctorToken } from "../middleware/auth.js";
import { removeUploadedFile } from "../middleware/upload.js";
import {
  escapeRegex,
  isValidId,
  pagination,
  parseJsonValue,
  plainMap,
  safelyDeleteImage,
  uploadImageFile,
} from "./helpers.js";
import { notifyMany } from "./notificationController.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const publicDoctor = (doctor) => {
  const data = typeof doctor.toObject === "function" ? doctor.toObject() : { ...doctor };
  delete data.password;
  data.id = data._id;
  data.schedule = plainMap(data.schedule);
  data.fee = data.fee ?? data.fees ?? 0;
  data.availability = data.availability ?? "Available";
  data.patients = data.patients ?? "";
  data.rating = data.rating ?? 0;
  return data;
};

function parseSlotMinutes(slot) {
  const match = String(slot || "").trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return Number.MAX_SAFE_INTEGER;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = (match[3] || "").toUpperCase();
  if (period === "PM" && hours !== 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

function readSchedule(value) {
  const parsed = parseJsonValue(value, {});
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  const schedule = {};
  for (const [date, slots] of Object.entries(parsed)) {
    if (!Array.isArray(slots)) continue;
    const cleanDate = String(date || "").trim();
    if (!cleanDate) continue;
    schedule[cleanDate] = [...new Set(slots.map((s) => String(s).trim()).filter(Boolean))].sort(
      (a, b) => parseSlotMinutes(a) - parseSlotMinutes(b),
    );
  }
  return schedule;
}

async function verifyPassword(plainText, storedHash) {
  if (!plainText || !storedHash) return false;
  try {
    if (await bcrypt.compare(plainText, storedHash)) return true;
  } catch {
    // Fall through to legacy plain-text check
  }
  return storedHash === plainText;
}

function numericValue(value, fallback = 0) {
  if (value === undefined || value === null || value === "") return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export async function createDoctor(req, res, next) {
  try {
    const body = req.body || {};
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const name = String(body.name || "").trim();
    if (!email || !password || !name) {
      return res.status(400).json({
        success: false,
        message: "name, email, and password are required",
      });
    }
    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters",
      });
    }
    if (await Doctor.exists({ email })) {
      return res.status(409).json({ success: false, message: "Email already in use" });
    }

    let uploaded = null;
    if (req.file) {
      try {
        uploaded = await uploadImageFile(req.file, "doctors");
      } catch {
        return res.status(503).json({
          success: false,
          message: "Image upload failed. Check Cloudinary configuration and try again.",
        });
      }
    }

    const fee = numericValue(body.fee);
    const rating = numericValue(body.rating);
    if (fee === null || fee < 0 || rating === null || rating < 0 || rating > 5) {
      if (uploaded?.public_id) await safelyDeleteImage(uploaded.public_id);
      return res.status(400).json({
        success: false,
        message: "fee must be non-negative and rating must be between 0 and 5",
      });
    }

    const doctor = await Doctor.create({
      email,
      password,
      name,
      specialization: body.specialization || "",
      imageUrl: uploaded?.secure_url || body.imageUrl || null,
      imagePublicId: uploaded?.public_id || null,
      availability:
        String(body.availability || "Available").toLowerCase() === "unavailable"
          ? "Unavailable"
          : "Available",
      experience: body.experience || "",
      qualifications: body.qualifications || "",
      location: body.location || "",
      about: body.about || "",
      fee,
      schedule: readSchedule(body.schedule),
      success: body.success || "",
      patients: body.patients || "",
      rating,
    });
    const data = publicDoctor(doctor);
    await notifyMany([
      {
        recipientRole: "admin",
        recipientId: "admin",
        type: "success",
        category: "profile",
        title: "Doctor Profile Created",
        message: `${doctor.name} (${doctor.specialization || "Specialist"}) was added to the medical staff.`,
        link: "/doctors",
        meta: { doctorId: String(doctor._id) },
      },
      {
        recipientRole: "doctor",
        recipientId: String(doctor._id),
        type: "info",
        category: "profile",
        title: "Welcome to Nimona Medical Center",
        message: "Your doctor portal account is ready. Review your schedule and availability.",
        link: `/doctor-admin/${String(doctor._id)}`,
        meta: { doctorId: String(doctor._id) },
      },
    ]);
    return res.status(201).json({ success: true, data, doctor: data });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: "Email already in use" });
    }
    return next(error);
  }
}

export async function loginDoctor(req, res) {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (!email || !password) {
    return res.status(400).json({
      success: false,
      message: "Email and password are required",
    });
  }

  const doctor = await Doctor.findOne({ email }).select("+password");
  if (!doctor) {
    return res.status(401).json({ success: false, message: "Invalid email or password" });
  }

  let valid = false;
  try {
    valid = await bcrypt.compare(password, doctor.password);
  } catch {
    valid = false;
  }
  if (!valid && doctor.password === password) {
    doctor.password = password;
    await doctor.save();
    valid = true;
  }
  if (!valid) {
    return res.status(401).json({ success: false, message: "Invalid email or password" });
  }

  const data = publicDoctor(doctor);
  return res.json({
    success: true,
    token: createDoctorToken(doctor._id),
    data,
    doctor: data,
  });
}

export async function getDoctors(req, res, next) {
  try {
    const { page, limit, skip } = pagination(req.query, 200, 500);
    const filter = {};
    const search = String(req.query.q || "").trim();
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [
        { name: regex },
        { specialization: regex },
        { email: regex },
      ];
    }
    const [doctors, total] = await Promise.all([
      Doctor.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
      Doctor.countDocuments(filter),
    ]);

    const ids = doctors.map((doctor) => doctor._id);
    const aggregates = ids.length
      ? await Appointment.aggregate([
          { $match: { doctorId: { $in: ids } } },
          {
            $group: {
              _id: "$doctorId",
              appointmentsTotal: { $sum: 1 },
              appointmentsCompleted: {
                $sum: { $cond: [{ $in: ["$status", ["Confirmed", "Completed"]] }, 1, 0] },
              },
              appointmentsCanceled: {
                $sum: { $cond: [{ $eq: ["$status", "Canceled"] }, 1, 0] },
              },
              earnings: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $ne: ["$status", "Canceled"] },
                        {
                          $or: [
                            { $eq: ["$payment.status", "Paid"] },
                            { $eq: ["$status", "Completed"] },
                          ],
                        },
                      ],
                    },
                    {
                      $cond: [
                        { $gt: [{ $ifNull: ["$fees", 0] }, 0] },
                        { $ifNull: ["$fees", 0] },
                        { $ifNull: ["$payment.amount", 0] },
                      ],
                    },
                    0,
                  ],
                },
              },
            },
          },
        ])
      : [];
    const stats = new Map(aggregates.map((item) => [String(item._id), item]));
    const data = doctors.map((doctor) => {
      const statsForDoctor = stats.get(String(doctor._id)) || {};
      const item = publicDoctor(doctor);
      item.appointmentsTotal = statsForDoctor.appointmentsTotal || 0;
      item.appointmentsCompleted = statsForDoctor.appointmentsCompleted || 0;
      item.appointmentsCanceled = statsForDoctor.appointmentsCanceled || 0;
      item.earnings = Number(statsForDoctor.earnings) || 0;
      item.raw = { ...item };
      return item;
    });
    return res.json({
      success: true,
      data,
      doctors: data,
      meta: { page, limit, total },
    });
  } catch (error) {
    return next(error);
  }
}

export async function getDoctor(req, res, next) {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid doctor id" });
    }
    const doctor = await Doctor.findById(req.params.id);
    if (!doctor) return res.status(404).json({ success: false, message: "Doctor not found" });
    const data = publicDoctor(doctor);
    return res.json({ success: true, data, doctor: data });
  } catch (error) {
    return next(error);
  }
}

export async function updateDoctor(req, res, next) {
  const fail = (status, message, extra = {}) => {
    removeUploadedFile(req.file);
    return res.status(status).json({ success: false, message, ...extra });
  };

  try {
    if (!isValidId(req.params.id)) {
      return fail(400, "Invalid doctor id");
    }
    const doctor = await Doctor.findById(req.params.id).select("+password");
    if (!doctor) return fail(404, "Doctor not found");
    const body = req.body || {};

    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name) return fail(400, "Name is required", { field: "name" });
      doctor.name = name;
    }

    const stringFields = [
      "specialization",
      "experience",
      "qualifications",
      "location",
      "about",
      "success",
      "patients",
    ];
    for (const field of stringFields) {
      if (body[field] !== undefined) {
        const value = String(body[field]).trim();
        if (field === "about" && value.length > 1000) {
          return fail(400, "About section must be 1000 characters or fewer", { field: "about" });
        }
        doctor[field] = value;
      }
    }

    if (body.availability !== undefined) {
      doctor.availability =
        String(body.availability).toLowerCase() === "unavailable"
          ? "Unavailable"
          : "Available";
    }

    if (body.fee !== undefined) {
      const fee = numericValue(body.fee);
      if (fee === null || fee < 0) {
        return fail(400, "Fee must be a non-negative number", { field: "fee" });
      }
      doctor.fee = fee;
    }
    if (body.rating !== undefined) {
      const rating = numericValue(body.rating);
      if (rating === null || rating < 0 || rating > 5) {
        return fail(400, "Rating must be between 0 and 5", { field: "rating" });
      }
      doctor.rating = rating;
    }
    if (body.schedule !== undefined) doctor.schedule = readSchedule(body.schedule);

    const incomingEmail =
      body.email !== undefined ? String(body.email).trim().toLowerCase() : undefined;
    const currentEmail = String(doctor.email || "").trim().toLowerCase();
    const emailChanged = incomingEmail !== undefined && incomingEmail !== currentEmail;

    if (incomingEmail !== undefined) {
      if (!incomingEmail || !EMAIL_REGEX.test(incomingEmail)) {
        return fail(400, "Please provide a valid email address", { field: "email" });
      }
      if (emailChanged) {
        const duplicate = await Doctor.exists({ email: incomingEmail, _id: { $ne: doctor._id } });
        if (duplicate) return fail(409, "Email already in use", { field: "email" });
      }
    }

    const incomingPassword = body.password !== undefined ? String(body.password) : "";
    const passwordChanging = incomingPassword.length > 0;
    if (passwordChanging) {
      if (incomingPassword.length < 6) {
        return fail(400, "Password must be at least 6 characters", { field: "password" });
      }
      if (!incomingPassword.trim()) {
        return fail(400, "Password cannot contain only whitespace", { field: "password" });
      }
      if (body.confirmPassword !== undefined && incomingPassword !== String(body.confirmPassword)) {
        return fail(400, "New password and confirmation do not match", { field: "confirmPassword" });
      }
    }

    const isDoctorSelfUpdate = !req.adminEmail;
    if (isDoctorSelfUpdate && (emailChanged || passwordChanging)) {
      const currentPassword = String(body.currentPassword || "");
      if (!currentPassword) {
        return fail(
          400,
          "Current password is required to update email or password",
          { field: "currentPassword" },
        );
      }
      const passwordMatches = await verifyPassword(currentPassword, doctor.password);
      if (!passwordMatches) {
        return fail(403, "Current password is incorrect", { field: "currentPassword" });
      }
    }

    if (emailChanged) {
      doctor.email = incomingEmail;
    }
    if (passwordChanging) {
      doctor.password = incomingPassword;
    }

    const shouldRemoveImage = body.removeImage === "true" || body.removeImage === true;
    const previousPublicId = doctor.imagePublicId;

    if (req.file) {
      let uploaded;
      try {
        uploaded = await uploadImageFile(req.file, "doctors");
      } catch {
        return res.status(503).json({
          success: false,
          message: "Image upload failed. Check Cloudinary configuration and try again.",
        });
      }
      doctor.imageUrl = uploaded.secure_url;
      doctor.imagePublicId = uploaded.public_id;
      await doctor.save();
      if (previousPublicId && previousPublicId !== doctor.imagePublicId) {
        await safelyDeleteImage(previousPublicId);
      }
    } else if (shouldRemoveImage) {
      doctor.imageUrl = null;
      doctor.imagePublicId = null;
      await doctor.save();
      if (previousPublicId) {
        await safelyDeleteImage(previousPublicId);
      }
    } else {
      if (body.imageUrl !== undefined) {
        doctor.imageUrl = body.imageUrl ? String(body.imageUrl).trim() : null;
      }
      await doctor.save();
    }

    const data = publicDoctor(doctor);
    const responsePayload = { success: true, data, doctor: data };
    if (isDoctorSelfUpdate && (emailChanged || passwordChanging)) {
      responsePayload.token = createDoctorToken(doctor._id);
    }
    const credentialChange = emailChanged || passwordChanging;
    await notifyMany([
      {
        recipientRole: "doctor",
        recipientId: String(doctor._id),
        type: credentialChange ? "warning" : "success",
        category: "profile",
        title: credentialChange ? "Security Update: Credentials Changed" : "Profile Updated",
        message: credentialChange
          ? "Your doctor portal email or password was updated."
          : isDoctorSelfUpdate
            ? "Your doctor profile and availability were saved."
            : "An administrator updated your doctor profile.",
        link: `/doctor-admin/${String(doctor._id)}/edit`,
        meta: { doctorId: String(doctor._id) },
      },
      isDoctorSelfUpdate
        ? {
            recipientRole: "admin",
            recipientId: "admin",
            type: "info",
            category: "profile",
            title: "Doctor Profile Updated",
            message: `${doctor.name} updated their profile${credentialChange ? " and security credentials" : ""}.`,
            link: "/doctors",
            meta: { doctorId: String(doctor._id) },
          }
        : null,
    ]);
    return res.json(responsePayload);
  } catch (error) {
    removeUploadedFile(req.file);
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: "Email already in use", field: "email" });
    }
    return next(error);
  }
}

export async function deleteDoctor(req, res, next) {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid doctor id" });
    }
    const doctor = await Doctor.findByIdAndDelete(req.params.id);
    if (!doctor) return res.status(404).json({ success: false, message: "Doctor not found" });
    await safelyDeleteImage(doctor.imagePublicId);
    await notifyMany([
      {
        recipientRole: "admin",
        recipientId: "admin",
        type: "warning",
        category: "profile",
        title: "Doctor Removed",
        message: `${doctor.name} was removed from the doctor directory.`,
        link: "/doctors",
        meta: { doctorId: String(doctor._id) },
      },
    ]);
    return res.json({ success: true, message: "Doctor deleted" });
  } catch (error) {
    return next(error);
  }
}
