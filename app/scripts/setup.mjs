// Prepare app/.env.local so `npm run demo` works on a fresh clone, with only
// Node installed:
//
//   1. Copy .env.example (which points at the live testnet contract).
//   2. Create a testnet account to pay fees for passkey users, fund it with
//      Friendbot, and save its secret key as RELAYER_SECRET.
//
// Safe to run again: existing settings are kept. The secret key is written to
// .env.local (git-ignored) and never printed.
import { existsSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Keypair, rpc } from "@stellar/stellar-sdk";

const APP = fileURLToPath(new URL("..", import.meta.url));
const EXAMPLE = `${APP}.env.example`;
const LOCAL = `${APP}.env.local`;
const FRIENDBOT = "https://friendbot.stellar.org";

if (!existsSync(LOCAL)) {
  copyFileSync(EXAMPLE, LOCAL);
  console.log("Created app/.env.local from .env.example");
}

let text = readFileSync(LOCAL, "utf8");
const get = (key) => text.match(new RegExp(`^${key}=(.*)$`, "m"))?.[1].trim() ?? "";
const set = (key, value) => {
  text = new RegExp(`^${key}=`, "m").test(text)
    ? text.replace(new RegExp(`^${key}=.*$`, "m"), `${key}=${value}`)
    : `${text.trimEnd()}\n${key}=${value}\n`;
  writeFileSync(LOCAL, text);
};

// An older .env.local may predate the contract ID default.
if (!get("VITE_CIRCLE_CONTRACT_ID")) {
  const fromExample = readFileSync(EXAMPLE, "utf8").match(/^VITE_CIRCLE_CONTRACT_ID=(.*)$/m)?.[1].trim();
  if (fromExample) set("VITE_CIRCLE_CONTRACT_ID", fromExample);
}
if (!get("VITE_CIRCLE_CONTRACT_ID")) {
  console.error("No VITE_CIRCLE_CONTRACT_ID in app/.env.local. Deploy one with ./scripts/deploy-testnet.sh.");
  process.exit(1);
}

const server = new rpc.Server(get("VITE_RPC_URL") || "https://soroban-testnet.stellar.org");
const exists = (publicKey) =>
  server.getAccount(publicKey).then(
    () => true,
    () => false,
  );

async function fund(publicKey) {
  const res = await fetch(`${FRIENDBOT}?addr=${publicKey}`);
  if (!res.ok && !(await exists(publicKey))) {
    throw new Error(`Friendbot couldn't fund the fee account (HTTP ${res.status}). Try again in a minute.`);
  }
}

let secret = get("RELAYER_SECRET");
let keypair;
try {
  keypair = secret ? Keypair.fromSecret(secret) : undefined;
} catch {
  console.error("RELAYER_SECRET in app/.env.local isn't a valid Stellar secret key.");
  process.exit(1);
}

if (!keypair) {
  keypair = Keypair.random();
  console.log("Creating a testnet account to pay fees for passkey users…");
  await fund(keypair.publicKey());
  secret = keypair.secret();
  set("RELAYER_SECRET", secret);
  console.log(`Fee account ${keypair.publicKey()} funded and saved to app/.env.local`);
} else if (!(await exists(keypair.publicKey()))) {
  // Testnet is reset from time to time, which empties every account.
  console.log("The fee account no longer exists on testnet (it may have been reset). Funding it again…");
  await fund(keypair.publicKey());
}

console.log(`Orbit contract ${get("VITE_CIRCLE_CONTRACT_ID")}`);
console.log("Starting the app…\n");
