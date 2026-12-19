import { store, persistStore, resetStoreToCleanState } from "../config/store.js";
import { postgresEnabled } from "../config/db.js";
import * as postgres from "./postgresService.js";
import { HttpError, quantityOrRate } from "../middleware/validation.js";
import { isOwnerPinTokenValid } from "../config/ownerPinTokens.js";

const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
const today = () => new Date().toISOString().slice(0, 10);
const stamp = () => new Date().toISOString();
const strictStockEnforcement = () => String(process.env.STRICT_STOCK_ENFORCEMENT || "false").toLowerCase() === "true";

function addAudit({ actor, action, entityType, entityId, summary, oldData = null, newData = null }) {
  const user = store.users.find((entry) => entry.id === String(actor?.id));
  const row = {
    id: String(store.nextAuditId++), actor_user_id: user?.id ?? actor?.id ?? null,
    actor_role: user?.role ?? actor?.role ?? "staff", action_type: action,
    entity_type: entityType, entity_id: entityId == null ? null : String(entityId),
    summary, old_data: oldData, new_data: newData, created_at: stamp(),
  };
  store.auditLogs.push(row);
  return row;
}

function findCustomer(id) {
  const customer = store.customers.find((entry) => entry.id === String(id));
  if (!customer) throw new HttpError(404, "Customer not found.");
  return customer;
}

export function listBills(filters = {}) {
  if (postgresEnabled) return postgres.listBills(filters);
  return store.bills.filter((bill) => {
    if (filters.customerId && bill.customer_id !== String(filters.customerId)) return false;
    if (filters.status && bill.status !== filters.status) return false;
    return true;
  }).sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((bill) => ({ ...bill, items: store.billItems.filter((item) => item.bill_id === bill.id) }));
}

