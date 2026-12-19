import { actOnAlert } from "../services/posService.js";
import { HttpError } from "../middleware/validation.js";

export async function postAlertAction(request, response) {
  const action = request.path.endsWith("/approve") ? "ALERT_APPROVED" : "STAFF_INQUIRY_SENT";
  const question = String(request.body?.question ?? "").trim();
  if (action === "STAFF_INQUIRY_SENT" && !question) throw new HttpError(400, "A staff inquiry message is required.");
  response.json({ data: await actOnAlert(request.params.id, action, question || null, request.user) });
}
