const knownLabels = {
  "general physician": "dept.general",
  cardiology: "dept.cardio",
  orthopedics: "dept.ortho",
  dermatology: "dept.derma",
  pediatrics: "dept.pedia",
  gynecology: "dept.gyn",
  "medical service": "services.medicalService",
  "general consultation": "contact.service.generalConsultation",
  "adult checkup": "contact.service.adultCheckup",
  vaccination: "contact.service.vaccination",
  "health screening": "contact.service.healthScreening",
  ecg: "contact.service.ecg",
  echocardiography: "contact.service.echocardiography",
  "stress test": "contact.service.stressTest",
  "heart consultation": "contact.service.heartConsultation",
  "fracture care": "contact.service.fractureCare",
  "joint pain consultation": "contact.service.jointPain",
  physiotherapy: "contact.service.physiotherapy",
  "skin consultation": "contact.service.skinConsultation",
  "allergy test": "contact.service.allergyTest",
  "acne treatment": "contact.service.acneTreatment",
  "child checkup": "contact.service.childCheckup",
  "vaccination (child)": "contact.service.childVaccination",
  "growth monitoring": "contact.service.growthMonitoring",
  "antenatal care": "contact.service.antenatalCare",
  "pap smear": "contact.service.papSmear",
  ultrasound: "contact.service.ultrasound",
  "blood test": "contact.service.bloodTest",
  "x-ray": "contact.service.xray",
  "blood pressure check": "contact.service.bloodPressure",
  "blood sugar test": "contact.service.bloodSugar",
  "full blood count": "contact.service.fullBloodCount",
  "x-ray scan": "contact.service.xrayScan",
};

export function getLocalizedField(record, field, lang, t) {
  const languageName = lang[0].toUpperCase() + lang.slice(1);
  const localizedValue =
    record?.translations?.[lang]?.[field] ??
    record?.[`${field}Translations`]?.[lang] ??
    record?.[`${field}_${lang}`] ??
    record?.[`${field}${languageName}`];
  const value = localizedValue ?? record?.[field];
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") {
    return value[lang] ?? value.en ?? Object.values(value)[0] ?? "";
  }
  if (!localizedValue && lang !== "en" && t && typeof value === "string") {
    const key = knownLabels[value.trim().toLowerCase()];
    if (key) return t(key);
  }
  return value ?? "";
}
