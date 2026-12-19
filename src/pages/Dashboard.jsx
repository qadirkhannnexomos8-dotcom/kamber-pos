import { fmt, sameDay, sameMonth, DAY_MS } from "../utils/format";

export default function Dashboard({ bills }) {
  const active = bills.filter((b) => !b.void); // منسوخ بل شامل نہیں
  const now = Date.now();

  const todaySales = active
    .filter((b) => sameDay(b.ts, now))
    .reduce((s, b) => s + b.total, 0);
  const monthSales = active
    .filter((b) => sameMonth(b.ts, now))
    .reduce((s, b) => s + b.total, 0);
  const cashReceived = active.reduce((s, b) => s + b.paid, 0);
  const credit = active.reduce((s, b) => s + (b.total - b.paid), 0);

  // Pichhle 7 din ka chart
  const days = [...Array(7)].map((_, i) => {
    const t = now - (6 - i) * DAY_MS;
    return {
      label: new Date(t).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
      }),
      value: active
        .filter((b) => sameDay(b.ts, t))
        .reduce((s, b) => s + b.total, 0),
    };
  });
  const max = Math.max(1, ...days.map((d) => d.value));

  // Top selling items
  const totals = {};
  active.forEach((b) =>
    b.items.forEach((i) => {
      totals[i.name] = totals[i.name] || { amt: 0, qty: [] };
      totals[i.name].amt += i.amt;
      totals[i.name].qty.push(i.qty);
    })
  );
  const top = Object.entries(totals)
    .sort((a, b) => b[1].amt - a[1].amt)
    .slice(0, 5);

  const kpis = [
    ["اڄوڪو وڪرو", todaySales, ""],
    ["ماهوار وڪرو", monthSales, ""],
    ["وصول ٿيل رقم", cashReceived, "text-ok"],
    ["باقي / اڌار", credit, "text-danger"],
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {kpis.map(([label, value, color]) => (
          <div key={label} className="card">
            <div className="text-sm text-slate-500">{label}</div>
            <div className={"text-xl md:text-2xl font-bold " + color}>
              Rs {fmt(value)}
            </div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-3">
        <div className="card">
          <div className="font-bold mb-3">ڏينهووار وڪرو</div>
          <div className="flex items-end gap-2 h-48">
            {days.map((d) => (
              <div
                key={d.label}
                className="flex-1 flex flex-col items-center justify-end h-full"
              >
                <div className="text-[10px]">{d.value ? fmt(d.value) : ""}</div>
                <div
                  className="w-full rounded-t bg-gold"
                  style={{
                    height: (d.value / max) * 85 + "%",
                    minHeight: d.value ? 4 : 1,
                  }}
                />
                <div className="text-[10px] mt-1">{d.label}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="font-bold mb-3">وڌيڪ وڪرو ٿيندڙ شيون</div>
          <table className="w-full text-sm">
            <tbody>
              {top.map(([name, o]) => (
                <tr key={name} className="border-t border-line">
                  <td className="py-1">{name}</td>
                  <td className="text-slate-500">{o.qty.join(" + ")}</td>
                  <td className="text-left font-bold">Rs {fmt(o.amt)}</td>
                </tr>
              ))}
              {!top.length && (
                <tr>
                  <td className="py-4 text-center text-slate-500">
                    اڃا ڪو وڪرو ناهي
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}