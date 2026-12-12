import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowRight } from "lucide-react";
import { API_BASE } from "../../config/api";
import { getLocalizedField } from "../../i18nUtils.js";
import { useI18n } from "../../i18n.jsx";

const placeholderImage = "/placeholder-service.jpg";

export default function ServicePage() {
  const { t, lang } = useI18n();
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function loadServices() {
      try {
        const response = await fetch(`${API_BASE}/api/services`, { signal: controller.signal });
        const json = await response.json().catch(() => null);
        if (!response.ok) throw new Error(json?.message || `Failed to load services (${response.status})`);
        const items = json?.data || json?.services || json || [];
        setServices((Array.isArray(items) ? items : []).map((service) => ({
          ...service,
          id: service._id || service.id,
          image: service.imageUrl || service.image || service.imageSmall || "",
          available: typeof service.available === "boolean" ? service.available : String(service.availability || "available").toLowerCase() === "available",
        })));
      } catch (requestError) {
        if (requestError.name !== "AbortError") {
          setError("common.requestFailed");
          setServices([]);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    loadServices();
    return () => controller.abort();
  }, []);

  return (
    <main className="services-directory relative isolate min-h-[50vh] overflow-hidden bg-[linear-gradient(135deg,#edf9f5_0%,#f8fbfd_52%,#edf5fb_100%)] px-4 py-10 sm:px-6 sm:py-14">
      <div aria-hidden="true" className="pointer-events-none absolute -right-28 top-0 h-80 w-80 rounded-full bg-emerald-200/30 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-[28rem] h-72 w-72 rounded-full bg-cyan-200/25 blur-3xl" />
      <div className="services-content relative mx-auto max-w-[1180px]">
        <header className="mx-auto mb-9 max-w-3xl text-center sm:mb-11">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-200/80 bg-white/80 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-800 shadow-sm">
            <Activity size={15} />
            {t("services.pageTagline")}
          </div>
          <h1 className="text-[34px] font-bold leading-tight tracking-tight text-[#075c54] sm:text-[42px]">{t("services.pageTitle")}</h1>
          <div className="mx-auto mt-5 h-1 w-16 rounded-full bg-gradient-to-r from-emerald-500 to-teal-300" />
        </header>

        {loading && <p className="rounded-2xl border border-slate-200/70 bg-white/85 py-12 text-center text-sm font-medium text-slate-600 shadow-sm">{t("common.loading")}</p>}
        {error && <p role="alert" className="rounded-2xl border border-rose-200 bg-white/90 py-10 text-center text-sm font-medium text-rose-700 shadow-sm">{t(error)}</p>}
        {!loading && !error && !services.length && <p className="rounded-2xl border border-slate-200/70 bg-white/85 py-12 text-center text-sm font-medium text-slate-600 shadow-sm">{t("services.empty")}</p>}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 xl:grid-cols-3">
          {services.map((service) => (
            <article key={service.id} className="service-card group flex min-h-[410px] flex-col overflow-hidden rounded-[22px] border border-slate-200/70 bg-white shadow-[0_12px_32px_rgba(15,23,42,.07)] transition duration-300 hover:-translate-y-1 hover:border-emerald-200 hover:shadow-[0_20px_40px_rgba(16,185,129,.15)]">
              <div className="relative h-[220px] overflow-hidden bg-gradient-to-br from-emerald-50 via-white to-cyan-50">
                <img className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" src={service.image || placeholderImage} alt={getLocalizedField(service, "name", lang, t) || t("services.medicalService")} loading="lazy" onError={(event) => { event.currentTarget.src = placeholderImage; }} />
                <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-slate-950/30 via-transparent to-transparent" />
                <div className={`absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-bold shadow-sm backdrop-blur ${service.available ? "border-emerald-100 bg-white/90 text-emerald-800" : "border-slate-200 bg-white/90 text-slate-600"}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${service.available ? "bg-emerald-500" : "bg-slate-400"}`} />
                  {service.available ? t("common.available") : t("common.unavailable")}
                </div>
              </div>
              <div className="flex flex-1 flex-col px-5 pb-5 pt-4">
                <h2 className="min-h-12 text-[17px] font-bold leading-snug text-slate-900">{getLocalizedField(service, "name", lang, t) || getLocalizedField(service, "title", lang, t) || t("services.medicalService")}</h2>
                <p className="mt-2 line-clamp-2 min-h-10 text-[12px] leading-relaxed text-slate-600">{getLocalizedField(service, "shortDescription", lang, t) || getLocalizedField(service, "about", lang, t) || getLocalizedField(service, "description", lang, t)}</p>
                <Link to={`/services/${service.id}`} state={{ service: service.raw || service }} className="mt-auto flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-700 to-emerald-500 px-4 pt-3 text-[12px] font-bold text-white shadow-sm shadow-emerald-900/10 transition hover:from-emerald-800 hover:to-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
                  {service.available ? t("services.bookNow") : t("services.viewService")}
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
