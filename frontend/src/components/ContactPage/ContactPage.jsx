import { useState } from "react";
import {
  Clock3,
  HeartPulse,
  Mail,
  MapPin,
  MessageSquareText,
  Phone,
  Send,
  UserRound,
} from "lucide-react";
import { useI18n } from "../../i18n.jsx";

const initialForm = { name: "", email: "", phone: "", department: "", service: "", message: "" };
const servicesByDepartment = {
  "General Physician": [
    ["General Consultation", "contact.service.generalConsultation"],
    ["Adult Checkup", "contact.service.adultCheckup"],
    ["Vaccination", "contact.service.vaccination"],
    ["Health Screening", "contact.service.healthScreening"],
  ],
  Cardiology: [
    ["ECG", "contact.service.ecg"],
    ["Echocardiography", "contact.service.echocardiography"],
    ["Stress Test", "contact.service.stressTest"],
    ["Heart Consultation", "contact.service.heartConsultation"],
  ],
  Orthopedics: [
    ["Fracture Care", "contact.service.fractureCare"],
    ["Joint Pain Consultation", "contact.service.jointPain"],
    ["Physiotherapy", "contact.service.physiotherapy"],
  ],
  Dermatology: [
    ["Skin Consultation", "contact.service.skinConsultation"],
    ["Allergy Test", "contact.service.allergyTest"],
    ["Acne Treatment", "contact.service.acneTreatment"],
  ],
  Pediatrics: [
    ["Child Checkup", "contact.service.childCheckup"],
    ["Vaccination (Child)", "contact.service.childVaccination"],
    ["Growth Monitoring", "contact.service.growthMonitoring"],
  ],
  Gynecology: [
    ["Antenatal Care", "contact.service.antenatalCare"],
    ["Pap Smear", "contact.service.papSmear"],
    ["Ultrasound", "contact.service.ultrasound"],
  ],
};
const genericServices = [
  ["General Consultation", "contact.service.generalConsultation"],
  ["ECG", "contact.service.ecg"],
  ["Blood Test", "contact.service.bloodTest"],
  ["X-Ray", "contact.service.xray"],
  ["Ultrasound", "contact.service.ultrasound"],
  ["Physiotherapy", "contact.service.physiotherapy"],
  ["Vaccination", "contact.service.vaccination"],
];

