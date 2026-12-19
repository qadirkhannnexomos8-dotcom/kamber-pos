import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { apiRequest, ApiError } from "../services/api.js";
import { STOCK_ENABLED } from "../config/constants.js";

const AppContext = createContext(null);
const today = new Date().toISOString().slice(0, 10);

const initialDashboard = {
  date: today, today_sales: 0, bill_count: 0, cash_collected: 0, credit_given: 0,
  total_receivables: 0, cash_discrepancy: { count: 0, net_amount: 0 }, product_breakdown: [],
};

function readSaved(key, fallback) {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch {
    return fallback;
  }
}

const money = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
const strictStockEnforcement = String(import.meta.env.VITE_STRICT_STOCK_ENFORCEMENT || "false").toLowerCase() === "true";
const configuredLocalPin = String(import.meta.env.VITE_OWNER_PIN || "1234");

export function AppProvider({ children }) {
  const [activeRoute, setActiveRoute] = useState("dashboard");
  const [language, setLanguage] = useState(() => readSaved("kamber-language", "sd"));
  const [role, setRole] = useState("staff");
  const [ownerPinToken, setOwnerPinToken] = useState("");
  const [ownerPinDialog, setOwnerPinDialog] = useState(null);
  const ownerPinResolver = useRef(null);
  const [customers, setCustomers] = useState([]);
  const [bills, setBills] = useState([]);
  const [dashboard, setDashboard] = useState(initialDashboard);
  const [products, setProducts] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [cashClosings, setCashClosings] = useState([]);
  const [apiOnline, setApiOnline] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const direction = language === "en" ? "ltr" : "rtl";
    document.documentElement.dir = direction;
    document.documentElement.lang = language;
    localStorage.setItem("kamber-language", JSON.stringify(language));
  }, [language]);

  useEffect(() => {
    if (role === "staff" && activeRoute === "alerts") setActiveRoute("dashboard");
    if (!STOCK_ENABLED && activeRoute === "stock") setActiveRoute("dashboard");
  }, [role, activeRoute]);

  const refresh = useCallback(async (activeRole = role, activePinToken = ownerPinToken) => {
    setRefreshing(true);
    const results = await Promise.allSettled([
      apiRequest("/customers", { role: activeRole }),
      apiRequest("/bills", { role: activeRole }),
      apiRequest("/dashboard", { role: activeRole }),
      apiRequest("/audit-logs", { role: activeRole, ownerPinToken: activePinToken }),
      apiRequest("/cash-closing", { role: activeRole }),
      apiRequest("/products", { role: activeRole }),
    ]);
    const online = results.some((result) => result.status === "fulfilled" || (result.status === "rejected" && result.reason?.status > 0));
    setApiOnline(online);
    const hasServerError = results.some((result) => result.status === "rejected" && result.reason?.status >= 400 && result.reason?.status !== 403);
    setLoadError(!online ? "offline" : hasServerError ? "server" : "");
    if (results[0].status === "fulfilled") setCustomers(results[0].value);
    if (results[1].status === "fulfilled") setBills(results[1].value);
    if (results[2].status === "fulfilled") setDashboard(results[2].value);
    if (activeRole === "owner" && results[3].status === "fulfilled") setAuditLogs(results[3].value);
    if (results[4].status === "fulfilled") setCashClosings(results[4].value);
    if (results[5].status === "fulfilled") setProducts(results[5].value);
    setLoading(false);
    setRefreshing(false);
    return { online, hasServerError };
  }, [role, ownerPinToken]);

  useEffect(() => { refresh(role); }, [refresh, role]);

  const addFallbackAudit = useCallback((action, summary, entityId = null) => {
    const row = {
      id: `local-${Date.now()}`, action_type: action, summary, entity_id: entityId,
      actor_role: role, created_at: new Date().toISOString(),
    };
    setAuditLogs((logs) => [...logs, row].sort((a, b) => a.created_at.localeCompare(b.created_at)));
  }, [role]);

  const recalculateFallbackDashboard = useCallback((nextBills, nextCustomers, nextProducts) => {
    const todays = nextBills.filter((bill) => bill.created_at.slice(0, 10) === today && bill.status === "posted");
    const totals = new Map();
    for (const bill of todays) for (const item of bill.items ?? []) {
      const current = totals.get(item.product_name) ?? { product_name: item.product_name, quantity: 0, sales_amount: 0 };
      current.quantity = money(current.quantity + Number(item.quantity));
      current.sales_amount = money(current.sales_amount + Number(item.line_total));
      totals.set(item.product_name, current);
    }
    const product_breakdown = [...totals.values()].map((item) => {
      const product = nextProducts.find((row) => row.name_en.toLocaleLowerCase() === item.product_name.toLocaleLowerCase());
      return { ...item, remaining_stock: product?.stock_qty ?? null, unit_label: product?.default_unit ?? "tons" };
    });
    setDashboard({
      date: today, today_sales: money(todays.reduce((sum, bill) => sum + Number(bill.total_amount), 0)),
      cash_collected: money(todays.reduce((sum, bill) => sum + (["cash", "credit"].includes(bill.payment_method) ? Number(bill.paid_amount) : 0), 0)),
      credit_given: money(todays.reduce((sum, bill) => sum + (bill.payment_method === "credit" ? Number(bill.total_amount) - Number(bill.paid_amount) : 0), 0)),
      total_receivables: money(nextCustomers.reduce((sum, customer) => sum + Number(customer.current_balance), 0)),
      cash_discrepancy: dashboard.cash_discrepancy ?? { count: 0, net_amount: 0 }, product_breakdown,
    });
  }, [dashboard.cash_discrepancy]);

  const submitBill = useCallback(async (payload, ownerPinToken = "") => {
    try {
      const bill = await apiRequest("/bills", { method: "POST", body: payload, role, ownerPinToken });
      setApiOnline(true);
      await refresh(role);
      return bill;
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 0) {
        if (error.auditEvents?.length) setAuditLogs((logs) => [...logs.filter((entry) => !error.auditEvents.some((event) => String(entry.id) === String(event.id))), ...error.auditEvents].sort((a, b) => a.created_at.localeCompare(b.created_at)));
        throw error;
      }
      setApiOnline(false);
      setLoadError("offline");
      const lowered = payload.items.some((item) => item.reference_rate != null && Number(item.unit_rate) < Number(item.reference_rate));
      const discounted = Number(payload.discount_amount ?? 0) > 0;
      if (role !== "owner" && (lowered || discounted)) {
        if (discounted) addFallbackAudit("STAFF_DISCOUNT_BLOCKED", `Blocked staff bill attempt: unapproved discount Rs ${Number(payload.discount_amount).toFixed(2)}.`);
        if (lowered) addFallbackAudit("STAFF_RATE_CHANGE_BLOCKED", "Blocked staff bill attempt: rate below owner reference.");
        throw new ApiError("Owner approval is required. The blocked attempt was recorded in Alerts.", 403);
      }
      const demand = new Map();
      for (const item of payload.items) {
        const product = products.find((row) => row.name_en.toLocaleLowerCase() === item.product_name.trim().toLocaleLowerCase() || row.name_en.toLocaleLowerCase().replace(/ \(configurable\)$/, "") === item.product_name.trim().toLocaleLowerCase());
        if (product) demand.set(product.id, { product, quantity: (demand.get(product.id)?.quantity ?? 0) + Number(item.quantity) });
      }
      for (const { product, quantity } of demand.values()) {
        if (strictStockEnforcement && Number(product.stock_qty) < quantity) throw new ApiError(`Insufficient stock for ${product.name_en}. Available: ${product.stock_qty}.`, 409);
      }
      const stockShortfalls = [...demand.values()].flatMap(({ product, quantity }) => {
        const available = Number(product.stock_qty);
        return available < quantity ? [{ product, available, quantity, shortfall: money(quantity - available) }] : [];
      });
      const now = new Date().toISOString();
      const nextId = `local-${Date.now()}`;
      const items = payload.items.map((item, index) => ({
        ...item, quantity: money(Number(item.quantity)), unit_rate: money(Number(item.unit_rate)),
        reference_rate: item.reference_rate == null ? null : money(Number(item.reference_rate)),
        id: `${nextId}-${index}`, bill_id: nextId,
        line_total: money(money(Number(item.quantity)) * money(Number(item.unit_rate))),
        owner_rate_snapshot: item.reference_rate == null ? null : money(Number(item.reference_rate)),
        rate_overridden: item.reference_rate != null && money(Number(item.unit_rate)) !== money(Number(item.reference_rate)),
      }));
      const subtotal = money(items.reduce((sum, item) => sum + item.line_total, 0));
      const discount = Number(payload.discount_amount ?? 0);
      const total = money(Math.max(0, subtotal - discount));
      let customer = customers.find((item) => item.id === String(payload.customer_id));
      const nextCustomers = [...customers];
      if (!customer) {
        customer = { id: `local-customer-${Date.now()}`, shop_name: payload.customer_name, phone: payload.phone || null, current_balance: 0 };
        nextCustomers.push(customer);
      }
      const paid = payload.paid_amount == null ? (payload.payment_method === "credit" ? 0 : total) : Number(payload.paid_amount);
      const bill = {
        id: nextId, bill_number: `KB-${String(Date.now()).slice(-6)}`, customer_id: customer.id,
        created_by_user_id: role === "owner" ? "1" : "2", created_at: now,
        vehicle_number: payload.vehicle_number || null, weighbridge_slip_no: payload.weighbridge_slip_no || null,
        payment_method: payload.payment_method, subtotal_amount: subtotal, discount_amount: discount,
        total_amount: total, paid_amount: paid, status: "posted", items,
      };
      const balanceImpact = total - paid;
      customer = { ...customer, current_balance: money(Number(customer.current_balance) + balanceImpact) };
      const committedCustomers = nextCustomers.map((item) => item.id === customer.id ? customer : item);
      const committedProducts = products.map((product) => {
        const amount = demand.get(product.id)?.quantity ?? 0;
        return amount ? { ...product, stock_qty: money(Math.max(0, Number(product.stock_qty) - amount)) } : product;
      });
      const nextBills = [bill, ...bills];
      setBills(nextBills);
      setCustomers(committedCustomers);
      setProducts(committedProducts);
      recalculateFallbackDashboard(nextBills, committedCustomers, committedProducts);
      addFallbackAudit("BILL_CREATED", `Bill ${bill.bill_number} created.`, bill.id);
      for (const shortage of stockShortfalls) addFallbackAudit("STOCK_SHORTFALL", `Stock shortfall for ${shortage.product.name_en} on ${bill.bill_number}: requested ${shortage.quantity}, available ${shortage.available}, short by ${shortage.shortfall}.`, shortage.product.id);
      for (const item of items) if (item.rate_overridden) addFallbackAudit("RATE_OVERRIDDEN", `Entered rate differs from reference for ${item.product_name}.`, item.id);
      if (discount > 0) addFallbackAudit("DISCOUNT_APPLIED", `Discount Rs ${discount.toFixed(2)} approved.`, bill.id);
      return bill;
    }
  }, [role, refresh, customers, bills, products, recalculateFallbackDashboard, addFallbackAudit]);

  const submitCashClosing = useCallback(async (payload) => {
    try {
      const closing = await apiRequest("/cash-closing", { method: "POST", body: payload, role });
      setApiOnline(true);
      setCashClosings((items) => [closing, ...items]);
      if (closing.discrepancy_amount !== 0) {
        if (role === "staff") addFallbackAudit("CASH_DISCREPANCY", `Cash closing discrepancy Rs ${Number(closing.discrepancy_amount).toFixed(2)}.`, closing.id);
      }
      await refresh(role);
      return closing;
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 0) throw error;
      setApiOnline(false);
      setLoadError("offline");
      const discrepancy = money(Number(payload.actual_cash) - Number(payload.expected_cash));
      const closing = { id: `local-${Date.now()}`, ...payload, discrepancy_amount: discrepancy, status: discrepancy === 0 ? "open" : "flagged", created_at: new Date().toISOString() };
      setCashClosings((items) => [closing, ...items]);
      if (discrepancy !== 0) addFallbackAudit("CASH_DISCREPANCY", `Cash closing discrepancy Rs ${discrepancy.toFixed(2)}.`, closing.id);
      setDashboard((current) => ({ ...current, cash_discrepancy: { count: Number(current.cash_discrepancy?.count ?? 0) + (discrepancy !== 0 ? 1 : 0), net_amount: money(Number(current.cash_discrepancy?.net_amount ?? 0) + discrepancy) } }));
      return closing;
    }
  }, [role, refresh, addFallbackAudit]);

  const requestOwnerPin = useCallback((purpose = "switch") => new Promise((resolve) => {
    ownerPinResolver.current = resolve;
    setOwnerPinDialog({ purpose, error: "" });
  }), []);

  const closeOwnerPinDialog = useCallback(() => {
    setOwnerPinDialog(null);
    if (ownerPinResolver.current) { ownerPinResolver.current(null); ownerPinResolver.current = null; }
  }, []);

  const submitOwnerPinDialog = useCallback(async ({ pin, currentPin, newPin }) => {
    if (ownerPinDialog?.purpose === "change") {
      try {
        await apiRequest("/auth/owner-pin/change", { method: "POST", role: "owner", body: { current_pin: currentPin, new_pin: newPin } });
        setApiOnline(true);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 0) throw error;
        const savedPin = localStorage.getItem("kamber-owner-pin") || configuredLocalPin;
        if (currentPin !== savedPin) {
          addFallbackAudit("OWNER_PIN_FAILED", "Failed Owner PIN change attempt in local preview.");
          throw new ApiError("The current Owner PIN is incorrect.", 403);
        }
        localStorage.setItem("kamber-owner-pin", newPin);
        setApiOnline(false);
        setLoadError("offline");
      }
      setOwnerPinToken("");
      setRole("staff");
      return { changed: true };
    }
    try {
      const result = await apiRequest("/auth/verify-pin", { method: "POST", role, body: { pin } });
      setOwnerPinToken(result.token);
      setApiOnline(true);
      if (ownerPinDialog?.purpose === "switch") setRole("owner");
      setOwnerPinDialog(null);
      if (ownerPinResolver.current) { ownerPinResolver.current(result.token); ownerPinResolver.current = null; }
      return result;
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        try {
          const result = await apiRequest("/auth/owner-pin/verify", { method: "POST", role, body: { pin } });
          setOwnerPinToken(result.token);
          setApiOnline(true);
          if (ownerPinDialog?.purpose === "switch") setRole("owner");
          setOwnerPinDialog(null);
          if (ownerPinResolver.current) { ownerPinResolver.current(result.token); ownerPinResolver.current = null; }
          return result;
        } catch (fallbackError) {
          if (!(fallbackError instanceof ApiError) || fallbackError.status !== 0) error = fallbackError;
        }
      }
      if (error instanceof ApiError && error.status === 0) {
        setApiOnline(false);
        setLoadError("offline");
        const savedPin = localStorage.getItem("kamber-owner-pin") || configuredLocalPin;
        if (pin === savedPin) {
          const localToken = `local-preview:${crypto.randomUUID()}`;
          setOwnerPinToken(localToken);
          if (ownerPinDialog?.purpose === "switch") setRole("owner");
          setOwnerPinDialog(null);
          if (ownerPinResolver.current) { ownerPinResolver.current(localToken); ownerPinResolver.current = null; }
          return { token: localToken, local: true };
        }
        addFallbackAudit("OWNER_PIN_FAILED", `Failed Owner PIN attempt while ${role === "owner" ? "Owner" : "Staff"} role was active in local preview.`);
        error = new ApiError("The PIN is incorrect.", 403);
      }
      if (error.auditEvents?.length) setAuditLogs((logs) => [...logs, ...error.auditEvents].sort((a, b) => a.created_at.localeCompare(b.created_at)));
      setOwnerPinDialog((dialog) => dialog ? { ...dialog, error: error.message } : dialog);
      throw error;
    }
  }, [ownerPinDialog, role, addFallbackAudit]);

  const openPinChange = useCallback(() => setOwnerPinDialog({ purpose: "change", error: "" }), []);
  const lockToStaff = useCallback(() => {
    if (role === "owner" && ownerPinToken) apiRequest("/auth/owner-pin/revoke", { method: "POST", role: "owner", ownerPinToken, body: {} }).catch(() => {});
    setOwnerPinToken(""); setRole("staff");
  }, [role, ownerPinToken]);

  const actOnAlert = useCallback(async (id, action, question = "") => {
    if (role !== "owner") throw new ApiError("Owner role is required for alert actions.", 403);
    const actionPinToken = await requestOwnerPin("action");
    if (!actionPinToken) return null;
    try {
      const result = await apiRequest(`/alerts/${encodeURIComponent(id)}/${action}`, {
        method: "POST", role, ownerPinToken: actionPinToken,
        body: action === "ask-staff" ? { question } : {},
      });
      setApiOnline(true);
      await refresh(role, actionPinToken);
      return result;
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 0) throw error;
      setApiOnline(false);
      setLoadError("offline");
      const actionType = action === "approve" ? "ALERT_APPROVED" : "STAFF_INQUIRY_SENT";
      const previousStatus = [...auditLogs].sort((a, b) => a.created_at.localeCompare(b.created_at)).findLast((log) => String(log.new_data?.target_alert_id) === String(id))?.new_data?.status ?? "open";
      if (action === "approve" && previousStatus === "approved") throw new Error("Alert is already approved.", { cause: error });
      const status = action === "approve" || previousStatus === "approved" ? "approved" : "inquiry_sent";
      const log = {
        id: `local-${Date.now()}`, action_type: actionType,
        summary: action === "approve" ? `Alert ${id} approved by owner.` : `Staff inquiry sent: ${question}`,
        entity_type: "audit_log", entity_id: String(id),
        old_data: { target_alert_id: String(id), status: "open" },
        new_data: { target_alert_id: String(id), status, last_action: actionType, ...(question ? { question } : {}) },
        actor_role: role, created_at: new Date().toISOString(),
      };
      setAuditLogs((items) => [...items, log].sort((a, b) => a.created_at.localeCompare(b.created_at)));
      return { id: String(id), status, action: log };
    }
  }, [role, refresh, auditLogs, requestOwnerPin]);

  const approveCashClosing = useCallback(async (id) => {
    if (role !== "owner") throw new ApiError("Owner role is required to approve cash closings.", 403);
    const actionPinToken = await requestOwnerPin("action");
    if (!actionPinToken) return null;
    const closing = await apiRequest(`/cash-closing/${encodeURIComponent(id)}/approve`, { method: "POST", role, ownerPinToken: actionPinToken });
    await refresh(role, actionPinToken);
    return closing;
  }, [role, refresh, requestOwnerPin]);

  const voidBill = useCallback(async (id, reason, verifiedPinToken = "") => {
    if (role !== "owner") throw new ApiError("Owner role is required to void bills.", 403);
    const actionPinToken = verifiedPinToken || await requestOwnerPin("action");
    if (!actionPinToken) return null;
    const bill = await apiRequest(`/bills/${encodeURIComponent(id)}/void`, { method: "POST", body: { reason }, role, ownerPinToken: actionPinToken });
    await refresh(role, actionPinToken);
    return bill;
  }, [role, refresh, requestOwnerPin]);

  const configureProductRate = useCallback(async (id, body) => {
    if (role !== "owner") throw new ApiError("Owner role is required to change locked rates.", 403);
    const actionPinToken = await requestOwnerPin("action");
    if (!actionPinToken) return null;
    const product = await apiRequest(`/products/${encodeURIComponent(id)}/rate`, { method: "PATCH", role, ownerPinToken: actionPinToken, body });
    await refresh(role, actionPinToken);
    return product;
  }, [role, requestOwnerPin, refresh]);

  const value = useMemo(() => ({
    activeRoute, setActiveRoute, language, setLanguage, role, setRole,
    customers, bills, dashboard, products, auditLogs, cashClosings, apiOnline, loading, refreshing, loadError,
    mobileMenuOpen, setMobileMenuOpen, refresh, submitBill, submitCashClosing, actOnAlert, approveCashClosing, voidBill,
    configureProductRate, requestOwnerPin, submitOwnerPinDialog, closeOwnerPinDialog, openPinChange, lockToStaff, ownerPinDialog,
  }), [activeRoute, language, role, customers, bills, dashboard, products, auditLogs, cashClosings, apiOnline, loading, refreshing, loadError, mobileMenuOpen, refresh, submitBill, submitCashClosing, actOnAlert, approveCashClosing, voidBill, configureProductRate, requestOwnerPin, submitOwnerPinDialog, closeOwnerPinDialog, openPinChange, lockToStaff, ownerPinDialog]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used within AppProvider.");
  return context;
}
