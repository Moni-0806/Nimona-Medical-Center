import { createElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Banknote,
  Briefcase,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import DoctorNavbar from "../Navbar/Navbar";
import { API_BASE as CONFIGURED_API_BASE } from "../../config/api";
import { getLocalizedField } from "../../i18nUtils.js";
import { useI18n } from "../../i18n.jsx";

const STORAGE_KEY = "doctorToken_v1";
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function parse12HourTimeToMinutes(t) {
  if (!t) return 0;
  const match = String(t)
    .trim()
    .match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return 0;
  let h = Number(match[1]) % 12;
  const m = Number(match[2]);
  if ((match[3] || "").toUpperCase() === "PM") h += 12;
  return h * 60 + m;
}

function formatTimeFromInput(time24) {
  if (!time24) return "";
  const [h, m] = time24.split(":");
  let hr = Number(h);
  const ampm = hr >= 12 ? "PM" : "AM";
  hr = hr % 12 || 12;
  return `${String(hr).padStart(2, "0")}:${m} ${ampm}`;
}

function dedupeAndSortSchedule(schedule = {}) {
  const out = {};
  Object.entries(schedule || {}).forEach(([date, slots]) => {
    if (!Array.isArray(slots)) return;
    const uniq = Array.from(
      new Set(slots.map((s) => String(s).trim()).filter(Boolean)),
    );
    uniq.sort(
      (a, b) => parse12HourTimeToMinutes(a) - parse12HourTimeToMinutes(b),
    );
    out[date] = uniq;
  });
  return out;
}

function normalizeDoctorRecord(raw = {}) {
  const d = { ...raw };
  d.name = d.name ?? "";
  d.email = d.email ?? "";
  d.specialization = d.specialization ?? "";
  d.experience = d.experience ?? "";
  d.qualifications = d.qualifications ?? "";
  d.location = d.location ?? "";
  d.about = d.about ?? "";
  d.patients = d.patients ?? "";
  d.success = d.success ?? "";
  d.fee = d.fee ?? d.fees ?? 0;
  d.rating = d.rating ?? 0;
  d.availability =
    String(d.availability || "Available").toLowerCase() === "unavailable"
      ? "Unavailable"
      : "Available";
  d.schedule = dedupeAndSortSchedule(d.schedule || {});
  d.imageUrl = d.imageUrl || d.image || "";
  return d;
}

function getLocalTodayIso() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().split("T")[0];
}

