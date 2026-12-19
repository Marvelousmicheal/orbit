import {
  Account,
  BASE_FEE,
  Contract,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  type contract,
} from "@stellar/stellar-sdk";
import { Client, type Circle, type Stats } from "../contracts/circle";
import { config } from "./config";
import { wallet } from "./wallet";

export type { Circle, Stats, MemberInfo } from "../contracts/circle";

const server = new rpc.Server(config.rpcUrl);

/**
 * A contract client. For a regular wallet, transactions are sourced from the
 * wallet's account; for a passkey account (a contract address) there is no
 * source account here, because the relayer supplies one and pays the fee.
 */
export function circleClient(sourceAccount?: string): Client {
  return new Client({
    contractId: config.contractId,
    networkPassphrase: config.networkPassphrase,
    rpcUrl: config.rpcUrl,
    publicKey: sourceAccount,
    signTransaction: wallet.signTransaction,
  });
}

/**
 * The result of a read-only call. When the contract fails (for example a
 * circle that doesn't exist), the generated client returns an `Err` value
 * instead of throwing; turn that into an error carrying the contract's code.
 */
function read<T>(tx: contract.AssembledTransaction<T>): T {
  const result = tx.result as unknown;
  if (result && typeof (result as { isErr?: () => boolean }).isErr === "function" && (result as { isErr: () => boolean }).isErr()) {
    const sim = tx.simulation as { error?: string } | undefined;
    throw new Error(sim?.error ?? "The contract couldn't answer this request.");
  }
  return tx.result;
}

export async function fetchCircle(id: number): Promise<Circle> {
  return read(await circleClient().get_circle({ circle_id: id }));
}

/** Newest first. Reads at most `limit` circles. */
export async function fetchRecentCircles(limit = 24): Promise<Circle[]> {
  const client = circleClient();
  const count = read(await client.circle_count());
  const ids = Array.from({ length: Math.min(count, limit) }, (_, i) => count - 1 - i);
  const results = await Promise.allSettled(ids.map((id) => fetchCircle(id)));
  return results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
}

/** A member's track record across every Orbit circle. */
export async function fetchStats(member: string): Promise<Stats> {
  return read(await circleClient().stats({ member }));
}

export async function fetchUnpaid(id: number): Promise<string[]> {
  return read(await circleClient().unpaid({ circle_id: id }));
}

/**
 * Build a contract call, have the signed-in person approve it, submit it, and
 * return the contract's return value once it lands on-chain.
 *
 *   const id = await send((c) => c.create_circle({ ... }));
 */
export async function send<T>(build: (client: Client) => Promise<contract.AssembledTransaction<T>>): Promise<T> {
  const session = wallet.session();
  if (!session) throw new Error("Sign in first.");

  const client = circleClient(session.kind === "wallet" ? session.address : undefined);
  const tx = await build(client);
  const hash = await wallet.submit(tx as contract.AssembledTransaction<unknown>);

  const landed = await server.pollTransaction(hash, { attempts: 30 });
  if (landed.status === rpc.Api.GetTransactionStatus.NOT_FOUND) {
    throw new Error("The network hasn't confirmed this yet. Wait a moment, then refresh the page to check.");
  }
  if (landed.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    throw new Error(`Transaction ${hash.slice(0, 8)}… did not succeed (${landed.status}).`);
  }
  const method = tx.options.method;
  return landed.returnValue ? (client.spec.funcResToNative(method, landed.returnValue) as T) : (undefined as T);
}

/** Read-only token balance (any SEP-41 token, including XLM and USDC). */
export async function fetchBalance(tokenId: string, address: string): Promise<bigint> {
  const tx = new TransactionBuilder(new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0"), {
    fee: BASE_FEE,
    networkPassphrase: config.networkPassphrase,
  })
    .addOperation(new Contract(tokenId).call("balance", nativeToScVal(address, { type: "address" })))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim) || !sim.result) return 0n;
  return BigInt(scValToNative(sim.result.retval));
}
