import { customerLedger, listCustomers } from "../services/posService.js";

export async function getCustomers(request, response) {
  response.json({ data: await listCustomers(String(request.query.search ?? "")) });
}

export async function getCustomerLedger(request, response) {
  response.json({ data: await customerLedger(request.params.id) });
}
