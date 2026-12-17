import { Asset, Networks } from "@stellar/stellar-sdk";

const env = import.meta.env;
const networkPassphrase = env.VITE_NETWORK_PASSPHRASE || Networks.TESTNET;

export const config = {
  rpcUrl: env.VITE_RPC_URL || "https://soroban-testnet.stellar.org",
  networkPassphrase,
  isTestnet: networkPassphrase === Networks.TESTNET,
  contractId: env.VITE_CIRCLE_CONTRACT_ID || "",
  tokenId: env.VITE_TOKEN_CONTRACT_ID || "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  tokenSymbol: env.VITE_TOKEN_SYMBOL || "USDC",
  /** XLM's Stellar Asset Contract on this network. */
  nativeTokenId: Asset.native().contractId(networkPassphrase),
  /** Stellar assets use 7 decimal places. */
  decimals: 7,
  explorer: "https://stellar.expert/explorer/testnet",
  passkey: {
    // Smart Account Kit defaults for testnet (stellar-accounts v0.8.0).
    accountWasmHash:
      env.VITE_ACCOUNT_WASM_HASH || "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1",
    webauthnVerifierAddress:
      env.VITE_WEBAUTHN_VERIFIER_ADDRESS || "CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F",
    relayerUrl: env.VITE_RELAYER_URL || "/api/relay",
  },
};

/** Tokens a circle can use, in the order the create form offers them. */
export const tokens = [
  ...(config.isTestnet ? [{ id: config.nativeTokenId, symbol: "XLM", label: "Test XLM" }] : []),
  { id: config.tokenId, symbol: config.tokenSymbol, label: config.tokenSymbol },
];

export const isConfigured = config.contractId.length > 0;
