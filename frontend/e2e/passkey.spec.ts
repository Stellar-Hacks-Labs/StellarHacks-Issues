import { createServer } from "node:http";
import { test, expect } from "@playwright/test";

/**
 * A virtual authenticator can create a passkey and answer a get ceremony.
 *
 * The live journeys skip without a seeded instance. This one does not need
 * the chain: it proves the browser path the create flow uses, with Playwright's
 * virtual WebAuthn authenticator in place of a device.
 */

test("a virtual authenticator creates a passkey and signs a challenge", async ({ page, context }) => {
  const server = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "text/html" });
    response.end("<!doctype html><title>passkey</title><p>ready</p>");
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "localhost", () => resolve());
  });

  const address = server.address();

  if (address === null || typeof address === "string") {
    throw new Error("the harness did not bind a port");
  }

  try {
    const client = await context.newCDPSession(page);
    await client.send("WebAuthn.enable");
    await client.send("WebAuthn.addVirtualAuthenticator", {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    });

    await page.goto(`http://localhost:${address.port}/`);

    const created = await page.evaluate(async () => {
      const challenge = crypto.getRandomValues(new Uint8Array(32));
      const credential = (await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: "StelHacks", id: "localhost" },
          user: {
            id: crypto.getRandomValues(new Uint8Array(16)),
            name: "participant",
            displayName: "participant",
          },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }],
          authenticatorSelection: { residentKey: "preferred", userVerification: "preferred" },
        },
      })) as PublicKeyCredential | null;

      if (credential === null) {
        return null;
      }

      const assertion = (await navigator.credentials.get({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          rpId: "localhost",
          allowCredentials: [{ type: "public-key", id: credential.rawId }],
          userVerification: "preferred",
        },
      })) as PublicKeyCredential | null;

      return {
        created: credential.id.length > 0,
        signed: assertion !== null && assertion.id === credential.id,
      };
    });

    expect(created).toEqual({ created: true, signed: true });
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
