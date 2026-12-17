import Service from "../models/Service.js";
import {
  isValidId,
  parseArray,
  parseJsonValue,
  plainMap,
  safelyDeleteImage,
  uploadImageFile,
} from "./helpers.js";
import { notifyMany } from "./notificationController.js";

const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function mapSlots(value) {
  const parsed = parseJsonValue(value, []);
  if (Array.isArray(parsed)) {
    const map = {};
    for (const rawSlot of parsed) {
      const slot = String(rawSlot).trim();
      const dmyMatch = slot.match(/^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})\s*(?:•|-|–|—|Ã¢â‚¬Â¢)\s*(.+)$/);
      if (dmyMatch) {
        const [, day, month, year, time] = dmyMatch;
        const monthIndex = monthNames.findIndex(
          (name) => name.toLowerCase() === month.slice(0, 3).toLowerCase(),
        );
        if (monthIndex >= 0) {
          const date = `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(Number(day)).padStart(2, "0")}`;
          (map[date] ||= []).push(time.trim());
          continue;
        }
      }
      const isoMatch = slot.match(/^(\d{4}-\d{2}-\d{2})\s*(?:•|-|–|—|T)\s*(.+)$/);
      if (isoMatch) {
        (map[isoMatch[1]] ||= []).push(isoMatch[2].trim());
        continue;
      }
      (map.unspecified ||= []).push(slot);
    }
    return map;
  }
  if (!parsed || typeof parsed !== "object") return {};
  const map = {};
  for (const [date, slots] of Object.entries(parsed)) {
    if (Array.isArray(slots)) map[date] = [...new Set(slots.map(String))];
  }
  return map;
}

function normalize(service) {
  const item = typeof service.toObject === "function" ? service.toObject() : { ...service };
  item.id = item._id;
  item.slots = plainMap(item.slots);
  item.available = item.available ?? true;
  item.availability = item.available ? "Available" : "Unavailable";
  item.image = item.imageUrl || "";
  item.dates = item.dates?.length ? item.dates : Object.keys(item.slots || {});
  return item;
}

function parseAvailability(value, fallback = true) {
  if (value === undefined) return fallback;
  return ["true", "1", "available"].includes(String(value).toLowerCase());
}

function parsePrice(value, fallback = 0) {
  if (value === undefined || value === null || value === "") return fallback;
  const number = Number(String(value).replace(/[^\d.-]/g, ""));
  return Number.isFinite(number) && number >= 0 ? number : null;
}

export async function createService(req, res, next) {
  try {
    const body = req.body || {};
    const name = String(body.name || body.serviceName || "").trim();
    if (!name) return res.status(400).json({ success: false, message: "Service name is required" });
    const price = parsePrice(body.price);
    if (price === null) return res.status(400).json({ success: false, message: "price must be a non-negative number" });

    let uploaded = null;
    if (req.file) {
      try {
        uploaded = await uploadImageFile(req.file, "services");
      } catch {
        return res.status(503).json({
          success: false,
          message: "Image upload failed. Check Cloudinary configuration and try again.",
        });
      }
    }
    const slots = mapSlots(body.slots);
    const service = await Service.create({
      name,
      about: body.about || "",
      shortDescription: body.shortDescription || "",
      price,
      available: parseAvailability(body.availability),
      imageUrl: uploaded?.secure_url || body.imageUrl || null,
      imagePublicId: uploaded?.public_id || null,
      dates: Object.keys(slots).filter((date) => date !== "unspecified"),
      slots,
      instructions: parseArray(body.instructions),
    });
    const data = normalize(service);
    await notifyMany([
      {
        recipientRole: "admin",
        recipientId: "admin",
        type: "success",
        category: "service",
        title: "Medical Service Created",
        message: `${service.name} (ETB ${service.price}) was published to the service catalog.`,
        link: "/services",
        meta: { serviceId: String(service._id) },
      },
    ]);
    return res.status(201).json({ success: true, data, service: data });
  } catch (error) {
    return next(error);
  }
}

