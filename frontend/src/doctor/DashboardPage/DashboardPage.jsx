import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  CalendarDays,
  CalendarClock,
  CheckCircle,
  Clock3,
  HeartPulse,
  XCircle,
  Users,
  Phone,
  Banknote,
  RefreshCw,
} from "lucide-react";
import DoctorNavbar from "../Navbar/Navbar";
import { API_BASE as CONFIGURED_API_BASE } from "../../config/api";
import { getLocalizedField } from "../../i18nUtils.js";
import { useI18n } from "../../i18n.jsx";
import { useNotifications } from "../../notifications/notificationContext";

const API_BASE = CONFIGURED_API_BASE;

/* Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ helpers Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */

function formatTimeAMPM(time24) {
  if (!time24) return "";
  const [hh, mm] = time24.split(":");
  let h = parseInt(hh, 10);
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${mm} ${ampm}`;
}

function formatDate(dateStr, locale) {
  if (!dateStr) return "";
  const d = new Date(`${dateStr}T00:00:00`);
  return d.toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function backendToFrontendStatus(s) {
  if (!s) return "pending";
  const v = String(s).toLowerCase();
  if (v === "pending") return "pending";
  if (v === "confirmed") return "confirmed";
  if (v === "completed") return "complete";
  if (v === "canceled" || v === "cancelled") return "cancelled";
  if (v === "rescheduled") return "rescheduled";
  return v;
}

function frontendToBackendStatus(fs) {
  if (!fs) return "Pending";
  const v = String(fs).toLowerCase();
  if (v === "pending") return "Pending";
  if (v === "confirmed") return "Confirmed";
  if (v === "complete") return "Completed";
  if (v === "cancelled") return "Canceled";
  if (v === "rescheduled") return "Rescheduled";
  return fs;
}

function to24Hour(timeStr) {
  if (!timeStr) return "00:00";
  const m = timeStr.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) return timeStr;
  let hh = Number(m[1]);
  const mm = m[2];
  const ampm = m[3];
  if (!ampm) return `${String(hh).padStart(2, "0")}:${mm}`;
  const up = ampm.toUpperCase();
  if (up === "AM") { if (hh === 12) hh = 0; }
  else { if (hh !== 12) hh += 12; }
  return `${String(hh).padStart(2, "0")}:${mm}`;
}

function to12HourFrom24(hhmm) {
  if (!hhmm) return "12:00 AM";
  const [hh, mm] = hhmm.split(":").map(Number);
  const ampm = hh >= 12 ? "PM" : "AM";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${String(h12)}:${String(mm).padStart(2, "0")} ${ampm}`;
}

function normalizeAppointment(a, t, lang) {
  if (!a) return null;
  const id = a._id || a.id || String(Math.random()).slice(2);
  const patient = a.patientName || a.patient || a.name || t("common.unknown");
  const age = a.age ?? a.patientAge ?? "";
  const gender = a.gender || "";
  const doctorName =
    getLocalizedField(a.doctorId, "name", lang, t) ||
    getLocalizedField(a, "doctorName", lang, t) ||
    a.doctor || t("common.doctor");
  const doctorImage =
    (a.doctorId && typeof a.doctorId === "object" && a.doctorId.imageUrl) ||
    a.doctorImage || a.doctorImageUrl || "";
  const speciality =
    getLocalizedField(a.doctorId, "specialization", lang, t) ||
    getLocalizedField(a.doctorId, "speciality", lang, t) ||
    getLocalizedField(a, "speciality", lang, t) ||
    getLocalizedField(a, "specialization", lang, t);
  const mobile = a.mobile || a.phone || "";
  const fee = Number(a.fees ?? a.fee ?? a.payment?.amount ?? 0) || 0;
  const date = a.date || "";
  const rawTime = a.time || "";
  const time24 = to24Hour(rawTime);
  const status = backendToFrontendStatus(
    a.status || (a.payment && a.payment.status) || "Pending"
  );
  return { id, patient, age, gender, doctorName, doctorImage, speciality, mobile, date, time: time24, fee, status, raw: a };
}

