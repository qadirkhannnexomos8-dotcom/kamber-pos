import { getDashboard } from "../services/posService.js";

export async function getDashboardSummary(_request, response) {
  response.json({ data: await getDashboard() });
}
