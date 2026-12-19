import { Fragment } from "react";
import { Phone, MapPin, Printer, MessageCircle, ArrowRight } from "lucide-react";
import { fmt, stamp, dateOnly } from "../utils/format";
import { SHOP_SD, SHOP_EN } from "../utils/storageAndAlerts";

export default function Receipt80mm({ bill, cfg, onBack }) {
  const balance = bill.total - bill.paid;
  const payLabel = balance > 0 ? (bill.paid > 0 ? "جزوي" : "اڌار") : "نقد";

  // Bill number se barcode ki patliyan banti hain (sirf visual)
  const bars = [...(bill.no + "xxxx")]
    .flatMap((ch) => {
      const c = ch.charCodeAt(0);
      return [1 + (c % 3), 1 + ((c >> 2) % 2)];
    })
    .slice(0, 30);

  // Customer ko WhatsApp par receipt bhejna
  const sendToCustomer = () => {
    const text =
      `*${SHOP_SD}*\n${bill.no} | ${stamp(bill.ts)}\n` +
      `گراهڪ: ${bill.customer || "-"}\n` +
      bill.items
        .map((i) => `${i.name} (${i.qty}) Rs.${fmt(i.amt)}`)
        .join("\n") +
      `\nڪل: Rs.${fmt(bill.total)}\nادا ڪيل: Rs.${fmt(bill.paid)}\n` +
      `باقي: Rs.${fmt(balance)}\nمهرباني!`;

    // 0300... -> 92300...
    const phone = (bill.phone || "").replace(/\D/g, "").replace(/^0/, "92");
    window.open(
      `https://wa.me/${phone}?text=${encodeURIComponent(text)}`,
      "_blank"
    );
  };

  return (
    <div className="flex flex-col items-center">
      {/* Top buttons (print mein chhup jate hain) */}
      <div className="flex gap-2 mb-3 no-print">
        <button
          onClick={() => window.print()}
          className="btn-gold flex items-center gap-1 !py-1"
        >
          <Printer size={16} /> پرنٽ
        </button>
        <button
          onClick={sendToCustomer}
          className="bg-ok text-white rounded-lg px-4 py-1 flex items-center gap-1"
        >
          <MessageCircle size={16} /> واٽس ايپ تي موڪليو
        </button>
        <button
          onClick={onBack}
          className="bg-white border border-line rounded-lg px-4 py-1 flex items-center gap-1"
        >
          <ArrowRight size={16} /> واپس
        </button>
      </div>

      {/* 80mm receipt */}
      <div
        id="receipt"
        className="bg-white w-full max-w-[340px] p-5 shadow border border-line text-[13px]"
      >
        {/* Monogram */}
        <div className="w-[72px] h-[72px] mx-auto rounded-full border-4 border-charcoal flex items-center justify-center font-black text-xl">
          KCT
        </div>

        {/* Shop header */}
        <div className="text-center font-bold text-xl mt-2">{SHOP_SD}</div>
        <div className="text-center font-bold text-xs">{SHOP_EN}</div>
        <div
          className="flex items-center justify-center gap-1 text-xs mt-1"
          dir="ltr"
        >
          {cfg.phone} <Phone size={12} className="text-pink-600" />
        </div>
        <div className="flex items-center justify-center gap-1 text-xs">
          <MapPin size={12} className="text-pink-600" /> {cfg.address}
        </div>

        <hr className="border-dashed border-gray-400 my-3" />

        {/* Meta */}
        <div className="flex justify-between">
          <div>
            <div className="text-xs text-gray-500">بل نمبر</div>
            <b dir="ltr">{bill.no}</b>
          </div>
          <div className="text-left">
            <div className="text-xs text-gray-500">تاريخ</div>
            <b dir="ltr">{dateOnly(bill.ts)}</b>
          </div>
        </div>
        <div className="mt-1">
          <span className="text-xs text-gray-500">گراهڪ </span>
          <b>{bill.customer || "-"}</b>
        </div>

        <hr className="border-dashed border-gray-400 my-3" />

        {/* Items */}
        <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 gap-y-1 text-xs">
          <b>سامان / شئي</b>
          <b>تعداد</b>
          <b className="text-left">رقم</b>
          {bill.items.map((i, k) => (
            <Fragment key={k}>
              <span>{i.name}</span>
              <span>{i.qty}</span>
              <span dir="ltr" className="text-left">
                Rs. {fmt(i.amt)}
              </span>
            </Fragment>
          ))}
        </div>

        <hr className="border-dashed border-gray-400 my-3" />

        {/* Totals */}
        <div className="flex justify-between">
          <span>ڪل رقم</span>
          <b dir="ltr">Rs. {fmt(bill.total)}</b>
        </div>
        <div className="flex justify-between">
          <span>ادا ڪيل</span>
          <b dir="ltr">Rs. {fmt(bill.paid)}</b>
        </div>

        <div className="bg-charcoal text-white p-2.5 rounded mt-2 flex justify-between font-bold">
          <span>باقي رقم</span>
          <span dir="ltr">Rs. {fmt(balance)}</span>
        </div>

        <div className="border border-gray-300 rounded p-2 mt-2 flex justify-between text-xs">
          <span>ادائيگي</span>
          <b>{payLabel}</b>
        </div>

        {bill.void && (
          <div className="text-center text-danger font-bold border border-danger mt-2">
            منسوخ ٿيل
          </div>
        )}

        <hr className="border-dashed border-gray-400 my-3" />

        {/* Footer */}
        <div className="text-center">
          <div className="font-bold text-base">مهرباني!</div>
          <div className="text-xs">{SHOP_SD} تي اچڻ لاءِ مهرباني.</div>
          <div className="text-xs">ٻيهر اچو.</div>

          <div
            className="flex justify-center items-stretch h-10 gap-[2px] mt-3"
            dir="ltr"
          >
            {bars.map((w, i) => (
              <div
                key={i}
                className={i % 2 ? "bg-white" : "bg-black"}
                style={{ width: w + "px" }}
              />
            ))}
          </div>
          <div className="text-xs mt-1" dir="ltr">
            {bill.no}
          </div>
        </div>
      </div>
    </div>
  );
}