import { approveCashClosing, createCashClosing, listCashClosings } from "../services/posService.js";

export async function getCashClosings(_request, response) {
  response.json({ data: await listCashClosings() });
}

export async function postCashClosing(request, response) {
  response.status(201).json({ data: await createCashClosing(request.body, request.user) });
}

export async function postApproveCashClosing(request, response) {
  response.json({ data: await approveCashClosing(request.params.id, request.user) });
}
