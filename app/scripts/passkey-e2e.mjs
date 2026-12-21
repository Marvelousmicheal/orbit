// End-to-end check of passkey wallets + fee sponsoring against the deployed
// Orbit contract on testnet, without a browser.
//
// A real passkey lives in your phone or laptop and needs a fingerprint or face
// scan. Here a small software authenticator stands in for it: it holds a P-256
// key and answers WebAuthn requests exactly as a browser would, so the
// smart-account contract on-chain verifies real WebAuthn signatures.
//
// Two people each create a passkey smart wallet (fees paid by the relayer),
// get test XLM, then: A starts a 2-person circle, B joins, both pay, and A
// receives the pot. Neither person ever holds XLM for fees.
//
// Usage (from app/):  node server/relayer.mjs &  then  node scripts/passkey-e2e.mjs
import { createSign, generateKeyPairSync, createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { SmartAccountKit, MemoryStorage } from "smart-account-kit";
import { contract, Asset } from "@stellar/stellar-sdk";

// ---- Config (same values the app uses) -------------------------------------
const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const RPC_URL = env.VITE_RPC_URL;
const PASSPHRASE = env.VITE_NETWORK_PASSPHRASE;
const CIRCLE_ID = env.VITE_CIRCLE_CONTRACT_ID;
const XLM = Asset.native().contractId(PASSPHRASE);
const ORIGIN = "http://localhost:5173";
const RP_ID = "localhost";

// ---- Software authenticator -------------------------------------------------
const b64url = (buf) => Buffer.from(buf).toString("base64url");

function softwarePasskey() {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const credentialId = randomBytes(16);
  const rpIdHash = createHash("sha256").update(RP_ID).digest();
  let counter = 0;

  const clientData = (type, challenge) =>
    Buffer.from(JSON.stringify({ type, challenge, origin: ORIGIN, crossOrigin: false }));

  return {
    async startRegistration({ optionsJSON }) {
      const clientDataJSON = clientData("webauthn.create", optionsJSON.challenge);
      return {
        id: b64url(credentialId),
        rawId: b64url(credentialId),
        type: "public-key",
        clientExtensionResults: {},
        authenticatorAttachment: "platform",
        response: {
          clientDataJSON: b64url(clientDataJSON),
          // The kit reads the key from `publicKey` (SPKI), as browsers return it.
          publicKey: b64url(publicKey.export({ type: "spki", format: "der" })),
          publicKeyAlgorithm: -7,
          attestationObject: b64url(Buffer.alloc(0)),
          authenticatorData: b64url(Buffer.concat([rpIdHash, Buffer.from([0x45]), Buffer.alloc(4)])),
          transports: ["internal"],
        },
      };
    },
    async startAuthentication({ optionsJSON }) {
      counter += 1;
      const flags = Buffer.from([0x05]); // user present + user verified
      const count = Buffer.alloc(4);
      count.writeUInt32BE(counter);
      const authenticatorData = Buffer.concat([rpIdHash, flags, count]);
      const clientDataJSON = clientData("webauthn.get", optionsJSON.challenge);
      const signer = createSign("SHA256");
      signer.update(Buffer.concat([authenticatorData, createHash("sha256").update(clientDataJSON).digest()]));
      const signature = signer.sign(privateKey); // DER, as authenticators return it
      return {
        id: b64url(credentialId),
        rawId: b64url(credentialId),
        type: "public-key",
        clientExtensionResults: {},
        authenticatorAttachment: "platform",
        response: {
          clientDataJSON: b64url(clientDataJSON),
          authenticatorData: b64url(authenticatorData),
          signature: b64url(signature),
          userHandle: undefined,
        },
      };
    },
  };
}

function newKit() {
  return new SmartAccountKit({
    rpcUrl: RPC_URL,
    networkPassphrase: PASSPHRASE,
    accountWasmHash: env.VITE_ACCOUNT_WASM_HASH,
    webauthnVerifierAddress: env.VITE_WEBAUTHN_VERIFIER_ADDRESS,
    relayerUrl: process.env.RELAYER_URL ?? "http://localhost:5173/api/relay", // served by `npm run demo`
    indexerUrl: false,
    storage: new MemoryStorage(),
    rpId: RP_ID,
    rpName: "Orbit",
    allowedOrigins: [ORIGIN],
    webAuthn: softwarePasskey(),
  });
}

// ---- Helpers ----------------------------------------------------------------
let failed = false;
const check = (label, ok, detail = "") => {
  console.log(`   ${ok ? "✓" : "✗"} ${label}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed = true;
};
const explorer = (hash) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
const txs = [];

const circle = await contract.Client.from({ contractId: CIRCLE_ID, rpcUrl: RPC_URL, networkPassphrase: PASSPHRASE });
const read = async (method, args = {}) => (await circle[method](args)).result;
const xlmBalance = async (id) => {
  const token = await contract.Client.from({ contractId: XLM, rpcUrl: RPC_URL, networkPassphrase: PASSPHRASE });
  return (await token.balance({ id })).result;
};

/** Build an Orbit call, have the person's passkey approve it, and submit it via the relayer. */
async function passkeyCall(kit, label, method, args) {
  const tx = await circle[method](args);
  const result = await kit.signAndSubmit(tx);
  if (!result.success) {
    console.error(`   ✗ ${label}: [${result.error?.code}] ${result.error?.message}`);
    process.exit(1);
  }
  txs.push([label, result.hash]);
  console.log(`   ✓ ${label}`);
  return result;
}

// ---- Run --------------------------------------------------------------------
console.log(`Orbit contract ${CIRCLE_ID}`);

console.log("1. Two people create passkey wallets (deployment fees paid by the relayer)");
const people = [];
for (const name of ["Ada", "Bayo"]) {
  const kit = newKit();
  const created = await kit.createWallet("Orbit", name, {
    autoSubmit: true,
    autoFund: true,
    nativeTokenContract: XLM,
  });
  if (!created.submitResult?.success) {
    console.error(`   ✗ ${name}'s wallet: ${created.submitResult?.error?.message ?? "not deployed"}`);
    process.exit(1);
  }
  txs.push([`${name}: create passkey wallet`, created.submitResult.hash]);
  check(`${name}'s wallet ${created.contractId}`, true, `funded: ${created.fundResult?.success ? "yes" : "no"}`);
  people.push({ name, kit, address: created.contractId });
}
const [ada, bayo] = people;
const UNIT = 10_000_000n;
const startBalance = await xlmBalance(ada.address);
check("Ada's wallet holds test XLM", startBalance > 0n, `${Number(startBalance / UNIT)} XLM`);

console.log("2. Ada starts a 2-person circle with her passkey");
const before = await read("circle_count");
await passkeyCall(ada.kit, "Ada: create_circle", "create_circle", {
  creator: ada.address,
  name: "Passkey circle",
  token: XLM,
  contribution: 5n * UNIT,
  collateral: 5n * UNIT,
  period: 300n,
  max_members: 2,
});
const id = before; // ids are sequential
const c0 = await read("get_circle", { circle_id: id });
check("circle created by Ada's smart wallet", c0.creator === ada.address, `circle #${id}`);

console.log("3. Bayo joins with his passkey (the circle starts)");
await passkeyCall(bayo.kit, "Bayo: join", "join", { circle_id: id, member: bayo.address });
check("circle is active", (await read("get_circle", { circle_id: id })).status.tag === "Active");

console.log("4. Both pay round 1; Ada receives the pot");
const adaBefore = await xlmBalance(ada.address);
await passkeyCall(ada.kit, "Ada: contribute", "contribute", { circle_id: id, member: ada.address });
await passkeyCall(bayo.kit, "Bayo: contribute", "contribute", { circle_id: id, member: bayo.address });
const c1 = await read("get_circle", { circle_id: id });
check("moved to round 2", c1.round === 1);
const adaAfter = await xlmBalance(ada.address);
check("Ada paid 5 and received 10: net +5 XLM, and paid no fees", adaAfter - adaBefore === 5n * UNIT, `${Number(adaAfter - adaBefore) / 1e7} XLM`);

console.log("\nTransactions:");
for (const [label, hash] of txs) console.log(`   ${label.padEnd(34)} ${explorer(hash)}`);
console.log(failed ? "\nSome checks failed." : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
