# Orbit demo video script

**Length:** about 3 minutes. **Format:** screen recording with your voice over it.

The judges score Working product (30), Innovation (25), Market fit (25) and Code quality (20), and ties go to Working product. So most of the video is the real app doing real things on the Stellar test network, live.

---

## Before you record

**Set up two people on one Mac.** Use two different browsers so each has its own account:

| Person | Browser | Plays |
|---|---|---|
| Ada | Chrome | Starts the circle |
| Bayo | Safari | Joins from the invite link |

1. Start the app: `cd app && npm run dev`, then open http://localhost:5173 in both browsers.
2. Make both accounts **before** recording, so you don't spend screen time on two sign-ups:
   - In Safari, create Bayo's account with Touch ID. You'll show Ada's sign-up live in the video.
3. Have these tabs ready in Chrome, in this order:
   - http://localhost:5173 (the landing page)
   - http://localhost:5173/#/c/3 (the finished circle with the missed payment)
   - The settle transaction: https://stellar.expert/explorer/testnet/tx/ec3cbf369bf864d543420cc05765e06c77c9e4886b3cac0a1008162f8763b958
   - The contract: https://stellar.expert/explorer/testnet/contract/CB67ZMUDSD3EFGXWAIDAMGPCLL6DT6X6J4XNFZZNIQUYVNWAPKKRGEQO
4. Have a terminal open in the project folder, with the text made larger (Cmd +).
5. Window size about 1280 × 800. Hide the bookmarks bar and close other tabs.
6. Do one full practice run. Every transaction takes 5 to 10 seconds. Cut the waiting out when you edit, but leave one wait in so people can see it's real.

**Record your voice separately** if you can. It's easier to match the words to the screen afterwards.

---

## The script

Each scene lists what's on screen and what you say. The spoken lines are written to be read out loud, so feel free to put them in your own words.

### 1. The problem (0:00 – 0:25)

**On screen:** Landing page hero, with the ring moving. Scroll slowly down to the row of names.

> Hundreds of millions of people save money with a savings circle. In Nigeria it's ajo or esusu, in Ghana it's susu, in Kenya a chama, in Mexico a tanda.
>
> Everyone pays the same amount every week, and each week one person takes home the whole pot.
>
> It works, until the person holding the money spends it, gets robbed, or disappears.

### 2. The idea (0:25 – 0:40)

**On screen:** Scroll to "Savings circles work. Until the person holding the money doesn't." and the two cards side by side.

> Orbit takes that job away from people. The money waits in a smart contract on Stellar that nobody can touch, not even us. It pays the pot out by itself, and a safety deposit covers anyone who misses a payment.

### 3. Sign up with a fingerprint (0:40 – 1:00)

**On screen:** Click **Sign in** (top right). The sign-in sheet opens. Type "Ada", click **Create my account**, touch Touch ID. Cut the wait, then click **Open app**. The balance card shows the new account's test money.

> Most people in these circles have never used crypto, so there's no wallet to install and no 24-word recovery phrase. You sign up with your fingerprint or face ID, like unlocking your phone.
>
> That's a real Stellar smart wallet, created just now, and on the test network it comes with free test money to try things.

### 4. Start a circle (1:00 – 1:20)

**On screen:**
1. Click **Start a circle**. Name it "Family ajo" and keep **Test XLM**.
2. Set 10 each, choose **5 min (demo)**, and set the slider to **2 people**.
3. Point at the preview on the right, then click **Create circle**.
4. The circle page opens. Click **Copy invite link**.

> I'll start a circle: 10 each, two people, and five-minute rounds so we can watch it happen. The preview shows exactly what everyone signs up for.
>
> Everything you see on this page is read live from the contract.

### 5. A friend joins and everyone pays (1:20 – 2:00)

**On screen:**
1. Switch to Safari, which is signed in as Bayo, and paste the invite link.
2. Click **Join · 10.00 XLM deposit** and touch Touch ID. The circle starts, the ring lights up, and "This round" shows the countdown.
3. Click **Pay 10.00 XLM** as Bayo.
4. Switch to Chrome and click **Pay 10.00 XLM** as Ada.
5. The pot pays out: the ring moves to round 2. Wait about 15 seconds for Ada's balance in the header to refresh and show the 20 XLM pot arriving.

> My friend opens the link, joins with their own fingerprint, and puts down the safety deposit. The circle is full, so it starts by itself.
>
> Everyone pays their share. The moment the last person pays, the contract sends the whole pot to whoever's turn it is. Nobody had to press a "pay out" button.
>
> And notice the balances: the only money that moved is the payments. Orbit pays the network fees, so members never need crypto just to pay a fee.

### 6. When someone doesn't pay (2:00 – 2:25)

**On screen:**
1. Open the circle #3 tab, which is the completed 3-person circle.
2. Show the ring, which reads "Done", and the members list. Point at person 3's track record: "6 of 9 on time · 3 missed". It counts every circle they've been in, which is what makes it useful to the next group.
3. Switch to the settle transaction on Stellar Expert.

> Here's the hard case. In this circle, the third person skipped a payment. After the deadline, anyone in the group can press "Cover missed payments". The missing amount came out of that person's deposit, the round still paid out in full, and the circle finished normally.
>
> And it's remembered. Every member has a track record kept by the contract, across every circle they join. It's the start of a credit history for people banks don't see.
>
> Every one of these steps is a public transaction you can check.

### 7. Under the hood (2:25 – 2:45)

**On screen:**
1. In the terminal, run `cargo test`. The 17 tests pass.
2. Open the contract on Stellar Expert.

> It's one Soroban contract written in Rust, with 17 tests covering joins, payouts, missed payments, refunds and the largest allowed circle. Sign-in uses passkey smart accounts. Orbit runs a small fee service that only pays for Orbit transactions.

### 8. Why Stellar, and what's next (2:45 – 3:05)

**On screen:** Back on the landing page, scroll to the questions, then to the final "Start your circle" panel.

> Stellar fits this perfectly: payments settle in seconds for a low fee, USDC is built in, and passkeys mean anyone with a phone can join.
>
> Next we want circles in real USDC on mainnet after an audit, and payment reminders by text message. Orbit lets you save with your people, without having to trust a collector.

**End card (3 seconds):** "Orbit · Savings circles on Stellar", the GitHub link, and the contract ID.

---

## Things to keep true in the video

- Say **"test network"** at least once. Everything shown runs on testnet with free test money, and the contract hasn't been audited.
- Fees are paid by Orbit's fee service for fingerprint accounts. People using a regular wallet like Varial pay their own (tiny) fee.
- Track records are real but only cover Orbit circles. Don't describe them as a credit score.

## Shots to grab as backup

If something goes wrong while recording live, these still images or clips cover each claim:

- The hero section of the landing page.
- The Touch ID prompt appearing over the sign-in sheet.
- The circle page right after the payout, with the ring on round 2.
- The settle transaction on Stellar Expert.
- `cargo test` passing.
