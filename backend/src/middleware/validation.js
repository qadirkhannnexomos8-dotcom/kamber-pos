export class HttpError extends Error {
  constructor(status, message, auditEvents = null) {
    super(message);
    this.status = status;
    this.auditEvents = auditEvents == null ? [] : Array.isArray(auditEvents) ? auditEvents : [auditEvents];
  }
}

export function requireObjectBody(request, _response, next) {
  if (!request.body || typeof request.body !== "object" || Array.isArray(request.body)) {
    return next(new HttpError(400, "Request body must be a JSON object."));
  }
  next();
}

export function positiveNumber(value, label) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    throw new HttpError(400, `${label} must be a number greater than zero.`);
  }
  return number;
}

export function nonNegativeNumber(value, label, fallback = 0) {
  const number = value === undefined || value === null || value === "" ? fallback : Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new HttpError(400, `${label} must be a non-negative number.`);
  }
  return number;
}

// PostgreSQL numeric(..., 2) stores cents/hundredths. Normalize before any
// totals, balances, or stock arithmetic so JSON and PostgreSQL behave alike.
export function quantityOrRate(value, label, { allowZero = false, maxIntegerDigits = 12 } = {}) {
  const parsed = allowZero ? nonNegativeNumber(value, label) : positiveNumber(value, label);
  const rounded = Math.round((parsed + Number.EPSILON) * 100) / 100;
  if (!Number.isFinite(rounded) || (allowZero ? rounded < 0 : rounded <= 0)) {
    throw new HttpError(400, `${label} must remain ${allowZero ? "non-negative" : "greater than zero"} at two decimal places.`);
  }
  if (rounded >= 10 ** maxIntegerDigits) throw new HttpError(400, `${label} exceeds the supported numeric range.`);
  return rounded;
}

