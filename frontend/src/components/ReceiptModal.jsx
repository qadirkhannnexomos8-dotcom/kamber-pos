import { createPortal } from "react-dom";
import { useLayoutEffect, useRef } from "react";
import JsBarcode from "jsbarcode";
import Icon from "./Icon.jsx";
import { t } from "../i18n.js";

const money = (value) => `Rs ${Number(value || 0).toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const receiptText = {
  sd: { preview: "80mm تھرمل", yard: "هول سيل تعميراتي سامان", location: "جاءِ", paid: "ادا ڪيل", remaining: "باقي رقم", payment: "ادائيگي", total: "ڪل رقم", thanks: "مهرباني!", visit: "ٻيهر اچجو.", invoice: "بل نمبر", date: "تاريخ", qty: "مقدار" },
  ur: { preview: "80mm تھرمل", yard: "تعمیراتی سامان ہول سیل", location: "مقام", paid: "ادا شدہ", remaining: "باقی رقم", payment: "ادائیگی", total: "کل رقم", thanks: "شکریہ!", visit: "دوبارہ تشریف لائیں۔", invoice: "بل نمبر", date: "تاریخ", qty: "مقدار" },
  en: { preview: "80mm Thermal", yard: "Wholesale building materials", location: "Location", paid: "Paid", remaining: "Remaining balance", payment: "Payment", total: "Total", thanks: "Thank you!", visit: "Visit again.", invoice: "Invoice number", date: "Date", qty: "Qty" },
};

function InvoiceBarcode({ value }) {
  const svg = useRef(null);
  const encodable = /^[\x20-\x7e]+$/.test(String(value));
  useLayoutEffect(() => {
    if (!svg.current || !encodable) return;
    const element = svg.current;
    JsBarcode(element, String(value), {
      format: "CODE128", width: 1.5, height: 42, margin: 15,
      displayValue: false, lineColor: "#000000", background: "#ffffff",
    });
    return () => element.replaceChildren();
  }, [value, encodable]);
  return encodable ? <svg ref={svg} className="invoice-barcode" aria-hidden="true"/> : null;
}

export default function ReceiptModal({ bill, customer, language, onClose }) {
  if (!bill) return null;
  const items = bill.items ?? [];
  const customerName = customer?.shop_name || customer?.customer_name || bill.customer_name || "";
  const customerPhone = customer?.phone || bill.customer_phone || "";
  const text = receiptText[language] ?? receiptText.sd;
  const direction = language === "en" ? "ltr" : "rtl";
  const businessPhone = String(import.meta.env.VITE_BUSINESS_PHONE || "").trim();
  const businessLocation = String(import.meta.env.VITE_BUSINESS_LOCATION || "").trim();
  const remaining = Math.max(0, Number(bill.total_amount || 0) - Number(bill.paid_amount || 0));
  const invoiceCode = bill.bill_number || bill.id;
  const createdAt = bill.created_at ? new Date(bill.created_at) : null;
  const validDate = createdAt && !Number.isNaN(createdAt.getTime());
  const date = validDate ? createdAt.toLocaleDateString(language === "en" ? "en-PK" : language === "ur" ? "ur-PK" : "sd-PK", { dateStyle: "medium" }) : "";

  const detail = (label, value, numeric = false) => value ? <div className="thermal-detail">
    <span>{label}</span><bdi dir={numeric ? "ltr" : "auto"} className={numeric ? "receipt-numeric" : ""}>{value}</bdi>
  </div> : null;

  return createPortal(<div className="modal-scrim receipt-scrim" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="receipt-modal" role="dialog" aria-modal="true" aria-labelledby="receipt-title" dir={direction}>
      <div className="modal-title-row no-print"><div><span className="modal-kicker">{language === "en" ? "BILL RECEIPT" : language === "ur" ? "بل کی رسید" : "بل جي رسيد"}</span><h2 id="receipt-title">{t(language, "receipt")}</h2></div><button className="icon-button" onClick={onClose} aria-label={t(language, "close")}><Icon name="close"/></button></div>
      <div className="receipt-preview">
        <span className="receipt-preview-label no-print">{text.preview}</span>
        <article className="receipt-paper" dir={direction}>
          <header className="receipt-brand">
            <div className="receipt-monogram" aria-hidden="true">KT</div>
            <strong dir="ltr">KAMBER TRADERS</strong>
            <span>{text.yard}</span>
            {(businessPhone || businessLocation) && <div className="receipt-business-details">
              {businessPhone && <span>{t(language, "phone")} · <bdi dir="ltr">{businessPhone}</bdi></span>}
              {businessLocation && <span>{text.location} · <bdi>{businessLocation}</bdi></span>}
            </div>}
          </header>

          <div className="receipt-rule"/>
          <div className="thermal-meta">
            {detail(t(language, "billNo"), invoiceCode, true)}
            {detail(text.date, date)}
          </div>
          <div className="thermal-customer">
            {detail(t(language, "customer"), customerName)}
            {detail(t(language, "phone"), customerPhone, true)}
            {detail(t(language, "vehicle"), bill.vehicle_number, true)}
            {detail(t(language, "slip"), bill.weighbridge_slip_no, true)}
          </div>

          <table className="thermal-items">
            <thead><tr><th>{t(language, "item")}</th><th>{text.qty}</th><th>{t(language, "amount")}</th></tr></thead>
            <tbody>{items.map((item, index) => <tr key={item.id ?? index}>
              <td><strong><bdi dir="auto">{item.product_name}</bdi></strong><small>{t(language, "unitRate")}: <bdi dir="ltr">{money(item.unit_rate)}</bdi></small></td>
              <td><bdi dir="auto"><bdi dir="ltr">{Number(item.quantity).toLocaleString("en-PK", { maximumFractionDigits: 2 })}</bdi> {item.unit_label}</bdi></td>
              <td><bdi dir="ltr">{money(item.line_total)}</bdi></td>
            </tr>)}</tbody>
          </table>

          {Number(bill.discount_amount) > 0 && <>
            {detail(language === "en" ? "Subtotal" : language === "ur" ? "ذیلی رقم" : "ذيلي رقم", money(bill.subtotal_amount), true)}
            {detail(t(language, "discount"), money(bill.discount_amount), true)}
          </>}
          <div className="thermal-totals">
            {detail(text.total, money(bill.total_amount), true)}
            {detail(text.paid, money(bill.paid_amount), true)}
          </div>
          <div className="receipt-balance-line"><span>{text.remaining}</span><strong className="receipt-numeric" dir="ltr">{money(remaining)}</strong></div>
          <div className="receipt-payment-row"><span>{text.payment}</span><strong>{t(language, bill.payment_method)}</strong></div>

          <footer className="thermal-footer">
            <div className="receipt-thanks"><strong>{text.thanks}</strong><span>{text.visit}</span></div>
            {invoiceCode && <div className="receipt-barcode-block">
              <InvoiceBarcode value={invoiceCode}/>
              <small>{text.invoice}: <bdi className="receipt-numeric" dir="ltr">{invoiceCode}</bdi></small>
            </div>}
          </footer>
        </article>
      </div>
      <div className="modal-actions no-print"><button className="button button-secondary" onClick={onClose}>{t(language, "close")}</button><button className="button button-primary" onClick={() => window.print()}><Icon name="print" size={17}/>{t(language, "printReceipt")}</button></div>
    </section>
  </div>, document.body);
}
