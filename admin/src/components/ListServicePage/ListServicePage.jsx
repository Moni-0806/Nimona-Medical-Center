import React, { useState, useRef, useEffect } from "react";
import {
  Image as ImageIcon,
  Edit2,
  Trash2,
  Check,
  X,
  ChevronDown,
  Search,
  Calendar,
  Plus,
  ClipboardList,
} from "lucide-react";
import { API_BASE, adminFetch } from "../../config";
import { useI18n } from "../../i18n";

export default function ListServicePage() {
  const { t, lang } = useI18n();

  const [services, setServices] = useState([]);
  const [openDetails, setOpenDetails] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState("all");
  const [editForm, setEditForm] = useState(null);
  const fileRef = useRef();

  // Toasts
  const [toasts, setToasts] = useState([]);
  function addToast(
    message,
    type = "success",
    ttl = 3000,
    position = "bottom-right",
    animated = false
  ) {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current, { id, message, type, position, animated }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), ttl);
  }

  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];

  const todayISO = (() => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  })();

  function sortSlotsForDisplay(slots = []) {
    if (!Array.isArray(slots)) return [];

    const today = new Date();
    const todayVal = Date.UTC(
      today.getFullYear(),
      today.getMonth(),
      today.getDate()
    );

    const dateOnlyVal = (dateStr) => {
      if (!dateStr || typeof dateStr !== "string") return Number.POSITIVE_INFINITY;
      const parts = dateStr.split("-");
      if (parts.length !== 3) return Number.POSITIVE_INFINITY;
      const y = Number(parts[0]),
        m = Number(parts[1]) - 1,
        d = Number(parts[2]);
      if (Number.isNaN(y) || Number.isNaN(m) || Number.isNaN(d))
        return Number.POSITIVE_INFINITY;
      return Date.UTC(y, m, d);
    };
    const arr = slots.slice();

    arr.sort((a, b) => {
      const aDateVal = dateOnlyVal(a.date);
      const bDateVal = dateOnlyVal(b.date);

      const aIsPast = aDateVal < todayVal;
      const bIsPast = bDateVal < todayVal;
      if (aIsPast !== bIsPast) return aIsPast ? -1 : 1;

      if (aIsPast && bIsPast && aDateVal !== bDateVal) {
        return bDateVal - aDateVal;
      }
      if (!aIsPast && !bIsPast && aDateVal !== bDateVal) {
        return aDateVal - bDateVal;
      }

      const aTs = slotDateTimeToMs(a) || Number.POSITIVE_INFINITY;
      const bTs = slotDateTimeToMs(b) || Number.POSITIVE_INFINITY;
      return aTs - bTs;
    });

    return arr;
  }

  async function fetchServices() {
    try {
      const res = await adminFetch(`${API_BASE}/api/services`);
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        console.error("Failed to fetch services", body);
        addToast("Failed to load services", "error");
        setServices([]);
        return;
      }
      const items = (body && (body.data || body.services || body.items)) || [];
      const normalized = items.map((s) => ({
        id: s._id || s.id,
        name: s.name,
        about: s.about || "",
        instructions: s.instructions || s.preInstructions || [],
        instructionsText: (s.instructions || s.preInstructions || []).join(
          "\n"
        ),
        price: s.price ?? s.fee ?? 0,
        available: s.available ?? s.availability === "Available",
        image: s.image || s.imageUrl || s.imageSrc || s.imageSmall || "",

        slots: Array.isArray(s.slots)
          ? convertSlotsForUI(s.slots)
          : s.slots && typeof s.slots === "object"
            ? convertSlotsMapToArray(s.slots)
            : [],
        _raw: s,
      }));
      setServices(normalized);
    } catch (err) {
      console.error("fetchServices error", err);
      addToast("Network error while loading services", "error");
      setServices([]);
    }
  }

  useEffect(() => {
    fetchServices();
  }, []);

  function convertSlotsForUI(slotStrings = []) {
    return (slotStrings || []).map((s, idx) => {
      const raw = String(s || "");
      const m = raw.match(
        /^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})\s*•\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i
      );
      if (m) {
        const day = m[1].padStart(2, "0");
        const monthShort = m[2];
        const year = m[3];
        const hour = String(Number(m[4])); // 1-12
        const minute = String(m[5]).padStart(2, "0");
        const ampm = (m[6] || "AM").toUpperCase();
        const mi = months.findIndex(
          (mm) => mm.toLowerCase() === monthShort.toLowerCase()
        );
        const monthNum = mi >= 0 ? String(mi + 1).padStart(2, "0") : "01";
        const date = `${year}-${monthNum}-${day}`;
        return { id: `s-${idx}`, date, hour, minute, ampm, raw };
      }

      const isoMatch = raw.match(
        /^(\d{4}-\d{2}-\d{2})(?:[T\s](\d{2}):(\d{2})(?::\d{2})?(?:\.\d+)?(?:Z|[+\-]\d{2}:\d{2})?)?/
      );
      if (isoMatch) {
        const datePart = isoMatch[1];
        let hour = "10";
        let minute = "00";
        let ampm = "AM";
        if (isoMatch[2]) {
          const hh = Number(isoMatch[2]);
          const mm = String(Number(isoMatch[3] || "0")).padStart(2, "0");
          minute = mm;
          if (hh === 0) {
            hour = "12";
            ampm = "AM";
          } else if (hh === 12) {
            hour = "12";
            ampm = "PM";
          } else if (hh > 12) {
            hour = String(hh - 12);
            ampm = "PM";
          } else {
            hour = String(hh);
            ampm = "AM";
          }
        }
        return { id: `s-${idx}`, date: datePart, hour, minute, ampm, raw };
      }

      const timeOnly = raw.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
      if (timeOnly) {
        const hour = String(Number(timeOnly[1]));
        const minute = String(timeOnly[2]).padStart(2, "0");
        const ampm = (timeOnly[3] || "AM").toUpperCase();
        return {
          id: `s-${idx}`,
          date: "",
          hour,
          minute,
          ampm,
          raw,
        };
      }

      return {
        id: `s-${idx}`,
        date: "",
        hour: "10",
        minute: "00",
        ampm: "AM",
        raw,
      };
    });
  }

  function convertSlotsMapToArray(slotsMap) {
    try {
      const out = [];
      if (slotsMap instanceof Map) {
        for (const [date, arr] of slotsMap.entries()) {
          (arr || []).forEach((t, idx) => {
            const parsed = parseFrontendSlotString(date, t);
            out.push({ id: `${date}-${idx}`, ...parsed, raw: t });
          });
        }
      } else {
        for (const date of Object.keys(slotsMap || {})) {
          (slotsMap[date] || []).forEach((t, idx) => {
            const parsed = parseFrontendSlotString(date, t);
            out.push({ id: `${date}-${idx}`, ...parsed, raw: t });
          });
        }
      }
      return out;
    } catch (e) {
      return [];
    }
  }

  function parseFrontendSlotString(date, timeStr) {
    const slot = {
      date: date || "",
      hour: "10",
      minute: "00",
      ampm: "AM",
      raw: timeStr,
    };

    if (!timeStr) return slot;
    const raw = String(timeStr);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(slot.date)) {
      const embeddedDmy = raw.match(/^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})\b/);
      if (embeddedDmy) {
        const mi = months.findIndex(
          (mm) => mm.toLowerCase() === embeddedDmy[2].slice(0, 3).toLowerCase()
        );
        if (mi >= 0) {
          slot.date = `${embeddedDmy[3]}-${String(mi + 1).padStart(2, "0")}-${embeddedDmy[1].padStart(2, "0")}`;
        }
      } else {
        const embeddedIso = raw.match(/^(\d{4}-\d{2}-\d{2})\b/);
        if (embeddedIso) {
          slot.date = embeddedIso[1];
        }
      }
    }

    const isoMatch = raw.match(
      /[T\s](\d{2}):(\d{2})(?::\d{2})?(?:\.\d+)?(?:Z|[+\-]\d{2}:\d{2})?$/
    );
    if (isoMatch) {
      const hh24 = Number(isoMatch[1]);
      const mm = String(Number(isoMatch[2])).padStart(2, "0");
      if (hh24 === 0) {
        slot.hour = "12";
        slot.ampm = "AM";
      } else if (hh24 === 12) {
        slot.hour = "12";
        slot.ampm = "PM";
      } else if (hh24 > 12) {
        slot.hour = String(hh24 - 12);
        slot.ampm = "PM";
      } else {
        slot.hour = String(hh24);
        slot.ampm = "AM";
      }
      slot.minute = mm;
      return slot;
    }

    const m = raw.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
    if (m) {
      slot.hour = String(Number(m[1]));
      slot.minute = String(m[2]).padStart(2, "0");
      slot.ampm = (m[3] || "AM").toUpperCase();
    }
    return slot;
  }

  function toggleDetails(id) {
    setOpenDetails((prev) => ({ [id]: !prev[id] }));
  }

  async function startEdit(service) {
    let latest = service;
    if (service.id) {
      try {
        const res = await adminFetch(`${API_BASE}/api/services/${service.id}`);
        const body = await res.json().catch(() => null);
        if (res.ok && body) {
          latest = body.data || body.service || body;
        }
      } catch (e) {
      }
    }

    const normalized = {
      id: latest._id || latest.id,
      name: latest.name || "",
      about: latest.about || "",
      instructionsText: (
        latest.instructions ||
        latest.preInstructions ||
        []
      ).join("\n"),
      price: latest.price ?? latest.fee ?? 0,
      available:
        latest.available ?? latest.availability === "Available" ?? true,
      imagePreview: latest.imageUrl || latest.image || latest.imageSrc || "",
      imageFile: null,
      slots: sortSlotsForDisplay(
        Array.isArray(latest.slots)
          ? convertSlotsForUI(latest.slots)
          : convertSlotsMapToArray(latest.slots)
      ),
    };

    setEditingId(normalized.id);
    setEditForm(normalized);
    setOpenDetails({ [normalized.id]: true });
  }

  function cancelEdit() {
    setEditingId(null);
    setEditForm(null);
  }

  function validateSlots(slots = []) {
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      if (!slot) {
        return {
          valid: false,
          message: "Please fill all slot date/time fields.",
        };
      }
      if (!slot.date || !/^\d{4}-\d{2}-\d{2}$/.test(slot.date)) {
        return {
          valid: false,
          message:
            "Please provide a valid date (year-month-day) for all slots. Example: 2025-12-31.",
        };
      }
      if (!slot.hour || !/^(?:[1-9]|1[0-2])$/.test(String(slot.hour))) {
        return {
          valid: false,
          message: "Please select hour (1-12) for all slots.",
        };
      }
      if (!slot.minute || !/^\d{2}$/.test(String(slot.minute))) {
        return {
          valid: false,
          message: "Please select minute (00-59) for all slots.",
        };
      }
      const mm = Number(slot.minute);
      if (isNaN(mm) || mm < 0 || mm > 59) {
        return {
          valid: false,
          message: "Please select a valid minute (00-59) for all slots.",
        };
      }
      if (!slot.ampm || (slot.ampm !== "AM" && slot.ampm !== "PM")) {
        return {
          valid: false,
          message: "Please select AM or PM for all slots.",
        };
      }
      const slotTs = slotDateTimeToMs(slot);
      if (slotTs <= Date.now()) {
        return {
          valid: false,
          message:
            "One or more slots are in the past. Please pick future date/time for all slots.",
        };
      }
    }
    return { valid: true };
  }

  function findDuplicateInSlots(slots = []) {
    const seen = new Set();
    for (let s of slots) {
      const key = `${s.date}|${s.hour}|${String(s.minute).padStart(2, "0")}|${s.ampm
        }`;
      if (seen.has(key)) return key;
      seen.add(key);
    }
    return null;
  }

  function slotsToFormattedStrings(slots = []) {
    return (slots || []).map((s) => {
      if (typeof s === "string") return s;
      if (s.raw && typeof s.raw === "string" && s.raw.includes("•"))
        return s.raw;
      // build formatted string from date/hour/minute/ampm
      const parts = (s.date || "").split("-");
      const year = parts[0] || "";
      const monthNum = Number(parts[1] || "1");
      const day = parts[2] ? String(Number(parts[2])).padStart(2, "0") : "";
      const monthName = months[monthNum - 1] || months[0];
      const hour = String(s.hour || "10").padStart(2, "0");
      const minute = String(s.minute || "00").padStart(2, "0");
      const ampm = (s.ampm || "AM").toUpperCase();
      if (!day || !year) {
        return s.raw || `${hour}:${minute} ${ampm}`;
      }
      return `${day} ${monthName} ${year} • ${hour}:${minute} ${ampm}`;
    });
  }

  function slotDateTimeToMs(slot) {
    const [y, m, d] = (slot.date || "").split("-");
    if (!y || !m || !d) return 0;
    let h = Number(slot.hour || 0);
    const mm = Number(slot.minute || 0);
    const ap = (slot.ampm || "AM").toUpperCase();
    if (ap === "AM") {
      if (h === 12) h = 0;
    } else {
      if (h !== 12) h = h + 12;
    }
    return new Date(Number(y), Number(m) - 1, Number(d), h, mm, 0, 0).getTime();
  }

  async function saveEdit() {
    if (!editForm) return;

    if ((editForm.slots || []).length > 0) {
      const validation = validateSlots(editForm.slots || []);
      if (!validation.valid) {
        addToast(validation.message, "error");
        return;
      }
      const dupKey = findDuplicateInSlots(editForm.slots || []);
      if (dupKey) {
        const [date, hour, minute, ampm] = dupKey.split("|");
        addToast(
          t("Duplicate slot detected: {slot}").replace(
            "{slot}",
            `${formatDateHuman(date)} — ${hour}:${minute} ${ampm}`,
          ),
          "error",
          4000,
          "top-right",
          true
        );
        return;
      }
    }

    try {
      const fd = new FormData();
      fd.append("name", editForm.name || "");
      fd.append("about", editForm.about || "");
      fd.append("price", String(Number(editForm.price || 0)));
      fd.append(
        "availability",
        editForm.available ? "available" : "unavailable"
      );

      const instructions = (editForm.instructionsText || "")
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      fd.append("instructions", JSON.stringify(instructions));

      const slotsFormatted = slotsToFormattedStrings(editForm.slots || []);
      fd.append("slots", JSON.stringify(slotsFormatted));

      if (editForm.imageFile) {
        fd.append("image", editForm.imageFile);
      }

      const id = editForm.id;
      const res = await adminFetch(`${API_BASE}/api/services/${id}`, {
        method: "PUT",
        body: fd,
      });
      const body = await res.json().catch(() => null);

      if (!res.ok) {
        console.error("Save failed:", body);
        addToast("Failed to save service", "error");
        return;
      }

      const updatedRaw = body?.data || body?.service || null;

      setServices((list) =>
        list.map((s) =>
          s.id === id
            ? {
              id,
              name: editForm.name,
              about: editForm.about,
              instructions: instructions,
              instructionsText: instructions.join("\n"),
              price: Number(editForm.price) || 0,
              available: !!editForm.available,
              image:
                updatedRaw?.imageUrl ||
                updatedRaw?.image ||
                editForm.imagePreview ||
                s.image,
              slots:
                updatedRaw?.slots && Array.isArray(updatedRaw.slots)
                  ? convertSlotsForUI(updatedRaw.slots)
                  : editForm.slots || s.slots,
              _raw: updatedRaw || s._raw,
            }
            : s
        )
      );

      addToast("Service updated successfully", "success");
      cancelEdit();
    } catch (err) {
      console.error("saveEdit error", err);
      addToast("Network error while saving", "error");
    }
  }

  async function removeService(id) {
    if (!window.confirm(t("Are you sure you want to remove this service?")))
      return;
    try {
      const res = await adminFetch(`${API_BASE}/api/services/${id}`, {
        method: "DELETE",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        console.error("Delete failed", body);
        addToast("Failed to remove service", "error");
        return;
      }
      setServices((s) => s.filter((x) => x.id !== id));
      setOpenDetails({});
      addToast("Service removed", "success");
    } catch (err) {
      console.error("removeService error", err);
      addToast("Network error while removing", "error");
    }
  }

  function onImageFileChange(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (editForm?.imagePreview && editForm.imagePreview.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(editForm.imagePreview);
      } catch (err) { }
    }
    const url = URL.createObjectURL(f);
    setEditForm((prev) => ({ ...prev, imagePreview: url, imageFile: f }));
  }

  function addNewSlot() {
    const nextId =
      (editForm.slots?.reduce((a, b) => {
        const idA = Number(String(a.id || "0").replace(/\D/g, "")) || 0;
        const idB = Number(String(b.id || "0").replace(/\D/g, "")) || 0;
        return Math.max(idA, idB);
      }, 0) || 0) + 1;
    const newSlot = {
      id: `s-${nextId}`,
      date: todayISO,
      hour: "10",
      minute: "00",
      ampm: "AM",
    };
    setEditForm((p) => ({ ...p, slots: [...(p.slots || []), newSlot] }));
  }

  function updateSlot(slotId, field, value) {
    setEditForm((p) => {
      const oldSlot = (p.slots || []).find((s) => s.id === slotId) || {};
      if (field === "date" && value) {
        if (value < todayISO) {
          addToast(
            "Cannot select a past date. Choose today or a future date.",
            "error"
          );
          return p;
        }
      }

      const newSlots = (p.slots || []).map((s) =>
        s.id === slotId ? { ...s, [field]: value } : s
      );

      const dupKey = findDuplicateInSlots(newSlots || []);
      if (dupKey) {
        const [date, hour, minute, ampm] = dupKey.split("|");
        addToast(
          t("Duplicate slot detected: {slot}").replace(
            "{slot}",
            `${formatDateHuman(date)} — ${hour}:${minute} ${ampm}`,
          ),
          "error",
          3500,
          "top-right",
          true
        );
      }

      return { ...p, slots: newSlots };
    });
  }

  function removeSlot(slotId) {
    setEditForm((p) => ({
      ...p,
      slots: (p.slots || []).filter((s) => s.id !== slotId),
    }));
  }

  const filtered = services
    .filter((s) => s.name.toLowerCase().includes(search.trim().toLowerCase()))
    .filter((s) => {
      if (filterMode === "all") return true;
      if (filterMode === "available") return s.available === true;
      if (filterMode === "unavailable") return s.available === false;
      return true;
    });

  function formatDateHuman(dateStr) {
    if (!dateStr) return "";
    const date = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(date.getTime())) return dateStr;
    return date.toLocaleDateString(lang === "am" ? "am-ET-u-ca-gregory" : lang === "om" ? "om-ET-u-ca-gregory" : "en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  return (
    <main className="admin-page-shell min-h-[calc(100vh-65px)] bg-[linear-gradient(135deg,#edf8f4_0%,#f8fcfa_54%,#edf4fb_100%)] px-4 py-7 sm:px-6">
      <div className="admin-container mx-auto max-w-[1200px] space-y-6">
        {/* Header */}
        <header className="flex flex-col gap-5 rounded-[26px] border border-emerald-100/80 bg-gradient-to-br from-white via-white to-emerald-50/80 p-5 shadow-[0_14px_38px_rgba(15,23,42,.06)] lg:flex-row lg:items-center lg:justify-between sm:p-7">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-lg shadow-emerald-900/15">
              <ClipboardList size={26} />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
                {t("Services")}
              </h1>
              <p className="mt-1 text-sm font-medium text-slate-600">
                {t("Manage your services — edit, schedule slots or remove")}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xs">
              <button
                onClick={() => setFilterMode("all")}
                className={`admin-chip-btn rounded-lg px-3.5 text-xs font-bold transition ${
                  filterMode === "all"
                    ? "bg-emerald-700 text-white shadow-2xs"
                    : "text-slate-700 hover:bg-emerald-50"
                }`}
                type="button"
              >
                {t("All")}
              </button>
              <button
                onClick={() => setFilterMode("available")}
                className={`admin-chip-btn rounded-lg px-3.5 text-xs font-bold transition ${
                  filterMode === "available"
                    ? "bg-emerald-700 text-white shadow-2xs"
                    : "text-slate-700 hover:bg-emerald-50"
                }`}
                type="button"
              >
                {t("Available")}
              </button>
              <button
                onClick={() => setFilterMode("unavailable")}
                className={`admin-chip-btn rounded-lg px-3.5 text-xs font-bold transition ${
                  filterMode === "unavailable"
                    ? "bg-emerald-700 text-white shadow-2xs"
                    : "text-slate-700 hover:bg-emerald-50"
                }`}
                type="button"
              >
                {t("Unavailable")}
              </button>
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                size={16}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-emerald-700"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("Search services...")}
                className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
              />
            </div>
          </div>
        </header>

        {/* Grid */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {filtered.map((svc) => {
            const isOpen = !!openDetails[svc.id];
            const isEditing = editingId === svc.id;

            return (
              <article
                key={svc.id}
                className="admin-no-pad overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_10px_28px_rgba(15,23,42,.05)] transition duration-200 hover:border-emerald-200 hover:shadow-[0_16px_34px_rgba(15,23,42,.09)]"
              >
                <div
                  className="flex cursor-pointer items-center gap-4 p-5 transition-colors hover:bg-slate-50/60"
                  onClick={() => toggleDetails(svc.id)}
                >
                  <div className="admin-no-pad h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-emerald-100 bg-emerald-50">
                    {svc.image ? (
                      <img
                        src={svc.image}
                        alt={svc.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-emerald-400">
                        <ImageIcon size={24} />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="truncate text-base font-bold text-slate-900">
                          {svc.name}
                        </h2>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                          {svc.about}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <div className="text-sm font-bold text-slate-900 tabular-nums">
                          ETB {svc.price}
                        </div>
                        <div
                          className={`mt-1.5 inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                            svc.available
                              ? "border-emerald-100 bg-emerald-50 text-emerald-800"
                              : "border-rose-100 bg-rose-50 text-rose-700"
                          }`}
                        >
                          {svc.available ? (
                            <>
                              <Check className="h-3 w-3" /> {t("Available")}
                            </>
                          ) : (
                            <>
                              <X className="h-3 w-3" /> {t("Unavailable")}
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>
                        {t("{count} slots").replace(
                          "{count}",
                          String(svc.slots.length),
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 pl-1">
                    <ChevronDown
                      className={`h-5 w-5 transition-transform ${
                        isOpen ? "rotate-180 text-emerald-700" : "text-slate-400"
                      }`}
                    />
                  </div>
                </div>

                <div
                  className={`border-t border-slate-100 bg-slate-50/40 px-5 py-5 transition-all ${
                    isOpen ? "block" : "hidden"
                  }`}
                >
                  {isEditing ? (
                    <div className="space-y-4">
                      <div className="flex flex-col gap-4 sm:flex-row">
                        <div className="admin-no-pad h-36 w-full shrink-0 overflow-hidden rounded-2xl border border-emerald-100 bg-emerald-50 sm:w-36">
                          {editForm?.imagePreview ? (
                            <img
                              src={editForm.imagePreview}
                              alt={t("Service image")}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-emerald-400">
                              <ImageIcon size={28} />
                            </div>
                          )}
                        </div>

                        <div className="flex-1 space-y-3">
                          <input
                            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                            value={editForm.name}
                            aria-label={t("Service name")}
                            placeholder={t("Service name")}
                            onChange={(e) =>
                              setEditForm((p) => ({ ...p, name: e.target.value }))
                            }
                          />
                          <input
                            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                            value={editForm.price}
                            onChange={(e) =>
                              setEditForm((p) => ({
                                ...p,
                                price: e.target.value,
                              }))
                            }
                            type="number"
                            placeholder={t("Price (ETB)")}
                          />

                          <div className="flex flex-wrap items-center gap-3">
                            <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                              {t("Availability")}
                            </label>
                            <select
                              value={editForm.available ? "true" : "false"}
                              onChange={(e) =>
                                setEditForm((p) => ({
                                  ...p,
                                  available: e.target.value === "true",
                                }))
                              }
                              className="admin-compact-select rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                            >
                              <option value="true">{t("Available")}</option>
                              <option value="false">{t("Unavailable")}</option>
                            </select>
                          </div>

                          <div>
                            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                              {t("Change image")}
                            </label>
                            <input
                              ref={fileRef}
                              onChange={onImageFileChange}
                              type="file"
                              accept="image/*"
                              className="admin-compact-input w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-700 file:px-3 file:py-1 file:text-xs file:font-bold file:text-white hover:file:bg-emerald-800"
                            />
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                          {t("About")}
                        </label>
                        <textarea
                          className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                          value={editForm.about}
                          onChange={(e) =>
                            setEditForm((p) => ({ ...p, about: e.target.value }))
                          }
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                          {t("Instructions (one per line)")}
                        </label>
                        <textarea
                          className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                          value={editForm.instructionsText}
                          onChange={(e) =>
                            setEditForm((p) => ({
                              ...p,
                              instructionsText: e.target.value,
                            }))
                          }
                        />
                      </div>

                      <div>
                        <div className="mb-2 flex items-center justify-between">
                          <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                            {t("Slots")}
                          </label>
                          <button
                            onClick={addNewSlot}
                            type="button"
                            className="admin-chip-btn inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
                          >
                            <Plus className="h-3.5 w-3.5" /> {t("Add slot")}
                          </button>
                        </div>

                        <div className="space-y-2.5">
                          {(editForm.slots || []).map((slot) => (
                            <div
                              key={slot.id}
                              className="admin-compact-card flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-2.5 sm:flex-row sm:items-center"
                            >
                              <input
                                type="date"
                                aria-label={t("Date")}
                                value={slot.date}
                                onChange={(e) =>
                                  updateSlot(slot.id, "date", e.target.value)
                                }
                                required
                                min={todayISO}
                                className="admin-compact-input w-full rounded-xl border border-slate-200 px-3 text-xs text-slate-800 outline-none focus:border-emerald-500 sm:w-auto"
                              />

                              <div className="flex flex-1 items-center gap-2">
                                <select
                                  aria-label={t("Hour")}
                                  value={slot.hour}
                                  onChange={(e) =>
                                    updateSlot(slot.id, "hour", e.target.value)
                                  }
                                  required
                                  className="admin-compact-select w-16 rounded-xl border border-slate-200 px-2 text-xs text-slate-800 outline-none focus:border-emerald-500"
                                >
                                  {Array.from(
                                    { length: 12 },
                                    (_, i) => i + 1,
                                  ).map((h) => (
                                    <option key={h} value={String(h)}>
                                      {h}
                                    </option>
                                  ))}
                                </select>

                                <select
                                  aria-label={t("Minute")}
                                  value={slot.minute}
                                  onChange={(e) =>
                                    updateSlot(slot.id, "minute", e.target.value)
                                  }
                                  required
                                  className="admin-compact-select w-16 rounded-xl border border-slate-200 px-2 text-xs text-slate-800 outline-none focus:border-emerald-500"
                                >
                                  {Array.from({ length: 60 }, (_, i) => i).map(
                                    (m) => (
                                      <option
                                        key={m}
                                        value={String(m).padStart(2, "0")}
                                      >
                                        {String(m).padStart(2, "0")}
                                      </option>
                                    ),
                                  )}
                                </select>

                                <select
                                  aria-label={t("AM/PM")}
                                  value={slot.ampm}
                                  onChange={(e) =>
                                    updateSlot(slot.id, "ampm", e.target.value)
                                  }
                                  required
                                  className="admin-compact-select w-16 rounded-xl border border-slate-200 px-2 text-xs text-slate-800 outline-none focus:border-emerald-500"
                                >
                                  <option>AM</option>
                                  <option>PM</option>
                                </select>
                              </div>

                              <button
                                type="button"
                                onClick={() => removeSlot(slot.id)}
                                className="admin-chip-btn shrink-0 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
                              >
                                {t("Remove")}
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
                        <button
                          type="button"
                          onClick={cancelEdit}
                          className="w-full rounded-xl border border-slate-200 bg-white px-5 text-sm font-bold text-slate-700 transition hover:bg-slate-50 sm:w-auto"
                        >
                          {t("Cancel")}
                        </button>
                        <button
                          type="button"
                          onClick={saveEdit}
                          className="w-full rounded-xl bg-gradient-to-r from-emerald-700 to-emerald-600 px-5 text-sm font-bold text-white shadow-sm transition hover:from-emerald-800 hover:to-emerald-700 sm:w-auto"
                        >
                          {t("Save")}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          {t("About")}
                        </h3>
                        <p className="mt-1 text-sm leading-relaxed text-slate-700">
                          {svc.about}
                        </p>
                      </div>

                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          {t("Instructions")}
                        </h3>
                        <ul className="mt-1.5 list-inside list-disc space-y-1 text-sm text-slate-700">
                          {svc.instructions.map((p, i) => (
                            <li key={i}>{p}</li>
                          ))}
                        </ul>
                      </div>

                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          {t("Slots")}
                        </h3>
                        <div className="mt-2 space-y-2">
                          {svc.slots.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">
                              {t("No slots scheduled")}
                            </div>
                          ) : (
                            sortSlotsForDisplay(svc.slots).map((slot) => (
                              <div
                                key={slot.id}
                                className="admin-compact-card flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800"
                              >
                                <Calendar className="h-4 w-4 shrink-0 text-emerald-700" />
                                <span>
                                  {formatDateHuman(slot.date)} — {slot.hour}:
                                  {String(slot.minute).padStart(2, "0")}{" "}
                                  {slot.ampm}
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
                        <button
                          type="button"
                          onClick={() => startEdit(svc)}
                          className="admin-chip-btn inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                          <span>{t("Edit")}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => removeService(svc.id)}
                          className="admin-chip-btn inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> {t("Remove")}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        {filtered.length === 0 && (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center text-sm font-medium text-slate-500 shadow-sm">
            {t("No services match your search.")}
          </div>
        )}
      </div>

      {/* Toast containers */}
      <div className="fixed right-4 top-20 z-50 space-y-2.5">
        {toasts
          .filter((t) => t.position === "top-right")
          .map((toast) => (
            <div key={toast.id} className="transform transition-all">
              <div
                className={`max-w-sm rounded-2xl border px-4 py-3 shadow-lg backdrop-blur ${
                  toast.type === "success"
                    ? "border-emerald-200 bg-emerald-50/95 text-emerald-900"
                    : "border-rose-200 bg-rose-50/95 text-rose-900"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={
                      toast.type === "success"
                        ? "text-emerald-600"
                        : "text-rose-600"
                    }
                  >
                    <Check className="h-5 w-5" />
                  </div>
                  <div className="flex-1 text-sm font-semibold">
                    {t(toast.message)}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setToasts((current) =>
                        current.filter((item) => item.id !== toast.id),
                      )
                    }
                    aria-label={t("Dismiss")}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
      </div>

      <div className="fixed bottom-4 right-4 z-50 space-y-2.5">
        {toasts
          .filter((t) => t.position === "bottom-right")
          .map((toast) => (
            <div key={toast.id} className="transform transition-all">
              <div
                className={`max-w-sm rounded-2xl border px-4 py-3 shadow-lg backdrop-blur ${
                  toast.type === "success"
                    ? "border-emerald-200 bg-emerald-50/95 text-emerald-900"
                    : "border-rose-200 bg-rose-50/95 text-rose-900"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={
                      toast.type === "success"
                        ? "text-emerald-600"
                        : "text-rose-600"
                    }
                  >
                    <Check className="h-5 w-5" />
                  </div>
                  <div className="flex-1 text-sm font-semibold">
                    {t(toast.message)}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setToasts((current) =>
                        current.filter((item) => item.id !== toast.id),
                      )
                    }
                    aria-label={t("Dismiss")}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
      </div>
    </main>
  );
}
