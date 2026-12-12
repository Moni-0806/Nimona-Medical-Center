import { createElement } from "react";
import {
  BadgeCheck,
  Building2,
  Cross,
  GraduationCap,
  HeartPulse,
  Landmark,
  ShieldCheck,
} from "lucide-react";
import { useI18n } from "../../i18n.jsx";

const certificationBanners = [
  { nameKey: "cert.name.federal", shortNameKey: "cert.short.federal", Icon: Landmark },
  { nameKey: "cert.name.authority", shortNameKey: "cert.short.authority", Icon: ShieldCheck },
  { nameKey: "cert.name.association", shortNameKey: "cert.short.association", Icon: Cross },
  { nameKey: "cert.name.quality", shortNameKey: "cert.short.quality", Icon: BadgeCheck },
  { nameKey: "cert.name.council", shortNameKey: "cert.short.council", Icon: GraduationCap },
  { nameKey: "cert.name.institute", shortNameKey: "cert.short.institute", Icon: Building2 },
  { nameKey: "cert.name.safety", shortNameKey: "cert.short.safety", Icon: HeartPulse },
];

export default function Certification() {
  const { t } = useI18n();
  const banners = [...certificationBanners, ...certificationBanners];

  return (
    <section className="border-y border-emerald-100 bg-white px-4 py-10 text-center" aria-labelledby="certifications-title">
      <div className="mx-auto max-w-[900px]">
        <div className="mb-3 flex items-center justify-center gap-4">
          <span className="h-px w-16 bg-emerald-600" />
          <h2 id="certifications-title" className="text-3xl font-bold tracking-wide text-emerald-800 sm:text-[38px]">
            {t("cert.title")}
          </h2>
          <span className="h-px w-16 bg-emerald-600" />
        </div>
        <p className="text-[12px] text-slate-500 sm:text-sm">
          {t("cert.description")}
        </p>
        <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-[9px] font-bold text-slate-700 shadow-sm">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          {t("cert.official")}
        </div>
      </div>

      <div className="mt-7 overflow-hidden" aria-label={t("a11y.certifications")}>
        <div className="et-certification-marquee flex w-max items-center gap-8">
          {banners.map(({ nameKey, shortNameKey, Icon }, index) => (
            <div
              key={`${shortNameKey}-${index}`}
              className="flex w-[190px] shrink-0 items-center gap-3 rounded-xl border border-slate-100 bg-white px-4 py-3 text-left shadow-[0_5px_16px_rgba(15,23,42,.08)]"
              title={t(nameKey)}
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-emerald-400 bg-emerald-50 text-emerald-700">
                {createElement(Icon, { size: 24, strokeWidth: 1.8 })}
              </div>
              <div>
                <p className="text-[10px] font-bold leading-tight text-slate-800">{t(shortNameKey)}</p>
                <p className="mt-1 text-[8px] leading-tight text-slate-500">{t("cert.organizationDesc")}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <style>{`
        @keyframes etCertificationMarquee {
          from { transform: translateX(0); }
          to { transform: translateX(-50%); }
        }
        .et-certification-marquee {
          animation: etCertificationMarquee 32s linear infinite;
        }
        .et-certification-marquee:hover {
          animation-play-state: paused;
        }
        @media (prefers-reduced-motion: reduce) {
          .et-certification-marquee {
            animation: none;
          }
        }
      `}</style>
    </section>
  );
}