export async function createBill(input, actor) {
  if (postgresEnabled) return postgres.createBill(input, actor);
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new HttpError(400, "items must be a non-empty array.");
  }
  if (!new Set(["cash", "credit", "bank"]).has(input.payment_method)) {
    throw new HttpError(400, "payment_method must be cash, credit, or bank.");
  }
  const discount = quantityOrRate(input.discount_amount ?? 0, "discount_amount", { allowZero: true });

  let customer;
  let isNewCustomer = false;
  if (input.customer_id != null && input.customer_id !== "") {
    customer = findCustomer(input.customer_id);
  } else if (String(input.customer_name ?? "").trim()) {
    const shopName = String(input.customer_name).trim();
    customer = store.customers.find((entry) => entry.shop_name === shopName);
    if (!customer) {
      isNewCustomer = true;
      customer = {
        id: String(store.nextCustomerId++), shop_name: shopName,
        phone: input.phone ? String(input.phone).trim() : null,
        area_or_notes: null, current_balance: 0, is_active: true, created_at: stamp(),
      };
    }
  } else {
    throw new HttpError(400, "Provide customer_id or customer_name.");
  }

  const billItems = input.items.map((raw, index) => {
    const productName = String(raw?.product_name ?? "").trim();
    const unitLabel = String(raw?.unit_label ?? "").trim();
    if (!productName || !unitLabel) {
      throw new HttpError(400, `items[${index}] requires product_name and unit_label.`);
    }
    const quantity = quantityOrRate(raw.quantity, `items[${index}].quantity`);
    const unitRate = quantityOrRate(raw.unit_rate, `items[${index}].unit_rate`, { allowZero: true, maxIntegerDigits: 10 });
    const explicitReference = raw.reference_rate == null || raw.reference_rate === ""
      ? null : quantityOrRate(raw.reference_rate, `items[${index}].reference_rate`, { allowZero: true, maxIntegerDigits: 10 });
    const productId = raw.product_id == null || raw.product_id === "" ? null : String(raw.product_id);
    let product = productId ? store.products.find((entry) => entry.id === productId) : store.products.find((entry) => entry.is_active !== false && (entry.name_en.toLocaleLowerCase() === productName.toLocaleLowerCase() || entry.name_en.toLocaleLowerCase().replace(/ \(configurable\)$/, "") === productName.toLocaleLowerCase()));
    if (productId && !product) {
      throw new HttpError(400, `items[${index}].product_id does not match a reference product.`);
    }
    if (product && String(unitLabel).trim().toLocaleLowerCase().replace(/s$/, "") !== String(product.default_unit).trim().toLocaleLowerCase().replace(/s$/, "")) {
      throw new HttpError(400, `items[${index}].unit_label must match the reference product unit (${product.default_unit}).`);
    }
    const storedReference = product && Number(product.owner_locked_rate) > 0 ? Number(product.owner_locked_rate) : null;
    const referenceRate = product?.is_rate_locked && storedReference != null
      ? storedReference
      : explicitReference ?? storedReference;
    return {
      product_name: productName, unit_label: unitLabel, quantity, unit_rate: unitRate,
      reference_rate: referenceRate, product_id: product?.id ?? null, product,
      owner_rate_snapshot: referenceRate,
      rate_overridden: referenceRate !== null && unitRate !== referenceRate,
      line_total: roundMoney(quantity * unitRate),
    };
  });

  const undercutItems = billItems.filter((item) => item.reference_rate != null && item.unit_rate < item.reference_rate);
  const ownerOverride = discount > 0 || billItems.some((item) => item.rate_overridden);
  if (actor.role === "owner" && ownerOverride && !isOwnerPinTokenValid(actor.ownerPinToken, actor.id)) {
    throw new HttpError(403, "Owner PIN verification is required for discounts or rate overrides.");
  }
  if (actor.role !== "owner" && (discount > 0 || undercutItems.length > 0)) {
    const auditEvents = [];
    if (discount > 0) auditEvents.push(addAudit({ actor, action: "STAFF_DISCOUNT_BLOCKED", entityType: "bill_attempt", summary: `Staff bill attempt blocked: unapproved discount ${discount.toFixed(2)}.`, newData: { discount_amount: discount } }));
    for (const item of undercutItems) auditEvents.push(addAudit({ actor, action: "STAFF_RATE_CHANGE_BLOCKED", entityType: "bill_attempt", summary: `Staff bill attempt blocked: below-reference rate for ${item.product_name}.`, newData: { product_name: item.product_name, unit_rate: item.unit_rate, reference_rate: item.reference_rate } }));
    persistStore();
    const reasons = [discount > 0 ? "discounts" : "", undercutItems.length ? "below-reference rates" : ""].filter(Boolean).join(" and ");
    throw new HttpError(403, `Owner approval is required for ${reasons}. The blocked attempt was recorded in Alerts.`, auditEvents);
  }

  const productDemand = new Map();
  for (const item of billItems) if (item.product) {
    productDemand.set(item.product.id, (productDemand.get(item.product.id) ?? 0) + item.quantity);
  }
  for (const [productId, quantity] of productDemand) {
    const product = store.products.find((entry) => entry.id === productId);
    if (product && strictStockEnforcement() && Number(product.stock_qty) < quantity) {
      throw new HttpError(409, `Insufficient stock for ${product.name_en}. Available: ${product.stock_qty} ${product.default_unit}.`);
    }
  }
  const stockShortfalls = [...productDemand].flatMap(([productId, quantity]) => {
    const product = store.products.find((entry) => entry.id === productId);
    const available = Number(product?.stock_qty ?? 0);
    return product && available < quantity ? [{ product, available, quantity, shortfall: roundMoney(quantity - available) }] : [];
  });

  const subtotal = roundMoney(billItems.reduce((sum, item) => sum + item.line_total, 0));
  if (discount > subtotal) throw new HttpError(400, "discount_amount cannot exceed subtotal_amount.");
  const total = roundMoney(Math.max(0, subtotal - discount));
  const paidDefault = input.payment_method === "credit" ? 0 : total;
  const paid = quantityOrRate(input.paid_amount ?? paidDefault, "paid_amount", { allowZero: true });
  if (paid > total) throw new HttpError(400, "paid_amount cannot exceed total_amount.");
  if (input.payment_method !== "credit" && paid !== total) throw new HttpError(400, "Cash and bank bills must be fully paid; use credit for an unpaid balance.");
  const now = stamp();
  const id = String(store.nextBillId++);
  const bill = {
    id, bill_number: `B-${now.slice(0, 10).replaceAll("-", "")}-${id.padStart(5, "0")}`,
    customer_id: customer.id, created_by_user_id: actor.id,
    vehicle_number: input.vehicle_number ?? null,
    weighbridge_slip_no: input.weighbridge_slip_no ?? null,
    payment_method: input.payment_method, subtotal_amount: subtotal,
    discount_amount: discount, total_amount: total, paid_amount: paid,
    status: "posted", void_reason: null, voided_by_user_id: null, voided_at: null,
    discount_approved_by_user_id: discount > 0 ? actor.id : null,
    created_at: now,
  };
  const persistedItems = billItems.map(({ reference_rate: _referenceRate, product: _product, ...item }) => ({
    ...item, id: String(store.nextBillItemId++), bill_id: id,
  }));
  const balanceImpact = roundMoney(total - paid);

  // Commit the prepared records together after all input validation succeeds.
  if (isNewCustomer) store.customers.push(customer);
  store.bills.push(bill);
  store.billItems.push(...persistedItems);
  for (const [productId, quantity] of productDemand) {
    const product = store.products.find((entry) => entry.id === productId);
    if (product) product.stock_qty = roundMoney(Math.max(0, Number(product.stock_qty) - quantity));
  }
  customer.current_balance = roundMoney(customer.current_balance + balanceImpact);
  if (paid > 0) {
    store.payments.push({
      id: String(store.nextPaymentId++), customer_id: customer.id, bill_id: bill.id,
      recorded_by_user_id: actor.id, payment_method: input.payment_method === "credit" ? "cash" : input.payment_method,
      amount: paid, notes: `Payment received for ${bill.bill_number}.`,
      created_at: now, is_reversed: false,
    });
  }

  addAudit({ actor, action: "BILL_CREATED", entityType: "bill", entityId: id, summary: `Bill ${bill.bill_number} created.`, newData: bill });
  for (const shortage of stockShortfalls) {
    addAudit({ actor, action: "STOCK_SHORTFALL", entityType: "product", entityId: shortage.product.id, summary: `Stock shortfall for ${shortage.product.name_en} on ${bill.bill_number}: requested ${shortage.quantity}, available ${shortage.available}, short by ${shortage.shortfall}.`, newData: { bill_id: id, bill_number: bill.bill_number, product_id: shortage.product.id, product_name: shortage.product.name_en, requested_quantity: shortage.quantity, available_stock: shortage.available, shortfall_quantity: shortage.shortfall, stock_deducted_quantity: shortage.available } });
  }
  for (const item of persistedItems) {
    if (item.rate_overridden) {
      addAudit({ actor, action: "RATE_OVERRIDDEN", entityType: "bill_item", entityId: item.id, summary: `Entered rate differs from reference for ${item.product_name}.`, newData: item });
    }
  }
  if (discount > 0) {
    addAudit({ actor, action: "DISCOUNT_APPLIED", entityType: "bill", entityId: id, summary: `Discount ${discount.toFixed(2)} applied to ${bill.bill_number}.`, newData: { discount_amount: discount } });
  }
  persistStore();
  return { ...bill, items: persistedItems, customer_balance: customer.current_balance };
}