function parseDateTime(date, time) {
  return new Date(`${date}T${time}:00`);
}

/* Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ main component Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */

export default function DashboardPage({ apiBase }) {
  const { t, lang } = useI18n();
  const notify = useNotifications();
  const params = useParams();
  const doctorId = params.doctorId || params.id;
  const API = apiBase || API_BASE;

  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [doctorInfo, setDoctorInfo] = useState(null);

  /* Fetch doctor profile to get name */
  useEffect(() => {
    if (!doctorId) return;
    fetch(`${API}/api/doctors/${doctorId}`)
      .then((r) => r.json())
      .then((body) => setDoctorInfo(body.data || body))
      .catch(() => { });
  }, [API, doctorId]);

  const fetchAppointments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem("doctorToken_v1");
      const res = await fetch(
        `${API}/api/appointments/doctor/${encodeURIComponent(doctorId)}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.message || `Failed to fetch appointments (${res.status})`);
      }
      const body = await res.json();
      const list = Array.isArray(body.appointments)
        ? body.appointments
        : Array.isArray(body)
          ? body
          : (body.items ?? body.data ?? []);
      setAppointments((Array.isArray(list) ? list : []).map((appointment) => normalizeAppointment(appointment, t, lang)).filter(Boolean));
    } catch {
      setError("common.requestFailed");
      setAppointments([]);
    } finally {
      setLoading(false);
    }
  }, [API, doctorId, lang, t]);

  useEffect(() => { fetchAppointments(); }, [fetchAppointments]);

  const sorted = useMemo(
    () => [...appointments].sort((a, b) => parseDateTime(b.date, b.time) - parseDateTime(a.date, a.time)),
    [appointments]
  );
  const top8 = sorted.slice(0, 8);

  const totalAppointments = appointments.length;
  const completedAppointments = appointments.filter((a) => a.status === "complete").length;
  const cancelledAppointments = appointments.filter((a) => a.status === "cancelled").length;
  const totalEarnings = appointments
    .filter((a) => a.status === "complete")
    .reduce((s, a) => s + (Number(a.fee) || 0), 0);

  async function updateStatusRemote(id, newStatusFrontend) {
    const appt = appointments.find((p) => p.id === id);
    if (!appt) return;
    if (appt.status === "complete" || appt.status === "cancelled") return;
    const backendStatus = frontendToBackendStatus(newStatusFrontend);
    setAppointments((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status: newStatusFrontend } : p))
    );
    try {
      const token = localStorage.getItem("doctorToken_v1");
      const res = await fetch(`${API}/api/appointments/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ status: backendStatus }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.message || `Status update failed (${res.status})`);
      }
      const data = await res.json();
      const updated = data.appointment || data;
      setAppointments((prev) =>
        prev.map((p) => {
          if (p.id !== id) return p;
          const mergedRaw = { ...(p.raw || {}), ...(updated || {}) };
          return normalizeAppointment(mergedRaw, t, lang) || { ...p, status: backendToFrontendStatus(updated.status || backendStatus), raw: mergedRaw };
        })
      );
      notify.success(`Appointment marked as ${backendStatus}.`, "Appointment Updated");
    } catch (err) {
      setAppointments((prev) =>
        prev.map((p) => (p.id === id ? { ...p, status: appt.status } : p))
      );
      setError("common.requestFailed");
      notify.error(err?.message || t("common.requestFailed"));
    }
  }

  async function rescheduleRemote(id, newDate, newTime24) {
    const appt = appointments.find((p) => p.id === id);
    if (!appt) return;
    if (appt.status === "complete" || appt.status === "cancelled") return;
    const time12 = to12HourFrom24(newTime24);
    setAppointments((prev) =>
      prev.map((p) => p.id === id ? { ...p, date: newDate, time: newTime24, status: "rescheduled" } : p)
    );
    try {
      const token = localStorage.getItem("doctorToken_v1");
      const res = await fetch(`${API}/api/appointments/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ date: newDate, time: time12 }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.message || `Reschedule failed (${res.status})`);
      }
      const data = await res.json();
      const updated = data.appointment || data;
      setAppointments((prev) =>
        prev.map((p) => {
          if (p.id !== id) return p;
          const mergedRaw = { ...(p.raw || {}), ...(updated || {}) };
          return normalizeAppointment(mergedRaw, t, lang) || { ...p, date: newDate, time: newTime24, status: "rescheduled", raw: mergedRaw };
        })
      );
      notify.info(`Appointment moved to ${newDate} at ${time12}.`, "Appointment Rescheduled");
    } catch (err) {
      setError("common.requestFailed");
      notify.error(err?.message || t("common.requestFailed"));
      await fetchAppointments();
    }
  }

  /* derive doctor display name */
  const doctorDisplayName =
    getLocalizedField(doctorInfo, "name", lang, t) ||
    appointments[0]?.doctorName ||
    null;

  return (
    <div className="min-h-screen bg-[linear-gradient(135deg,#edf8f4_0%,#f8fcfa_54%,#edf4fb_100%)]">
      <DoctorNavbar />

      <main className="doctor-dashboard px-4 py-8 sm:px-6 sm:py-10">
        <div className="dashboard-content mx-auto max-w-[1180px]">
          <header className="mb-7 flex flex-col gap-5 rounded-[26px] border border-emerald-100/80 bg-gradient-to-br from-white via-white to-emerald-50/80 p-5 shadow-[0_14px_38px_rgba(15,23,42,.06)] sm:flex-row sm:items-center sm:justify-between sm:p-7">
            <div className="flex min-w-0 items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-lg shadow-emerald-900/15">
                <HeartPulse size={27} />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-700">{t("docDash.portal")}</p>
                <h1 className="mt-1 text-[24px] font-bold leading-tight tracking-tight text-slate-900 sm:text-[30px]">{t("docDash.title")}</h1>
                <p className="mt-1 truncate text-sm font-medium text-slate-600">
                  {doctorDisplayName ? `${t("common.doctor")} ${doctorDisplayName}` : t("dashboard.overview")}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 sm:justify-end">
              {!loading && (
                <span className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600">
                  <Users size={16} className="text-emerald-700" />
                  {totalAppointments} {t("dashboard.total")}
                </span>
              )}
              <button
                onClick={fetchAppointments}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 text-sm font-bold text-emerald-800 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              >
                <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
                {t("common.refresh")}
              </button>
            </div>
          </header>

          {error && (
            <p role="alert" className="mb-6 rounded-2xl border border-rose-200 bg-rose-50/90 px-5 py-4 text-sm font-medium text-rose-800">
              {t(error)}
            </p>
          )}

          <div className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title={t("docDash.totalAppointments")}
              value={loading ? "—" : totalAppointments}
              icon={<CalendarDays size={21} />}
              color="emerald"
            />
            <StatCard
              title={t("docDash.totalEarnings")}
              value={loading ? "—" : `ETB ${totalEarnings}`}
              icon={<Banknote size={21} />}
              color="amber"
            />
            <StatCard
              title={t("docDash.completed")}
              value={loading ? "—" : completedAppointments}
              icon={<CheckCircle size={21} />}
              color="teal"
            />
            <StatCard
              title={t("docDash.cancelled")}
              value={loading ? "—" : cancelledAppointments}
              icon={<XCircle size={21} />}
              color="rose"
            />
          </div>

          <section className="dashboard-appointments-panel rounded-[26px] border border-slate-200/70 bg-white/95 p-5 shadow-[0_14px_40px_rgba(15,23,42,.06)] sm:p-7">
            <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                  <CalendarDays size={21} />
                </span>
                <h2 className="text-[19px] font-bold text-slate-900 sm:text-[21px]">{t("dashboard.latestAppointments")}</h2>
              </div>
              <div className="inline-flex items-center gap-2 rounded-full bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600">
                <Users size={14} className="text-emerald-700" />
                <span>{totalAppointments} {t("dashboard.total")}</span>
              </div>
            </header>

            {loading && (
              <p role="status" className="rounded-2xl bg-slate-50 px-5 py-10 text-center text-sm font-medium text-slate-500">{t("dashboard.loadingAppointments")}</p>
            )}

            {!loading && top8.length === 0 && (
              <p className="rounded-2xl bg-slate-50 px-5 py-10 text-center text-sm font-medium text-slate-500">{t("dashboard.noAppointments")}</p>
            )}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {top8.map((a) => (
                <AppointmentCard
                  key={a.id}
                  appointment={a}
                  onStatusChange={(s) => updateStatusRemote(a.id, s)}
                  onReschedule={(d, t) => rescheduleRemote(a.id, d, t)}
                />
              ))}
            </div>

            <div className="mt-6 flex justify-center border-t border-slate-100 pt-5">
              <Link
                to={doctorId ? `/doctor-admin/${doctorId}/appointments` : "/appointments"}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-7 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
              >
                {t("dashboard.showMore")}
                <CalendarDays size={16} />
              </Link>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

/* Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ StatCard Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */

const colorMap = {
  emerald: {
    icon: "bg-emerald-50 text-emerald-600 border-emerald-100",
    ring: "border-emerald-100",
  },
  amber: {
    icon: "bg-amber-50 text-amber-500 border-amber-100",
    ring: "border-amber-100",
  },
  teal: {
    icon: "bg-teal-50 text-teal-600 border-teal-100",
    ring: "border-teal-100",
  },
  rose: {
    icon: "bg-rose-50 text-rose-500 border-rose-100",
    ring: "border-rose-100",
  },
};

function StatCard({ title, value, icon, color = "emerald" }) {
  const c = colorMap[color] || colorMap.emerald;
  return (
    <div className={`dashboard-stat-card group flex items-start justify-between gap-4 rounded-2xl border bg-gradient-to-br from-white to-slate-50 p-5 shadow-[0_8px_24px_rgba(15,23,42,.05)] transition hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(15,23,42,.08)] ${c.ring}`}>
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">{title}</p>
        <p className="mt-2 break-words text-[26px] font-bold leading-none tracking-tight text-slate-900">{value}</p>
      </div>
      <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border transition-transform group-hover:scale-105 ${c.icon}`}>
        {icon}
      </div>
    </div>
  );
}

/* Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ AppointmentCard Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */

function AppointmentCard({ appointment: a, onStatusChange, onReschedule }) {
  const { t, lang } = useI18n();
  const dateLocale = lang === "am" ? "am-ET" : lang === "om" ? "om-ET" : "en-ET";
  return (
    <article className="dashboard-appointment-card group rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,.05)] transition duration-200 hover:border-emerald-200 hover:shadow-[0_14px_30px_rgba(15,23,42,.09)]">
      <div className="flex gap-3">
        <div className="h-14 w-14 flex-shrink-0 overflow-hidden rounded-2xl bg-emerald-100 ring-1 ring-emerald-100">
          {a.doctorImage ? (
            <img
              src={a.doctorImage}
              alt={a.doctorName}
              className="h-full w-full object-cover"
              onError={(e) => (e.currentTarget.style.display = "none")}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xl font-bold text-emerald-700">
              {(a.doctorName || "D").charAt(0)}
            </div>
          )}
        </div>

        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-slate-900">{a.patient}</p>
          {(a.age || a.gender) && (
            <p className="mt-0.5 text-xs text-slate-500">
              {a.age ? `${t("common.age")}: ${a.age}` : ""}{a.age && a.gender ? " · " : ""}{a.gender ? t(`common.${String(a.gender).toLowerCase()}`, a.gender) : ""}
            </p>
          )}
          <p className="mt-1 truncate text-xs font-semibold text-emerald-800">{a.doctorName}</p>
          {a.speciality && (
            <p className="truncate text-[11px] text-slate-500">{a.speciality}</p>
          )}
          {a.mobile && (
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Phone size={12} className="text-emerald-700" />
              {a.mobile}
            </p>
          )}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="flex min-w-0 items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700">
          <CalendarDays size={14} className="shrink-0 text-emerald-700" />
          <span className="truncate">{formatDate(a.date, dateLocale)}</span>
        </div>
        <div className="flex min-w-0 items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700">
          <Clock3 size={14} className="shrink-0 text-emerald-700" />
          <span className="truncate">{formatTimeAMPM(a.time)}</span>
        </div>
        <div className="col-span-2 flex items-center gap-2 rounded-xl bg-emerald-50/70 px-3 py-2.5 text-xs font-bold text-emerald-900">
          <Banknote size={14} className="shrink-0 text-emerald-700" />
          ETB {a.fee}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
        <StatusBadge status={a.status} />
        <StatusSelect appointment={a} onChange={onStatusChange} />
      </div>

      <div className="mt-3">
        <RescheduleButton appointment={a} onReschedule={onReschedule} />
      </div>
    </article>
  );
}

/* Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ StatusBadge Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */

function StatusBadge({ status }) {
  const { t } = useI18n();
  const base = "inline-flex items-center rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wide";
  if (status === "complete") return <span className={`${base} border-emerald-100 bg-emerald-50 text-emerald-800`}>{t("status.completed")}</span>;
  if (status === "cancelled") return <span className={`${base} border-rose-100 bg-rose-50 text-rose-700`}>{t("status.cancelled")}</span>;
  if (status === "confirmed") return <span className={`${base} border-sky-100 bg-sky-50 text-sky-800`}>{t("status.confirmed")}</span>;
  if (status === "rescheduled") return <span className={`${base} border-blue-100 bg-blue-50 text-blue-800`}>{t("status.rescheduled")}</span>;
  return <span className={`${base} border-amber-100 bg-amber-50 text-amber-800`}>{t("status.pending")}</span>;
}

/* Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ StatusSelect Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */

function StatusSelect({ appointment, onChange }) {
  const { t } = useI18n();
  const terminal = appointment.status === "complete" || appointment.status === "cancelled";

  const options =
    appointment.status === "rescheduled"
      ? [
        { value: "rescheduled", label: t("status.rescheduled"), disabled: true },
        { value: "complete", label: t("status.completed") },
        { value: "cancelled", label: t("status.cancelled") },
      ]
      : [
        { value: "pending", label: t("status.pending") },
        { value: "confirmed", label: t("status.confirmed") },
        { value: "complete", label: t("status.completed") },
        { value: "cancelled", label: t("status.cancelled") },
      ];

  return (
    <select
      value={appointment.status}
      onChange={(e) => onChange(e.target.value)}
      disabled={terminal}
      className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value} disabled={opt.disabled}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

/* Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ RescheduleButton Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */

function RescheduleButton({ appointment, onReschedule }) {
  const { t } = useI18n();
  const terminal = appointment.status === "complete" || appointment.status === "cancelled";
  const [editing, setEditing] = useState(false);
  const minDate = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }, []);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");

  useEffect(() => {
    const raw = appointment.date ? String(appointment.date).slice(0, 10) : "";
    setDate(raw && raw >= minDate ? raw : minDate);
    setTime(appointment.time || "09:00");
  }, [appointment.date, appointment.time, minDate]);

  function save() {
    if (!date || !time) return;
    if (date < minDate) { setDate(minDate); return; }
    onReschedule(date, time);
    setEditing(false);
  }

  if (terminal) return null;

  return !editing ? (
    <button
      onClick={() => setEditing(true)}
      className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 shadow-sm transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
    >
      <CalendarClock size={15} />
      {t("dashboard.reschedule")}
    </button>
  ) : (
    <div className="flex flex-wrap items-center gap-2">
      <input
        type="date"
        value={date}
        min={minDate}
        onChange={(e) => setDate(e.target.value)}
        className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
      />
      <input
        type="time"
        value={time}
        onChange={(e) => setTime(e.target.value)}
        className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
      />
      <button onClick={save} className="min-h-10 rounded-xl bg-emerald-800 px-4 text-xs font-bold text-white transition hover:bg-emerald-900">{t("common.save")}</button>
      <button
        onClick={() => setEditing(false)}
        className="min-h-10 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
      >
        {t("common.cancel")}
      </button>
    </div>
  );
}
