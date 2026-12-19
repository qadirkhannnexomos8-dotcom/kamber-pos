import { useState } from "react";
import Icon from "../components/Icon.jsx";
import { useApp } from "../context/AppContext.jsx";
import { t } from "../i18n.js";

const money = (value) => `Rs ${Number(value || 0).toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function Stock() {
  const { products, language, role, configureProductRate } = useApp();
  const [drafts, setDrafts] = useState({});
  const [savingId, setSavingId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const valuesFor = (product) => drafts[product.id] ?? { rate: String(product.owner_locked_rate ?? 0), locked: Boolean(product.is_rate_locked) };
  const saveRate = async (product) => {
    const draft = valuesFor(product);
    setMessage(""); setError(""); setSavingId(String(product.id));
    try {
      await configureProductRate(product.id, { owner_locked_rate: Number(draft.rate), is_rate_locked: draft.locked });
      setDrafts((current) => { const next = { ...current }; delete next[product.id]; return next; });
      setMessage(t(language, "rateSaved"));
    } catch (saveError) { setError(saveError.message || t(language, "backendError")); }
    finally { setSavingId(""); }
  };
  const title = t(language, "stock");
  return <div className="page-stack">
    <section className="page-intro-row"><div><div className="section-kicker"><span className="live-dot"/>{language === "en" ? "PRODUCT REFERENCE" : language === "ur" ? "مصنوعات کا ذخیرہ" : "سامان جو اسٽاڪ"}</div><h2>{title}</h2><p>{language === "en" ? "Current yard quantity and owner rate guide." : language === "ur" ? "موجودہ گودام مقدار اور مالک کے مقررہ نرخ۔" : "موجوده گودام مقدار ۽ مالڪ جا اگهه."}</p></div></section>
    <section className="surface-card report-table-card stock-table-card"><div className="card-heading"><div><div className="card-eyebrow">{language === "en" ? "REFERENCE PRODUCTS" : language === "ur" ? "مصنوعات" : "سامان"}</div><h3>{title}</h3></div><span className="form-icon"><Icon name="box" size={19}/></span></div>
      {message && <div className="form-message success-message">{message}</div>}{error && <div className="form-message">{error}</div>}{role === "staff" && <div className="owner-warning"><Icon name="shield" size={16}/>{t(language, "ratesOwnerOnly")}</div>}
      {products.length ? <div className="table-scroll"><table className="ledger-table stock-table"><thead><tr><th>{language === "en" ? "Product" : language === "ur" ? "سامان" : "سامان"}</th><th>{language === "en" ? "Unit" : language === "ur" ? "یونٹ" : "يونٽ"}</th><th>{language === "en" ? "Owner rate" : language === "ur" ? "مالک کا نرخ" : "مالڪ جو اگهه"}</th><th>{language === "en" ? "Rate lock" : language === "ur" ? "نرخ کی پابندی" : "اگهه جو تالو"}</th><th>{language === "en" ? "In stock" : language === "ur" ? "اسٹاک میں" : "اسٽاڪ ۾"}</th><th>{language === "en" ? "Low stock at" : language === "ur" ? "کم اسٹاک حد" : "گهٽ اسٽاڪ حد"}</th>{role === "owner" && <th/>}</tr></thead><tbody>{products.map((product) => { const draft = valuesFor(product); return <tr key={product.id}><td><strong>{product.name_en}</strong></td><td>{product.default_unit}</td><td>{role === "owner" ? <label className="stock-rate-editor"><span>Rs</span><input type="number" min="0" step="0.01" value={draft.rate} onChange={(event) => setDrafts((current) => ({ ...current, [product.id]: { ...draft, rate: event.target.value } }))}/></label> : money(product.owner_locked_rate)}</td><td>{role === "owner" ? <label className="stock-lock-toggle"><input type="checkbox" checked={draft.locked} onChange={(event) => setDrafts((current) => ({ ...current, [product.id]: { ...draft, locked: event.target.checked } }))}/><span>{draft.locked ? t(language, "lockRate") : t(language, "unlockRate")}</span></label> : (product.is_rate_locked ? t(language, "lockRate") : t(language, "unlockRate"))}</td><td><span className={Number(product.stock_qty) <= Number(product.low_stock_threshold) ? "stock-low" : ""}>{Number(product.stock_qty).toLocaleString("en-PK", { maximumFractionDigits: 2 })}</span></td><td>{Number(product.low_stock_threshold).toLocaleString("en-PK", { maximumFractionDigits: 2 })}</td>{role === "owner" && <td><button className="button button-secondary stock-save-button" disabled={savingId === String(product.id)} onClick={() => saveRate(product)}>{savingId === String(product.id) ? "…" : t(language, "saveRate")}</button></td>}</tr>; })}</tbody></table></div> : <p className="empty-ledger">{language === "en" ? "No active products." : language === "ur" ? "کوئی فعال مصنوعات نہیں۔" : "ڪو فعال سامان ناهي."}</p>}
    </section>
  </div>;
}
