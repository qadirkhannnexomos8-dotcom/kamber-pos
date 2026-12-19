const configuredApiBase = String(import.meta.env.NEXT_PUBLIC_API_BASE_URL || import.meta.env.VITE_API_BASE_URL || "").trim();
// The same-origin path also works with the development proxy.
const API_BASE_URL = (configuredApiBase || "/api").replace(/\/+$/, "");
const useViteProxy = import.meta.env.DEV && API_BASE_URL === "/api";

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
    this.auditEvents = [];
  }
}

export async function apiRequest(path, { method = "GET", body, role = "staff", ownerPinToken } = {}) {
  let response;
  try {
    response = await fetch(`${useViteProxy ? "/api" : API_BASE_URL}${path}`, {
      method,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        "x-user-role": role,
        "x-user-id": role === "owner" ? "1" : "2",
        ...(ownerPinToken ? { "x-owner-pin-token": ownerPinToken } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError("The backend is unavailable.", 0);
  }

  const isJson = response.headers.get("content-type")?.includes("application/json");
  const payload = await response.json().catch(() => ({}));
  // Vite returns an HTML 500 page when its local API proxy cannot reach the server.
  if (useViteProxy && response.status >= 500 && !isJson) {
    throw new ApiError("The backend is unavailable.", 0);
  }
  if (!response.ok) {
    const error = new ApiError(payload.error || `Request failed (${response.status}).`, response.status);
    error.auditEvents = payload.audit_events ?? (payload.audit_event ? [payload.audit_event] : []);
    throw error;
  }
  return payload.data ?? payload;
}

export { API_BASE_URL };
