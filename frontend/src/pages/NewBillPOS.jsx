import { useMemo, useState } from "react";
import Icon from "../components/Icon.jsx";
import ReceiptModal from "../components/ReceiptModal.jsx";
import { useApp } from "../context/AppContext.jsx";
import { t } from "../i18n.js";

const money = (value) => `Rs ${Number(value || 0).toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const emptyItem = () => ({ key: `${Date.now()}-${Math.random()}`, product_name: "", unit_label: "", quantity: "", unit_rate: "", reference_rate: "" });

export default function NewBillPOS() {
  const { customers, products, language, role, submitBill, apiOnline, requestOwnerPin } = useApp();
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [slipNumber, setSlipNumber] = useState("");
  const [items, setItems] = useState([emptyItem()]);
  const [discount, setDiscount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [paidNow, setPaidNow] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [receiptBill, setReceiptBill] = useState(null);
  const [receiptCustomer, setReceiptCustomer] = useState(null);

  const cleanItems = items.map((item) => ({
    ...item, quantity: Number(item.quantity || 0), unit_rate: Number(item.unit_rate || 0),
    reference_rate: item.reference_rate === "" ? null : Number(item.reference_rate),
  }));
  const subtotal = useMemo(() => items.reduce((sum, item) => { const quantity = Number(item.quantity); const unitRate = Number(item.unit_rate); return sum + (quantity > 0 && unitRate >= 0 ? Math.round((quantity * unitRate + Number.EPSILON) * 100) / 100 : 0); }, 0), [items]);
  const discountAmount = Number(discount || 0);
  const total = Math.max(0, subtotal - (Number.isFinite(discountAmount) ? discountAmount : 0));
  const belowReference = cleanItems.some((item) => item.reference_rate != null && item.unit_rate < item.reference_rate);
  const needsOwner = discountAmount > 0 || belowReference;
  const hasLockedStaffRate = items.some((row) => {
    const product = products.find((item) => item.name_en?.toLocaleLowerCase() === row.product_name.trim().toLocaleLowerCase());
    return product?.is_rate_locked && Number(product.owner_locked_rate) > 0;
  });
  const creditPaid = Number(paidNow || 0);
  const canSubmit = customerName.trim() && items.length > 0 && items.every((raw, index) => raw.product_name.trim() && raw.unit_label.trim() && raw.quantity !== "" && raw.unit_rate !== "" && cleanItems[index].quantity > 0 && cleanItems[index].unit_rate >= 0 && Number.isFinite(cleanItems[index].quantity) && Number.isFinite(cleanItems[index].unit_rate) && (raw.reference_rate === "" || (Number.isFinite(cleanItems[index].reference_rate) && cleanItems[index].reference_rate >= 0))) && Number.isFinite(discountAmount) && discountAmount >= 0 && discountAmount <= subtotal && (paymentMethod !== "credit" || (Number.isFinite(creditPaid) && creditPaid >= 0 && creditPaid <= total)) && !saving;

  const updateItem = (key, field, value) => setItems((rows) => rows.map((row) => {
    if (row.key !== key) return row;
    const next = { ...row, [field]: value };
    if (field === "product_name") {
      const known = products.find((product) => product.name_en?.toLocaleLowerCase() === value.trim().toLocaleLowerCase() || product.name_en?.toLocaleLowerCase().replace(/ \(configurable\)$/, "") === value.trim().toLocaleLowerCase());
      if (known) return { ...next, unit_label: row.unit_label || known.default_unit || "", unit_rate: row.unit_rate || (Number(known.owner_locked_rate) > 0 ? String(known.owner_locked_rate) : ""), reference_rate: known.is_rate_locked && Number(known.owner_locked_rate) > 0 ? String(known.owner_locked_rate) : "" };
      if (products.some((product) => product.name_en?.toLocaleLowerCase() === row.product_name.trim().toLocaleLowerCase())) return { ...next, reference_rate: "" };
    }
    return next;
  }));

  const submit = async (event) => {
    event.preventDefault();
    setMessage("");
    if (!canSubmit) {
      setMessage(!customerName.trim() || items.some((row) => !row.product_name.trim() || !row.unit_label.trim() || !row.quantity || row.unit_rate === "") ? t(language, "requiredFields") : t(language, "invalidAmounts"));
      return;
    }
    const selectedCustomer = customers.find((customer) => customer.shop_name === customerName.trim());
    const validItems = cleanItems.filter((item) => item.product_name.trim() && item.unit_label.trim() && item.quantity > 0).map((item) => ({
      product_name: item.product_name.trim(), unit_label: item.unit_label.trim(), quantity: item.quantity,
      unit_rate: item.unit_rate, ...(item.reference_rate == null ? {} : { reference_rate: item.reference_rate }),
    }));
    const payload = {
      ...(selectedCustomer ? { customer_id: selectedCustomer.id } : { customer_name: customerName.trim(), phone: phone.trim() }),
      vehicle_number: vehicleNumber.trim(), weighbridge_slip_no: slipNumber.trim(),
      payment_method: paymentMethod, discount_amount: discountAmount,
      ...(paymentMethod === "credit" ? { paid_amount: Number(paidNow || 0) } : {}),
      items: validItems,
    };
    setSaving(true);
    try {
      const needsOwnerPin = role === "owner" && (discountAmount > 0 || cleanItems.some((item) => item.reference_rate != null && item.unit_rate !== item.reference_rate));
      const ownerPinToken = needsOwnerPin ? await requestOwnerPin("action") : "";
      if (needsOwnerPin && !ownerPinToken) return;
      const bill = await submitBill(payload, ownerPinToken);
      setReceiptBill(bill);
      setReceiptCustomer({ shop_name: selectedCustomer?.shop_name ?? customerName.trim(), phone: selectedCustomer?.phone ?? phone.trim() });
      setMessage(String(bill.id).startsWith("local-") ? "savedLocal" : "billSaved");
      setCustomerName(""); setPhone(""); setVehicleNumber(""); setSlipNumber("");
      setItems([emptyItem()]); setDiscount(""); setPaymentMethod("cash"); setPaidNow("");
    } catch (error) {
      setMessage(error.status === 403 ? t(language, "ownerRequired") : error.message || t(language, "requiredFields"));
    } finally {
      setSaving(false);
    }
  };

  return <div className="page-stack pos-page">
    <section className="page-intro-row pos-intro"><div><div className="section-kicker"><span className="live-dot"/>{language === "en" ? "POINT OF SALE" : language === "ur" ? "نیا لین دین" : "نئون وڪرو"}</div><h2>{t(language, "posTitle")}</h2><p>{t(language, "posSub")}</p></div><div className="pos-step"><span>01</span><div><b>{language === "en" ? "New sale" : language === "ur" ? "نئی فروخت" : "نئون وڪرو"}</b><small>{language === "en" ? "Draft bill" : language === "ur" ? "بل جو مسودو" : "بل جو مسودو"}</small></div></div></section>

    <div className={`pos-role-badge ${role}`}>{t(language, "activeRole")}: {t(language, role === "owner" ? "owner" : "activeStaff")}</div>
    <form className="pos-layout" onSubmit={submit}>
      <div className="pos-main-column">
        <section className="surface-card customer-form-card">
          <div className="form-section-heading"><span className="form-icon"><Icon name="users" size={19}/></span><div><h3>{t(language, "customerLabel")}</h3><p>{language === "en" ? "Choose an existing shop or enter a new customer." : language === "ur" ? "موجودہ دکان منتخب کریں یا نیا نام درج کریں۔" : "موجوده دڪان چونڊيو يا نئون نالو داخل ڪريو."}</p></div><span className="section-count">01</span></div>
          <div className="form-grid form-grid-customer">
            <label className="field-group wide-field"><span>{t(language, "customerName")} <i>*</i></span><input list="customer-options" value={customerName} onChange={(event) => { setCustomerName(event.target.value); const found = customers.find((customer) => customer.shop_name === event.target.value); if (found) setPhone(found.phone ?? ""); }} placeholder={t(language, "chooseCustomer")} required/><datalist id="customer-options">{customers.map((customer) => <option key={customer.id} value={customer.shop_name}/>)}</datalist></label>
            <label className="field-group"><span>{t(language, "phone")}</span><input className="code-input" dir="ltr" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="03XX XXXXXXX"/></label>
            <div className="bill-reference-fields">
            <label className="field-group"><span>{t(language, "vehicle")}</span><div className="field-with-icon"><Icon name="truck" size={17}/><input className="code-input" dir="ltr" value={vehicleNumber} onChange={(event) => setVehicleNumber(event.target.value)} placeholder={language === "en" ? "Enter vehicle number" : language === "ur" ? "گاڑی نمبر درج کریں" : "گاڏي نمبر داخل ڪريو"}/></div></label>
            <label className="field-group"><span>{t(language, "slip")}</span><div className="field-with-icon"><Icon name="receipt" size={17}/><input className="code-input" dir="ltr" value={slipNumber} onChange={(event) => setSlipNumber(event.target.value)} placeholder={language === "en" ? "Enter weighbridge slip" : language === "ur" ? "وزن پرچی نمبر درج کریں" : "وزن پرچي نمبر داخل ڪريو"}/></div></label>
            </div>
          </div>
        </section>

        <section className="surface-card items-card">
          <div className="form-section-heading"><span className="form-icon"><Icon name="box" size={19}/></span><div><h3>{language === "en" ? "Bill items" : language === "ur" ? "بل کا سامان" : "بل جو سامان"}</h3><p>{language === "en" ? "Type items directly. The catalog is only a reference." : language === "ur" ? "سامان براہ راست درج کریں؛ فہرست صرف رہنمائی ہے۔" : "سامان سڌو لکو؛ فهرست رڳو رهنمائي آهي."}</p></div><span className="items-count">{String(items.length).padStart(2, "0")} {language === "en" ? "ITEMS" : language === "ur" ? "آئٹم" : "آئٽم"}</span></div>
          <datalist id="product-options">{products.map((product) => <option key={product.id} value={product.name_en}/>)}</datalist>
          <div className="item-list">
            {items.map((row, index) => {
              const knownProduct = products.find((product) => product.name_en?.toLocaleLowerCase() === row.product_name.trim().toLocaleLowerCase());
              const refValue = row.reference_rate === "" ? null : Number(row.reference_rate);
              const isMatched = refValue != null && Number(row.unit_rate) === refValue;
              const isBelow = refValue != null && Number(row.unit_rate) < refValue;
              const lineTotal = Number(row.quantity || 0) * Number(row.unit_rate || 0);
              return <div className="bill-item-row" key={row.key}>
                <div className="item-row-top"><span className="item-index">{String(index + 1).padStart(2, "0")}</span><div className="item-name-control"><label>{t(language, "item")}</label><input required list="product-options" value={row.product_name} onChange={(event) => updateItem(row.key, "product_name", event.target.value)} placeholder={language === "en" ? "e.g. Cement, Steel" : language === "ur" ? "مثلاً سیمنٹ، سریا" : "مثلاً سيمينٽ، سريو"}/></div><div className="item-unit-control"><label>{t(language, "unit")}</label><input required value={row.unit_label} onChange={(event) => updateItem(row.key, "unit_label", event.target.value)} placeholder="bags / tons / cft"/></div><button type="button" className="icon-button remove-row" aria-label={t(language, "remove")} onClick={() => setItems((rows) => rows.filter((item) => item.key !== row.key))}><Icon name="close" size={17}/></button></div>
                <div className="item-row-bottom"><div className="item-index-spacer"/><label className="compact-field"><span>{t(language, "quantity")}</span><input type="number" min="0" step="0.01" value={row.quantity} onChange={(event) => updateItem(row.key, "quantity", event.target.value)} placeholder="0.00"/></label><label className="compact-field rate-field"><span>{t(language, "unitRate")}</span><div className="money-input"><b>Rs</b><input type="number" step="0.01" value={row.unit_rate} onChange={(event) => updateItem(row.key, "unit_rate", event.target.value)} placeholder="0.00" disabled={role === "staff" && knownProduct?.is_rate_locked && Number(knownProduct.owner_locked_rate) > 0} min={role === "staff" && knownProduct?.is_rate_locked ? Number(knownProduct.owner_locked_rate) : 0}/></div></label><label className="compact-field ref-field"><span>{t(language, "rateCheck")}</span><div className="money-input reference-input"><b>Rs</b><input type="number" min="0" step="0.01" value={row.reference_rate} onChange={(event) => updateItem(row.key, "reference_rate", event.target.value)} placeholder="Optional" disabled={role === "staff"}/></div></label><div className="line-total-cell"><span>{t(language, "lineTotal")}</span><strong>{money(lineTotal)}</strong></div></div>
                <div className="item-row-status">{isMatched && knownProduct?.is_rate_locked ? <span className="rate-lock-badge"><Icon name="shield" size={14}/><span className="rate-lock-full">{t(language, "ownerLocked")}</span><span className="rate-lock-short">{t(language, "lockedRateShort")}</span></span> : isBelow ? <span className="rate-warning"><Icon name="shield" size={14}/>{t(language, "belowRateApproval")}</span> : <span className="rate-hint">{language === "en" ? "Direct entry · optional reference" : language === "ur" ? "براہ راست اندراج · حوالہ اختیاری" : "سڌو اندراج · حوالو اختياري"}</span>}</div>
              </div>;
            })}
          </div>
          <button type="button" className="add-item-button" onClick={() => setItems((rows) => [...rows, { key: `${Date.now()}-${Math.random()}`, product_name: "", unit_label: "", quantity: "", unit_rate: "", reference_rate: "" }])}><Icon name="plus" size={17}/>{t(language, "addItem")}</button>
        </section>
      </div>

      <aside className="surface-card summary-card">
        <div className="summary-heading"><div><div className="card-eyebrow">{language === "en" ? "FINAL CHECK" : language === "ur" ? "آخری جانچ" : "آخري جاچ"}</div><h3>{t(language, "summary")}</h3></div><span className="summary-icon"><Icon name="receipt" size={19}/></span></div>
        <div className="summary-lines"><div><span>{t(language, "subtotal")}</span><strong>{money(subtotal)}</strong></div><label className="discount-line"><span>{t(language, "discount")}</span><span className="discount-input"><b>Rs</b><input type="number" min="0" step="0.01" value={discount} onChange={(event) => setDiscount(event.target.value)} placeholder="0.00" disabled={role === "staff"}/></span></label>{role === "staff" && <p className="approval-note"><Icon name="shield" size={14}/>{t(language, "discountStaff")}</p>}{discountAmount > 0 && <p className={`approval-note ${role === "owner" ? "approved-note" : ""}`}><Icon name={role === "owner" ? "check" : "shield"} size={14}/>{role === "owner" ? (language === "en" ? "Owner approval recorded" : language === "ur" ? "مالک کی منظوری ریکارڈ ہوئی" : "مالڪ جي منظوري محفوظ ٿي") : t(language, "discountApproval")}</p>}
          {paymentMethod === "credit" && <label className="discount-line paid-now-line"><span>{t(language, "paidNow")}</span><span className="discount-input"><b>Rs</b><input type="number" min="0" max={total} step="0.01" value={paidNow} onChange={(event) => setPaidNow(event.target.value)} placeholder="0.00"/></span></label>}
        </div>
        <div className="summary-total"><span>{t(language, "total")}</span><strong>{money(total)}</strong></div>
        <div className="payment-selector"><span className="payment-label">{t(language, "payment")}</span><div className="payment-pills">{["cash", "credit", "bank"].map((method) => <button type="button" key={method} className={paymentMethod === method ? `active ${method}` : ""} onClick={() => setPaymentMethod(method)}>{method === "cash" ? "▣" : method === "credit" ? "◷" : "⌑"}<span>{t(language, method)}</span></button>)}</div></div>
        {needsOwner && role !== "owner" && <div className="owner-warning"><Icon name="shield" size={17}/><span>{belowReference ? t(language, "belowRateApproval") : t(language, "discountApproval")}</span></div>}
        {role === "staff" && hasLockedStaffRate && <div className="owner-warning"><Icon name="shield" size={17}/><span>{t(language, "lockedRateStaff")}</span></div>}{message && <div className={`form-message ${message === "savedLocal" || message === "billSaved" ? "success-message" : ""}`}>{message === "savedLocal" || message === "billSaved" ? t(language, message) : message}</div>}
        {!apiOnline && <div className="local-note"><i/>{t(language, "offline")}</div>}
        <button className="button button-primary create-bill-button" type="submit" disabled={!canSubmit}>{saving ? <span className="button-spinner"/> : <Icon name="receipt" size={18}/>}<span>{saving ? (language === "en" ? "Saving bill…" : language === "ur" ? "بل محفوظ ہو رہا ہے…" : "بل محفوظ ٿي رهيو آهي…") : t(language, "createPrint")}</span></button>
        <div className="lock-warning"><Icon name="shield" size={16}/><span>{t(language, "lockWarning")}</span></div>
      </aside>
    </form>
    {receiptBill && <ReceiptModal bill={receiptBill} customer={receiptCustomer} language={language} onClose={() => setReceiptBill(null)}/>}
  </div>;
}
