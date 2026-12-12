import { createElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Banknote,
  CalendarDays,
  CheckCircle,
  ClipboardList,
  RefreshCw,
  Search,
  X,
  XCircle,
} from "lucide-react";
import { API_BASE, adminFetch } from "../../config";
import { useI18n } from "../../i18n";

const SERVICE_PAGE_SIZE = 500;

async function fetchAllServices() {
  const services = [];
  let page = 1;
  let total = Number.POSITIVE_INFINITY;

  while (services.length < total) {
    const query = new URLSearchParams({
      page: String(page),
      limit: String(SERVICE_PAGE_SIZE),
    });
    const response = await adminFetch(`${API_BASE}/api/services?${query}`);
    if (!response.ok) {
      throw new Error(`Failed to fetch services (${response.status})`);
    }

    const body = await response.json();
    const items = body.services || body.data || body.items;
    if (!Array.isArray(items)) {
      throw new Error("The service list response is invalid");
    }

    services.push(...items);
    const reportedTotal = Number(body.meta?.total);
    total = Number.isFinite(reportedTotal)
      ? reportedTotal
      : services.length + (items.length === SERVICE_PAGE_SIZE ? 1 : 0);
    if (items.length === 0) break;
    page += 1;
  }

  return services;
}

function normalizeService(service) {
  const id = service._id || service.id || String(Math.random()).slice(2);
  const name = service.name || service.title || service.serviceName || "Untitled Service";
  const price = Number(
    service.price ?? service.fee ?? service.fees ?? service.cost ?? service.amount,
  ) || 0;
  const totalAppointments =
    service.totalAppointments ?? service.appointments?.total ?? service.count ?? 0;
  const completed =
    service.completed ?? service.appointments?.completed ?? service.completedAppointments ?? 0;
  const canceled =
    service.canceled ?? service.appointments?.canceled ?? service.canceledAppointments ?? 0;

  return {
    id,
    name,
    price,
    image: service.imageUrl || service.image || service.avatar || "",
    totalAppointments: Number(totalAppointments) || 0,
    completed: Number(completed) || 0,
    canceled: Number(canceled) || 0,
  };
}

