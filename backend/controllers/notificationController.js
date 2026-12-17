import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import { isValidId, pagination } from "./helpers.js";

const subscribers = new Map();

function channelKey(role, recipientId) {
  return `${role}:${recipientId}`;
}

export function getSubscriberCount(role, recipientId) {
  return subscribers.get(channelKey(role, recipientId))?.size || 0;
}

export function serializeNotification(doc) {
  const plain = typeof doc?.toObject === "function" ? doc.toObject() : { ...doc };
  return {
    _id: String(plain._id || plain.id || ""),
    id: String(plain._id || plain.id || ""),
    recipientRole: plain.recipientRole,
    recipientId: String(plain.recipientId || ""),
    type: plain.type || "info",
    category: plain.category || "system",
    title: plain.title || "",
    message: plain.message || "",
    link: plain.link || "",
    read: Boolean(plain.read),
    readAt: plain.readAt || null,
    meta: plain.meta || {},
    createdAt: plain.createdAt || new Date().toISOString(),
  };
}

export function publishNotification(doc) {
  if (!doc?.recipientRole || !doc?.recipientId) return 0;
  const key = channelKey(doc.recipientRole, String(doc.recipientId));
  const listeners = subscribers.get(key);
  if (!listeners?.size) return 0;

  const payload = JSON.stringify(serializeNotification(doc));
  const frame = `event: notification\ndata: ${payload}\n\n`;
  let delivered = 0;
  for (const res of listeners) {
    try {
      res.write(frame);
      delivered += 1;
    } catch {
      listeners.delete(res);
    }
  }
  return delivered;
}

export async function createNotification({
  recipientRole,
  recipientId,
  type = "info",
  category = "system",
  title,
  message,
  link = "",
  meta = {},
}) {
  if (!recipientRole || !recipientId || !title || !message) return null;
  try {
    const canPersist =
      mongoose.connection.readyState === 1 ||
      Boolean(Notification.create?.mock);
    const created = canPersist
      ? await Notification.create({
          recipientRole,
          recipientId: String(recipientId),
          type,
          category,
          title,
          message,
          link,
          meta,
        })
      : {
          _id: new mongoose.Types.ObjectId(),
          recipientRole,
          recipientId: String(recipientId),
          type,
          category,
          title,
          message,
          link,
          read: false,
          createdAt: new Date(),
          meta,
        };
    publishNotification(created);
    return created;
  } catch (error) {
    console.warn("Notification creation failed:", error.message);
    return null;
  }
}

export async function notifyMany(items = []) {
  const valid = items.filter(
    (item) => item?.recipientRole && item?.recipientId && item?.title && item?.message,
  );
  if (!valid.length) return [];
  return Promise.all(valid.map((item) => createNotification(item)));
}

export function streamNotifications(req, res) {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const key = channelKey(req.notifyRole, req.notifyRecipientId);
  if (!subscribers.has(key)) subscribers.set(key, new Set());
  const listeners = subscribers.get(key);
  listeners.add(res);

  res.write(
    `event: connected\ndata: ${JSON.stringify({
      role: req.notifyRole,
      recipientId: req.notifyRecipientId,
    })}\n\n`,
  );

  const keepAlive = setInterval(() => {
    try {
      res.write(": keepalive\n\n");
    } catch {
      clearInterval(keepAlive);
    }
  }, 25000);
  if (typeof keepAlive.unref === "function") keepAlive.unref();

  req.on("close", () => {
    clearInterval(keepAlive);
    listeners.delete(res);
    if (!listeners.size) subscribers.delete(key);
  });
}

export async function getMyNotifications(req, res, next) {
  try {
    const { page, limit, skip } = pagination(req.query || {}, 30, 100);
    const baseFilter = {
      recipientRole: req.notifyRole,
      recipientId: req.notifyRecipientId,
    };
    const listFilter =
      String(req.query?.unreadOnly || "").toLowerCase() === "true"
        ? { ...baseFilter, read: false }
        : baseFilter;

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(listFilter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Notification.countDocuments(listFilter),
      Notification.countDocuments({ ...baseFilter, read: false }),
    ]);

    return res.json({
      success: true,
      notifications: notifications.map(serializeNotification),
      unreadCount,
      meta: { page, limit, total },
    });
  } catch (error) {
    return next(error);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid notification id" });
    }
    const updated = await Notification.findOneAndUpdate(
      {
        _id: req.params.id,
        recipientRole: req.notifyRole,
        recipientId: req.notifyRecipientId,
      },
      { $set: { read: true, readAt: new Date() } },
      { new: true },
    );
    if (!updated) {
      return res.status(404).json({ success: false, message: "Notification not found" });
    }
    return res.json({
      success: true,
      notification: serializeNotification(updated),
    });
  } catch (error) {
    return next(error);
  }
}

export async function markAllNotificationsRead(req, res, next) {
  try {
    const result = await Notification.updateMany(
      {
        recipientRole: req.notifyRole,
        recipientId: req.notifyRecipientId,
        read: false,
      },
      { $set: { read: true, readAt: new Date() } },
    );
    return res.json({
      success: true,
      modifiedCount: result?.modifiedCount ?? 0,
    });
  } catch (error) {
    return next(error);
  }
}

export async function deleteNotification(req, res, next) {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid notification id" });
    }
    const deleted = await Notification.findOneAndDelete({
      _id: req.params.id,
      recipientRole: req.notifyRole,
      recipientId: req.notifyRecipientId,
    });
    if (!deleted) {
      return res.status(404).json({ success: false, message: "Notification not found" });
    }
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
}
