import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Banknote,
  Calendar,
  CheckCircle,
  Clock,
  Phone,
  RefreshCw,
  Search,
  User,
} from "lucide-react";
import { API_BASE, adminFetch } from "../../config";
import { useI18n } from "../../i18n";

function parseTime(value) {
  const match = String(value || "").match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return { hour: 12, minute: 0, ampm: "AM" };
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const ampm = (match[3] || (hour >= 12 ? "PM" : "AM")).toUpperCase();
  if (!match[3]) hour = hour % 12 || 12;
  return { hour, minute, ampm };
}

function formatTime(appointment) {
  return `${String(appointment.hour).padStart(2, "0")}:${String(
    appointment.minute,
  ).padStart(2, "0")} ${appointment.ampm}`;
}

function formatDate(value, locale) {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(locale, {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}

function normalizeAppointment(item) {
  const parsed = parseTime(
    item.time ||
      item.slot?.time ||
      item.rescheduledTo?.time ||
      (item.hour !== undefined
        ? `${item.hour}:${item.minute || 0} ${item.ampm || "AM"}`
        : ""),
  );
  return {
    id: item._id || item.id,
    patientName: item.patientName || item.name || "Unknown",
    gender: item.gender || "",
    age: item.age || "",
    mobile: item.mobile || item.phone || "",
    serviceName: item.serviceName || item.service || item.raw?.serviceName || "",
    fees: item.fees ?? item.fee ?? item.payment?.amount ?? 0,
    date: item.date || item.slot?.date || item.rescheduledTo?.date || "",
    ...parsed,
    status: item.status || item.payment?.status || "Pending",
  };
}

function statusStyles(status) {
  const styles = {
    Confirmed: "bg-emerald-100 text-emerald-800",
    Pending: "bg-amber-100 text-amber-800",
    Rescheduled: "bg-indigo-100 text-indigo-800",
    Completed: "bg-sky-100 text-sky-800",
    Canceled: "bg-rose-100 text-rose-800",
  };
  return styles[status] || "bg-slate-100 text-slate-700";
}

export default function ServiceAppointmentsPage() {
  const { t, lang } = useI18n();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [editing, setEditing] = useState(null);
  const [toasts, setToasts] = useState([]);

  function notify(message) {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current, { id, message }]);
    window.setTimeout(
      () => setToasts((current) => current.filter((toast) => toast.id !== id)),
      3000,
    );
  }

  const fetchAppointments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await adminFetch(
        `${API_BASE}/api/service-appointments?limit=500`,
      );
      if (!response.ok) {
        throw new Error("Failed to load appointments");
      }
      const body = await response.json();
      const records = Array.isArray(body)
        ? body
        : body.appointments || body.items || body.data || [];
      setAppointments(records.map(normalizeAppointment));
    } catch {
      setError("Failed to load appointments");
      setAppointments([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  async function updateAppointment(id, payload, successMessage) {
    try {
      const response = await adminFetch(
        `${API_BASE}/api/service-appointments/${id}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error("Failed to update appointment");
      }
      const body = await response.json().catch(() => ({}));
      const updated = body.data || body.appointment || body;
      setAppointments((current) =>
        current.map((item) =>
          item.id === id
            ? normalizeAppointment({ ...item, ...updated, _id: id })
            : item,
        ),
      );
      notify(successMessage);
    } catch {
      setError("Failed to update appointment");
      await fetchAppointments();
    }
  }

  async function cancelAppointment(appointment) {
    if (
      appointment.status === "Completed" ||
      appointment.status === "Canceled"
    ) {
      return;
    }
    if (!window.confirm(`${t("Cancel confirmation")}\n${appointment.patientName}`)) {
      return;
    }
    try {
      const response = await adminFetch(
        `${API_BASE}/api/service-appointments/${appointment.id}/cancel`,
        { method: "POST", headers: { "Content-Type": "application/json" } },
      );
      if (!response.ok) {
        throw new Error("Failed to cancel appointment");
      }
      const body = await response.json().catch(() => ({}));
      const updated = body.appointment || body.data || {};
      setAppointments((current) =>
        current.map((item) =>
          item.id === appointment.id
            ? { ...item, status: updated.status || "Canceled" }
            : item,
        ),
      );
      notify("Appointment canceled");
    } catch {
      setError("Failed to cancel appointment");
    }
  }

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return appointments
      .filter((appointment) =>
        statusFilter ? appointment.status === statusFilter : true,
      )
      .filter(
        (appointment) =>
          !query ||
          appointment.patientName.toLowerCase().includes(query) ||
          appointment.serviceName.toLowerCase().includes(query),
      )
      .sort(
        (a, b) =>
          new Date(`${b.date}T${b.hour}:${b.minute}`).getTime() -
          new Date(`${a.date}T${a.hour}:${a.minute}`).getTime(),
      );
  }, [appointments, search, statusFilter]);

  function startReschedule(appointment) {
    const date = appointment.date || new Date().toISOString().slice(0, 10);
    let hour = appointment.hour % 12;
    if (appointment.ampm === "PM") hour += 12;
    setEditing({
      id: appointment.id,
      date,
      time: `${String(hour).padStart(2, "0")}:${String(
        appointment.minute,
      ).padStart(2, "0")}`,
    });
  }

  async function saveReschedule() {
    if (!editing?.date || !editing.time) return;
    const [hour24, minute] = editing.time.split(":").map(Number);
    const time = `${String(hour24 % 12 || 12).padStart(2, "0")}:${String(
      minute,
    ).padStart(2, "0")} ${hour24 >= 12 ? "PM" : "AM"}`;
    await updateAppointment(
      editing.id,
      { rescheduledTo: { date: editing.date, time }, status: "Rescheduled" },
      "Appointment rescheduled",
    );
    setEditing(null);
  }

  return (
    <main className="admin-page-shell min-h-[calc(100vh-65px)] bg-[linear-gradient(135deg,#edf8f4_0%,#f8fcfa_54%,#edf4fb_100%)] px-4 py-7 sm:px-6">
      <div className="admin-container mx-auto max-w-[1250px] space-y-6">
        <header className="flex flex-col gap-5 rounded-[26px] border border-emerald-100/80 bg-gradient-to-br from-white via-white to-emerald-50/80 p-5 shadow-[0_14px_38px_rgba(15,23,42,.06)] lg:flex-row lg:items-center lg:justify-between sm:p-7">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-lg shadow-emerald-900/15">
              <Calendar size={25} />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
                {t("Appointments")}
              </h1>
              <p className="mt-1 text-sm font-medium text-slate-600">
                {t("Manage patient bookings — quick search & status controls")}
              </p>
            </div>
          </div>

          <div className="flex w-full flex-col gap-3 lg:w-auto lg:items-end">
            <div className="flex w-full flex-col gap-2.5 sm:flex-row lg:w-auto">
              <label className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
                <span className="sr-only">{t("Search by patient or service")}</span>
                <Search
                  size={16}
                  className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-emerald-700"
                />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t("Search by patient or service")}
                  aria-label={t("Search by patient or service")}
                  className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                />
              </label>
              <label>
                <span className="sr-only">{t("Filter by appointment status")}</span>
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 sm:w-44"
                >
                  <option value="">{t("All")}</option>
                  {["Pending", "Confirmed", "Rescheduled", "Completed", "Canceled"].map(
                    (status) => (
                      <option key={status} value={status}>
                        {t(status)}
                      </option>
                    ),
                  )}
                </select>
              </label>
            </div>

            <div className="flex w-full items-center justify-between gap-3 text-xs font-semibold text-slate-600 sm:w-auto sm:justify-end">
              <span className="rounded-full bg-white px-3 py-1 shadow-2xs">
                {filtered.length}{" "}
                {t(filtered.length === 1 ? "result" : "results")}
              </span>
              <button
                type="button"
                onClick={fetchAppointments}
                disabled={loading}
                className="admin-chip-btn inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3.5 text-xs font-bold text-emerald-800 shadow-2xs transition hover:border-emerald-300 hover:bg-emerald-50 disabled:opacity-50"
              >
                <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
                {t("Refresh")}
              </button>
            </div>
          </div>
        </header>

        {error && (
          <p
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50/90 px-5 py-4 text-sm font-semibold text-rose-800"
          >
            {t(error)}
          </p>
        )}
        {loading && (
          <p
            role="status"
            className="rounded-2xl border border-slate-200/80 bg-white/90 px-5 py-10 text-center text-sm font-medium text-slate-600 shadow-sm"
          >
            {t("Loading appointments...")}
          </p>
        )}

        <div className="grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((appointment) => {
            const terminal =
              appointment.status === "Completed" ||
              appointment.status === "Canceled";
            return (
              <article
                key={appointment.id}
                className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_10px_28px_rgba(15,23,42,.05)] transition duration-200 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-[0_16px_34px_rgba(15,23,42,.09)]"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                      <User size={19} />
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate text-sm font-bold text-slate-900">
                        {appointment.patientName}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {[
                          appointment.gender,
                          appointment.age && `${appointment.age} ${t("yrs")}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${statusStyles(
                      appointment.status,
                    )}`}
                  >
                    {appointment.status === "Confirmed" && (
                      <CheckCircle size={11} className="mr-1 inline" />
                    )}
                    {t(appointment.status)}
                  </span>
                </div>

                <div className="mt-3">
                  <select
                    aria-label={`${t("Update status")} ${appointment.patientName}`}
                    value={appointment.status}
                    disabled={terminal}
                    onChange={(event) =>
                      updateAppointment(
                        appointment.id,
                        { status: event.target.value },
                        "Appointment status updated",
                      )
                    }
                    className="admin-compact-select w-full rounded-xl border border-emerald-200 bg-slate-50/70 px-3 text-xs font-bold text-emerald-900 outline-none transition focus:border-emerald-500 focus:bg-white disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400"
                  >
                    {[
                      "Pending",
                      "Confirmed",
                      "Rescheduled",
                      "Completed",
                      "Canceled",
                    ].map((status) => (
                      <option key={status} value={status}>
                        {t(status)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="mt-4 space-y-2 rounded-xl bg-slate-50/80 p-3 text-xs text-slate-700">
                  <span className="flex items-center gap-2 font-medium">
                    <Phone size={14} className="shrink-0 text-emerald-700" />
                    {appointment.mobile || "—"}
                  </span>
                  <span className="flex items-center gap-2 font-bold text-slate-900">
                    <Banknote size={14} className="shrink-0 text-emerald-700" />
                    {t("Fees")}: ETB {appointment.fees}
                  </span>
                  <span className="flex items-center gap-2 font-semibold">
                    <Calendar size={14} className="shrink-0 text-emerald-700" />
                    {t("Date")}:{" "}
                    {formatDate(
                      appointment.date,
                      lang === "am"
                        ? "am-ET-u-ca-gregory"
                        : lang === "om"
                          ? "om-ET-u-ca-gregory"
                          : "en-GB",
                    ) || "—"}
                  </span>
                  <span className="flex items-center gap-2 font-semibold">
                    <Clock size={14} className="shrink-0 text-emerald-700" />
                    {t("Time")}: {formatTime(appointment)}
                  </span>
                  <p className="truncate border-t border-slate-200/80 pt-2 text-xs">
                    {t("Service")}:{" "}
                    <strong className="text-emerald-900">
                      {appointment.serviceName || "—"}
                    </strong>
                  </p>
                </div>

                {editing?.id === appointment.id && (
                  <div className="mt-3 flex flex-wrap gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-2.5">
                    <input
                      type="date"
                      aria-label={t("Date")}
                      value={editing.date}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(event) =>
                        setEditing({ ...editing, date: event.target.value })
                      }
                      className="admin-compact-input min-w-0 flex-1 rounded-xl border border-emerald-200 bg-white px-2.5 text-xs"
                    />
                    <input
                      type="time"
                      aria-label={t("Time")}
                      value={editing.time}
                      onChange={(event) =>
                        setEditing({ ...editing, time: event.target.value })
                      }
                      className="admin-compact-input rounded-xl border border-emerald-200 bg-white px-2.5 text-xs"
                    />
                    <div className="flex w-full gap-2">
                      <button
                        type="button"
                        onClick={saveReschedule}
                        className="admin-chip-btn flex-1 rounded-xl bg-emerald-700 px-3 text-xs font-bold text-white hover:bg-emerald-800"
                      >
                        {t("Save")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing(null)}
                        className="admin-chip-btn rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        {t("Dismiss")}
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-auto flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    disabled={terminal}
                    onClick={() => startReschedule(appointment)}
                    className="admin-chip-btn flex-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400"
                  >
                    {t("Reschedule")}
                  </button>
                  <button
                    type="button"
                    disabled={terminal}
                    onClick={() => cancelAppointment(appointment)}
                    className="admin-chip-btn flex-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400"
                  >
                    {t("Cancel")}
                  </button>
                </div>
              </article>
            );
          })}
          {!loading && filtered.length === 0 && (
            <p className="col-span-full rounded-2xl border border-slate-200/80 bg-white/95 p-10 text-center text-sm font-medium text-slate-500 shadow-sm">
              {t("No service appointments found.")}
            </p>
          )}
        </div>

        {toasts.length > 0 && (
          <div
            className="fixed bottom-4 right-4 z-50 space-y-2"
            aria-live="polite"
          >
            {toasts.map((toast) => (
              <p
                key={toast.id}
                className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-lg"
              >
                {t(toast.message)}
              </p>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
