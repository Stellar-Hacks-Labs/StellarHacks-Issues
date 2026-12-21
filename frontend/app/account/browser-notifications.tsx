"use client";

import { useEffect, useState } from "react";

export function BrowserNotifications({ publicKey }: { publicKey: string }) {
  const [enabled, setEnabled] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return;
    void navigator.serviceWorker.getRegistration().then(async (registration) => {
      setEnabled(Boolean(await registration?.pushManager.getSubscription()));
    }).catch(() => undefined);
  }, []);
  if (enabled === undefined) return null;

  async function toggle() {
    setBusy(true);
    setStatus("");
    try {
      if (!enabled && await Notification.requestPermission() !== "granted") {
        setStatus("Allow notifications in your browser first.");
        return;
      }
      const registration = await navigator.serviceWorker.register("/offline-proof-sw.js");
      const active = registration.active ? registration : await navigator.serviceWorker.ready;
      let subscription = await active.pushManager.getSubscription();
      if (enabled && !subscription) {
        setEnabled(false);
        return;
      }
      const created = !subscription;
      subscription ??= await active.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: publicKey,
      });
      const response = await fetch("/api/push-subscriptions", {
        method: enabled ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription),
      });
      if (!response.ok) {
        if (created) await subscription.unsubscribe();
        throw new Error("Could not save the browser preference.");
      }
      if (enabled) await subscription.unsubscribe();
      setEnabled(!enabled);
    } catch {
      setStatus("Could not update browser notifications. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4">
      <button type="button" className="underline" disabled={busy} onClick={toggle}>
        {enabled ? "Disable browser notifications" : "Enable browser notifications"}
      </button>
      {status && <p role="status">{status}</p>}
    </div>
  );
}
