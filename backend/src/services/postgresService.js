import { randomBytes } from "node:crypto";
import { HttpError, quantityOrRate } from "../middleware/validation.js";
import { query, withTransaction } from "../config/db.js";
import { isOwnerPinTokenValid } from "../config/ownerPinTokens.js";

const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
const stamp = () => new Date().toISOString();
const strictStockEnforcement = () => String(process.env.STRICT_STOCK_ENFORCEMENT || "false").toLowerCase() === "true";
const moneyFields = ["current_balance", "owner_locked_rate", "stock_qty", "subtotal_amount", "discount_amount", "total_amount", "paid_amount", "quantity", "unit_rate", "owner_rate_snapshot", "line_total", "amount", "expected_cash", "actual_cash", "discrepancy_amount"];

function numericRow(row) {
  if (!row) return row;
  const result = { ...row };
  for (const key of moneyFields) if (result[key] != null) result[key] = Number(result[key]);
  for (const key of ["id", "user_id", "customer_id", "created_by_user_id", "discount_approved_by_user_id", "voided_by_user_id", "recorded_by_user_id", "bill_id", "product_id", "closed_by_user_id", "approved_by_user_id", "actor_user_id", "entity_id"]) {
    if (result[key] != null) result[key] = String(result[key]);
  }
  return result;
}

async function insertAudit(client, { actor, action, entityType, entityId, summary, oldData = null, newData = null }) {
  const result = await client.query(
    `INSERT INTO audit_logs (actor_user_id, actor_role, action_type, entity_type, entity_id, summary, old_data, new_data)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb) RETURNING *`,
    [actor.id, actor.role, action, entityType, entityId, summary, oldData == null ? null : JSON.stringify(oldData), newData == null ? null : JSON.stringify(newData)],
  );
  return result.rows[0];
}

function normalizedUnit(value) {
  return String(value).trim().toLocaleLowerCase().replace(/s$/, "");
}

export async function listBills(filters = {}) {
  const values = [];
  const where = [];
  if (filters.customerId) { values.push(filters.customerId); where.push(`b.customer_id = $${values.length}`); }
  if (filters.status) {
    if (!["posted", "voided"].includes(filters.status)) throw new HttpError(400, "status must be posted or voided.");
    values.push(filters.status); where.push(`b.status = $${values.length}`);
  }
  const result = await query(`SELECT b.*, COALESCE(jsonb_agg(to_jsonb(bi) ORDER BY bi.id) FILTER (WHERE bi.id IS NOT NULL), '[]'::jsonb) AS items
    FROM bills b LEFT JOIN bill_items bi ON bi.bill_id = b.id ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    GROUP BY b.id ORDER BY b.created_at DESC`, values);
  return result.rows.map((row) => ({ ...numericRow(row), items: (row.items ?? []).map(numericRow) }));
}

