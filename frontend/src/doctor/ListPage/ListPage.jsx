import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Banknote,
  CalendarDays,
  Clock3,
  Filter,
  Mail,
  Phone,
  RefreshCw,
  Search,
  UserRound,
} from "lucide-react";
import { API_BASE } from "../../config/api";
import { useI18n } from "../../i18n.jsx";
import DoctorNavbar from "../Navbar/Navbar";
import { useNotifications } from "../../notifications/notificationContext";

function normalizeStatus(status) {
  const value = String(status || "pending").toLowerCase();
  if (value === "complete") return "completed";
  if (value === "canceled") return "cancelled";
  return value;
}

function statusLabel(status, t) {
  const labels = {
    pending: t("status.pending"),
    confirmed: t("status.confirmed"),
    completed: t("status.completed"),
    cancelled: t("status.cancelled"),
    rescheduled: t("status.rescheduled"),
  };
  return labels[normalizeStatus(status)] || status;
}

function statusTone(status) {
  const tones = {
    pending: "border-amber-100 bg-amber-50 text-amber-800",
    confirmed: "border-sky-100 bg-sky-50 text-sky-800",
    completed: "border-emerald-100 bg-emerald-50 text-emerald-800",
    cancelled: "border-rose-100 bg-rose-50 text-rose-700",
    rescheduled: "border-indigo-100 bg-indigo-50 text-indigo-800",
  };
  return tones[normalizeStatus(status)] || tones.pending;
}

