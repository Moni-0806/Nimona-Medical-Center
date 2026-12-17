import { createElement, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { LayoutDashboard, CalendarDays, Pencil, LogOut, Menu, X } from "lucide-react";
import logoImage from "../../assets/logo.png";
import { useI18n, LanguageSelector } from "../../i18n.jsx";
import { DoctorNotificationBell } from "../../notifications/NotificationSystem.jsx";

const STORAGE_KEY = "doctorToken_v1";

export default function DoctorNavbar() {
  const { t } = useI18n();
  const { doctorId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const basePath = doctorId ? `/doctor-admin/${doctorId}` : "/doctor-login";

  const navItems = [
    { label: t("docDash.title"), to: basePath, Icon: LayoutDashboard },
    { label: t("nav.appointments"), to: `${basePath}/appointments`, Icon: CalendarDays },
    { label: t("docDash.editProfile"), to: `${basePath}/edit`, Icon: Pencil },
  ];

  function handleLogout() {
    localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new Event("doctor-auth-changed"));
    setMenuOpen(false);
    navigate("/doctor-login");
  }

  return (
    <header className="doctor-admin-header sticky top-0 z-50 w-full border-b border-slate-200/80 bg-white/95 shadow-[0_4px_18px_rgba(15,23,42,.05)] backdrop-blur">
      <div className="doctor-nav-inner relative mx-auto flex max-w-[1180px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link to="/" className="flex min-w-0 items-center gap-2.5">
          <img src={logoImage} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover shadow-sm ring-2 ring-emerald-100" />
          <div className="leading-tight">
            <div className="truncate text-[15px] font-bold tracking-tight text-[#075c54] sm:text-[16px]">Nimona Medical Center</div>
            <div className="mt-0.5 truncate text-[9px] font-semibold uppercase tracking-wider text-slate-500">{t("brand.tagline")}</div>
          </div>
        </Link>

        <div className="ml-auto flex items-center gap-2 md:ml-0">
          <nav
            className={`${menuOpen ? "flex" : "hidden"} absolute left-3 right-3 top-[calc(100%-0.25rem)] flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl md:static md:flex md:flex-row md:items-center md:gap-1 md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none`}
            aria-label={t("a11y.doctorNavigation")}
          >
            {navItems.map(({ label, to, Icon }) => {
              const active = location.pathname === to;
              return (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setMenuOpen(false)}
                  className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-3 py-2 text-[12px] font-semibold transition-colors md:rounded-full ${active
                    ? "bg-emerald-800 text-white shadow-sm"
                    : "text-slate-600 hover:bg-emerald-50 hover:text-emerald-800"
                    }`}
                >
                  {createElement(Icon, { size: 14 })}
                  {label}
                </Link>
              );
            })}

            <div className="border-t border-slate-100 pt-2 md:hidden">
              <LanguageSelector />
            </div>
            <button
              onClick={handleLogout}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-rose-100 px-3 py-2 text-[12px] font-semibold text-rose-700 transition-colors hover:border-rose-200 hover:bg-rose-50 md:rounded-full"
            >
              <LogOut size={14} />
              {t("nav.signOut")}
            </button>
          </nav>

          <div className="hidden items-center gap-2 md:flex">
            <DoctorNotificationBell />
            <LanguageSelector />
          </div>
          <div className="md:hidden">
            <DoctorNotificationBell />
          </div>
          <button
            type="button"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800 md:hidden"
            aria-label={menuOpen ? t("a11y.closeMenu") : t("a11y.openMenu")}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
    </header>
  );
}
