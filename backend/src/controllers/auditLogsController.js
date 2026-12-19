import { listAuditLogs } from "../services/posService.js";

export async function getAuditLogs(_request, response) {
  response.json({ data: await listAuditLogs() });
}
