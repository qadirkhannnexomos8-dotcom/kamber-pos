import { useState } from "react";
import { Lock } from "lucide-react";

export default function PinModal({ pin, onOk, onBad, onClose }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);

  const submit = () => {
    if (value === pin) {
      onOk();
    } else {
      setError(true);
      setValue("");
      onBad(); // audit log mein "غلط PIN" likha jayega
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 no-print">
      <div className="bg-white rounded-xl p-6 w-80 text-center">
        <div className="flex justify-center mb-2 text-gold-dark">
          <Lock size={28} />
        </div>
        <div className="font-bold mb-2">مالڪ جو 4 انگن وارو PIN</div>

        <input
          autoFocus
          type="password"
          inputMode="numeric"
          maxLength={4}
          value={value}
          onChange={(e) => {
            setValue(e.target.value.replace(/\D/g, ""));
            setError(false);
          }}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          className="field text-center text-2xl tracking-widest"
        />

        {error && <div className="text-danger text-sm mt-1">PIN غلط آهي</div>}

        <div className="flex gap-2 mt-4">
          <button onClick={submit} className="btn-gold flex-1">
            تصديق
          </button>
          <button
            onClick={onClose}
            className="flex-1 border border-line rounded-lg py-2 hover:bg-surface"
          >
            رد ڪريو
          </button>
        </div>
      </div>
    </div>
  );
}