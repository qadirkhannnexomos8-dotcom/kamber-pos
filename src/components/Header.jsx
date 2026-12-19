import { SHOP_SD, SHOP_EN } from "../utils/storageAndAlerts";

export default function Header({ title, online }) {
  return (
    <header className="bg-white border-b border-line px-4 py-3 flex flex-wrap items-center justify-between gap-2 no-print">
      <div className="flex items-center gap-3 flex-wrap">
        <b>
          {SHOP_EN} | {SHOP_SD}
        </b>
        <span
          className={
            "text-xs text-white rounded-full px-3 " +
            (online ? "bg-ok" : "bg-orange-500")
          }
        >
          {online ? "آن لائن (محفوظ)" : "آف لائن (مقامي طور محفوظ)"}
        </span>
      </div>
      <h1 className="font-bold text-lg">{title}</h1>
    </header>
  );
}