import { Router } from "express";
import {
  deleteNotification,
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  streamNotifications,
} from "../controllers/notificationController.js";
import { requireNotificationAuth } from "../middleware/notificationAuth.js";

const router = Router();

router.get("/stream", requireNotificationAuth, streamNotifications);
router.get("/", requireNotificationAuth, getMyNotifications);
router.patch("/read-all", requireNotificationAuth, markAllNotificationsRead);
router.patch("/:id/read", requireNotificationAuth, markNotificationRead);
router.delete("/:id", requireNotificationAuth, deleteNotification);

export default router;
