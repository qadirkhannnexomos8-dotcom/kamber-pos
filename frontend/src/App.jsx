import { useApp } from "./context/AppContext.jsx";
import Sidebar from "./components/Sidebar.jsx";
import TopBar from "./components/TopBar.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import NewBillPOS from "./pages/NewBillPOS.jsx";
import Reports from "./pages/Reports.jsx";
import Alerts from "./pages/Alerts.jsx";
import Stock from "./pages/Stock.jsx";
import Icon from "./components/Icon.jsx";
import OwnerPinModal from "./components/OwnerPinModal.jsx";
import { t } from "./i18n.js";
import { STOCK_ENABLED } from "./config/constants.js";
import BottomNav from "./components/BottomNav.jsx";

export default function App() {
  const { activeRoute, language, loading, refreshing, loadError, refresh, role, ownerPinDialog, submitOwnerPinDialog, closeOwnerPinDialog } = useApp();
  return <><div className="app-shell"><Sidebar/><main className={`main-panel ${activeRoute === "pos" ? "new-bill-view" : ""}`}><TopBar/>{(loading || refreshing || loadError) && <div className={`data-status-banner ${loadError ? "has-error" : ""}`}>
    <span className="data-status-icon">{loadError ? <Icon name="shield" size={15}/> : <span className="button-spinner dark-spinner"/>}</span>
    <span>{loading ? t(language, "loadingData") : loadError === "offline" ? t(language, "offline") : loadError ? t(language, "backendError") : t(language, "refreshingData")}</span>
    {loadError && <button onClick={() => refresh(role)}>{t(language, "refresh")}</button>}
  </div>}<div className="page-content">
    {activeRoute === "dashboard" && <Dashboard/>}
    {activeRoute === "pos" && <NewBillPOS/>}
    {STOCK_ENABLED && activeRoute === "stock" && <Stock/>}
    {activeRoute === "reports" && <Reports/>}
    {activeRoute === "alerts" && role === "owner" && <Alerts/>}
  </div></main></div><BottomNav/><OwnerPinModal dialog={ownerPinDialog} language={language} onSubmit={submitOwnerPinDialog} onClose={closeOwnerPinDialog}/></>;
}
