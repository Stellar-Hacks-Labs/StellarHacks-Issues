/**
 * Milestone decisions, read from the contract that recorded them.
 *
 * The proof page shows every evidence submission, approval, rejection and
 * payment in the order the contract wrote them. Nothing here is mirrored into
 * our own database, so a reader checking the page is checking the chain.
 */

const rpcUrl = process.env["NEXT_PUBLIC_STELLAR_RPC_URL"];
const passphrase = process.env["NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE"];

export interface MilestoneDecision {
  track: string;
  rank: number;
  index: number;
  kind: number;
  reason: string;
}

const KINDS = ["", "evidence", "approved", "rejected", "paid", "expired"] as const;

export function kindOf(kind: number): string {
  return KINDS[kind] ?? "recorded";
}

export async function milestoneDecisionsOf(contractId: string): Promise<MilestoneDecision[]> {
  if (rpcUrl === undefined || passphrase === undefined) {
    return [];
  }

  const [{ Account, Contract, TransactionBuilder, BASE_FEE, scValToNative }, rpc] =
    await Promise.all([
      import("@stellar/stellar-sdk/base"),
      import("@stellar/stellar-sdk/rpc"),
    ]);

  try {
    const contract = new Contract(contractId);
    const nobody = new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0");
    const tx = new TransactionBuilder(nobody, { fee: BASE_FEE, networkPassphrase: passphrase })
      .addOperation(contract.call("milestone_decisions"))
      .setTimeout(30)
      .build();
    const simulated = await new rpc.Server(rpcUrl).simulateTransaction(tx);

    if (rpc.Api.isSimulationError(simulated) || simulated.result === undefined) {
      return [];
    }

    const raw = scValToNative(simulated.result.retval);
    if (!Array.isArray(raw)) {
      return [];
    }

    return raw.flatMap((entry) => {
      if (!Array.isArray(entry) || entry.length < 5) {
        return [];
      }

      const reason = entry[4];
      const hex =
        reason instanceof Uint8Array
          ? Buffer.from(reason).toString("hex")
          : typeof reason === "string"
            ? reason
            : "";

      return [
        {
          track: String(entry[0] ?? ""),
          rank: Number(entry[1] ?? 0),
          index: Number(entry[2] ?? 0),
          kind: Number(entry[3] ?? 0),
          reason: hex,
        },
      ];
    });
  } catch {
    return [];
  }
}