export async function createBill(input, actor) {
  if (!Array.isArray(input.items) || input.items.length === 0) throw new HttpError(400, "items must be a non-empty array.");
  if (!new Set(["cash", "credit", "bank"]).has(input.payment_method)) throw new HttpError(400, "payment_method must be cash, credit, or bank.");
  const discount = quantityOrRate(input.discount_amount ?? 0, "discount_amount", { allowZero: true });

  try {
   return await withTransaction(async (client) => {
    let customerResult;
    if (input.customer_id != null && input.customer_id !== "") {
      customerResult = await client.query("SELECT * FROM customers WHERE id = $1 FOR UPDATE", [input.customer_id]);
      if (!customerResult.rowCount) throw new HttpError(404, "Customer not found.");
    } else if (String(input.customer_name ?? "").trim()) {
      customerResult = await client.query(
        `INSERT INTO customers (shop_name, phone) VALUES ($1, $2)
         ON CONFLICT (shop_name) DO UPDATE SET phone = COALESCE(EXCLUDED.phone, customers.phone)
         RETURNING *`,
        [String(input.customer_name).trim(), input.phone ? String(input.phone).trim() : null],
      );
    } else throw new HttpError(400, "Provide customer_id or customer_name.");
    const customer = customerResult.rows[0];

    const validatedItems = [];
    for (const [index, raw] of input.items.entries()) {
      const productName = String(raw?.product_name ?? "").trim();
      const unitLabel = String(raw?.unit_label ?? "").trim();
      if (!productName || !unitLabel) throw new HttpError(400, `items[${index}] requires product_name and unit_label.`);
      const quantity = quantityOrRate(raw.quantity, `items[${index}].quantity`);
      const unitRate = quantityOrRate(raw.unit_rate, `items[${index}].unit_rate`, { allowZero: true, maxIntegerDigits: 10 });
      const explicitReference = raw.reference_rate == null || raw.reference_rate === "" ? null : quantityOrRate(raw.reference_rate, `items[${index}].reference_rate`, { allowZero: true, maxIntegerDigits: 10 });
      let product = null;
      if (raw.product_id != null && raw.product_id !== "") {
        const matched = await client.query("SELECT * FROM products WHERE id = $1 FOR UPDATE", [raw.product_id]);
        if (!matched.rowCount) throw new HttpError(400, `items[${index}].product_id is unknown.`);
        product = matched.rows[0];
      } else {
        const matched = await client.query("SELECT * FROM products WHERE (lower(name_en) = lower($1) OR lower(name_en) = (lower($1) || ' (configurable)')) AND is_active = TRUE FOR UPDATE", [productName]);
        if (matched.rowCount) product = matched.rows[0];
      }
      if (product && product.is_active === false) throw new HttpError(400, `items[${index}].product_id is inactive.`);
      if (product && normalizedUnit(unitLabel) !== normalizedUnit(product.default_unit)) {
        throw new HttpError(400, `items[${index}].unit_label must match the reference product unit (${product.default_unit}).`);
      }
      const storedReference = product && Number(product.owner_locked_rate) > 0 ? Number(product.owner_locked_rate) : null;
      const referenceRate = product?.is_rate_locked && storedReference != null
        ? storedReference
        : explicitReference ?? storedReference;
      validatedItems.push({
        product, product_id: product?.id ?? null, product_name: productName, unit_label: unitLabel,
        quantity, unit_rate: unitRate, owner_rate_snapshot: referenceRate,
        rate_overridden: referenceRate != null && unitRate !== referenceRate,
        line_total: roundMoney(quantity * unitRate),
      });
    }

    const undercutItems = validatedItems.filter((item) => item.owner_rate_snapshot != null && item.unit_rate < item.owner_rate_snapshot);
    const ownerOverride = discount > 0 || validatedItems.some((item) => item.rate_overridden);
    if (actor.role === "owner" && ownerOverride && !isOwnerPinTokenValid(actor.ownerPinToken, actor.id)) {
      throw new HttpError(403, "Owner PIN verification is required for discounts or rate overrides.");
    }
    if (actor.role !== "owner" && (discount > 0 || undercutItems.length > 0)) {
      const blockedAttempts = [];
      if (discount > 0) blockedAttempts.push({ action: "STAFF_DISCOUNT_BLOCKED", summary: `Staff bill attempt blocked: unapproved discount ${discount.toFixed(2)}.`, data: { discount_amount: discount } });
      for (const item of undercutItems) blockedAttempts.push({ action: "STAFF_RATE_CHANGE_BLOCKED", summary: `Staff bill attempt blocked: below-reference rate for ${item.product_name}.`, data: { product_name: item.product_name, unit_rate: item.unit_rate, reference_rate: item.owner_rate_snapshot } });
      const reasons = [discount > 0 ? "discounts" : "", undercutItems.length ? "below-reference rates" : ""].filter(Boolean).join(" and ");
      const error = new HttpError(403, `Owner approval is required for ${reasons}. The blocked attempt was recorded in Alerts.`);
      error.blockedAttempts = blockedAttempts;
      throw error;
    }

    const productDemand = new Map();
    for (const item of validatedItems) if (item.product) {
      const id = String(item.product.id);
      productDemand.set(id, { product: item.product, quantity: (productDemand.get(id)?.quantity ?? 0) + item.quantity });
    }
    for (const { product, quantity } of productDemand.values()) {
      if (strictStockEnforcement() && Number(product.stock_qty) < quantity) {
        throw new HttpError(409, `Insufficient stock for ${product.name_en}. Available: ${product.stock_qty} ${product.default_unit}.`);
      }
    }
    const stockShortfalls = [...productDemand.values()].flatMap(({ product, quantity }) => {
      const available = Number(product.stock_qty);
      return available < quantity ? [{ product, available, quantity, shortfall: roundMoney(quantity - available) }] : [];
    });

    const subtotal = roundMoney(validatedItems.reduce((sum, item) => sum + item.line_total, 0));
    if (discount > subtotal) throw new HttpError(400, "discount_amount cannot exceed subtotal_amount.");
    const total = roundMoney(Math.max(0, subtotal - discount));
    const paidDefault = input.payment_method === "credit" ? 0 : total;
    const paid = quantityOrRate(input.paid_amount ?? paidDefault, "paid_amount", { allowZero: true });
    if (paid > total) throw new HttpError(400, "paid_amount cannot exceed total_amount.");
    if (input.payment_method !== "credit" && paid !== total) throw new HttpError(400, "Cash and bank bills must be fully paid; use credit for an unpaid balance.");
    const now = stamp();
    const billNumber = `B-${now.slice(0, 10).replaceAll("-", "")}-${randomBytes(4).toString("hex").toUpperCase()}`;
    const insertedBill = await client.query(
      `INSERT INTO bills (bill_number, customer_id, created_by_user_id, vehicle_number, weighbridge_slip_no, payment_method,
        subtotal_amount, discount_amount, discount_approved_by_user_id, total_amount, paid_amount)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [billNumber, customer.id, actor.id, input.vehicle_number || null, input.weighbridge_slip_no || null,
        input.payment_method, subtotal, discount, discount > 0 ? actor.id : null, total, paid],
    );
    const bill = insertedBill.rows[0];
    const items = [];
    for (const item of validatedItems) {
      const inserted = await client.query(
        `INSERT INTO bill_items (bill_id, product_id, product_name, unit_label, quantity, unit_rate, owner_rate_snapshot, rate_overridden, line_total)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [bill.id, item.product_id, item.product_name, item.unit_label, item.quantity, item.unit_rate, item.owner_rate_snapshot, item.rate_overridden, item.line_total],
      );
      items.push(inserted.rows[0]);
    }
    for (const { product, quantity } of productDemand.values()) {
      await client.query("UPDATE products SET stock_qty = GREATEST(0, stock_qty - $1), updated_at = now() WHERE id = $2", [quantity, product.id]);
    }
    const balanceImpact = roundMoney(total - paid);
    const updatedCustomer = await client.query("UPDATE customers SET current_balance = current_balance + $1 WHERE id = $2 RETURNING current_balance", [balanceImpact, customer.id]);
    if (paid > 0) {
      // A partial upfront amount on a credit bill is treated as cash received.
      const receivedVia = input.payment_method === "credit" ? "cash" : input.payment_method;
      await client.query("INSERT INTO payments (customer_id, bill_id, recorded_by_user_id, payment_method, amount, notes) VALUES ($1,$2,$3,$4,$5,$6)",
        [customer.id, bill.id, actor.id, receivedVia, paid, `Payment received for ${billNumber}.`]);
    }
    await insertAudit(client, { actor, action: "BILL_CREATED", entityType: "bill", entityId: bill.id, summary: `Bill ${billNumber} created.`, newData: bill });
    for (const shortage of stockShortfalls) {
      await insertAudit(client, { actor, action: "STOCK_SHORTFALL", entityType: "product", entityId: shortage.product.id, summary: `Stock shortfall for ${shortage.product.name_en} on ${billNumber}: requested ${shortage.quantity}, available ${shortage.available}, short by ${shortage.shortfall}.`, newData: { bill_id: bill.id, bill_number: billNumber, product_id: shortage.product.id, product_name: shortage.product.name_en, requested_quantity: shortage.quantity, available_stock: shortage.available, shortfall_quantity: shortage.shortfall, stock_deducted_quantity: shortage.available } });
    }
    if (discount > 0) await insertAudit(client, { actor, action: "DISCOUNT_APPLIED", entityType: "bill", entityId: bill.id, summary: `Discount ${discount.toFixed(2)} applied to ${billNumber}.`, newData: { discount_amount: discount } });
    return { ...numericRow(bill), items: items.map(numericRow), customer_balance: Number(updatedCustomer.rows[0].current_balance) };
   });
  } catch (error) {
    if (error.status === 403 && error.blockedAttempts) {
      error.auditEvents = await Promise.all(error.blockedAttempts.map((attempt) => recordBlockedAttempt(actor, attempt.action, attempt.summary, attempt.data)));
    }
    throw error;
  }
}

