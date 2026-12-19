import { invoiceNo, num, DAY_MS } from "../utils/format";

// Naya bill banane ka chhota helper (sirf sample data ke liye)
// paid = -1 ka matlab poori raqam ada
function make(n, daysAgo, customer, phone, rows, paid, mode) {
  const items = rows.map(([name, qty, rate]) => ({
    name,
    qty,
    rate,
    amt: num(qty) * rate,
  }));
  const total = items.reduce((sum, i) => sum + i.amt, 0);

  return {
    n,
    no: invoiceNo(n),
    ts: Date.now() - daysAgo * DAY_MS,
    customer,
    phone,
    address: "سکر، سنڌ",
    items,
    total,
    paid: paid < 0 ? total : paid,
    mode,
    online: true,
    void: false,
  };
}

export const SEED_BILLS = [
  make(1, 3, "خان برادرز ڪنسٽرڪشن", "0300-1234567",
    [["سيمينٽ OPC", "500 ٻوريون", 1450]], -1, "cash"),

  make(2, 2, "ملڪ لينڊ سنز", "0321-7654321",
    [["مارڪا بجري", "1280 CFT", 130], ["راڪي واري", "800 CFT", 65]],
    100000, "partial"),

  make(3, 1, "طارق بلڊرز", "0333-1122334",
    [["سريو", "2 ٽن", 280000], ["سيمينٽ OPC", "200 ٻوريون", 1450]],
    0, "credit"),

  make(4, 0, "نيو گهر بلڊرز", "0345-9988776",
    [["راڪي واري", "1000 CFT", 65], ["مارڪا بجري", "400 CFT", 130]],
    -1, "cash"),
];