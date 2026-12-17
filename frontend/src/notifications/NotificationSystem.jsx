import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Info,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { useAuth } from "@clerk/react";
import { API_BASE } from "../config/api";
import {
  NOTIFICATION_STYLES,
  NotificationContext,
  formatRelativeTime,
  useNotifications,
} from "./notificationContext";

const DOCTOR_STORAGE_KEY = "doctorToken_v1";

function TypeIcon({ type, size = 18 }) {
  if (type === "success") return <CheckCircle2 size={size} />;
  if (type === "error") return <XCircle size={size} />;
  if (type === "warning") return <AlertTriangle size={size} />;
  return <Info size={size} />;
}

export function NotificationProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismissToast = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    ({ type = "info", title = "", message = "", duration = 4500 } = {}) => {
      if (!title && !message) return null;
      const normalizedType = NOTIFICATION_STYLES[type] ? type : "info";
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [
        { id, type: normalizedType, title, message },
        ...prev.slice(0, 4),
      ]);
      if (duration > 0) {
        const timer = setTimeout(() => dismissToast(id), duration);
        timersRef.current.set(id, timer);
      }
      return id;
    },
    [dismissToast],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  const value = useMemo(
    () => ({
      toasts,
      notify,
      dismissToast,
      success: (message, title = "Success") =>
        notify({ type: "success", title, message }),
      error: (message, title = "Error") =>
        notify({ type: "error", title, message }),
      warning: (message, title = "Warning") =>
        notify({ type: "warning", title, message }),
      info: (message, title = "Notice") =>
        notify({ type: "info", title, message }),
    }),
    [dismissToast, notify, toasts],
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-3 top-20 z-[100] flex w-[calc(100vw-1.5rem)] max-w-sm flex-col gap-2.5 sm:right-5"
      >
        {toasts.map((toast) => {
          const style = NOTIFICATION_STYLES[toast.type] || NOTIFICATION_STYLES.info;
          return (
            <div
              key={toast.id}
              role={toast.type === "error" ? "alert" : "status"}
              className={`pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-2xl border p-3.5 shadow-[0_14px_34px_rgba(15,23,42,.14)] backdrop-blur transition-all ${style.container}`}
            >
              <span className={`absolute bottom-0 left-0 top-0 w-1 ${style.accent}`} />
              <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${style.iconBox}`}>
                <TypeIcon type={toast.type} size={17} />
              </span>
              <div className="min-w-0 flex-1 pr-1">
                {toast.title && (
                  <p className="text-xs font-bold leading-snug">{toast.title}</p>
                )}
                {toast.message && (
                  <p className="mt-0.5 break-words text-xs leading-relaxed opacity-90">
                    {toast.message}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg opacity-60 transition hover:bg-black/5 hover:opacity-100"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </NotificationContext.Provider>
  );
}

function RoleNotificationBell({ role, enabled, getToken, align = "right" }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [connected, setConnected] = useState(false);
  const containerRef = useRef(null);
  const seenIdsRef = useRef(new Set());

  const fetchNotifications = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch(`${API_BASE}/api/notifications?limit=25`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "x-notify-role": role,
        },
      });
      if (!res.ok) return;
      const body = await res.json().catch(() => null);
      const list = Array.isArray(body?.notifications) ? body.notifications : [];
      for (const n of list) {
        if (n?._id) seenIdsRef.current.add(n._id);
      }
      setItems(list);
      setUnreadCount(
        typeof body?.unreadCount === "number"
          ? body.unreadCount
          : list.filter((n) => !n.read).length,
      );
    } catch {
      /* ignore silent fetch errors */
    } finally {
      setLoading(false);
    }
  }, [enabled, getToken, role]);

  useEffect(() => {
    if (!enabled) {
      setItems([]);
      setUnreadCount(0);
      setConnected(false);
      seenIdsRef.current.clear();
      return;
    }

    fetchNotifications();

    let cancelled = false;
    let activeController = null;
    let reconnectTimer = null;
    let delayMs = 3000;

    async function connectStream() {
      if (cancelled) return;
      try {
        const token = await getToken();
        if (!token || cancelled) return;

        activeController = new AbortController();
        const res = await fetch(`${API_BASE}/api/notifications/stream?role=${role}`, {
          headers: {
            Accept: "text/event-stream",
            Authorization: `Bearer ${token}`,
            "x-notify-role": role,
          },
          signal: activeController.signal,
        });
        if (!res.ok || !res.body) throw new Error("Stream unavailable");

        setConnected(true);
        delayMs = 3000;

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() || "";

          for (const frame of frames) {
            if (!frame.trim() || frame.startsWith(":")) continue;
            let eventName = "message";
            const dataLines = [];
            for (const line of frame.split(/\r?\n/)) {
              if (line.startsWith("event:")) eventName = line.slice(6).trim();
              else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
            }
            if (eventName === "notification" && dataLines.length) {
              try {
                const incoming = JSON.parse(dataLines.join("\n"));
                const id = incoming._id || incoming.id;
                if (id && !seenIdsRef.current.has(id)) {
                  seenIdsRef.current.add(id);
                  setItems((prev) => [incoming, ...prev].slice(0, 40));
                  if (!incoming.read) {
                    setUnreadCount((count) => count + 1);
                  }
                  notify({
                    type: incoming.type || "info",
                    title: incoming.title,
                    message: incoming.message,
                    duration: 5500,
                  });
                }
              } catch {
                /* ignore malformed frame */
              }
            }
          }
        }
      } catch {
        setConnected(false);
      }

      if (!cancelled) {
        reconnectTimer = setTimeout(connectStream, delayMs);
        delayMs = Math.min(delayMs * 2, 20000);
      }
    }

    connectStream();

    return () => {
      cancelled = true;
      setConnected(false);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      activeController?.abort();
    };
  }, [enabled, fetchNotifications, getToken, notify, role]);

  useEffect(() => {
    if (!open) return;
    function handleOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  async function markRead(notification) {
    const id = notification._id || notification.id;
    if (!notification.read && id) {
      setItems((prev) =>
        prev.map((item) => ((item._id || item.id) === id ? { ...item, read: true } : item)),
      );
      setUnreadCount((count) => Math.max(0, count - 1));
      try {
        const token = await getToken();
        if (token) {
          await fetch(`${API_BASE}/api/notifications/${encodeURIComponent(id)}/read`, {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${token}`,
              "x-notify-role": role,
            },
          });
        }
      } catch {
        /* ignore */
      }
    }
    if (notification.link) {
      setOpen(false);
      navigate(notification.link);
    }
  }

  async function markAllRead() {
    if (!unreadCount) return;
    setItems((prev) => prev.map((item) => ({ ...item, read: true })));
    setUnreadCount(0);
    try {
      const token = await getToken();
      if (token) {
        await fetch(`${API_BASE}/api/notifications/read-all`, {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "x-notify-role": role,
          },
        });
      }
    } catch {
      /* ignore */
    }
  }

  async function removeItem(event, notification) {
    event.stopPropagation();
    const id = notification._id || notification.id;
    setItems((prev) => prev.filter((item) => (item._id || item.id) !== id));
    if (!notification.read) {
      setUnreadCount((count) => Math.max(0, count - 1));
    }
    try {
      const token = await getToken();
      if (token && id) {
        await fetch(`${API_BASE}/api/notifications/${encodeURIComponent(id)}`, {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
            "x-notify-role": role,
          },
        });
      }
    } catch {
      /* ignore */
    }
  }

  if (!enabled) return null;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) fetchNotifications();
        }}
        aria-label="Open notifications"
        aria-expanded={open}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-xs transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-[18px] text-white ring-2 ring-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
        {connected && (
          <span
            title="Real-time updates active"
            className="absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full bg-emerald-500 ring-1 ring-white"
          />
        )}
      </button>

      {open && (
        <div
          className={`fixed inset-x-3 top-20 z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_20px_50px_rgba(15,23,42,.18)] sm:absolute sm:inset-x-auto sm:top-full sm:mt-2 sm:w-96 ${
            align === "left" ? "sm:left-0" : "sm:right-0"
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900">Notifications</span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  {unreadCount} new
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50"
                >
                  <CheckCheck size={13} />
                  Mark all read
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 hover:text-slate-700"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          <div className="max-h-[65vh] divide-y divide-slate-100 overflow-y-auto sm:max-h-[400px]">
            {loading && !items.length ? (
              <p className="px-4 py-8 text-center text-xs text-slate-500">
                Loading notifications...
              </p>
            ) : !items.length ? (
              <div className="px-4 py-10 text-center">
                <Bell size={24} className="mx-auto text-slate-300" />
                <p className="mt-2 text-xs font-medium text-slate-500">
                  You&apos;re all caught up. No notifications yet.
                </p>
              </div>
            ) : (
              items.map((item) => {
                const style = NOTIFICATION_STYLES[item.type] || NOTIFICATION_STYLES.info;
                return (
                  <div
                    key={item._id || item.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => markRead(item)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        markRead(item);
                      }
                    }}
                    className={`group flex cursor-pointer items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${
                      item.read ? "bg-white" : "bg-emerald-50/35"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${style.iconBox}`}
                    >
                      <TypeIcon type={item.type} size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900">{item.title}</p>
                        {!item.read && (
                          <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-600" />
                        )}
                      </div>
                      <p className="mt-0.5 break-words text-[11px] leading-relaxed text-slate-600">
                        {item.message}
                      </p>
                      <p className="mt-1 text-[10px] font-medium text-slate-400">
                        {formatRelativeTime(item.createdAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => removeItem(e, item)}
                      aria-label="Delete notification"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 opacity-0 transition hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100 focus:opacity-100"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function PatientNotificationBell() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  return (
    <RoleNotificationBell
      role="patient"
      enabled={Boolean(isLoaded && isSignedIn)}
      getToken={getToken}
    />
  );
}

export function DoctorNotificationBell() {
  const [hasToken, setHasToken] = useState(() =>
    Boolean(localStorage.getItem(DOCTOR_STORAGE_KEY)),
  );

  useEffect(() => {
    const sync = () => setHasToken(Boolean(localStorage.getItem(DOCTOR_STORAGE_KEY)));
    window.addEventListener("storage", sync);
    window.addEventListener("doctor-auth-changed", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("doctor-auth-changed", sync);
    };
  }, []);

  const getDoctorToken = useCallback(
    async () => localStorage.getItem(DOCTOR_STORAGE_KEY) || "",
    [],
  );

  return (
    <RoleNotificationBell
      role="doctor"
      enabled={hasToken}
      getToken={getDoctorToken}
    />
  );
}