export default function ContactPage() {
  const { t } = useI18n();
  const departments = [
    { value: "General Physician", label: t("dept.general") },
    { value: "Cardiology", label: t("dept.cardio") },
    { value: "Orthopedics", label: t("dept.ortho") },
    { value: "Dermatology", label: t("dept.derma") },
    { value: "Pediatrics", label: t("dept.pedia") },
    { value: "Gynecology", label: t("dept.gyn") },
  ];
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [sent, setSent] = useState(false);
  const availableServices = form.department ? servicesByDepartment[form.department] || [] : genericServices;

  function updateForm(event) {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value, ...(name === "department" ? { service: "" } : {}) }));
    setErrors((previous) => ({ ...previous, [name]: "" }));
  }

  function submit(event) {
    event.preventDefault();
    sendVia("whatsapp");
  }

  function sendVia(channel) {
    const nextErrors = {};
    let phoneDigits = form.phone.replace(/\D/g, "");
    if (phoneDigits.startsWith("251")) phoneDigits = phoneDigits.slice(3);
    if (phoneDigits.startsWith("0")) phoneDigits = phoneDigits.slice(1);
    if (!/^[79]\d{8}$/.test(phoneDigits)) nextErrors.phone = "contact.errPhone";
    if (!form.name.trim()) nextErrors.name = "contact.errName";
    if (!/^\S+@\S+\.\S+$/.test(form.email)) nextErrors.email = "contact.errEmail";
    if (!form.department && !form.service) nextErrors.department = "contact.errDept";
    if (!form.message.trim()) nextErrors.message = "contact.errMessage";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const departmentLabel = departments.find((department) => department.value === form.department)?.label || t("contact.notApplicable");
    const serviceKey = [...genericServices, ...Object.values(servicesByDepartment).flat()].find(([value]) => value === form.service)?.[1];
    const message = `${t("contact.title")}\n${t("contact.whatsappName")}: ${form.name}\n${t("contact.whatsappEmail")}: ${form.email}\n${t("contact.whatsappPhone")}: +251${phoneDigits}\n${t("contact.whatsappDepartment")}: ${departmentLabel}\n${t("contact.whatsappService")}: ${serviceKey ? t(serviceKey) : t("contact.notApplicable")}\n${t("contact.whatsappMessage")}: ${form.message}`;

    if (channel === "telegram") {
      window.open(`https://t.me/moni_0806?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
    } else if (channel === "email") {
      window.location.href = `mailto:info@nimonamedical.et?subject=${encodeURIComponent(`${t("contact.title")} - ${form.name}`)}&body=${encodeURIComponent(message)}`;
    } else {
      window.open(`https://wa.me/251975580215?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
    }

    setForm(initialForm);
    setSent(true);
    window.setTimeout(() => setSent(false), 4000);
  }

  return (
    <main className="contact-page relative isolate min-h-[calc(100vh-72px)] overflow-hidden bg-[linear-gradient(135deg,#edf9f5_0%,#f8fbfd_52%,#edf5fb_100%)] px-4 py-10 sm:px-6 sm:py-14">
      <div aria-hidden="true" className="pointer-events-none absolute -right-28 top-0 h-80 w-80 rounded-full bg-emerald-200/30 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-[28rem] h-72 w-72 rounded-full bg-cyan-200/25 blur-3xl" />
      <div className="contact-content relative mx-auto max-w-[1160px]">
        <header className="mx-auto mb-8 max-w-3xl text-center sm:mb-10">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-100 bg-emerald-50 text-emerald-700 shadow-sm">
            <HeartPulse size={23} />
          </div>
          <h1 className="text-[34px] font-bold leading-tight tracking-tight text-[#075c54] sm:text-[42px]">{t("contact.title")}</h1>
          <p className="mx-auto mt-3 max-w-2xl text-[13px] font-medium leading-relaxed text-slate-600 sm:text-[15px]">{t("contact.subtitle")}</p>
          <div className="mx-auto mt-5 h-1 w-16 rounded-full bg-gradient-to-r from-emerald-500 to-teal-300" />
        </header>

        {sent && <p role="status" className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-5 py-4 text-center text-sm font-semibold text-emerald-800 shadow-sm">{t("contact.sent")}</p>}

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.8fr)]">
          <form className="rounded-[24px] border border-slate-200/70 bg-white/95 p-5 shadow-[0_16px_44px_rgba(15,23,42,.08)] sm:p-7" onSubmit={submit} noValidate>
            <div className="mb-6 flex items-center gap-3 border-b border-slate-100 pb-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                <MessageSquareText size={20} />
              </span>
              <h2 className="text-[20px] font-bold text-slate-900">{t("contact.message")}</h2>
            </div>

            <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-700">
                <span className="mb-2 flex items-center gap-2"><UserRound size={15} className="text-emerald-700" /> {t("common.fullName")}</span>
                <input className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-normal text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100" name="name" placeholder={t("common.fullName")} value={form.name} onChange={updateForm} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "contact-name-error" : undefined} />
                {errors.name && <span id="contact-name-error" className="mt-1.5 block text-xs font-normal text-rose-600">{t(errors.name)}</span>}
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                <span className="mb-2 flex items-center gap-2"><Mail size={15} className="text-emerald-700" /> {t("common.email")}</span>
                <input className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-normal text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100" name="email" type="email" placeholder="example@domain.com" value={form.email} onChange={updateForm} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "contact-email-error" : undefined} />
                {errors.email && <span id="contact-email-error" className="mt-1.5 block text-xs font-normal text-rose-600">{t(errors.email)}</span>}
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                <span className="mb-2 flex items-center gap-2"><Phone size={15} className="text-emerald-700" /> {t("common.phone")}</span>
                <input className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-normal text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100" name="phone" type="tel" maxLength="13" placeholder="0911 234 567" value={form.phone} onChange={updateForm} aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? "contact-phone-error" : undefined} />
                {errors.phone && <span id="contact-phone-error" className="mt-1.5 block text-xs font-normal text-rose-600">{t(errors.phone)}</span>}
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                <span className="mb-2 flex items-center gap-2"><MapPin size={15} className="text-emerald-700" /> {t("contact.departmentLabel")}</span>
                <select className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-normal text-slate-800 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100" name="department" value={form.department} onChange={updateForm} aria-invalid={Boolean(errors.department)} aria-describedby={errors.department ? "contact-department-error" : undefined}>
                  <option value="">{t("contact.selectDepartment")}</option>
                  {departments.map((department) => <option key={department.value} value={department.value}>{department.label}</option>)}
                </select>
                {errors.department && <span id="contact-department-error" className="mt-1.5 block text-xs font-normal text-rose-600">{t(errors.department)}</span>}
              </label>
            </div>

            <label className="mt-5 block text-xs font-semibold text-slate-700">
              <span className="mb-2 block">{t("nav.services")}</span>
              <select className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-normal text-slate-800 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100" name="service" value={form.service} onChange={updateForm}>
                <option value="">{t("contact.selectService")}</option>
                {availableServices.map(([service, translationKey]) => <option key={service} value={service}>{t(translationKey)}</option>)}
              </select>
            </label>

            <label className="mt-5 block text-xs font-semibold text-slate-700">
              <span className="mb-2 flex items-center gap-2"><MessageSquareText size={15} className="text-emerald-700" /> {t("contact.message")}</span>
              <textarea className="min-h-36 w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-normal leading-relaxed text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100" name="message" rows="4" placeholder={t("contact.describe")} value={form.message} onChange={updateForm} aria-invalid={Boolean(errors.message)} aria-describedby={errors.message ? "contact-message-error" : undefined} />
              {errors.message && <span id="contact-message-error" className="mt-1.5 block text-xs font-normal text-rose-600">{t(errors.message)}</span>}
            </label>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <button className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-700 to-emerald-500 px-5 text-sm font-bold text-white shadow-sm shadow-emerald-900/10 transition hover:from-emerald-800 hover:to-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 sm:col-span-2" type="submit">
                <Send size={16} /> {t("contact.sendWhatsApp")}
              </button>
              <button className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-5 text-sm font-bold text-sky-800 transition hover:border-sky-300 hover:bg-sky-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700" type="button" onClick={() => sendVia("telegram")}>
                <Send size={16} /> {t("contact.sendTelegram")}
              </button>
              <button className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-5 text-sm font-bold text-emerald-800 transition hover:border-emerald-300 hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700" type="button" onClick={() => sendVia("email")}>
                <Mail size={16} /> {t("contact.sendEmail")}
              </button>
            </div>
          </form>

          <aside className="grid gap-5">
            <section className="rounded-[24px] border border-slate-200/70 bg-white/95 p-5 shadow-[0_12px_32px_rgba(15,23,42,.07)] sm:p-6">
              <h2 className="text-[20px] font-bold text-[#075c54]">{t("contact.visit")}</h2>
              <div className="mt-5 space-y-3">
                <div className="flex items-start gap-3 rounded-2xl bg-emerald-50/70 p-4">
                  <MapPin size={18} className="mt-0.5 shrink-0 text-emerald-700" />
                  <p className="text-sm font-semibold leading-relaxed text-slate-700">{t("contact.clinicAddress")}</p>
                </div>
                <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-4">
                  <Phone size={17} className="shrink-0 text-emerald-700" />
                  <p className="text-sm font-medium text-slate-700">+251975580215</p>
                </div>
                <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-4">
                  <Mail size={17} className="shrink-0 text-emerald-700" />
                  <p className="break-all text-sm font-medium text-slate-700">info@nimonamedical.et</p>
                </div>
              </div>
            </section>

            <iframe
              src="https://www.google.com/maps?q=Bole,+Addis+Ababa,+Ethiopia&output=embed"
              className="h-[250px] w-full rounded-[24px] border border-slate-200/70 shadow-[0_12px_32px_rgba(15,23,42,.07)]"
              title={t("contact.clinicAddress")}
              loading="lazy"
              allowFullScreen
            />

            <section className="rounded-[24px] border border-emerald-100 bg-gradient-to-br from-emerald-100/90 to-cyan-100/90 p-5 shadow-[0_12px_32px_rgba(15,23,42,.06)] sm:p-6">
              <h2 className="flex items-center gap-2 text-[17px] font-bold text-slate-900"><Clock3 size={18} className="text-emerald-800" /> {t("contact.hours")}</h2>
              <p className="mt-2 text-sm font-semibold leading-relaxed text-slate-700">{t("contact.clinicHours")}</p>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
