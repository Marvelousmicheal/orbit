#!/usr/bin/env bash
# Build the contract, deploy it to Stellar testnet, and point the web app at it.
# Creates (or reuses) a local testnet identity called "orbit-deployer", funded by Friendbot.
set -euo pipefail
cd "$(dirname "$0")/.."

IDENTITY="${IDENTITY:-orbit-deployer}"

if ! stellar keys address "$IDENTITY" >/dev/null 2>&1; then
  echo "Creating testnet identity '$IDENTITY' (funded by Friendbot)…"
  stellar keys generate "$IDENTITY" --network testnet --fund
fi

echo "Building contract…"
stellar contract build

echo "Deploying to testnet…"
CONTRACT_ID=$(stellar contract deploy \
  --wasm target/wasm32v1-none/release/orbit_circle.wasm \
  --source-account "$IDENTITY" \
  --network testnet \
  --alias orbit-circle)

echo "Contract: $CONTRACT_ID"

# The fee sponsor for passkey accounts (app/server/relayer.mjs). Its secret key
# stays in app/.env.local (git-ignored) and is only read server-side.
RELAYER_IDENTITY="${RELAYER_IDENTITY:-orbit-relayer}"
if ! stellar keys address "$RELAYER_IDENTITY" >/dev/null 2>&1; then
  echo "Creating fee-sponsor identity '$RELAYER_IDENTITY' (funded by Friendbot)…"
  stellar keys generate "$RELAYER_IDENTITY" --network testnet --fund
fi
RELAYER_SECRET=$(stellar keys secret "$RELAYER_IDENTITY")

ENV_FILE=app/.env.local
cp app/.env.example "$ENV_FILE"
sed -i.bak \
  -e "s/^VITE_CIRCLE_CONTRACT_ID=.*/VITE_CIRCLE_CONTRACT_ID=$CONTRACT_ID/" \
  -e "s/^RELAYER_SECRET=.*/RELAYER_SECRET=$RELAYER_SECRET/" \
  "$ENV_FILE" && rm -f "$ENV_FILE.bak"
echo "Wrote $ENV_FILE"
echo "Explorer: https://stellar.expert/explorer/testnet/contract/$CONTRACT_ID"
