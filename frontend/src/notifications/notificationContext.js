import { createContext, useContext } from "react";

export const NotificationContext = createContext(null);

export const NOTIFICATION_STYLES = {
  success: {
    container: "border-emerald-200 bg-emerald-50/95 text-emerald-950",
    accent: "bg-emerald-500",
    iconBox: "bg-emerald-100 text-emerald-700",
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  error: {
    container: "border-rose-200 bg-rose-50/95 text-rose-950",
    accent: "bg-rose-500",
    iconBox: "bg-rose-100 text-rose-700",
    badge: "bg-rose-100 text-rose-800 border-rose-200",
  },
  warning: {
    container: "border-amber-200 bg-amber-50/95 text-amber-950",
    accent: "bg-amber-500",
    iconBox: "bg-amber-100 text-amber-700",
    badge: "bg-amber-100 text-amber-800 border-amber-200",
  },
  info: {
    container: "border-sky-200 bg-sky-50/95 text-sky-950",
    accent: "bg-sky-500",
    iconBox: "bg-sky-100 text-sky-700",
    badge: "bg-sky-100 text-sky-800 border-sky-200",
  },
};

export function formatRelativeTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const diffSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSeconds < 60) return "Just now";
  const mins = Math.floor(diffSeconds / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (ctx) return ctx;
  const noop = () => {};
  return {
    toasts: [],
    notify: noop,
    dismissToast: noop,
    success: noop,
    error: noop,
    warning: noop,
    info: noop,
  };
}
