import Icon from "./Icon.jsx";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useApp } from "../context/AppContext.jsx";
import { t } from "../i18n.js";
import { STOCK_ENABLED } from "../config/constants.js";

const navItems = [
  { id: "dashboard", icon: "grid", key: "dashboard" },
  { id: "pos", icon: "receipt", key: "newBill" },
  { id: "stock", icon: "box", key: "stock" },
  { id: "reports", icon: "chart", key: "reports" },
  { id: "alerts", icon: "bell", key: "alerts" },
];

export default function Sidebar() {
  const { activeRoute, setActiveRoute, language, role, requestOwnerPin, lockToStaff, openPinChange, mobileMenuOpen, setMobileMenuOpen } = useApp();
  const choose = (route) => { setActiveRoute(route); setMobileMenuOpen(false); };

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement;
    document.body.style.overflow = "hidden";
    document.querySelector(".mobile-drawer .drawer-close")?.focus();
    const handleKey = (event) => {
      if (document.querySelector(".owner-pin-scrim")) return;
      if (event.key === "Escape") setMobileMenuOpen(false);
      if (event.key === "Tab") {
        const controls = [...document.querySelectorAll(".mobile-drawer button:not(:disabled)")];
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    const handleResize = () => { if (window.matchMedia("(min-width: 681px)").matches) setMobileMenuOpen(false); };
    window.addEventListener("keydown", handleKey);
    window.addEventListener("resize", handleResize);
    handleResize();
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("resize", handleResize);
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [mobileMenuOpen, setMobileMenuOpen]);

  const contents = <>
      <div className="brand-lockup">
        <div className="brand-mark"><Icon name="box" size={22}/></div>
        <div><div className="brand-name">Kamber<span>POS</span></div><div className="brand-caption">{t(language, "workspace")}</div></div>
        <button type="button" className="drawer-close icon-button" aria-label={t(language, "close")} onClick={() => setMobileMenuOpen(false)}><Icon name="close"/></button>
      </div>

      <div className="sidebar-body">
      <div className="sidebar-section-label">{language === "en" ? "WORKSPACE" : "ڪم جو حصو"}</div>
      <nav className="sidebar-nav" aria-label="Main navigation">
        {navItems.filter((item) => (item.id !== "alerts" || role === "owner") && (item.id !== "stock" || STOCK_ENABLED)).map((item) => <button key={item.id} className={`nav-item ${activeRoute === item.id ? "active" : ""}`} onClick={() => choose(item.id)}>
          <Icon name={item.icon}/><span>{t(language, item.key)}</span>
          {item.id === "alerts" && <i className="nav-dot" aria-label="Unread alerts"/>}
        </button>)}
      </nav>

      <div className="sidebar-spacer" />
      <div className="sidebar-footnote"><span className="footnote-icon"><Icon name="shield" size={17}/></span><span>{language === "en" ? "Every bill is recorded" : language === "ur" ? "ہر بل ریکارڈ ہوتا ہے" : "هر بل جو رڪارڊ محفوظ آهي"}</span></div>
      <div className="role-switcher">
        <div className="role-label"><span>{t(language, "activeRole")}</span><span className="role-status"/>{t(language, role === "owner" ? "owner" : "activeStaff")}</div>
        <div className="role-segment">
          <button className={role === "owner" ? "selected" : ""} onClick={() => { if (role !== "owner") requestOwnerPin("switch"); }}><span className="role-avatar owner-avatar">م</span>{t(language, "owner")}</button>
          <button className={role === "staff" ? "selected" : ""} onClick={lockToStaff}><span className="role-avatar">ش</span>{t(language, "staff")}</button>
        </div>
        <div className="role-hint">{language === "en" ? "Switch role to preview permissions" : language === "ur" ? "اجازتیں دیکھنے کے لیے کردار بدلیں" : "اجازتن ڏسڻ لاءِ ڪردار بدلايو"}</div>
        {role === "owner" && <div className="owner-lock-actions"><button onClick={openPinChange}>{t(language, "changePin")}</button><button onClick={lockToStaff}>{t(language, "lockToStaff")}</button></div>}
      </div>
      <div className="sidebar-user"><div className="user-avatar">{role === "owner" ? "ڪ" : "م"}</div><div className="user-meta"><strong>{role === "owner" ? "Owner" : "Staff"}</strong><span>{t(language, role)}</span></div><button className="icon-button sidebar-more" aria-label="More"><Icon name="dots"/></button></div>
      </div>
  </>;

  return <>
    <aside className="sidebar desktop-sidebar">{contents}</aside>
    {mobileMenuOpen && createPortal(<>
      <div className="drawer-backdrop" onClick={() => setMobileMenuOpen(false)} />
      <aside className="sidebar mobile-drawer" role="dialog" aria-modal="true" aria-label={t(language, "workspace")}>{contents}</aside>
    </>, document.body)}
  </>;
}
