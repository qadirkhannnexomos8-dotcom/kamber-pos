import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AppProvider } from "./context/AppContext.jsx";
import App from "./App.jsx";
import ServiceWorkerRegistration from "./components/ServiceWorkerRegistration.jsx";
import "./styles.css";
import "./styles.mobile.css";
import "./styles.new-bill.css";
import "./styles.receipt.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ServiceWorkerRegistration />
    <AppProvider><App /></AppProvider>
  </StrictMode>,
);
