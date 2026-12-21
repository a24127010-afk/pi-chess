import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { initializePiSdk } from "./pi-sdk";
import "./styles.css";

// Initialize the Pi SDK as the app loads, before the user taps Sign In.
void initializePiSdk().catch((error) => {
  console.warn("Pi SDK initialization is not ready yet", error);
});

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  let refreshingAfterWorkerUpdate = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (refreshingAfterWorkerUpdate) return;
    refreshingAfterWorkerUpdate = true;
    window.location.reload();
  });

  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })
      .then((registration) => registration.update())
      .catch((error) => {
        console.warn("Pi Chess offline cache could not be updated", error);
      });
  });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
