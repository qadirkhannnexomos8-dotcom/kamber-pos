import { useState, useEffect, useRef } from "react";

import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import PinModal from "./components/PinModal";
import Receipt80mm from "./components/Receipt80mm";
import Dashboard from "./pages/Dashboard";
import PosBilling from "./pages/PosBilling";
import Reports from "./pages/Reports";
import OwnerSettings from "./pages/OwnerSettings";

import { SEED_BILLS } from "./data/seedBills";
import { invoiceNo, stamp } from "./utils/format";
import {
  KEYS,
  DEFAULT_CFG,
  SHOP_SD,
  ALERT_STATUS,
  OFFLINE_TAG,
  load,
  save,
  makeAudit,
  makeAlert,
  buildOwnerMessage,
  sendWhatsApp,
} from "./utils/storageAndAlerts";

const TITLES = {
  dash: "سيلز ڊيشبورڊ",
  pos: "سادو پي او ايس بل",
  reports: "گراهڪ رپورٽون ۽ محفوظ بل",
  receipt: "رسيد جو ڏيک",
  owner: "مالڪ جي سيٽنگ ۽ آڊٽ",
};

export default function App() {
  const [bills, setBills] = useState(() => load(KEYS.bills, SEED_BILLS));
  const [audit, setAudit] = useState(() => load(KEYS.audit, []));
  const [queue, setQueue] = useState(() => load(KEYS.queue, []));
  const [alerts, setAlerts] = useState(() => load(KEYS.alerts, []));
  const [cfg, setCfg] = useState(() => ({ ...DEFAULT_CFG, ...load(KEYS.cfg, {}) }));

  const [page, setPage] = useState("dash");
  const [receipt, setReceipt] = useState(null);
  const [pinAsk, setPinAsk] = useState(null);
  const [online, setOnline] = useState(navigator.onLine);

  // Latest state (event listeners ke andar purani value na milay)
  const latest = useRef({});
  latest.current = { queue, cfg };
  const flushing = useRef(false);

  // Har change localStorage mein save
  useEffect(() => save(KEYS.bills, bills), [bills]);
  useEffect(() => save(KEYS.audit, audit), [audit]);
  useEffect(() => save(KEYS.queue, queue), [queue]);
  useEffect(() => save(KEYS.alerts, alerts), [alerts]);
  useEffect(() => save(KEYS.cfg, cfg), [cfg]);

  const log = (text) => setAudit((a) => [makeAudit(text), ...a]);
  const addAlert = (status, text) =>
    setAlerts((a) => [makeAlert(status, text), ...a].slice(0, 100));

  const sendOwner = async (text) => {
    const result = await sendWhatsApp(latest.current.cfg, text);
    addAlert(ALERT_STATUS[result], text);
    return result;
  };

  // Internet wapas aane par queue ke alerts tarteeb se bhejo
  const flushQueue = async () => {
    if (flushing.current || !latest.current.queue.length) return;
    flushing.current = true;
    const pending = [...latest.current.queue];
    setQueue([]);
    const failed = [];
    for (const text of pending) {
      const r = await sendOwner(text + OFFLINE_TAG);
      if (r === "failed") failed.push(text);
    }
    if (failed.length) setQueue((q) => [...failed, ...q]);
    flushing.current = false;
  };

  useEffect(() => {
    const goOnline = () => {
      setOnline(true);
      flushQueue();
    };
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    if (navigator.onLine) flushQueue();
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  /* ---------- Actions ---------- */
  const askPin = (onOk) => setPinAsk({ onOk });

  const saveBill = (data) => {
    // Voided bills bhi list mein rehte hain, is liye number kabhi skip nahi hota
    const n = Math.max(0, ...bills.map((b) => b.n)) + 1;
    const isOnline = navigator.onLine;
    const bill = {
      ...data,
      n,
      no: invoiceNo(n),
      ts: Date.now(),
      online: isOnline,
      void: false,
    };

    setBills([bill, ...bills]);
    log(`بل ٺهيو ${bill.no} (${isOnline ? "آن لائن" : "آف لائن"})`);

    const message = buildOwnerMessage(bill);
    if (isOnline) {
      sendOwner(message);
    } else {
      setQueue((q) => [...q, message]);
      addAlert(ALERT_STATUS.queued, message);
    }

    setReceipt(bill);
    setPage("receipt");
  };

  const voidBill = (bill) =>
    askPin(() => {
      setBills((bs) => bs.map((b) => (b.n === bill.n ? { ...b, void: true } : b)));
      log(`بل منسوخ ٿيو ${bill.no}`);
    });

  const viewBill = (bill) => {
    log(`رسيد ٻيهر ڏٺي/پرنٽ ${bill.no}`);
    setReceipt(bill);
    setPage("receipt");
  };

  const go = (target) => {
    if (target === "owner") askPin(() => setPage("owner"));
    else setPage(target);
  };

  const testAlert = async (testCfg) => {
    const text = `${SHOP_SD}: ٽيسٽ الرٽ ✅ ${stamp(Date.now())}`;
    const result = await sendWhatsApp(testCfg, text);
    addAlert(ALERT_STATUS[result], text);
  };

  return (
    <div className="flex min-h-screen">
      <Sidebar page={page} go={go} />

      <main className="flex-1 min-w-0">
        <Header title={TITLES[page]} online={online} />

        <div className="p-4">
          {page === "dash" && <Dashboard bills={bills} />}
          {page === "pos" && <PosBilling onSave={saveBill} />}
          {page === "reports" && (
            <Reports bills={bills} onView={viewBill} onVoid={voidBill} />
          )}
          {page === "receipt" && receipt && (
            <Receipt80mm
              bill={receipt}
              cfg={cfg}
              onBack={() => setPage("reports")}
            />
          )}
          {page === "owner" && (
            <OwnerSettings
              cfg={cfg}
              setCfg={setCfg}
              audit={audit}
              alerts={alerts}
              queueCount={queue.length}
              onTest={testAlert}
            />
          )}
        </div>
      </main>

      {pinAsk && (
        <PinModal
          pin={cfg.pin}
          onOk={() => {
            const next = pinAsk.onOk;
            setPinAsk(null);
            next();
          }}
          onBad={() => log("غلط PIN داخل ٿيو")}
          onClose={() => setPinAsk(null)}
        />
      )}
    </div>
  );
}