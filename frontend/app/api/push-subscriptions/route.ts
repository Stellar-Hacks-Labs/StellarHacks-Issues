import { currentUser, serverClient } from "../../../lib/supabase/server";

async function changeSubscription(request: Request, remove: boolean) {
  // Browser clients send a same-origin Origin header for both writes.
  if (request.headers.get("Origin") !== new URL(request.url).origin) {
    return new Response(null, { status: 403 });
  }
  const [user, db] = await Promise.all([currentUser(), serverClient()]);
  if (!user || !db) return new Response(null, { status: 401 });
  if (!remove && !process.env.WEB_PUSH_PUBLIC_KEY) return new Response(null, { status: 503 });

  const text = await request.text();
  if (text.length > 4_096) return new Response(null, { status: 413 });
  const body = (await Promise.resolve().then(() => JSON.parse(text)).catch(() => null)) as {
    endpoint?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
  } | null;
  const endpoint = body?.endpoint;
  if (typeof endpoint !== "string" || endpoint.length > 2_048 || !endpoint.startsWith("https://")) {
    return new Response(null, { status: 400 });
  }
  if (remove) {
    const { error } = await db.from("push_subscriptions").delete().eq("user_id", user.id).eq("endpoint", endpoint);
    return new Response(null, { status: error ? 503 : 204 });
  }
  const { p256dh, auth } = body?.keys ?? {};
  if (typeof p256dh !== "string" || !/^[A-Za-z0-9_-]{87}$/.test(p256dh) ||
      typeof auth !== "string" || !/^[A-Za-z0-9_-]{22}$/.test(auth)) {
    return new Response(null, { status: 400 });
  }
  const { error } = await db.from("push_subscriptions").upsert({
    user_id: user.id, endpoint, p256dh, auth,
  }, { onConflict: "user_id,endpoint" });
  return new Response(null, { status: error ? 503 : 204 });
}

export const POST = (request: Request) => changeSubscription(request, false);
export const DELETE = (request: Request) => changeSubscription(request, true);
