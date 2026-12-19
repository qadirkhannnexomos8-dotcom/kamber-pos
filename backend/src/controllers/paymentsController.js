import { recordPayment } from "../services/posService.js";

export async function postPayment(request, response) {
  response.status(201).json({ data: await recordPayment(request.body, request.user) });
}
