import { useState } from "react";
import { stamp } from "../utils/format";

const FIELDS = [
  ["phone", "دڪان جو فون", true],
  ["address", "دڪان جو پتو", false],
  ["owner", "مالڪ جو واٽس ايپ نمبر (923001234567)", true],
  ["api", "API Key / Gateway URL", true],
];

export default function OwnerSettings({ cfg, setCfg, audit, alerts, queueCount, onTest }) {
  const [form, setForm] = useState(cfg);
  const [msg, setMsg] = useState("");

  const save = () => {
    if (form.pin.length !== 4) {
      setMsg("PIN 4 انگن جو هجڻ گهرجي");
      return;
    }
    setCfg(form);
    setMsg("محفوظ ٿي ويو");
  };

  const test = () => {
    if (form.pin.length === 4) setCfg(form);
    onTest(form); // form wali nayi settings se test bhejta hai
  };

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      {/* Settings */}
      <div className="card space-y-3">
        <div className="font-bold">دڪان ۽ واٽس ايپ سيٽنگ</div>

        {FIELDS.map(([key, label, ltr]) => (
          <label key={key} className="text-sm font-bold block">
            {label}
            <input
              dir={ltr ? "ltr" : "rtl"}
              className="field font-normal"
              value={form[key]}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
            />
          </label>
        ))}

        <label className="text-sm font-bold block">
          نئون Master PIN (4 انگ)
          <input
            maxLength={4}
            inputMode="numeric"
            className="field font-normal"
            value={form.pin}
            onChange={(e) =>
              setForm({ ...form, pin: e.target.value.replace(/\D/g, "") })
            }
          />
        </label>

        <div className="flex gap-2">
          <button onClick={save} className="btn-gold !py-1">
            محفوظ ڪريو
          </button>
          <button
            onClick={test}
            className="bg-ok text-white rounded-lg px-4 py-1"
          >
            واٽس ايپ ٽيسٽ ڪريو
          </button>
        </div>

        <div className="text-sm">{msg}</div>
        <div className="text-xs text-slate-500">
          قطار ۾ انتظار ڪندڙ الرٽ: {queueCount}
        </div>
      </div>

      {/* Owner alert log */}
      <div className="card">
        <div className="font-bold mb-2">Owner Alert Log</div>
        <div className="max-h-72 overflow-auto text-xs space-y-2">
          {alerts.map((a, i) => (
            <div key={i} className="border-b border-line pb-1">
              <b className={a.status === "موڪليو ويو" ? "text-ok" : "text-orange-600"}>
                {a.status}
              </b>{" "}
              · <span dir="ltr">{stamp(a.ts)}</span>
              <div className="whitespace-pre-line text-slate-600">
                {a.text.slice(0, 120)}
              </div>
            </div>
          ))}
          {!alerts.length && "ڪو الرٽ ناهي"}
        </div>
      </div>

      {/* Audit log */}
      <div className="card lg:col-span-2">
        <div className="font-bold mb-2">آڊٽ رپورٽ</div>
        <div className="max-h-80 overflow-auto text-sm">
          {audit.map((a, i) => (
            <div
              key={i}
              className={
                "flex gap-3 border-b border-line py-1 " +
                (a.t.includes("غلط") || a.t.includes("منسوخ") ? "text-danger" : "")
              }
            >
              <span dir="ltr" className="text-slate-500 w-40 shrink-0">
                {stamp(a.ts)}
              </span>
              <span>{a.t}</span>
            </div>
          ))}
          {!audit.length && "ڪا انٽري ناهي"}
        </div>
      </div>
    </div>
  );
}