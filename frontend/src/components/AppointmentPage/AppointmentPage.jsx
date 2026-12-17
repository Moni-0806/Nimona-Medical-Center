import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  FlaskConical,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  X,
  XCircle,
} from "lucide-react";
import { useAuth } from "@clerk/react";
import { API_BASE } from "../../config/api";
import { getLocalizedField } from "../../i18nUtils.js";
import { useI18n } from "../../i18n.jsx";
import { useNotifications } from "../../notifications/notificationContext";

function getList(payload) {
  const list =
    payload?.appointments ?? payload?.data ?? payload?.items ?? payload;
  return Array.isArray(list) ? list : [];
}

function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatItemTime(item) {
  if (item?.time) return item.time;
  if (item?.hour !== undefined && item?.minute !== undefined && item?.ampm) {
    return `${item.hour}:${String(item.minute).padStart(2, "0")} ${item.ampm}`;
  }
  return "";
}

function extractScheduleMap(payload, isService) {
  const doc = payload?.doctor || payload?.service || payload?.data || payload || {};
  if (!isService) {
    return doc?.schedule && typeof doc.schedule === "object" && !Array.isArray(doc.schedule)
      ? doc.schedule
      : {};
  }
  const map = {};
  if (doc?.slots && !Array.isArray(doc.slots) && typeof doc.slots === "object") {
    for (const [k, v] of Object.entries(doc.slots)) {
      if (Array.isArray(v)) map[k] = v;
    }
  } else if (Array.isArray(doc?.slots) && Array.isArray(doc?.dates)) {
    for (const d of doc.dates) {
      map[String(d).slice(0, 10)] = doc.slots.slice();
    }
  }
  return map;
}