async function recordBlockedAttempt(actor, action, summary, newData) {
  // Unknown mock/header IDs must not break alert recording against the users FK.
  const numericActorId = /^\d+$/.test(String(actor.id)) ? String(actor.id) : null;
  const actorResult = numericActorId ? await query("SELECT id, role FROM users WHERE id=$1", [numericActorId]) : { rows: [] };
  const user = actorResult.rows[0];
  const result = await query(`INSERT INTO audit_logs (actor_user_id, actor_role, action_type, entity_type, summary, new_data)
    VALUES ($1,$2,$3,'bill_attempt',$4,$5::jsonb) RETURNING *`, [user?.id ?? null, user?.role ?? actor.role, action, summary, JSON.stringify(newData ?? {})]);
  return numericRow(result.rows[0]);
}

export async function voidBill(id, reason, actor) {
  const cleanReason = String(reason ?? "").trim();
  if (!cleanReason) throw new HttpError(400, "A non-empty reason is required to void a bill.");
  return withTransaction(async (client) => {
    const result = await client.query("SELECT * FROM bills WHERE id = $1 FOR UPDATE", [id]);
    if (!result.rowCount) throw new HttpError(404, "Bill not found.");
    const bill = result.rows[0];
    if (bill.status === "voided") throw new HttpError(409, "Bill is already voided.");
    const oldData = { ...bill };
    const customerUpdate = await client.query("UPDATE customers SET current_balance = GREATEST(0, current_balance - ($1 - $2)) WHERE id = $3", [bill.total_amount, bill.paid_amount, bill.customer_id]);
    const items = await client.query("SELECT * FROM bill_items WHERE bill_id = $1", [bill.id]);
    const shortageRows = await client.query("SELECT new_data FROM audit_logs WHERE action_type='STOCK_SHORTFALL' AND new_data->>'bill_id'=$1", [String(bill.id)]);
    const shortfallByProduct = new Map(shortageRows.rows.map((row) => [String(row.new_data?.product_id), Number(row.new_data?.shortfall_quantity || 0)]));
    const quantityByProduct = new Map();
    for (const item of items.rows) if (item.product_id) quantityByProduct.set(String(item.product_id), (quantityByProduct.get(String(item.product_id)) ?? 0) + Number(item.quantity));
    for (const [productId, billedQuantity] of quantityByProduct) {
      const quantityToRestore = Math.max(0, billedQuantity - (shortfallByProduct.get(productId) ?? 0));
      if (quantityToRestore > 0) await client.query("UPDATE products SET stock_qty = stock_qty + $1, updated_at = now() WHERE id = $2", [quantityToRestore, productId]);
    }
    const updated = await client.query("UPDATE bills SET status='voided', void_reason=$1, voided_by_user_id=$2, voided_at=now() WHERE id=$3 RETURNING *", [cleanReason, actor.id, bill.id]);
    await insertAudit(client, { actor, action: "BILL_VOIDED", entityType: "bill", entityId: bill.id, summary: `Bill ${bill.bill_number} voided: ${cleanReason}`, oldData, newData: updated.rows[0] });
    return { ...numericRow(updated.rows[0]), items: items.rows.map(numericRow) };
  });
}

