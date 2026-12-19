import Icon from "./Icon.jsx";
import { useApp } from "../context/AppContext.jsx";
import { t } from "../i18n.js";
import { STOCK_ENABLED } from "../config/constants.js";

const tabs = [
  { id: "dashboard", icon: "home", key: "homeTab" },
  { id: "pos", icon: "receipt", key: "newBillTab" },
  { id: "stock", icon: "box", key: "stock" },
  { id: "alerts", icon: "bell", key: "alerts" },
];

export default function BottomNav() {
  const { activeRoute, setActiveRoute, language, role, mobileMenuOpen } = useApp();
  const visibleTabs = tabs.filter((tab) => (tab.id !== "stock" || STOCK_ENABLED) && (tab.id !== "alerts" || role === "owner"));

  return <nav className={`mobile-bottom-nav tabs-${visibleTabs.length} ${mobileMenuOpen ? "drawer-open" : ""}`} aria-label={language === "en" ? "Primary navigation" : language === "ur" ? "مرکزی نیویگیشن" : "مکيه رستو"}>
    {visibleTabs.map((tab) => <button key={tab.id} type="button" className={`mobile-bottom-tab ${activeRoute === tab.id ? "active" : ""}`} aria-current={activeRoute === tab.id ? "page" : undefined} onClick={() => setActiveRoute(tab.id)}>
      <Icon name={tab.icon} size={21}/><span>{t(language, tab.key)}</span>
    </button>)}
  </nav>;
}
