#!/usr/bin/env bash
# One real round trip on Stellar testnet: deploy the vault, deposit, open a
# short-expiry EUR/USD series on the Reflector fiat oracle, buy cover, fix it
# from the oracle's expiry record, and claim.
#
#   scripts/testnet-round-trip.sh
#
# Idempotent: every phase checks deployments/testnet.json and the chain, and
# skips what is already done, so a re-run continues where it stopped.
# Needs: stellar CLI 30.0.1, jq, curl. Creates three local testnet identities
# (weir-admin, weir-lp, weir-buyer) funded by Friendbot.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STATE="$ROOT/deployments/testnet.json"
EVID="$ROOT/docs/evidence/E-007"
NET=testnet
RPC=https://soroban-testnet.stellar.org
HORIZON=https://horizon-testnet.stellar.org
USDC_SAC=CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA
USDC_ISSUER=GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5
FIAT_ORACLE=CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W
CEX_ORACLE=CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63
UNIT=10000000              # 7 decimals: USDC amounts and notional
PX=100000000000000         # 14 decimals: oracle prices
LP_DEPOSIT=$((1000 * UNIT))
NOTIONAL=$((10000 * UNIT)) # EUR 10,000
GUARD_BPS=50               # round-trip setting; the public limit is calibrated separately

mkdir -p "$(dirname "$STATE")" "$EVID"
[ -f "$STATE" ] || echo '{}' > "$STATE"
get() { jq -r "$1 // empty" "$STATE"; }
put() { local tmp; tmp=$(mktemp); jq "$1" "$STATE" > "$tmp" && mv "$tmp" "$STATE"; }
log() { printf '\n== %s\n' "$*"; }

# Runs a sending invoke, saves the transaction JSON as evidence, prints the result.
send() {
  local step=$1; shift
  local out err hash try
  err=$(mktemp)
  # A failed connection means nothing was submitted, so it is retried; any
  # other failure (a refusal) is reported as it is.
  for try in 1 2 3 4; do
    out=$(stellar contract invoke --network $NET --send=yes "$@" 2>"$err") || true
    grep -q 'client error (Connect)' "$err" || break
    echo "  connection failed, retrying ($try)" >&2
    sleep 10
  done
  hash=$(grep -oE 'Signing transaction: [0-9a-f]{64}' "$err" | tail -1 | awk '{print $3}')
  if [ -z "$hash" ]; then
    echo "no transaction hash for $step (refused or failed):" >&2
    grep -vE '^\s*$' "$err" | tail -8 >&2
    rm -f "$err"
    return 1
  fi
  rm -f "$err"
  # Signing is not success: wait for the network's verdict on this hash.
  local status="" rpc
  for _ in $(seq 1 30); do
    rpc=$(curl -s -X POST $RPC -H 'Content-Type: application/json' \
      -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"getTransaction\",\"params\":{\"hash\":\"$hash\"}}")
    status=$(echo "$rpc" | jq -r '.result.status // empty')
    [ "$status" = "SUCCESS" ] || [ "$status" = "FAILED" ] && break
    sleep 2
  done
  if [ "$status" != "SUCCESS" ]; then
    echo "$step: transaction $hash ended $status" >&2
    return 1
  fi
  echo "$rpc" | jq '.result' > "$EVID/$step-${hash:0:8}.rpc.json"
  curl -s "$HORIZON/transactions/$hash" > "$EVID/$step-${hash:0:8}.json"
  put ".txs.\"$step\" = \"$hash\""
  echo "$step: $hash" >&2
  echo "$out"
}

# CPU instructions the network's simulation assigns to a call.
cpu() {
  local xdr
  xdr=$(stellar contract invoke --network $NET --build-only "$@" 2>/dev/null)
  curl -s -X POST $RPC -H 'Content-Type: application/json' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"simulateTransaction\",\"params\":{\"transaction\":\"$xdr\"}}" |
    jq -r '.result.transactionData' |
    stellar xdr decode --type SorobanTransactionData --input single-base64 --output json |
    jq -r '.resources.instructions'
}

usdc_balance() {
  curl -s "$HORIZON/accounts/$1" |
    jq -r --arg i "$USDC_ISSUER" '[.balances[]? | select(.asset_code=="USDC" and .asset_issuer==$i) | .balance][0] // "0"'
}

