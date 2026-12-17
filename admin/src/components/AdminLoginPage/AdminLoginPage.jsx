import { useState } from "react";
import { ArrowLeft, LockKeyhole } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ADMIN_TOKEN_KEY, API_BASE } from "../../config";
import { LanguageSelector, useI18n } from "../../i18n";
import { useNotifications } from "../../notifications/notificationContext";

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const notify = useNotifications();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const response = await fetch(`${API_BASE}/api/admin/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        console.error("Admin login failed", { status: response.status });
        throw new Error("Login failed");
      }
      if (!body.token) {
        throw new Error("The server did not return an admin session.");
      }
      localStorage.setItem(ADMIN_TOKEN_KEY, body.token);
      window.dispatchEvent(new Event("admin-auth-changed"));
      notify.success(t("Signed in to Nimona Medical Center Admin Panel."), t("Admin Login"));
      navigate("/dashboard", { replace: true });
    } catch (loginError) {
      const msg = ["Login failed", "The server did not return an admin session."].includes(loginError.message)
        ? loginError.message
        : "Unable to sign in";
      setError(msg);
      notify.error(t(msg));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[linear-gradient(135deg,#edf8f4_0%,#f8fcfa_58%,#edf4fb_100%)] px-4 py-8 font-serif">
      <div className="absolute right-5 top-5">
        <LanguageSelector />
      </div>
      <button
        type="button"
        onClick={() => navigate("/")}
        className="absolute left-5 top-5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 hover:text-emerald-800 sm:left-8"
      >
        <ArrowLeft size={14} /> {t("Back")}
      </button>

      <form
        onSubmit={handleSubmit}
        className="w-full max-w-[360px] rounded-2xl border border-emerald-100 bg-white/95 p-6 shadow-[0_16px_38px_rgba(15,23,42,.14)] sm:p-8"
      >
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-800">
          <LockKeyhole size={20} />
        </div>
        <h1 className="mt-3 text-center text-xl font-bold text-emerald-950">
          {t("Admin Login")}
        </h1>
        <p className="mt-1 text-center text-[10px] text-slate-600">
          {t("Sign in to manage the Nimona Medical Center admin panel.")}
        </p>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-rose-100 bg-rose-50 px-3 py-2 text-[10px] text-rose-700"
          >
            {t(error)}
          </p>
        )}

        <label className="mt-5 block">
          <span className="mb-1 block text-[10px] font-semibold text-slate-700">
            {t("Email")}
          </span>
          <input
            required
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="h-10 w-full rounded-full border border-emerald-200 px-4 text-[11px] outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
          />
        </label>
        <label className="mt-3 block">
          <span className="mb-1 block text-[10px] font-semibold text-slate-700">
            {t("Password")}
          </span>
          <input
            required
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="h-10 w-full rounded-full border border-emerald-200 px-4 text-[11px] outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="mt-5 h-10 w-full rounded-full bg-gradient-to-r from-emerald-700 to-teal-500 text-[11px] font-bold text-white shadow-sm hover:shadow-md disabled:cursor-wait disabled:opacity-60"
        >
          {busy ? t("Signing in...") : t("Login")}
        </button>
      </form>
    </main>
  );
}
