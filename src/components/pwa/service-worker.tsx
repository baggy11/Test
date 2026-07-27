"use client";

import { useEffect } from "react";

/**
 * Registers the service worker.
 *
 * Only in production: a service worker in front of the dev server serves stale
 * modules and produces bugs that look like your code and aren't.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Registration failing is not user-facing — the app works online
        // regardless, it just loses offline reading.
      });
    };

    // Registering after load keeps the worker off the critical path.
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);

  return null;
}
