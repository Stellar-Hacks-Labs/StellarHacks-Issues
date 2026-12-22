/**
 * Pinning backend that stores the package in a public Supabase Storage bucket.
 *
 * The layout matches the SDK pin format. The "CID" is a deterministic content
 * digest prefix so the same package always lands at the same key. A public
 * gateway base of
 * `{SUPABASE_URL}/storage/v1/object/public/pins` lets the independent verifier
 * fetch `metadata.json` without calling the StelHacks project API.
 */

import { createHash } from "node:crypto";

export interface PinFile {
  path: string;
  bytes: Uint8Array;
  contentType?: string;
}

export interface PinResult {
  cid: string;
  uri: string;
  backend: string;
}

export class SupabaseStoragePinningBackend {
  readonly id = "supabase-storage" as const;

  constructor(
    private readonly options: {
      url: string;
      serviceRole: string;
      bucket?: string;
    },
  ) {}

  async pin(files: readonly PinFile[]): Promise<PinResult> {
    if (files.length === 0) {
      throw new Error("nothing to pin");
    }

    const hash = createHash("sha256");
    const sorted = [...files].sort((a, b) => a.path.localeCompare(b.path));

    for (const file of sorted) {
      hash.update(file.path);
      hash.update(file.bytes);
    }

    const cid = `bafy${hash.digest("hex").slice(0, 50)}`;
    const bucket = this.options.bucket ?? "pins";

    for (const file of files) {
      const response = await fetch(
        `${this.options.url}/storage/v1/object/${bucket}/${cid}/${file.path}`,
        {
          method: "POST",
          headers: {
            apikey: this.options.serviceRole,
            Authorization: `Bearer ${this.options.serviceRole}`,
            "Content-Type": file.contentType ?? "application/octet-stream",
            "x-upsert": "true",
          },
          body: Buffer.from(file.bytes),
        },
      );

      if (!response.ok) {
        throw new Error(
          `supabase pin failed for ${file.path}: ${response.status} ${(await response.text()).slice(0, 200)}`,
        );
      }
    }

    return { cid, uri: `ipfs://${cid}`, backend: this.id };
  }
}
