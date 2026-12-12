import { v2 as cloudinary } from "cloudinary";
import fs from "node:fs/promises";

const configured = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET,
);

if (configured) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export async function uploadImage(filePath, folder = "nimona-medical-center") {
  if (!configured) {
    await fs.rm(filePath, { force: true }).catch(() => { });
    throw new Error("Cloudinary is not configured");
  }
  try {
    return await cloudinary.uploader.upload(filePath, {
      folder,
      resource_type: "image",
    });
  } finally {
    await fs.rm(filePath, { force: true }).catch(() => { });
  }
}

export async function deleteImage(publicId) {
  if (!publicId || !configured) return;
  return cloudinary.uploader.destroy(publicId, { resource_type: "image" });
}

export { cloudinary };