export function voidBill(id, reason, actor) {
  if (postgresEnabled) return postgres.voidBill(id, reason, actor);
  const bill = store.bills.find((entry) => entry.id === String(id));
  if (!bill) throw new HttpError(404, "Bill not found.");
  if (bill.status === "voided") throw new HttpError(409, "Bill is already voided.");
  const cleanReason = String(reason ?? "").trim();
  if (!cleanReason) throw new HttpError(400, "A non-empty reason is required to void a bill.");
  const oldData = { ...bill };
  const customer = findCustomer(bill.customer_id);
  customer.current_balance = roundMoney(Math.max(0, customer.current_balance - (bill.total_amount - bill.paid_amount)));
  bill.status = "voided";
  bill.void_reason = cleanReason;
  bill.voided_by_user_id = actor.id;
  bill.voided_at = stamp();
  for (const payment of store.payments.filter((entry) => entry.bill_id === bill.id)) payment.is_reversed = true;
  const voidItems = store.billItems.filter((entry) => entry.bill_id === bill.id);
  const shortfallByProduct = new Map(store.auditLogs.filter((entry) => entry.action_type === "STOCK_SHORTFALL" && String(entry.new_data?.bill_id) === String(bill.id))
    .map((entry) => [String(entry.new_data.product_id), Number(entry.new_data.shortfall_quantity || 0)]));
  const voidProductQuantities = new Map();
  for (const item of voidItems) if (item.product_id) voidProductQuantities.set(String(item.product_id), (voidProductQuantities.get(String(item.product_id)) ?? 0) + Number(item.quantity));
  for (const [productId, billedQuantity] of voidProductQuantities) {
    const product = store.products.find((entry) => entry.id === productId);
    const quantityToRestore = Math.max(0, billedQuantity - (shortfallByProduct.get(productId) ?? 0));
    if (product && quantityToRestore > 0) product.stock_qty = roundMoney(product.stock_qty + quantityToRestore);
  }
  addAudit({ actor, action: "BILL_VOIDED", entityType: "bill", entityId: bill.id, summary: `Bill ${bill.bill_number} voided: ${cleanReason}`, oldData, newData: bill });
  persistStore();
  return { ...bill, items: voidItems };
}

