import { resetDemoData } from "../services/posService.js";

export async function postDemoReset(_request, response) {
  const summary = await resetDemoData();
  response.json({ data: { status: "ok", message: "Clean starter state restored.", ...summary } });
}
