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
| Soroban contract: create, join, leave, cancel, contribute, payout, settle missed payments, refunds, track record | ✅ Done, 17 unit tests, including a check that the largest allowed circle fits the network's per-transaction limits |
| Testnet deployment | ✅ Deployed. A full 3-person circle, including a missed payment, ran on-chain (see below) |
| Passkey sign-in (fingerprint / face ID, no recovery phrase) with Smart Account Kit | ✅ Create account, sign in again, sign out: tested in the browser on testnet |
| Sponsored fees: passkey users never need XLM for fees ([`app/server/relayer.mjs`](app/server/relayer.mjs)) | ✅ Every passkey transaction below was fee-sponsored |
| Web app with a passkey account: create, join, leave, cancel, pay, cover a missed payment, finish a circle | ✅ Every action clicked through in the browser on testnet (circles #5 and #6, see [docs/AUDIT.md](docs/AUDIT.md)) |
| Regular Stellar wallets (Varial/Freighter, xBull, LOBSTR, Albedo, … via Stellar Wallets Kit) | ⚠️ Built, not yet tested with a real wallet extension |

### On testnet

**Contract ID:** [`CB67ZMUDSD3EFGXWAIDAMGPCLL6DT6X6J4XNFZZNIQUYVNWAPKKRGEQO`](https://stellar.expert/explorer/testnet/contract/CB67ZMUDSD3EFGXWAIDAMGPCLL6DT6X6J4XNFZZNIQUYVNWAPKKRGEQO)

Deployed on 18 December 2026 with the fixes from our [self-audit](docs/AUDIT.md). An earlier deployment, `CB342AFJ…`, ran the same circles before those fixes.

| Step | Transaction |
|---|---|
| Upload contract code | [`5fc4f7a6…`](https://stellar.expert/explorer/testnet/tx/5fc4f7a61a6214b3e33f64a91acfd60be9af47ac1323aa0a8ab8010df82a9a56) |
| Deploy contract | [`b71f97e7…`](https://stellar.expert/explorer/testnet/tx/b71f97e79247f0b4e49fd1fdeb0c8d29f64d1453a1f8ec2cb51474e9a032360c) |

#### A full circle, start to finish (circle #3)

Three test people, 10 XLM a round, 10 XLM safety deposit, 1-minute rounds. It used test XLM so the people could be funded by Friendbot; the contract works the same with USDC. Reproduce it with `./scripts/demo-full-circle.sh`.

| Step | What happened | Transaction |
|---|---|---|
| Create | Person 1 starts the circle and pays their deposit | [`0d1ef18d…`](https://stellar.expert/explorer/testnet/tx/0d1ef18dd85f2f2b00bc24b07400a2563a1e4ef37af4b528d04696996f5ccfbe) |
| Join | Person 2 joins | [`eb6b7ea5…`](https://stellar.expert/explorer/testnet/tx/eb6b7ea5e32d743ca9f8edff21683dcf129b7f8f9e6dd412d0163a42de912e79) |
| Join | Person 3 joins and the circle starts | [`61ba794e…`](https://stellar.expert/explorer/testnet/tx/61ba794e31bd6fba53c2e56ce7875c452ebb1e5b68eba8b46306f0d8ede2b411) |
| Round 1 | All three pay. The last payment sends 30 XLM to person 1 | [`f85b9dfe…`](https://stellar.expert/explorer/testnet/tx/f85b9dfebb4635690df091c2f2e232d39f088f5853a516e6cd131790161c4686) · [`08dfa7ef…`](https://stellar.expert/explorer/testnet/tx/08dfa7ef666fa70108010a8d23bc870e1b19082fb55198c3f094c7a9493f393a) · [`2a1da2b4…`](https://stellar.expert/explorer/testnet/tx/2a1da2b4b13be70fabf21c8dcdc3ed22fa533a39c7047962a78729ec2a1139d2) |
| Round 2 | Persons 1 and 2 pay. Person 3 misses | [`20025d49…`](https://stellar.expert/explorer/testnet/tx/20025d498e82277fc1717b668c7dfe6195a3d263cdde3e830700c030b89bfe88) · [`b640bcca…`](https://stellar.expert/explorer/testnet/tx/b640bcca0623d155ccb1826240ad7dc904226b30408a84abddc2acfbb73ce670) |
| Settle | After the deadline, person 2 calls `settle`. Person 3's deposit covers the missed payment and person 2 gets the full 30 XLM | [`ec3cbf36…`](https://stellar.expert/explorer/testnet/tx/ec3cbf369bf864d543420cc05765e06c77c9e4886b3cac0a1008162f8763b958) |
| Round 3 | All three pay. Person 3 gets 30 XLM, the circle completes, and persons 1 and 2 get their deposits back | [`24a30966…`](https://stellar.expert/explorer/testnet/tx/24a30966aa1c952c24a82a13ffd3941bbc08e050b107387efb7eab3844cde687) · [`6cf7fa65…`](https://stellar.expert/explorer/testnet/tx/6cf7fa65aae41ebbf2e7c809a62a41f67dcb12e7f53c362f249ad5bd9045f428) · [`df356e30…`](https://stellar.expert/explorer/testnet/tx/df356e301f81577d88e59307d28a0a683af39c875bef0a0c40ddb327e1919944) |

At the end the contract held nothing for this circle, and each person's on-chain track record had grown by this circle's payments: 3 on time for persons 1 and 2; 2 on time and 1 missed for person 3. (The same three test people also ran circles #0 and #2, so their totals are higher.)

#### Passkey wallets, fees sponsored (circle #1)

Two people sign up with passkeys, then Ada starts a circle, Bayo joins, and both pay. Neither has XLM for fees: Orbit's relayer pays them. Ada's balance went up by exactly the 5 XLM she gained, with nothing taken for fees. Reproduce it with `node scripts/passkey-e2e.mjs` (from `app/`, while `npm run demo` is running).

| Step | Transaction |
|---|---|
| Ada creates a passkey wallet | [`fc4dc69b…`](https://stellar.expert/explorer/testnet/tx/fc4dc69bdd5a3634e626d3ea402e7e847c0dff5cc08b2fe2070e5bb9200bf882) |
| Bayo creates a passkey wallet | [`77578dae…`](https://stellar.expert/explorer/testnet/tx/77578dae527f73d32a4788481bdd9df10bfc2f0a99a77f75297eed2eccefd65f) |
| Ada: `create_circle` | [`98c6de5f…`](https://stellar.expert/explorer/testnet/tx/98c6de5ff169d7cb0e026ec2e65fcec540ecbb78f1f8ebcad505a05f4ad8af3c) |
| Bayo: `join` | [`45d7df6f…`](https://stellar.expert/explorer/testnet/tx/45d7df6fe20d39cd87e4e30bf90dc070e60c6618237738974f18768f271b2fa9) |
| Ada: `contribute` | [`0fb69c62…`](https://stellar.expert/explorer/testnet/tx/0fb69c62a13af9dd68ddf5db2f234ef030dd244dffaa72f124a4b6b921b41d56) |
| Bayo: `contribute`, pot paid to Ada | [`cf6b61ff…`](https://stellar.expert/explorer/testnet/tx/cf6b61ff8791a162c8061d1289ce07f19fdcd0ebfbbc9fcb63d8871579bf6634) |

That script, and the browser tests in [docs/AUDIT.md](docs/AUDIT.md), stand in a *software* passkey for a real fingerprint sensor (an automated test can't touch one). The smart-account contract still checks a real P-256 WebAuthn signature on-chain.

`npm run demo` (see [How to run](#how-to-run)) uses this deployment, so there's nothing to deploy to try it.

## How to run

You need **Node.js 22.12 or later**. Then, from the repo root:

```bash
npm run demo
```

That one command installs the app, creates a testnet account to pay fees for passkey users (funded by Friendbot and saved in `app/.env.local`, which is git-ignored), and opens the app at http://localhost:5173. It uses the live testnet contract above, so the circles listed in this README are already there.

In the app, press **Sign in → Create my account**. Your browser asks for your fingerprint, face or device PIN, and the new account gets 10,000 test XLM, so you can start or join a circle straight away. Pick **Test XLM** and **5 min (demo)** rounds when you create a circle. To try a two-person circle on one computer, open a second browser (for example Chrome and Safari), make a second account there, and join with the invite link.

Passkeys need a device with a fingerprint reader, face ID, Windows Hello or a phone nearby, and a current Chrome, Safari, Edge or Firefox.

**Or use a regular Stellar wallet** (for example [Varial](https://stellar.org/blog/foundation-news/freighter-is-now-varial) set to Testnet). It pays its own fees. To use USDC with it:

1. Fund your wallet with test XLM from [Stellar Lab](https://lab.stellar.org/account/fund).
2. Add a USDC trustline (issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`).
3. Get free test USDC from [faucet.circle.com](https://faucet.circle.com) (choose Stellar testnet).

### Test the contract

Needs Rust with the `wasm32v1-none` target (`rustup target add wasm32v1-none`).

```bash
cargo test
```

### Check it without a browser

From `app/`, after `npm run demo` has set things up:

```bash
node scripts/passkey-e2e.mjs            # two passkey wallets run a circle, fees sponsored (needs npm run demo running)
node scripts/relayer-security-test.mjs  # the fee sponsor refuses what it should
```

### Deploy your own contract (optional)

Needs Rust as above and the [Stellar CLI](https://developers.stellar.org/docs/tools/cli) 30.x (`brew install stellar-cli`).

```bash
./scripts/deploy-testnet.sh   # builds, deploys and writes app/.env.local
./scripts/demo-full-circle.sh # runs a 3-person circle with a missed payment
npm run demo
```

### Environment variables

See [`app/.env.example`](app/.env.example). Only `RELAYER_SECRET` is secret. It is read by the server and never sent to the browser (only `VITE_*` variables are), and `app/.env.local` is git-ignored.

| Variable | Meaning |
|---|---|
| `VITE_CIRCLE_CONTRACT_ID` | The Orbit contract (defaults to the live testnet contract; the deploy script sets your own) |
| `VITE_TOKEN_CONTRACT_ID` | The stablecoin to use (defaults to Circle's testnet USDC) |
| `VITE_RPC_URL` / `VITE_NETWORK_PASSPHRASE` | Network (defaults to testnet) |
| `VITE_ACCOUNT_WASM_HASH` / `VITE_WEBAUTHN_VERIFIER_ADDRESS` | Smart Account Kit's passkey wallet code and verifier (testnet defaults) |
| `VITE_RELAYER_URL` | Where passkey transactions are sent for fee sponsoring (default `/api/relay`) |
| `RELAYER_SECRET` | **Server only.** Testnet account that pays fees for passkey users (created by `npm run demo` or the deploy script) |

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
- **Fee sponsoring costs the sponsor.** Checking a passkey signature on-chain costs about 0.75 test XLM per transaction. The relayer caps the fee per transaction and limits each client to 20 requests a minute.
- **Passkeys are tied to the device** (or synced by iCloud Keychain / Google Password Manager). Adding a backup signer, such as a second device, is supported by Smart Account Kit but not yet exposed in the app.
- **Circles have at most 20 people.** The last transaction of a circle refunds every deposit, so its size grows with the circle; 20 stays well inside the network's limits (measured in the contract tests).
- Testnet only. Neither the Orbit contract nor Smart Account Kit has had a professional audit. Our own review is in [docs/AUDIT.md](docs/AUDIT.md).

## Built with

Soroban Rust SDK 30, Stellar CLI 30, Stellar JS SDK 17, Smart Account Kit (OpenZeppelin smart accounts with passkeys), Stellar Wallets Kit, React and Vite.
