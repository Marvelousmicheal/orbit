# Orbit self-audit, 18 December 2026

A review of the contract, the fee sponsor (relayer) and the web app, followed by a click-through of every action on Stellar testnet. This is our own review, not a professional audit.

## What was tested

| Check | Result |
|---|---|
| Contract unit tests (`cargo test`) | ✅ 17 pass |
| Contract lint (`cargo clippy -- -D warnings`) and wasm build | ✅ Clean, 14.3 KB |
| App type check and production build | ✅ Clean |
| Relayer security checks ([`app/scripts/relayer-security-test.mjs`](../app/scripts/relayer-security-test.mjs)) | ✅ 6 of 6 |
| Passkey end-to-end script ([`app/scripts/passkey-e2e.mjs`](../app/scripts/passkey-e2e.mjs)) | ✅ Circle #4 |
| Every page at phone width (375 px): no sideways scrolling | ✅ |

### In the browser, on testnet

Two passkey accounts, Bayo and Chidi, created through the real sign-in screen. Fees were paid by the relayer throughout.

| Action | Circle | Result |
|---|---|---|
| Create account | – | ✅ 17–35 s (deploys the wallet and adds test XLM) |
| Sign back in with an existing passkey | – | ✅ 5 s |
| Create a circle | #5, #6 | ✅ About 15 s |
| Join from an invite link while signed out | #6 | ✅ Sign-up, then join |
| Leave before the start | #6 | ✅ Deposit of 5 XLM returned in full |
| Cancel (with the new confirm step) | #6 | ✅ Deposit returned; "Keep it" backs out |
| Pay on time | #5 | ✅ Track record updates at once |
| Miss a payment, then *Cover missed payments & pay out* | #5 | ✅ Bayo received the 10 XLM pot; the missed 5 came from Bayo's deposit; record shows "1 missed" |
| Last payment finishes the circle | #5 | ✅ Chidi received the pot and the deposit back (net +10 XLM); status Completed |
| Add 10,000 test XLM | – | ✅ |
| Circle that doesn't exist (`#/c/999`) | – | ✅ "That circle doesn't exist." with a way back |

Not tested: a browser wallet extension (Freighter, xBull…), because none is installed on the test machine. The stand-in passkey used for automated testing replaces only the fingerprint prompt; the real Touch ID path was tested by hand earlier.

## Findings and fixes

### Critical

1. **The relayer could be made to spend its own money.** A request with an empty authorization list was filled in from the relayer's own simulation, so the relayer signed as itself. Someone could have had it create circles with the relayer as the paying member. **Fixed:** the relayer now rebuilds the transaction and refuses it if any authorization would come from its own account. Covered by the security script.

### High

2. **Very large circles could never finish.** The last transaction refunds every deposit and updates every record. We measured it: 30 members uses about 60% of testnet's memory limit per transaction, and 40 goes over, which would lock every deposit. **Fixed:** the maximum is now 20 members (about a fifth of the limit), with a test that fails if the largest circle gets too close to any network limit. The app already capped circles at 20.
3. **Storage could expire during a long circle.** The contract's own storage lifetime was only extended when a circle was created, and a member's deposit record only when they joined. **Fixed:** every action extends the contract's lifetime, and each payment extends the payer's deposit record.

> Fixes 2 and 3 are deployed: the contract was redeployed on 18 December 2026 as [`CB67ZMUD…GEQO`](https://stellar.expert/explorer/testnet/contract/CB67ZMUDSD3EFGXWAIDAMGPCLL6DT6X6J4XNFZZNIQUYVNWAPKKRGEQO). The browser tests above ran on the previous contract (`CB342AFJ…`); the app code is the same for both.

### Medium

4. **The relayer sponsored any function, including read-only ones, without a rate limit.** **Fixed:** only the six Orbit actions are sponsored, and each client gets 20 requests a minute.
5. **A missing circle crashed the page.** The contract client returns an error value instead of throwing, and the page treated it as a circle. **Fixed:** every read checks for that error.
6. **Cancelling was a single tap.** It ends the circle for everyone and can't be undone. **Fixed:** an inline "Cancel this circle for everyone?" step.
7. **Moving between circles briefly showed the previous circle under the new address**, with its buttons live. **Fixed:** the page clears at once, and late answers for the old circle are ignored.
8. **A failed balance check showed 0.** During a network drop the balance read as zero. **Fixed:** shows "—" until known and keeps the last known value on failure.

### Low

9. Names are limited to 64 *bytes* on-chain, so emoji or accented names could fail after signing. The form now warns before sending.
10. A circle with no deposit now warns that missed payments can't be covered.
11. An overdue round now explains the choices (cover the missed payment, or pay late).
12. The finished-circle message no longer claims every deposit was returned when one was used.
13. Balances showed all seven decimals ("9,997.1025785"); they now show cents, rounded down. "1 people", running circles listed after cancelled ones, open seats shown on cancelled circles, a track record stuck on "Loading…" when the read failed, and a timeout message that didn't say what to do. All fixed.

## Known and accepted

- **Anyone with the link can join a circle that is filling up.** There is no approval step. Groups share the link privately, and the creator can cancel before the start.
- **A circle with no deposit is allowed.** The form warns about it.
- **The deposit covers one missed payment.** A member who stops paying after getting their pot can cost the group more. This is the classic risk of savings circles, and the track record exists to help with it.
