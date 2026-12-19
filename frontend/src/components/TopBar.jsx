import Icon from "./Icon.jsx";
import { useApp } from "../context/AppContext.jsx";
import { t } from "../i18n.js";

export default function TopBar() {
  const { activeRoute, language, setLanguage, apiOnline, setActiveRoute, setMobileMenuOpen, auditLogs, role, requestOwnerPin, lockToStaff } = useApp();
  const title = t(language, activeRoute === "pos" ? "newBillTab" : activeRoute);
  const formattedDate = new Intl.DateTimeFormat(language === "sd" ? "sd-PK" : language === "ur" ? "ur-PK" : "en-PK", { weekday: "short", day: "numeric", month: "short" }).format(new Date());

  return <header className={`topbar ${activeRoute === "pos" ? "billing-topbar" : ""}`}>
    <div className="topbar-heading">
      <button className="icon-button mobile-menu-button" aria-label="Open navigation" onClick={() => setMobileMenuOpen(true)}><Icon name="menu"/></button>
      <div><div className="eyebrow">KAMBER TRADERS <span className="eyebrow-dot"/> {formattedDate}</div><h1>{title}</h1></div>
    </div>
    <div className="topbar-actions">
      <div className={`connection-pill ${apiOnline ? "connected" : "local"}`} aria-label={apiOnline ? t(language, "online") : t(language, "localMode")} title={apiOnline ? t(language, "online") : t(language, "localMode")}><span/>{apiOnline ? t(language, "online") : t(language, "localMode")}</div>
      <button type="button" className={`active-role-pill ${role}`} aria-label={`${t(language, "activeRole")}: ${t(language, role === "owner" ? "owner" : "activeStaff")}`} onClick={() => role === "owner" ? lockToStaff() : requestOwnerPin("switch")}><span/>{t(language, role === "owner" ? "owner" : "activeStaff")}</button>
      <div className="language-switch" aria-label="Select language">
        {[{ id: "sd", label: "سنڌي" }, { id: "ur", label: "اردو" }, { id: "en", label: "EN" }].map((item) => <button key={item.id} className={language === item.id ? "selected" : ""} onClick={() => setLanguage(item.id)}>{item.label}</button>)}
      </div>
      {role === "owner" && <button className="icon-button notification-button" aria-label={t(language, "alerts")} onClick={() => setActiveRoute("alerts")}><Icon name="bell" size={19}/><span className="notification-dot"/>{auditLogs.length > 0 && <i>{Math.min(auditLogs.length, 9)}</i>}</button>}
      <div className="topbar-avatar">ڪ</div>
    </div>
  </header>;
}
