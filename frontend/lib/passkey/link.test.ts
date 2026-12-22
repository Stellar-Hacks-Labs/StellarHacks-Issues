import { describe, expect, it } from "vitest";

import { proofHolds } from "../wallet-proof";
import { assertionHex, softwarePasskey } from "./software";
import { assertionHolds, decodeAssertion } from "./verify";

/**
 * Linking a smart wallet is only as strong as this check.
 *
 * The route writes `wallet_links` after it. If a signature from a key the
 * contract does not hold were accepted here, anybody could attach somebody
 * else's address to their profile.
 */

const ADDRESS = "CAURPTIPWAPOYRAQV5RVMV4QDTQUI5UJDCIYDASBCSFINPSEKCS5N5ZG";
const MESSAGE = "stelhacks.v1.link:test-nonce";

describe("linking a passkey wallet", () => {
  it("accepts an assertion from the key the account holds", async () => {
    const key = softwarePasskey();
    const assertion = await key.assert(MESSAGE);

    expect(
      await assertionHolds({
        publicKey: key.publicKey,
        message: MESSAGE,
        assertion,
        rpId: key.rpId,
        origin: key.origin,
      }),
    ).toBe(true);
  });

  it("refuses an assertion from a different passkey", async () => {
    const owner = softwarePasskey();
    const stranger = softwarePasskey();
    const assertion = await stranger.assert(MESSAGE);

    expect(
      await assertionHolds({
        publicKey: owner.publicKey,
        message: MESSAGE,
        assertion,
      }),
    ).toBe(false);
  });

  it("refuses an assertion over a challenge the server did not issue", async () => {
    const key = softwarePasskey();
    const assertion = await key.assert("stelhacks.v1.link:some-other-nonce");

    expect(
      await assertionHolds({
        publicKey: key.publicKey,
        message: MESSAGE,
        assertion,
      }),
    ).toBe(false);
  });

  it("cannot attach a contract address with a classic signature encoding", async () => {
    expect(await proofHolds(ADDRESS, MESSAGE, "ab".repeat(64))).toBe(false);
  });

  it("accepts the posted assertion only for the key the account holds", async () => {
    const { passkeySigned } = await import("./verify");
    const owner = softwarePasskey();
    const stranger = softwarePasskey();
    const honest = assertionHex(await owner.assert(MESSAGE));
    const forged = assertionHex(await stranger.assert(MESSAGE));

    expect(await passkeySigned(ADDRESS, MESSAGE, honest, owner.publicKey)).toBe(true);
    expect(await passkeySigned(ADDRESS, MESSAGE, forged, owner.publicKey)).toBe(false);
  });

  it("reads the assertion out of the hex the browser posts", async () => {
    const key = softwarePasskey();
    const assertion = await key.assert(MESSAGE);

    expect(decodeAssertion(assertionHex(assertion))).toEqual(assertion);
  });
});
