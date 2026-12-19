import Icon from "../components/Icon.jsx";
import { useApp } from "../context/AppContext.jsx";
import { t } from "../i18n.js";

const productColors = ["sand", "blue", "green", "amber"];
const money = (value) => `Rs ${Number(value || 0).toLocaleString("en-PK", { maximumFractionDigits: 0 })}`;

function KpiCard({ icon, label, value, note, tone, accent }) {
  return <article className={`kpi-card ${tone}`}>
    <div className="kpi-top"><span className="kpi-icon"><Icon name={icon} size={19}/></span><span className={`kpi-accent ${accent}`}>{label}</span></div>
    <div className="kpi-value">{value}</div><div className="kpi-note">{note}</div>
  </article>;
}

export default function Dashboard() {
  const { dashboard, customers, bills, products: referenceProducts, auditLogs, role, language, setActiveRoute } = useApp();
  const reportedProducts = dashboard.product_breakdown ?? [];
  const products = [
    ...referenceProducts.map((product) => {
      const sold = reportedProducts.find((item) => item.product_name?.toLocaleLowerCase() === product.name_en?.toLocaleLowerCase());
      return { product_name: product.name_en, name_ur: product.name_ur, name_sd: product.name_sd, quantity: sold?.quantity ?? 0, sales_amount: sold?.sales_amount ?? 0, remaining_stock: product.stock_qty, unit_label: sold?.unit_label ?? product.default_unit };
    }),
    ...reportedProducts.filter((item) => !referenceProducts.some((product) => product.name_en?.toLocaleLowerCase() === item.product_name?.toLocaleLowerCase())),
  ];
  const maxAmount = Math.max(1, ...products.map((item) => Number(item.sales_amount ?? item.amount ?? 0)));
  const topCustomers = [...customers].sort((a, b) => Number(b.current_balance) - Number(a.current_balance)).slice(0, 4);
  const recentBills = bills.slice(0, 4);
  const cashDiff = Number(dashboard.cash_discrepancy?.net_amount ?? 0);
  const recentAttention = [...auditLogs].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 3);
  const displayProductName = (product) => language === "sd" ? product.name_sd || product.product_name : language === "ur" ? product.name_ur || product.product_name : product.product_name;

  return <div className="page-stack dashboard-page">
    <section className="page-intro-row">
      <div><div className="section-kicker"><span className="live-dot"/>{language === "en" ? "YARD AT A GLANCE" : language === "ur" ? "یارڈ کی جھلک" : "يارڊ جو مختصر جائزو"}</div><h2>{language === "sd" ? "اڄ جو ڪاروبار" : language === "ur" ? "آج کا کاروبار" : "Today's business"}</h2><p>{language === "sd" ? "وڪري، وصولي ۽ گودام جي حالت هڪ نظر ۾." : language === "ur" ? "فروخت، وصولی اور اسٹاک کی حالت ایک نظر میں۔" : "Sales, collections, and yard activity in one view."}</p></div>
      <button className="button button-primary" onClick={() => setActiveRoute("pos")}><Icon name="plus" size={18}/>{t(language, "newTransaction")}</button>
    </section>

    <section className="mobile-dashboard-summary" aria-label={language === "en" ? "Today's summary" : language === "ur" ? "آج کا خلاصہ" : "اڄ جو حساب"}>
      <div className="mobile-summary-top"><span>{t(language, "salesToday")}</span><strong className="mobile-summary-sales" dir="ltr">{money(dashboard.today_sales)}</strong></div>
      <div className="mobile-summary-bottom"><div><span>{t(language, "cashCollected")}</span><b dir="ltr">{money(dashboard.cash_collected)}</b></div><div><span>{t(language, "creditGiven")}</span><b dir="ltr">{money(dashboard.credit_given)}</b></div><span className={`mobile-summary-discrepancy ${cashDiff ? "has-value" : ""}`}>{t(language, "discrepancy")}: <b dir="ltr">{money(Math.abs(cashDiff))}</b></span></div>
    </section>

    <section className="kpi-grid">
      <KpiCard icon="chart" label={t(language, "salesToday")} value={money(dashboard.today_sales)} note={`${dashboard.bill_count ?? recentBills.length} ${language === "en" ? "posted bills today" : language === "ur" ? "آج کے بل" : "اڄ جا بل"}`} tone="kpi-sand" accent="accent-sand"/>
      <KpiCard icon="wallet" label={t(language, "cashCollected")} value={money(dashboard.cash_collected)} note={language === "en" ? "Cash received today" : language === "ur" ? "آج نقد وصول" : "اڄ نقد وصول ٿيو"} tone="kpi-green" accent="accent-green"/>
      <KpiCard icon="users" label={t(language, "creditGiven")} value={money(dashboard.credit_given)} note={language === "en" ? "New credit issued today" : language === "ur" ? "آج دیا گیا ادھار" : "اڄ ڏنل اوڌر"} tone="kpi-blue" accent="accent-blue"/>
      <KpiCard icon="shield" label={t(language, "discrepancy")} value={money(Math.abs(cashDiff))} note={`${dashboard.cash_discrepancy?.count ?? 0} ${language === "en" ? "closing checks need review" : language === "ur" ? "بندش کا جائزہ درکار" : "بندش جي جاچ گهربل"}`} tone="kpi-rose" accent="accent-rose"/>
    </section>

    <section className="dashboard-main-grid">
      <article className="surface-card product-card">
        <div className="card-heading"><div><div className="card-eyebrow">{language === "en" ? "STOCK & MOVEMENT" : language === "ur" ? "اسٹاک اور فروخت" : "اسٽاڪ ۽ وڪرو"}</div><h3>{t(language, "productsToday")}</h3></div><span className="card-heading-icon"><Icon name="box"/></span></div>
        <div className="product-breakdown-scroll"><div className="product-breakdown-inner">
        <div className="product-table-head"><span>{language === "en" ? "MATERIAL" : language === "ur" ? "سامان" : "سامان"}</span><span>{t(language, "soldQuantity")}</span><span>{t(language, "salesAmount")}</span><span>{t(language, "stockLeft")}</span></div>
        <div className="product-list">
          {products.length ? products.map((item) => {
            const color = productColors[products.indexOf(item) % productColors.length];
            const amount = Number(item.sales_amount ?? item.amount ?? 0);
            const stock = item.remaining_stock;
            const unit = item.unit_label ?? "";
            const share = Math.max(4, Math.round((amount / maxAmount) * 100));
            return <div className="product-row" key={item.product_name}>
              <div className="product-name-cell"><span className={`product-dot ${color}`}/><div><strong>{item.product_name}</strong><div className="product-share-track"><i className={`share-${color}`} style={{ width: `${share}%` }}/></div></div></div>
              <div className="product-qty">{Number(item.quantity ?? item.sold_quantity ?? 0).toLocaleString("en-PK", { maximumFractionDigits: 2 })}<small>{unit}</small></div>
              <div className="product-amount">{money(amount)}</div>
              <div className="product-stock">{stock == null ? "—" : <><b>{Number(stock).toLocaleString("en-PK", { maximumFractionDigits: 1 })}</b><small>{unit}</small></>}</div>
            </div>;
          }) : <div className="empty-state">{language === "en" ? "No posted items today yet." : language === "ur" ? "آج ابھی کوئی آئٹم درج نہیں ہوا۔" : "اڄ اڃا ڪو آئٽم داخل نه ٿيو آهي."}</div>}
        </div>
        </div></div>
        <div className="mobile-product-grid">
          {products.length ? products.map((item, index) => {
            const amount = Number(item.sales_amount ?? item.amount ?? 0);
            const stock = item.remaining_stock;
            const unit = item.unit_label ?? "";
            const color = productColors[index % productColors.length];
            return <article className="mobile-product-card" key={`mobile-${item.product_name}`}>
              <div className="mobile-product-name">{displayProductName(item)}</div>
              <div className="mobile-product-stock"><strong>{stock == null ? "—" : Number(stock).toLocaleString("en-PK", { maximumFractionDigits: 2 })}</strong><span>{unit}</span></div>
              <div className="mobile-product-sales"><span>{t(language, "soldQuantity")}: {Number(item.quantity ?? 0).toLocaleString("en-PK", { maximumFractionDigits: 2 })} {unit}</span><b dir="ltr">{money(amount)}</b></div>
              <div className="mobile-product-track"><i className={`share-${color}`} style={{ width: `${Math.max(4, Math.round((amount / maxAmount) * 100))}%` }}/></div>
            </article>;
          }) : <div className="empty-state">{language === "en" ? "No products configured yet." : language === "ur" ? "ابھی کوئی مصنوعات ترتیب نہیں دی گئیں۔" : "اڃا ڪو سامان ترتيب ڏنل ناهي."}</div>}
        </div>
        <div className="product-card-foot"><span><i className="foot-legend-dot"/>{language === "en" ? "Sales share by item" : language === "ur" ? "آئٹم کے لحاظ سے فروخت" : "آئٽم موجب وڪرو"}</span><span>{products.length} {language === "en" ? "materials" : language === "ur" ? "سامان" : "آئٽم"}</span></div>
      </article>

      <article className="surface-card customers-card">
        <div className="card-heading"><div><div className="card-eyebrow">{language === "en" ? "CUSTOMER LEDGER" : language === "ur" ? "گاہک کا کھاتہ" : "گراهڪ جو کاتو"}</div><h3>{t(language, "topCustomers")}</h3></div><button className="text-link" onClick={() => setActiveRoute("reports")}>{t(language, "viewAll")} <Icon name="arrow" size={15}/></button></div>
        <div className="top-customer-list">{topCustomers.length ? topCustomers.map((customer, index) => <div className="top-customer-row" key={customer.id}><span className={`customer-rank rank-${index + 1}`}>{String(index + 1).padStart(2, "0")}</span><span className="customer-initial">{customer.shop_name?.slice(0, 1)}</span><div className="top-customer-name"><strong>{customer.shop_name}</strong><small>{customer.phone || customer.area_or_notes || "—"}</small></div><div className="customer-balance"><small>{t(language, "balance")}</small><strong>{money(customer.current_balance)}</strong></div></div>) : <div className="empty-state">{language === "en" ? "No customers yet." : language === "ur" ? "ابھی کوئی گاہک نہیں۔" : "اڃا ڪو گراهڪ ناهي."}</div>}</div>
        <div className="receivables-footer"><span>{language === "en" ? "Total receivables" : language === "ur" ? "کل بقایا" : "ڪل بقايا"}</span><strong>{money(dashboard.total_receivables)}</strong></div>
      </article>
    </section>

    {role === "owner" && <section className="surface-card mobile-attention-card">
      <div className="card-heading"><div><div className="card-eyebrow">{language === "en" ? "OWNER REVIEW" : language === "ur" ? "مالک کا جائزہ" : "مالڪ جي جاچ"}</div><h3>{language === "en" ? "Attention & alerts" : language === "ur" ? "توجہ اور الرٹس" : "ڌيان ۽ الرٽ"}</h3></div><button className="text-link" onClick={() => setActiveRoute("alerts")}>{t(language, "viewAll")} <Icon name="arrow" size={15}/></button></div>
      {recentAttention.length ? <div className="mobile-attention-list">{recentAttention.map((entry) => <article className="mobile-attention-row" key={entry.id}><span className="attention-indicator"/><div><strong>{entry.action_type?.replaceAll("_", " ")}</strong><p>{entry.summary}</p></div></article>)}</div> : <div className="empty-state">{t(language, "emptyAlerts")}</div>}
    </section>}

    <section className="surface-card recent-card">
      <div className="card-heading"><div><div className="card-eyebrow">{language === "en" ? "LATEST ACTIVITY" : language === "ur" ? "تازہ سرگرمی" : "تازيون سرگرميون"}</div><h3>{t(language, "recentBills")}</h3></div><button className="text-link" onClick={() => setActiveRoute("reports")}>{t(language, "viewAll")} <Icon name="arrow" size={15}/></button></div>
      <div className="table-overflow"><table className="data-table"><thead><tr><th>{t(language, "billNo")}</th><th>{t(language, "customer")}</th><th>{language === "en" ? "TIME" : language === "ur" ? "وقت" : "وقت"}</th><th>{t(language, "payment")}</th><th>{t(language, "amount")}</th><th>{t(language, "status")}</th></tr></thead>
        <tbody>{recentBills.length ? recentBills.map((bill) => { const customer = customers.find((item) => item.id === bill.customer_id); return <tr key={bill.id}><td data-label={t(language, "billNo")}><strong className="bill-number">{bill.bill_number}</strong></td><td data-label={t(language, "customer")}>{customer?.shop_name ?? "—"}</td><td data-label={language === "en" ? "Time" : language === "ur" ? "وقت" : "وقت"}>{new Date(bill.created_at).toLocaleTimeString(language === "en" ? "en-PK" : "ur-PK", { hour: "2-digit", minute: "2-digit" })}</td><td data-label={t(language, "payment")}><span className={`payment-tag ${bill.payment_method}`}>{t(language, bill.payment_method)}</span></td><td data-label={t(language, "amount")} className="table-money">{money(bill.total_amount)}</td><td data-label={t(language, "status")}><span className="status-tag posted"><i/>{language === "en" ? "Posted" : language === "ur" ? "محفوظ" : "محفوظ"}</span></td></tr>; }) : <tr><td colSpan="6" className="empty-state">{t(language, "noBills")}</td></tr>}</tbody></table></div>
    </section>
  </div>;
}
