import { StellarWalletsKit, KitEventType, Networks } from "@creit.tech/stellar-wallets-kit";
import { defaultModules } from "@creit.tech/stellar-wallets-kit/modules/utils";
import { SmartAccountKit, IndexedDBStorage } from "smart-account-kit";
import type { contract } from "@stellar/stellar-sdk";
import { config } from "./config";

/**
 * Two ways to be signed in:
 *
 * - "passkey": a smart-account wallet secured by the device's fingerprint or
 *   face ID (Smart Account Kit). No recovery phrase, and no XLM needed for
 *   fees: transactions go through Orbit's fee sponsor (server/relayer.mjs).
 * - "wallet": a regular Stellar wallet extension (Varial/Freighter, xBull,
 *   LOBSTR, …) via Stellar Wallets Kit. The wallet pays its own fees.
 *
 * The rest of the app only uses `wallet.session()` and `wallet.submit()`.
 */
export type SessionKind = "passkey" | "wallet";
export type Session = { kind: SessionKind; address: string };

const STORAGE_KEY = "orbit:session";

// ---- Regular wallets ---------------------------------------------------------
StellarWalletsKit.init({
  modules: defaultModules(),
  network: config.networkPassphrase as Networks,
});

// ---- Passkey smart accounts --------------------------------------------------
const passkeys = new SmartAccountKit({
  rpcUrl: config.rpcUrl,
  networkPassphrase: config.networkPassphrase,
  accountWasmHash: config.passkey.accountWasmHash,
  webauthnVerifierAddress: config.passkey.webauthnVerifierAddress,
  relayerUrl: new URL(config.passkey.relayerUrl, window.location.origin).href,
  storage: new IndexedDBStorage(),
  rpName: "Orbit",
});

// ---- Session state -----------------------------------------------------------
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

  /**
   * Create a new passkey account. The browser asks for a fingerprint or face
   * scan, then the wallet is deployed (fee sponsored) and, on testnet, topped
   * up with test XLM so the person can try a circle straight away.
   */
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

  /** Sign in with an existing passkey. */
  async signInWithPasskey(): Promise<Session> {
    const result = await passkeys.connectWallet({ prompt: true });
    if (!result) throw new Error("No Orbit account found for that passkey.");
    const session: Session = { kind: "passkey", address: result.contractId };
    set(session);
    return session;
  },

  /** Connect a regular Stellar wallet extension. */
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
   * Approve and submit a contract call built by the Orbit client.
   * Passkey: the passkey signs the authorization; the relayer pays the fee.
   * Wallet: the extension signs the whole transaction and pays the fee.
   * Returns the transaction hash.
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
