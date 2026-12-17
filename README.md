# Orbit: savings circles on Stellar

**Save together. Get paid in turn. Nobody holds the money.**

Millions of people save through rotating savings circles. They go by names like ajo, esusu, chama, tanda, susu and tontine. A group of friends each puts in the same amount every round, and each round one person takes home the whole pot. It's a way to get a lump sum without a bank loan.

These circles run on trust. Someone collects the money and keeps track in a notebook or a WhatsApp group. People pay late or forget, and sometimes the collector disappears.

Orbit runs the circle on Stellar instead. A Soroban smart contract holds the money, tracks who has paid, and pays the pot out automatically. Nobody has to trust a collector.

## Who it's for

- **Existing savings groups** (families, coworkers, market traders, diaspora communities) that already save this way and want it to be safe and visible.
- **People sending money home**, who can join a circle with relatives in another country using digital dollars.

## How it works

0. **Sign in with your fingerprint or face ID.** No password, no recovery phrase, and no crypto needed for fees. Orbit creates a *passkey wallet* for you, and Orbit pays the network fees. People who already use a Stellar wallet can connect it instead.
1. **Start a circle.** Choose the amount each person pays, how often, and how many people.
2. **Invite friends.** They join with a link and put down a **safety deposit**.
3. **Everyone pays in** with a stablecoin (USDC; on testnet you can also use free test XLM).
4. **The pot pays out.** When the last person pays, the whole pot goes straight to whoever's turn it is. Turns follow join order.
5. **If someone misses a payment,** anyone can press *Cover missed payments* once the deadline passes. The missing amount comes out of that member's safety deposit, so the round still pays out in full. The miss is recorded on their track record.
6. When everyone has had a turn, leftover deposits are returned automatically.

Every member also builds an on-chain **track record**: circles completed, on-time payments, late payments and missed payments. That's the start of a credit history people can take with them.

## Status

Be clear about what's finished. This is a work in progress for **Stellar Hacks: Full Orbit**.

