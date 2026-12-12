import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import multer from "multer";

const uploadsDirectory = fileURLToPath(
  new URL("../uploads/", import.meta.url),
);
fs.mkdirSync(uploadsDirectory, { recursive: true });

const extensionByMime = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

const storage = multer.diskStorage({
  destination: uploadsDirectory,
  filename(req, file, callback) {
    const extension = extensionByMime[file.mimetype] || ".img";
    callback(null, `${Date.now()}-${cryptoRandomName()}${extension}`);
  },
});

function cryptoRandomName() {
  return randomBytes(10).toString("hex");
}

export const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter(req, file, callback) {
    if (!extensionByMime[file.mimetype]) {
      callback(new Error("Only JPEG, PNG, WebP, or GIF images are allowed"));
      return;
    }
    callback(null, true);
  },
});

export function removeUploadedFile(file) {
  if (file?.path) {
    fs.promises.rm(path.resolve(file.path), { force: true }).catch(() => {});
  }
}