export function listCustomers(search = "") {
  if (postgresEnabled) return postgres.listCustomers(search);
  const query = search.trim().toLocaleLowerCase();
  return store.customers.filter((customer) => !query || `${customer.shop_name} ${customer.phone ?? ""} ${customer.area_or_notes ?? ""}`.toLocaleLowerCase().includes(query))
    .sort((a, b) => a.shop_name.localeCompare(b.shop_name));
}

export function listProducts() {
  if (postgresEnabled) return postgres.listProducts();
  return store.products.filter((product) => product.is_active !== false).sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0) || a.name_en.localeCompare(b.name_en));
}

export function updateProductRate(id, input, actor) {
  if (postgresEnabled) return postgres.updateProductRate(id, input, actor);
  const product = store.products.find((entry) => entry.id === String(id));
  if (!product) throw new HttpError(404, "Product not found.");
  const ownerRate = quantityOrRate(input.owner_locked_rate, "owner_locked_rate", { allowZero: true, maxIntegerDigits: 10 });
  if (typeof input.is_rate_locked !== "boolean") throw new HttpError(400, "is_rate_locked must be a boolean.");
  const oldData = { owner_locked_rate: product.owner_locked_rate, is_rate_locked: product.is_rate_locked };
  product.owner_locked_rate = ownerRate;
  product.is_rate_locked = input.is_rate_locked;
  product.updated_at = stamp();
  addAudit({ actor, action: "PRODUCT_RATE_CONFIGURED", entityType: "product", entityId: product.id, summary: `${product.name_en} reference rate ${input.is_rate_locked ? "locked" : "unlocked"}.`, oldData, newData: { owner_locked_rate: ownerRate, is_rate_locked: input.is_rate_locked } });
  persistStore();
  return product;
}

export function resetDemoData() {
  if (postgresEnabled) return postgres.resetDemoData();
  return resetStoreToCleanState();
}

