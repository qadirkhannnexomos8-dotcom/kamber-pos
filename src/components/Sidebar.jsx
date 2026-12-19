import { LayoutDashboard, ReceiptText, FileText, ShieldCheck } from "lucide-react";
import { SHOP_EN } from "../utils/storageAndAlerts";

const ITEMS = [
  { key: "dash", label: "ڊيشبورڊ", Icon: LayoutDashboard },
  { key: "pos", label: "نئون بل / پي او ايس", Icon: ReceiptText },
  { key: "reports", label: "رپورٽون ۽ رسيدون", Icon: FileText },
  { key: "owner", label: "مالڪ جي سيٽنگ ۽ آڊٽ", Icon: ShieldCheck },
];

export default function Sidebar({ page, go }) {
  return (
    <aside className="w-36 md:w-56 shrink-0 bg-charcoal text-white p-3 no-print">
      <div className="font-bold text-amber-400 text-sm md:text-lg mb-4 leading-tight">
        {SHOP_EN}
      </div>

      <button onClick={() => go("pos")} className="btn-gold w-full mb-4">
        نئون بل +
      </button>

      {ITEMS.map(({ key, label, Icon }) => (
        <button
          key={key}
          onClick={() => go(key)}
          className={
            "flex items-center gap-2 w-full text-right rounded-lg px-3 py-2 mb-1 text-sm " +
            (page === key ? "bg-white/15" : "hover:bg-white/10")
          }
        >
          <Icon size={16} />
          <span>{label}</span>
        </button>
      ))}
    </aside>
  );
}