export async function listCustomers(search = "") {
  const result = await query("SELECT * FROM customers WHERE ($1 = '' OR shop_name ILIKE $2 OR COALESCE(phone,'') ILIKE $2 OR COALESCE(area_or_notes,'') ILIKE $2) ORDER BY shop_name", [search.trim(), `%${search.trim()}%`]);
  return result.rows.map(numericRow);
}

export async function listProducts() {
  const result = await query("SELECT * FROM products WHERE is_active=TRUE ORDER BY sort_order, name_en");
  return result.rows.map(numericRow);
}

export async function updateProductRate(id, input, actor) {
  const ownerRate = quantityOrRate(input.owner_locked_rate, "owner_locked_rate", { allowZero: true, maxIntegerDigits: 10 });
  if (typeof input.is_rate_locked !== "boolean") throw new HttpError(400, "is_rate_locked must be a boolean.");
  return withTransaction(async (client) => {
    const previous = await client.query("SELECT * FROM products WHERE id=$1 FOR UPDATE", [id]);
    if (!previous.rowCount) throw new HttpError(404, "Product not found.");
    const oldData = { owner_locked_rate: previous.rows[0].owner_locked_rate, is_rate_locked: previous.rows[0].is_rate_locked };
    const result = await client.query("UPDATE products SET owner_locked_rate=$1,is_rate_locked=$2,updated_at=now() WHERE id=$3 RETURNING *", [ownerRate, input.is_rate_locked, id]);
    await insertAudit(client, { actor, action: "PRODUCT_RATE_CONFIGURED", entityType: "product", entityId: id, summary: `${result.rows[0].name_en} reference rate ${input.is_rate_locked ? "locked" : "unlocked"}.`, oldData, newData: { owner_locked_rate: ownerRate, is_rate_locked: input.is_rate_locked } });
    return numericRow(result.rows[0]);
  });
}

