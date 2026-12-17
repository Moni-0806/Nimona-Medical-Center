import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { API_BASE } from "../../config/api";
import logoImage from "../../assets/logo.png";
import { useI18n, LanguageSelector } from "../../i18n.jsx";
import { useNotifications } from "../../notifications/notificationContext";

const STORAGE_KEY = "doctorToken_v1";

export default function LoginPage() {
  const { t } = useI18n();
  const notify = useNotifications();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch(`${API_BASE}/api/doctors/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(t("login.failed"));

      const token = json?.token || json?.data?.token;
      const doctorId = json?.data?._id || json?.doctor?._id || json?.data?.doctor?._id;
      if (!token || !doctorId) throw new Error(t("login.failed"));

      localStorage.setItem(STORAGE_KEY, token);
      window.dispatchEvent(new Event("doctor-auth-changed"));
      notify.success(t("login.success"));
      navigate(`/doctor-admin/${doctorId}`);
    } catch (error) {
      notify.error(
        error instanceof TypeError ? t("login.networkError") : error.message || t("login.failed"),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[linear-gradient(135deg,#edf8f4_0%,#f8fcfa_52%,#edf4fb_100%)] px-4 py-5">
      <button type="button" onClick={() => navigate("/")} className="absolute left-5 top-5 flex items-center gap-2 text-[12px] font-bold text-slate-700 sm:left-8">
        <ArrowLeft size={16} />
        {t("common.back")}
      </button>
      <div className="absolute right-5 top-5 sm:right-8">
        <LanguageSelector />
      </div>

      <div className="absolute left-[10%] top-1/3 h-36 w-36 rounded-full bg-white/30 blur-3xl" />
      <div className="absolute right-[8%] top-[55%] h-44 w-44 rounded-full bg-sky-100/30 blur-3xl" />

      <div className="flex min-h-[calc(100vh-40px)] items-center justify-center">
        <form onSubmit={handleSubmit} className="w-full max-w-[26rem] rounded-[13px] border border-slate-100 bg-white/95 px-6 pb-6 pt-7 text-center shadow-[0_18px_38px_rgba(15,23,42,.16)] sm:max-w-[30rem]">
          <img src={logoImage} alt="" className="mx-auto h-12 w-12 object-contain" />
          <h1 className="mt-3 text-[24px] font-bold text-[#075c54]">{t("login.adminTitle")}</h1>
          <p className="mt-1 text-[10px] font-bold text-slate-700">{t("login.adminSub")}</p>

          <label className="mt-5 block">
            <span className="sr-only">{t("a11y.emailAddress")}</span>
            <input required type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={t("login.emailPlaceholder")} className="h-[38px] w-full rounded-full border border-emerald-300 bg-white px-4 text-[11px] text-slate-700 outline-none placeholder:text-slate-500 focus:border-emerald-600" />
          </label>
          <label className="mt-3 block">
            <span className="sr-only">{t("a11y.password")}</span>
            <input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={t("login.password")} className="h-[38px] w-full rounded-full border border-emerald-300 bg-white px-4 text-[11px] text-slate-700 outline-none placeholder:text-slate-500 focus:border-emerald-600" />
          </label>
          <button disabled={busy} className="mt-4 h-[38px] w-full rounded-full bg-gradient-to-r from-emerald-700 to-teal-500 text-[11px] font-bold text-white shadow-sm disabled:opacity-60">
            {busy ? t("login.signingIn") : t("login.submit")}
          </button>
        </form>
      </div>
    </main>
  );
}
