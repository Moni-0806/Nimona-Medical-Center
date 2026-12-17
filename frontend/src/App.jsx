import { useEffect, useState } from "react";
import { CircleChevronUp } from "lucide-react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";

import Navbar from "./components/Navbar/Navbar";
import Home from "./components/Home/Home";
import DoctorsPage from "./components/DoctorsPage/DoctorsPage";
import DoctorDetail from "./pages/DoctorDetail/DoctorDetail";
import ServicePage from "./components/ServicePage/ServicePage";
import ServiceDetail from "./pages/ServiceDetailPage/ServiceDetailPage";
import AppointmentPage from "./components/AppointmentPage/AppointmentPage";
import ContactPage from "./components/ContactPage/ContactPage";
import LoginPage from "./components/LoginPage/LoginPage";
import DoctorDashboard from "./doctor/DashboardPage/DashboardPage";
import DoctorAppointments from "./doctor/ListPage/ListPage";
import DoctorEditProfile from "./doctor/EditProfilePage/EditProfilePage";
import Footer from "./components/Footer/Footer";
import { useI18n } from "./i18n.jsx";
import { NotificationProvider } from "./notifications/NotificationSystem.jsx";

const ScrollButton = () => {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handleScroll = () => setVisible(window.scrollY > 200);
    window.addEventListener("scroll", handleScroll);

    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      style={{
        position: "fixed",
        right: "16px",
        bottom: "24px",
        zIndex: 50,
      }}
      aria-label={t("a11y.scrollToTop")}
    >
      <CircleChevronUp size={22} />
    </button>
  );
};

function AppContent() {
  const location = useLocation();
  const isStandaloneAdmin =
    location.pathname === "/doctor-login" ||
    location.pathname.startsWith("/doctor-admin/");

  return (
    <>
      {!isStandaloneAdmin && <Navbar />}

      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/doctors" element={<DoctorsPage />} />
        <Route path="/doctors/:id" element={<DoctorDetail />} />
        <Route path="/services" element={<ServicePage />} />
        <Route path="/services/:id" element={<ServiceDetail />} />
        <Route path="/appointments" element={<AppointmentPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/doctor-login" element={<LoginPage />} />

        <Route path="/doctor-admin/:doctorId" element={<DoctorDashboard />} />
        <Route
          path="/doctor-admin/:doctorId/appointments"
          element={<DoctorAppointments />}
        />
        <Route
          path="/doctor-admin/:doctorId/edit"
          element={<DoctorEditProfile />}
        />

        <Route path="/appointment/success" element={<AppointmentPage />} />
        <Route path="/appointment/cancel" element={<AppointmentPage />} />
        <Route
          path="/service-appointment/success"
          element={<AppointmentPage />}
        />
        <Route
          path="/service-appointment/cancel"
          element={<AppointmentPage />}
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {!isStandaloneAdmin && <Footer />}
      {!isStandaloneAdmin && <ScrollButton />}
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <NotificationProvider>
        <AppContent />
      </NotificationProvider>
    </BrowserRouter>
  );
}
