#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-http://127.0.0.1:3000}"
BUNDLE_ID="${2:-}"
AUTH_TOKEN="${3:-}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
node "${SCRIPT_DIR}/RaceTest.mjs" "${BASE_URL}" "${BUNDLE_ID}" "${AUTH_TOKEN}"