export async function getServices(req, res, next) {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(500, Math.max(1, Number.parseInt(req.query.limit, 10) || 200));
    const filter = {};
    const search = String(req.query.q || "").trim();
    if (search) filter.name = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const [services, total] = await Promise.all([
      Service.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Service.countDocuments(filter),
    ]);
    const data = services.map(normalize);
    return res.json({
      success: true,
      data,
      services: data,
      meta: { page, limit, total },
    });
  } catch (error) {
    return next(error);
  }
}

export async function getService(req, res, next) {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid service id" });
    const service = await Service.findById(req.params.id);
    if (!service) return res.status(404).json({ success: false, message: "Service not found" });
    const data = normalize(service);
    await notifyMany([
      {
        recipientRole: "admin",
        recipientId: "admin",
        type: "info",
        category: "service",
        title: "Medical Service Updated",
        message: `${service.name} details and schedule slots were updated.`,
        link: "/services",
        meta: { serviceId: String(service._id) },
      },
    ]);
    return res.json({ success: true, data, service: data });
  } catch (error) {
    return next(error);
  }
}

export async function updateService(req, res, next) {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid service id" });
    const service = await Service.findById(req.params.id);
    if (!service) return res.status(404).json({ success: false, message: "Service not found" });
    const body = req.body || {};
    if (body.name !== undefined || body.serviceName !== undefined) {
      service.name = String(body.name ?? body.serviceName).trim();
      if (!service.name) return res.status(400).json({ success: false, message: "Service name is required" });
    }
    for (const field of ["about", "shortDescription"]) {
      if (body[field] !== undefined) service[field] = body[field];
    }
    if (body.price !== undefined) {
      const price = parsePrice(body.price);
      if (price === null) return res.status(400).json({ success: false, message: "price must be a non-negative number" });
      service.price = price;
    }
    if (body.availability !== undefined || body.available !== undefined) {
      service.available = parseAvailability(body.available ?? body.availability);
    }
    if (body.instructions !== undefined) service.instructions = parseArray(body.instructions);
    if (body.slots !== undefined) {
      service.slots = mapSlots(body.slots);
      service.dates = Object.keys(service.slots).filter((date) => date !== "unspecified");
    }
    if (body.imageUrl !== undefined) service.imageUrl = body.imageUrl || null;

    let previousPublicId = null;
    if (req.file) {
      let uploaded;
      try {
        uploaded = await uploadImageFile(req.file, "services");
      } catch {
        return res.status(503).json({
          success: false,
          message: "Image upload failed. Check Cloudinary configuration and try again.",
        });
      }
      previousPublicId = service.imagePublicId;
      service.imageUrl = uploaded.secure_url;
      service.imagePublicId = uploaded.public_id;
    }
    await service.save();
    if (previousPublicId && previousPublicId !== service.imagePublicId) {
      await safelyDeleteImage(previousPublicId);
    }
    const data = normalize(service);
    await notifyMany([
      {
        recipientRole: "admin",
        recipientId: "admin",
        type: "info",
        category: "service",
        title: "Medical Service Updated",
        message: `${service.name} details and schedule slots were updated.`,
        link: "/services",
        meta: { serviceId: String(service._id) },
      },
    ]);
    return res.json({ success: true, data, service: data });
  } catch (error) {
    return next(error);
  }
}

export async function deleteService(req, res, next) {
  try {
    if (!isValidId(req.params.id)) return res.status(400).json({ success: false, message: "Invalid service id" });
    const service = await Service.findByIdAndDelete(req.params.id);
    if (!service) return res.status(404).json({ success: false, message: "Service not found" });
    await safelyDeleteImage(service.imagePublicId);
    await notifyMany([
      {
        recipientRole: "admin",
        recipientId: "admin",
        type: "warning",
        category: "service",
        title: "Medical Service Removed",
        message: `${service.name} was removed from the service catalog.`,
        link: "/services",
        meta: { serviceId: String(service._id) },
      },
    ]);
    return res.json({ success: true, message: "Service deleted" });
  } catch (error) {
    return next(error);
  }
}

export { mapSlots };