export async function customerLedger(id) {
  const customerResult = await query("SELECT * FROM customers WHERE id=$1", [id]);
  if (!customerResult.rowCount) throw new HttpError(404, "Customer not found.");
  const [bills, payments] = await Promise.all([
    listBills({ customerId: id }),
    query("SELECT * FROM payments WHERE customer_id=$1 ORDER BY created_at DESC", [id]),
  ]);
  return { customer: numericRow(customerResult.rows[0]), bills, payments: payments.rows.map(numericRow) };
}

export async function recordPayment(input, actor) {
  const amount = quantityOrRate(input.amount, "amount");
  if (!new Set(["cash", "bank"]).has(input.payment_method)) throw new HttpError(400, "payment_method must be cash or bank.");
  return withTransaction(async (client) => {
    const customerResult = await client.query("SELECT * FROM customers WHERE id=$1 FOR UPDATE", [input.customer_id]);
    if (!customerResult.rowCount) throw new HttpError(404, "Customer not found.");
    const customer = customerResult.rows[0];
    if (amount > Number(customer.current_balance)) throw new HttpError(400, "Payment cannot exceed the customer's current balance.");
    if (input.bill_id) {
      const bill = await client.query("SELECT customer_id,status FROM bills WHERE id=$1", [input.bill_id]);
      if (!bill.rowCount || String(bill.rows[0].customer_id) !== String(customer.id)) throw new HttpError(400, "bill_id must belong to the selected customer.");
      if (bill.rows[0].status !== "posted") throw new HttpError(400, "Payments cannot be applied to a voided bill.");
    }
    const inserted = await client.query("INSERT INTO payments (customer_id,bill_id,recorded_by_user_id,payment_method,amount,notes) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *",
      [customer.id, input.bill_id || null, actor.id, input.payment_method, amount, input.notes || null]);
    const updated = await client.query("UPDATE customers SET current_balance=current_balance-$1 WHERE id=$2 RETURNING current_balance", [amount, customer.id]);
    await insertAudit(client, { actor, action: "PAYMENT_RECORDED", entityType: "payment", entityId: inserted.rows[0].id, summary: `${amount.toFixed(2)} ${input.payment_method} payment recorded for ${customer.shop_name}.`, newData: inserted.rows[0] });
    return { ...numericRow(inserted.rows[0]), customer_balance: Number(updated.rows[0].current_balance) };
  });
}

