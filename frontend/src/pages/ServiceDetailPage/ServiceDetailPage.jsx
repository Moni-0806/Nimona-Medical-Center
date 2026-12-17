import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  Clock,
  FileText,
  Banknote,
  Send,
  Phone,
} from "lucide-react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { useAuth } from "@clerk/react";
import { serviceDetailStyles, iconSize } from "../../assets/dummyStyles";
import { API_BASE } from "../../config/api";
import { useI18n } from "../../i18n.jsx";
import { getLocalizedField } from "../../i18nUtils.js";
import { useNotifications } from "../../notifications/notificationContext";

function normalizeToDateString(d) {
  const dt = new Date(d);
  if (isNaN(dt)) return null;
  return dt.toISOString().split("T")[0];
}

function sortServiceDates(datesArr) {
  if (!Array.isArray(datesArr)) return [];
  const uniq = Array.from(
    new Set(datesArr.map(normalizeToDateString).filter(Boolean)),
  );
  const parsed = uniq.map((ds) => ({ ds, date: new Date(ds) }));
  const dateVal = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const todayVal = dateVal(new Date());
  const past = parsed
    .filter((p) => dateVal(p.date) < todayVal)
    .sort((a, b) => dateVal(b.date) - dateVal(a.date));
  const future = parsed
    .filter((p) => dateVal(p.date) >= todayVal)
    .sort((a, b) => dateVal(a.date) - dateVal(b.date));
  return [...past, ...future].map((p) => p.ds);
}

function transformServiceShape(doc, lang, t) {
  const out = {};
  out.id =
    doc._id ??
    doc.id ??
    doc.slug ??
    String(doc.name).replace(/\s+/g, "-").toLowerCase();
  out.name =
    getLocalizedField(doc, "name", lang, t) ||
    getLocalizedField(doc, "title", lang, t) ||
    t("services.medicalService");
  out.image =
    doc.image || doc.imageUrl || doc.imageURL || doc.image_path || null;
  out.price =
    typeof doc.price === "number" ? doc.price : Number(doc.price) || 0;
  out.about =
    getLocalizedField(doc, "about", lang, t) ||
    getLocalizedField(doc, "description", lang, t) ||
    getLocalizedField(doc, "shortDescription", lang, t) ||
    "";
  const instructions = getLocalizedField(doc, "instructions", lang, t);
  out.instructions = Array.isArray(instructions) ? instructions : [];

  let dates = Array.isArray(doc.dates) ? doc.dates.slice() : [];
  let slotsMap = {};
  if (
    doc.slots &&
    !Array.isArray(doc.slots) &&
    typeof doc.slots === "object"
  ) {
    slotsMap = { ...doc.slots };
    if (dates.length === 0) dates = Object.keys(slotsMap);
  } else if (Array.isArray(doc.slots)) {
    const arr = doc.slots.slice();
    if (dates.length > 0) {
      dates.forEach((d) => (slotsMap[d] = arr.slice()));
    } else {
      const today = new Date().toISOString().split("T")[0];
      slotsMap[today] = arr.slice();
      dates = [today];
    }
  } else if (dates.length > 0) {
    dates.forEach((d) => (slotsMap[d] = []));
  } else {
    const today = new Date().toISOString().split("T")[0];
    dates = [today];
    slotsMap[today] = [];
  }

  out.dates = sortServiceDates(dates);
  out.slots = slotsMap;
  out.imageAlt =
    getLocalizedField(doc, "imageAlt", lang, t) ||
    getLocalizedField(doc, "alt", lang, t) ||
    out.name;
  out.raw = doc;
  return out;
}