export function customerLedger(id) {
  if (postgresEnabled) return postgres.customerLedger(id);
  const customer = findCustomer(id);
  return {
    customer,
    bills: listBills({ customerId: id }),
    payments: store.payments.filter((payment) => payment.customer_id === customer.id).sort((a, b) => b.created_at.localeCompare(a.created_at)),
  };
}

export function recordPayment(input, actor) {
  if (postgresEnabled) return postgres.recordPayment(input, actor);
  const customer = findCustomer(input.customer_id);
  if (!new Set(["cash", "bank"]).has(input.payment_method)) throw new HttpError(400, "payment_method must be cash or bank.");
  const amount = quantityOrRate(input.amount, "amount");
  if (amount > customer.current_balance) throw new HttpError(400, "Payment cannot exceed the customer's current balance.");
  if (input.bill_id) {
    const bill = store.bills.find((entry) => entry.id === String(input.bill_id));
    if (!bill || bill.customer_id !== customer.id) throw new HttpError(400, "bill_id must belong to the selected customer.");
    if (bill.status !== "posted") throw new HttpError(400, "Payments cannot be applied to a voided bill.");
  }
  customer.current_balance = roundMoney(customer.current_balance - amount);
  const payment = {
    id: String(store.nextPaymentId++), customer_id: customer.id,
    bill_id: input.bill_id ? String(input.bill_id) : null,
    recorded_by_user_id: actor.id, payment_method: input.payment_method,
    amount, notes: input.notes ?? null, created_at: stamp(), is_reversed: false,
  };
  store.payments.push(payment);
  addAudit({ actor, action: "PAYMENT_RECORDED", entityType: "payment", entityId: payment.id, summary: `${amount.toFixed(2)} ${input.payment_method} payment recorded for ${customer.shop_name}.`, newData: payment });
  persistStore();
  return { ...payment, customer_balance: customer.current_balance };
}

export function getDashboard() {
  if (postgresEnabled) return postgres.getDashboard();
  const date = today();
  const todaysBills = store.bills.filter((bill) => bill.created_at.slice(0, 10) === date && bill.status === "posted");
  const billIds = new Set(todaysBills.map((bill) => bill.id));
  const cashCollected = store.payments.filter((payment) => !payment.is_reversed && payment.payment_method === "cash" && (payment.bill_id == null || billIds.has(payment.bill_id)))
    .filter((payment) => payment.created_at.slice(0, 10) === date).reduce((sum, payment) => sum + payment.amount, 0);
  const creditGiven = todaysBills.reduce((sum, bill) => sum + (bill.payment_method === "credit" ? bill.total_amount - bill.paid_amount : 0), 0);
  const productTotals = new Map();
  for (const item of store.billItems.filter((row) => billIds.has(row.bill_id))) {
    const current = productTotals.get(item.product_name) ?? { product_name: item.product_name, quantity: 0, sales_amount: 0 };
    current.quantity = roundMoney(current.quantity + item.quantity);
    current.sales_amount = roundMoney(current.sales_amount + item.line_total);
    productTotals.set(item.product_name, current);
  }
  const todayClosings = store.cashClosings.filter((closing) => closing.closing_date === date);
  return {
    date,
    today_sales: roundMoney(todaysBills.reduce((sum, bill) => sum + bill.total_amount, 0)),
    bill_count: todaysBills.length,
    cash_collected: roundMoney(cashCollected),
    credit_given: roundMoney(creditGiven),
    total_receivables: roundMoney(store.customers.reduce((sum, customer) => sum + customer.current_balance, 0)),
    cash_discrepancy: {
      count: todayClosings.filter((closing) => closing.discrepancy_amount !== 0).length,
      net_amount: roundMoney(todayClosings.reduce((sum, closing) => sum + closing.discrepancy_amount, 0)),
    },
    product_breakdown: [...productTotals.values()].map((item) => {
      const product = store.products.find((row) => row.name_en.toLocaleLowerCase() === item.product_name.toLocaleLowerCase());
      return { ...item, remaining_stock: product?.stock_qty ?? null, unit_label: product?.default_unit ?? store.billItems.find((row) => row.product_name === item.product_name)?.unit_label ?? null };
    }).sort((a, b) => a.product_name.localeCompare(b.product_name)),
  };
}

