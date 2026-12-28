/**
 * Signing as a passkey wallet: messages, authorization entries, sponsored sends.
 *
 * A contract account is never the source of a transaction, because it has no
 * sequence number. The sponsor is. What the passkey signs is the authorization
 * payload Soroban already hashed, wrapped as the signature struct the account
 * contract expects.
 */

import { isContractAddress } from "../address";
import { assertPasskey, assertPasskeyPayload } from "./browser";
import { fromBase64Url } from "./encoding";
import { readPasskeySession } from "./session";

export function signingWithPasskey(address?: string): boolean {
  const session = readPasskeySession();

  if (session === null) {
    return false;
  }

  return address === undefined || address === session.contractId;
}

export async function proveWithPasskey(message: string): Promise<string> {
  const assertion = await assertPasskey(message);
  const json = new TextEncoder().encode(JSON.stringify(assertion));
  let binary = "";

  for (const byte of json) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary);
}

export async function proveWithPasskeyHex(message: string): Promise<string> {
  const raw = atob(await proveWithPasskey(message));
  let out = "";

  for (let index = 0; index < raw.length; index += 1) {
    out += raw.charCodeAt(index).toString(16).padStart(2, "0");
  }

  return out;
}

export async function signatureScValFor(payload: Uint8Array) {
  const { xdr } = await import("@stellar/stellar-sdk/base");
  const assertion = await assertPasskeyPayload(payload);

  /* Contract structs are maps with symbol keys. A plain object would encode as
     string keys and `__check_auth` would refuse the signature as the wrong type. */
  return xdr.ScVal.scvMap([
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("authenticator_data"),
      val: xdr.ScVal.scvBytes(Buffer.from(fromBase64Url(assertion.authenticatorData))),
    }),
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("client_data_json"),
      val: xdr.ScVal.scvBytes(Buffer.from(fromBase64Url(assertion.clientDataJSON))),
    }),
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("signature"),
      val: xdr.ScVal.scvBytes(Buffer.from(fromBase64Url(assertion.signature))),
    }),
  ]);
}

export async function sponsoredInvoke(
  contractId: string,
  method: string,
  args: import("@stellar/stellar-sdk/base").xdr.ScVal[],
  from: string,
): Promise<{ ok: true; hash: string } | { ok: false; why: string; refused: boolean }> {
  const rpcUrl = process.env["NEXT_PUBLIC_STELLAR_RPC_URL"];
  const passphrase = process.env["NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE"];

  if (rpcUrl === undefined || passphrase === undefined) {
    return { ok: false, why: "this deployment is not pointed at a network", refused: false };
  }

  if (!isContractAddress(from) || !signingWithPasskey(from)) {
    return { ok: false, why: "this passkey wallet is not the one connected", refused: false };
  }

  try {
    const [{ TransactionBuilder, BASE_FEE, authorizeEntry, inspectAuthEntry, Operation, Contract }, rpc] =
      await Promise.all([import("@stellar/stellar-sdk/base"), import("@stellar/stellar-sdk/rpc")]);

    const setup = await fetch("/api/passkey");
    const ready = (await setup.json()) as { sponsor?: string; error?: string };

    if (!setup.ok || ready.sponsor === undefined) {
      return { ok: false, why: ready.error ?? "passkey wallets are not configured", refused: false };
    }

    const server = new rpc.Server(rpcUrl);
    const sponsor = await server.getAccount(ready.sponsor);

    const built = new TransactionBuilder(sponsor, { fee: BASE_FEE, networkPassphrase: passphrase })
      .addOperation(new Contract(contractId).call(method, ...args))
      .setTimeout(180)
      .build();

    const simulated = await server.simulateTransaction(built);

    if (rpc.Api.isSimulationError(simulated)) {
      return { ok: false, why: simulated.error, refused: false };
    }

    const latest = await server.getLatestLedger();
    const prepared = rpc.assembleTransaction(built, simulated).build();
    const operation = prepared.operations[0];

    if (operation === undefined || operation.type !== "invokeHostFunction") {
      return { ok: false, why: "the sponsored call was not a contract invocation", refused: false };
    }

    const signedAuth = await Promise.all(
      (operation.auth ?? []).map(async (entry) => {
        const info = inspectAuthEntry(entry);

        if (info.address !== from) {
          return entry;
        }

        return authorizeEntry(
          entry,
          async (_preimage, payload) => ({
            signatureScVal: await signatureScValFor(payload),
            address: from,
          }),
          latest.sequence + 100,
          passphrase,
          from,
        );
      }),
    );

    const withAuth = new TransactionBuilder(await server.getAccount(ready.sponsor), {
      fee: prepared.fee,
      networkPassphrase: passphrase,
    })
      .addOperation(
        Operation.invokeHostFunction({
          func: operation.func,
          auth: signedAuth,
        }),
      )
      .setTimeout(180)
      .build();

    /*
      Signed entries carry a nonce the first simulation invented. The second
      pass records the nonce that was actually signed, which is the footprint
      the network will check.
    */
    const enforced = await server.simulateTransaction(withAuth);

    if (rpc.Api.isSimulationError(enforced)) {
      return { ok: false, why: enforced.error, refused: false };
    }

    const readyTx = rpc.assembleTransaction(withAuth, enforced).build();

    const submitted = await fetch("/api/passkey", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "submit", xdr: readyTx.toXDR() }),
    });

    const said = (await submitted.json()) as { hash?: string; error?: string };

    if (!submitted.ok || said.hash === undefined) {
      return { ok: false, why: said.error ?? "the sponsor refused the transaction", refused: false };
    }

    const settled = await server.pollTransaction(said.hash, {
      attempts: 30,
      sleepStrategy: () => 1000,
    });

    if (settled.status !== "SUCCESS") {
      return { ok: false, why: String(settled.status), refused: false };
    }

    return { ok: true, hash: said.hash };
  } catch (thrown) {
    const said = thrown instanceof Error ? thrown.message : String(thrown);
    const declined = /reject|denied|declined|cancel|user closed|not created|did not sign/i.test(said);

    return { ok: false, why: said, refused: declined };
  }
}
