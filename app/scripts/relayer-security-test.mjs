// Checks that the fee sponsor refuses requests that would spend its own money
// or waste fees. Each request is built and simulated against testnet with the
// relayer's `prepare`, which never signs or submits anything.
//
//   node scripts/relayer-security-test.mjs
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { Address, Asset, Contract, Keypair, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { createRelayer } from "../server/relayer.mjs";

const env = { ...process.env };
for (const line of readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n")) {
  const i = line.indexOf("=");
  if (i > 0 && !line.startsWith("#") && !(line.slice(0, i) in env)) env[line.slice(0, i)] = line.slice(i + 1);
}

const relayer = createRelayer({
  secret: env.RELAYER_SECRET,
  rpcUrl: env.VITE_RPC_URL,
  networkPassphrase: env.VITE_NETWORK_PASSPHRASE,
  orbitContractId: env.VITE_CIRCLE_CONTRACT_ID,
  accountWasmHash: env.VITE_ACCOUNT_WASM_HASH,
});
const orbit = new Contract(env.VITE_CIRCLE_CONTRACT_ID);
const xlm = Asset.native().contractId(env.VITE_NETWORK_PASSPHRASE);

/** The host function of a contract call, as base64 XDR. */
const funcOf = (contract, method, ...args) =>
  contract.call(method, ...args).body.invokeHostFunctionOp.hostFunction.toXDR("base64");

const createCircleFor = (creator) =>
  funcOf(
    orbit,
    "create_circle",
    new Address(creator).toScVal(),
    nativeToScVal("drain", { type: "string" }),
    new Address(xlm).toScVal(),
    nativeToScVal(10_000_000n, { type: "i128" }),
    nativeToScVal(10_000_000n, { type: "i128" }),
    nativeToScVal(300n, { type: "u64" }),
    nativeToScVal(2, { type: "u32" }),
  );

let failures = 0;
async function check(name, body, expect) {
  const out = await relayer.prepare(body);
  const got = out.tx ? "prepared" : `${out.status} ${out.json.error}`;
  const ok = expect(out);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}\n      -> ${got}`);
}

console.log(`Sponsor account: ${relayer.sponsor}\n`);

await check(
  "Refuses a call that would spend the sponsor's own money (create_circle as the sponsor, no auth sent)",
  { func: createCircleFor(relayer.sponsor), auth: [] },
  (o) => o.status === 403 && /own authorization/.test(o.json.error),
);

await check(
  "Refuses read-only calls, which would only burn fees",
  { func: funcOf(orbit, "circle_count"), auth: [] },
  (o) => o.status === 403 && /not sponsored/.test(o.json.error),
);

await check(
  "Refuses calls to other contracts (an XLM transfer out of the sponsor)",
  {
    func: funcOf(
      new Contract(xlm),
      "transfer",
      new Address(relayer.sponsor).toScVal(),
      new Address(Keypair.random().publicKey()).toScVal(),
      nativeToScVal(1n, { type: "i128" }),
    ),
    auth: [],
  },
  (o) => o.status === 403 && /Only calls to the Orbit contract/.test(o.json.error),
);

await check(
  "Refuses requests that include the sponsor's source-account authorization",
  {
    func: createCircleFor(relayer.sponsor),
    auth: [
      new xdr.SorobanAuthorizationEntry({
        credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
        rootInvocation: new xdr.SorobanAuthorizedInvocation({
          function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
            new xdr.InvokeContractArgs({
              contractAddress: orbit.address().toScAddress(),
              functionName: "create_circle",
              args: [],
            }),
          ),
          subInvocations: [],
        }),
      }).toXDR("base64"),
    ],
  },
  (o) => o.status === 403 && /signed by the caller/.test(o.json.error),
);

await check(
  "Rejects malformed requests",
  { func: "not xdr", auth: [] },
  (o) => o.status === 400,
);

await check(
  "Still prepares a normal call for a funded user (they sign their own authorization)",
  { func: createCircleFor(execSync("stellar keys address orbit-deployer").toString().trim()), auth: [] },
  (o) => !!o.tx,
);

console.log(failures === 0 ? "\nAll relayer checks passed." : `\n${failures} relayer check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
