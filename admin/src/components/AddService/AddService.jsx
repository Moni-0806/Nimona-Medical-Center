import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import {
  CalendarDays,
  CheckCircle,
  ImagePlus,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import { API_BASE, adminFetch } from "../../config";
import { useI18n } from "../../i18n";
import { useNotifications } from "../../notifications/notificationContext";

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatSlot(dateValue, timeValue) {
  const [, month, day] = String(dateValue).split("-").map(Number);
  const year = String(dateValue).split("-")[0];
  const monthName = MONTH_SHORT[(month || 1) - 1] || MONTH_SHORT[0];
  const [hours, minutes] = timeValue.split(":").map(Number);
  const suffix = hours >= 12 ? "PM" : "AM";
  const hour = hours % 12 || 12;
  return `${String(day).padStart(2, "0")} ${monthName} ${year} • ${String(hour).padStart(2, "0")}:${String(
    minutes,
  ).padStart(2, "0")} ${suffix}`;
}

export default function AddService() {
  const { t, lang } = useI18n();
  const notify = useNotifications();
  const { serviceId } = useParams();
  const fileRef = useRef(null);
  const [serviceName, setServiceName] = useState("");
  const [about, setAbout] = useState("");
  const [price, setPrice] = useState("");
  const [availability, setAvailability] = useState("available");
  const [instructions, setInstructions] = useState([""]);
  const [slots, setSlots] = useState([]);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [removeImage, setRemoveImage] = useState(false);
  const [slotDay, setSlotDay] = useState("");
  const [slotMonth, setSlotMonth] = useState("");
  const [slotYear, setSlotYear] = useState(String(new Date().getFullYear()));
  const [slotHour, setSlotHour] = useState("09");
  const [slotMinute, setSlotMinute] = useState("00");
  const [slotPeriod, setSlotPeriod] = useState("AM");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    return () => {
      if (imagePreview.startsWith("blob:")) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  useEffect(() => {
    if (!serviceId) return undefined;
    let active = true;
    async function loadService() {
      try {
        const response = await adminFetch(`${API_BASE}/api/services/${serviceId}`);
        if (!response.ok) throw new Error(`Load failed (${response.status})`);
        const body = await response.json();
        const service = body.data || body;
        if (!active) return;
        setServiceName(service.name || "");
        setAbout(service.about || service.description || "");
        setPrice(String(service.price ?? ""));
        setAvailability(service.available === false ? "unavailable" : "available");
        setInstructions(
          Array.isArray(service.instructions) && service.instructions.length
            ? service.instructions
            : [""],
        );
        setSlots(Array.isArray(service.slots) ? service.slots : []);
        setImagePreview(service.imageUrl || "");
      } catch {
        if (active) setError("Could not load service");
      }
    }
    loadService();
    return () => {
      active = false;
    };
  }, [serviceId]);

  function addSlot() {
    if (!slotDay || !slotMonth || !slotYear || !slotHour || !slotMinute) {
      setError("Choose a date and time for the slot.");
      return;
    }
    const day = Number(slotDay);
    const month = Number(slotMonth);
    const year = Number(slotYear);
    const monthDate = new Date(year, month - 1, day);
    if (
      monthDate.getFullYear() !== year ||
      monthDate.getMonth() !== month - 1 ||
      monthDate.getDate() !== day
    ) {
      setError("Choose a valid date.");
      return;
    }

    const hour24 = (Number(slotHour) % 12) + (slotPeriod === "PM" ? 12 : 0);
    const slotTime = `${String(hour24).padStart(2, "0")}:${slotMinute}`;
    const slotDate = `${slotYear}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const dateTime = new Date(year, month - 1, day, hour24, Number(slotMinute));
    if (dateTime <= new Date()) {
      setError("Choose a future date and time.");
      return;
    }
    const slot = formatSlot(slotDate, slotTime);
    setSlots((current) =>
      current.includes(slot) ? current : [...current, slot],
    );
    setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!serviceName.trim() || !about.trim() || !price || !slots.length) {
      setError("Complete the required fields and add at least one slot.");
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("name", serviceName.trim());
      formData.append("about", about.trim());
      formData.append("price", String(price).replace(/[^\d.-]/g, ""));
      formData.append("availability", availability);
      formData.append("instructions", JSON.stringify(instructions));
      formData.append("slots", JSON.stringify(slots));
      if (imageFile) formData.append("image", imageFile);
      if (removeImage) formData.append("removeImage", "true");

      const response = await adminFetch(
        serviceId
          ? `${API_BASE}/api/services/${serviceId}`
          : `${API_BASE}/api/services`,
        { method: serviceId ? "PUT" : "POST", body: formData },
      );
      if (!response.ok) {
        throw new Error("Could not save service");
      }
      const msg = serviceId ? "Service updated." : "Service added.";
      setMessage(msg);
      notify.success(t(msg));
      if (!serviceId) {
        setServiceName("");
        setAbout("");
        setPrice("");
        setAvailability("available");
        setInstructions([""]);
        setSlots([]);
        setImageFile(null);
        setImagePreview("");
        if (fileRef.current) fileRef.current.value = "";
      }
    } catch {
      setError("Could not save service");
      notify.error(t("Could not save service"));
    } finally {
      setLoading(false);
    }
  }

  function resetForm() {
    setServiceName("");
    setAbout("");
    setPrice("");
    setAvailability("available");
    setInstructions([""]);
    setSlots([]);
    setImageFile(null);
    setImagePreview("");
    setRemoveImage(false);
    setSlotDay("");
    setSlotMonth("");
    setSlotYear(String(new Date().getFullYear()));
    setSlotHour("09");
    setSlotMinute("00");
    setSlotPeriod("AM");
    setError("");
    setMessage("");
    if (fileRef.current) fileRef.current.value = "";
  }

  return (
    <main className="admin-page-shell min-h-[calc(100vh-65px)] bg-[linear-gradient(135deg,#edf8f4_0%,#f8fcfa_54%,#edf4fb_100%)] px-4 py-7 sm:px-6">
      <div className="admin-form-container mx-auto max-w-[960px]">
        <form
          onSubmit={handleSubmit}
          className="admin-form-card space-y-6 rounded-[26px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_14px_38px_rgba(15,23,42,.06)] sm:p-7"
        >
          <header className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-md shadow-emerald-900/15">
                <CalendarDays size={22} />
              </span>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[28px]">
                  {t(serviceId ? "Edit Service" : "Add Service")}
                </h1>
                <p className="mt-1 text-sm font-medium text-slate-600">
                  {t("Create a service listing with details and available time slots.")}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {!serviceId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                >
                  <RotateCcw size={15} /> {t("Reset")}
                </button>
              )}
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-700 to-emerald-600 px-5 text-sm font-bold text-white shadow-sm transition hover:from-emerald-800 hover:to-emerald-700 disabled:opacity-60"
              >
                <Save size={15} />
                {loading ? t("Saving...") : t("Save Service")}
              </button>
            </div>
          </header>

          {error && (
            <p
              role="alert"
              className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800"
            >
              {t(error)}
            </p>
          )}
          {message && (
            <p
              role="status"
              className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800"
            >
              {t(message)}
            </p>
          )}

          <div className="grid gap-6 md:grid-cols-[240px_1fr]">
            <section className="admin-compact-card flex flex-col justify-between rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
              <div className="admin-no-pad flex h-44 items-center justify-center overflow-hidden rounded-xl border border-emerald-100 bg-white">
                {imagePreview ? (
                  <img
                    src={imagePreview}
                    alt={t("Service image")}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 px-3 text-center text-emerald-700">
                    <ImagePlus size={28} strokeWidth={1.7} />
                    <span className="text-xs font-bold">{t("Service image")}</span>
                    <span className="text-xs text-slate-500">
                      {t(serviceId ? "Optional" : "Recommended")}
                    </span>
                  </div>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                aria-label={t("Upload service image")}
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  setImageFile(file);
                  setImagePreview(URL.createObjectURL(file));
                  setRemoveImage(false);
                }}
              />
              <div className="mt-3 space-y-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 text-xs font-bold text-emerald-800 shadow-2xs transition hover:border-emerald-300 hover:bg-emerald-50"
                >
                  <Plus size={15} /> {t("Upload Image")}
                </button>
                {imagePreview && (
                  <button
                    type="button"
                    onClick={() => {
                      setImagePreview("");
                      setImageFile(null);
                      setRemoveImage(Boolean(serviceId));
                      if (fileRef.current) fileRef.current.value = "";
                    }}
                    className="admin-chip-btn w-full rounded-xl border border-rose-200 bg-rose-50/70 px-3 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
                  >
                    {t("Remove image")}
                  </button>
                )}
              </div>
            </section>

            <div className="grid content-start gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                {t("Service name *")}
                <input
                  value={serviceName}
                  onChange={(event) => setServiceName(event.target.value)}
                  placeholder={t("e.g. General Consultation")}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-sm font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                  required
                />
              </label>
              <label className="grid gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                {t("Price (ETB) *")}
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                  placeholder={t("Price (ETB)")}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-sm font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                  required
                />
              </label>
              <label className="grid gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 sm:col-span-2">
                {t("Availability")}
                <select
                  value={availability}
                  onChange={(event) => setAvailability(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 text-sm font-medium text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                >
                  <option value="available">{t("Available")}</option>
                  <option value="unavailable">{t("Unavailable")}</option>
                </select>
              </label>
              <label className="grid gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 sm:col-span-2">
                {t("About this service")}
                <textarea
                  rows={3}
                  value={about}
                  onChange={(event) => setAbout(event.target.value)}
                  placeholder={t("Short description")}
                  className="w-full resize-y rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                  required
                />
              </label>
            </div>
          </div>

          <section className="admin-compact-card space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                {t("Instructions (point wise)")}
              </h2>
              <button
                type="button"
                onClick={() => setInstructions((current) => [...current, ""])}
                className="admin-chip-btn inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
              >
                <Plus size={14} /> {t("Add")}
              </button>
            </div>
            <div className="space-y-2.5">
              {instructions.map((instruction, index) => (
                <div
                  key={index}
                  className="admin-no-pad flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-1 shadow-2xs"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-xs font-bold text-emerald-800">
                    {index + 1}
                  </span>
                  <input
                    value={instruction}
                    onChange={(event) =>
                      setInstructions((current) =>
                        current.map((item, itemIndex) =>
                          itemIndex === index ? event.target.value : item,
                        ),
                      )
                    }
                    placeholder={`${t("Instruction")} ${index + 1}`}
                    className="admin-compact-input min-w-0 flex-1 bg-transparent px-1 text-sm text-slate-800 outline-none placeholder:text-slate-400"
                  />
                  {instructions.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setInstructions((current) =>
                          current.filter((_, itemIndex) => itemIndex !== index),
                        )
                      }
                      aria-label={`${t("Remove instruction")} ${index + 1}`}
                      className="admin-icon-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-rose-600 transition hover:bg-rose-50"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="admin-compact-card space-y-4 rounded-2xl border border-emerald-100 bg-emerald-50/55 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <CalendarDays size={17} className="text-emerald-700" />{" "}
                {t("Slots & Schedule")}
              </h2>
              <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-emerald-800 shadow-2xs">
                {t("{count} slots added").replace("{count}", String(slots.length))}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <label className="grid gap-1 text-xs font-semibold text-slate-600">
                {t("Day")}
                <select
                  value={slotDay}
                  onChange={(event) => setSlotDay(event.target.value)}
                  className="admin-compact-select rounded-xl border border-emerald-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                >
                  <option value="">{t("Day")}</option>
                  {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => (
                    <option key={day} value={String(day)}>
                      {day}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold text-slate-600">
                {t("Month")}
                <select
                  value={slotMonth}
                  onChange={(event) => setSlotMonth(event.target.value)}
                  className="admin-compact-select rounded-xl border border-emerald-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                >
                  <option value="">{t("Month")}</option>
                  {[
                    "January",
                    "February",
                    "March",
                    "April",
                    "May",
                    "June",
                    "July",
                    "August",
                    "September",
                    "October",
                    "November",
                    "December",
                  ].map((month, index) => (
                    <option key={month} value={String(index + 1)}>
                      {new Date(2024, index, 1).toLocaleDateString(
                        lang === "am"
                          ? "am-ET-u-ca-gregory"
                          : lang === "om"
                            ? "om-ET-u-ca-gregory"
                            : "en-GB",
                        { month: "short" },
                      )}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold text-slate-600">
                {t("Year")}
                <select
                  value={slotYear}
                  onChange={(event) => setSlotYear(event.target.value)}
                  className="admin-compact-select rounded-xl border border-emerald-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                >
                  {Array.from({ length: 8 }, (_, index) => new Date().getFullYear() + index).map(
                    (year) => (
                      <option key={year} value={String(year)}>
                        {year}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold text-slate-600">
                {t("Hour")}
                <select
                  value={slotHour}
                  onChange={(event) => setSlotHour(event.target.value)}
                  className="admin-compact-select rounded-xl border border-emerald-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                >
                  {Array.from({ length: 12 }, (_, index) =>
                    String(index + 1).padStart(2, "0"),
                  ).map((hour) => (
                    <option key={hour} value={hour}>
                      {hour}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold text-slate-600">
                {t("Minute")}
                <select
                  value={slotMinute}
                  onChange={(event) => setSlotMinute(event.target.value)}
                  className="admin-compact-select rounded-xl border border-emerald-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                >
                  {Array.from({ length: 60 }, (_, index) =>
                    String(index).padStart(2, "0"),
                  ).map((minute) => (
                    <option key={minute} value={minute}>
                      {minute}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold text-slate-600">
                {t("AM/PM")}
                <select
                  value={slotPeriod}
                  onChange={(event) => setSlotPeriod(event.target.value)}
                  className="admin-compact-select rounded-xl border border-emerald-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                >
                  <option value="AM">AM</option>
                  <option value="PM">PM</option>
                </select>
              </label>
            </div>

            <button
              type="button"
              onClick={addSlot}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-700 to-teal-600 px-5 text-sm font-bold text-white shadow-sm transition hover:from-emerald-800 hover:to-teal-700"
            >
              <Plus size={16} /> {t("Add This Time Slot")}
            </button>

            <div className="border-t border-emerald-100 pt-3">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                {t("Added Slots")} ({slots.length})
              </p>
              {slots.length > 0 ? (
                <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {slots.map((slot, index) => (
                    <div
                      key={`${slot}-${index}`}
                      className="admin-compact-card flex items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs"
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <CheckCircle size={14} className="shrink-0 text-emerald-700" />
                        <span className="truncate">{slot}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setSlots((current) =>
                            current.filter((_, itemIndex) => itemIndex !== index),
                          )
                        }
                        aria-label={`${t("Remove slot")} ${slot}`}
                        className="admin-icon-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-rose-600 transition hover:bg-rose-50 hover:text-rose-800"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs italic leading-relaxed text-slate-500">
                  {t("No slots added yet.")} {t("Select a time and click")} "{t("Add This Time Slot")}"
                </p>
              )}
            </div>
          </section>
        </form>
      </div>
    </main>
  );
}
