/**
 * The address this deployment is reached at, for links that leave the page.
 *
 * An Open Graph image and an embed snippet are read somewhere else, so a path
 * relative to this page is no use to them. Taken from the request's own host
 * rather than a setting nobody remembers to change per environment.
 */
export function originOf(headers: { get(name: string): string | null }): string {
  const host = headers.get("x-forwarded-host") ?? headers.get("host") ?? "localhost:3000";
  const given = headers.get("x-forwarded-proto");
  const proto = given === "http" || given === "https" ? given : /^localhost|^127\./.test(host) ? "http" : "https";

  /* A host header is attacker-supplied text that ends up in an HTML snippet. */
  return /^[a-z0-9.-]+(:\d{1,5})?$/i.test(host) ? `${proto}://${host}` : "http://localhost:3000";
}
