/**
 * Public gateway base for pinned metadata packages.
 *
 * Kept free of Node-only imports so server components that only need a URL
 * do not pull the pinning backends into their module graph.
 */

export function pinsGatewayBase(): string | null {
  const override = process.env["IPFS_GATEWAY_URL"] ?? process.env["NEXT_PUBLIC_IPFS_GATEWAY_URL"];
  if (override !== undefined && override.length > 0) {
    return override.replace(/\/$/, "");
  }

  const url = process.env["NEXT_PUBLIC_SUPABASE_URL"] ?? process.env["SUPABASE_URL"];
  if (url === undefined) {
    return null;
  }

  return `${url.replace(/\/$/, "")}/storage/v1/object/public/pins`;
}

export function publicMetadataUrl(cid: string): string | null {
  const base = pinsGatewayBase();
  if (base === null) {
    return null;
  }
  return `${base}/${cid}/metadata.json`;
}
