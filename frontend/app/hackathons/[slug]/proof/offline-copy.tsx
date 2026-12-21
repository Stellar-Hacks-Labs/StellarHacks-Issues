"use client";

import { useEffect, useState } from "react";

type Action = "save-proof" | "refresh-proof" | "remove-proof";
type Result = { saved: boolean; error?: string };

async function send(action: Action, slug: string): Promise<Result> {
  await navigator.serviceWorker.register("/offline-proof-sw.js");
  const worker = (await navigator.serviceWorker.ready).active;
  if (!worker) throw new Error("Offline copies are unavailable.");
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timeout = window.setTimeout(() => {
      channel.port1.close();
      reject(new Error("The offline request timed out."));
    }, 10_000);
    channel.port1.onmessage = event => {
      clearTimeout(timeout);
      channel.port1.close();
      resolve(event.data);
    };
    worker.postMessage({ action, slug }, [channel.port2]);
  });
}

export function OfflineCopy({ slug }: { slug: string }) {
  const [supported, setSupported] = useState(false);
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let active = true;
    send("refresh-proof", slug).then(result => {
      if (active) {
        setSupported(true);
        setSaved(result.saved);
      }
    }).catch(() => undefined);
    return () => { active = false; };
  }, [slug]);

  if (!supported) return null;

  async function update() {
    setPending(true);
    try {
      const result = await send(saved ? "remove-proof" : "save-proof", slug);
      setSaved(result.saved);
      setMessage(result.error ?? (result.saved ? "Proof and constitution saved on this device." : "Saved copy removed."));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update the offline copy.");
    } finally { setPending(false); }
  }

  return (
    <div className="mt-4">
      <button type="button" className="underline" onClick={() => void update()} disabled={pending}>
        {saved ? "Remove offline copy" : "Save proof and constitution offline"}
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
