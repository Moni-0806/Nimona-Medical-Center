import { useI18n } from "../../i18n";

const features = [
  {
    title: "Secure Access",
    description: "Server-verified sign-in protects admin data.",
  },
  {
    title: "Real-time Management",
    description: "Monitor hospital activity and patient flow.",
  },
  {
    title: "Medical Dashboard",
    description: "Clean, fast, and doctor-friendly interface.",
  },
];

export default function AdminWelcomePage() {
  const { t } = useI18n();
  return (
    <main className="flex min-h-[calc(100vh-88px)] items-center justify-center bg-[linear-gradient(180deg,#ecfaf5_0%,#f8fcfa_72%,#ffffff_100%)] px-4 py-10 font-serif">
      <section className="w-full max-w-[625px] rounded-2xl border border-emerald-100 bg-white/95 px-5 py-8 text-center shadow-[0_14px_32px_rgba(15,23,42,.12)] sm:px-10 sm:py-11">
        <img
          src="/logo.png"
          alt="Nimona Medical Center"
          className="mx-auto h-12 w-12 object-contain"
        />
        <h1 className="mt-4 text-xl font-extrabold leading-tight text-emerald-950 sm:text-2xl">
          {t("WELCOME TO NIMONA MEDICAL CENTER ADMIN PANEL")}
        </h1>
        <p className="mx-auto mt-2 max-w-[460px] text-[11px] leading-relaxed text-slate-600 sm:text-xs">
          {t("Manage hospital operations, doctors, staff, patient records, and system settings from a centralized control panel.")}
        </p>

        <div className="mt-6 grid gap-2.5 text-left sm:grid-cols-3">
          {features.map(({ title, description }) => (
            <article
              key={title}
              className="rounded-lg border border-emerald-100 bg-emerald-50/80 p-3"
            >
              <h2 className="text-[10px] font-bold text-emerald-800">{t(title)}</h2>
              <p className="mt-1.5 text-[9px] leading-relaxed text-slate-600">
                {t(description)}
              </p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
