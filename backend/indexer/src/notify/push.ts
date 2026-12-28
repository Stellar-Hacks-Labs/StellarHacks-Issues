import webPush from "web-push";
import { db } from "../supabase.js";

const providers = new Set([
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
]);

export function isPushEndpoint(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && providers.has(url.hostname) &&
      !url.username && !url.password && !url.port && !url.search && !url.hash &&
      url.pathname.length > 1;
  } catch {
    return false;
  }
}

export async function pushNotifications(recipientIds: string[]) {
  const { WEB_PUSH_SUBJECT: subject, WEB_PUSH_PUBLIC_KEY: publicKey, WEB_PUSH_PRIVATE_KEY: privateKey } = process.env;
  if (!subject || !publicKey || !privateKey || recipientIds.length === 0) return;
  const { data, error } = await db.from("push_subscriptions")
    .select("user_id,endpoint,p256dh,auth").in("user_id", [...new Set(recipientIds)]);
  if (error) throw new Error("Could not load browser notification subscriptions.");

  const subscriptions = data ?? [];
  for (let start = 0; start < subscriptions.length; start += 20) {
    await Promise.all(subscriptions.slice(start, start + 20).map(async ({ user_id, endpoint, p256dh, auth }) => {
      if (!isPushEndpoint(endpoint)) return;
      try {
        await webPush.sendNotification({ endpoint, keys: { p256dh, auth } }, "stelhacks", {
          vapidDetails: { subject, publicKey, privateKey },
          timeout: 4_000,
          TTL: 300,
        });
      } catch (error) {
        const status = error instanceof webPush.WebPushError ? error.statusCode : undefined;
        if (status === 404 || status === 410) {
          await db.from("push_subscriptions").delete().eq("user_id", user_id).eq("endpoint", endpoint);
        } else {
          console.warn("Browser notification delivery failed.", status ?? "");
        }
      }
    }));
  }
}
