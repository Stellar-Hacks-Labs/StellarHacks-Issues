/**
 * Public vote delegations, read from the contract that recorded them.
 *
 * The proof page lists these so a reader can recompute delegated weight
 * without trusting a tally the page invented.
 */

export interface Delegation {
  voter: string;
  delegate: string;
}

export async function delegationsOf(contractId: string): Promise<Delegation[]> {
  const rpcUrl = process.env["NEXT_PUBLIC_STELLAR_RPC_URL"];
  const passphrase = process.env["NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE"];

  if (rpcUrl === undefined || passphrase === undefined) {
    return [];
  }

  const [{ Account, Contract, TransactionBuilder, BASE_FEE, scValToNative }, rpc] =
    await Promise.all([import("@stellar/stellar-sdk/base"), import("@stellar/stellar-sdk/rpc")]);

  const tx = new TransactionBuilder(
    new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0"),
    { fee: BASE_FEE, networkPassphrase: passphrase },
  )
    .addOperation(new Contract(contractId).call("delegations"))
    .setTimeout(30)
    .build();

  const simulated = await new rpc.Server(rpcUrl).simulateTransaction(tx);
  if (rpc.Api.isSimulationError(simulated) || simulated.result === undefined) {
    return [];
  }

  const held = scValToNative(simulated.result.retval);
  if (!Array.isArray(held)) {
    return [];
  }

  return held.flatMap((entry) => {
    if (!Array.isArray(entry) || entry.length < 2) {
      return [];
    }
    return [{ voter: String(entry[0]), delegate: String(entry[1]) }];
  });
}
