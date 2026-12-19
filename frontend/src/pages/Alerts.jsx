import { useState } from "react";
import Icon from "../components/Icon.jsx";
import { useApp } from "../context/AppContext.jsx";
import { t } from "../i18n.js";

const money = (value) => `Rs ${Number(value || 0).toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const iconFor = (action) => action?.includes("CASH") ? "wallet" : action?.includes("RATE") || action?.includes("DISCOUNT") || action?.includes("PIN") ? "shield" : action?.includes("VOID") ? "close" : "receipt";
const toneFor = (action) => action?.includes("CASH") || action?.includes("PIN") ? "alert-red" : action?.includes("RATE") || action?.includes("DISCOUNT") ? "alert-rose" : action?.includes("VOID") ? "alert-red" : "alert-green";

function CashClosingModal({ expectedCash, language, onClose, onSave }) {
  const [expected, setExpected] = useState(String(Number(expectedCash || 0).toFixed(2)));
  const [actual, setActual] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event) => {
    event.preventDefault(); setError("");
    if (actual === "" || Number(expected) < 0 || Number(actual) < 0) { setError(language === "en" ? "Enter both cash amounts." : language === "ur" ? "دونوں نقد رقم درج کریں۔" : "ٻئي نقد رقمون داخل ڪريو."); return; }
    setSaving(true);
    try { await onSave({ expected_cash: Number(expected), actual_cash: Number(actual), note, closing_date: new Date().toISOString().slice(0, 10) }); onClose(); }
    catch (saveError) { setError(saveError.message); }
    finally { setSaving(false); }
  };
  return <div className="modal-scrim" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="cash-modal" role="dialog" aria-modal="true" aria-labelledby="cash-modal-title">
    <div className="modal-title-row"><div><span className="modal-kicker">{language === "en" ? "END OF DAY" : language === "ur" ? "دن کا اختتام" : "ڏينهن جي پڄاڻي"}</span><h2 id="cash-modal-title">{t(language, "cashClosingTitle")}</h2></div><button className="icon-button" onClick={onClose} aria-label={t(language, "close")}><Icon name="close"/></button></div>
    <form onSubmit={submit}><div className="cash-modal-note"><span className="cash-note-icon"><Icon name="wallet"/></span><p>{language === "en" ? "Count the cash in the drawer and compare it with recorded collections." : language === "ur" ? "درج شدہ وصولی کے مقابلے میں دراز کی نقد رقم گنیں۔" : "درج ٿيل وصولي سان دراز ۾ موجود نقد رقم ملائي ڏسو."}</p></div>
      <div className="cash-fields"><label className="field-group"><span>{t(language, "cashExpected")}</span><div className="field-money"><b>Rs</b><input type="number" min="0" step="0.01" value={expected} onChange={(event) => setExpected(event.target.value)} required/></div><small className="field-hint">{t(language, "cashExpectedHint")}</small></label><label className="field-group"><span>{t(language, "cashActual")}</span><div className="field-money"><b>Rs</b><input type="number" min="0" step="0.01" value={actual} onChange={(event) => setActual(event.target.value)} placeholder="0.00" required/></div></label></div>
      <label className="field-group cash-note-field"><span>{t(language, "note")}</span><textarea value={note} onChange={(event) => setNote(event.target.value)} rows="3" placeholder={language === "en" ? "Add a note about any difference…" : language === "ur" ? "فرق کی وضاحت لکھیں…" : "فرق بابت نوٽ لکو…"}/></label>
      {actual !== "" && Number(actual) !== Number(expected) && <div className="cash-diff-preview"><Icon name="shield" size={17}/><span>{t(language, "discrepancy")}</span><strong>{money(Number(actual) - Number(expected))}</strong></div>}
      {error && <div className="form-message">{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose}>{t(language, "cancel")}</button><button className="button button-primary" disabled={saving}>{saving ? (language === "en" ? "Saving…" : language === "ur" ? "محفوظ ہو رہا ہے…" : "محفوظ ٿي رهيو آهي…") : t(language, "submitClosing")}</button></div>
    </form>
  </section></div>;
}

export default function Alerts() {
  const { auditLogs, cashClosings, dashboard, language, role, submitCashClosing, actOnAlert, approveCashClosing } = useApp();
  const [closingOpen, setClosingOpen] = useState(false);
  const [showClosings, setShowClosings] = useState(false);
  const [busyAction, setBusyAction] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [inquiryId, setInquiryId] = useState("");
  const [question, setQuestion] = useState("");
  const [cashNotice, setCashNotice] = useState("");
  const [closingActionError, setClosingActionError] = useState("");
  const [approvingClosingId, setApprovingClosingId] = useState("");
  const [alertFilter, setAlertFilter] = useState("all");
  const logs = (role === "owner" ? auditLogs : auditLogs.filter((log) => ["STAFF_RATE_CHANGE_BLOCKED", "STAFF_DISCOUNT_BLOCKED", "OWNER_PIN_FAILED"].includes(log.action_type)))
    .slice().sort((a, b) => b.created_at.localeCompare(a.created_at));
  const filterOptions = ["all", "rate", "cash", "discount", "void", "stock"];
  const visibleLogs = logs.filter((log) => alertFilter === "all" || (alertFilter === "rate" && log.action_type?.includes("RATE")) || (alertFilter === "cash" && log.action_type?.includes("CASH")) || (alertFilter === "discount" && log.action_type?.includes("DISCOUNT")) || (alertFilter === "void" && log.action_type?.includes("VOID")) || (alertFilter === "stock" && log.action_type?.includes("STOCK")));
  const alertStates = new Map();
  for (const action of (role === "owner" ? [...auditLogs].sort((a, b) => a.created_at.localeCompare(b.created_at)) : [])) {
    const targetId = action.new_data?.target_alert_id;
    if (targetId != null) alertStates.set(String(targetId), action.new_data);
  }
  const latest = [...cashClosings].sort((a, b) => b.closing_date.localeCompare(a.closing_date))[0];

  const performAlertAction = async (id, action, staffQuestion = "") => {
    setActionError(""); setActionNotice(""); setBusyAction(`${id}:${action}`);
    try {
      await actOnAlert(id, action, staffQuestion);
      setActionNotice(action === "approve" ? t(language, "approved") : t(language, "inquirySent"));
      setInquiryId(""); setQuestion("");
    } catch (error) { setActionError(error.message || t(language, "backendError")); }
    finally { setBusyAction(""); }
  };

  const approveClosing = async (id) => {
    setClosingActionError(""); setApprovingClosingId(String(id));
    try { await approveCashClosing(id); setCashNotice(t(language, "cashApproved")); }
    catch (error) { setClosingActionError(error.message || t(language, "backendError")); }
    finally { setApprovingClosingId(""); }
  };

  return <div className="page-stack alerts-page">
    <section className="page-intro-row"><div><div className="section-kicker"><span className="live-dot"/>{language === "en" ? "ANTI-LEAKAGE MONITOR" : language === "ur" ? "اینٹی لیکیج نگرانی" : "رساءُ روڪ نگراني"}</div><h2>{t(language, "alertsTitle")}</h2><p>{t(language, "alertsSub")}</p></div><span className="audit-protected-pill"><Icon name="shield" size={16}/>{language === "en" ? "Protected log" : language === "ur" ? "محفوظ ریکارڈ" : "محفوظ رڪارڊ"}</span></section>

    {role === "owner" && <div className="mobile-alert-filters" role="group" aria-label={language === "en" ? "Filter alerts" : language === "ur" ? "الرٹس کی فلٹرنگ" : "الرٽ فلٽر"}>
      {filterOptions.map((filter) => <button key={filter} type="button" className={alertFilter === filter ? "selected" : ""} aria-pressed={alertFilter === filter} onClick={() => setAlertFilter(filter)}>{t(language, `filter${filter[0].toUpperCase()}${filter.slice(1)}`)}</button>)}
    </div>}

    <section className="alerts-overview-grid">
      <article className="surface-card alert-summary-card"><div className="alert-summary-icon"><Icon name="shield" size={23}/></div><div><span>{language === "en" ? "AUDIT EVENTS" : language === "ur" ? "آڈٹ سرگرمیاں" : "آڊٽ سرگرميون"}</span><strong>{logs.length.toString().padStart(2, "0")}</strong><small>{language === "en" ? "Recorded activity" : language === "ur" ? "ریکارڈ شدہ سرگرمی" : "رڪارڊ ٿيل سرگرمي"}</small></div><div className="alert-summary-wave"/></article>
      <article className={`surface-card cash-status-card ${latest && Number(latest.discrepancy_amount) !== 0 ? "has-discrepancy" : ""}`}><div className="cash-status-icon"><Icon name="wallet" size={22}/></div><div className="cash-status-main"><span>{t(language, latest && Number(latest.discrepancy_amount) !== 0 ? "cashMismatchAlert" : "cashClosingTitle")}</span><strong>{latest ? money(latest.discrepancy_amount) : money(dashboard.cash_discrepancy?.net_amount)}</strong><small>{latest ? `${latest.closing_date} · ${t(language, latest.status)}` : (language === "en" ? "No closing submitted today" : language === "ur" ? "آج بندش جمع نہیں ہوئی" : "اڄ بندش جمع ناهي ٿي")}</small>{latest && Number(latest.discrepancy_amount) !== 0 && <div className="closing-figure-list"><span>{t(language, "cashExpected")}: {money(latest.expected_cash)}</span><span>{t(language, "cashActual")}: {money(latest.actual_cash)}</span></div>}</div><label className="closing-checkbox"><input type="checkbox" checked={closingOpen} onChange={() => setClosingOpen(true)}/><span>{t(language, "startClosing")}</span></label></article>
    </section>

    {cashNotice && <div className="form-message success-message">{cashNotice}</div>}
    {role === "staff" && <div className="owner-warning"><Icon name="shield" size={17}/><span>{t(language, "ownerOnlyNotice")}</span></div>}
    {closingActionError && <div className="form-message">{closingActionError}</div>}
    <section className="surface-card daily-close-card"><div className="daily-close-icon"><Icon name="calendar" size={19}/></div><div className="daily-close-copy"><div className="card-eyebrow">{language === "en" ? "CASH CONTROL" : language === "ur" ? "نقد کنٹرول" : "نقد ڪنٽرول"}</div><h3>{t(language, "cashClosingTitle")}</h3><p>{t(language, "cashClosingText")}</p></div><div className="daily-close-actions">{latest && <span className={`status-tag ${latest.status}`}><i/>{t(language, latest.status)}</span>}<button className="button button-secondary" onClick={() => setShowClosings((show) => !show)}>{language === "en" ? "History" : language === "ur" ? "تاریخ" : "تاريخ"}</button><button className="button button-primary" onClick={() => { setCashNotice(""); setClosingOpen(true); }}><Icon name="plus" size={16}/>{t(language, "startClosing")}</button></div></section>
    {showClosings && <section className="surface-card closing-history-card">{cashClosings.length ? cashClosings.map((closing) => <div className="closing-history-row" key={closing.id}><div><strong>{closing.closing_date}</strong><small>{t(language, "cashExpected")}: {money(closing.expected_cash)} · {t(language, "cashActual")}: {money(closing.actual_cash)}</small></div><strong className={Number(closing.discrepancy_amount) === 0 ? "clear-amount" : "due-amount"}>{money(closing.discrepancy_amount)}</strong><span className={`status-tag ${closing.status}`}><i/>{t(language, closing.status)}</span>{role === "owner" && closing.status !== "approved" && <button className="alert-action approve-action" disabled={approvingClosingId === String(closing.id)} onClick={() => approveClosing(closing.id)}>{approvingClosingId === String(closing.id) ? "…" : t(language, "approveCash")}</button>}</div>) : <div className="empty-state">{language === "en" ? "No closing records yet." : language === "ur" ? "ابھی کوئی بندش ریکارڈ نہیں۔" : "اڃا بندش جو رڪارڊ ناهي."}</div>}</section>}

    <section className="surface-card audit-card"><div className="card-heading audit-heading"><div><div className="card-eyebrow">{language === "en" ? "OWNER & STAFF ACTIVITY" : language === "ur" ? "مالک اور عملے کی سرگرمی" : "مالڪ ۽ عملي جون سرگرميون"}</div><h3>{t(language, "auditTrail")}</h3></div><span className="live-log-label"><i/>{language === "en" ? "LIVE LOG" : language === "ur" ? "براہ راست ریکارڈ" : "تازو رڪارڊ"}</span></div>
      {actionNotice && <div className="form-message success-message">{actionNotice}</div>}{actionError && <div className="form-message">{actionError}</div>}
      {visibleLogs.length ? <div className="audit-list">{visibleLogs.map((log) => {
        const labelKey = log.action_type === "RATE_OVERRIDDEN" ? "rateOverride" : log.action_type === "PRODUCT_RATE_CONFIGURED" ? "rateConfigured" : log.action_type === "DISCOUNT_APPLIED" ? "discountApplied" : log.action_type === "CASH_DISCREPANCY" ? "cashDiscrepancy" : log.action_type === "OWNER_PIN_FAILED" ? "ownerPinFailed" : log.action_type === "OWNER_PIN_CHANGED" ? "pinChanged" : log.action_type === "BILL_VOIDED" ? "billVoided" : log.action_type === "BILL_CREATED" ? "billCreated" : log.action_type === "ALERT_APPROVED" ? "approveAlert" : log.action_type === "STAFF_INQUIRY_SENT" ? "askStaff" : log.action_type === "STAFF_RATE_CHANGE_BLOCKED" ? "blockedRateAttempt" : log.action_type === "STAFF_DISCOUNT_BLOCKED" ? "blockedDiscountAttempt" : null;
        const severity = ["CASH_DISCREPANCY", "OWNER_PIN_FAILED", "BILL_VOIDED"].includes(log.action_type) ? "high" : ["RATE_OVERRIDDEN", "STAFF_RATE_CHANGE_BLOCKED", "DISCOUNT_APPLIED", "STAFF_DISCOUNT_BLOCKED", "STOCK_SHORTFALL"].includes(log.action_type) ? "review" : "info";
        const state = alertStates.get(String(log.id));
        const actionable = !log.action_type?.startsWith("ALERT_") && !log.action_type?.startsWith("STAFF_INQUIRY_");
        return <article className={`audit-row ${log.action_type === "CASH_DISCREPANCY" ? "money-mismatch" : ""}`} key={log.id}>
          <span className={`audit-event-icon ${toneFor(log.action_type)}`}><Icon name={iconFor(log.action_type)} size={18}/></span>
          <div className="audit-event-copy"><div><strong>{labelKey ? t(language, labelKey) : log.action_type?.replaceAll("_", " ")}</strong><span className={`alert-severity ${severity}`}>{t(language, severity === "high" ? "alertHigh" : severity === "review" ? "alertReview" : "alertInfo")}</span><span className={`audit-role ${log.actor_role}`}>{t(language, log.actor_role || "staff")}</span></div>
            <p>{log.summary}</p>{log.action_type === "CASH_DISCREPANCY" && <div className="cash-audit-figures"><span>{t(language, "cashExpected")} <strong>{money(log.new_data?.expected_cash)}</strong></span><span>{t(language, "cashActual")} <strong>{money(log.new_data?.actual_cash)}</strong></span><span>{t(language, "cashDifference")} <strong>{money(log.new_data?.discrepancy_amount)}</strong></span></div>}<small>{new Date(log.created_at).toLocaleString(language === "en" ? "en-PK" : language === "ur" ? "ur-PK" : "sd-PK", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</small>
            {state && <span className={`alert-state-pill ${state.status}`}>{state.status === "approved" ? t(language, "approved") : t(language, "inquirySent")}</span>}
            {role === "owner" && actionable && <div className="alert-action-row">
              <button className="alert-action approve-action" disabled={busyAction === `${log.id}:approve` || state?.status === "approved"} onClick={() => performAlertAction(log.id, "approve")}>{busyAction === `${log.id}:approve` ? "…" : <><Icon name="check" size={13}/>{t(language, "approveAlert")}</>}</button>
              <button className="alert-action ask-action" disabled={busyAction === `${log.id}:ask-staff`} onClick={() => { setInquiryId(String(log.id)); setQuestion(""); setActionError(""); }}>{t(language, "askStaff")}</button>
              {inquiryId === String(log.id) && <div className="inquiry-editor"><label>{t(language, "question")}<textarea rows="2" value={question} onChange={(event) => setQuestion(event.target.value)}/></label><button className="button button-primary" disabled={!question.trim() || busyAction === `${log.id}:ask-staff`} onClick={() => performAlertAction(log.id, "ask-staff", question.trim())}>{busyAction === `${log.id}:ask-staff` ? "…" : t(language, "sendInquiry")}</button></div>}
            </div>}
          </div><button className="icon-button audit-more" aria-label="More details"><Icon name="dots" size={18}/></button>
        </article>;
      })}</div> : <div className="audit-empty"><span><Icon name="shield" size={22}/></span><strong>{t(language, "emptyAlerts")}</strong><p>{language === "en" ? "New overrides, discounts, and closing checks will appear here." : language === "ur" ? "نئی تبدیلیاں، رعایت اور بندش کی جانچ یہاں نظر آئے گی۔" : "نئين تبديليون، رعايت ۽ بندش جي جاچ هتي ڏسڻ ۾ ايندي."}</p></div>}
    </section>
    {closingOpen && <CashClosingModal expectedCash={dashboard.cash_collected} language={language} onClose={() => setClosingOpen(false)} onSave={async (payload) => { const closing = await submitCashClosing(payload); setCashNotice(t(language, "cashSaved")); return closing; }}/>}
  </div>;
}
