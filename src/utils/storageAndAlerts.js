import { fmt, stamp } from "./format";

export const SHOP_SD = "قنبر ڪنسٽرڪشن ٽريڊرز";
export const SHOP_EN = "KAMBER CONSTRUCTION TRADERS";

// localStorage ki keys
export const KEYS = {
  bills: "kct_bills",
  audit: "kct_audit",
  queue: "kct_queue",
  alerts: "kct_alerts",
  cfg: "kct_cfg",
};

export const DEFAULT_CFG = {
  phone: "0300-1234567",
  address: "سکر، سنڌ",
  owner: "923001234567", // malik ka WhatsApp number (country code ke sath)
  api: "", // CallMeBot API key ya poora gateway URL
  pin: "1234",
};

/* ---------- localStorage (har call try/catch mein) ---------- */
export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full ya band ho to app phir bhi chalti rahe */
  }
}

/* ---------- Audit / Alert log entries ---------- */
export const makeAudit = (text) => ({ ts: Date.now(), t: text });
export const makeAlert = (status, text) => ({ ts: Date.now(), status, text });

/* ---------- Malik ko jane wala WhatsApp message ---------- */
export function buildOwnerMessage(bill) {
  const lines = bill.items
    .map((i) => `• ${i.name} ${i.qty} = Rs.${fmt(i.amt)}`)
    .join("\n");

  return (
    `*${SHOP_SD}*\n` +
    `بل: ${bill.no}\n` +
    `وقت: ${stamp(bill.ts)}\n` +
    `گراهڪ: ${bill.customer || "-"}\n` +
    `${lines}\n` +
    `ڪل: Rs.${fmt(bill.total)}\n` +
    `وصول: Rs.${fmt(bill.paid)}\n` +
    `اڌار: Rs.${fmt(bill.total - bill.paid)}`
  );
}

export const OFFLINE_TAG = "\n[آف لائن بل - دير سان موڪليل]";

/* ---------- Silent WhatsApp send ----------
   Return: "sent" | "not_configured" | "failed"
   Note: no-cors mode mein jawab parha nahi ja sakta, isliye "sent" ka matlab
   sirf yeh hai ke request chali gayi, pohanchne ki guarantee nahi. */
export async function sendWhatsApp(cfg, text) {
  if (!cfg.owner || !cfg.api) return "not_configured";

  const encoded = encodeURIComponent(text);
  const url = cfg.api.startsWith("http")
    ? cfg.api.replace("[PHONE]", cfg.owner).replace("[ENCODED_TEXT]", encoded)
    : `https://api.callmebot.com/whatsapp.php?phone=${cfg.owner}&text=${encoded}&apikey=${cfg.api}`;

  try {
    await fetch(url, { mode: "no-cors" });
    return "sent";
  } catch {
    return "failed";
  }
}

/* Alert log mein dikhane wale status labels */
export const ALERT_STATUS = {
  sent: "موڪليو ويو",
  not_configured: "ترتيب نه ڏنل",
  failed: "ناڪام",
  queued: "قطار ۾ (آف لائن)",
};