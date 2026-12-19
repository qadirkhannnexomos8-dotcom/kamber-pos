import { listProducts, updateProductRate } from "../services/posService.js";

export async function getProducts(_request, response) {
  response.json({ data: await listProducts() });
}

export async function patchProductRate(request, response) {
  response.json({ data: await updateProductRate(request.params.id, request.body, request.user) });
}
