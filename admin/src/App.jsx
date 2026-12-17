import { useEffect, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
} from "react-router-dom";

import Navbar from "./components/Navbar/Navbar";
import AdminWelcomePage from "./components/AdminWelcomePage/AdminWelcomePage";
import AdminLoginPage from "./components/AdminLoginPage/AdminLoginPage";
import DashboardPage from "./components/DashboardPage/DashboardPage";
import AddPage from "./components/AddPage/AddPage";
import ListPage from "./components/ListPage/ListPage";
import AppointmentsPage from "./components/AppointmentsPage/AppointmentsPage";
import AddService from "./components/AddService/AddService";
import ListServicePage from "./components/ListServicePage/ListServicePage";
import ServiceAppointmentsPage from "./components/ServiceAppointmentsPage/ServiceAppointmentsPage";
import ServiceDashboard from "./components/ServiceDashboard/ServiceDashboard";
import { ADMIN_TOKEN_KEY } from "./config";
import { NotificationProvider } from "./notifications/NotificationSystem";

function hasActiveAdminToken() {
  const token = localStorage.getItem(ADMIN_TOKEN_KEY);
  if (!token) return false;

  try {
    const payloadPart = token.split(".")[1];
    if (!payloadPart) throw new Error("Invalid token");
    const base64 = payloadPart.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const bytes = Uint8Array.from(atob(padded), (character) =>
      character.charCodeAt(0),
    );
    const payload = JSON.parse(new TextDecoder().decode(bytes));
    if (payload.role === "admin" && payload.exp > Date.now() / 1000) {
      return true;
    }
  } catch {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    return false;
  }

  localStorage.removeItem(ADMIN_TOKEN_KEY);
  return false;
}

export default function App() {
  const [authenticated, setAuthenticated] = useState(hasActiveAdminToken);

  useEffect(() => {
    const syncAuthentication = () => setAuthenticated(hasActiveAdminToken());
    window.addEventListener("admin-auth-changed", syncAuthentication);
    window.addEventListener("storage", syncAuthentication);
    return () => {
      window.removeEventListener("admin-auth-changed", syncAuthentication);
      window.removeEventListener("storage", syncAuthentication);
    };
  }, []);

  return (
    <BrowserRouter>
      <NotificationProvider>
        <Routes>
        <Route
          path="/"
          element={
            authenticated ? (
              <Navigate to="/dashboard" replace />
            ) : (
              <>
                <Navbar />
                <AdminWelcomePage />
              </>
            )
          }
        />
        <Route
          path="/login"
          element={
            authenticated ? (
              <Navigate to="/dashboard" replace />
            ) : (
              <AdminLoginPage />
            )
          }
        />
        <Route
          element={
            authenticated ? (
              <>
                <Navbar authenticated />
                <Outlet />
              </>
            ) : (
              <Navigate to="/" replace />
            )
          }
        >
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/doctors/add" element={<AddPage />} />
          <Route path="/doctors" element={<ListPage />} />
          <Route path="/appointments" element={<AppointmentsPage />} />
          <Route path="/services/add" element={<AddService />} />
          <Route path="/services/edit/:serviceId" element={<AddService />} />
          <Route path="/services" element={<ListServicePage />} />
          <Route
            path="/service-appointments"
            element={<ServiceAppointmentsPage />}
          />
          <Route path="/service-dashboard" element={<ServiceDashboard />} />
        </Route>
        <Route
          path="*"
          element={
            <Navigate
              to={authenticated ? "/dashboard" : "/"}
              replace
            />
          }
        />
        </Routes>
      </NotificationProvider>
    </BrowserRouter>
  );
}
