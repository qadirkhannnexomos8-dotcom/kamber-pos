// Development/mock role context. Replace this with verified authentication before production.
import { isOwnerPinTokenValid } from "../config/ownerPinTokens.js";
export function requestContext(request, _response, next) {
  const role = String(request.get("x-user-role") ?? request.body?.role ?? request.body?.user_role ?? "").trim().toLowerCase();
  const normalizedRole = role === "owner" ? "owner" : "staff";
  request.user = {
    id: request.get("x-user-id") ?? request.body?.user_id ?? (normalizedRole === "owner" ? "1" : "2"),
    role: normalizedRole,
  };
  next();
}

export function requireOwner(request, response, next) {
  if (request.user?.role !== "owner") {
    return response.status(403).json({ error: "Owner role is required for this action." });
  }
  next();
}

export function requireOwnerPin(request, response, next) {
  const token = request.get("x-owner-pin-token");
  if (!isOwnerPinTokenValid(token, request.user?.id)) {
    return response.status(403).json({ error: "Owner PIN verification is required for this action." });
  }
  next();
}

export function requireOwnerForSensitiveBill(request, response, next) {
  const items = Array.isArray(request.body?.items) ? request.body.items : [];
  const discount = Number(request.body?.discount_amount ?? 0);
  const undercut = items.some((item) => {
    const rate = Number(item?.unit_rate);
    const reference = Number(item?.reference_rate);
    return Number.isFinite(rate) && Number.isFinite(reference) && rate < reference;
  });
  if ((discount > 0 || undercut) && request.user?.role !== "owner") {
    return response.status(403).json({ error: "Owner approval is required for discounts or below-reference rates." });
  }
  next();
}
