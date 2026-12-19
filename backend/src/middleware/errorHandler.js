import { HttpError } from "./validation.js";

export function notFound(_request, _response, next) {
  next(new HttpError(404, "Route not found."));
}

export function errorHandler(error, _request, response, _next) {
  const status = Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) console.error(error);
  response.status(status).json({
    error: status >= 500 ? "Internal server error." : error.message,
    ...(error.auditEvents?.length ? { audit_events: error.auditEvents } : {}),
  });
}
