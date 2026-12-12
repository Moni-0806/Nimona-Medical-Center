import { Activity, ShieldCheck } from "lucide-react";
import { heroStyles } from "../../assets/dummyStyles";
import { useI18n } from "../../i18n";

export default function Hero() {
  const { t } = useI18n();
  return (
    <section className={heroStyles.container}>
      <div className={heroStyles.mainContainer}>
        <div className={heroStyles.section}>
          <div className={heroStyles.decorativeBg.container}>
            <div className={heroStyles.decorativeBg.blurBackground}>
              <div className={heroStyles.decorativeBg.blurShape} />
            </div>
            <div className={heroStyles.contentBox}>
              <div className={heroStyles.logoContainer}>
                <img
                  src="/logo.png"
                  alt="Nimona Medical Center"
                  className={heroStyles.logo}
                />
              </div>
              <h1 className="text-3xl font-bold text-emerald-900">
                {t("Welcome to Nimona Medical Center Admin")}
              </h1>
              <p className="mt-4 text-gray-600">
                {t("Manage doctors, services, appointments, and patient care from one secure workspace.")}
              </p>
              <div className="mt-6 flex justify-center gap-6 text-sm text-emerald-700">
                <span className="flex items-center gap-2">
                  <Activity size={18} /> {t("Operations")}
                </span>
                <span className="flex items-center gap-2">
                  <ShieldCheck size={18} /> {t("Secure access")}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