function getInitials(name) {
  const parts = String(name || "")
    .replace(/^dr\.?\s+/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "DR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function serializeProfileSnapshot(d) {
  if (!d) return "";
  return JSON.stringify({
    name: String(d.name ?? ""),
    email: String(d.email ?? "").trim().toLowerCase(),
    specialization: String(d.specialization ?? ""),
    experience: String(d.experience ?? ""),
    qualifications: String(d.qualifications ?? ""),
    location: String(d.location ?? ""),
    about: String(d.about ?? ""),
    patients: String(d.patients ?? ""),
    success: String(d.success ?? ""),
    fee: String(d.fee ?? ""),
    rating: String(d.rating ?? ""),
    availability: String(d.availability ?? "Available"),
    schedule: d.schedule || {},
    imageUrl: String(d.imageUrl ?? ""),
  });
}

export default function EditProfilePage({ apiBase }) {
  const { t, lang } = useI18n();
  const { doctorId: id } = useParams();
  const API_BASE = `${apiBase || CONFIGURED_API_BASE}/api/doctors`;
  const fileInputRef = useRef(null);

  const [doc, setDoc] = useState(null);
  const [initialDoc, setInitialDoc] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [imageError, setImageError] = useState(false);
  const [localImageFile, setLocalImageFile] = useState(null);
  const [removeImageFlag, setRemoveImageFlag] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [bannerStatus, setBannerStatus] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasToken, setHasToken] = useState(() =>
    Boolean(localStorage.getItem(STORAGE_KEY)),
  );

  const addToast = useCallback((text, type = "success") => {
    const idt = Date.now() + Math.random();
    setToasts((prev) => [{ id: idt, text, type }, ...prev.slice(0, 2)]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== idt));
    }, 3500);
  }, []);

  useEffect(() => {
    const syncAuth = () =>
      setHasToken(Boolean(localStorage.getItem(STORAGE_KEY)));
    window.addEventListener("doctor-auth-changed", syncAuth);
    window.addEventListener("storage", syncAuth);
    return () => {
      window.removeEventListener("doctor-auth-changed", syncAuth);
      window.removeEventListener("storage", syncAuth);
    };
  }, []);

  const loadDoctor = useCallback(
    async ({ isReset = false } = {}) => {
      if (!id) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const res = await fetch(`${API_BASE}/${encodeURIComponent(id)}`);
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            json?.message ||
              (isReset ? t("docEdit.resetFailed") : t("docEdit.loadingError")),
          );
        }
        const normalized = normalizeDoctorRecord(json.data || json.doctor || json);
        setDoc(normalized);
        setInitialDoc(normalized);
        setImagePreview((prev) => {
          if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
          return normalized.imageUrl || "";
        });
        setImageError(false);
        setLocalImageFile(null);
        setRemoveImageFlag(false);
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setFieldErrors({});
        setBannerStatus(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        if (isReset) addToast(t("docEdit.resetSuccess"), "info");
      } catch (err) {
        console.error("fetchDoctor error:", err);
        addToast(
          isReset ? t("docEdit.resetFailed") : t("docEdit.loadingError"),
          "error",
        );
      } finally {
        setLoading(false);
      }
    },
    [API_BASE, id, addToast, t],
  );

  useEffect(() => {
    loadDoctor();
  }, [loadDoctor]);

  useEffect(
    () => () => {
      if (imagePreview && imagePreview.startsWith("blob:")) {
        URL.revokeObjectURL(imagePreview);
      }
    },
    [imagePreview],
  );

  const emailChanged = useMemo(() => {
    if (!doc || !initialDoc) return false;
    return (
      String(doc.email || "").trim().toLowerCase() !==
      String(initialDoc.email || "").trim().toLowerCase()
    );
  }, [doc, initialDoc]);

  const requiresCurrentPassword = emailChanged || newPassword.length > 0;

  const hasUnsavedChanges = useMemo(() => {
    if (!doc || !initialDoc) return false;
    if (localImageFile || removeImageFlag || newPassword.length > 0) return true;
    return (
      serializeProfileSnapshot(doc) !== serializeProfileSnapshot(initialDoc)
    );
  }, [doc, initialDoc, localImageFile, removeImageFlag, newPassword]);

  const updateField = (field, value) => {
    setDoc((prev) => (prev ? { ...prev, [field]: value } : prev));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      addToast(t("docEdit.invalidImageType"), "error");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      addToast(t("docEdit.imageTooLarge"), "error");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (imagePreview && imagePreview.startsWith("blob:")) {
      URL.revokeObjectURL(imagePreview);
    }
    const url = URL.createObjectURL(file);
    setImagePreview(url);
    setImageError(false);
    setLocalImageFile(file);
    setRemoveImageFlag(false);
    addToast(t("docEdit.imageUpdated"), "success");
  };

  const handleRemoveImage = () => {
    if (imagePreview && imagePreview.startsWith("blob:")) {
      URL.revokeObjectURL(imagePreview);
    }
    setImagePreview("");
    setImageError(false);
    setLocalImageFile(null);
    setRemoveImageFlag(true);
    setDoc((prev) => (prev ? { ...prev, imageUrl: "" } : prev));
    if (fileInputRef.current) fileInputRef.current.value = "";
    addToast(t("docEdit.imageRemoved"), "info");
  };

  const toggleAvailability = () => {
    setDoc((prev) => {
      if (!prev) return prev;
      const isCurrentlyAvailable = prev.availability === "Available";
      return {
        ...prev,
        availability: isCurrentlyAvailable ? "Unavailable" : "Available",
      };
    });
    addToast(t("docEdit.availabilityToggled"), "info");
  };

  const addDate = (dateStr) => {
    if (!dateStr || !doc) return;
    if (doc.schedule?.[dateStr]) {
      addToast(t("docEdit.dateExists"), "error");
      return;
    }
    setDoc((prev) => ({
      ...prev,
      schedule: { ...(prev.schedule || {}), [dateStr]: [] },
    }));
    addToast(t("docEdit.dateAdded"), "success");
  };

  const addSlot = (dateStr, time24) => {
    if (!dateStr || !time24 || !doc) return false;
    const formatted = formatTimeFromInput(time24);
    const existing = doc.schedule?.[dateStr] || [];
    if (existing.includes(formatted)) {
      addToast(t("docEdit.slotExists"), "error");
      return false;
    }
    const nextArr = [...existing, formatted].sort(
      (a, b) => parse12HourTimeToMinutes(a) - parse12HourTimeToMinutes(b),
    );
    setDoc((prev) => ({
      ...prev,
      schedule: { ...(prev.schedule || {}), [dateStr]: nextArr },
    }));
    addToast(t("docEdit.slotAdded"), "success");
    return true;
  };

  const removeSlot = (dateStr, slot) => {
    setDoc((prev) => {
      if (!prev) return prev;
      const next = (prev.schedule?.[dateStr] || []).filter((s) => s !== slot);
      return {
        ...prev,
        schedule: { ...(prev.schedule || {}), [dateStr]: next },
      };
    });
    addToast(t("docEdit.slotRemoved"), "info");
  };

  const removeDate = (dateStr) => {
    setDoc((prev) => {
      if (!prev) return prev;
      const clone = { ...(prev.schedule || {}) };
      delete clone[dateStr];
      return { ...prev, schedule: clone };
    });
    addToast(t("docEdit.dateRemoved"), "info");
  };

  const validateForm = () => {
    if (!doc) return {};
    const errors = {};
    const trimmedName = String(doc.name || "").trim();
    const trimmedEmail = String(doc.email || "").trim().toLowerCase();

    if (!trimmedName) {
      errors.name = t("docEdit.validationNameRequired");
    }
    if (!trimmedEmail) {
      errors.email = t("docEdit.validationEmailRequired");
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = t("docEdit.validationEmailInvalid");
    }

    if (doc.fee !== "" && doc.fee !== null && doc.fee !== undefined) {
      const feeNum = Number(doc.fee);
      if (!Number.isFinite(feeNum) || feeNum < 0) {
        errors.fee = t("docEdit.validationFeeInvalid");
      }
    }

    if (doc.rating !== "" && doc.rating !== null && doc.rating !== undefined) {
      const ratingNum = Number(doc.rating);
      if (!Number.isFinite(ratingNum) || ratingNum < 0 || ratingNum > 5) {
        errors.rating = t("docEdit.validationRatingInvalid");
      }
    }

    if (newPassword.length > 0) {
      if (newPassword.length < 6 || !newPassword.trim()) {
        errors.password = t("docEdit.validationPasswordLength");
      }
      if (confirmPassword !== newPassword) {
        errors.confirmPassword = t("docEdit.validationPasswordMismatch");
      }
    }

    if (requiresCurrentPassword && !currentPassword) {
      errors.currentPassword = t("docEdit.validationCurrentPasswordRequired");
    }

    return errors;
  };

  const handleSave = async (event) => {
    if (event) event.preventDefault();
    if (!doc || saving) return;

    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const firstError = Object.values(errors)[0];
      setBannerStatus({ type: "error", text: firstError });
      addToast(firstError, "error");
      return;
    }

    const token = localStorage.getItem(STORAGE_KEY);
    if (!token) {
      setHasToken(false);
      const msg = t("docEdit.authRequired");
      setBannerStatus({ type: "error", text: msg });
      addToast(msg, "error");
      return;
    }

    setSaving(true);
    setFieldErrors({});
    setBannerStatus({ type: "saving", text: t("docEdit.saving") });

    try {
      const form = new FormData();
      form.append("name", String(doc.name || "").trim());
      form.append("email", String(doc.email || "").trim().toLowerCase());
      form.append("specialization", String(doc.specialization || "").trim());
      form.append("experience", String(doc.experience || "").trim());
      form.append("qualifications", String(doc.qualifications || "").trim());
      form.append("location", String(doc.location || "").trim());
      form.append("about", String(doc.about || "").trim());
      form.append("patients", String(doc.patients ?? "").trim());
      form.append("success", String(doc.success ?? "").trim());
      form.append("availability", doc.availability || "Available");
      form.append("fee", doc.fee === "" ? "0" : String(doc.fee));
      form.append("rating", doc.rating === "" ? "0" : String(doc.rating));
      form.append("schedule", JSON.stringify(doc.schedule || {}));

      if (requiresCurrentPassword) {
        form.append("currentPassword", currentPassword);
      }
      if (newPassword.length > 0) {
        form.append("password", newPassword);
        form.append("confirmPassword", confirmPassword);
      }

      if (localImageFile) {
        form.append("image", localImageFile);
      } else if (removeImageFlag) {
        form.append("removeImage", "true");
      } else if (doc.imageUrl && !doc.imageUrl.startsWith("blob:")) {
        form.append("imageUrl", doc.imageUrl);
      }

      const res = await fetch(`${API_BASE}/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          setHasToken(false);
        }
        if (json?.field) {
          setFieldErrors((prev) => ({
            ...prev,
            [json.field]: json.message || t("docEdit.saveFailed"),
          }));
        }
        throw new Error(json?.message || t("docEdit.saveFailed"));
      }

      if (json?.token) {
        localStorage.setItem(STORAGE_KEY, json.token);
        window.dispatchEvent(new Event("doctor-auth-changed"));
        setHasToken(true);
      }

      const updated = normalizeDoctorRecord(json.data || json.doctor || json);
      setDoc(updated);
      setInitialDoc(updated);
      setLocalImageFile(null);
      setRemoveImageFlag(false);
      setImageError(false);
      setImagePreview((prev) => {
        if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
        return updated.imageUrl || "";
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setFieldErrors({});
      if (fileInputRef.current) fileInputRef.current.value = "";

      setBannerStatus({ type: "success", text: t("docEdit.saved") });
      addToast(t("docEdit.saved"), "success");
      setTimeout(() => {
        setBannerStatus((prev) => (prev?.type === "success" ? null : prev));
      }, 3000);
    } catch (err) {
      console.error("handleSave error:", err);
      const message = err?.message || t("docEdit.saveFailed");
      setBannerStatus({ type: "error", text: message });
      addToast(message, "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[linear-gradient(135deg,#edf8f4_0%,#f8fcfa_54%,#edf4fb_100%)]">
        <DoctorNavbar />
        <main className="doctor-edit-profile flex min-h-[calc(100vh-72px)] items-center justify-center px-4">
          <div className="rounded-3xl border border-emerald-100 bg-white/95 px-10 py-8 text-center shadow-[0_14px_38px_rgba(15,23,42,.06)]">
            <div className="mx-auto mb-4 h-11 w-11 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
            <p className="text-sm font-semibold text-slate-600">
              {t("docEdit.loading")}
            </p>
          </div>
        </main>
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="min-h-screen bg-[linear-gradient(135deg,#edf8f4_0%,#f8fcfa_54%,#edf4fb_100%)]">
        <DoctorNavbar />
        <main className="doctor-edit-profile flex min-h-[calc(100vh-72px)] items-center justify-center px-4">
          <div className="max-w-md rounded-3xl border border-rose-100 bg-white p-8 text-center shadow-lg">
            <AlertCircle className="mx-auto mb-3 h-10 w-10 text-rose-500" />
            <p className="text-base font-bold text-slate-900">
              {t("docEdit.notFound")}
            </p>
            <Link
              to="/doctor-login"
              className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white transition hover:bg-emerald-800"
            >
              <ArrowLeft size={16} />
              {t("common.back")}
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const isAvailable = doc.availability === "Available";
  const displayName = getLocalizedField(doc, "name", lang, t) || doc.name;
  const displaySpec =
    getLocalizedField(doc, "specialization", lang, t) || doc.specialization;
  const displayLocation =
    getLocalizedField(doc, "location", lang, t) || doc.location;
  const dateLocale =
    lang === "am" ? "am-ET" : lang === "om" ? "om-ET" : "en-ET";

  const sortedScheduleEntries = Object.entries(doc.schedule || {}).sort(
    ([a], [b]) => (a > b ? 1 : -1),
  );

  return (
    <div className="min-h-screen bg-[linear-gradient(135deg,#edf8f4_0%,#f8fcfa_54%,#edf4fb_100%)]">
      <DoctorNavbar />

      {/* Floating Toasts */}
      <div
        aria-live="polite"
        className="fixed right-3 top-20 z-50 flex w-full max-w-xs flex-col gap-2.5 sm:right-5 sm:max-w-sm"
      >
        {toasts.map((toastItem) => (
          <div
            key={toastItem.id}
            role={toastItem.type === "error" ? "alert" : "status"}
            className={`flex items-start gap-3 rounded-2xl border px-4 py-3 shadow-lg backdrop-blur transition-all ${
              toastItem.type === "error"
                ? "border-rose-200 bg-rose-50/95 text-rose-900"
                : toastItem.type === "info"
                  ? "border-sky-200 bg-sky-50/95 text-sky-900"
                  : "border-emerald-200 bg-emerald-50/95 text-emerald-900"
            }`}
          >
            {toastItem.type === "error" ? (
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            ) : (
              <Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            )}
            <span className="text-sm font-semibold leading-snug">
              {toastItem.text}
            </span>
          </div>
        ))}
      </div>

      <main className="doctor-edit-profile px-4 py-8 sm:px-6 sm:py-10">
        <div className="doctor-edit-content mx-auto max-w-[1180px]">
          {/* Top Bar */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <Link
              to={id ? `/doctor-admin/${encodeURIComponent(id)}` : "/doctor-login"}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 text-sm font-bold text-emerald-800 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            >
              <ArrowLeft size={17} />
              {t("common.back")}
            </Link>

            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold ${
                  hasUnsavedChanges
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-emerald-200 bg-white text-emerald-800"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    hasUnsavedChanges ? "bg-amber-500" : "bg-emerald-500"
                  }`}
                />
                {hasUnsavedChanges
                  ? t("docEdit.unsavedChanges")
                  : t("docEdit.allSaved")}
              </span>
            </div>
          </div>

          {!hasToken && (
            <div
              role="alert"
              className="mb-6 flex flex-col items-start justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-5 py-4 text-sm text-amber-900 sm:flex-row sm:items-center"
            >
              <div className="flex items-center gap-3 font-semibold">
                <AlertCircle className="h-5 w-5 shrink-0 text-amber-600" />
                <span>{t("docEdit.authRequired")}</span>
              </div>
              <Link
                to="/doctor-login"
                className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl bg-amber-700 px-4 text-xs font-bold text-white transition hover:bg-amber-800"
              >
                {t("docEdit.signInAgain")}
              </Link>
            </div>
          )}

          <form onSubmit={handleSave} noValidate className="space-y-6">
            {/* Profile Hero & Avatar Card */}
            <section className="overflow-hidden rounded-[26px] border border-emerald-100/80 bg-gradient-to-br from-white via-white to-emerald-50/80 p-5 shadow-[0_14px_38px_rgba(15,23,42,.06)] sm:p-7">
              <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                  {/* Profile Image Section */}
                  <div className="flex flex-col items-start gap-3 sm:items-center">
                    <div className="doctor-edit-no-pad relative h-28 w-28 shrink-0 overflow-hidden rounded-3xl border-4 border-white bg-gradient-to-br from-emerald-600 to-teal-500 shadow-[0_12px_28px_rgba(7,92,84,.2)] sm:h-32 sm:w-32">
                      {imagePreview && !imageError ? (
                        <img
                          src={imagePreview}
                          alt={displayName || t("common.doctor")}
                          onError={() => setImageError(true)}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-3xl font-bold tracking-wide text-white">
                          {getInitials(doc.name)}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        aria-label={t("docEdit.changeImage")}
                        className="absolute bottom-2 right-2 flex h-9 w-9 min-h-0 items-center justify-center rounded-xl border border-emerald-100 bg-white/95 text-emerald-700 shadow-md transition hover:scale-105 hover:bg-emerald-50"
                      >
                        <Camera size={16} />
                      </button>
                    </div>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleImageChange}
                      className="hidden"
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3 text-xs font-bold text-emerald-800 shadow-xs transition hover:border-emerald-300 hover:bg-emerald-50"
                      >
                        <Camera size={14} />
                        {t("docEdit.uploadImage")}
                      </button>
                      {(imagePreview || doc.imageUrl) && (
                        <button
                          type="button"
                          onClick={handleRemoveImage}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 px-3 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
                        >
                          <Trash2 size={14} />
                          {t("docEdit.removeImage")}
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {t("docEdit.imageHelp")}
                    </p>
                  </div>

                  {/* Doctor Identity */}
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-700">
                      {t("docDash.portal")}
                    </p>
                    <h1 className="mt-1 break-words text-[24px] font-bold leading-tight tracking-tight text-slate-900 sm:text-[30px]">
                      {displayName || t("common.doctor")}
                    </h1>
                    <p className="mt-1.5 text-sm font-medium text-slate-600">
                      {t("docEdit.portalSubtitle")}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600">
                      {displaySpec && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/80 px-3 py-1.5 text-emerald-900">
                          <Briefcase size={13} className="text-emerald-700" />
                          {displaySpec}
                        </span>
                      )}
                      {displayLocation && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-slate-700">
                          <MapPin size={13} className="text-emerald-700" />
                          {displayLocation}
                        </span>
                      )}
                      {doc.email && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-slate-700">
                          <Mail size={13} className="text-emerald-700" />
                          <span className="break-all">{doc.email}</span>
                        </span>
                      )}
                    </div>

                    {/* Live Metrics Summary */}
                    <div className="mt-4 flex flex-wrap items-center gap-2.5">
                      <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs font-bold text-slate-700 shadow-2xs">
                        <Users size={14} className="text-emerald-700" />
                        {doc.patients || "0"} {t("docEdit.patients")}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs font-bold text-slate-700 shadow-2xs">
                        <CheckCircle2 size={14} className="text-emerald-700" />
                        {doc.success || "0%"} {t("docEdit.success")}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">
                        <Star size={14} className="fill-amber-500 text-amber-500" />
                        {doc.rating !== "" ? `${doc.rating}/5` : "0/5"}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
                        <Banknote size={14} className="text-emerald-700" />
                        ETB {doc.fee || 0}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Availability & Quick Save */}
                <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center lg:flex-col lg:items-end">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isAvailable}
                    onClick={toggleAvailability}
                    className={`inline-flex min-h-11 items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm font-bold shadow-xs transition ${
                      isAvailable
                        ? "border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100/80"
                        : "border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200/70"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          isAvailable ? "bg-emerald-500" : "bg-slate-400"
                        }`}
                      />
                      {isAvailable
                        ? t("common.available")
                        : t("common.unavailable")}
                    </span>
                    <span
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        isAvailable ? "bg-emerald-600" : "bg-slate-400"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                          isAvailable ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </span>
                  </button>

                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-700 to-emerald-600 px-5 text-sm font-bold text-white shadow-sm transition hover:from-emerald-800 hover:to-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        {t("docEdit.saving")}
                      </>
                    ) : (
                      <>
                        <Save size={16} />
                        {t("docEdit.saveProfile")}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </section>

            {/* Section 1: Personal & Clinical Information */}
            <section className="rounded-[26px] border border-slate-200/75 bg-white/95 p-5 shadow-[0_12px_32px_rgba(15,23,42,.05)] sm:p-7">
              <header className="mb-6 flex items-center gap-3 border-b border-slate-100 pb-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                  <User size={20} />
                </span>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
                    {t("docEdit.personalInformation")}
                  </h2>
                </div>
              </header>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <FieldInput
                  id="doc-name"
                  icon={User}
                  label={t("docEdit.name")}
                  required
                  value={doc.name ?? ""}
                  onChange={(val) => updateField("name", val)}
                  error={fieldErrors.name}
                  placeholder="Dr. Full Name"
                />

                <FieldInput
                  id="doc-specialization"
                  icon={Briefcase}
                  label={t("docEdit.specialization")}
                  value={doc.specialization ?? ""}
                  onChange={(val) => updateField("specialization", val)}
                  placeholder="e.g. Cardiology"
                />

                <FieldInput
                  id="doc-qualifications"
                  icon={GraduationCap}
                  label={t("docEdit.qualifications")}
                  value={doc.qualifications ?? ""}
                  onChange={(val) => updateField("qualifications", val)}
                  placeholder="e.g. MBBS, MD"
                />

                <FieldInput
                  id="doc-experience"
                  icon={Clock}
                  label={t("docEdit.experience")}
                  value={doc.experience ?? ""}
                  onChange={(val) => updateField("experience", val)}
                  placeholder="e.g. 10 years"
                />

                <FieldInput
                  id="doc-location"
                  icon={MapPin}
                  label={t("docEdit.location")}
                  value={doc.location ?? ""}
                  onChange={(val) => updateField("location", val)}
                  placeholder="e.g. Addis Ababa"
                />

                <div className="md:col-span-2">
                  <label
                    htmlFor="doc-about"
                    className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600"
                  >
                    <Sparkles size={14} className="text-emerald-700" />
                    {t("docEdit.about")}
                  </label>
                  <div className="relative">
                    <textarea
                      id="doc-about"
                      rows={4}
                      maxLength={500}
                      value={doc.about ?? ""}
                      onChange={(e) => updateField("about", e.target.value)}
                      placeholder={t("docEdit.aboutPlaceholder")}
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
                    />
                    <span className="mt-1.5 block text-right text-xs font-medium text-slate-400">
                      {String(doc.about || "").length}/500
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Section 2: Practice & Metrics */}
            <section className="rounded-[26px] border border-slate-200/75 bg-white/95 p-5 shadow-[0_12px_32px_rgba(15,23,42,.05)] sm:p-7">
              <header className="mb-6 flex items-center gap-3 border-b border-slate-100 pb-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                  <Award size={20} />
                </span>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
                    {t("docEdit.professionalMetrics")}
                  </h2>
                </div>
              </header>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <FieldInput
                  id="doc-patients"
                  icon={Users}
                  label={t("docEdit.patients")}
                  value={doc.patients ?? ""}
                  onChange={(val) => updateField("patients", val)}
                  placeholder="e.g. 1500+"
                />

                <FieldInput
                  id="doc-success"
                  icon={CheckCircle2}
                  label={t("docEdit.success")}
                  value={doc.success ?? ""}
                  onChange={(val) => updateField("success", val)}
                  placeholder="e.g. 98%"
                />

                <FieldInput
                  id="doc-rating"
                  icon={Star}
                  label={t("docEdit.rating")}
                  type="number"
                  min={0}
                  max={5}
                  step={0.1}
                  value={doc.rating ?? ""}
                  onChange={(val) => updateField("rating", val)}
                  error={fieldErrors.rating}
                  placeholder="4.8"
                />

                <FieldInput
                  id="doc-fee"
                  icon={Banknote}
                  label={t("docEdit.fee")}
                  type="number"
                  min={0}
                  step={1}
                  value={doc.fee ?? ""}
                  onChange={(val) => updateField("fee", val)}
                  error={fieldErrors.fee}
                  placeholder="500"
                />
              </div>
            </section>

            {/* Section 3: Account & Security (Email & Password) */}
            <section className="rounded-[26px] border border-emerald-200/80 bg-gradient-to-br from-white via-white to-emerald-50/40 p-5 shadow-[0_12px_32px_rgba(15,23,42,.05)] sm:p-7">
              <header className="mb-6 flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-sm">
                    <ShieldCheck size={20} />
                  </span>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
                      {t("docEdit.accountSecurity")}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                      {t("docEdit.accountSecuritySub")}
                    </p>
                  </div>
                </div>
              </header>

              {requiresCurrentPassword && (
                <div className="mb-5 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs font-semibold text-amber-900 sm:text-sm">
                  <KeyRound className="h-4 w-4 shrink-0 text-amber-700" />
                  <span>{t("docEdit.securityVerificationRequired")}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <FieldInput
                  id="doc-email"
                  icon={Mail}
                  label={t("docEdit.email")}
                  type="email"
                  autoComplete="email"
                  required
                  value={doc.email ?? ""}
                  onChange={(val) => updateField("email", val)}
                  error={fieldErrors.email}
                  placeholder={t("docEdit.emailPlaceholder")}
                />

                <PasswordInput
                  id="doc-current-password"
                  label={t("docEdit.currentPassword")}
                  value={currentPassword}
                  onChange={(val) => {
                    setCurrentPassword(val);
                    if (fieldErrors.currentPassword) {
                      setFieldErrors((prev) => {
                        const next = { ...prev };
                        delete next.currentPassword;
                        return next;
                      });
                    }
                  }}
                  visible={showCurrentPassword}
                  onToggleVisible={() => setShowCurrentPassword((s) => !s)}
                  required={requiresCurrentPassword}
                  highlighted={requiresCurrentPassword}
                  autoComplete="current-password"
                  placeholder={t("docEdit.currentPasswordPlaceholder")}
                  error={fieldErrors.currentPassword}
                  showLabel={t("docEdit.showPassword")}
                  hideLabel={t("docEdit.hidePassword")}
                />

                <PasswordInput
                  id="doc-new-password"
                  label={t("docEdit.newPassword")}
                  value={newPassword}
                  onChange={(val) => {
                    setNewPassword(val);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => {
                        const next = { ...prev };
                        delete next.password;
                        return next;
                      });
                    }
                  }}
                  visible={showNewPassword}
                  onToggleVisible={() => setShowNewPassword((s) => !s)}
                  autoComplete="new-password"
                  placeholder={t("docEdit.newPasswordPlaceholder")}
                  hint={t("docEdit.passwordHint")}
                  error={fieldErrors.password}
                  showLabel={t("docEdit.showPassword")}
                  hideLabel={t("docEdit.hidePassword")}
                />

                <PasswordInput
                  id="doc-confirm-password"
                  label={t("docEdit.confirmPassword")}
                  value={confirmPassword}
                  onChange={(val) => {
                    setConfirmPassword(val);
                    if (fieldErrors.confirmPassword) {
                      setFieldErrors((prev) => {
                        const next = { ...prev };
                        delete next.confirmPassword;
                        return next;
                      });
                    }
                  }}
                  visible={showConfirmPassword}
                  onToggleVisible={() => setShowConfirmPassword((s) => !s)}
                  autoComplete="new-password"
                  placeholder={t("docEdit.confirmPasswordPlaceholder")}
                  error={fieldErrors.confirmPassword}
                  showLabel={t("docEdit.showPassword")}
                  hideLabel={t("docEdit.hidePassword")}
                />
              </div>
            </section>

            {/* Section 4: Schedule & Availability */}
            <section className="rounded-[26px] border border-slate-200/75 bg-white/95 p-5 shadow-[0_12px_32px_rgba(15,23,42,.05)] sm:p-7">
              <header className="mb-6 flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                    <Calendar size={20} />
                  </span>
                  <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
                    {t("docEdit.scheduleAvailability")}
                  </h2>
                </div>

                <AddDate onAdd={addDate} />
              </header>

              {sortedScheduleEntries.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/50 px-6 py-10 text-center">
                  <Calendar className="mx-auto mb-3 h-10 w-10 text-emerald-500" />
                  <p className="text-sm font-bold text-emerald-900">
                    {t("docEdit.noSchedule")}
                  </p>
                  <p className="mt-1 text-xs text-emerald-700">
                    {t("docEdit.addDatesHelp")}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {sortedScheduleEntries.map(([date, slots]) => (
                    <DateScheduleCard
                      key={date}
                      date={date}
                      slots={slots}
                      dateLocale={dateLocale}
                      onAddSlot={addSlot}
                      onRemoveSlot={removeSlot}
                      onRemoveDate={removeDate}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Bottom Actions Bar */}
            <section className="rounded-[24px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_12px_32px_rgba(15,23,42,.06)] sm:px-7">
              {bannerStatus && (
                <div
                  role={bannerStatus.type === "error" ? "alert" : "status"}
                  className={`mb-4 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-semibold ${
                    bannerStatus.type === "error"
                      ? "border-rose-200 bg-rose-50 text-rose-800"
                      : bannerStatus.type === "saving"
                        ? "border-sky-200 bg-sky-50 text-sky-800"
                        : "border-emerald-200 bg-emerald-50 text-emerald-800"
                  }`}
                >
                  {bannerStatus.type === "error" ? (
                    <AlertCircle size={17} className="shrink-0" />
                  ) : (
                    <CheckCircle2 size={17} className="shrink-0" />
                  )}
                  <span>{bannerStatus.text}</span>
                </div>
              )}

              <div className="flex flex-col items-stretch justify-between gap-4 sm:flex-row sm:items-center">
                <p className="text-sm font-medium text-slate-600">
                  {hasUnsavedChanges
                    ? t("docEdit.editingHelp")
                    : t("docEdit.viewingHelp")}
                </p>

                <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => loadDoctor({ isReset: true })}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60"
                  >
                    <RotateCcw size={15} />
                    {t("docEdit.reset")}
                  </button>

                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-700 to-emerald-600 px-6 text-sm font-bold text-white shadow-sm transition hover:from-emerald-800 hover:to-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        {t("docEdit.saving")}
                      </>
                    ) : (
                      <>
                        <Save size={16} />
                        {t("docEdit.saveProfile")}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </section>
          </form>
        </div>
      </main>
    </div>
  );
}