export async function getDashboard() {
  const result = await query(`SELECT
      COALESCE((SELECT SUM(total_amount) FROM bills WHERE status='posted' AND created_at::date=CURRENT_DATE),0) AS today_sales,
      (SELECT COUNT(*) FROM bills WHERE status='posted' AND created_at::date=CURRENT_DATE) AS bill_count,
      COALESCE((SELECT SUM(p.amount) FROM payments p LEFT JOIN bills b ON b.id=p.bill_id WHERE p.payment_method='cash' AND p.created_at::date=CURRENT_DATE AND (p.bill_id IS NULL OR b.status='posted')),0) AS cash_collected,
      COALESCE((SELECT SUM(total_amount-paid_amount) FROM bills WHERE status='posted' AND payment_method='credit' AND created_at::date=CURRENT_DATE),0) AS credit_given,
      COALESCE((SELECT SUM(current_balance) FROM customers),0) AS total_receivables,
      COALESCE((SELECT COUNT(*) FROM cash_closings WHERE closing_date=CURRENT_DATE AND discrepancy_amount<>0),0) AS discrepancy_count,
      COALESCE((SELECT SUM(discrepancy_amount) FROM cash_closings WHERE closing_date=CURRENT_DATE),0) AS discrepancy_total`);
  const products = await query(`SELECT bi.product_name, SUM(bi.quantity) AS quantity, SUM(bi.line_total) AS sales_amount,
      p.stock_qty AS remaining_stock, COALESCE(p.default_unit, bi.unit_label) AS unit_label
    FROM bill_items bi JOIN bills b ON b.id=bi.bill_id LEFT JOIN products p ON p.id=bi.product_id
    WHERE b.status='posted' AND b.created_at::date=CURRENT_DATE
    GROUP BY bi.product_name, p.stock_qty, p.default_unit, bi.unit_label ORDER BY bi.product_name`);
  const row = result.rows[0];
  return {
    date: new Date().toISOString().slice(0, 10), today_sales: Number(row.today_sales), bill_count: Number(row.bill_count),
    cash_collected: Number(row.cash_collected), credit_given: Number(row.credit_given), total_receivables: Number(row.total_receivables),
    cash_discrepancy: { count: Number(row.discrepancy_count), net_amount: Number(row.discrepancy_total) },
    product_breakdown: products.rows.map(numericRow),
  };
}

export async function createCashClosing(input, actor) {
  const expected = quantityOrRate(input.expected_cash, "expected_cash", { allowZero: true });
  const actual = quantityOrRate(input.actual_cash, "actual_cash", { allowZero: true });
  const discrepancy = roundMoney(actual - expected);
  const date = input.closing_date || new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) throw new HttpError(400, "closing_date must use YYYY-MM-DD format.");
  try {
    return await withTransaction(async (client) => {
      const result = await client.query(`INSERT INTO cash_closings (closing_date,closed_by_user_id,expected_cash,actual_cash,discrepancy_amount,note,status)
        VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`, [date, actor.id, expected, actual, discrepancy, input.note || null, discrepancy === 0 ? "open" : "flagged"]);
      // The schema trigger writes CASH_DISCREPANCY into audit_logs automatically.
      return numericRow(result.rows[0]);
    });
  } catch (error) {
    if (error.code === "23505") throw new HttpError(409, "A cash closing already exists for this date.");
    throw error;
  }
}

export async function listCashClosings() {
  const result = await query("SELECT * FROM cash_closings ORDER BY closing_date DESC");
  return result.rows.map(numericRow);
}

export async function approveCashClosing(id, actor) {
  return withTransaction(async (client) => {
    const previous = await client.query("SELECT * FROM cash_closings WHERE id=$1 FOR UPDATE", [id]);
    if (!previous.rowCount) throw new HttpError(404, "Cash closing not found.");
    if (previous.rows[0].status === "approved") throw new HttpError(409, "Cash closing is already approved.");
    const result = await client.query("UPDATE cash_closings SET status='approved', approved_by_user_id=$1 WHERE id=$2 RETURNING *", [actor.id, id]);
    await insertAudit(client, { actor, action: "CASH_DISCREPANCY_RESOLVED", entityType: "cash_closing", entityId: id, summary: `Cash closing ${result.rows[0].closing_date} reviewed by owner.`, oldData: previous.rows[0], newData: result.rows[0] });
    return numericRow(result.rows[0]);
  });
}

export async function listAuditLogs() {
  const result = await query("SELECT * FROM audit_logs ORDER BY created_at ASC, id ASC");
  return result.rows.map(numericRow);
}

export async function getOwnerPinHash() {
  const result = await query("SELECT pin_or_auth_ref FROM users WHERE role='owner' AND is_active=TRUE ORDER BY id LIMIT 1");
  const value = result.rows[0]?.pin_or_auth_ref;
  return typeof value === "string" && value.startsWith("scrypt$") ? value : null;
}

export async function getOwnerUserId() {
  const result = await query("SELECT id FROM users WHERE role='owner' AND is_active=TRUE ORDER BY id LIMIT 1");
  return result.rows[0]?.id ?? null;
}

