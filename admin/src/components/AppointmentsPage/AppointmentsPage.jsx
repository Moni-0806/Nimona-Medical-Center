import { useEffect, useMemo, useState } from "react";
import { Banknote, Calendar, Search, X } from "lucide-react";
import { API_BASE, adminFetch } from "../../config";
import { useI18n } from "../../i18n";
import { useNotifications } from "../../notifications/notificationContext";

function formatDate(value, locale) {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(locale, {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
}

function normalizeAppointment(appointment) {
  return {
    id: appointment._id || appointment.id,
    patientName: appointment.patientName || "",
    age: appointment.age || "",
    gender: appointment.gender || "",
    mobile: appointment.mobile || "",
    doctorName:
      appointment.doctorId?.name || appointment.doctorName || "",
    speciality:
      appointment.doctorId?.specialization ||
      appointment.speciality ||
      appointment.specialization ||
      "General",
    fee:
      typeof appointment.fees === "number"
        ? appointment.fees
        : appointment.fee || 0,
    date: appointment.date || appointment.slot?.date || "",
    time: appointment.time || appointment.slot?.time || "00:00 AM",
    status: appointment.status || appointment.payment?.status || "Pending",
  };
}

export default function AppointmentsPage() {
  const { t, lang } = useI18n();
  const notify = useNotifications();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [filterSpeciality, setFilterSpeciality] = useState("all");
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await adminFetch(`${API_BASE}/api/appointments?limit=200`);
        if (!response.ok) {
          throw new Error("Failed to load appointments");
        }
        const body = await response.json();
        const records = Array.isArray(body)
          ? body
          : body.appointments || body.data || [];
        if (active) setAppointments(records.map(normalizeAppointment));
      } catch {
        if (active) setError("Failed to load appointments");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const specialities = useMemo(
    () => ["all", ...new Set(appointments.map((item) => item.speciality))],
    [appointments],
  );
  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return appointments
      .filter((appointment) => {
        if (
          filterSpeciality !== "all" &&
          appointment.speciality.toLowerCase() !== filterSpeciality.toLowerCase()
        ) {
          return false;
        }
        if (filterDate && appointment.date !== filterDate) return false;
        if (!search) return true;
        return [
          appointment.patientName,
          appointment.doctorName,
          appointment.speciality,
          appointment.mobile,
        ].some((value) => value.toLowerCase().includes(search));
      })
      .sort((a, b) => new Date(`${b.date}T${b.time}`) - new Date(`${a.date}T${a.time}`));
  }, [appointments, filterDate, filterSpeciality, query]);
  const initialCount = 8;
  const displayed = showAll ? filtered : filtered.slice(0, initialCount);

  async function cancelAppointment(appointment) {
    const status = appointment.status.toLowerCase();
    if (status === "completed" || status === "canceled" || status === "cancelled") {
      return;
    }
    if (
      !window.confirm(
        `${t("Cancel confirmation")}\n${appointment.patientName} — ${appointment.doctorName}`,
      )
    ) {
      return;
    }
    setError("");
    try {
      const response = await adminFetch(
        `${API_BASE}/api/appointments/${appointment.id}/cancel`,
        { method: "POST", headers: { "Content-Type": "application/json" } },
      );
      if (!response.ok) {
        throw new Error("Failed to cancel appointment");
      }
      const body = await response.json().catch(() => ({}));
      setAppointments((current) =>
        current.map((item) =>
          item.id === appointment.id
            ? { ...item, status: body.appointment?.status || "Canceled" }
            : item,
        ),
      );
      notify.warning(
        `${appointment.patientName} — ${appointment.doctorName}`,
        t("Appointment Canceled"),
      );
    } catch {
      setError("Failed to cancel appointment");
      notify.error(t("Failed to cancel appointment"));
    }
  }

  return (
    <main className="admin-page-shell min-h-[calc(100vh-65px)] bg-[linear-gradient(135deg,#edf8f4_0%,#f8fcfa_54%,#edf4fb_100%)] px-4 py-7 sm:px-6">
      <div className="admin-container mx-auto max-w-[1200px] space-y-6">
        <header className="flex flex-col gap-5 rounded-[26px] border border-emerald-100/80 bg-gradient-to-br from-white via-white to-emerald-50/80 p-5 shadow-[0_14px_38px_rgba(15,23,42,.06)] sm:p-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-lg shadow-emerald-900/15">
                <Calendar size={25} />
              </span>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
                  {t("Appointments")}
                </h1>
                <p className="mt-1 text-sm font-medium text-slate-600">
                  {t("Manage and search upcoming patient appointments")}
                </p>
              </div>
            </div>
            <span className="inline-flex w-fit items-center gap-2 rounded-xl border border-emerald-200/80 bg-white px-4 py-2 text-xs font-bold text-emerald-800 shadow-2xs">
              <Calendar size={14} className="text-emerald-700" />
              {filtered.length} {t("Appointments")}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(260px,1fr)_auto_auto_auto]">
            <div className="relative min-w-0">
              <Search
                size={16}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-emerald-700"
              />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("Search doctor, patient, specialty or mobile")}
                aria-label={t("Search appointments")}
                className="w-full rounded-xl border border-slate-200 bg-white pl-11 pr-10 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label={t("Clear search text")}
                  className="admin-icon-btn absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <X size={15} />
                </button>
              )}
            </div>
            <input
              type="date"
              value={filterDate}
              onChange={(event) => setFilterDate(event.target.value)}
              aria-label={t("Filter appointments by date")}
              className="rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
            />
            <select
              value={filterSpeciality}
              onChange={(event) => setFilterSpeciality(event.target.value)}
              aria-label={t("Filter appointments by specialty")}
              className="rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
            >
              {specialities.map((speciality) => (
                <option key={speciality} value={speciality}>
                  {speciality === "all" ? t("All specialties") : speciality}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setFilterDate("");
                setFilterSpeciality("all");
              }}
              className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-emerald-700 to-emerald-600 px-5 text-sm font-bold text-white shadow-sm transition hover:from-emerald-800 hover:to-emerald-700"
            >
              {t("Clear")}
            </button>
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

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {displayed.map((appointment) => {
            const status = appointment.status.toLowerCase();
            const disabled =
              status === "completed" ||
              status === "canceled" ||
              status === "cancelled";
            return (
              <article
                key={appointment.id}
                className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_10px_28px_rgba(15,23,42,.05)] transition duration-200 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-[0_16px_34px_rgba(15,23,42,.09)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-bold text-slate-900">
                      {appointment.patientName || t("Patient")}
                    </h2>
                    <p className="mt-1 truncate text-xs font-medium text-slate-500">
                      {appointment.age && `${appointment.age} ${t("yrs")}`}
                      {appointment.age && appointment.gender ? " · " : ""}
                      {appointment.gender}
                      {(appointment.age || appointment.gender) && appointment.mobile
                        ? " · "
                        : ""}
                      {appointment.mobile}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-bold ${
                      status === "completed"
                        ? "border-emerald-100 bg-emerald-50 text-emerald-800"
                        : status === "canceled" || status === "cancelled"
                          ? "border-rose-100 bg-rose-50 text-rose-800"
                          : "border-cyan-100 bg-cyan-50 text-cyan-800"
                    }`}
                  >
                    {t(appointment.status)}
                  </span>
                </div>

                <p className="mt-3 truncate rounded-xl bg-emerald-50/70 px-3 py-2 text-xs font-bold text-emerald-900">
                  {appointment.doctorName || t("Doctor")} · {t(appointment.speciality)}
                </p>

                <div className="mt-3 grid grid-cols-1 gap-2 text-xs">
                  <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                    <span className="font-semibold text-slate-500">{t("Fees")}</span>
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                      <Banknote size={14} className="text-emerald-700" />
                      ETB {Number(appointment.fee || 0).toLocaleString("en-ET")}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 font-semibold text-slate-700">
                    <Calendar size={14} className="shrink-0 text-emerald-700" />
                    <span className="truncate">
                      {formatDate(
                        appointment.date,
                        lang === "am"
                          ? "am-ET-u-ca-gregory"
                          : lang === "om"
                            ? "om-ET-u-ca-gregory"
                            : "en-GB",
                      )}{" "}
                      — {appointment.time}
                    </span>
                  </div>
                </div>

                <div className="mt-auto border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => cancelAppointment(appointment)}
                    disabled={disabled}
                    className="admin-chip-btn w-full rounded-xl border border-rose-200 bg-rose-50/70 px-3 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400"
                  >
                    {disabled ? t(appointment.status) : t("Admin Cancel")}
                  </button>
                </div>
              </article>
            );
          })}

          {!loading && displayed.length === 0 && (
            <p className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center text-sm font-medium text-slate-500 shadow-sm sm:col-span-2 lg:col-span-3 xl:col-span-4">
              {t("No appointments found.")}
            </p>
          )}
        </div>

        {filtered.length > initialCount && (
          <div className="flex justify-center">
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-xl border border-emerald-200 bg-white px-6 text-sm font-bold text-emerald-800 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50"
              onClick={() => setShowAll((value) => !value)}
            >
              {t(showAll ? "Show less" : "Show more")}{" "}
              {!showAll && `(${filtered.length - initialCount})`}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