ensure_identity() {
  stellar keys address "$1" >/dev/null 2>&1 || stellar keys generate "$1" --network $NET --fund >/dev/null
  curl -s -o /dev/null -w '%{http_code}' "$HORIZON/accounts/$(stellar keys address "$1")" | grep -q 200 ||
    stellar keys fund "$1" --network $NET >/dev/null
}

# Swaps XLM for USDC on the testnet exchange until the account holds `want` USDC.
ensure_usdc() {
  local who=$1 want=$2 addr have
  addr=$(stellar keys address "$who")
  have=$(usdc_balance "$addr")
  if awk "BEGIN{exit !($have >= $want)}"; then return; fi
  stellar tx new change-trust --source "$who" --line "USDC:$USDC_ISSUER" --network $NET >/dev/null 2>&1 || true
  local xlm=$(( (want * 6 / 10) + 20 ))
  stellar tx new path-payment-strict-send --source "$who" --send-asset native \
    --send-amount $((xlm * UNIT)) --destination "$addr" --dest-asset "USDC:$USDC_ISSUER" \
    --dest-min $((want * UNIT)) --network $NET >/dev/null 2>&1
  echo "$who holds $(usdc_balance "$addr") USDC"
}

log "accounts"
for who in weir-admin weir-lp weir-buyer; do ensure_identity $who; done
ADMIN=$(stellar keys address weir-admin); LP=$(stellar keys address weir-lp); BUYER=$(stellar keys address weir-buyer)
put ".admin=\"$ADMIN\" | .lp=\"$LP\" | .buyer=\"$BUYER\""
ensure_usdc weir-lp 1100
ensure_usdc weir-buyer 50

log "deploy"
(cd "$ROOT/contracts" && stellar contract build >/dev/null 2>&1)
WASM="$ROOT/contracts/target/wasm32v1-none/release/weir_vault.wasm"
SHA=$(shasum -a 256 "$WASM" | cut -d' ' -f1)
VAULT=$(get .vault)
if [ -n "$VAULT" ] && [ "$(get .wasm_sha256)" != "$SHA" ]; then
  # The contract changed: take the LP's funds out of the old vault, archive it, redeploy.
  OLD_SHARES=$(stellar contract invoke --id "$VAULT" --source weir-lp --network $NET --send=no -- \
    max_withdraw_shares --provider "$LP" 2>/dev/null | tr -d '"')
  if [ -n "$OLD_SHARES" ] && [ "$OLD_SHARES" != "0" ]; then
    send withdraw_old --id "$VAULT" --source weir-lp -- withdraw --provider "$LP" --shares "$OLD_SHARES" >/dev/null
  fi
  put ".previous += [{vault: .vault, wasm_sha256: .wasm_sha256, round_trip: .round_trip, txs: .txs}] | del(.vault, .wasm_sha256, .round_trip, .txs, .cpu)"
  VAULT=""
fi
if [ -z "$VAULT" ]; then
  VAULT=$(stellar contract deploy --wasm "$WASM" --source weir-admin --network $NET -- \
    --admin "$ADMIN" --asset $USDC_SAC 2>/dev/null)
  put ".vault=\"$VAULT\" | .wasm_sha256=\"$SHA\""
fi
echo "vault $VAULT"
view() { stellar contract invoke --id "$VAULT" --source weir-buyer --network $NET --send=no -- "$@" 2>/dev/null; }

