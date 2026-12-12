import mongoose from "mongoose";
import { deleteImage, uploadImage } from "../config/cloudinary.js";
import { removeUploadedFile } from "../middleware/upload.js";

export const isValidId = (id) => mongoose.isValidObjectId(id);

export function parseJsonValue(value, fallback = null) {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

export function parseArray(value) {
  const parsed = parseJsonValue(value, null);
  if (Array.isArray(parsed)) return parsed;
  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

export async function uploadImageFile(file, folder) {
  if (!file) return null;
  try {
    return await uploadImage(file.path, folder);
  } catch (error) {
    removeUploadedFile(file);
    throw error;
  }
}

export async function safelyDeleteImage(publicId) {
  if (!publicId) return;
  try {
    await deleteImage(publicId);
  } catch (error) {
    console.warn("Cloudinary image removal failed:", error.message);
  }
}

export function plainMap(value) {
  if (!value) return {};
  if (value instanceof Map) return Object.fromEntries(value.entries());
  if (typeof value.toObject === "function") return value.toObject();
  return value;
}

export function pagination(query, defaultLimit = 50, maximum = 200) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(
    maximum,
    Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit),
  );
  return { page, limit, skip: (page - 1) * limit };
}

export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
