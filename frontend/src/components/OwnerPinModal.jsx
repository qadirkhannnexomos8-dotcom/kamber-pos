import { useEffect, useState } from "react";
import Icon from "./Icon.jsx";
import { t } from "../i18n.js";

export default function OwnerPinModal({ dialog, language, onSubmit, onClose }) {
  const [pin, setPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  useEffect(() => { setPin(""); setNewPin(""); setConfirmPin(""); setError(""); setSuccess(false); }, [dialog?.purpose]);
  if (!dialog) return null;
  const changing = dialog.purpose === "change";
  const close = () => { setPin(""); setNewPin(""); setConfirmPin(""); setError(""); setSuccess(false); onClose(); };
  const submit = async (event) => {
    event.preventDefault(); setError("");
    if (changing && newPin !== confirmPin) { setError(t(language, "pinMismatch")); return; }
    setBusy(true);
    try {
      const result = await onSubmit(changing ? { currentPin: pin, newPin } : { pin });
      if (result?.changed) setSuccess(true);
      else { setPin(""); setNewPin(""); setConfirmPin(""); }
    } catch (submitError) { setError(submitError.message || t(language, "pinIncorrect")); }
    finally { setBusy(false); }
  };
  return <div className="modal-scrim owner-pin-scrim" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) close(); }}>
    <section className="cash-modal owner-pin-modal" role="dialog" aria-modal="true" aria-labelledby="owner-pin-title">
      <div className="modal-title-row"><div><span className="modal-kicker">{t(language, "owner")}</span><h2 id="owner-pin-title">{success ? t(language, "pinChanged") : changing ? t(language, "changePin") : t(language, "ownerPinTitle")}</h2></div><button className="icon-button" onClick={close} aria-label={t(language, "close")}><Icon name="close"/></button></div>
      {success ? <><div className="cash-modal-note"><span className="cash-note-icon"><Icon name="shield"/></span><p>{t(language, "pinChangedHelp")}</p></div><div className="modal-actions"><button className="button button-primary" onClick={close}>{t(language, "close")}</button></div></> : <form onSubmit={submit}>
        <div className="cash-modal-note"><span className="cash-note-icon"><Icon name="shield"/></span><p>{t(language, changing ? "pinChangeHelp" : "ownerPinHelp")}</p></div>
        <label className="field-group pin-field"><span>{t(language, changing ? "pinCurrent" : "pinLabel")}</span><input type="password" dir="ltr" inputMode="numeric" autoComplete="current-password" pattern="[0-9]{4,12}" minLength="4" maxLength="12" value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))} required/></label>
        {changing && <><label className="field-group pin-field"><span>{t(language, "pinNew")}</span><input type="password" dir="ltr" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{4,12}" minLength="4" maxLength="12" value={newPin} onChange={(event) => setNewPin(event.target.value.replace(/\D/g, ""))} required/></label><label className="field-group pin-field"><span>{t(language, "pinConfirm")}</span><input type="password" dir="ltr" inputMode="numeric" autoComplete="new-password" pattern="[0-9]{4,12}" minLength="4" maxLength="12" value={confirmPin} onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, ""))} required/></label></>}
        {(error || dialog.error) && <div className="form-message">{error || dialog.error}</div>}
        <div className="modal-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={close}>{t(language, "cancel")}</button><button className="button button-primary" disabled={busy}>{busy ? "…" : t(language, changing ? "savePin" : "verifyPin")}</button></div>
      </form>}
    </section>
  </div>;
}
