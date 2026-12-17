import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { createRelayer } from "./server/relayer.mjs";

/** Serves Orbit's fee sponsor at /api/relay from the dev and preview servers. */
function orbitRelayer(env: Record<string, string>): Plugin {
  const mount = (server: { middlewares: { use: (path: string, fn: unknown) => void } }) => {
    if (!env.RELAYER_SECRET) {
      console.warn("\n⚠  RELAYER_SECRET is not set: passkey accounts can't submit transactions. See README.\n");
      return;
    }
    const relayer = createRelayer({
      secret: env.RELAYER_SECRET,
      rpcUrl: env.VITE_RPC_URL,
      networkPassphrase: env.VITE_NETWORK_PASSPHRASE,
      orbitContractId: env.VITE_CIRCLE_CONTRACT_ID,
      accountWasmHash: env.VITE_ACCOUNT_WASM_HASH,
    });
    server.middlewares.use("/api/relay", relayer.middleware);
  };
  return { name: "orbit-relayer", configureServer: mount, configurePreviewServer: mount };
}

export default defineConfig(({ mode }) => {
  // "" loads every variable, including the server-only RELAYER_SECRET. Only
  // VITE_* variables are ever exposed to browser code.
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react(), orbitRelayer(env)],
    define: { global: "globalThis" },
  };
});
