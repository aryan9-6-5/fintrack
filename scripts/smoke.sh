#!/usr/bin/env bash
# Calls a running copy the way a person would: sign up, add, get flagged, read the summary.
set -euo pipefail
base=${1:?usage: smoke.sh <address>}
json='Content-Type: application/json'
token=$(curl -fsS "$base/api/auth/register" -H "$json" -d "{\"email\":\"smoke-$RANDOM$RANDOM@example.com\",\"password\":\"smoke-test-1\"}" | sed 's/.*"token":"\([^"]*\)".*/\1/')
add() { curl -fsS "$base/api/transactions" -H "$json" -H "Authorization: Bearer $token" -d "{\"amount\":$1,\"type\":\"EXPENSE\",\"category\":\"$2\"}"; }
add 100 Food | grep -q '"isFlagged":false'
add 900 Phone | grep -q '"isFlagged":true'
curl -fsS "$base/api/transactions/summary" -H "Authorization: Bearer $token" | grep -q '"category":"Phone"'
curl -fsS "$base/sample.csv" | curl -fsS "$base/api/statements" -H 'Content-Type: text/csv' -H "Authorization: Bearer $token" --data-binary @- | grep -q '"skipped":0'
curl -fsS "$base/api/insights" -H "Authorization: Bearer $token" | grep -q DOUBLE_CHARGE
curl -fsS -X DELETE "$base/api/account" -H "Authorization: Bearer $token"
[ "$(curl -s -o /dev/null -w '%{http_code}' "$base/api/transactions")" = 401 ]
curl -fsS "$base/" | grep -q FinTrack
curl -fsSL "$base/swagger-ui.html" > /dev/null
echo "All good: $base"