| Part | Status |
|---|---|
| Soroban contract: create, join, leave, cancel, contribute, payout, settle missed payments, refunds, track record | ✅ Done, 15 unit tests |
| Testnet deployment | ✅ Deployed. A full 3-person circle, including a missed payment, ran on-chain (see below) |
| Passkey sign-in (fingerprint / face ID, no recovery phrase) with Smart Account Kit | ✅ Create account, sign in again, sign out: tested in the browser on testnet |
| Sponsored fees: passkey users never need XLM for fees ([`app/server/relayer.mjs`](app/server/relayer.mjs)) | ✅ Every passkey transaction below was fee-sponsored |
| Web app with a passkey account: create a circle, join, pay | ✅ Tested in the browser on testnet (circle #3) |
| Web app: settle a missed payment, leave, cancel | ⚠️ Built; these work on-chain (CLI run below) but haven't been clicked through in the browser yet |
| Regular Stellar wallets (Varial/Freighter, xBull, LOBSTR, Albedo, … via Stellar Wallets Kit) | ⚠️ Built, not yet tested with a real wallet extension |

### On testnet

**Contract ID:** [`CB342AFJAAGMKE3VQS66657O2W4SE7OO7OXNEPNQSWSPFW3ZCMRVPM3W`](https://stellar.expert/explorer/testnet/contract/CB342AFJAAGMKE3VQS66657O2W4SE7OO7OXNEPNQSWSPFW3ZCMRVPM3W)

| Step | Transaction |
|---|---|
| Upload contract code | [`1aaee322…83af6b`](https://stellar.expert/explorer/testnet/tx/1aaee3226779cc0922e5ab9fa9f907afa8e0bab1ae3a400a5e809993ac83af6b) |
| Deploy contract | [`9691287d…74bf5a`](https://stellar.expert/explorer/testnet/tx/9691287df4ac97623306d1649421b967b2940b62ca26fe58b6abcd09fc74bf5a) |
| `create_circle` (circle #0) | [`64bf7c0d…44bfe58`](https://stellar.expert/explorer/testnet/tx/64bf7c0d3b86b00ab89109a5eeea023c08269f99d4f4a939763a90a8c44bfe58) |
| `cancel` (circle #0) | [`3d9e9be0…3c949107`](https://stellar.expert/explorer/testnet/tx/3d9e9be0deaa579e8433b2f4d6e0dded49656bb0977e30a2c9dce02a3c949107) |

#### A full circle, start to finish (circle #1)

Three test people, 10 XLM a round, 10 XLM safety deposit, 1-minute rounds. It used test XLM so the people could be funded by Friendbot; the contract works the same with USDC. Reproduce it with `./scripts/demo-full-circle.sh`.

| Step | What happened | Transaction |
|---|---|---|
| Create | Person 1 starts the circle and pays their deposit | [`16dc1760…`](https://stellar.expert/explorer/testnet/tx/16dc1760cfb9703751261a6df380f7fa418f4fb2639f3664f07183778e339c40) |
| Join | Person 2 joins | [`d35bdbf8…`](https://stellar.expert/explorer/testnet/tx/d35bdbf81f3d52f3dc9e688eac92bed61850d21b8343ae706686fa0b7091178f) |
| Join | Person 3 joins and the circle starts | [`f30428a0…`](https://stellar.expert/explorer/testnet/tx/f30428a00db13f55a54c713e1be71e5c8f2e69d35282f7512a3e946783a9aaa6) |
| Round 1 | All three pay. The last payment sends 30 XLM to person 1 | [`4fa4846e…`](https://stellar.expert/explorer/testnet/tx/4fa4846eb22a730a737859af2b20d950af654402d5833145dfef7ecffc875564) · [`3cc83a4a…`](https://stellar.expert/explorer/testnet/tx/3cc83a4af04ded7c32e2f02710d8a1cee152cabebc9ea622d82298adfc6373bf) · [`f38f5324…`](https://stellar.expert/explorer/testnet/tx/f38f53240e8eabf23d3b0f6c249d106981bfbd7e7c8be5e2249b3a77df787c99) |
| Round 2 | Persons 1 and 2 pay. Person 3 misses | [`e017736b…`](https://stellar.expert/explorer/testnet/tx/e017736bb286789d10dbd8d4118b4ca9e754d303cb7245688b685957a08b82da) · [`0fe59430…`](https://stellar.expert/explorer/testnet/tx/0fe5943061a3f9d81a1175e8355c0eac245419db0a45f41b2bbf9b6951d6176a) |
| Settle | After the deadline, person 2 calls `settle`. Person 3's deposit covers the missed payment and person 2 gets the full 30 XLM | [`36939567…`](https://stellar.expert/explorer/testnet/tx/3693956791278adf7add3ffee581b853050d44fbb489f3e3138347fa6112d9e2) |
| Round 3 | All three pay. Person 3 gets 30 XLM, the circle completes, and persons 1 and 2 get their deposits back | [`8bd44310…`](https://stellar.expert/explorer/testnet/tx/8bd44310bc91f8e252b0006de23d77c0b5738de339e826d15e31f78fcc1a054f) · [`17dae103…`](https://stellar.expert/explorer/testnet/tx/17dae103e31380a77641a58f65d00cd3af061bd1b786e0126f26dd23ded390fc) · [`c7822ee5…`](https://stellar.expert/explorer/testnet/tx/c7822ee5c68006b1d18565ebad35089fbe0dca5927c42b872815674e967863e6) |

At the end the contract held nothing for this circle, and the on-chain track records read: persons 1 and 2 had 3 on-time payments each; person 3 had 2 on-time payments and 1 missed.

#### Passkey wallets, fees sponsored (circle #2)

Two people sign up with passkeys, then Ada starts a circle, Bayo joins, and both pay. Neither has XLM for fees: Orbit's relayer pays them. Ada's balance went up by exactly the 5 XLM she gained, with nothing taken for fees. Reproduce it with `node scripts/passkey-e2e.mjs` (from `app/`, with `node server/relayer.mjs` running).

| Step | Transaction |
|---|---|
| Ada creates a passkey wallet | [`4f91b0fc…`](https://stellar.expert/explorer/testnet/tx/4f91b0fce0785a2c69a854c3bf76d3751c57acd42169ba5274eead03910d46bb) |
| Bayo creates a passkey wallet | [`66acc3a5…`](https://stellar.expert/explorer/testnet/tx/66acc3a5fae6f2f59bfdecd56725c32b06ac82956d5c20a9befb9fbae14e02bc) |
| Ada: `create_circle` | [`3a5492d1…`](https://stellar.expert/explorer/testnet/tx/3a5492d1e34b0672cb76904b103ed824b30101226fd900ab53d681caf8c29ad2) |
| Bayo: `join` | [`36d731cc…`](https://stellar.expert/explorer/testnet/tx/36d731cc11e0cf3ebeb336f8fdc32bb74aa667d570225c36129804a7d0108b9e) |
| Ada: `contribute` | [`c7b900f8…`](https://stellar.expert/explorer/testnet/tx/c7b900f8493b9c0ed62691357dc339a241cef84b8248290b05cf9dce04113700) |
| Bayo: `contribute`, pot paid to Ada | [`5773a92e…`](https://stellar.expert/explorer/testnet/tx/5773a92e7118a33a74109e0a2e4f7369f4c743cea511ba12092a88abf203f7e3) |

That script, and the browser test of circle #3, stand in a *software* passkey for a real fingerprint sensor (an automated test can't touch one). The smart-account contract still checks a real P-256 WebAuthn signature on-chain.

To use this deployment without deploying your own, copy `app/.env.example` to `app/.env.local`, set `VITE_CIRCLE_CONTRACT_ID` to the ID above, and set `RELAYER_SECRET` to the secret key of any funded testnet account (it pays the fees for passkey users).

## How to run

### Requirements

- Rust with the `wasm32v1-none` target: `rustup target add wasm32v1-none`
- [Stellar CLI](https://developers.stellar.org/docs/tools/cli) 30.x: `brew install stellar-cli`
- Node.js 22.12 or later

### 1. Test the contract

```bash
cargo test
```

### 2. Deploy to testnet

```bash
./scripts/deploy-testnet.sh
```

This creates two local testnet identities funded by Friendbot: one deploys the contract, the other pays fees for passkey users. It then builds and deploys the contract and writes `app/.env.local`.

### 3. Run the app

```bash
cd app
npm install
npm run dev
```

Open http://localhost:5173 and press **Sign in → Create account with fingerprint or face ID**. Your new account gets 10,000 test XLM automatically, so you can start or join a circle straight away. Pick **Test XLM** when you create a circle. The dev server also runs the fee sponsor at `/api/relay`, so there's nothing else to start.

Passkeys need a device with a fingerprint reader, face ID, Windows Hello or a phone nearby, and a browser that supports them (any current Chrome, Safari, Edge or Firefox).

**Or use a regular Stellar wallet** (for example [Varial](https://stellar.org/blog/foundation-news/freighter-is-now-varial) set to Testnet). It pays its own fees. To use USDC with it:

1. Fund your wallet with test XLM from [Stellar Lab](https://lab.stellar.org/account/fund).
2. Add a USDC trustline (issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`).
3. Get free test USDC from [faucet.circle.com](https://faucet.circle.com) (choose Stellar testnet).

For a quick demo, create a circle with the **Every 5 minutes (demo)** round length.

### Environment variables

See [`app/.env.example`](app/.env.example). Only `RELAYER_SECRET` is secret. It is read by the server and never sent to the browser (only `VITE_*` variables are), and `app/.env.local` is git-ignored.

| Variable | Meaning |
|---|---|
| `VITE_CIRCLE_CONTRACT_ID` | The deployed Orbit contract (set by the deploy script) |
| `VITE_TOKEN_CONTRACT_ID` | The stablecoin to use (defaults to Circle's testnet USDC) |
| `VITE_RPC_URL` / `VITE_NETWORK_PASSPHRASE` | Network (defaults to testnet) |
| `VITE_ACCOUNT_WASM_HASH` / `VITE_WEBAUTHN_VERIFIER_ADDRESS` | Smart Account Kit's passkey wallet code and verifier (testnet defaults) |
| `VITE_RELAYER_URL` | Where passkey transactions are sent for fee sponsoring (default `/api/relay`) |
| `RELAYER_SECRET` | **Server only.** Testnet account that pays fees for passkey users (set by the deploy script) |

### Fee sponsoring

Passkey wallets are smart contracts, so they can't pay network fees themselves. When a passkey user acts, the browser signs only the *authorization* with the passkey, then sends `{ func, auth }` to Orbit's relayer ([`app/server/relayer.mjs`](app/server/relayer.mjs)). The relayer wraps it in a transaction from its own account, pays the fee, and submits it. It uses the same protocol as the Smart Account Kit relayer proxy. It only sponsors calls to the Orbit contract and deployments of the approved wallet code. It refuses any authorization that would spend the relayer's own account, and it caps the fee per transaction.

We run our own because SDF's public testnet relayer only accepts requests from its own demo site. In production this would be OpenZeppelin's hosted Channels service.

## Project layout

```
contracts/circle/      Soroban contract (Rust)
  src/lib.rs           Contract logic
  src/test.rs          Unit tests
app/                   Web app (React + Vite + TypeScript)
  src/contracts/       Typed contract client, generated by scripts/bindings.sh
  src/lib/wallet.ts    Passkey (Smart Account Kit) and wallet-extension sign-in
  src/lib/circle.ts    Contract calls: build, approve, submit, read the result
  src/components/      Orbit ring, circle cards, avatars, sign-in sheet, account menu
  src/pages/           Landing page, dashboard (Home), Create, Circle
  server/relayer.mjs   Fee sponsor for passkey users (runs inside `npm run dev`)
  scripts/passkey-e2e.mjs  Passkey + fee-sponsoring test against testnet
scripts/
  deploy-testnet.sh    Build, deploy and configure the app
  demo-full-circle.sh  Run a complete 3-person circle on testnet, with checks
  bindings.sh          Regenerate the app's contract client after contract changes
```

## Contract reference

| Function | Who | What it does |
|---|---|---|
| `create_circle(creator, name, token, contribution, collateral, period, max_members)` | Anyone | Starts a circle. The creator joins as member #1 and pays their deposit |
| `join(circle_id, member)` | Anyone | Takes a seat and pays the deposit. The circle starts when it's full |
| `leave(circle_id, member)` | Member | Leaves before the start, with a full refund |
| `cancel(circle_id, creator)` | Creator | Cancels before the start and refunds everyone |
| `contribute(circle_id, member)` | Member | Pays this round. The last payment triggers the payout |
| `settle(circle_id)` | Anyone | After the deadline, covers missed payments from deposits and pays out |
| `get_circle`, `circle_count`, `unpaid`, `has_paid`, `member_info`, `stats` | Anyone | Read-only views |

The contract emits events for each step (`created`, `joined`, `started`, `contributed`, `missed`, `paid_out`, `completed`, `cancelled`), so an indexer or notification service can follow a circle.

## Known limitations

- **Blockchains don't run on a timer.** A round pays out the moment the last person pays. If someone is late, a person has to press *Cover missed payments* after the deadline. Anyone can do it, and it costs a normal transaction fee.
- **The deposit covers one missed payment by default.** A member who has already received their pot and then stops paying can cost the group more than their deposit. A larger deposit lowers that risk. This is the classic weakness of savings circles, and the track record is meant to help groups choose members.
- **Payout order is join order.** Random or agreed ordering is a possible extension.
- **Fee sponsoring costs the sponsor.** Checking a passkey signature on-chain costs about 0.75 test XLM per transaction. The relayer has a per-transaction cap but no per-user rate limit yet.
- **Passkeys are tied to the device** (or synced by iCloud Keychain / Google Password Manager). Adding a backup signer, such as a second device, is supported by Smart Account Kit but not yet exposed in the app.
- Testnet only. Neither the Orbit contract nor Smart Account Kit has been audited.

## Built with

Soroban Rust SDK 30, Stellar CLI 30, Stellar JS SDK 17, Smart Account Kit (OpenZeppelin smart accounts with passkeys), Stellar Wallets Kit, React and Vite.