log "deposit"
if [ "$(view shares --provider "$LP" | tr -d '"')" = "0" ]; then
  send deposit --id "$VAULT" --source weir-lp -- deposit --provider "$LP" --assets $LP_DEPOSIT >/dev/null
fi
view state

log "series"
SERIES=$(get .round_trip.series)
if [ -z "$SERIES" ]; then
  now=$(date -u +%s)
  EXPIRY=$(( (now + 900 + 299) / 300 * 300 ))
  SPOT=$(stellar contract invoke --id $FIAT_ORACLE --source weir-buyer --network $NET --send=no -- \
    lastprice --asset '{"Other":"EUR"}' 2>/dev/null | jq -r .price)
  # Strike 5 pips below spot, ceiling 50 pips above the strike: a small, real payout if EUR holds.
  STRIKE=$(( SPOT / (PX / 10000) * (PX / 10000) - 5 * PX / 10000 ))
  BOUND=$(( STRIKE + 50 * PX / 10000 ))
  TERMS=$(jq -cn --arg o $FIAT_ORACLE --arg g $CEX_ORACLE --arg k "$STRIKE" --arg b "$BOUND" \
    --argjson e $EXPIRY --argjson bps $GUARD_BPS '{
      oracle:$o, asset:{Other:"EUR"}, kind:"Call", strike:$k, bound:$b, expiry:$e,
      sigma:"70000000000000000", max_unchanged_slots:12,
      guard:{Reflector:{oracle:$g, asset:{Other:"EURC"}, max_divergence_bps:$bps}} }')
  SERIES=$(send create_series --id "$VAULT" --source weir-admin -- create_series --terms "$TERMS")
  put ".round_trip.series=$SERIES | .round_trip.expiry=$EXPIRY | .round_trip.spot_at_creation=\"$SPOT\" | .round_trip.terms=$TERMS"
fi
EXPIRY=$(get .round_trip.expiry)
echo "series $SERIES, expiry $(date -u -r "$EXPIRY" '+%Y-%m-%d %H:%M:%S UTC')"

log "quote and buy"
COVER=$(get .round_trip.cover)
# A buy that landed but whose hash was lost is found on chain, not repeated.
if [ -z "$COVER" ] && view cover --id 0 >/dev/null 2>&1 &&
  [ "$(view cover --id 0 | jq -r '"\(.owner) \(.series)"')" = "$BUYER $SERIES" ]; then
  COVER=0; put ".round_trip.cover=0"
fi
if [ -z "$COVER" ]; then
  QUOTE=$(view quote --series "$SERIES" --notional $NOTIONAL)
  echo "quote $QUOTE"
  put ".round_trip.quote=$QUOTE | .cpu.quote=$(cpu --id "$VAULT" --source weir-buyer -- quote --series "$SERIES" --notional $NOTIONAL)"
  PREMIUM=$(echo "$QUOTE" | jq -r .premium)
  COVER=$(send buy --id "$VAULT" --source weir-buyer -- buy --buyer "$BUYER" --series "$SERIES" \
    --notional $NOTIONAL --max_premium "$PREMIUM")
  put ".round_trip.cover=$COVER"
fi
view cover --id "$COVER"
view state

log "wait for the expiry record"
until stellar contract invoke --id $FIAT_ORACLE --source weir-buyer --network $NET --send=no -- \
  price --asset '{"Other":"EUR"}' --timestamp "$EXPIRY" 2>/dev/null | grep -q '"price"'; do
  printf '.'; sleep 30
done
echo
stellar contract invoke --id $FIAT_ORACLE --source weir-buyer --network $NET --send=no -- \
  price --asset '{"Other":"EUR"}' --timestamp "$EXPIRY" 2>/dev/null
stellar contract invoke --id $CEX_ORACLE --source weir-buyer --network $NET --send=no -- \
  price --asset '{"Other":"EURC"}' --timestamp "$EXPIRY" 2>/dev/null

log "fix"
STATUS=$(view series --id "$SERIES" | jq -r .status)
if [ "$STATUS" = "Open" ]; then
  put ".cpu.fix=$(cpu --id "$VAULT" --source weir-buyer -- fix --series "$SERIES")"
  send fix --id "$VAULT" --source weir-buyer -- fix --series "$SERIES" >/dev/null || true
  STATUS=$(view series --id "$SERIES" | jq -r .status)
  if [ "$STATUS" = "Open" ]; then
    echo "fix was refused; voiding"
    send void --id "$VAULT" --source weir-buyer -- void --series "$SERIES" >/dev/null
  fi
fi
view series --id "$SERIES"

log "claim"
if [ "$(view cover --id "$COVER" | jq -r .claimed)" = "false" ]; then
  PAID=$(send claim --id "$VAULT" --source weir-buyer -- claim --cover "$COVER")
  put ".round_trip.claimed=$PAID"
fi
view cover --id "$COVER"
view state
log "done"
jq . "$STATE"