export default function ServiceDetail() {
  const { t, lang } = useI18n();
  const dateLocale = lang === "am" ? "am-ET" : lang === "om" ? "om-ET" : "en-ET";
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useNotifications();

  const { isSignedIn, getToken } = useAuth();

  const [selectedDate, setSelectedDate] = useState("");
  const [selectedTime, setSelectedTime] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [mobile, setMobile] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("");

  const [email, setEmail] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("Online");

  const [service, setService] = useState(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);

  // Ethiopian mobile numbers: +251 9XXXXXXXX (or 09XXXXXXXX / 9XXXXXXXX)
  const normalizeMobile = (m) => {
    let digits = (m || "").replace(/\D/g, "");
    if (digits.startsWith("251")) digits = digits.slice(3);
    if (digits.startsWith("0")) digits = digits.slice(1);
    return digits;
  };

  const isValidMobile = (m) => /^[79]\d{8}$/.test(normalizeMobile(m));

  const isValidAge = (a) => {
    if (a === "" || a === null || a === undefined) return false;
    const n = Number(a);
    return Number.isInteger(n) && n > 0 && n < 150;
  };

  function getClientMissingFields() {
    const missing = [];
    if (!customerName || !customerName.trim()) missing.push("patientName");
    if (!mobile || !isValidMobile(mobile)) missing.push("mobile (Ethiopian, e.g. 0911 234 567)");
    if (!selectedDate) missing.push("date");
    if (!selectedTime) missing.push("time");

    if (!isValidAge(age)) missing.push("age (positive integer)");
    if (!gender || !String(gender).trim()) missing.push("gender");
    return missing;
  }

  const isFormValid = () => getClientMissingFields().length === 0;

  useEffect(() => {
    let mounted = true;
    const controller = new AbortController();

    const endpoints = [
      `${API_BASE}/api/services/${encodeURIComponent(id)}`,
    ];

    async function tryFetch() {
      setLoading(true);
      setFetchError(null);

      let lastError = null;
      for (const url of endpoints) {
        try {
          const res = await fetch(url, {
            method: "GET",
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json",
            },
            signal: controller.signal,
          });

          if (res.status === 404) {
            lastError = new Error(`404 ${url}`);
            continue;
          }

          const contentType = res.headers.get("content-type") || "";
          if (!res.ok || !contentType.includes("application/json")) {
            const txt = await res.text().catch(() => "");
            lastError = new Error(
              `Bad response ${res.status} at ${url}: ${String(txt).slice(
                0,
                200,
              )}`,
            );
            continue;
          }

          const json = await res.json().catch(() => null);
          const doc = json?.data ?? json?.service ?? json;

          if (!doc) {
            lastError = new Error(`No service data at ${url}`);
            continue;
          }

          const transformed = transformServiceShape(doc, lang, t);

          if (!mounted) return;
          setService(transformed);
          if (transformed.dates && transformed.dates.length > 0) {
            setSelectedDate(transformed.dates[0]);
            setSelectedTime("");
          }
          setLoading(false);
          return;
        } catch (err) {
          if (err.name === "AbortError") return;
          lastError = err;
          continue;
        }
      }

      if (!mounted) return;
      console.warn("Unable to load service details from API:", lastError);
      setFetchError("common.requestFailed");
      setLoading(false);
    }

    tryFetch();

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [id, lang, t]);

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setSubmitError(null);
    setSuccessMessage(null);

    if (getClientMissingFields().length > 0) {
      setSubmitError("serviceDetail.requiredFields");
      return;
    }

    if (!service) {
      setSubmitError("serviceDetail.notLoaded");
      return;
    }

    if (!isSignedIn) {
      notify.warning(t("serviceDetail.signIn"));
      return;
    }

    setSubmitting(true);
    try {
      // get Clerk token (frontend)
      const token = await getToken().catch(() => null);

      // payload (replace the existing payload in ServiceDetail.jsx)
      const payload = {
        serviceId:
          (service?.raw && (service.raw._id || service.raw.id)) || service?.id,
        serviceName: service?.raw?.name || service?.name || "",
        // NEW: service image snapshot hints (backend will prefer DB but accepts these)
        serviceImageUrl:
          (service?.raw &&
            (service.raw.imageUrl ||
              service.raw.image ||
              service.raw.imageURL ||
              "")) ||
          service?.image ||
          "" ||
          "",
        serviceImagePublicId:
          (service?.raw &&
            (service.raw.imagePublicId ||
              (service.raw.image && service.raw.image.publicId) ||
              "")) ||
          "",
        patientName: customerName.trim(),
        mobile: `+251${normalizeMobile(mobile)}`,
        age: age ? Number(age) : undefined,
        gender: gender || "",
        date: selectedDate,
        time: selectedTime,
        fee: service?.price ?? 0,
        fees: service?.price ?? 0,
        paymentMethod: paymentMethod === "Cash" ? "Cash" : "Online",
        email: email || undefined,
        meta: {
          client: "frontend",
          serviceName: service?.raw?.name || service?.name,
        },
      };

      const headers = {
        "Content-Type": "application/json",
        Accept: "application/json",
      };

      if (token) {
        headers.Authorization = `Bearer ${token}`;
      } else {
        notify.error(t("serviceDetail.authError"));
        setSubmitting(false);
        return;
      }

      const res = await fetch(`${API_BASE}/api/service-appointments`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });

      const text = await res.text();
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = { rawText: text };
      }

      if (!res.ok) {
        const errMessage = json?.message || "common.requestFailed";
        setSubmitError(errMessage);
        notify.error(t(errMessage));
        setSubmitting(false);
        return;
      }

      const { checkoutUrl } = json || {};

      if (checkoutUrl) {
        window.location.href = checkoutUrl;
        return;
      }

      notify.success(t("serviceDetail.bookingSuccess"));
      setTimeout(() => {
        navigate("/appointments?payment_status=Paid", { replace: true });
      }, 700);

      setCustomerName("");
      setMobile("");
      setAge("");
      setGender("");
      setSelectedDate("");
      setSelectedTime("");
      setEmail("");
    } catch (err) {
      console.error("Booking submit error:", err);
      setSubmitError("serviceDetail.networkError");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className={serviceDetailStyles.loadingContainer}>
        <div className={serviceDetailStyles.loadingCard}>
          <h2 className={serviceDetailStyles.loadingTitle}>
            {t("serviceDetail.loading")}
          </h2>
          <p className={serviceDetailStyles.loadingText}>
            {t("serviceDetail.fetching")}
          </p>
        </div>
      </div>
    );
  }

  if (!service) {
    return (
      <div className={serviceDetailStyles.loadingContainer}>
        <div className={serviceDetailStyles.loadingCard}>
          <h2 className={serviceDetailStyles.loadingTitle}>
            {t("serviceDetail.notFound")}
          </h2>
          <p className={serviceDetailStyles.loadingText}>
            {fetchError ? t(fetchError) : t("serviceDetail.selectValid")}
          </p>
          <Link to="/services" className={serviceDetailStyles.backToServices}>
            {t("serviceDetail.back")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={serviceDetailStyles.pageContainer}>
      <div className={serviceDetailStyles.navBar}>
        <div className={serviceDetailStyles.navContainer}>
          <Link to="/services" className={serviceDetailStyles.backButton}>
            <ArrowLeft size={18} />
            {t("serviceDetail.back")}
          </Link>
        </div>
      </div>

      <div className={serviceDetailStyles.mainGrid}>
        {/* LEFT */}
        <div className={serviceDetailStyles.leftColumn}>
          <div className={serviceDetailStyles.imageContainer}>
            <img
              src={service.image || "/placeholder-service.png"}
              alt={service.name}
              className={serviceDetailStyles.image}
            />
          </div>

          <div className={serviceDetailStyles.detailsContainer}>
            <h3 className={serviceDetailStyles.detailsTitle}>
              <Phone size={20} />
              {t("booking.yourDetails")}
            </h3>

            <div className={serviceDetailStyles.detailsGrid}>
              <input
                required
                type="text"
                placeholder={`${t("common.fullName")} *`}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className={serviceDetailStyles.input}
              />

              <input
                type="text"
                required
                placeholder={`${t("common.mobile")} (e.g. 0911 234 567) *`}
                maxLength={12}
                value={mobile}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))}
                className={
                  mobile && !isValidMobile(mobile)
                    ? serviceDetailStyles.invalidInput
                    : serviceDetailStyles.input
                }
              />

              <input
                type="number"
                required
                placeholder={`${t("common.age")} *`}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className={serviceDetailStyles.input}
              />

              <select
                value={gender}
                required
                onChange={(e) => setGender(e.target.value)}
                className={serviceDetailStyles.input}
              >
                <option value="">{`${t("common.gender")} *`}</option>
                <option value="Male">{t("common.male")}</option>
                <option value="Female">{t("common.female")}</option>
                <option value="Other">{t("common.other")}</option>
              </select>

              <input
                type="email"
                placeholder={`${t("common.email")} (${t("common.optional")})`}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={serviceDetailStyles.emailInput}
              />
            </div>

            <div className={serviceDetailStyles.dateSection}>
              <label className={serviceDetailStyles.paymentLabel}>
                {t("serviceDetail.paymentMethod")}
              </label>
              <div className={serviceDetailStyles.paymentOptions}>
                <label
                  className={serviceDetailStyles.paymentOption(
                    paymentMethod === "Cash",
                  )}
                >
                  <input
                    type="radio"
                    name="payment"
                    value="Cash"
                    checked={paymentMethod === "Cash"}
                    onChange={() => setPaymentMethod("Cash")}
                    className={serviceDetailStyles.paymentInput}
                  />
                  {t("common.cash")}
                </label>
                <label
                  className={serviceDetailStyles.paymentOption(
                    paymentMethod === "Online",
                  )}
                >
                  <input
                    type="radio"
                    name="payment"
                    value="Online"
                    checked={paymentMethod === "Online"}
                    onChange={() => setPaymentMethod("Online")}
                    className={serviceDetailStyles.paymentInput}
                  />
                  {t("common.online")}
                </label>
              </div>
            </div>
          </div>

          {/* DATE */}
          <div>
            <h2 className={serviceDetailStyles.dateTitle}>{`${t("common.date")} *`}</h2>
            <div className={serviceDetailStyles.dateScrollContainer}>
              <div className={serviceDetailStyles.dateButtonsContainer}>
                {service.dates.map((d) => (
                  <button
                    key={d}
                    onClick={() => {
                      setSelectedDate(d);
                      setSelectedTime("");
                    }}
                    className={serviceDetailStyles.dateButton(
                      selectedDate === d,
                    )}
                  >
                    {new Date(`${d}T00:00:00`).toLocaleDateString(dateLocale, { weekday: "short", month: "short", day: "numeric" })}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* TIME */}
          {selectedDate && (
            <div className={serviceDetailStyles.timeSection}>
              <h2 className={serviceDetailStyles.timeTitle}>{`${t("common.time")} *`}</h2>
              <div className={serviceDetailStyles.timeScrollContainer}>
                <div className={serviceDetailStyles.timeButtonsContainer}>
                  {(service.slots[selectedDate] || []).map((t) => (
                    <button
                      key={t}
                      onClick={() => setSelectedTime(t)}
                      className={serviceDetailStyles.timeButton(
                        selectedTime === t,
                      )}
                    >
                      <Clock className={`${iconSize.small} mr-1`} />
                      {t}
                    </button>
                  ))}
                  {(!service.slots[selectedDate] ||
                    service.slots[selectedDate].length === 0) && (
                      <div className={serviceDetailStyles.noSlotsMessage}>
                        {t("serviceDetail.noSlots")}
                      </div>
                    )}
                </div>
              </div>
            </div>
          )}

          <div>
            {submitError && (
              <div className={serviceDetailStyles.errorMessage}>
                {t(submitError)}
              </div>
            )}
            {successMessage && (
              <div className={serviceDetailStyles.successMessage}>
                {successMessage}
              </div>
            )}
            <button
              disabled={!isFormValid() || submitting}
              onClick={handleSubmit}
              className={serviceDetailStyles.submitButton(
                isFormValid() && !submitting,
                submitting,
              )}
            >
              <Send />
              {submitting
                ? t("booking.submitting")
                : `${t("booking.confirm")} ${service.price ? `• ETB ${service.price}` : ""
                }`}
            </button>
          </div>
        </div>

        {/* RIGHT */}
        <div className={serviceDetailStyles.rightColumn}>
          <h1 className={serviceDetailStyles.serviceName}>{service.name}</h1>

          <div className={serviceDetailStyles.aboutContainer}>
            <h2 className={serviceDetailStyles.aboutTitle}>
              <FileText /> {t("serviceDetail.aboutService")}
            </h2>
            <p className={serviceDetailStyles.aboutText}>{service.about}</p>
          </div>

          <div className={serviceDetailStyles.priceContainer}>
            <Banknote />
            <span className={serviceDetailStyles.priceText}>
              ETB {service.price}
            </span>
          </div>

          <div className={serviceDetailStyles.instructionsContainer}>
            <h3 className={serviceDetailStyles.instructionsTitle}>
              {t("serviceDetail.preTest")}
            </h3>
            <ul className={serviceDetailStyles.instructionsList}>
              {service.instructions.map((i, idx) => (
                <li key={idx}>{i}</li>
              ))}
            </ul>
          </div>

          <div className={serviceDetailStyles.summaryContainer}>
            <h3 className={serviceDetailStyles.summaryTitle}>
              {t("booking.summary")}
            </h3>
            <div className={serviceDetailStyles.summaryContent}>
              <p>
                <b>{t("common.name")}:</b> {customerName || t("booking.notSelected")}
              </p>
              <p>
                <b>{t("common.mobile")}:</b> {mobile ? `+251${normalizeMobile(mobile)}` : t("booking.notSelected")}
              </p>
              <p>
                <b>{t("common.age")}:</b> {age || t("booking.notSelected")}
              </p>
              <p>
                <b>{t("common.gender")}:</b> {gender ? t(`common.${gender.toLowerCase()}`) : t("booking.notSelected")}
              </p>
              <p>
                <b>{t("common.date")}:</b> {selectedDate || t("booking.notSelected")}
              </p>
              <p>
                <b>{t("common.time")}:</b> {selectedTime || t("booking.notSelected")}
              </p>
              <p>
                <b>{t("common.payment")}:</b> {paymentMethod === "Cash" ? t("common.cash") : t("common.online")}
              </p>
              <p>
                <b>{t("serviceDetail.price")}:</b> ETB {service.price}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