function FieldInput({
  id,
  icon,
  label,
  value,
  onChange,
  type = "text",
  required = false,
  error = "",
  placeholder = "",
  autoComplete,
  min,
  max,
  step,
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600"
      >
        {createElement(icon, {
          size: 14,
          className: "shrink-0 text-emerald-700",
        })}
        <span>{label}</span>
        {required && <span className="text-rose-500">*</span>}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        min={min}
        max={max}
        step={step}
        aria-invalid={Boolean(error)}
        className={`w-full rounded-xl border px-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:bg-white focus:ring-4 ${
          error
            ? "border-rose-300 bg-rose-50/50 focus:border-rose-500 focus:ring-rose-100"
            : "border-slate-200 bg-slate-50/70 focus:border-emerald-500 focus:ring-emerald-100"
        }`}
      />
      {error && (
        <p className="mt-1.5 text-xs font-semibold text-rose-600">{error}</p>
      )}
    </div>
  );
}

function PasswordInput({
  id,
  label,
  value,
  onChange,
  visible,
  onToggleVisible,
  required = false,
  highlighted = false,
  autoComplete,
  placeholder,
  hint,
  error,
  showLabel,
  hideLabel,
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600"
      >
        <Lock size={14} className="shrink-0 text-emerald-700" />
        <span>{label}</span>
        {required && <span className="text-rose-500">*</span>}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          className={`w-full rounded-xl border pl-4 pr-12 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:bg-white focus:ring-4 ${
            error
              ? "border-rose-300 bg-rose-50/50 focus:border-rose-500 focus:ring-rose-100"
              : highlighted
                ? "border-amber-300 bg-amber-50/40 focus:border-emerald-500 focus:ring-emerald-100"
                : "border-slate-200 bg-slate-50/70 focus:border-emerald-500 focus:ring-emerald-100"
          }`}
        />
        <button
          type="button"
          onClick={onToggleVisible}
          aria-label={visible ? hideLabel : showLabel}
          className="absolute right-1.5 top-1/2 flex h-9 w-9 min-h-0 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      {error ? (
        <p className="mt-1.5 text-xs font-semibold text-rose-600">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

function AddDate({ onAdd }) {
  const { t } = useI18n();
  const [value, setValue] = useState("");
  const minDate = getLocalTodayIso();

  const handleAdd = () => {
    if (!value) return;
    onAdd(value);
    setValue("");
  };

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <input
        type="date"
        aria-label={t("docEdit.addDateHint")}
        value={value}
        min={minDate}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            handleAdd();
          }
        }}
        className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-medium text-slate-800 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
      />
      <button
        type="button"
        onClick={handleAdd}
        disabled={!value}
        className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Plus size={16} />
        {t("docEdit.addDate")}
      </button>
    </div>
  );
}

