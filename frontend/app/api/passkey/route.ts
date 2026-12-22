import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import { currentUser } from "../../../lib/supabase/server";

/**
 * Deploying a passkey wallet and paying for the calls it makes.
 *
 * A person who arrived with only a Google account has no XLM, so they cannot
 * be the source of a transaction. This route holds the sponsor key, which is
 * why it never runs in the browser. It will deploy this repository's account
 * wasm and it will submit an invocation whose source is the sponsor; it will
 * not sign an arbitrary payment out of the sponsor's account.
 */

const rpcUrl = process.env["NEXT_PUBLIC_STELLAR_RPC_URL"];
const passphrase = process.env["NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE"];
const sponsorSecret = process.env["PASSKEY_SPONSOR_SECRET"];

const TESTNET = "Test SDF Network ; September 2015";

let uploaded: string | null = null;

export async function GET() {
  if (!configured()) {
    return NextResponse.json({ error: "passkey wallets are not configured" }, { status: 503 });
  }

  const { Keypair } = await import("@stellar/stellar-sdk/base");

  return NextResponse.json({
    sponsor: Keypair.fromSecret(sponsorSecret!).publicKey(),
    network: "testnet",
  });
}

export async function POST(request: Request) {
  if (!configured()) {
    return NextResponse.json({ error: "passkey wallets are not configured" }, { status: 503 });
  }

  const user = await currentUser();

  if (user === null) {
    return NextResponse.json({ error: "sign in first" }, { status: 401 });
  }

  let body: {
    action?: string;
    publicKey?: string;
    rpIdHash?: string;
    xdr?: string;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "unreadable" }, { status: 400 });
  }

  if (body.action === "deploy") {
    return deploy(String(body.publicKey ?? ""), String(body.rpIdHash ?? ""));
  }

  if (body.action === "submit") {
    return submit(String(body.xdr ?? ""));
  }

  return NextResponse.json({ error: "unknown action" }, { status: 400 });
}

function configured(): boolean {
  return (
    rpcUrl !== undefined &&
    passphrase === TESTNET &&
    sponsorSecret !== undefined &&
    sponsorSecret.length > 0
  );
}

async function deploy(publicKeyHex: string, rpIdHashHex: string) {
  if (!/^[0-9a-f]{130}$/.test(publicKeyHex) || !publicKeyHex.startsWith("04")) {
    return NextResponse.json({ error: "that is not a passkey public key" }, { status: 400 });
  }

  if (!/^[0-9a-f]{64}$/.test(rpIdHashHex)) {
    return NextResponse.json({ error: "that is not a relying party hash" }, { status: 400 });
  }

  try {
    const wasm = await wasmBytes();
    const wasmHash = await ensureWasm(wasm);
    const [{ Keypair, Address, Operation, TransactionBuilder, BASE_FEE, xdr, hash }, rpc] =
      await Promise.all([import("@stellar/stellar-sdk/base"), import("@stellar/stellar-sdk/rpc")]);

    const sponsor = Keypair.fromSecret(sponsorSecret!);
    const server = new rpc.Server(rpcUrl!);
    const account = await server.getAccount(sponsor.publicKey());
    const salt = hash(Buffer.from(publicKeyHex, "hex"));

    const built = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: passphrase! })
      .addOperation(
        Operation.createCustomContract({
          address: Address.fromString(sponsor.publicKey()),
          wasmHash: Buffer.from(wasmHash, "hex"),
          salt,
          constructorArgs: [
            xdr.ScVal.scvBytes(Buffer.from(publicKeyHex, "hex")),
            xdr.ScVal.scvBytes(Buffer.from(rpIdHashHex, "hex")),
          ],
        }),
      )
      .setTimeout(180)
      .build();

    const simulated = await server.simulateTransaction(built);

    if (rpc.Api.isSimulationError(simulated)) {
      return NextResponse.json({ error: simulated.error.slice(0, 200) }, { status: 502 });
    }

    const prepared = rpc.assembleTransaction(built, simulated).build();
    prepared.sign(sponsor);

    const sent = await server.sendTransaction(prepared);

    if (sent.status === "ERROR") {
      return NextResponse.json({ error: "the network refused the deployment" }, { status: 502 });
    }

    const settled = await server.pollTransaction(sent.hash, {
      attempts: 30,
      sleepStrategy: () => 1000,
    });

    if (settled.status !== "SUCCESS" || settled.returnValue === undefined) {
      return NextResponse.json({ error: "the smart wallet was not deployed" }, { status: 502 });
    }

    const contractId = Address.fromScVal(settled.returnValue as never).toString();

    return NextResponse.json({ contractId, hash: sent.hash });
  } catch (thrown) {
    const said = thrown instanceof Error ? thrown.message : "deploy failed";

    return NextResponse.json({ error: said.slice(0, 200) }, { status: 502 });
  }
}

