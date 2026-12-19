import { useState } from "react";
import { Search, Eye, Ban } from "lucide-react";
import { fmt, stamp } from "../utils/format";

const HEADERS = [
  "بل نمبر",
  "تاريخ",
  "گراهڪ جو نالو",
  "فون نمبر",
  "شين جو تعداد",
  "ڪل رقم",
  "Sync",
  "عمل",
];

export default function Reports({ bills, onView, onVoid }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");

  const list = bills.filter((b) => {
    const text = (b.customer + b.no + stamp(b.ts) + b.phone).toLowerCase();
    if (query && !text.includes(query.toLowerCase())) return false;

    if (filter === "void") return b.void;
    if (filter === "credit") return !b.void && b.paid < b.total;
    if (filter === "paid") return !b.void && b.paid >= b.total;
    return true;
  });

  return (
    <div className="card">
      <div className="flex flex-wrap gap-2 mb-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            size={16}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            className="field !pr-9"
            placeholder="گراهڪ، تاريخ يا بل نمبر..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className="field !w-auto"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">سڀ</option>
          <option value="paid">پورو ادا</option>
          <option value="credit">اڌار وارا</option>
          <option value="void">منسوخ ٿيل</option>
        </select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[760px]">
          <thead>
            <tr className="text-slate-500">
              {HEADERS.map((h) => (
                <th key={h} className="text-right p-2">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((b) => (
              <tr
                key={b.n}
                className={
                  "border-t border-line " +
                  (b.void ? "text-danger bg-red-50" : "")
                }
              >
                <td className="p-2 font-bold" dir="ltr">
                  {b.no}
                </td>
                <td dir="ltr" className="text-right">
                  {stamp(b.ts)}
                </td>
                <td>{b.customer || "-"}</td>
                <td dir="ltr" className="text-right">
                  {b.phone}
                </td>
                <td>{b.items.length} شيون</td>
                <td className={b.void ? "line-through" : ""}>
                  Rs {fmt(b.total)}
                </td>
                <td>
                  {b.void ? (
                    <b>منسوخ ٿيل</b>
                  ) : (
                    <span
                      className={
                        "text-xs text-white rounded-full px-2 " +
                        (b.online ? "bg-ok" : "bg-orange-500")
                      }
                    >
                      {b.online ? "آن لائن" : "آف لائن"}
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap">
                  <button
                    onClick={() => onView(b)}
                    className="border border-line rounded px-2 text-charcoal bg-white inline-flex items-center gap-1"
                  >
                    <Eye size={14} /> ڏسو / پرنٽ
                  </button>
                  {!b.void && (
                    <button
                      onClick={() => onVoid(b)}
                      className="text-danger border border-danger rounded px-2 mr-1 bg-white inline-flex items-center gap-1"
                    >
                      <Ban size={14} /> منسوخ ڪريو
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {!list.length && (
              <tr>
                <td colSpan="8" className="p-6 text-center text-slate-500">
                  ڪو بل ناهي مليو
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}