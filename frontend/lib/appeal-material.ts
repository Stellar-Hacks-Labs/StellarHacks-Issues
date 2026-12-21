import { toHex } from "./hex";

export const MAX_APPEAL_FILES = 3;
export const MAX_APPEAL_BYTES = 2 * 1024 * 1024;

export type EvidenceFile = { name: string; bytes: number; sha256: string };
export type AppealManifest = {
  version: 1;
  kind: "appeal" | "response";
  contract: string;
  team: number;
  actor: string;
  text: string;
  links: string[];
  files: EvidenceFile[];
};

export async function sha256(bytes: ArrayBuffer): Promise<string> {
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
}

export function evidenceLinks(value: string): string[] {
  const lines = value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (lines.length > 8) throw new Error("You can include up to eight links.");
  return [...new Set(lines.map(line => {
    const url = new URL(line);
    if (url.protocol !== "https:" || url.username || url.password || line.length > 1_000) {
      throw new Error("Evidence links must use HTTPS.");
    }
    return url.href;
  }))];
}

export function canonicalManifest(manifest: AppealManifest): string {
  // Reconstruct in a fixed order: JSONB preserves the values, not their key order.
  return JSON.stringify({
    version: manifest.version, kind: manifest.kind, contract: manifest.contract,
    team: manifest.team, actor: manifest.actor, text: manifest.text, links: manifest.links,
    files: manifest.files.map(({ name, bytes, sha256 }) => ({ name, bytes, sha256 })),
  });
}

export function responseChallenge(manifest: AppealManifest) {
  return `StelHacks disqualification response\n${canonicalManifest(manifest)}`;
}

export function isAppealOpen(openedAt: string, windowSeconds: number, now: number) {
  const opens = Date.parse(openedAt);
  return windowSeconds > 0 && now >= opens && now < opens + windowSeconds * 1_000;
}
