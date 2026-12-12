import { createElement } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Facebook,
  HeartPulse,
  Instagram,
  Linkedin,
  Mail,
  MapPin,
  MessageCircle,
  Twitter,
  Youtube,
} from "lucide-react";
import logoImage from "../../assets/logo.png";
import { useI18n } from "../../i18n.jsx";

const socialLinks = [
  { Icon: Facebook, name: "Facebook", href: "https://www.facebook.com/" },
  { Icon: Twitter, name: "Twitter", href: "https://twitter.com/" },
  { Icon: Instagram, name: "Instagram", href: "https://www.instagram.com/" },
  { Icon: Linkedin, name: "LinkedIn", href: "https://www.linkedin.com/" },
  { Icon: Youtube, name: "YouTube", href: "https://www.youtube.com/" },
];

export default function Footer() {
  const { t } = useI18n();
  const quickLinks = [
    { name: t("nav.home"), href: "/" },
    { name: t("nav.doctors"), href: "/doctors" },
    { name: t("nav.services"), href: "/services" },
    { name: t("nav.contact"), href: "/contact" },
    { name: t("nav.appointments"), href: "/appointments" },
  ];

  const services = [
    "contact.service.bloodPressure",
    "contact.service.bloodSugar",
    "contact.service.fullBloodCount",
    "contact.service.xrayScan",
  ];

  return (
    <footer className="relative isolate overflow-hidden border-t border-emerald-100 bg-[linear-gradient(135deg,#effbf7_0%,#f7fcfa_55%,#eef8f7_100%)] text-slate-800">
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-400 via-emerald-500 to-teal-300" />
      <div className="pointer-events-none absolute -left-24 top-8 h-64 w-64 rounded-full bg-emerald-100/60 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-8 h-64 w-64 rounded-full bg-cyan-100/60 blur-3xl" />
      <HeartPulse className="pointer-events-none absolute right-8 top-8 h-5 w-5 text-emerald-600/70" aria-hidden="true" />
      <div className="relative mx-auto grid max-w-5xl gap-9 px-5 pt-10 pb-8 sm:grid-cols-2 lg:grid-cols-[1.25fr_.8fr_1fr_1.15fr] lg:gap-10 lg:px-8 lg:pt-12 lg:pb-10">
        <div>
          <Link to="/" className="group inline-flex items-center gap-3">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-100 bg-white/90 shadow-[0_6px_18px_rgba(16,185,129,.12)] transition group-hover:-translate-y-0.5">
              <img src={logoImage} alt="" className="h-11 w-11 object-contain" />
            </span>
            <span>
              <span className="block text-[18px] font-bold leading-tight tracking-tight text-[#075c54]">Nimona Medical Center</span>
              <span className="mt-1 block text-[9px] font-semibold tracking-wide text-slate-600">{t("brand.tagline")}</span>
            </span>
          </Link>
          <p className="mt-4 max-w-[270px] text-[12px] leading-[1.7] text-slate-600">
            {t("footer.blurb")}
          </p>
          <ul className="mt-5 space-y-2">
            {[
              { Icon: MessageCircle, label: t("footer.whatsapp") },
              { Icon: Mail, label: t("footer.emailTeam") },
              { Icon: MapPin, label: t("footer.clinicInfo") },
            ].map(({ Icon, label }) => (
              <li key={label}>
                <Link to="/contact" className="group flex items-center gap-3 rounded-xl border border-emerald-100/80 bg-white/65 p-2.5 text-[11px] font-medium text-slate-700 transition hover:border-emerald-200 hover:bg-white hover:text-emerald-900 hover:shadow-sm">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800 transition group-hover:bg-emerald-600 group-hover:text-white">
                    {createElement(Icon, { size: 14 })}
                  </span>
                  <span className="flex-1">{label}</span>
                  <ArrowUpRight size={14} className="text-slate-400 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-emerald-700" />
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="mb-4 flex items-center gap-2 text-[14px] font-bold text-slate-900">
            <span className="h-5 w-1 rounded-full bg-emerald-500" />
            {t("footer.quickLinks")}
          </h2>
          <ul className="space-y-1.5">
            {quickLinks.map((item) => (
              <li key={item.href}>
                <Link className="group flex items-center justify-between gap-2 rounded-lg pt-1.5 pb-1.5 text-[12px] font-medium text-slate-600 transition hover:px-2 hover:bg-white/70 hover:text-emerald-800" to={item.href}>
                  {item.name}
                  <ArrowUpRight size={14} className="text-slate-400 transition group-hover:text-emerald-700" />
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="mb-4 flex items-center gap-2 text-[14px] font-bold text-slate-900">
            <span className="h-5 w-1 rounded-full bg-emerald-500" />
            {t("footer.ourServices")}
          </h2>
          <ul className="space-y-2.5">
            {services.map((service) => (
              <li key={service}>
                <Link to="/services" className="group flex items-start gap-3 text-[12px] font-medium text-slate-600 transition hover:text-emerald-800">
                  <span className="mt-1.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 transition group-hover:bg-emerald-600 group-hover:text-white">
                    <ArrowUpRight size={10} />
                  </span>
                  {t(service)}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <div className="rounded-2xl border border-emerald-100 bg-white/75 p-4 shadow-[0_8px_24px_rgba(15,23,42,.06)] backdrop-blur">
            <h2 className="mb-2 flex items-center gap-2 text-[14px] font-bold text-slate-900">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800">
                <Mail size={14} />
              </span>
              {t("footer.stayConnected")}
            </h2>
            <p className="text-[12px] leading-[1.55] text-slate-600">
              {t("footer.newsletterText")}
            </p>
            <form className="mt-4 flex min-h-11 rounded-full border border-emerald-200 bg-white p-1 shadow-[0_4px_12px_rgba(15,23,42,.06)] transition focus-within:border-emerald-400 focus-within:shadow-[0_0_0_3px_rgba(16,185,129,.12)]" onSubmit={(event) => event.preventDefault()}>
              <label className="sr-only" htmlFor="footer-email">{t("a11y.emailAddress")}</label>
              <input id="footer-email" className="min-w-0 flex-1 rounded-full bg-transparent px-3 text-[11px] outline-none placeholder:text-slate-500" type="email" placeholder={t("footer.emailPlaceholder")} />
              <button className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-emerald-700 to-emerald-500 px-3 text-[10px] font-bold text-white shadow-sm transition hover:from-emerald-800 hover:to-emerald-600" type="submit">
                <Mail size={12} /> {t("footer.subscribe")}
              </button>
            </form>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            {socialLinks.map((item) => (
              <a key={item.name} href={item.href} aria-label={item.name} target="_blank" rel="noreferrer" className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-100 bg-white/85 text-slate-600 shadow-[0_3px_8px_rgba(15,23,42,.06)] transition hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-600 hover:text-white">
                {createElement(item.Icon, { size: 15 })}
              </a>
            ))}
          </div>
        </div>
      </div>

      <div className="border-t border-emerald-100/90">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-5 pt-4 pb-4 text-[10px] text-slate-600 sm:flex-row sm:items-center sm:justify-between lg:px-8">
          <p>© {new Date().getFullYear()} Nimona Medical Center. {t("footer.rights")}</p>
          <p className="font-medium">{t("footer.designed")} <span className="text-emerald-700">♥</span></p>
        </div>
      </div>
    </footer>
  );
}
