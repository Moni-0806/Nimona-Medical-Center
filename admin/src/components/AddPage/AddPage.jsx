import { useEffect, useRef, useState } from "react";
import {
  Calendar,
  CheckCircle,
  Eye,
  EyeOff,
  ImagePlus,
  Lock,
  Plus,
  Trash2,
  UserPlus,
  X,
  XCircle,
} from "lucide-react";
import { API_BASE, adminFetch } from "../../config";
import { useI18n } from "../../i18n";

function timeStringToMinutes(t) {
  if (!t) return 0;
  const [hhmm, ampm] = t.split(" ");
  let [h, m] = hhmm.split(":").map(Number);
  if (ampm === "PM" && h !== 12) h += 12;
  if (ampm === "AM" && h === 12) h = 0;
  return h * 60 + m;
}

function formatDateISO(iso, locale) {
  if (!iso) return "";
  const date = new Date(`${iso}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString(locale, {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}

export default function AddPage() {
  const { t, lang } = useI18n();
  const locale = lang === "am" ? "am-ET-u-ca-gregory" : lang === "om" ? "om-ET-u-ca-gregory" : "en-GB";
  const [doctorList, setDoctorList] = useState([]);
  const fileInputRef = useRef(null);

  const [form, setForm] = useState({
    name: "",
    specialization: "",
    imageFile: null,
    imagePreview: "",
    experience: "",
    qualifications: "",
    location: "",
    about: "",
    fee: "",
    success: "",
    patients: "",
    rating: "",
    schedule: {},
    availability: "Available",
    email: "",
    password: "",
  });

  const [slotDate, setSlotDate] = useState("");
  const [slotHour, setSlotHour] = useState("");
  const [slotMinute, setSlotMinute] = useState("00");
  const [slotAmpm, setSlotAmpm] = useState("AM");

  const [toast, setToast] = useState({
    show: false,
    type: "success",
    message: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [today] = useState(() => {
    const d = new Date();
    const tzOffset = d.getTimezoneOffset();
    const local = new Date(d.getTime() - tzOffset * 60000);
    return local.toISOString().split("T")[0];
  });

  useEffect(() => {
    if (!toast.show) return;
    const t = setTimeout(() => setToast((s) => ({ ...s, show: false })), 3000);
    return () => clearTimeout(t);
  }, [toast.show]);

  const showToast = (type, message) => setToast({ show: true, type, message });

  function handleImage(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (form.imagePreview && form.imageFile) {
      try {
        URL.revokeObjectURL(form.imagePreview);
      } catch (err) { }
    }
    setForm((p) => ({
      ...p,
      imageFile: file,
      imagePreview: URL.createObjectURL(file),
    }));
  }

  function removeImage() {
    if (form.imagePreview && form.imageFile) {
      try {
        URL.revokeObjectURL(form.imagePreview);
      } catch (err) { }
    }
    setForm((p) => ({ ...p, imageFile: null, imagePreview: "" }));
    if (fileInputRef.current) {
      try {
        fileInputRef.current.value = "";
      } catch (err) { }
    }
  }

  function addSlotToForm() {
    if (!slotDate || !slotHour) {
      showToast("error", "Select date + time");
      return;
    }
    if (slotDate < today) {
      showToast("error", "Cannot add a slot in the past");
      return;
    }
    const time = `${slotHour}:${slotMinute} ${slotAmpm}`;

    if (slotDate === today) {
      const now = new Date();
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      const slotMinutes = timeStringToMinutes(time);
      if (slotMinutes <= nowMinutes) {
        showToast("error", "Cannot add a time that has already passed today");
        return;
      }
    }

    setForm((f) => {
      const sched = { ...f.schedule };
      if (!sched[slotDate]) sched[slotDate] = [];
      if (!sched[slotDate].includes(time)) sched[slotDate].push(time);

      sched[slotDate] = sched[slotDate].sort(
        (a, b) => timeStringToMinutes(a) - timeStringToMinutes(b),
      );
      return { ...f, schedule: sched };
    });

    setSlotHour("");
    setSlotMinute("00");
  }

  function removeSlot(date, time) {
    setForm((f) => {
      const sched = { ...f.schedule };
      sched[date] = sched[date].filter((t) => t !== time);
      if (!sched[date].length) delete sched[date];
      return { ...f, schedule: sched };
    });
  }

  function getFlatSlots(s) {
    const arr = [];
    Object.keys(s)
      .sort()
      .forEach((d) => {
        s[d].forEach((t) => arr.push({ date: d, time: t }));
      });
    return arr;
  }

  function validate(f) {
    const req = [
      "name",
      "specialization",
      "experience",
      "qualifications",
      "location",
      "about",
      "fee",
      "success",
      "patients",
      "rating",
      "email",
      "password",
    ];

    for (let k of req) if (!f[k]) return false;
    if (!f.imageFile) return false;
    if (!Object.keys(f.schedule).length) return false;
    return true;
  }

  async function handleAdd(e) {
    e.preventDefault();
    if (!validate(form)) {
      showToast("error", "Fill all fields + upload image + add slot");
      return;
    }
    const r = Number(form.rating);
    if (Number.isNaN(r) || r < 1 || r > 5) {
      showToast("error", "Rating must be a number between 1 and 5");
      return;
    }
    setLoading(true);

    try {
      const fd = new FormData();
      fd.append("name", form.name);
      fd.append("specialization", form.specialization || "");
      fd.append("experience", form.experience || "");
      fd.append("qualifications", form.qualifications || "");
      fd.append("location", form.location || "");
      fd.append("about", form.about || "");
      fd.append("fee", form.fee === "" ? "0" : String(form.fee));
      fd.append("success", form.success || "");
      fd.append("patients", form.patients || "");
      fd.append("rating", form.rating === "" ? "0" : String(form.rating));
      fd.append("availability", form.availability || "Available");
      fd.append("email", form.email);
      fd.append("password", form.password);
      fd.append("schedule", JSON.stringify(form.schedule || {}));

      if (form.imageFile) fd.append("image", form.imageFile);

      const res = await adminFetch(`${API_BASE}/api/doctors`, {
        method: "POST",
        body: fd,
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        console.error("Failed to add doctor", { status: res.status, data });
        showToast("error", "Could not add doctor");
        setLoading(false);
        return;
      }

      showToast("success", "Doctor Added Successfully!");

      const doctorFromServer = data?.data
        ? data.data
        : { id: Date.now(), ...form, imageUrl: form.imagePreview };

      setDoctorList((old) => [doctorFromServer, ...old]);

      // cleanup: revoke object URL if used
      if (form.imagePreview && form.imageFile) {
        try {
          URL.revokeObjectURL(form.imagePreview);
        } catch (err) { }
      }

      setForm({
        name: "",
        specialization: "",
        imageFile: null,
        imagePreview: "",
        experience: "",
        qualifications: "",
        location: "",
        about: "",
        fee: "",
        success: "",
        patients: "",
        rating: "",
        schedule: {},
        availability: "Available",
        email: "",
        password: "",
      });

      if (fileInputRef.current) {
        try {
          fileInputRef.current.value = "";
        } catch (err) { }
      }

      setSlotDate("");
      setSlotHour("");
      setSlotMinute("00");
      setShowPassword(false);
    } catch (err) {
      console.error("submit error:", err);
      showToast("error", "Network or server error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="admin-page-shell min-h-[calc(100vh-65px)] bg-[linear-gradient(135deg,#edf8f4_0%,#f8fcfa_54%,#edf4fb_100%)] px-4 py-7 sm:px-6">
      <div className="admin-form-container mx-auto max-w-[960px] space-y-6">
        <header className="flex flex-col gap-4 rounded-[26px] border border-emerald-100/80 bg-gradient-to-br from-white via-white to-emerald-50/80 p-5 shadow-[0_14px_38px_rgba(15,23,42,.06)] sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-lg shadow-emerald-900/15">
              <UserPlus size={25} />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
                {t("Add Doctor")}
              </h1>
              <p className="mt-1 text-sm font-medium text-slate-600">
                {t("Overview of doctors and appointments")}
              </p>
            </div>
          </div>
        </header>

        <form
          onSubmit={handleAdd}
          className="admin-form-card space-y-6 rounded-[26px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_14px_38px_rgba(15,23,42,.06)] sm:p-7"
        >
          {/* Profile Image Card */}
          <section className="admin-compact-card rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4 sm:p-5">
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-emerald-900">
              {t("Upload Profile Image")}
            </p>
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              <div className="admin-no-pad relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-white bg-white text-emerald-600 shadow-md">
                {form.imagePreview ? (
                  <>
                    <img
                      src={form.imagePreview}
                      alt={t("Doctor preview")}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={removeImage}
                      aria-label={t("Remove profile image")}
                      className="admin-icon-btn absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-rose-600 text-white shadow hover:bg-rose-700"
                    >
                      <X size={13} />
                    </button>
                  </>
                ) : (
                  <ImagePlus size={26} strokeWidth={1.7} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImage}
                  className="admin-compact-input w-full max-w-md rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-700 file:px-3.5 file:py-1.5 file:text-xs file:font-bold file:text-white hover:file:bg-emerald-800"
                />
              </div>
            </div>
          </section>

          {/* Doctor Information Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              {t("Full Name")}
              <input
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-sm font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                placeholder={t("Full Name")}
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              />
            </label>
            <label className="grid gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              {t("Specialization")}
              <input
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-sm font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                placeholder={t("Specialization")}
                value={form.specialization}
                onChange={(e) => setForm((p) => ({ ...p, specialization: e.target.value }))}
              />
            </label>
            <label className="grid gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              {t("Location")}
              <input
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-sm font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                placeholder={t("e.g. Addis Ababa")}
                value={form.location}
                onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
              />
            </label>
            <label className="grid gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              {t("Experience")}
              <input
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-sm font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                placeholder={t("Experience")}
                value={form.experience}
                onChange={(e) => setForm((p) => ({ ...p, experience: e.target.value }))}
              />
            </label>
            <label className="grid gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              {t("Qualifications")}
              <input
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-sm font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                placeholder={t("Qualifications")}
                value={form.qualifications}
                onChange={(e) => setForm((p) => ({ ...p, qualifications: e.target.value }))}
              />
            </label>
            <label className="grid gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              {t("Consultation Fee (ETB)")}
              <input
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-sm font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                placeholder={t("Consultation Fee")}
                type="number"
                min="0"
                value={form.fee}
                onChange={(e) => setForm((p) => ({ ...p, fee: e.target.value }))}
              />
            </label>
            <label className="grid gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              {t("Rating (1.0 - 5.0)")}
              <input
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-sm font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                placeholder={t("Rating (1.0 - 5.0)")}
                type="number"
                min={1}
                max={5}
                step={0.1}
                value={form.rating}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === "") {
                    setForm((p) => ({ ...p, rating: "" }));
                    return;
                  }
                  const n = Number(v);
                  if (Number.isNaN(n)) return;
                  const clamped = Math.max(1, Math.min(5, n));
                  const fixed = Math.round(clamped * 10) / 10;
                  setForm((p) => ({ ...p, rating: fixed.toString() }));
                }}
                onBlur={() => {
                  setForm((p) => {
                    if (!p.rating) return p;
                    const n = Number(p.rating);
                    if (Number.isNaN(n)) return { ...p, rating: "" };
                    const clamped = Math.max(1, Math.min(5, n));
                    return { ...p, rating: clamped.toFixed(1) };
                  });
                }}
              />
            </label>
            <label className="grid gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              {t("Patients")}
              <input
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-sm font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                placeholder={t("Patients")}
                type="number"
                min="0"
                value={form.patients}
                onChange={(e) => setForm((p) => ({ ...p, patients: e.target.value }))}
              />
            </label>
            <label className="grid gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              {t("Success Rate")}
              <input
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-sm font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                placeholder={t("Success Rate")}
                type="number"
                min="0"
                max="100"
                value={form.success}
                onChange={(e) => setForm((p) => ({ ...p, success: e.target.value }))}
              />
            </label>
            <label className="grid gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              {t("Availability")}
              <select
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                value={form.availability}
                onChange={(e) => setForm((p) => ({ ...p, availability: e.target.value }))}
              >
                <option value="Available">{t("Available")}</option>
                <option value="Unavailable">{t("Unavailable")}</option>
              </select>
            </label>

            {/* Account Credentials */}
            <div className="admin-compact-card grid gap-4 rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4 sm:col-span-2 sm:grid-cols-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-900 sm:col-span-2">
                <Lock size={14} className="text-emerald-700" />
                <span>{t("Doctor Email")} &amp; {t("Doctor Password")}</span>
              </div>
              <label className="grid gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                {t("Doctor Email")}
                <input
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 text-sm font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                  placeholder={t("Doctor Email")}
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                />
              </label>
              <label className="grid gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                {t("Doctor Password")}
                <div className="relative">
                  <input
                    className="w-full rounded-xl border border-slate-200 bg-white pl-4 pr-11 text-sm font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                    placeholder={t("Doctor Password")}
                    type={showPassword ? "text" : "password"}
                    value={form.password}
                    onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="admin-icon-btn absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
            </div>

            <label className="grid gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 sm:col-span-2">
              {t("About Doctor")}
              <textarea
                className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                placeholder={t("About doctor")}
                rows={3}
                value={form.about}
                onChange={(e) => setForm((p) => ({ ...p, about: e.target.value }))}
              />
            </label>
          </div>

          {/* Schedule Slots */}
          <div className="admin-compact-card rounded-2xl border border-emerald-100 bg-emerald-50/55 p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <Calendar size={18} />
              </span>
              <p className="text-sm font-bold text-slate-900">
                {t("Add Schedule Slots")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="date"
                aria-label={t("Date")}
                value={slotDate}
                min={today}
                onChange={(e) => setSlotDate(e.target.value)}
                className="admin-compact-input rounded-xl border border-emerald-200 bg-white px-3.5 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
              />

              <select
                aria-label={t("Hour")}
                value={slotHour}
                onChange={(e) => setSlotHour(e.target.value)}
                className="admin-compact-select rounded-xl border border-emerald-200 bg-white px-3.5 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
              >
                <option value="">{t("Hour")}</option>
                {Array.from({ length: 12 }).map((_, i) => (
                  <option key={i} value={String(i + 1)}>
                    {i + 1}
                  </option>
                ))}
              </select>

              <select
                aria-label={t("Minute")}
                value={slotMinute}
                onChange={(e) => setSlotMinute(e.target.value)}
                className="admin-compact-select rounded-xl border border-emerald-200 bg-white px-3.5 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
              >
                {Array.from({ length: 60 }).map((_, i) => (
                  <option key={i} value={String(i).padStart(2, "0")}>
                    {String(i).padStart(2, "0")}
                  </option>
                ))}
              </select>

              <select
                aria-label={t("AM/PM")}
                value={slotAmpm}
                onChange={(e) => setSlotAmpm(e.target.value)}
                className="admin-compact-select rounded-xl border border-emerald-200 bg-white px-3.5 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
              >
                <option>AM</option>
                <option>PM</option>
              </select>

              <button
                type="button"
                onClick={addSlotToForm}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-700 to-emerald-600 px-4 text-sm font-bold text-white shadow-sm transition hover:from-emerald-800 hover:to-emerald-700"
              >
                <Plus size={17} /> {t("Add Slot")}
              </button>
            </div>

            {getFlatSlots(form.schedule).length > 0 && (
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {getFlatSlots(form.schedule).map(({ date, time }) => (
                  <div
                    key={date + time}
                    className="admin-compact-card flex items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs"
                  >
                    <span>
                      {formatDateISO(date, locale)} — {time}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeSlot(date, time)}
                      className="admin-icon-btn flex h-8 w-8 items-center justify-center rounded-lg text-rose-500 transition hover:bg-rose-50 hover:text-rose-700"
                      aria-label={`${t("Remove slot")} ${date} ${time}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-700 to-emerald-600 px-8 text-sm font-bold text-white shadow-md transition hover:from-emerald-800 hover:to-emerald-700 disabled:opacity-50 sm:w-auto"
            >
              <UserPlus size={17} />
              {loading ? t("Saving...") : t("Add Doctor")}
            </button>
          </div>
        </form>
      </div>

      {/* TOAST */}
      {toast.show && (
        <div
          className={`fixed right-4 top-20 z-50 flex items-center gap-3 rounded-2xl border px-4 py-3.5 text-sm font-semibold shadow-lg backdrop-blur ${
            toast.type === "success"
              ? "border-emerald-200 bg-emerald-50/95 text-emerald-800"
              : "border-rose-200 bg-rose-50/95 text-rose-800"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle size={20} className="shrink-0" />
          ) : (
            <XCircle size={20} className="shrink-0" />
          )}
          <span>{t(toast.message)}</span>
        </div>
      )}
    </main>
  );
}