function DateScheduleCard({
  date,
  slots,
  dateLocale,
  onAddSlot,
  onRemoveSlot,
  onRemoveDate,
}) {
  const { t } = useI18n();
  const [timeInput, setTimeInput] = useState("");

  const formattedDate = (() => {
    const parsed = new Date(`${date}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return date;
    return parsed.toLocaleDateString(dateLocale, {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  })();

  const handleAddSlotClick = () => {
    if (!timeInput) return;
    if (onAddSlot(date, timeInput)) {
      setTimeInput("");
    }
  };

  return (
    <div className="doctor-edit-compact-card flex flex-col justify-between rounded-2xl border border-emerald-100 bg-gradient-to-br from-white to-emerald-50/40 p-4 shadow-xs transition hover:border-emerald-200 hover:shadow-md">
      <div>
        <div className="mb-3 flex items-start justify-between gap-2 border-b border-emerald-100/80 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <Calendar size={17} />
            </span>
            <div>
              <div className="text-sm font-bold text-slate-900">
                {formattedDate}
              </div>
              <div className="text-xs font-medium text-slate-500">{date}</div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
              {slots.length}{" "}
              {slots.length === 1
                ? t("docEdit.oneSlot")
                : t("docEdit.slotCount")}
            </span>
            <button
              type="button"
              aria-label={t("docEdit.removeDate")}
              onClick={() => onRemoveDate(date)}
              className="flex h-9 w-9 min-h-0 items-center justify-center rounded-xl text-rose-500 transition hover:bg-rose-50 hover:text-rose-700"
            >
              <Trash2 size={15} />
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {slots.map((slot) => (
            <div
              key={slot}
              className="doctor-edit-slot-item flex items-center justify-between rounded-xl border border-slate-200/80 bg-white px-3 py-1.5"
            >
              <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <Clock size={14} className="text-emerald-700" />
                {slot}
              </span>
              <button
                type="button"
                aria-label={t("docEdit.removeSlot")}
                onClick={() => onRemoveSlot(date, slot)}
                className="flex h-8 w-8 min-h-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
              >
                <X size={15} />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2 border-t border-emerald-100/80 pt-3">
        <input
          type="time"
          aria-label={t("docEdit.selectTime")}
          value={timeInput}
          onChange={(e) => setTimeInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAddSlotClick();
            }
          }}
          className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
        />
        <button
          type="button"
          aria-label={t("docEdit.addSlot")}
          onClick={handleAddSlotClick}
          disabled={!timeInput}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 transition hover:bg-emerald-200 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus size={18} />
        </button>
      </div>
    </div>
  );
}
