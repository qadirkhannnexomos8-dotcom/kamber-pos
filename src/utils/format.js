// Number: 1450000 -> "1,450,000"
export const fmt = (n) => Number(n || 0).toLocaleString("en-US");

// Text input se number nikalta hai: "500 ٻوريون" -> 500, "1,280 CFT" -> 1280
export const num = (s) => parseFloat(String(s ?? "").replace(/,/g, "")) || 0;

// Bill number: 8 -> "INV-0008"
export const invoiceNo = (n) => "INV-" + String(n).padStart(4, "0");

// Date + time: "09/10/2026, 15:50:26"
export const stamp = (ts) => new Date(ts).toLocaleString("en-GB");

// Sirf date: "09/10/2026"
export const dateOnly = (ts) => new Date(ts).toLocaleDateString("en-GB");

// Do timestamps same din ke hain ya nahi
export const sameDay = (a, b) =>
  new Date(a).toDateString() === new Date(b).toDateString();

// Same mahine ke hain ya nahi
export const sameMonth = (a, b) => {
  const x = new Date(a);
  const y = new Date(b);
  return (
    x.getMonth() === y.getMonth() && x.getFullYear() === y.getFullYear()
  );
};

export const DAY_MS = 86400000;

export const PAYMENT_LABEL = {
  cash: "نقد",
  credit: "اڌار",
  partial: "جزوي",
};