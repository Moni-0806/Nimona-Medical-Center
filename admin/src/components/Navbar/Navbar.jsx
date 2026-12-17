import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  Calendar,
  Grid,
  Home,
  List,
  LogOut,
  Menu,
  PlusSquare,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { navbarStyles as ns } from "../../assets/dummyStyles";
import { ADMIN_TOKEN_KEY } from "../../config";
import { LanguageSelector, useI18n } from "../../i18n";
import { AdminNotificationBell } from "../../notifications/NotificationSystem";

const links = [
  { to: "/dashboard", label: "Dashboard", icon: Home },
  { to: "/doctors/add", label: "Add Doctor", icon: UserPlus },
  { to: "/doctors", label: "List Doctors", icon: Users },
  { to: "/appointments", label: "Appointments", icon: Calendar },
  { to: "/service-dashboard", label: "Service Dashboard", icon: Grid },
  { to: "/services/add", label: "Add Service", icon: PlusSquare },
  { to: "/services", label: "List Services", icon: List },
  { to: "/service-appointments", label: "Service Appointments", icon: Calendar },
];

function NavigationLink({ link, mobile = false, onClick }) {
  const { t } = useI18n();
  const Icon = link.icon;
  return (
    <NavLink
      to={link.to}
      end={link.to === "/dashboard"}
      onClick={onClick}
      className={({ isActive }) =>
        mobile
          ? `${ns.mobileItemBase} ${isActive ? ns.mobileItemActive : ns.mobileItemInactive
          }`
          : `${ns.centerNavItemBase} ${isActive ? ns.centerNavItemActive : ns.centerNavItemInactive
          }`
      }
    >
      <Icon size={14} />
      <span>{t(link.label)}</span>
    </NavLink>
  );
}

export default function Navbar({ authenticated = false }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { t } = useI18n();

  function signOut() {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    window.dispatchEvent(new Event("admin-auth-changed"));
    navigate("/", { replace: true });
  }

  return (
    <header className="relative z-10 border-b border-emerald-100 bg-white/80 font-serif backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <NavLink to={authenticated ? "/dashboard" : "/"} className="flex shrink-0 items-center gap-2">
            <img src="/logo.png" alt="Nimona Medical Center" className="h-9 w-9 rounded-full object-contain" />
            <span className="hidden leading-tight text-emerald-900 min-[440px]:block">
              <span className="block text-[13px] font-bold">Nimona Medical Center</span>
              <span className="block text-[8px] text-slate-500">{t("Healthcare Solutions")}</span>
            </span>
          </NavLink>

          <nav className="hidden min-w-0 flex-1 items-center justify-center lg:flex" aria-label={t("Main navigation")}>
            <div className={ns.glowEffect}>
              <div className={ns.centerNavInner}>
                <div className={ns.centerNavScrollContainer}>
                  {links.map((link) => (
                    <NavigationLink key={link.to} link={link} />
                  ))}
                </div>
              </div>
            </div>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <AdminNotificationBell authenticated={authenticated} />
            <LanguageSelector />
            {authenticated ? (
              <button
                type="button"
                onClick={signOut}
                className="group hidden items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-rose-200/90 bg-gradient-to-r from-rose-50 to-white px-4 py-2 text-xs font-bold tracking-wide text-rose-700 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-rose-600 hover:from-rose-600 hover:to-rose-500 hover:text-white hover:shadow-md hover:shadow-rose-900/15 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 sm:inline-flex"
              >
                <LogOut size={14} className="shrink-0 transition-transform duration-200 group-hover:-translate-x-0.5" />
                <span>{t("Sign Out")}</span>
              </button>
            ) : (
              <NavLink to="/login" className="rounded-full border border-emerald-700 bg-white px-3 py-1.5 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-50">
                {t("Login")}
              </NavLink>
            )}
            <button
              type="button"
              className={ns.mobileMenuButton}
              aria-label={t(open ? "Close navigation" : "Open navigation")}
              aria-expanded={open}
              onClick={() => setOpen((value) => !value)}
            >
              {open ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {open && (
          <nav className={ns.mobileMenuContainer} aria-label={t("Mobile navigation")}>
            <div className={ns.mobileMenuInner}>
              {links.map((link) => (
                <NavigationLink
                  key={link.to}
                  link={link}
                  mobile
                  onClick={() => setOpen(false)}
                />
              ))}
              <div className="border-t border-emerald-100 pt-2">
                {authenticated ? (
                  <button
                    type="button"
                    onClick={signOut}
                    className="group flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200/90 bg-gradient-to-r from-rose-50 to-white px-4 py-2.5 text-sm font-bold text-rose-700 shadow-xs transition-all duration-200 hover:border-rose-600 hover:from-rose-600 hover:to-rose-500 hover:text-white hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
                  >
                    <LogOut size={15} className="shrink-0 transition-transform duration-200 group-hover:-translate-x-0.5" />
                    <span>{t("Sign Out")}</span>
                  </button>
                ) : (
                  <NavLink to="/login" onClick={() => setOpen(false)} className={ns.mobileLoginButton}>
                    {t("Login")}
                  </NavLink>
                )}
              </div>
            </div>
          </nav>
        )}
      </div>
    </header>
  );
}
