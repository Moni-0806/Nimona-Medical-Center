import { createElement } from "react";
import { Link } from "react-router-dom";
import {
  CalendarCheck,
  Clock3,
  HeartPulse,
  PhoneCall,
  ShieldCheck,
  Stethoscope,
  Star,
} from "lucide-react";
import bannerImage from "../../assets/BannerImg.png";
import logoImage from "../../assets/logo.png";
import HomeDoctors from "../HomeDoctors/HomeDoctors";
import Certification from "../Certification/Certification";
import Testimonial from "../Testimonial/Testimonial";
import { useI18n } from "../../i18n.jsx";

export default function Home() {
  const { t } = useI18n();
  return (
    <main>
      <section className="home-hero-section bg-[linear-gradient(135deg,#ecf8f4_0%,#f8fcfa_100%)] px-4 sm:px-6">
        <div className="mx-auto w-full max-w-[870px]">
          <div className="home-hero-card relative min-h-[520px] overflow-hidden rounded-[24px] border border-transparent bg-white px-6 py-8 shadow-[0_14px_38px_rgba(16,185,129,.12)] sm:px-10 lg:px-12">
            <div aria-hidden="true" className="home-hero-border-animation" />

            <div className="relative z-10 grid h-full items-center gap-4 md:grid-cols-[48%_52%] lg:items-stretch">
              <div className="home-hero-content min-w-0">
                <div className="mb-3 flex items-center gap-3">
                  <img src={logoImage} alt="" className="home-hero-logo h-16 w-16 object-contain sm:h-20 sm:w-20 lg:h-20 lg:w-20" />
                  <div>
                    <h1 className="home-hero-title text-[36px] font-bold leading-[0.95] tracking-tight text-slate-800 sm:text-[46px] lg:text-[50px]">
                      Nimona Medical Center<span className="text-emerald-600">+</span>
                    </h1>
                    <div className="mt-1 flex gap-0.5 text-amber-400" aria-label={t("a11y.fiveStarRating")}>
                      {[0, 1, 2, 3, 4].map((star) => (
                        <Star key={star} size={12} fill="currentColor" strokeWidth={1.5} />
                      ))}
                    </div>
                  </div>
                </div>

                <p className="home-hero-copy max-w-[320px] text-[22px] leading-[1.35] text-slate-800 sm:text-[24px] lg:text-[26px]">
                  {t("home.premium")}
                  <br />
                  <span className="font-bold text-emerald-700">{t("home.fingertips")}</span>
                </p>

                <div className="home-hero-feature-grid mt-5 grid max-w-[430px] grid-cols-2 gap-3">
                  {[
                    [Stethoscope, t("home.certified")],
                    [Clock3, t("home.availability")],
                    [ShieldCheck, t("home.safe")],
                    [HeartPulse, t("home.doctors150")],
                  ].map(([Icon, label]) => (
                    <div key={label} className="home-hero-badge flex h-11 items-center gap-2 rounded-full bg-gradient-to-r from-emerald-300 to-emerald-100 px-3 text-[12px] font-bold text-slate-700 sm:text-[13px]">
                      {createElement(Icon, { size: 16, className: "home-hero-badge-icon shrink-0 text-emerald-700" })}
                      <span className="truncate">{label}</span>
                    </div>
                  ))}
                </div>

                <div className="home-hero-actions mt-5 flex flex-wrap gap-3">
                  <Link to="/appointments" className="home-hero-action flex h-12 items-center gap-2 rounded-full bg-gradient-to-r from-emerald-600 to-emerald-400 px-6 text-[12px] font-bold text-white shadow-md shadow-emerald-200 sm:text-[13px]">
                    <CalendarCheck className="home-hero-action-icon" size={16} />
                    {t("home.bookNow")}
                  </Link>
                  <a href="tel:+251975580215" className="home-hero-action flex h-12 items-center gap-2 rounded-full border border-red-400 bg-white px-6 text-[12px] font-bold text-red-600 sm:text-[13px]">
                    <PhoneCall className="home-hero-action-icon" size={16} />
                    {t("home.emergency")}
                  </a>
                </div>
              </div>

              <div className="relative h-[300px] self-end sm:h-[360px] lg:h-full">
                <div className="home-hero-image-frame absolute bottom-0 right-[-8px] h-full w-full overflow-visible rounded-xl sm:w-[410px] lg:inset-y-0 lg:h-auto lg:w-full">
                  <img src={bannerImage} alt={t("brand.tagline")} className="h-full w-full object-contain object-bottom" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      <Certification />
      <HomeDoctors />
      <Testimonial />
    </main>
  );
}
