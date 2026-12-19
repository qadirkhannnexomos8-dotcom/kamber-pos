import { changeOwnerPin, revokeOwnerPinToken, verifyOwnerPin } from "../services/ownerPinService.js";

export async function postVerifyOwnerPin(request, response) {
  response.json({ data: await verifyOwnerPin(request.body?.pin, request.user) });
}

export async function postChangeOwnerPin(request, response) {
  response.json({ data: await changeOwnerPin(request.body?.current_pin, request.body?.new_pin, request.user) });
}

export function postRevokeOwnerPin(request, response) {
  const revoked = revokeOwnerPinToken(request.get("x-owner-pin-token"), request.user.id);
  response.json({ data: { status: "ok", revoked } });
}