function RescheduleModal({
  target,
  onClose,
  onSuccess,
  getToken,
  t,
  lang,
}) {
  const { item, service } = target;
  const itemId = item._id || item.id;
  const title = service
    ? getLocalizedField(item, "serviceName", lang, t) ||
    getLocalizedField(item.serviceId, "name", lang, t) ||
    t("services.medicalService")
    : getLocalizedField(item, "doctorName", lang, t) ||
    getLocalizedField(item.doctorId, "name", lang, t) ||
    t("appointments.doctorAppointment");

  const [date, setDate] = useState(item.date || getTodayISO());
  const [time, setTime] = useState(formatItemTime(item));
  const [scheduleMap, setScheduleMap] = useState({});
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    const resourceId = service
      ? item.serviceId?._id || item.serviceId?.id || item.serviceId
      : item.doctorId?._id || item.doctorId?.id || item.doctorId;
    if (!resourceId) return;

    let active = true;
    setLoadingSlots(true);
    const url = service
      ? `${API_BASE}/api/services/${resourceId}`
      : `${API_BASE}/api/doctors/${resourceId}`;
    fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!active || !payload) return;
        setScheduleMap(extractScheduleMap(payload, service));
      })
      .catch(() => {
        /* fallback to manual date/time input */
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [item, service]);

  const todayISO = getTodayISO();
  const availableDates = useMemo(
    () =>
      Object.keys(scheduleMap)
        .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= todayISO)
        .sort(),
    [scheduleMap, todayISO],
  );
  const slotsForDate = useMemo(
    () => (Array.isArray(scheduleMap[date]) ? scheduleMap[date] : []),
    [date, scheduleMap],
  );

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError("");
    const cleanDate = String(date || "").trim();
    const cleanTime = String(time || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate) || !cleanTime) {
      setFormError(t("booking.selectDate"));
      return;
    }

    setSubmitting(true);
    try {
      const token = await getToken();
      if (!token) throw new Error(t("appointments.authError"));
      const endpoint = service
        ? `${API_BASE}/api/service-appointments/me/${itemId}/reschedule`
        : `${API_BASE}/api/appointments/me/${itemId}/reschedule`;
      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ date: cleanDate, time: cleanTime }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(payload?.message || t("common.requestFailed"));
      }
      await onSuccess();
    } catch (err) {
      setFormError(err.message || t("common.requestFailed"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reschedule-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 id="reschedule-modal-title" className="text-lg font-bold text-slate-900">
              {t("appointments.rescheduleTitle", "Reschedule Appointment")}
            </h2>
            <p className="mt-1 text-xs font-medium text-slate-600">{title}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {t("appointments.currentSlot", "Current schedule")}: {item.date} • {formatItemTime(item)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("a11y.closeMenu")}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {availableDates.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-slate-700">
                {t("booking.next7", "Available Dates")}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {availableDates.slice(0, 8).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      setDate(d);
                      const nextSlots = scheduleMap[d];
                      if (Array.isArray(nextSlots) && nextSlots.length) {
                        setTime(nextSlots[0]);
                      }
                    }}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${date === d
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-300"
                      }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="reschedule-date" className="block text-xs font-semibold text-slate-700">
              {t("appointments.selectNewDate", "New Date")}
            </label>
            <input
              id="reschedule-date"
              type="date"
              min={todayISO}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="reschedule-time" className="block text-xs font-semibold text-slate-700">
              {t("appointments.selectNewTime", "New Time")}
            </label>
            {loadingSlots ? (
              <p className="mt-1.5 text-xs text-slate-500">{t("common.loading")}</p>
            ) : slotsForDate.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {slotsForDate.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setTime(slot)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${time === slot
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-300"
                      }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-[11px] text-slate-500">
                {t("appointments.noPresetSlots", "No preset slots for this date. Enter a time (e.g. 10:30 AM).")}
              </p>
            )}
            <input
              id="reschedule-time"
              type="text"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              placeholder="10:30 AM"
              required
              className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {formError && (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              {t("appointments.keepBooking", "Cancel")}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? t("appointments.rescheduling", "Updating...")
                : t("appointments.confirmReschedule", "Save New Schedule")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AppointmentCard({
  item,
  service = false,
  t,
  lang,
  verifyingId,
  cancelingId,
  confirmCancelId,
  onSetConfirmCancelId,
  onVerifyPayment,
  onCancelBooking,
  onOpenReschedule,
}) {
  const itemId = item._id || item.id;
  const title = service
    ? getLocalizedField(item, "serviceName", lang, t) ||
    getLocalizedField(item.serviceId, "name", lang, t) ||
    t("services.medicalService")
    : getLocalizedField(item, "doctorName", lang, t) ||
    getLocalizedField(item.doctorId, "name", lang, t) ||
    item.doctor ||
    t("appointments.doctorAppointment");
  const date = item.date || t("appointments.datePending");
  const time = formatItemTime(item) || t("appointments.timePending");
  const rawPayment = String(item.payment?.method || item.paymentMethod || "Cash").toLowerCase();
  const payment =
    rawPayment === "cash"
      ? t("common.cash")
      : rawPayment === "online"
        ? t("common.online")
        : item.payment?.method || item.paymentMethod || t("common.cash");
  const rawStatus = String(item.status || "pending").toLowerCase();
  const statusKey = {
    pending: "status.pending",
    confirmed: "status.confirmed",
    completed: "status.completed",
    complete: "status.completed",
    canceled: "status.cancelled",
    cancelled: "status.cancelled",
    rescheduled: "status.rescheduled",
  }[rawStatus];
  const status = statusKey ? t(statusKey) : item.status || t("status.pending");
  const statusTone = ["confirmed", "completed", "complete"].includes(rawStatus)
    ? "border-emerald-100 bg-emerald-50 text-emerald-800"
    : ["canceled", "cancelled"].includes(rawStatus)
      ? "border-rose-100 bg-rose-50 text-rose-700"
      : rawStatus === "rescheduled"
        ? "border-sky-100 bg-sky-50 text-sky-800"
        : "border-amber-100 bg-amber-50 text-amber-800";

  const rawPaymentStatus = String(item.payment?.status || "pending").toLowerCase();
  const paymentStatusMap = {
    paid: {
      label: t("appointments.paymentStatusPaid", "Paid"),
      tone: "border-emerald-100 bg-emerald-50 text-emerald-700",
    },
    confirmed: {
      label: t("appointments.paymentStatusPaid", "Paid"),
      tone: "border-emerald-100 bg-emerald-50 text-emerald-700",
    },
    refunded: {
      label: t("appointments.paymentStatusRefunded", "Refunded"),
      tone: "border-sky-100 bg-sky-50 text-sky-700",
    },
    canceled: {
      label: t("appointments.paymentStatusCanceled", "Payment Canceled"),
      tone: "border-rose-100 bg-rose-50 text-rose-700",
    },
    failed: {
      label: t("appointments.paymentStatusCanceled", "Payment Failed"),
      tone: "border-rose-100 bg-rose-50 text-rose-700",
    },
    pending: {
      label: t("appointments.paymentStatusPending", "Payment Pending"),
      tone: "border-amber-100 bg-amber-50 text-amber-700",
    },
  };
  const paymentBadge = paymentStatusMap[rawPaymentStatus] || paymentStatusMap.pending;
  const isTerminal = ["canceled", "cancelled", "completed", "complete"].includes(rawStatus);
  const canVerifyOnlinePayment =
    rawPayment === "online" &&
    rawPaymentStatus === "pending" &&
    !isTerminal &&
    Number(item.payment?.amount ?? item.fees ?? 0) > 0;
  const isVerifyingThis = verifyingId === itemId;
  const isCancelingThis = cancelingId === itemId;
  const isConfirmingCancel = confirmCancelId === itemId;

  const image = service
    ? item.serviceId?.imageUrl || item.serviceImage?.url || item.serviceImage || ""
    : item.doctorId?.imageUrl || item.doctorImage?.url || item.doctorImage || "";
  const ItemIcon = service ? FlaskConical : Stethoscope;
  const feeAmount = Number(item.payment?.amount ?? item.fees ?? 0);

  return (
    <article className="appointment-card rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,.05)] transition duration-200 hover:border-emerald-200 hover:shadow-[0_14px_28px_rgba(15,23,42,.09)] sm:p-5">
      <div className="flex items-start gap-3">
        {image ? (
          <img className="h-14 w-14 shrink-0 rounded-2xl object-cover ring-1 ring-slate-200" src={image} alt="" />
        ) : (
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
            <ItemIcon size={24} strokeWidth={1.8} />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-[15px] font-bold leading-snug text-slate-900">{title}</h3>
          <p className="mt-1 text-[12px] text-slate-500">
            {item.patientName || item.patient || t("common.patient")}
            {feeAmount > 0 ? ` • ETB ${feeAmount}` : ""}
          </p>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="flex min-w-0 items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[12px] font-medium text-slate-700">
          <CalendarDays size={15} className="shrink-0 text-emerald-700" />
          <span className="break-words">{date}</span>
        </div>
        <div className="flex min-w-0 items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[12px] font-medium text-slate-700">
          <Clock size={15} className="shrink-0 text-emerald-700" />
          <span className="break-words">{time}</span>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
        <span className={`inline-flex items-center rounded-full border px-3 py-1.5 text-[11px] font-bold ${statusTone}`}>
          {status}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700">
          <CreditCard size={13} className="text-slate-500" />
          {payment}
        </span>
        <span className={`inline-flex items-center rounded-full border px-3 py-1.5 text-[11px] font-semibold ${paymentBadge.tone}`}>
          {paymentBadge.label}
        </span>
        {canVerifyOnlinePayment && (
          <button
            type="button"
            disabled={Boolean(verifyingId)}
            onClick={() => onVerifyPayment(item, service)}
            className="ml-auto inline-flex min-h-8 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-800 transition hover:border-emerald-300 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <ShieldCheck size={13} />
            {isVerifyingThis
              ? t("appointments.verifyingPayment", "Verifying...")
              : t("appointments.verifyPayment", "Verify Payment Status")}
          </button>
        )}
      </div>

      {!isTerminal && (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
          {isConfirmingCancel ? (
            <>
              <button
                type="button"
                disabled={isCancelingThis}
                onClick={() => onSetConfirmCancelId("")}
                className="inline-flex min-h-8 items-center rounded-lg border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t("appointments.keepBooking", "Keep")}
              </button>
              <button
                type="button"
                disabled={isCancelingThis}
                onClick={() => onCancelBooking(item, service)}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <XCircle size={13} />
                {isCancelingThis
                  ? t("appointments.canceling", "Canceling...")
                  : t("appointments.confirmCancel", "Confirm Cancel")}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onOpenReschedule(item, service)}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1 text-[11px] font-bold text-sky-800 transition hover:border-sky-300 hover:bg-sky-100"
              >
                <CalendarClock size={13} />
                {t("appointments.rescheduleBooking", "Reschedule")}
              </button>
              <button
                type="button"
                onClick={() => onSetConfirmCancelId(itemId)}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-bold text-rose-700 transition hover:border-rose-300 hover:bg-rose-100"
              >
                <XCircle size={13} />
                {t("appointments.cancelBooking", "Cancel")}
              </button>
            </>
          )}
        </div>
      )}
    </article>
  );
}

export default function AppointmentPage() {
  const { t, lang } = useI18n();
  const notify = useNotifications();
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [appointments, setAppointments] = useState([]);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [paymentNotice, setPaymentNotice] = useState(null);
  const [verifyingId, setVerifyingId] = useState("");
  const [cancelingId, setCancelingId] = useState("");
  const [confirmCancelId, setConfirmCancelId] = useState("");
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const handledRedirectRef = useRef("");

  const loadAppointments = useCallback(async () => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      setAppointments([]);
      setServices([]);
      setLoading(false);
      setError("");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const token = await getToken();
      if (!token) {
        throw new Error("appointments.authError");
      }
      const headers = { Authorization: `Bearer ${token}` };
      const [appointmentsResponse, servicesResponse] = await Promise.all([
        fetch(`${API_BASE}/api/appointments/me`, { headers }),
        fetch(`${API_BASE}/api/service-appointments/me`, { headers }),
      ]);
      const [appointmentPayload, servicePayload] = await Promise.all([
        appointmentsResponse.json().catch(() => []),
        servicesResponse.json().catch(() => []),
      ]);
      if (!appointmentsResponse.ok) throw new Error("appointments.loadError");
      setAppointments(getList(appointmentPayload));
      setServices(servicesResponse.ok ? getList(servicePayload) : []);
    } catch (requestError) {
      setError(requestError.message || "appointments.loadError");
      setAppointments([]);
      setServices([]);
    } finally {
      setLoading(false);
    }
  }, [getToken, isLoaded, isSignedIn]);

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments]);

  const confirmOnlinePayment = useCallback(
    async ({ isService, txRef, sessionId, appointmentId }) => {
      const token = await getToken();
      if (!token) {
        throw new Error(t("appointments.authError"));
      }
      const endpoint = isService
        ? `${API_BASE}/api/service-appointments/confirm-payment`
        : `${API_BASE}/api/appointments/confirm-payment`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...(txRef ? { tx_ref: txRef } : {}),
          ...(sessionId ? { session_id: sessionId } : {}),
          ...(appointmentId ? { appointmentId } : {}),
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(payload?.message || t("appointments.paymentPending"));
      }
      return payload;
    },
    [getToken, t],
  );

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    const params = new URLSearchParams(location.search);
    const txRef = params.get("tx_ref") || params.get("trx_ref") || params.get("txRef") || "";
    const sessionId = params.get("session_id") || params.get("sessionId") || "";
    const isCancelRoute =
      location.pathname === "/appointment/cancel" ||
      location.pathname === "/service-appointment/cancel";
    const isSuccessRoute =
      location.pathname === "/appointment/success" ||
      location.pathname === "/service-appointment/success";

    if (!isCancelRoute && !isSuccessRoute && !txRef && !sessionId) return;

    const redirectKey = `${location.pathname}:${location.search}`;
    if (handledRedirectRef.current === redirectKey) return;
    handledRedirectRef.current = redirectKey;

    if (isCancelRoute) {
      setPaymentNotice({
        tone: "warning",
        message: t("appointments.paymentCanceled"),
      });
      navigate("/appointments", { replace: true });
      return;
    }

    if (!txRef && !sessionId) {
      navigate("/appointments", { replace: true });
      return;
    }

    const isService = location.pathname.startsWith("/service-appointment");
    let active = true;
    setPaymentNotice({
      tone: "info",
      message: t("appointments.paymentVerifying"),
    });

    confirmOnlinePayment({ isService, txRef, sessionId })
      .then(async () => {
        if (!active) return;
        setPaymentNotice({
          tone: "success",
          message: t("appointments.paymentConfirmed"),
        });
        await loadAppointments();
        if (active) navigate("/appointments", { replace: true });
      })
      .catch((verifyErr) => {
        if (!active) return;
        setPaymentNotice({
          tone: "warning",
          message: verifyErr.message || t("appointments.paymentPending"),
        });
        navigate("/appointments", { replace: true });
      });

    return () => {
      active = false;
    };
  }, [confirmOnlinePayment, isLoaded, isSignedIn, loadAppointments, location.pathname, location.search, navigate, t]);

  async function handleVerifyCardPayment(item, isService) {
    const itemId = item._id || item.id;
    setVerifyingId(itemId);
    setPaymentNotice({
      tone: "info",
      message: t("appointments.paymentVerifying"),
    });
    try {
      await confirmOnlinePayment({
        isService,
        txRef: item.payment?.txRef || "",
        sessionId: item.sessionId || item.payment?.sessionId || "",
        appointmentId: itemId,
      });
      setPaymentNotice({
        tone: "success",
        message: t("appointments.paymentConfirmed"),
      });
      notify.success(t("appointments.paymentConfirmed"));
      await loadAppointments();
    } catch (verifyErr) {
      const msg = verifyErr.message || t("appointments.paymentPending");
      setPaymentNotice({
        tone: "warning",
        message: msg,
      });
      notify.warning(msg);
    } finally {
      setVerifyingId("");
    }
  }

  async function handleCancelBooking(item, isService) {
    const itemId = item._id || item.id;
    setCancelingId(itemId);
    try {
      const token = await getToken();
      if (!token) throw new Error(t("appointments.authError"));
      const endpoint = isService
        ? `${API_BASE}/api/service-appointments/me/${itemId}/cancel`
        : `${API_BASE}/api/appointments/me/${itemId}/cancel`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(payload?.message || t("common.requestFailed"));
      }
      setConfirmCancelId("");
      const cancelMsg = t("appointments.cancelSuccess", "Appointment canceled successfully.");
      setPaymentNotice({
        tone: "success",
        message: cancelMsg,
      });
      notify.warning(cancelMsg, "Appointment Canceled");
      await loadAppointments();
    } catch (cancelErr) {
      const errMsg = cancelErr.message || t("common.requestFailed");
      setPaymentNotice({
        tone: "warning",
        message: errMsg,
      });
      notify.error(errMsg);
    } finally {
      setCancelingId("");
    }
  }

  return (
    <main className="appointments-page relative min-h-[calc(100vh-72px)] overflow-hidden bg-[linear-gradient(135deg,#edf9f5_0%,#f8fbfd_52%,#edf5fb_100%)] px-4 py-10 sm:px-6 sm:py-14">
      <div aria-hidden="true" className="pointer-events-none absolute -right-28 top-0 h-80 w-80 rounded-full bg-emerald-200/30 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-[28rem] h-72 w-72 rounded-full bg-cyan-200/25 blur-3xl" />
      <div className="appointments-content relative mx-auto max-w-[1120px]">
        {isSignedIn && (
          <button
            className="mb-5 ml-auto flex min-h-10 items-center gap-2 rounded-xl border border-emerald-100 bg-white/90 px-4 text-[12px] font-bold text-emerald-800 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            onClick={loadAppointments}
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> {t("common.refresh")}
          </button>
        )}
        {paymentNotice && (
          <div
            role="status"
            className={`mb-5 flex items-center gap-3 rounded-2xl border px-5 py-4 text-sm font-medium shadow-sm ${paymentNotice.tone === "success"
                ? "border-emerald-200 bg-emerald-50/95 text-emerald-800"
                : paymentNotice.tone === "warning"
                  ? "border-amber-200 bg-amber-50/95 text-amber-800"
                  : "border-sky-200 bg-sky-50/95 text-sky-800"
              }`}
          >
            {paymentNotice.tone === "success" ? (
              <CheckCircle2 size={18} className="shrink-0" />
            ) : (
              <AlertCircle size={18} className="shrink-0" />
            )}
            <span>{paymentNotice.message}</span>
          </div>
        )}
        {error && (
          <p role="alert" className="mb-5 rounded-2xl border border-rose-200 bg-white/90 px-5 py-4 text-sm font-medium text-rose-700 shadow-sm">
            {t(error)}
          </p>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-2">
          <section className="appointment-section rounded-[24px] border border-slate-200/70 bg-white/80 p-5 shadow-[0_14px_40px_rgba(15,23,42,.06)] backdrop-blur sm:p-6">
            <header className="mb-5 flex items-center gap-3 border-b border-slate-100 pb-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                <CalendarCheck2 size={21} />
              </span>
              <h1 className="text-[20px] font-bold leading-tight text-[#075c54] sm:text-[22px]">
                {t("appointments.doctorTitle")}
              </h1>
            </header>
            {!isLoaded && <p role="status" className="rounded-xl bg-slate-50 px-4 py-5 text-sm font-medium text-slate-600">{t("common.loading")}</p>}
            {isLoaded && !isSignedIn && <p className="rounded-xl bg-emerald-50/70 px-4 py-5 text-sm leading-relaxed text-slate-700">{t("appointments.signInDoctors")}</p>}
            {isLoaded && isSignedIn && loading && <p role="status" className="rounded-xl bg-slate-50 px-4 py-5 text-sm font-medium text-slate-600">{t("common.loading")}</p>}
            {isLoaded && isSignedIn && !loading && !error && !appointments.length && <p className="rounded-xl bg-slate-50 px-4 py-5 text-sm leading-relaxed text-slate-600">{t("appointments.noDoctorBookings")}</p>}
            {!!appointments.length && (
              <div className="grid gap-4">
                {appointments.map((item) => (
                  <AppointmentCard
                    key={item._id || item.id}
                    item={item}
                    t={t}
                    lang={lang}
                    verifyingId={verifyingId}
                    cancelingId={cancelingId}
                    confirmCancelId={confirmCancelId}
                    onSetConfirmCancelId={setConfirmCancelId}
                    onVerifyPayment={handleVerifyCardPayment}
                    onCancelBooking={handleCancelBooking}
                    onOpenReschedule={(selected, isSvc) =>
                      setRescheduleTarget({ item: selected, service: isSvc })
                    }
                  />
                ))}
              </div>
            )}
          </section>

          <section className="appointment-section rounded-[24px] border border-slate-200/70 bg-white/80 p-5 shadow-[0_14px_40px_rgba(15,23,42,.06)] backdrop-blur sm:p-6">
            <header className="mb-5 flex items-center gap-3 border-b border-slate-100 pb-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-sky-700">
                <FlaskConical size={21} />
              </span>
              <h2 className="text-[20px] font-bold leading-tight text-[#075c54] sm:text-[22px]">
                {t("appointments.servicesTitle")}
              </h2>
            </header>
            {!isLoaded && <p role="status" className="rounded-xl bg-slate-50 px-4 py-5 text-sm font-medium text-slate-600">{t("common.loading")}</p>}
            {isLoaded && !isSignedIn && <p className="rounded-xl bg-sky-50/70 px-4 py-5 text-sm leading-relaxed text-slate-700">{t("appointments.signInServices")}</p>}
            {isLoaded && isSignedIn && loading && <p role="status" className="rounded-xl bg-slate-50 px-4 py-5 text-sm font-medium text-slate-600">{t("common.loading")}</p>}
            {isLoaded && isSignedIn && !loading && !error && !services.length && <p className="rounded-xl bg-slate-50 px-4 py-5 text-sm leading-relaxed text-slate-600">{t("appointments.noServiceBookings")}</p>}
            {!!services.length && (
              <div className="grid gap-4">
                {services.map((item) => (
                  <AppointmentCard
                    key={item._id || item.id}
                    item={item}
                    t={t}
                    lang={lang}
                    service
                    verifyingId={verifyingId}
                    cancelingId={cancelingId}
                    confirmCancelId={confirmCancelId}
                    onSetConfirmCancelId={setConfirmCancelId}
                    onVerifyPayment={handleVerifyCardPayment}
                    onCancelBooking={handleCancelBooking}
                    onOpenReschedule={(selected, isSvc) =>
                      setRescheduleTarget({ item: selected, service: isSvc })
                    }
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {rescheduleTarget && (
        <RescheduleModal
          target={rescheduleTarget}
          onClose={() => setRescheduleTarget(null)}
          getToken={getToken}
          t={t}
          lang={lang}
          onSuccess={async () => {
            setRescheduleTarget(null);
            const msg = t("appointments.rescheduleSuccess", "Appointment rescheduled successfully.");
            setPaymentNotice({
              tone: "success",
              message: msg,
            });
            notify.info(msg, "Appointment Rescheduled");
            await loadAppointments();
          }}
        />
      )}
    </main>
  );
}
