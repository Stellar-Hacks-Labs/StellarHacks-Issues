// @vitest-environment node
import { Address, Keypair, xdr } from "@stellar/stellar-sdk/base";
import { expect, test } from "vitest";
import { canonicalManifest, evidenceLinks, isAppealOpen, sha256, type AppealManifest } from "../lib/appeal-material";
import { indexCases } from "../lib/appeal-events";

test("appeal window closes exactly on the configured boundary", () => {
  const opened = "2026-12-22T00:00:00Z";
  expect(isAppealOpen(opened, 60, Date.parse(opened) - 1)).toBe(false);
  expect(isAppealOpen(opened, 60, Date.parse(opened) + 59_999)).toBe(true);
  expect(isAppealOpen(opened, 60, Date.parse(opened) + 60_000)).toBe(false);
  expect(isAppealOpen(opened, 0, Date.parse(opened))).toBe(false);
});

test("evidence hashes are stable across JSONB ordering and change with file bytes", async () => {
  const fileHash = await sha256(new Uint8Array([4, 5, 6]).buffer);
  const manifest: AppealManifest = {
    actor: "wallet", contract: "contract", team: 1, kind: "appeal", version: 1, text: "Reply",
    links: evidenceLinks("https://example.com\r\nhttps://example.com/"),
    files: [{ sha256: fileHash, bytes: 3, name: "evidence.txt" }],
  };
  const encoded = canonicalManifest(manifest);
  expect(canonicalManifest({ ...manifest, files: [{ name: "evidence.txt", bytes: 3, sha256: fileHash }] })).toBe(encoded);
  expect(encoded).toContain(fileHash);
  expect(await sha256(new Uint8Array([4, 5, 7]).buffer)).not.toBe(fileHash);
  expect(() => evidenceLinks("javascript:alert(1)")).toThrow("HTTPS");
});

test("an indexed decision retains the evidence hash and votes on the proof timeline", () => {
  const wallet = Keypair.random().publicKey();
  const address = Address.fromString(wallet).toScVal();
  const digest = new Uint8Array(32).fill(2);
  const occurred_at = "2026-12-22T00:00:00Z";
  const event = (name: string, fields: Record<string, xdr.ScVal>) => ({
    name, occurred_at,
    payload: {
      topics: [xdr.ScVal.scvSymbol(name).toXdr("base64"), xdr.ScVal.scvU32(4).toXdr("base64")],
      value: xdr.ScVal.scvMap(Object.entries(fields).map(([key, val]) =>
        new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(key), val }))).toXdr("base64"),
    },
  });
  const [appeal] = indexCases([
    event("disqualification_opened", { reason: xdr.ScVal.scvBytes(new Uint8Array(32).fill(1)) }),
    event("appeal_submitted", { member: address, appeal: xdr.ScVal.scvBytes(digest) }),
    event("disqualification_approved", { judge: address, approvals: xdr.ScVal.scvU32(1) }),
    event("disqualification_resolved", { upheld: xdr.ScVal.scvBool(true), approvals: xdr.ScVal.scvU32(1) }),
  ]);
  expect(appeal?.evidence).toMatchObject({ digest: "02".repeat(32), member: wallet });
  expect(appeal?.votes).toEqual([{ judge: wallet, at: occurred_at }]);
  expect(appeal?.decision).toMatchObject({ upheld: true, approvals: 1 });
});