export async function recordOwnerPinFailure(actor) {
  const userId = /^\d+$/.test(String(actor?.id ?? "")) ? actor.id : null;
  const user = userId ? await query("SELECT id,role FROM users WHERE id=$1", [userId]) : { rows: [] };
  const validUser = user.rows[0];
  const result = await query(`INSERT INTO audit_logs (actor_user_id,actor_role,action_type,entity_type,summary,new_data)
    VALUES ($1,$2,'OWNER_PIN_FAILED','auth',$3,$4::jsonb) RETURNING *`, [validUser?.id ?? null, validUser?.role ?? actor?.role ?? "staff", `Failed Owner PIN attempt while ${actor?.role === "owner" ? "Owner" : "Staff"} role was active.`, JSON.stringify({ attempted_role: actor?.role ?? "staff" })]);
  return numericRow(result.rows[0]);
}

export async function updateOwnerPinHash(pinHash, actor) {
  return withTransaction(async (client) => {
    const owner = await client.query("SELECT id,pin_or_auth_ref FROM users WHERE role='owner' AND is_active=TRUE ORDER BY id LIMIT 1 FOR UPDATE");
    if (!owner.rowCount) throw new HttpError(404, "No active Owner user exists.");
    await client.query("UPDATE users SET pin_or_auth_ref=$1 WHERE id=$2", [pinHash, owner.rows[0].id]);
    await insertAudit(client, { actor: { id: owner.rows[0].id, role: "owner" }, action: "OWNER_PIN_CHANGED", entityType: "auth", entityId: null, summary: "Owner PIN changed.", oldData: { pin_configured: true }, newData: { pin_configured: true } });
    return { status: "ok" };
  });
}

export async function actOnAlert(id, action, question, actor) {
  return withTransaction(async (client) => {
    const target = await client.query("SELECT * FROM audit_logs WHERE id=$1", [id]);
    if (!target.rowCount) throw new HttpError(404, "Alert not found.");
    const previous = await client.query(`SELECT * FROM audit_logs WHERE action_type IN ('ALERT_APPROVED','STAFF_INQUIRY_SENT')
      AND new_data->>'target_alert_id'=$1 ORDER BY created_at DESC,id DESC LIMIT 1`, [String(id)]);
    const alreadyApproved = await client.query("SELECT 1 FROM audit_logs WHERE action_type='ALERT_APPROVED' AND new_data->>'target_alert_id'=$1 LIMIT 1", [String(id)]);
    if (action === "ALERT_APPROVED" && alreadyApproved.rowCount) throw new HttpError(409, "Alert is already approved.");
    const previousStatus = previous.rows[0]?.new_data?.status ?? "open";
    const state = action === "ALERT_APPROVED" || previousStatus === "approved" ? "approved" : "inquiry_sent";
    const summary = action === "ALERT_APPROVED" ? `Alert ${id} approved by owner.` : `Staff inquiry sent for alert ${id}.`;
    const inserted = await insertAudit(client, {
      actor, action, entityType: "audit_log", entityId: id, summary,
      oldData: { target_alert_id: String(id), status: previousStatus },
      newData: { target_alert_id: String(id), status: state, last_action: action, ...(question ? { question } : {}) },
    });
    return { id: String(id), status: state, question: question || null, action: inserted };
  });
}

export async function resetDemoData() {
  return withTransaction(async (client) => {
    // This endpoint is explicitly opt-in. It clears business data and restores
    // only the clean bootstrap identities and zero-valued product references.
    await client.query("TRUNCATE TABLE audit_logs, bill_items, payments, bills, cash_closings, customers, products, users RESTART IDENTITY CASCADE");
    await client.query(`INSERT INTO users (full_name, role, pin_or_auth_ref) VALUES
      ('Owner','owner','configure-owner-auth-ref'),('Staff','staff','configure-staff-auth-ref')`);
    const products = await client.query(`INSERT INTO products (name_en,name_ur,name_sd,default_unit,owner_locked_rate,is_rate_locked,stock_qty,low_stock_threshold,sort_order)
      VALUES ('Cement','سیمنٹ','سيمينٽ','bag',0,FALSE,0,0,1),
        ('Bajri','بجری','بجري','ton',0,FALSE,0,0,2),
        ('Reti','ریت','ريت','ton',0,FALSE,0,0,3),
        ('Other (Configurable)','دیگر (قابلِ ترتیب)','ٻيو (ترتيب لائق)','unit',0,FALSE,0,0,4)`);
    return { bills: 0, customers: 0, payments: 0, cashClosings: 0, auditLogs: 0, products: products.rowCount };
  });
}
