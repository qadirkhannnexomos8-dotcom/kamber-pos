import "./env.js";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dataFile = process.env.POS_STORE_FILE || join(dirname(fileURLToPath(import.meta.url)), "../../data/store.json");
function createInitialStore() {
  return {
    users: [
      { id: "1", full_name: "Owner", role: "owner", is_active: true },
      { id: "2", full_name: "Staff", role: "staff", is_active: true },
    ],
    customers: [],
    products: [
      { id: "1", name_en: "Cement", default_unit: "bag", owner_locked_rate: 0, is_rate_locked: false, stock_qty: 0, low_stock_threshold: 0 },
      { id: "2", name_en: "Bajri", default_unit: "ton", owner_locked_rate: 0, is_rate_locked: false, stock_qty: 0, low_stock_threshold: 0 },
      { id: "3", name_en: "Reti", default_unit: "ton", owner_locked_rate: 0, is_rate_locked: false, stock_qty: 0, low_stock_threshold: 0 },
      { id: "4", name_en: "Other (Configurable)", default_unit: "unit", owner_locked_rate: 0, is_rate_locked: false, stock_qty: 0, low_stock_threshold: 0 },
    ],
    bills: [], billItems: [], payments: [], cashClosings: [], auditLogs: [], alertStates: {},
    nextCustomerId: 1, nextBillId: 1, nextBillItemId: 1, nextPaymentId: 1,
    nextCashClosingId: 1, nextAuditId: 1,
  };
}

function loadStore() {
  if (!existsSync(dataFile)) return createInitialStore();
  try {
    return { ...createInitialStore(), ...JSON.parse(readFileSync(dataFile, "utf8")) };
  } catch (error) {
    console.warn(`Could not read local store (${error.message}); using clean starter data.`);
    return createInitialStore();
  }
}

export const store = loadStore();

// Atomic replacement keeps the local JSON fallback readable after interruption.
export function persistStore() {
  mkdirSync(dirname(dataFile), { recursive: true });
  const tempFile = `${dataFile}.tmp`;
  writeFileSync(tempFile, `${JSON.stringify(store, null, 2)}\n`, "utf8");
  renameSync(tempFile, dataFile);
}

export function resetStoreToCleanState() {
  Object.assign(store, createInitialStore());
  persistStore();
  return { bills: 0, customers: 0, payments: 0, cashClosings: 0, auditLogs: 0, products: store.products.length };
}
