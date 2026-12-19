import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { fmt, num } from "../utils/format";

const EMPTY_ROW = { name: "", qty: "", rate: "" };

export default function PosBilling({ onSave }) {
  const [cust, setCust] = useState({ customer: "", address: "", phone: "" });
  const [rows, setRows] = useState([{ ...EMPTY_ROW }]);
  const [mode, setMode] = useState("cash"); // cash | credit | partial
  const [partialPaid, setPartialPaid] = useState("");

  // Row total = qty ka number x rate  ("500 ٻوريون" -> 500)
  const rowAmt = (r) => num(r.qty) * num(r.rate);
  const total = rows.reduce((s, r) => s + rowAmt(r), 0);

  const paid =
    mode === "cash"
      ? total
      : mode === "credit"
      ? 0
      : Math.min(num(partialPaid), total);
  const remaining = total - paid;

  const canSave = total > 0 && rows.some((r) => r.name.trim());

  const updateRow = (i, key, value) =>
    setRows(rows.map((r, j) => (j === i ? { ...r, [key]: value } : r)));

  const removeRow = (i) =>
    setRows(rows.length > 1 ? rows.filter((_, j) => j !== i) : rows);

  const save = () => {
    if (!canSave) return;
    const items = rows
      .filter((r) => r.name.trim())
      .map((r) => ({
        name: r.name.trim(),
        qty: r.qty,
        rate: num(r.rate),
        amt: rowAmt(r),
      }));

    onSave({
      ...cust,
      items,
      total: items.reduce((s, i) => s + i.amt, 0),
      paid,
      mode,
    });
  };

  return (
    <div className="space-y-4 max-w-4xl">
      {/* Customer */}
      <div className="card grid md:grid-cols-3 gap-3">
        {[
          ["customer", "گراهڪ جو نالو"],
          ["address", "پتو"],
          ["phone", "فون نمبر"],
        ].map(([key, label]) => (
          <label key={key} className="text-sm font-bold">
            {label}
            <input
              className="field font-normal"
              type={key === "phone" ? "tel" : "text"}
              value={cust[key]}
              onChange={(e) => setCust({ ...cust, [key]: e.target.value })}
            />
          </label>
        ))}
      </div>

      {/* Items */}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm min-w-[560px]">
          <thead>
            <tr className="text-slate-500">
              <th className="text-right">شئي جو نالو</th>
              <th className="text-right">مقدار</th>
              <th className="text-right">قيمت</th>
              <th className="text-right">ڪل</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td className="p-1">
                  <input
                    className="field"
                    value={r.name}
                    onChange={(e) => updateRow(i, "name", e.target.value)}
                  />
                </td>
                <td className="p-1">
                  <input
                    className="field"
                    placeholder="500 ٻوريون"
                    value={r.qty}
                    onChange={(e) => updateRow(i, "qty", e.target.value)}
                  />
                </td>
                <td className="p-1">
                  <input
                    className="field"
                    type="number"
                    min="0"
                    value={r.rate}
                    onChange={(e) => updateRow(i, "rate", e.target.value)}
                  />
                </td>
                <td className="p-1 font-bold whitespace-nowrap">
                  Rs {fmt(rowAmt(r))}
                </td>
                <td>
                  <button
                    aria-label="ختم ڪريو"
                    onClick={() => removeRow(i)}
                    className="text-danger px-2"
                  >
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <button
          onClick={() => setRows([...rows, { ...EMPTY_ROW }])}
          className="mt-2 border border-line rounded-lg px-3 py-1 text-sm flex items-center gap-1 hover:bg-surface"
        >
          <Plus size={14} /> نئين شئي شامل ڪريو
        </button>
      </div>

      {/* Payment + totals */}
      <div className="card flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap gap-4 items-end">
          <label className="text-sm font-bold">
            ادائيگي
            <select
              className="field font-normal"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
            >
              <option value="cash">نقد</option>
              <option value="credit">اڌار</option>
              <option value="partial">جزوي</option>
            </select>
          </label>

          <label className="text-sm font-bold">
            ادا ڪيل رقم
            <input
              className="field font-normal disabled:bg-surface"
              type="number"
              min="0"
              disabled={mode !== "partial"}
              value={mode === "partial" ? partialPaid : paid}
              onChange={(e) => setPartialPaid(e.target.value)}
            />
          </label>

          <div className="text-sm font-bold">
            باقي رقم
            <div className="text-danger text-lg">Rs {fmt(remaining)}</div>
          </div>
        </div>

        <div className="text-2xl font-bold">ڪل رقم: Rs {fmt(total)}</div>

        <button disabled={!canSave} onClick={save} className="btn-gold">
          محفوظ ڪريو ۽ پرنٽ ڪريو
        </button>
      </div>
    </div>
  );
}