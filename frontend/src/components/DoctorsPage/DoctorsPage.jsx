import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Search, ShieldCheck } from "lucide-react";
import { API_BASE } from "../../config/api";
import { getLocalizedField } from "../../i18nUtils.js";
import { useI18n } from "../../i18n.jsx";

export default function DoctorsPage() {
  const { t, lang } = useI18n();
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function loadDoctors() {
      try {
        const response = await fetch(`${API_BASE}/api/doctors`, { signal: controller.signal });
        const json = await response.json().catch(() => null);
        if (!response.ok) throw new Error(json?.message || `Failed to load doctors (${response.status})`);
        const items = json?.data || json?.doctors || json || [];
        setDoctors((Array.isArray(items) ? items : []).map((doctor) => ({
          ...doctor,
          id: doctor._id || doctor.id,
          image: doctor.imageUrl || doctor.image || doctor.imageSmall || "",
          available: typeof doctor.available === "boolean" ? doctor.available : String(doctor.availability || "available").toLowerCase() === "available",
        })));
        setError("");
      } catch (requestError) {
        if (requestError.name !== "AbortError") {
          setError("common.requestFailed");
          setDoctors([]);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    loadDoctors();
    return () => controller.abort();
  }, []);

  const filteredDoctors = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return doctors;
    return doctors.filter((doctor) => `${getLocalizedField(doctor, "name", lang, t)} ${getLocalizedField(doctor, "specialization", lang, t) || getLocalizedField(doctor, "speciality", lang, t)}`.toLowerCase().includes(query));
  }, [doctors, lang, searchTerm, t]);

  return (
    <main className="doctors-directory relative isolate min-h-[50vh] overflow-hidden bg-[linear-gradient(135deg,#edf9f5_0%,#f8fbfd_52%,#edf5fb_100%)] px-4 py-10 sm:px-6 sm:py-14">
      <div aria-hidden="true" className="pointer-events-none absolute -right-28 top-0 h-80 w-80 rounded-full bg-emerald-200/30 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-[28rem] h-72 w-72 rounded-full bg-cyan-200/25 blur-3xl" />
      <div className="doctors-content relative mx-auto max-w-[1100px]">
        <header className="mx-auto mb-9 max-w-3xl text-center sm:mb-11">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-200/80 bg-white/80 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-800 shadow-sm">
            <ShieldCheck size={15} />
            {t("home.certified")}
          </div>
          <h1 className="text-[34px] font-bold leading-tight tracking-tight text-[#075c54] sm:text-[42px]">{t("doctors.expertsTitle")}</h1>
          <p className="mx-auto mt-3 max-w-2xl text-[13px] font-medium leading-relaxed text-slate-600 sm:text-[15px]">{t("doctors.find")}</p>
          <div className="mx-auto mt-5 h-1 w-16 rounded-full bg-gradient-to-r from-emerald-500 to-teal-300" />
        </header>

        <label className="mx-auto mb-9 flex min-h-14 max-w-[560px] items-center gap-3 rounded-2xl border border-emerald-100 bg-white/95 px-5 shadow-[0_12px_30px_rgba(15,23,42,.07)] transition focus-within:border-emerald-400 focus-within:ring-4 focus-within:ring-emerald-100 sm:mb-11">
          <Search size={20} className="shrink-0 text-emerald-700" />
          <span className="sr-only">{t("a11y.searchDoctors")}</span>
          <input className="w-full border-0 bg-transparent text-[13px] text-slate-700 outline-none placeholder:text-slate-400" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder={t("doctors.searchPlaceholder")} />
        </label>

        {loading && <p className="rounded-2xl border border-slate-200/70 bg-white/85 py-12 text-center text-sm font-medium text-slate-600 shadow-sm">{t("common.loading")}</p>}
        {error && <p role="alert" className="rounded-2xl border border-rose-200 bg-white/90 py-10 text-center text-sm font-medium text-rose-700 shadow-sm">{t(error)}</p>}
        {!loading && !error && !filteredDoctors.length && <p className="rounded-2xl border border-slate-200/70 bg-white/85 py-12 text-center text-sm font-medium text-slate-600 shadow-sm">{t("doctors.noResults")}</p>}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 xl:grid-cols-3">
          {filteredDoctors.map((doctor) => (
            <article key={doctor.id} className="doctor-profile-card group flex min-h-[390px] flex-col overflow-hidden rounded-[22px] border border-slate-200/70 bg-white shadow-[0_12px_32px_rgba(15,23,42,.07)] transition duration-300 hover:-translate-y-1 hover:border-emerald-200 hover:shadow-[0_20px_40px_rgba(16,185,129,.15)]">
              <div className="relative flex h-[205px] items-end justify-center overflow-hidden bg-gradient-to-br from-emerald-50 via-white to-cyan-50 px-5 pt-4">
                <div aria-hidden="true" className="absolute -bottom-20 h-52 w-52 rounded-full bg-emerald-100/60 transition-transform duration-500 group-hover:scale-110" />
                <div className={`absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-bold shadow-sm ${doctor.available ? "border-emerald-100 bg-white/90 text-emerald-800" : "border-slate-200 bg-white/90 text-slate-600"}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${doctor.available ? "bg-emerald-500" : "bg-slate-400"}`} />
                  {doctor.available ? t("common.available") : t("common.unavailable")}
                </div>
                <img className="relative z-10 h-full w-full object-contain object-bottom transition-transform duration-500 group-hover:scale-[1.04]" src={doctor.image || "/placeholder-doctor.png"} alt={getLocalizedField(doctor, "name", lang, t) || t("common.doctor")} loading="lazy" onError={(event) => { event.currentTarget.src = "/placeholder-doctor.png"; }} />
              </div>
              <div className="flex flex-1 flex-col px-5 pb-5 pt-4">
                <h2 className="text-[17px] font-bold leading-snug text-slate-900">{getLocalizedField(doctor, "name", lang, t) || t("common.doctor")}</h2>
                <p className="mt-1 min-h-10 text-[12px] font-semibold leading-relaxed text-emerald-800">{getLocalizedField(doctor, "specialization", lang, t) || getLocalizedField(doctor, "speciality", lang, t) || t("doctors.medicalProfessional")}</p>
                <p className="mt-2 inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-100 bg-emerald-50/80 px-3 py-1.5 text-[10px] font-semibold text-slate-700">
                  <ShieldCheck size={14} className="shrink-0 text-emerald-700" />
                  {doctor.experience ? `${doctor.experience} ${t("common.experienceYears")} ${t("docEdit.experience")}` : t("doctors.experiencedCare")}
                </p>
                <Link className="mt-auto flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-700 to-emerald-500 px-4 pt-3 text-[12px] font-bold text-white shadow-sm shadow-emerald-900/10 transition hover:from-emerald-800 hover:to-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700" to={`/doctors/${doctor.id}`} state={{ doctor: doctor.raw || doctor }}>
                  {t("doctors.book")}
                  <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}
