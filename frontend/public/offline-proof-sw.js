const PROOF_CACHE = "stelhacks-proof-v1";
const PROOF_PATH = /^\/hackathons\/([a-zA-Z0-9_-]+)\/proof\/?$/;
const MAX_COPIES = 20;

self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil((async () => {
  const old = (await caches.keys()).filter(name => name.startsWith("stelhacks-proof-") && name !== PROOF_CACHE);
  await Promise.all(old.map(name => caches.delete(name)));
  await self.clients.claim();
})()));

function proofKey(slug) {
  return new URL(`/hackathons/${slug}/proof`, self.location.origin).href;
}

async function updateCopy(slug, cache) {
  const key = proofKey(slug);
  const response = await fetch(`/api/offline-proof/${slug}`, { credentials: "same-origin", cache: "no-store" });
  if ([401, 403, 404].includes(response.status)) await cache.delete(key);
  if (!response.ok || response.headers.get("X-Stelhacks-Offline-Proof") !== "1") {
    throw new Error("A saved copy is available only for your hackathons.");
  }
  const html = await response.text();
  if (new TextEncoder().encode(html).length > 2_000_000) throw new Error("The proof file is too large.");
  await cache.put(key, new Response(html, { headers: {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
  } }));
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_COPIES)).map(request => cache.delete(request)));
}

self.addEventListener("message", event => {
  const { action, slug } = event.data ?? {};
  const result = event.ports[0];
  if (!result || !event.source?.url || new URL(event.source.url).origin !== self.location.origin) return;
  if (!["save-proof", "refresh-proof", "remove-proof"].includes(action) ||
      typeof slug !== "string" || !/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) return;

  event.waitUntil((async () => {
    try {
      const cache = await caches.open(PROOF_CACHE);
      const saved = Boolean(await cache.match(proofKey(slug)));
      if (action === "remove-proof") {
        await cache.delete(proofKey(slug));
        result.postMessage({ saved: false });
      } else if (action === "refresh-proof" && !saved) {
        result.postMessage({ saved: false });
      } else {
        await updateCopy(slug, cache);
        result.postMessage({ saved: true });
      }
    } catch (error) {
      const cache = await caches.open(PROOF_CACHE);
      result.postMessage({ saved: Boolean(await cache.match(proofKey(slug))), error: error.message });
    }
  })());
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || event.request.mode !== "navigate") return;
  const url = new URL(event.request.url);
  const match = url.origin === self.location.origin && PROOF_PATH.exec(url.pathname);
  if (!match) return;
  event.respondWith((async () => {
    const cache = await caches.open(PROOF_CACHE);
    const key = proofKey(match[1]);
    try {
      const response = await fetch(event.request);
      if ([401, 403, 404, 410].includes(response.status)) await cache.delete(key);
      return response;
    } catch {
      return (await cache.match(key)) ?? new Response("This proof was not saved for offline use.", {
        status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
  })());
});

self.addEventListener("push", event => {
  const tag = event.data?.text()?.slice(0, 80) || "stelhacks";
  event.waitUntil(self.registration.showNotification("StelHacks", {
    body: "You have a new notification.",
    icon: "/icons/icon-192.png",
    tag,
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/account"));
});