export default function ServiceDashboard({ services: servicesProp = null }) {
  const { t } = useI18n();
  const [services, setServices] = useState(
    Array.isArray(servicesProp) ? servicesProp.map(normalizeService) : [],
  );
  const [loading, setLoading] = useState(!Array.isArray(servicesProp));
  const [error, setError] = useState(null);
  const [statsWarning, setStatsWarning] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const mountedRef = useRef(true);
  const fetchingRef = useRef(false);

  const fetchServices = useCallback(async (showLoading = false) => {
    if (Array.isArray(servicesProp)) {
      setServices(servicesProp.map(normalizeService));
      setError(null);
      setStatsWarning(null);
      setLoading(false);
      return;
    }
    if (fetchingRef.current) return;

    fetchingRef.current = true;
    if (showLoading) setLoading(true);
    setError(null);
    setStatsWarning(null);
    try {
      const serviceList = await fetchAllServices();
      let serviceStats = [];

      try {
        const statsResponse = await adminFetch(
          `${API_BASE}/api/service-appointments/stats/summary`,
        );
        if (!statsResponse.ok) {
          throw new Error(`Statistics request failed (${statsResponse.status})`);
        }
        const statsBody = await statsResponse.json();
        serviceStats = statsBody.services || statsBody.data || statsBody.items;
        if (!Array.isArray(serviceStats)) {
          throw new Error("The service statistics response is invalid");
        }
      } catch (statsError) {
        console.error("Failed to load service appointment statistics:", statsError);
        if (mountedRef.current) {
          setStatsWarning("Services loaded, but appointment statistics could not be fetched.");
        }
      }

      const statsById = new Map(
        serviceStats.map((stats) => [String(stats._id || stats.id), stats]),
      );
      const list = serviceList.map((service) => {
        const stats = statsById.get(String(service._id || service.id));
        return stats ? { ...service, ...stats } : service;
      });

      if (mountedRef.current) {
        setServices(list.map(normalizeService));
        setError(null);
      }
    } catch (fetchError) {
      if (mountedRef.current) {
        console.error("Failed to load services:", fetchError);
        setError("Failed to load services");
      }
    } finally {
      fetchingRef.current = false;
      if (mountedRef.current && showLoading) setLoading(false);
    }
  }, [servicesProp]);

  useEffect(() => {
    mountedRef.current = true;
    fetchServices(true);
    if (Array.isArray(servicesProp)) {
      return () => {
        mountedRef.current = false;
      };
    }
    const refresh = () => fetchServices(false);
    const interval = window.setInterval(refresh, 10000);
    window.addEventListener("focus", refresh);
    window.addEventListener("services:updated", refresh);
    return () => {
      mountedRef.current = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("services:updated", refresh);
    };
  }, [fetchServices, servicesProp]);

  const filteredServices = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return services;
    const numericQuery = Number(query);
    return services.filter(
      (service) =>
        service.name.toLowerCase().includes(query) ||
        service.price.toString().includes(query) ||
        (!Number.isNaN(numericQuery) && service.price <= numericQuery),
    );
  }, [services, searchQuery]);

  const visibleServices = showAll
    ? filteredServices
    : filteredServices.slice(0, 8);
  const totals = useMemo(
    () =>
      services.reduce(
        (sum, service) => ({
          services: sum.services + 1,
          appointments: sum.appointments + service.totalAppointments,
          completed: sum.completed + service.completed,
          canceled: sum.canceled + service.canceled,
          earnings: sum.earnings + service.completed * service.price,
        }),
        { services: 0, appointments: 0, completed: 0, canceled: 0, earnings: 0 },
      ),
    [services],
  );
  const formatCurrency = (value) => `ETB ${Number(value || 0).toLocaleString("en-ET")}`;
  const statistics = [
    {
      label: "Total Services",
      value: totals.services,
      Icon: ClipboardList,
      tone: "border-emerald-100 bg-emerald-50 text-emerald-700",
    },
    {
      label: "Total Appointments",
      value: totals.appointments,
      Icon: CalendarDays,
      tone: "border-teal-100 bg-teal-50 text-teal-700",
    },
    {
      label: "Total Earning",
      value: formatCurrency(totals.earnings),
      Icon: Banknote,
      tone: "border-amber-100 bg-amber-50 text-amber-700",
    },
    {
      label: "Completed",
      value: totals.completed,
      Icon: CheckCircle,
      tone: "border-emerald-100 bg-emerald-50 text-emerald-700",
    },
    {
      label: "Canceled",
      value: totals.canceled,
      Icon: XCircle,
      tone: "border-rose-100 bg-rose-50 text-rose-700",
    },
  ];

  return (
    <main className="admin-page-shell min-h-[calc(100vh-65px)] bg-[linear-gradient(135deg,#edf8f4_0%,#f8fcfa_54%,#edf4fb_100%)] px-4 py-7 sm:px-6">
      <div className="admin-container mx-auto max-w-[1200px] space-y-6">
        <header className="flex flex-col gap-4 rounded-[26px] border border-emerald-100/80 bg-gradient-to-br from-white via-white to-emerald-50/80 p-5 shadow-[0_14px_38px_rgba(15,23,42,.06)] sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-lg shadow-emerald-900/15">
              <ClipboardList size={26} />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[30px]">
                {t("Service Dashboard")}
              </h1>
              <p className="mt-1 text-sm font-medium text-slate-600">
                {t("Overview of services, appointments and earnings")}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-2xs">
              <ClipboardList size={15} className="text-emerald-700" />
              {t("{count} services").replace("{count}", String(services.length))}
            </span>
            <button
              type="button"
              onClick={() => fetchServices(true)}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 text-sm font-bold text-emerald-800 shadow-2xs transition hover:border-emerald-300 hover:bg-emerald-50 disabled:opacity-60"
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              {t("Refresh")}
            </button>
          </div>
        </header>

        <section
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
          aria-label={t("Service statistics")}
        >
          {statistics.map(({ label, value, Icon, tone }) => (
            <article
              key={label}
              className="admin-compact-card group flex items-start justify-between gap-3 rounded-2xl border border-slate-200/80 bg-gradient-to-br from-white to-slate-50/90 p-5 shadow-[0_8px_24px_rgba(15,23,42,.05)] transition duration-200 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-[0_14px_30px_rgba(15,23,42,.08)]"
            >
              <div className="min-w-0">
                <p className="truncate text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">
                  {t(label)}
                </p>
                <p className="mt-2 break-words text-xl font-bold leading-tight tracking-tight text-slate-900 tabular-nums">
                  {value}
                </p>
              </div>
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition-transform group-hover:scale-105 ${tone}`}
              >
                {createElement(Icon, { size: 19, strokeWidth: 2 })}
              </span>
            </article>
          ))}
        </section>

        <section className="admin-compact-card rounded-2xl border border-slate-200/80 bg-white/95 p-4 shadow-sm sm:p-5">
          <label className="sr-only" htmlFor="service-search">
            {t("Search services")}
          </label>
          <div className="relative max-w-md">
            <Search
              size={17}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-emerald-700"
            />
            <input
              id="service-search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={t("Search service...")}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/80 pl-11 pr-10 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label={t("Clear search")}
                className="admin-icon-btn absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </section>

        {error && (
          <p
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50/90 px-5 py-4 text-sm font-semibold text-rose-800"
          >
            {t(error)}
          </p>
        )}
        {statsWarning && (
          <p
            role="status"
            className="rounded-2xl border border-amber-200 bg-amber-50/90 px-5 py-4 text-sm font-semibold text-amber-800"
          >
            {t(statsWarning)}
          </p>
        )}
        {loading && (
          <p
            role="status"
            className="rounded-2xl border border-slate-200/80 bg-white/90 px-5 py-8 text-center text-sm font-medium text-slate-600 shadow-sm"
          >
            {t("Loading services...")}
          </p>
        )}

        <section className="admin-no-pad overflow-hidden rounded-[24px] border border-slate-200/80 bg-white shadow-[0_12px_32px_rgba(15,23,42,.06)]">
          {/* Mobile Card View */}
          <div className="divide-y divide-slate-100 md:hidden">
            {visibleServices.map((service) => {
              const earning = service.completed * service.price;
              return (
                <div key={service.id} className="space-y-3 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {service.image ? (
                        <img
                          src={service.image}
                          alt={service.name}
                          className="h-11 w-11 shrink-0 rounded-2xl border border-emerald-100 bg-slate-50 object-cover"
                          onError={(event) => {
                            event.currentTarget.style.display = "none";
                          }}
                        />
                      ) : (
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-100 bg-emerald-50 text-emerald-700">
                          <ClipboardList size={18} />
                        </span>
                      )}
                      <span className="truncate text-sm font-bold text-slate-900">
                        {service.name}
                      </span>
                    </div>
                    <span className="shrink-0 rounded-xl bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">
                      {formatCurrency(service.price)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center text-xs">
                    <div>
                      <p className="text-slate-500">{t("Appointments")}</p>
                      <p className="mt-0.5 font-bold text-slate-800">
                        {service.totalAppointments}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">{t("Completed")}</p>
                      <p className="mt-0.5 font-bold text-emerald-700">
                        {service.completed}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">{t("Canceled")}</p>
                      <p className="mt-0.5 font-bold text-rose-700">
                        {service.canceled}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">{t("Earnings")}</span>
                    <span className="font-bold text-slate-900">
                      {formatCurrency(earning)}
                    </span>
                  </div>
                </div>
              );
            })}
            {visibleServices.length === 0 && !loading && (
              <p className="p-8 text-center text-sm text-slate-500">
                {t("No services found.")}
              </p>
            )}
          </div>

          {/* Desktop Table View */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[700px] text-left">
              <thead className="border-b border-slate-200/80 bg-slate-50/90">
                <tr>
                  {[
                    "Service",
                    "Price",
                    "Appointments",
                    "Completed",
                    "Canceled",
                    "Earnings",
                  ].map((label, idx) => (
                    <th
                      key={label}
                      scope="col"
                      className={`px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-slate-600 ${
                        idx >= 2 && idx <= 4
                          ? "text-center"
                          : idx === 5
                            ? "text-right"
                            : ""
                      }`}
                    >
                      {t(label)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleServices.map((service) => {
                  const earning = service.completed * service.price;
                  return (
                    <tr
                      key={service.id}
                      className="transition-colors hover:bg-emerald-50/40"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          {service.image ? (
                            <img
                              src={service.image}
                              alt={service.name}
                              className="h-11 w-11 shrink-0 rounded-2xl border border-slate-100 bg-slate-50 object-cover shadow-2xs"
                              onError={(event) => {
                                event.currentTarget.style.display = "none";
                              }}
                            />
                          ) : (
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-100 bg-emerald-50 text-emerald-700">
                              <ClipboardList size={18} />
                            </span>
                          )}
                          <span className="text-sm font-bold text-slate-900">
                            {service.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-sm font-semibold text-slate-800 tabular-nums">
                        {formatCurrency(service.price)}
                      </td>
                      <td className="px-5 py-3.5 text-center text-sm font-semibold text-slate-800 tabular-nums">
                        {service.totalAppointments}
                      </td>
                      <td className="px-5 py-3.5 text-center tabular-nums">
                        <span className="inline-flex min-w-8 items-center justify-center rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                          {service.completed}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-center tabular-nums">
                        <span className="inline-flex min-w-8 items-center justify-center rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700">
                          {service.canceled}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right text-sm font-bold text-slate-900 tabular-nums">
                        {formatCurrency(earning)}
                      </td>
                    </tr>
                  );
                })}
                {visibleServices.length === 0 && !loading && (
                  <tr>
                    <td
                      colSpan={6}
                      className="p-10 text-center text-sm font-medium text-slate-500"
                    >
                      {t("No services found.")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {filteredServices.length > 8 && (
          <div className="flex justify-center">
            <button
              type="button"
              className="inline-flex items-center justify-center rounded-xl border border-emerald-200 bg-white px-5 text-sm font-bold text-emerald-800 shadow-2xs transition hover:border-emerald-300 hover:bg-emerald-50"
              onClick={() => setShowAll((value) => !value)}
            >
              {t(showAll ? "Show less" : "Show more")}{" "}
              {!showAll && `(${filteredServices.length - 8})`}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
