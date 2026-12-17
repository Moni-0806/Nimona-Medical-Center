import { useEffect, useMemo, useState } from "react";
import {
  Banknote,
  ChevronDown,
  ChevronUp,
  CircleUserRound,
  Search,
  Star,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { API_BASE, adminFetch } from "../../config";
import { useI18n } from "../../i18n";
import { useNotifications } from "../../notifications/notificationContext";

export default function ListPage() {
  const { t, lang } = useI18n();
  const notify = useNotifications();
  const [doctors, setDoctors] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [query, setQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [showAll, setShowAll] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadDoctors() {
      try {
        const response = await adminFetch(`${API_BASE}/api/doctors`);
        if (!response.ok) {
          throw new Error("Failed to load doctors");
        }
        const body = await response.json();
        const records = Array.isArray(body)
          ? body
          : body.data || body.doctors || [];
        if (active) setDoctors(records);
      } catch {
        if (active) setError("Failed to load doctors");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadDoctors();
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return doctors.filter((doctor) => {
      const available =
        String(doctor.availability || "available").toLowerCase() === "available";
      if (filterStatus === "available" && !available) return false;
      if (filterStatus === "unavailable" && available) return false;
      return (
        !search ||
        (doctor.name || "").toLowerCase().includes(search) ||
        (doctor.specialization || "").toLowerCase().includes(search)
      );
    });
  }, [doctors, filterStatus, query]);

  const initialCount = 6;
  const visibleDoctors = showAll ? filtered : filtered.slice(0, initialCount);

  async function removeDoctor(doctor) {
    if (!window.confirm(`${t("Delete")} ${doctor.name}? ${t("This cannot be undone.")}`)) return;
    const id = doctor._id || doctor.id;
    try {
      const response = await adminFetch(`${API_BASE}/api/doctors/${id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        throw new Error("Failed to delete doctor");
      }
      setDoctors((current) =>
        current.filter((item) => (item._id || item.id) !== id),
      );
      setExpanded(null);
      notify.warning(`${doctor.name} removed from directory.`, t("Doctor Removed"));
    } catch {
      setError("Failed to delete doctor");
      notify.error(t("Failed to delete doctor"));
    }
  }

  return (
    <main className="admin-page-shell min-h-[calc(100vh-65px)] bg-[linear-gradient(135deg,#edf8f4_0%,#f8fcfa_54%,#edf4fb_100%)] px-4 py-7 sm:px-6">
      <div className="admin-container mx-auto max-w-[1200px] space-y-6">
        <header className="flex flex-col gap-5 rounded-[26px] border border-emerald-100/80 bg-gradient-to-br from-white via-white to-emerald-50/80 p-5 shadow-[0_14px_38px_rgba(15,23,42,.06)] lg:flex-row lg:items-center lg:justify-between sm:p-7">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-lg shadow-emerald-900/15">
              <CircleUserRound size={26} />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
                {t("Find a Doctor")}
              </h1>
              <p className="mt-1 text-sm font-medium text-slate-600">
                {t("Search by name or specialization")}
              </p>
            </div>
          </div>

          <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center lg:w-auto lg:min-w-[440px]">
            <div className="relative min-w-0 flex-1">
              <Search
                size={17}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-emerald-700"
              />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("Search doctors, specialization")}
                aria-label={t("Search doctors, specialization")}
                className="w-full rounded-xl border border-slate-200 bg-white pl-11 pr-10 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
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
              className="inline-flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-emerald-700 to-emerald-600 px-5 text-sm font-bold text-white shadow-sm transition hover:from-emerald-800 hover:to-emerald-700"
            >
              {t("Clear")}
            </button>
          </div>
        </header>

        <div className="admin-compact-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/95 p-4 shadow-sm">
          <div className="flex flex-wrap gap-2">
            {[
              { value: "all", label: "All" },
              { value: "available", label: "Available" },
              { value: "unavailable", label: "Unavailable" },
            ].map((filter) => (
              <button
                key={filter.value}
                type="button"
                onClick={() => setFilterStatus(filter.value)}
                aria-pressed={filterStatus === filter.value}
                className={`admin-chip-btn rounded-xl border px-4 py-1.5 text-xs font-bold transition ${
                  filterStatus === filter.value
                    ? "border-emerald-700 bg-emerald-700 text-white shadow-xs"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50"
                }`}
              >
                {t(filter.label)}
              </button>
            ))}
          </div>
          <span className="text-xs font-bold text-slate-500">
            {filtered.length} {t("Doctors")}
          </span>
        </div>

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
            {t("Loading doctors...")}
          </p>
        )}

        <div className="grid gap-5 md:grid-cols-2">
          {visibleDoctors.map((doctor) => {
            const id = doctor._id || doctor.id;
            const schedule =
              doctor.schedule && typeof doctor.schedule === "object"
                ? doctor.schedule
                : {};
            const available =
              String(doctor.availability || "available").toLowerCase() === "available";
            const expandedDoctor = expanded === id;
            const fee = doctor.fee ?? doctor.fees ?? 0;
            return (
              <article
                key={id}
                className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_10px_28px_rgba(15,23,42,.05)] transition duration-200 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-[0_16px_34px_rgba(15,23,42,.09)]"
              >
                <div className="flex items-start gap-4">
                  <img
                    src={doctor.imageUrl || doctor.image || "https://i.pravatar.cc/100"}
                    alt={doctor.name || t("Doctor")}
                    className="h-16 w-16 shrink-0 rounded-2xl border border-emerald-100 bg-emerald-50 object-cover shadow-2xs"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-base font-bold text-slate-900">
                        {doctor.name || t("Doctor")}
                      </h2>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                          available
                            ? "border-emerald-100 bg-emerald-50 text-emerald-800"
                            : "border-rose-100 bg-rose-50 text-rose-700"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            available ? "bg-emerald-600" : "bg-rose-600"
                          }`}
                        />
                        {t(available ? "Available" : "Unavailable")}
                      </span>
                      <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-amber-100 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                        <Star size={12} className="fill-amber-500 text-amber-500" />
                        {doctor.rating || "Ã¢â‚¬â€"}
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs font-semibold text-emerald-800">
                      {doctor.specialization || t("Medical specialist")}
                      {doctor.experience ? ` · ${doctor.experience} ${t("yrs")}` : ""}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <Users size={14} className="text-emerald-700" />
                        {t("Patients:")} <strong className="text-slate-900">{doctor.patients || 0}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                        <Banknote size={14} className="text-emerald-700" />
                        ETB {Number(fee).toLocaleString("en-ET")}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeDoctor(doctor)}
                        className="admin-chip-btn ml-auto inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 px-3 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
                      >
                        <Trash2 size={13} />
                        {t("Delete")}
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpanded((current) => current === id ? null : id)}
                    aria-label={t(expandedDoctor ? "Collapse doctor details" : "Expand doctor details")}
                    aria-expanded={expandedDoctor}
                    className="admin-icon-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800"
                  >
                    {expandedDoctor ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                  </button>
                </div>

                {expandedDoctor && (
                  <div className="mt-4 grid gap-5 border-t border-slate-100 pt-4 sm:grid-cols-2">
                    <div className="space-y-3">
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          {t("About")}
                        </h3>
                        <p className="mt-1 text-sm leading-relaxed text-slate-700">
                          {doctor.about || t("No description provided.")}
                        </p>
                      </div>
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          {t("Qualifications")}
                        </h3>
                        <p className="mt-1 text-sm font-medium text-slate-700">
                          {doctor.qualifications || t("Not specified")}
                        </p>
                      </div>
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          {t("Schedule")}
                        </h3>
                        <div className="mt-1.5 space-y-1.5">
                          {Object.entries(schedule).map(([date, slots]) => (
                            <div
                              key={date}
                              className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700"
                            >
                              <span className="font-bold text-emerald-900">
                                {new Date(`${date}T00:00:00`).toLocaleDateString(
                                  lang === "am"
                                    ? "am-ET-u-ca-gregory"
                                    : lang === "om"
                                      ? "om-ET-u-ca-gregory"
                                      : "en-GB",
                                  { day: "numeric", month: "short", year: "numeric" },
                                )}
                                :{" "}
                              </span>
                              {(Array.isArray(slots) ? slots : []).join(", ")}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="grid h-fit grid-cols-2 gap-3 text-xs">
                      <div className="rounded-xl bg-slate-50 p-3">
                        <p className="font-semibold text-slate-500">{t("Success:")}</p>
                        <p className="mt-1 text-sm font-bold text-slate-900">
                          {doctor.success || 0}%
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3">
                        <p className="font-semibold text-slate-500">{t("Patients:")}</p>
                        <p className="mt-1 text-sm font-bold text-slate-900">
                          {doctor.patients || 0}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3">
                        <p className="font-semibold text-slate-500">{t("Location:")}</p>
                        <p className="mt-1 text-sm font-bold text-slate-900">
                          {doctor.location || "—"}
                        </p>
                      </div>
                      <div className="rounded-xl bg-emerald-50/70 p-3">
                        <p className="font-semibold text-emerald-700">{t("Fee:")}</p>
                        <p className="mt-1 text-sm font-bold text-emerald-900">
                          ETB {fee}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}

          {!loading && !error && filtered.length === 0 && (
            <p className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center text-sm font-medium text-slate-500 shadow-sm md:col-span-2">
              {t("No doctors found.")}
            </p>
          )}
        </div>

        {filtered.length > initialCount && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setShowAll((value) => !value)}
              className="inline-flex items-center justify-center rounded-xl border border-emerald-200 bg-white px-6 text-sm font-bold text-emerald-800 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50"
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
