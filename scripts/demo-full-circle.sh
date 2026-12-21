#!/usr/bin/env bash
# Run one complete savings circle on testnet with three test people, including
# a missed payment that gets covered by the safety deposit.
#
#   Round 1: everyone pays            -> person 1 gets the pot
#   Round 2: person 3 misses          -> after the deadline, `settle` covers it
#                                        from their deposit; person 2 gets the pot
#   Round 3: everyone pays            -> person 3 gets the pot, circle completes,
#                                        leftover deposits are returned
#
# Uses test XLM (via its Stellar Asset Contract) so the test people can be funded
# by Friendbot; the contract works the same with USDC.
#
# Usage: ./scripts/demo-full-circle.sh   (needs the Stellar CLI and app/.env.local)
set -euo pipefail
cd "$(dirname "$0")/.."

NET=testnet
C=$(grep '^VITE_CIRCLE_CONTRACT_ID=' app/.env.local | cut -d= -f2)
[ -n "$C" ] || { echo "No contract ID in app/.env.local. Run ./scripts/deploy-testnet.sh first."; exit 1; }

P1=orbit-deployer
P2=orbit-demo-2
P3=orbit-demo-3
for id in "$P1" "$P2" "$P3"; do
  stellar keys address "$id" >/dev/null 2>&1 || stellar keys generate "$id" --network "$NET" --fund
done
A1=$(stellar keys address $P1); A2=$(stellar keys address $P2); A3=$(stellar keys address $P3)

TOKEN=$(stellar contract id asset --asset native --network "$NET")
UNIT=10000000           # 1 XLM in stroops (7 decimals)
AMOUNT=$((10 * UNIT))   # 10 XLM per round
DEPOSIT=$((10 * UNIT))  # 10 XLM safety deposit
PERIOD=60               # 1-minute rounds (the contract's minimum)

TX_LOG=$(mktemp)
call() { # call <identity> <function> [args…]; prints the result, logs the tx link
  local who=$1; shift
  local out
  out=$(stellar contract invoke --id "$C" --source-account "$who" --network "$NET" --send=yes -- "$@" 2>&1) \
    || { echo "$out" >&2; return 1; }
  echo "$out" | grep -o 'https://stellar.expert/explorer/testnet/tx/[0-9a-f]*' | tail -1 | sed "s#^#$1  #" >> "$TX_LOG" || true
  echo "$out" | tail -1
}
view() { # read-only call; retries because the RPC can briefly return nothing right after a write
  local out=""
  for _ in 1 2 3 4 5; do
    out=$(stellar contract invoke --id "$C" --source-account $P1 --network "$NET" --send=no -- "$@" 2>/dev/null | tail -1) || true
    [ -n "$out" ] && break
    sleep 2
  done
  echo "$out"
}
field() { python3 -c "import sys,json; print(json.load(sys.stdin)['$1'])"; }
balance() { stellar contract invoke --id "$TOKEN" --source-account $P1 --network "$NET" --send=no -- balance --id "$1" 2>/dev/null | tail -1 | tr -d '"'; }
wait_past_deadline() {
  local deadline; deadline=$(view get_circle --circle_id "$ID" | field deadline)
  echo "   waiting for the round deadline to pass…"
  while [ "$(date +%s)" -le $((deadline + 6)) ]; do sleep 5; done
}
check() { # check <description> <actual> <expected>
  if [ "$2" == "$3" ]; then echo "   ✓ $1"; else echo "   ✗ $1: expected $3, got $2"; FAILED=1; fi
}
FAILED=0
# The contract holds every circle's money, so measure only what this circle adds.
held() { echo $(( $(balance "$C") - START )); }

echo "Contract $C"
echo "People: 1=$A1  2=$A2  3=$A3"

START=$(balance "$C")
# Track records add up across every circle; note person 3's misses before this one.
MISSED_BEFORE=$(view stats --member "$A3" | field missed)
echo "1. Person 1 starts a 3-person circle: 10 XLM a round, 10 XLM deposit"
ID=$(call $P1 create_circle --creator "$A1" --name "Full-circle demo" --token "$TOKEN" \
  --contribution $AMOUNT --collateral $DEPOSIT --period $PERIOD --max_members 3)
echo "   circle #$ID"

echo "2. Persons 2 and 3 join (the circle starts when it's full)"
call $P2 join --circle_id "$ID" --member "$A2" >/dev/null
call $P3 join --circle_id "$ID" --member "$A3" >/dev/null
check "circle is active" "$(view get_circle --circle_id "$ID" | field status)" "Active"
check "contract holds the 3 deposits" "$(held)" "$((3 * DEPOSIT))"

echo "3. Round 1: everyone pays, person 1 receives the pot"
call $P1 contribute --circle_id "$ID" --member "$A1" >/dev/null
call $P2 contribute --circle_id "$ID" --member "$A2" >/dev/null
call $P3 contribute --circle_id "$ID" --member "$A3" >/dev/null
check "now in round 2" "$(view get_circle --circle_id "$ID" | field round)" "1"
check "pot paid out, only deposits left" "$(held)" "$((3 * DEPOSIT))"

echo "4. Round 2: persons 1 and 2 pay, person 3 misses"
call $P1 contribute --circle_id "$ID" --member "$A1" >/dev/null
call $P2 contribute --circle_id "$ID" --member "$A2" >/dev/null
check "one person still owes" "$(view unpaid --circle_id "$ID")" "[\"$A3\"]"
wait_past_deadline
echo "   anyone can settle; person 2 does it"
call $P2 settle --circle_id "$ID" >/dev/null
check "now in round 3" "$(view get_circle --circle_id "$ID" | field round)" "2"
check "person 3's deposit was used" "$(view member_info --circle_id "$ID" --member "$A3" | field collateral_left)" "0"
check "contract holds 2 deposits" "$(held)" "$((2 * DEPOSIT))"

echo "5. Round 3: everyone pays, person 3 receives the pot, circle completes"
call $P1 contribute --circle_id "$ID" --member "$A1" >/dev/null
call $P2 contribute --circle_id "$ID" --member "$A2" >/dev/null
call $P3 contribute --circle_id "$ID" --member "$A3" >/dev/null
check "circle completed" "$(view get_circle --circle_id "$ID" | field status)" "Completed"
check "contract holds nothing for this circle" "$(held)" "0"

echo "6. Track records"
for n in 1 2 3; do
  addr_var="A$n"
  echo "   person $n: $(view stats --member "${!addr_var}")"
done
check "person 3 has one more missed payment" "$(( $(view stats --member "$A3" | field missed) - MISSED_BEFORE ))" "1"

echo
echo "Transactions:"
cat "$TX_LOG"
rm -f "$TX_LOG"
[ "$FAILED" = 0 ] && echo "All checks passed." || { echo "Some checks failed."; exit 1; }