export function createCashClosing(input, actor) {
  if (postgresEnabled) return postgres.createCashClosing(input, actor);
  const expected = quantityOrRate(input.expected_cash, "expected_cash", { allowZero: true });
  const actual = quantityOrRate(input.actual_cash, "actual_cash", { allowZero: true });
  const discrepancy = roundMoney(actual - expected);
  const closingDate = input.closing_date ?? today();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(closingDate) || Number.isNaN(Date.parse(`${closingDate}T00:00:00Z`))) {
    throw new HttpError(400, "closing_date must use YYYY-MM-DD format.");
  }
  if (store.cashClosings.some((closing) => closing.closing_date === closingDate)) {
    throw new HttpError(409, "A cash closing already exists for this date.");
  }
  const row = {
    id: String(store.nextCashClosingId++), closing_date: closingDate,
    closed_by_user_id: actor.id, expected_cash: expected, actual_cash: actual,
    discrepancy_amount: discrepancy, note: input.note ?? null,
    status: discrepancy === 0 ? "open" : "flagged", approved_by_user_id: null, created_at: stamp(),
  };
  store.cashClosings.push(row);
  if (discrepancy !== 0) addAudit({ actor, action: "CASH_DISCREPANCY", entityType: "cash_closing", entityId: row.id, summary: `Cash closing discrepancy ${discrepancy.toFixed(2)} on ${row.closing_date}.`, newData: row });
  persistStore();
  return row;
}

export function listCashClosings() {
  if (postgresEnabled) return postgres.listCashClosings();
  return [...store.cashClosings].sort((a, b) => b.closing_date.localeCompare(a.closing_date));
}

export function approveCashClosing(id, actor) {
  if (postgresEnabled) return postgres.approveCashClosing(id, actor);
  const row = store.cashClosings.find((entry) => entry.id === String(id));
  if (!row) throw new HttpError(404, "Cash closing not found.");
  if (row.status === "approved") throw new HttpError(409, "Cash closing is already approved.");
  const oldData = { ...row };
  row.status = "approved";
  row.approved_by_user_id = actor.id;
  addAudit({ actor, action: "CASH_DISCREPANCY_RESOLVED", entityType: "cash_closing", entityId: row.id, summary: `Cash closing ${row.closing_date} reviewed by owner.`, oldData, newData: row });
  persistStore();
  return row;
}

export function listAuditLogs() {
  if (postgresEnabled) return postgres.listAuditLogs();
  return [...store.auditLogs].sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export function actOnAlert(id, action, question, actor) {
  if (postgresEnabled) return postgres.actOnAlert(id, action, question, actor);
  const target = store.auditLogs.find((entry) => entry.id === String(id));
  if (!target) throw new HttpError(404, "Alert not found.");
  const previousStatus = store.alertStates[String(id)]?.status ?? "open";
  if (action === "ALERT_APPROVED" && previousStatus === "approved") throw new HttpError(409, "Alert is already approved.");
  const status = action === "ALERT_APPROVED" || previousStatus === "approved" ? "approved" : "inquiry_sent";
  store.alertStates[String(id)] = { status, last_action: action, question: question || null, updated_at: stamp(), updated_by: actor.id };
  const audit = addAudit({
    actor, action, entityType: "audit_log", entityId: id,
    summary: action === "ALERT_APPROVED" ? `Alert ${id} approved by owner.` : `Staff inquiry sent for alert ${id}.`,
    oldData: { target_alert_id: String(id), status: previousStatus },
    newData: { target_alert_id: String(id), status, last_action: action, ...(question ? { question } : {}) },
  });
  persistStore();
  return { id: String(id), ...store.alertStates[String(id)], action: audit };
}
