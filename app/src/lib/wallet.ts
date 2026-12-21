import { StellarWalletsKit, KitEventType, Networks } from "@creit.tech/stellar-wallets-kit";
import { defaultModules } from "@creit.tech/stellar-wallets-kit/modules/utils";
import { SmartAccountKit, IndexedDBStorage } from "smart-account-kit";
import type { contract } from "@stellar/stellar-sdk";
import { config } from "./config";

/**
 * Two ways to sign in: a passkey smart account (Smart Account Kit; fees paid by
 * server/relayer.mjs) or a regular wallet extension (Stellar Wallets Kit; pays
 * its own fees). The rest of the app only uses `session()` and `submit()`.
 */
export type SessionKind = "passkey" | "wallet";
export type Session = { kind: SessionKind; address: string };

const STORAGE_KEY = "orbit:session";

// Regular wallets
StellarWalletsKit.init({
  modules: defaultModules(),
  network: config.networkPassphrase as Networks,
});

// Passkey smart accounts
const passkeys = new SmartAccountKit({
  rpcUrl: config.rpcUrl,
  networkPassphrase: config.networkPassphrase,
  accountWasmHash: config.passkey.accountWasmHash,
  webauthnVerifierAddress: config.passkey.webauthnVerifierAddress,
  relayerUrl: new URL(config.passkey.relayerUrl, window.location.origin).href,
  storage: new IndexedDBStorage(),
  rpName: "Orbit",
});

// Session state
type Listener = (session: Session | undefined) => void;
const listeners = new Set<Listener>();

function load(): Session | undefined {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    return s?.address && (s.kind === "passkey" || s.kind === "wallet") ? s : undefined;
  } catch {
    return undefined;
  }
}

let current = load();

function set(session: Session | undefined) {
  current = session;
  if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  else localStorage.removeItem(STORAGE_KEY);
  listeners.forEach((l) => l(session));
}

StellarWalletsKit.on(KitEventType.DISCONNECT, () => {
  if (current?.kind === "wallet") set(undefined);
});

type AnyTx = contract.AssembledTransaction<unknown>;

export const wallet = {
  session: () => current,

  onChange(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  /** On page load: quietly reconnect a passkey session (no prompt). */
  async restore() {
    if (current?.kind !== "passkey") return;
    try {
      const restored = await passkeys.connectWallet();
      if (!restored) set(undefined);
    } catch {
      set(undefined);
    }
  },

  /** Deploys the wallet (fee sponsored) and, on testnet, funds it with test XLM. */
  async createPasskey(name: string): Promise<Session> {
    const created = await passkeys.createWallet("Orbit", name, {
      autoSubmit: true,
      autoFund: config.isTestnet,
      nativeTokenContract: config.nativeTokenId,
    });
    if (created.submitResult && !created.submitResult.success) {
      throw new Error(created.submitResult.error.message);
    }
    const session: Session = { kind: "passkey", address: created.contractId };
    set(session);
    return session;
  },

  async signInWithPasskey(): Promise<Session> {
    const result = await passkeys.connectWallet({ prompt: true });
    if (!result) throw new Error("No Orbit account found for that passkey.");
    const session: Session = { kind: "passkey", address: result.contractId };
    set(session);
    return session;
  },

  async connectExtension(): Promise<Session> {
    const { address } = await StellarWalletsKit.authModal();
    const session: Session = { kind: "wallet", address };
    set(session);
    return session;
  },

  async disconnect() {
    if (current?.kind === "passkey") await passkeys.disconnect();
    else if (current?.kind === "wallet") await StellarWalletsKit.disconnect().catch(() => {});
    set(undefined);
  },

  /** Testnet only: add 10,000 test XLM to a passkey account. */
  async addTestFunds() {
    const result = await passkeys.fundWallet(config.nativeTokenId);
    if (!result.success) throw new Error(result.error.message);
  },

  /**
   * Returns the transaction hash. A passkey signs only the authorization and the
   * relayer pays; a wallet extension signs the whole transaction and pays.
   */
  async submit(tx: AnyTx): Promise<string> {
    if (!current) throw new Error("Sign in first.");
    if (current.kind === "passkey") {
      const result = await passkeys.signAndSubmit(tx);
      if (!result.success) throw new Error(result.error.message);
      return result.hash;
    }
    const sent = await tx.signAndSend();
    const hash = sent.sendTransactionResponse?.hash;
    if (!hash) throw new Error("The transaction was not submitted.");
    return hash;
  },

  /** Matches the `signTransaction` shape the generated contract client expects. */
  async signTransaction(xdr: string, opts?: { networkPassphrase?: string; address?: string }) {
    return StellarWalletsKit.signTransaction(xdr, {
      networkPassphrase: opts?.networkPassphrase ?? config.networkPassphrase,
      address: opts?.address ?? current?.address,
    });
  },
};
