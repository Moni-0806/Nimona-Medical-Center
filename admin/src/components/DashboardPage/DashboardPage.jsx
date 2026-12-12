import { createElement, useEffect, useMemo, useState } from "react";
import {
  Banknote,
  CalendarDays,
  CircleCheck,
  CircleX,
  Search,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { API_BASE, adminFetch } from "../../config";
import { useI18n } from "../../i18n";

const safeNumber = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

function normalizeDoctor(doc) {
  const id = doc._id || doc.id || String(Math.random()).slice(2);
  const name =
    doc.name ||
    doc.fullName ||
    `${doc.firstName || ""} ${doc.lastName || ""}`.trim() ||
    "Unknown";
  const specialization =
    doc.specialization ||
    doc.speciality ||
    (Array.isArray(doc.specializations)
      ? doc.specializations.join(", ")
      : "") ||
    "General";
  const fee = safeNumber(
    doc.fee ?? doc.fees ?? doc.consultationFee ?? doc.consultation_fee ?? 0,
    0
  );
  const image =
    doc.imageUrl ||
    doc.image ||
    doc.avatar ||
    `https://i.pravatar.cc/150?u=${id}`;

  const appointments = {
    total: safeNumber(
      doc.appointments?.total ??
        doc.totalAppointments ??
        doc.appointmentsTotal,
      0
    ),
    completed: safeNumber(
      doc.appointments?.completed ??
        doc.completedAppointments ??
        doc.appointmentsCompleted,
      0
    ),
    canceled: safeNumber(
      doc.appointments?.canceled ??
        doc.canceledAppointments ??
        doc.appointmentsCanceled,
      0
    ),
  };

  let earnings = null;
  if (doc.earnings !== undefined && doc.earnings !== null)
    earnings = safeNumber(doc.earnings, 0);
  else if (doc.revenue !== undefined && doc.revenue !== null)
    earnings = safeNumber(doc.revenue, 0);
  else if (appointments.completed && fee)
    earnings = fee * appointments.completed;
  else earnings = 0;

  return {
    id,
    name,
    specialization,
    fee,
    image,
    appointments,
    earnings,
    raw: doc,
  };
}

export default function DashboardPage() {
  const { t } = useI18n();
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function loadDoctors() {
      setLoading(true);
      setError(null);
      try {
        const url = `${API_BASE}/api/doctors?limit=500`;
        const res = await adminFetch(url);
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(
            body?.message || `Failed to fetch doctors (${res.status})`
          );
        }
        const body = await res.json();
        let list = [];
        if (Array.isArray(body)) list = body;
        else if (Array.isArray(body.doctors)) list = body.doctors;
        else if (Array.isArray(body.data)) list = body.data;
        else if (Array.isArray(body.items)) list = body.items;
        else {
          const firstArray = Object.values(body).find((v) => Array.isArray(v));
          if (firstArray) list = firstArray;
        }
        const normalized = list.map((d) => normalizeDoctor(d));
        if (mounted) setDoctors(normalized);
      } catch (err) {
        console.error("Failed to load doctors:", err);
        if (mounted) {
          setError("Failed to load doctors");
          setDoctors([]);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadDoctors();
    return () => {
      mounted = false;
    };
  }, []);

  const totals = useMemo(() => {
    const totalDoctors = doctors.length;
    const totalAppointments = doctors.reduce(
      (sum, doctor) => sum + safeNumber(doctor.appointments?.total, 0),
      0
    );
    const totalEarnings = doctors.reduce(
      (sum, doctor) => sum + safeNumber(doctor.earnings, 0),
      0
    );
    const completed = doctors.reduce(
      (sum, doctor) => sum + safeNumber(doctor.appointments?.completed, 0),
      0
    );
    const canceled = doctors.reduce(
      (sum, doctor) => sum + safeNumber(doctor.appointments?.canceled, 0),
      0
    );
    const totalLoginPatients =
      doctors.reduce(
        (sum, doctor) => sum + safeNumber(doctor.raw?.loginPatientsCount, 0),
        0
      ) || 0;
    return {
      totalDoctors,
      totalAppointments,
      totalEarnings,
      completed,
      canceled,
      totalLoginPatients,
    };
  }, [doctors]);

  const filteredDoctors = useMemo(() => {
    if (!query) return doctors;
    const q = query.trim().toLowerCase();
    const qNum = Number(q);
    return doctors.filter((d) => {
      if (d.name.toLowerCase().includes(q)) return true;
      if ((d.specialization || "").toLowerCase().includes(q)) return true;
      if (d.fee.toString().includes(q)) return true;
      if (!Number.isNaN(qNum) && d.fee <= qNum) return true;
      return false;
    });
  }, [doctors, query]);

  const INITIAL_COUNT = 8;
  const visibleDoctors = showAll
    ? filteredDoctors
    : filteredDoctors.slice(0, INITIAL_COUNT);

  const statistics = [
    {
      label: "Total Doctors",
      value: totals.totalDoctors,
      Icon: Users,
      tone: "border-emerald-100 bg-emerald-50 text-emerald-700",
    },
    {
      label: "Total Registered Users",
      value: totals.totalLoginPatients,
      Icon: UserRound,
      tone: "border-sky-100 bg-sky-50 text-sky-700",
    },
    {
      label: "Total Appointments",
      value: totals.totalAppointments,
      Icon: CalendarDays,
      tone: "border-teal-100 bg-teal-50 text-teal-700",
    },
    {
      label: "Total Earnings",
      value: `ETB ${totals.totalEarnings.toLocaleString("en-ET")}`,
      Icon: Banknote,
      tone: "border-amber-100 bg-amber-50 text-amber-700",
    },
    {
      label: "Completed",
      value: totals.completed,
      Icon: CircleCheck,
      tone: "border-emerald-100 bg-emerald-50 text-emerald-700",
    },
    {
      label: "Canceled",
      value: totals.canceled,
      Icon: CircleX,
      tone: "border-rose-100 bg-rose-50 text-rose-700",
    },
  ];

  return (
    <main className="admin-page-shell min-h-[calc(100vh-65px)] bg-[linear-gradient(135deg,#edf8f4_0%,#f8fcfa_54%,#edf4fb_100%)] px-4 py-7 sm:px-6">
      <div className="admin-container mx-auto max-w-[1200px] space-y-6">
        <header className="flex flex-col gap-4 rounded-[26px] border border-emerald-100/80 bg-gradient-to-br from-white via-white to-emerald-50/80 p-5 shadow-[0_14px_38px_rgba(15,23,42,.06)] sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-lg shadow-emerald-900/15">
              <Users size={26} />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
                {t("Dashboard")}
              </h1>
              <p className="mt-1 text-sm font-medium text-slate-600">
                {t("Overview of doctors and appointments")}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-xl border border-emerald-200/80 bg-white px-4 py-2 text-xs font-bold text-emerald-800 shadow-2xs">
              <Users size={15} className="text-emerald-700" />
              {t("Showing {shown} of {total}")
                .replace("{shown}", String(filteredDoctors.length))
                .replace("{total}", String(doctors.length))}
            </span>
          </div>
        </header>

        <section
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
          aria-label={t("Dashboard statistics")}
        >
          {statistics.map(({ label, value, Icon, tone }) => (
            <article
              key={label}
              className="admin-compact-card group flex items-start justify-between gap-3 rounded-2xl border border-slate-200/80 bg-gradient-to-br from-white to-slate-50/90 p-4 shadow-[0_8px_24px_rgba(15,23,42,.05)] transition duration-200 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-[0_14px_30px_rgba(15,23,42,.08)]"
            >
              <div className="min-w-0">
                <p className="truncate text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">
                  {t(label)}
                </p>
                <p className="mt-2 break-words text-xl font-bold leading-tight tracking-tight text-slate-900 tabular-nums">
                  {value}
                </p>
              </div>
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition-transform group-hover:scale-105 ${tone}`}
              >
                {createElement(Icon, { size: 19, strokeWidth: 2 })}
              </span>
            </article>
          ))}
        </section>

        <section className="admin-compact-card rounded-2xl border border-slate-200/80 bg-white/95 p-4 shadow-sm sm:p-5">
          <label
            className="mb-2.5 block text-xs font-bold uppercase tracking-wider text-slate-600"
            htmlFor="doctor-search"
          >
            {t("Search doctors")}
          </label>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1 sm:max-w-lg">
              <Search
                size={17}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-emerald-700"
              />
              <input
                id="doctor-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("Search name / specialization / fee")}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/80 pl-11 pr-10 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label={t("Clear search")}
                  className="admin-icon-btn absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <X size={15} />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setQuery("")}
              className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-emerald-700 to-emerald-600 px-5 text-sm font-bold text-white shadow-sm transition hover:from-emerald-800 hover:to-emerald-700"
            >
              {t("Clear")}
            </button>
          </div>
        </section>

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
            className="rounded-2xl border border-slate-200/80 bg-white/90 px-5 py-8 text-center text-sm font-medium text-slate-600 shadow-sm"
          >
            {t("Loading doctors...")}
          </p>
        )}

        <section
          className="admin-no-pad overflow-hidden rounded-[24px] border border-slate-200/80 bg-white shadow-[0_12px_32px_rgba(15,23,42,.06)]"
          aria-label={t("Doctors")}
        >
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
            <h2 className="text-lg font-bold text-slate-900">{t("Doctors")}</h2>
            <p className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
              {t("Showing {shown} of {total}")
                .replace("{shown}", String(filteredDoctors.length))
                .replace("{total}", String(doctors.length))}
            </p>
          </header>

          {/* Mobile Card View */}
          <div className="divide-y divide-slate-100 md:hidden">
            {visibleDoctors.map((doctor) => (
              <div key={doctor.id} className="space-y-3 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={doctor.image}
                      alt={doctor.name}
                      className="h-11 w-11 shrink-0 rounded-2xl border border-emerald-100 object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {doctor.name}
                      </p>
                      <p className="truncate text-xs font-medium text-emerald-700">
                        {doctor.specialization}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-xl bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">
                    ETB {doctor.fee.toLocaleString("en-ET")}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center text-xs">
                  <div>
                    <p className="text-slate-500">{t("Appointments")}</p>
                    <p className="mt-0.5 font-bold text-slate-800">
                      {safeNumber(doctor.appointments.total)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">{t("Completed")}</p>
                    <p className="mt-0.5 font-bold text-emerald-700">
                      {safeNumber(doctor.appointments.completed)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">{t("Canceled")}</p>
                    <p className="mt-0.5 font-bold text-rose-700">
                      {safeNumber(doctor.appointments.canceled)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">{t("Total Earnings")}</span>
                  <span className="font-bold text-slate-900">
                    ETB {safeNumber(doctor.earnings).toLocaleString("en-ET")}
                  </span>
                </div>
              </div>
            ))}
            {!loading && !error && visibleDoctors.length === 0 && (
              <p className="px-5 py-10 text-center text-sm text-slate-500">
                {t("No doctors found.")}
              </p>
            )}
          </div>

          {/* Desktop Table View */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[820px] text-left">
              <thead className="border-b border-slate-200/80 bg-slate-50/90">
                <tr>
                  {[
                    "Doctor",
                    "Specialization",
                    "Fee",
                    "Appointments",
                    "Completed",
                    "Canceled",
                    "Total Earnings",
                  ].map((heading, idx) => (
                    <th
                      key={heading}
                      scope="col"
                      className={`px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-600 ${
                        idx >= 3 && idx <= 5
                          ? "text-center"
                          : idx === 6
                            ? "text-right"
                            : ""
                      }`}
                    >
                      {t(heading)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleDoctors.map((doctor) => (
                  <tr
                    key={doctor.id}
                    className="transition-colors hover:bg-emerald-50/40"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <img
                          src={doctor.image}
                          alt={doctor.name}
                          className="h-10 w-10 shrink-0 rounded-2xl border border-emerald-100 object-cover shadow-2xs"
                        />
                        <div className="min-w-0">
                          <p className="max-w-[180px] truncate text-sm font-bold text-slate-900">
                            {doctor.name}
                          </p>
                          <p className="max-w-[180px] truncate text-xs text-slate-400">
                            {t("ID")}: {doctor.id}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-sm font-medium text-slate-700">
                      {doctor.specialization}
                    </td>
                    <td className="px-5 py-3.5 text-sm font-semibold text-slate-800 tabular-nums">
                      ETB {doctor.fee.toLocaleString("en-ET")}
                    </td>
                    <td className="px-5 py-3.5 text-center text-sm font-semibold text-slate-800 tabular-nums">
                      {safeNumber(doctor.appointments.total)}
                    </td>
                    <td className="px-5 py-3.5 text-center tabular-nums">
                      <span className="inline-flex min-w-8 items-center justify-center rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                        {safeNumber(doctor.appointments.completed)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-center tabular-nums">
                      <span className="inline-flex min-w-8 items-center justify-center rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700">
                        {safeNumber(doctor.appointments.canceled)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right text-sm font-bold text-slate-900 tabular-nums">
                      ETB {safeNumber(doctor.earnings).toLocaleString("en-ET")}
                    </td>
                  </tr>
                ))}
                {!loading && !error && visibleDoctors.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-12 text-center text-sm font-medium text-slate-500"
                    >
                      {t("No doctors found.")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {filteredDoctors.length > INITIAL_COUNT && (
            <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-4 text-center">
              <button
                type="button"
                className="inline-flex items-center justify-center rounded-xl border border-emerald-200 bg-white px-5 text-sm font-bold text-emerald-800 shadow-2xs transition hover:border-emerald-300 hover:bg-emerald-50"
                onClick={() => setShowAll((value) => !value)}
              >
                {t(showAll ? "Show less" : "Show all")}
              </button>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}