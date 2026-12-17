// Orbit fee sponsor ("relayer").
//
// Passkey wallets are smart contracts, so they cannot pay network fees
// themselves. The browser signs only the *authorization* for a call with the
// person's passkey, then posts `{ func, auth }` here. The relayer wraps it in a
// transaction from its own funded account, pays the fee, and submits it.
// Same request/response shape as the Smart Account Kit relayer proxy.
//
// It only sponsors:
//   - calls to the Orbit contract, and
//   - deployments of new passkey wallets running the approved account code.
// It rejects any authorization entry that would spend the relayer account's
// own authority (source-account credentials).
//
// Runs inside the Vite dev server (see vite.config.ts) or standalone:
//   node server/relayer.mjs        (listens on RELAYER_PORT, default 8787)
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import {
  Address,
  BASE_FEE,
  Keypair,
  Operation,
  TransactionBuilder,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";

// Ceiling per transaction. Verifying a passkey (secp256r1) signature on-chain
// costs ~0.75 XLM in resource fees on testnet, so leave room above that.
const MAX_FEE_STROOPS = 20_000_000n; // 2 XLM

export function createRelayer({ secret, rpcUrl, networkPassphrase, orbitContractId, accountWasmHash }) {
  if (!secret) throw new Error("RELAYER_SECRET is not set (see README: Fee sponsoring)");
  const sponsor = Keypair.fromSecret(secret);
  const server = new rpc.Server(rpcUrl);

  // One transaction at a time, so the sponsor's sequence numbers never collide.
  let queue = Promise.resolve();
  const serial = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };

  // (Stellar SDK 17 XDR: a union's variant is its `type`, its arm is a named field.)
  function validate(func, auth) {
    switch (func.type) {
      case "hostFunctionTypeInvokeContract": {
        const target = Address.fromScAddress(func.invokeContract.contractAddress).toString();
        if (target !== orbitContractId) return `Only calls to the Orbit contract are sponsored (got ${target})`;
        break;
      }
      case "hostFunctionTypeCreateContractV2": {
        const exec = func.createContractV2.executable;
        if (exec.type !== "contractExecutableWasm") return "Only wallet deployments are sponsored";
        const hash = Buffer.from(exec.wasmHash.value).toString("hex");
        if (hash !== accountWasmHash) return `Unapproved wallet code ${hash}`;
        break;
      }
      default:
        return `Unsupported host function ${func.type}`;
    }
    for (const entry of auth) {
      if (entry.credentials.type === "sorobanCredentialsSourceAccount") {
        return "Authorization entries must be signed by the caller, not the relayer";
      }
    }
    return null;
  }

  async function relay(body) {
    let func, auth;
    try {
      func = xdr.HostFunction.fromXDR(body.func, "base64");
      auth = (body.auth ?? []).map((a) => xdr.SorobanAuthorizationEntry.fromXDR(a, "base64"));
    } catch {
      return { status: 400, json: { success: false, error: "Expected { func, auth } as base64 XDR" } };
    }
    const problem = validate(func, auth);
    if (problem) return { status: 403, json: { success: false, error: problem } };

    return serial(async () => {
      const source = await server.getAccount(sponsor.publicKey());
      const draft = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase })
        .addOperation(Operation.invokeHostFunction({ func, auth }))
        .setTimeout(60)
        .build();

      const sim = await server.simulateTransaction(draft);
      if (rpc.Api.isSimulationError(sim)) {
        return { status: 422, json: { success: false, error: sim.error } };
      }
      const tx = rpc.assembleTransaction(draft, sim).build();
      if (BigInt(tx.fee) > MAX_FEE_STROOPS) {
        return { status: 422, json: { success: false, error: `Fee ${tx.fee} exceeds the sponsor limit` } };
      }
      tx.sign(sponsor);

      const sent = await server.sendTransaction(tx);
      if (sent.status === "ERROR" || sent.status === "DUPLICATE" || sent.status === "TRY_AGAIN_LATER") {
        return {
          status: 502,
          json: { success: false, error: `Submission ${sent.status}`, details: sent.errorResult?.toXDR("base64") },
        };
      }
      return { status: 200, json: { success: true, hash: sent.hash, status: sent.status } };
    });
  }

  /** Connect/Node-style middleware: POST JSON in, JSON out. */
  function middleware(req, res, next) {
    if (req.method !== "POST") return next ? next() : res.writeHead(405).end();
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 256_000) req.destroy();
    });
    req.on("end", async () => {
      let out;
      try {
        out = await relay(JSON.parse(raw || "{}"));
      } catch (err) {
        out = { status: 500, json: { success: false, error: err instanceof Error ? err.message : String(err) } };
      }
      res.writeHead(out.status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(out.json));
    });
  }

  return { relay, middleware, sponsor: sponsor.publicKey() };
}

// ---- Standalone server ------------------------------------------------------
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const { createServer } = await import("node:http");
  const { readFileSync } = await import("node:fs");
  const env = { ...process.env };
  try {
    for (const line of readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n")) {
      const i = line.indexOf("=");
      if (i > 0 && !line.startsWith("#") && !(line.slice(0, i) in env)) env[line.slice(0, i)] = line.slice(i + 1);
    }
  } catch {
    // .env.local is optional when the environment is already set.
  }
  const relayer = createRelayer({
    secret: env.RELAYER_SECRET,
    rpcUrl: env.VITE_RPC_URL,
    networkPassphrase: env.VITE_NETWORK_PASSPHRASE,
    orbitContractId: env.VITE_CIRCLE_CONTRACT_ID,
    accountWasmHash: env.VITE_ACCOUNT_WASM_HASH,
  });
  const port = Number(env.RELAYER_PORT || 8787);
  createServer(relayer.middleware).listen(port, () =>
    console.log(`Orbit relayer on http://localhost:${port} (sponsor ${relayer.sponsor})`),
  );
}
