import { useEffect } from "react";

export default function ServiceWorkerRegistration() {
  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator) || "__TAURI_INTERNALS__" in window) return;
    navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.warn("PWA registration could not complete.", error);
    });
  }, []);
  return null;
}
