#!/usr/bin/env bash
set -euo pipefail

ENDPOINT="${DYNAMODB_ENDPOINT:-http://localhost:8000}"
REGION="${AWS_REGION:-us-east-1}"
PICKUPS_TABLE="${PICKUPS_TABLE:-blanket-run-pickups}"
SHELTER_TABLE="${SHELTER_REQUESTS_TABLE:-blanket-run-shelter-requests}"
DONATIONS_TABLE="${DONATIONS_TABLE:-blanket-run-donations}"
BUNDLES_TABLE="${BUNDLES_TABLE:-blanket-run-bundles}"
AUDIT_TABLE="${AUDIT_TABLE:-blanket-run-audit}"
IDEMPOTENCY_TABLE="${IDEMPOTENCY_TABLE:-blanket-run-idempotency}"
AUTH_CHALLENGES_TABLE="${AUTH_CHALLENGES_TABLE:-blanket-run-auth-challenges}"
AUTH_SESSIONS_TABLE="${AUTH_SESSIONS_TABLE:-blanket-run-auth-sessions}"

export AWS_ACCESS_KEY_ID="${AWS_ACCESS_KEY_ID:-local}"
export AWS_SECRET_ACCESS_KEY="${AWS_SECRET_ACCESS_KEY:-local}"
export AWS_DEFAULT_REGION="${REGION}"

create_table() {
  local table_name="$1"
  local pk_name="$2"
  echo "Creating table ${table_name} (PK: ${pk_name}) at ${ENDPOINT}..."
  if aws dynamodb describe-table --table-name "${table_name}" --endpoint-url "${ENDPOINT}" >/dev/null 2>&1; then
    echo "  Table ${table_name} already exists, skipping."
  else
    aws dynamodb create-table \
      --table-name "${table_name}" \
      --attribute-definitions "AttributeName=${pk_name},AttributeType=S" \
      --key-schema "AttributeName=${pk_name},KeyType=HASH" \
      --billing-mode PAY_PER_REQUEST \
      --endpoint-url "${ENDPOINT}" >/dev/null
    echo "  Created ${table_name}."
  fi
}

create_table "${PICKUPS_TABLE}" "pickupId"
create_table "${SHELTER_TABLE}" "id"
create_table "${DONATIONS_TABLE}" "donationId"
create_table "${BUNDLES_TABLE}" "bundleId"
create_table "${AUDIT_TABLE}" "id"
create_table "${IDEMPOTENCY_TABLE}" "token"
create_table "${AUTH_CHALLENGES_TABLE}" "contactKey"
create_table "${AUTH_SESSIONS_TABLE}" "tokenHash"

echo "All 8 local tables ready."
