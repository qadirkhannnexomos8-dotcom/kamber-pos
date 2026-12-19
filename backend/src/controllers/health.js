import { postgresEnabled, query } from "../config/db.js";

export async function getHealth(_request, response) {
  if (postgresEnabled) {
    try {
      await query("SELECT 1");
    } catch {
      return response.status(503).json({ status: "error", service: "construction-pos-backend", database: "unavailable" });
    }
  }
  response.json({ status: "ok", service: "construction-pos-backend" });
}
