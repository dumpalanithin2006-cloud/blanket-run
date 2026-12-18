#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-http://127.0.0.1:3000}"
PICKUP_ID="${2:-pickup-001}"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "${TMP_DIR}"' EXIT

echo "Firing 20 concurrent POST ${BASE_URL}/claim requests for pickupId=${PICKUP_ID}..."

for i in $(seq 1 20); do
  (
    code=$(curl -sS -o "${TMP_DIR}/body_${i}.json" -w "%{http_code}" \
      -X POST "${BASE_URL}/claim" \
      -H "Content-Type: application/json" \
      -d "{\"pickupId\":\"${PICKUP_ID}\",\"volunteerName\":\"ConcurrentVol-${i}\"}")
    echo "${code}" > "${TMP_DIR}/status_${i}.txt"
  ) &
done

wait

ok_count=0
conflict_count=0
other_count=0

for i in $(seq 1 20); do
  status=$(cat "${TMP_DIR}/status_${i}.txt")
  body=$(cat "${TMP_DIR}/body_${i}.json")
  if [[ "${status}" == "200" ]]; then
    ok_count=$((ok_count + 1))
    echo "Winner (Volunteer ${i}): ${body}"
  elif [[ "${status}" == "409" ]]; then
    conflict_count=$((conflict_count + 1))
  else
    other_count=$((other_count + 1))
    echo "Unexpected (${status}) for Volunteer ${i}: ${body}"
  fi
done

echo "Summary: 200=${ok_count}, 409=${conflict_count}, other=${other_count}"
if [[ "${ok_count}" -ne 1 || "${conflict_count}" -ne 19 ]]; then
  echo "FAILED: Expected 1 success (200) and 19 conflicts (409)."
  exit 1
fi
echo "PASSED: Exactly 1 volunteer claimed the pickup; 19 received 409."
