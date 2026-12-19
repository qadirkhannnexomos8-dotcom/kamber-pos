import { useEffect, useMemo, useState } from "react";
import Icon from "../components/Icon.jsx";
import ReceiptModal from "../components/ReceiptModal.jsx";
import { useApp } from "../context/AppContext.jsx";
import { t } from "../i18n.js";
import { apiRequest, ApiError } from "../services/api.js";

const money = (value) => `Rs ${Number(value || 0).toLocaleString("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
const dateStart = (range) => {
  const now = new Date();
  if (range === "today") return now.toISOString().slice(0, 10);
  if (range === "30") { now.setDate(now.getDate() - 30); return now.toISOString().slice(0, 10); }
  if (range === "month") { now.setDate(1); return now.toISOString().slice(0, 10); }
  return "";
};

export default function Reports() {
  const { customers, bills, language, role, voidBill, requestOwnerPin } = useApp();
  const [search, setSearch] = useState("");
  const [range, setRange] = useState("all");
  const [shopFilter, setShopFilter] = useState("all");
  const [selectedId, setSelectedId] = useState("");
  const [ledgerResult, setLedgerResult] = useState(null);
  const [printBill, setPrintBill] = useState(null);
  const [billActionMessage, setBillActionMessage] = useState("");
  const [billActionFailed, setBillActionFailed] = useState(false);
  const [voidingId, setVoidingId] = useState("");
  const filteredCustomers = customers.filter((customer) => {
    const haystack = `${customer.shop_name} ${customer.phone ?? ""}`.toLocaleLowerCase();
    return haystack.includes(search.trim().toLocaleLowerCase()) && (shopFilter === "all" || customer.id === shopFilter);
  });
  const selectedCustomerId = filteredCustomers.some((customer) => customer.id === selectedId) ? selectedId : filteredCustomers[0]?.id ?? "";
  const activeCustomer = customers.find((customer) => customer.id === selectedCustomerId) ?? null;
  const selectedLedger = ledgerResult?.customerId === selectedCustomerId ? ledgerResult : null;
  const ledger = selectedLedger?.data ?? null;
  const ledgerLoading = Boolean(selectedCustomerId && !selectedLedger);
  const ledgerOffline = Boolean(selectedLedger?.offline);
  const ledgerError = selectedLedger?.error ?? "";

  useEffect(() => {
    if (!selectedCustomerId) return undefined;
    let current = true;
    apiRequest(`/customers/${encodeURIComponent(selectedCustomerId)}/ledger`, { role })
      .then((data) => { if (current) setLedgerResult({ customerId: selectedCustomerId, data }); })
      .catch((error) => { if (current) setLedgerResult({ customerId: selectedCustomerId, data: null, offline: error instanceof ApiError && error.status === 0, error: error instanceof ApiError && error.status !== 0 ? error.message : "" }); });
    return () => { current = false; };
  }, [selectedCustomerId, role]);
  const startDate = dateStart(range);
  const selectedBills = useMemo(() => (ledger?.bills ?? bills).filter((bill) => {
    if (bill.customer_id !== selectedCustomerId || bill.status === "voided") return false;
    return !startDate || bill.created_at.slice(0, 10) >= startDate;
  }).sort((a, b) => b.created_at.localeCompare(a.created_at)), [ledger, bills, selectedCustomerId, startDate]);

  const metricsFor = (customer) => {
    const rows = bills.filter((bill) => bill.customer_id === customer.id && bill.status !== "voided" && (!startDate || bill.created_at.slice(0, 10) >= startDate));
    return { count: rows.length, total: rows.reduce((sum, bill) => sum + Number(bill.total_amount), 0) };
  };

  const exportCsv = () => {
    const header = [t(language, "shop"), t(language, "phone"), t(language, "billsCount"), t(language, "totalPurchased"), t(language, "due")];
    const lines = filteredCustomers.map((customer) => { const metrics = metricsFor(customer); return [customer.shop_name, customer.phone ?? "", metrics.count, metrics.total, customer.current_balance].map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","); });
    const blob = new Blob([`\ufeff${header.join(",")}\n${lines.join("\n")}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a"); link.href = url; link.download = "kamber-customer-ledger.csv"; link.click(); URL.revokeObjectURL(url);
  };

  const requestBillVoid = async (bill) => {
    const ownerPinToken = await requestOwnerPin("action");
    if (!ownerPinToken) return;
    const reason = window.prompt(t(language, "voidPrompt"));
    if (!reason?.trim()) return;
    setBillActionMessage(""); setBillActionFailed(false); setVoidingId(String(bill.id));
    try {
      await voidBill(bill.id, reason.trim(), ownerPinToken);
      setLedgerResult((current) => current?.customerId === selectedCustomerId
        ? { ...current, data: { ...current.data, bills: current.data.bills.filter((row) => String(row.id) !== String(bill.id)) } }
        : current);
      setBillActionMessage(t(language, "voidedSaved"));
    } catch (error) {
      setBillActionFailed(true);
      setBillActionMessage(error.message || t(language, "backendError"));
    } finally { setVoidingId(""); }
  };

  return <div className="page-stack reports-page">
    <section className="page-intro-row"><div><div className="section-kicker"><span className="live-dot"/>{language === "en" ? "CUSTOMER ACCOUNTS" : language === "ur" ? "گاہک کے کھاتے" : "گراهڪن جا کاتا"}</div><h2>{t(language, "reportsTitle")}</h2><p>{t(language, "reportsSub")}</p></div><button className="button button-secondary export-button" onClick={exportCsv}><Icon name="download" size={17}/>{t(language, "export")}</button></section>

    <section className="surface-card report-tools-card">
      <div className="report-search"><Icon name="search" size={18}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t(language, "search")}/></div>
      <label className="filter-pill"><Icon name="calendar" size={16}/><span>{t(language, "dateRange")}</span><select value={range} onChange={(event) => setRange(event.target.value)}><option value="all">{language === "en" ? "All time" : language === "ur" ? "تمام مدت" : "سڀ وقت"}</option><option value="today">{t(language, "today")}</option><option value="30">{language === "en" ? "Last 30 days" : language === "ur" ? "گزشتہ 30 دن" : "گذريل 30 ڏينهن"}</option><option value="month">{language === "en" ? "This month" : language === "ur" ? "اس ماہ" : "هن مهيني"}</option></select></label>
      <label className="filter-pill shop-filter-pill"><Icon name="users" size={16}/><select value={shopFilter} onChange={(event) => { setShopFilter(event.target.value); if (event.target.value !== "all") setSelectedId(event.target.value); }}><option value="all">{t(language, "allShops")}</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.shop_name}</option>)}</select></label>
      <span className="report-result-count">{filteredCustomers.length} {language === "en" ? "shops" : language === "ur" ? "دکانیں" : "دڪان"}</span>
    </section>

    <section className="surface-card report-table-card">
      <div className="card-heading"><div><div className="card-eyebrow">{language === "en" ? "LOCAL WHOLESALE SHOPS" : language === "ur" ? "مقامی ہول سیل دکانیں" : "مقامي هول سيل دڪان"}</div><h3>{language === "en" ? "Customer ledger" : language === "ur" ? "گاہک کا کھاتہ" : "گراهڪ جو کاتو"}</h3></div><span className="table-count-pill">{filteredCustomers.length} {language === "en" ? "accounts" : language === "ur" ? "کھاتے" : "کاتا"}</span></div>
      <div className="table-overflow"><table className="data-table ledger-table"><thead><tr><th>{t(language, "shop")}</th><th>{t(language, "phone")}</th><th>{t(language, "billsCount")}</th><th>{t(language, "totalPurchased")}</th><th>{t(language, "due")}</th><th/></tr></thead><tbody>
        {filteredCustomers.length ? filteredCustomers.map((customer) => { const metrics = metricsFor(customer); return <tr key={customer.id} className={selectedCustomerId === customer.id ? "selected-row" : ""} onClick={() => setSelectedId(customer.id)}><td><div className="ledger-shop"><span>{customer.shop_name.slice(0, 1)}</span><div><strong>{customer.shop_name}</strong><small>{customer.area_or_notes || "—"}</small></div></div></td><td data-label={t(language, "phone")} className="muted-cell">{customer.phone || "—"}</td><td data-label={t(language, "billsCount")}><span className="bill-count-chip">{metrics.count}</span></td><td data-label={t(language, "totalPurchased")} className="table-money">{money(metrics.total)}</td><td data-label={t(language, "due")}><strong className={Number(customer.current_balance) > 0 ? "due-amount" : "clear-amount"}>{money(customer.current_balance)}</strong></td><td><button className="row-arrow" aria-label={t(language, "selectShop")}><Icon name="arrow" size={16}/></button></td></tr>; }) : <tr><td colSpan="6" className="empty-state">{language === "en" ? "No customers yet." : language === "ur" ? "ابھی کوئی گاہک نہیں۔" : "اڃا ڪو گراهڪ ناهي."}</td></tr>}
      </tbody></table></div>
    </section>

    <section className="surface-card selected-ledger-card">
      {billActionMessage && <div className={`form-message ${billActionFailed ? "" : "success-message"}`}>{billActionMessage}</div>}
      <div className="card-heading selected-ledger-heading"><div><div className="card-eyebrow">{language === "en" ? "ACCOUNT DETAIL" : language === "ur" ? "کھاتے کی تفصیل" : "کاتي جا تفصيل"}</div><h3>{activeCustomer?.shop_name ?? t(language, "selectShop")}</h3></div>{activeCustomer && <div className="selected-ledger-balance"><small>{t(language, "due")}</small><strong>{money(activeCustomer.current_balance)}</strong></div>}</div>
      {activeCustomer ? <>{ledgerLoading && <div className="ledger-load-state"><span className="button-spinner dark-spinner"/>{t(language, "loadingLedger")}</div>}{ledgerOffline && <div className="ledger-load-state offline-ledger-state">{t(language, "ledgerOffline")}</div>}{ledgerError && <div className="ledger-load-state error-ledger-state">{ledgerError}</div>}<div className="ledger-summary-chips"><span><i className="chip-dot chip-green"/>{activeCustomer.phone || (language === "en" ? "Phone not added" : language === "ur" ? "فون درج نہیں" : "فون داخل ناهي")}</span><span><i className="chip-dot chip-sand"/>{activeCustomer.area_or_notes || "—"}</span><span><i className="chip-dot chip-blue"/>{selectedBills.length} {t(language, "billsCount")}</span></div>
        <div className="bill-history-list">{selectedBills.length ? selectedBills.map((bill) => <div className="bill-history-row" key={bill.id}><span className="history-receipt-icon"><Icon name="receipt" size={18}/></span><div className="history-bill-meta"><strong>{bill.bill_number}</strong><small>{new Date(bill.created_at).toLocaleDateString(language === "en" ? "en-PK" : language === "ur" ? "ur-PK" : "sd-PK", { day: "numeric", month: "short", year: "numeric" })} · {bill.items?.length ?? 0} {t(language, "item")} · {t(language, "vehicle")}: {bill.vehicle_number || "—"} · {t(language, "slip")}: {bill.weighbridge_slip_no || "—"}</small></div><span className={`payment-tag ${bill.payment_method}`}>{t(language, bill.payment_method)}</span><strong className="history-total">{money(bill.total_amount)}</strong><button className="button button-print-small" onClick={() => setPrintBill(bill)}><Icon name="print" size={15}/>{t(language, "print")}</button>{role === "owner" && <button className="button button-void-small" disabled={voidingId === String(bill.id)} onClick={() => requestBillVoid(bill)}>{voidingId === String(bill.id) ? "…" : t(language, "voidBill")}</button>}</div>) : <div className="empty-state">{t(language, "noBills")}</div>}</div>
      </> : <div className="ledger-empty"><span className="ledger-empty-icon"><Icon name="chart" size={22}/></span><strong>{t(language, "selectShop")}</strong><p>{language === "en" ? "Select a shop above to view its bills and balance." : language === "ur" ? "بل اور بقایا دیکھنے کے لیے اوپر دکان منتخب کریں۔" : "بل ۽ بقايا ڏسڻ لاءِ مٿي دڪان چونڊيو."}</p></div>}
    </section>
    {printBill && <ReceiptModal bill={printBill} customer={activeCustomer} language={language} onClose={() => setPrintBill(null)}/>}
  </div>;
}
