import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { API_BASE } from "../../config/api";
import { getLocalizedField } from "../../i18nUtils.js";
import { useI18n } from "../../i18n.jsx";

export default function HomeDoctors({ previewCount = 8 }) {
  const { t, lang } = useI18n();
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
        })));
      } catch (requestError) {
        if (requestError.name !== "AbortError") setError("common.requestFailed");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    loadDoctors();
    return () => controller.abort();
  }, []);

  const preview = doctors.slice(0, previewCount);
  return (
    <section className="home-doctors-section relative isolate overflow-hidden bg-[linear-gradient(135deg,#effaf6_0%,#f4f9fc_100%)] px-4 py-10 sm:px-6 sm:py-12">
      <div className="pointer-events-none absolute -right-24 top-8 h-64 w-64 rounded-full bg-emerald-100/50 blur-3xl" />
      <div className="pointer-events-none absolute -left-24 bottom-0 h-56 w-56 rounded-full bg-cyan-100/50 blur-3xl" />
      <div className="relative mx-auto max-w-[870px]">
        <header className="mb-8 text-center sm:mb-10">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-200/80 bg-white/80 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-800 shadow-sm">
            <ShieldCheck size={14} />
            {t("home.certified")}
          </div>
          <h2 className="text-[32px] font-bold leading-tight tracking-tight text-[#075c54] sm:text-[38px]">{t("doctors.title")}</h2>
          <p className="mx-auto mt-2 max-w-[520px] text-[12px] font-medium leading-relaxed text-slate-600 sm:text-[13px]">{t("doctors.subtitle")}</p>
          <div className="mx-auto mt-5 h-1 w-16 rounded-full bg-gradient-to-r from-emerald-500 to-teal-300" />
        </header>
        {loading && <p className="rounded-2xl border border-slate-200/70 bg-white/80 py-10 text-center text-sm font-medium text-slate-600 shadow-sm">{t("common.loading")}</p>}
        {error && <p role="alert" className="rounded-2xl border border-rose-200 bg-white/80 py-8 text-center text-sm font-medium text-rose-700 shadow-sm">{t(error)}</p>}
        {!loading && !error && !preview.length && <p className="rounded-2xl border border-slate-200/70 bg-white/80 py-8 text-center text-sm font-medium text-slate-600 shadow-sm">{t("home.doctorProfilesSoon")}</p>}
        <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4 lg:gap-6">
          {preview.map((doctor) => (
            <article key={doctor.id} className="home-doctor-card group flex min-h-[350px] flex-col overflow-hidden rounded-[20px] border border-slate-200/70 bg-white shadow-[0_10px_28px_rgba(15,23,42,.07)] transition duration-300 hover:-translate-y-1 hover:border-emerald-200 hover:shadow-[0_18px_36px_rgba(16,185,129,.16)]">
              <div className="relative flex h-[170px] items-end justify-center overflow-hidden bg-gradient-to-br from-emerald-50 via-white to-cyan-50 px-3 pt-3">
                <div className="absolute -bottom-16 h-40 w-40 rounded-full bg-emerald-100/60 transition-transform duration-500 group-hover:scale-110" />
                <img
                  src={doctor.image || "/placeholder-doctor.png"}
                  alt={getLocalizedField(doctor, "name", lang, t) || t("common.doctor")}
                  className="relative z-10 h-full w-full object-contain object-bottom transition-transform duration-500 group-hover:scale-[1.04]"
                  loading="lazy"
                  onError={(event) => { event.currentTarget.src = "/placeholder-doctor.png"; }}
                />
              </div>
              <div className="flex flex-1 flex-col px-4 pb-4 pt-3">
                <h3 className="truncate text-[14px] font-bold leading-snug text-slate-900">{getLocalizedField(doctor, "name", lang, t) || t("common.doctor")}</h3>
                <p className="mt-1 line-clamp-2 min-h-9 text-[11px] font-medium leading-snug text-emerald-800">{getLocalizedField(doctor, "specialization", lang, t) || getLocalizedField(doctor, "speciality", lang, t) || t("doctors.medicalProfessional")}</p>
                <p className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-100 bg-emerald-50 px-2.5 py-1.5 text-[10px] font-semibold text-slate-700">
                  <ShieldCheck size={13} className="shrink-0 text-emerald-700" />
                  {doctor.experience ? `${doctor.experience} ${t("doctors.yearsExperience")}` : t("home.certified")}
                </p>
                <Link
                  to={`/doctors/${doctor.id}`}
                  state={{ doctor }}
                  className="mt-4 flex min-h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-700 to-emerald-500 px-3 text-[11px] font-bold text-white shadow-sm shadow-emerald-900/10 transition hover:from-emerald-800 hover:to-emerald-600"
                >
                  {t("doctors.book")}
                  <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
