import { createBill, listBills, voidBill } from "../services/posService.js";

export async function getBills(request, response) {
  response.json({ data: await listBills(request.query) });
}

export async function postBill(request, response) {
  response.status(201).json({ data: await createBill(request.body, { ...request.user, ownerPinToken: request.get("x-owner-pin-token") }) });
}

export async function postVoidBill(request, response) {
  response.json({ data: await voidBill(request.params.id, request.body?.reason, request.user) });
}

export function rejectBillMutation(_request, response) {
  response.status(405).json({ error: "Posted bills cannot be silently edited or deleted. Use the owner-only void action with a reason." });
}
