export const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:4000"
).replace(/\/+$/, "");

export const ADMIN_TOKEN_KEY = "adminToken_v1";

export function adminFetch(resource, options = {}) {
  const headers = new Headers(options.headers || {});
  const token = localStorage.getItem(ADMIN_TOKEN_KEY);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(resource, { ...options, headers }).then((response) => {
    if (response.status === 401 && token) {
      localStorage.removeItem(ADMIN_TOKEN_KEY);
      window.dispatchEvent(new Event("admin-auth-changed"));
    }
    return response;
  });
}
