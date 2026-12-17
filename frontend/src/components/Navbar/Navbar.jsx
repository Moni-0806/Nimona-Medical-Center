import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { SignInButton, SignOutButton, UserButton, useAuth } from "@clerk/react";
import { Menu, X, LogOut, UserRound } from "lucide-react";
import logoImage from "../../assets/logo.png";
import { useI18n, LanguageSelector } from "../../i18n.jsx";
import { PatientNotificationBell } from "../../notifications/NotificationSystem.jsx";

const STORAGE_KEY = "doctorToken_v1";

export default function Navbar() {
  const { t } = useI18n();
  const { isLoaded, isSignedIn } = useAuth();
  const navItems = [
    { label: t("nav.home"), href: "/" },
    { label: t("nav.doctors"), href: "/doctors" },
    { label: t("nav.services"), href: "/services" },
    { label: t("nav.appointments"), href: "/appointments" },
    { label: t("nav.contact"), href: "/contact" },
  ];
  const [isOpen, setIsOpen] = useState(false);
  const [showNavbar, setShowNavbar] = useState(true);
  const [isDoctorLoggedIn, setIsDoctorLoggedIn] = useState(() =>
    Boolean(localStorage.getItem(STORAGE_KEY)),
  );
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setIsOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let previousY = window.scrollY;
    const handleScroll = () => {
      const currentY = window.scrollY;
      setShowNavbar(currentY < previousY || currentY < 80);
      previousY = currentY;
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const syncLogin = () => setIsDoctorLoggedIn(Boolean(localStorage.getItem(STORAGE_KEY)));
    window.addEventListener("storage", syncLogin);
    window.addEventListener("doctor-auth-changed", syncLogin);
    return () => {
      window.removeEventListener("storage", syncLogin);
      window.removeEventListener("doctor-auth-changed", syncLogin);
    };
  }, []);

  function logout() {
    localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new Event("doctor-auth-changed"));
    setIsDoctorLoggedIn(false);
    navigate("/doctor-login");
  }

  return (
    <header className={`sticky top-0 z-40 border-b border-slate-100 bg-white/95 shadow-[0_1px_8px_rgba(15,23,42,.05)] backdrop-blur transition-transform ${showNavbar ? "translate-y-0" : "-translate-y-full"}`}>
      <nav className="relative mx-auto flex h-[72px] max-w-[1000px] items-center justify-between gap-2 px-4 sm:gap-3 sm:px-5" aria-label={t("a11y.mainNavigation")}>
        <Link className="flex min-w-0 flex-1 items-center gap-2 text-slate-900 xl:flex-none xl:shrink-0" to="/">
          <img src={logoImage} alt="" className="h-10 w-10 shrink-0 object-contain sm:h-12 sm:w-12" />
          <span className="min-w-0 leading-none">
            <span className="block truncate text-[15px] font-bold tracking-[-0.02em] sm:text-[18px]">Nimona Medical Center</span>
            <span className="mt-0.5 block truncate font-sans text-[7px] font-semibold tracking-wide text-slate-700">{t("brand.tagline")}</span>
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className={`${isOpen ? "flex" : "hidden"} absolute left-0 right-0 top-full flex-col gap-2 border-b border-slate-100 bg-white p-4 shadow-lg xl:static xl:flex xl:flex-row xl:items-center xl:gap-2 xl:border-0 xl:bg-transparent xl:p-0 xl:shadow-none`}>
            <div className="flex flex-col gap-1 xl:flex-row xl:items-center xl:gap-1">
              {navItems.map((item) => (
                <NavLink
                  key={item.href}
                  to={item.href}
                  className={({ isActive }) =>
                    `inline-flex h-11 items-center whitespace-nowrap rounded-full border px-3 font-serif text-[12px] font-bold transition-colors ${
                      isActive
                        ? "border-slate-300 bg-slate-50 text-slate-900"
                        : "border-transparent text-slate-800 hover:border-slate-200"
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </div>

            {isDoctorLoggedIn ? (
              <button
                type="button"
                onClick={logout}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 self-start whitespace-nowrap rounded-full border border-rose-200 px-4 text-[11px] font-bold text-rose-700 transition-colors hover:bg-rose-50 xl:self-auto"
              >
                <LogOut size={14} />
                {t("nav.signOut")}
              </button>
            ) : (
              <Link
                to="/doctor-login"
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 self-start whitespace-nowrap rounded-full border border-slate-400 px-4 text-[11px] font-bold text-slate-800 transition-colors hover:border-emerald-500 hover:text-emerald-700 xl:self-auto"
              >
                <UserRound size={14} />
                {t("nav.doctorAdmin")}
              </Link>
            )}
            <div className="border-t border-slate-100 pt-2 sm:hidden">
              <LanguageSelector />
            </div>
          </div>

          <div className="hidden shrink-0 sm:block">
            <LanguageSelector />
          </div>

          {isLoaded && isSignedIn ? (
            <div className="flex shrink-0 items-center gap-2">
              <PatientNotificationBell />
              <UserButton />
              <SignOutButton>
                <button
                  type="button"
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-slate-300 bg-white px-3.5 text-[11px] font-bold text-slate-800 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 sm:px-4"
                >
                  <LogOut size={14} />
                  <span className="hidden sm:inline">{t("nav.signOut")}</span>
                </button>
              </SignOutButton>
            </div>
          ) : (
            <SignInButton mode="modal">
              <button
                type="button"
                className="inline-flex h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-gradient-to-r from-emerald-700 to-emerald-400 px-4 text-[11px] font-bold text-white shadow-sm transition hover:from-emerald-800 hover:to-emerald-500 sm:px-5"
              >
                {t("nav.login")}
              </button>
            </SignInButton>
          )}

          <button
            type="button"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-emerald-900 transition-colors hover:bg-emerald-50 xl:hidden"
            aria-label={isOpen ? t("a11y.closeMenu") : t("a11y.openMenu")}
            aria-expanded={isOpen}
            onClick={() => setIsOpen((open) => !open)}
          >
            {isOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </nav>
    </header>
  );
}