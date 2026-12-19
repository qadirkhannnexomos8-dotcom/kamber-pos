import "../config/env.js";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { store, persistStore } from "../config/store.js";
import { postgresEnabled } from "../config/db.js";
import * as postgres from "./postgresService.js";
import { HttpError } from "../middleware/validation.js";
import { clearOwnerPinTokens, isOwnerPinTokenValid, rememberOwnerPinToken, revokeOwnerPinToken } from "../config/ownerPinTokens.js";

if (process.env.NODE_ENV === "production" && !process.env.OWNER_PIN) {
  throw new Error("OWNER_PIN must be configured in production.");
}
const configuredPin = process.env.OWNER_PIN || "1234";
const configuredHash = hashPin(configuredPin);
const tokenLifetimeMs = 5 * 60 * 1000;

function hashPin(pin, salt = randomBytes(16).toString("hex")) {
  return `scrypt$${salt}$${scryptSync(String(pin), salt, 64).toString("hex")}`;
}

function matchesPin(pin, hash) {
  if (!hash || !/^scrypt\$[\da-f]+\$[\da-f]+$/i.test(hash)) return false;
  const [, salt, stored] = hash.split("$");
  const candidate = scryptSync(String(pin), salt, 64);
  const expected = Buffer.from(stored, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

async function currentPinHash() {
  if (postgresEnabled) return (await postgres.getOwnerPinHash()) || configuredHash;
  if (!store.ownerPinHash) store.ownerPinHash = configuredHash;
  return store.ownerPinHash;
}

async function recordFailedAttempt(actor) {
  if (postgresEnabled) return postgres.recordOwnerPinFailure(actor);
  const user = store.users.find((row) => row.id === String(actor?.id));
  const row = {
    id: String(store.nextAuditId++), actor_user_id: user?.id ?? null,
    actor_role: user?.role ?? actor?.role ?? "staff", action_type: "OWNER_PIN_FAILED",
    entity_type: "auth", entity_id: null,
    summary: `Failed Owner PIN attempt while ${actor?.role === "owner" ? "Owner" : "Staff"} role was active.`,
    old_data: null, new_data: { attempted_role: actor?.role ?? "staff" }, created_at: new Date().toISOString(),
  };
  store.auditLogs.push(row);
  persistStore();
  return row;
}

export async function verifyOwnerPin(pin, actor) {
  const validShape = /^\d{4,12}$/.test(String(pin ?? ""));
  const pinHash = await currentPinHash();
  if (!validShape || !matchesPin(pin, pinHash)) {
    const auditEvent = await recordFailedAttempt(actor);
    throw new HttpError(403, "Incorrect Owner PIN.", auditEvent);
  }
  const token = randomBytes(32).toString("base64url");
  const ownerId = postgresEnabled ? await postgres.getOwnerUserId() : "1";
  const boundOwnerId = String(ownerId ?? "1");
  rememberOwnerPinToken(token, boundOwnerId, Date.now() + tokenLifetimeMs);
  return { token, expires_in: tokenLifetimeMs / 1000 };
}

export { isOwnerPinTokenValid, revokeOwnerPinToken };

export async function changeOwnerPin(currentPin, newPin, actor) {
  const validShape = /^\d{4,12}$/.test(String(newPin ?? ""));
  if (!validShape) throw new HttpError(400, "New Owner PIN must contain 4 to 12 digits.");
  const oldHash = await currentPinHash();
  if (!/^\d{4,12}$/.test(String(currentPin ?? "")) || !matchesPin(currentPin, oldHash)) {
    const auditEvent = await recordFailedAttempt(actor);
    throw new HttpError(403, "Current Owner PIN is incorrect.", auditEvent);
  }
  const newHash = hashPin(newPin);
  if (postgresEnabled) await postgres.updateOwnerPinHash(newHash, actor);
  else {
    store.ownerPinHash = newHash;
    const row = {
      id: String(store.nextAuditId++), actor_user_id: actor.id, actor_role: "owner",
      action_type: "OWNER_PIN_CHANGED", entity_type: "auth", entity_id: null,
      summary: "Owner PIN changed.", old_data: { pin_configured: true },
      new_data: { pin_configured: true }, created_at: new Date().toISOString(),
    };
    store.auditLogs.push(row);
    persistStore();
  }
  clearOwnerPinTokens();
  return { status: "ok" };
}
