import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { initializePiSdk } from "./pi-sdk";
import "./styles.css";

// Initialize the Pi SDK as the app loads, before the user taps Sign In.\nvoid initializePiSdk().catch((error) => {\n  console.warn("Pi SDK initialization is not ready yet", error);\n});\n\nif ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.warn("Pi Chess offline cache could not be registered", error);
    });
  });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);