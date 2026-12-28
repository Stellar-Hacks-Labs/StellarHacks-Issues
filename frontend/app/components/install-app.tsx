"use client";

import { useEffect, useState } from "react";

type InstallPrompt = Event & {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function InstallApp() {
  const [prompt, setPrompt] = useState<InstallPrompt>();
  useEffect(() => {
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/offline-proof-sw.js").catch(() => undefined);
    const ready = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const installed = () => setPrompt(undefined);
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("beforeinstallprompt", ready);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
  if (!prompt) return null;
  return <button type="button" className="underline" onClick={async () => {
    try { await prompt.prompt(); await prompt.userChoice; }
    finally { setPrompt(undefined); }
  }}>Install StelHacks</button>;
}