export default function ListPage() {
  const { t } = useI18n();
  const { success: notifySuccess, error: notifyError } = useNotifications();
  const { doctorId } = useParams();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const fetchAppointments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = localStorage.getItem("doctorToken_v1");
      const response = await fetch(`${API_BASE}/api/appointments/doctor/${encodeURIComponent(doctorId || "")}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body?.message || `Failed to fetch appointments (${response.status})`);
      const items = body.appointments || body.items || body.data || body;
      setAppointments(Array.isArray(items) ? items : []);
    } catch {
      setError("common.requestFailed");
      setAppointments([]);
    } finally {
      setLoading(false);
    }
  }, [doctorId]);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  const filteredAppointments = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return appointments.filter((appointment) => {
      const matchesStatus = !statusFilter || normalizeStatus(appointment.status) === statusFilter;
      const searchableText = [
        appointment.patientName,
        appointment.patient,
        appointment.email,
        appointment.patientEmail,
        appointment.mobile,
        appointment.phone,
        appointment.date,
        appointment.time,
      ].filter(Boolean).join(" ").toLowerCase();
      return matchesStatus && (!query || searchableText.includes(query));
    });
  }, [appointments, searchTerm, statusFilter]);

  async function updateStatus(appointment, status) {
    try {
      const token = localStorage.getItem("doctorToken_v1");
      const response = await fetch(`${API_BASE}/api/appointments/${appointment._id || appointment.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ status }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body?.message || "Unable to update appointment.");
      notifySuccess(
        `Appointment updated to ${status}.`,
        "Appointment Updated",
      );
      await fetchAppointments();
    } catch (updateErr) {
      setError("common.requestFailed");
      notifyError(updateErr?.message || t("common.requestFailed"));
    }
  }

  return (
    <>
      <DoctorNavbar />
      <main className="doctor-appointments-page min-h-[calc(100vh-72px)] overflow-hidden bg-[linear-gradient(135deg,#edf9f5_0%,#f8fbfd_52%,#edf5fb_100%)] px-4 py-8 sm:px-6 sm:py-12">
      <div className="doctor-appointments-content mx-auto max-w-[1180px]">
        <Link
          to={doctorId ? `/doctor-admin/${encodeURIComponent(doctorId)}` : "/doctor-login"}
          className="mb-6 inline-flex min-h-11 items-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 text-sm font-bold text-emerald-800 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          <ArrowLeft size={17} />
          {t("common.back")}
        </Link>

        <header className="mb-7 flex flex-col gap-5 rounded-[26px] border border-emerald-100/80 bg-gradient-to-br from-white via-white to-emerald-50/80 p-5 shadow-[0_14px_38px_rgba(15,23,42,.06)] sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-lg shadow-emerald-900/15">
              <CalendarDays size={25} />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-700">{t("docDash.portal")}</p>
              <h1 className="mt-1 text-[24px] font-bold leading-tight tracking-tight text-slate-900 sm:text-[30px]">{t("docDash.patientAppointments")}</h1>
            </div>
          </div>
          <button
            type="button"
            onClick={fetchAppointments}
            className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl border border-emerald-200 bg-white px-4 text-sm font-bold text-emerald-800 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 sm:self-auto"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            {t("common.refresh")}
          </button>
        </header>

        {error && (
          <p role="alert" className="mb-5 rounded-2xl border border-rose-200 bg-rose-50/90 px-5 py-4 text-sm font-medium text-rose-800">
            {t(error)}
          </p>
        )}

        <section className="doctor-appointments-toolbar mb-5 flex flex-col gap-3 rounded-2xl border border-slate-200/70 bg-white/90 p-4 shadow-sm sm:flex-row sm:items-center">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">{t("common.search")}</span>
            <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder={t("common.search")}
              className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
            />
          </label>
          <label className="relative flex min-w-0 items-center gap-2 sm:w-56">
            <Filter size={17} className="shrink-0 text-emerald-700" />
            <span className="sr-only">{t("common.status")}</span>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-700 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
            >
              <option value="">{t("appointments.allStatuses")}</option>
              <option value="pending">{t("status.pending")}</option>
              <option value="confirmed">{t("status.confirmed")}</option>
              <option value="completed">{t("status.completed")}</option>
              <option value="cancelled">{t("status.cancelled")}</option>
              <option value="rescheduled">{t("status.rescheduled")}</option>
            </select>
          </label>
          <span className="shrink-0 px-1 text-xs font-semibold text-slate-500 sm:text-right">
            {filteredAppointments.length} {t("dashboard.total")}
          </span>
        </section>

        {loading && (
          <p role="status" className="rounded-2xl border border-slate-200/70 bg-white/85 px-5 py-12 text-center text-sm font-medium text-slate-600 shadow-sm">
            {t("common.loading")}
          </p>
        )}
        {!loading && !error && !filteredAppointments.length && (
          <p className="rounded-2xl border border-slate-200/70 bg-white/85 px-5 py-12 text-center text-sm font-medium text-slate-600 shadow-sm">
            {t("docDash.noAppointments")}
          </p>
        )}

        <div className="grid gap-5 xl:grid-cols-2">
          {filteredAppointments.map((appointment) => {
            const id = appointment._id || appointment.id;
            const status = String(appointment.status || "Pending");
            const normalized = normalizeStatus(status);
            const patient = appointment.patientName || appointment.patient || t("common.patient");
            const email = appointment.email || appointment.patientEmail || "";
            const phone = appointment.mobile || appointment.phone || "";
            const fee = appointment.fees ?? appointment.fee ?? appointment.payment?.amount;
            const isTerminal = normalized === "completed" || normalized === "cancelled";

            return (
              <article key={id} className="doctor-appointment-card rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_10px_28px_rgba(15,23,42,.06)] transition duration-200 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-[0_16px_34px_rgba(15,23,42,.1)]">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                      <UserRound size={21} />
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-bold text-slate-900">{patient}</h2>
                      {(appointment.age || appointment.gender) && (
                        <p className="mt-0.5 text-xs text-slate-500">
                          {appointment.age ? `${t("common.age")}: ${appointment.age}` : ""}
                          {appointment.age && appointment.gender ? " · " : ""}
                          {appointment.gender ? t(`common.${String(appointment.gender).toLowerCase()}`, appointment.gender) : ""}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className={`inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-bold ${statusTone(status)}`}>
                    {statusLabel(status, t)}
                  </span>
                </div>

                {(email || phone) && (
                  <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
                    {email && <span className="inline-flex min-w-0 items-center gap-2"><Mail size={14} className="shrink-0 text-emerald-700" /><span className="break-all">{email}</span></span>}
                    {phone && <span className="inline-flex items-center gap-2"><Phone size={14} className="shrink-0 text-emerald-700" />{phone}</span>}
                  </div>
                )}

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex min-w-0 items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-700">
                    <CalendarDays size={16} className="shrink-0 text-emerald-700" />
                    <span className="break-words">{appointment.date || t("appointments.datePending")}</span>
                  </div>
                  <div className="flex min-w-0 items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-700">
                    <Clock3 size={16} className="shrink-0 text-emerald-700" />
                    <span className="break-words">{appointment.time || t("appointments.timePending")}</span>
                  </div>
                  {fee !== undefined && fee !== null && fee !== "" && (
                    <div className="flex min-w-0 items-center gap-2.5 rounded-xl bg-emerald-50/70 px-3 py-3 text-sm font-bold text-emerald-900 sm:col-span-2">
                      <Banknote size={16} className="shrink-0 text-emerald-700" />
                      ETB {fee}
                    </div>
                  )}
                </div>

                {!isTerminal && (
                  <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => updateStatus(appointment, "Confirmed")}
                      className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-emerald-800 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
                    >
                      {t("docDash.confirm")}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateStatus(appointment, "Canceled")}
                      className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-4 text-sm font-bold text-rose-700 transition hover:border-rose-300 hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"
                    >
                      {t("common.cancel")}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </main>
    </>
  );
}