async function submit(xdr64: string) {
  try {
    const [{ Keypair, TransactionBuilder }, rpc] = await Promise.all([
      import("@stellar/stellar-sdk/base"),
      import("@stellar/stellar-sdk/rpc"),
    ]);

    const sponsor = Keypair.fromSecret(sponsorSecret!);
    const parsed = TransactionBuilder.fromXDR(xdr64, passphrase!);

    if (!("source" in parsed) || parsed.source !== sponsor.publicKey() || !("sign" in parsed)) {
      return NextResponse.json({ error: "the sponsor is not the source of that transaction" }, { status: 400 });
    }

    const tx = parsed as import("@stellar/stellar-sdk/base").Transaction;

    if (tx.operations.length !== 1 || tx.operations[0]?.type !== "invokeHostFunction") {
      return NextResponse.json({ error: "only a contract invocation can be sponsored" }, { status: 400 });
    }

    const server = new rpc.Server(rpcUrl!);
    const simulated = await server.simulateTransaction(tx);

    if (rpc.Api.isSimulationError(simulated)) {
      return NextResponse.json({ error: simulated.error.slice(0, 200) }, { status: 502 });
    }

    const prepared = rpc.assembleTransaction(tx, simulated).build();
    prepared.sign(sponsor);

    const sent = await server.sendTransaction(prepared);

    if (sent.status === "ERROR") {
      return NextResponse.json({ error: "the network refused the transaction" }, { status: 502 });
    }

    const settled = await server.pollTransaction(sent.hash, {
      attempts: 30,
      sleepStrategy: () => 1000,
    });

    if (settled.status !== "SUCCESS") {
      return NextResponse.json({ error: "the transaction did not succeed" }, { status: 502 });
    }

    return NextResponse.json({ hash: sent.hash });
  } catch (thrown) {
    const said = thrown instanceof Error ? thrown.message : "submit failed";

    return NextResponse.json({ error: said.slice(0, 200) }, { status: 502 });
  }
}

async function wasmBytes(): Promise<Buffer> {
  const file = path.join(process.cwd(), "..", "contracts", "target", "wasm32v1-none", "release", "passkey_account.wasm");

  return readFile(file);
}

async function ensureWasm(wasm: Buffer): Promise<string> {
  const digest = createHash("sha256").update(wasm).digest("hex");

  if (uploaded === digest) {
    return digest;
  }

  const [{ Keypair, Operation, TransactionBuilder, BASE_FEE }, rpc] = await Promise.all([
    import("@stellar/stellar-sdk/base"),
    import("@stellar/stellar-sdk/rpc"),
  ]);

  const sponsor = Keypair.fromSecret(sponsorSecret!);
  const server = new rpc.Server(rpcUrl!);
  const account = await server.getAccount(sponsor.publicKey());

  const built = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: passphrase! })
    .addOperation(Operation.uploadContractWasm({ wasm }))
    .setTimeout(180)
    .build();

  const simulated = await server.simulateTransaction(built);

  if (!rpc.Api.isSimulationError(simulated)) {
    const prepared = rpc.assembleTransaction(built, simulated).build();
    prepared.sign(sponsor);
    const sent = await server.sendTransaction(prepared);

    if (sent.status !== "ERROR") {
      await server.pollTransaction(sent.hash, { attempts: 30, sleepStrategy: () => 1000 });
    }
  }

  uploaded = digest;

  return digest;
}
