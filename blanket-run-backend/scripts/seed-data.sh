#!/usr/bin/env bash
set -euo pipefail

ENDPOINT="${DYNAMODB_ENDPOINT:-http://localhost:8000}"
REGION="${AWS_REGION:-us-east-1}"
PICKUPS_TABLE="${PICKUPS_TABLE:-blanket-run-pickups}"
SHELTER_TABLE="${SHELTER_REQUESTS_TABLE:-blanket-run-shelter-requests}"

export AWS_ACCESS_KEY_ID="${AWS_ACCESS_KEY_ID:-local}"
export AWS_SECRET_ACCESS_KEY="${AWS_SECRET_ACCESS_KEY:-local}"
export AWS_DEFAULT_REGION="${REGION}"

NOW_ISO="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"

echo "Seeding sample pickups into ${PICKUPS_TABLE}..."

put_pickup() {
  local json="$1"
  aws dynamodb put-item \
    --table-name "${PICKUPS_TABLE}" \
    --item "${json}" \
    --endpoint-url "${ENDPOINT}" >/dev/null
}

put_pickup "{
  \"pickupId\": {\"S\": \"pickup-001\"},
  \"title\": {\"S\": \"Downtown Wool Blankets Bundle\"},
  \"description\": {\"S\": \"12 freshly laundered heavyweight wool blankets boxed for pickup.\"},
  \"location\": {\"S\": \"245 Pine St, Suite 100 (Lobby Desk)\"},
  \"items\": {\"L\": [{\"S\": \"Wool Blankets\"}, {\"S\": \"Fleece Throws\"}]},
  \"quantity\": {\"N\": \"12\"},
  \"status\": {\"S\": \"AVAILABLE\"},
  \"createdAt\": {\"S\": \"${NOW_ISO}\"},
  \"updatedAt\": {\"S\": \"${NOW_ISO}\"}
}"

put_pickup "{
  \"pickupId\": {\"S\": \"pickup-002\"},
  \"title\": {\"S\": \"Northside Winter Coats & Parkas\"},
  \"description\": {\"S\": \"Assorted adult medium-XL insulated winter coats and waterproof parkas.\"},
  \"location\": {\"S\": \"880 Elm Ave (Community Center Side Door)\"},
  \"items\": {\"L\": [{\"S\": \"Winter Coats\"}, {\"S\": \"Insulated Parkas\"}]},
  \"quantity\": {\"N\": \"18\"},
  \"status\": {\"S\": \"AVAILABLE\"},
  \"createdAt\": {\"S\": \"${NOW_ISO}\"},
  \"updatedAt\": {\"S\": \"${NOW_ISO}\"}
}"

put_pickup "{
  \"pickupId\": {\"S\": \"pickup-003\"},
  \"title\": {\"S\": \"Thermal Socks & Knit Beanies Pack\"},
  \"description\": {\"S\": \"New packaged merino wool socks, knit beanies, and thermal gloves.\"},
  \"location\": {\"S\": \"1420 Oak Blvd, Apt 2B (Porch Bin)\"},
  \"items\": {\"L\": [{\"S\": \"Thermal Socks\"}, {\"S\": \"Knit Beanies\"}, {\"S\": \"Winter Gloves\"}]},
  \"quantity\": {\"N\": \"40\"},
  \"status\": {\"S\": \"AVAILABLE\"},
  \"createdAt\": {\"S\": \"${NOW_ISO}\"},
  \"updatedAt\": {\"S\": \"${NOW_ISO}\"}
}"

put_pickup "{
  \"pickupId\": {\"S\": \"pickup-004\"},
  \"title\": {\"S\": \"Zero-Degree Sleeping Bags & Mats\"},
  \"description\": {\"S\": \"6 cold-weather sleeping bags and foam sleeping pads from outdoor gear drive.\"},
  \"location\": {\"S\": \"510 Cedar Lane (Garage Dropoff)\"},
  \"items\": {\"L\": [{\"S\": \"Sleeping Bags\"}, {\"S\": \"Sleeping Mats\"}]},
  \"quantity\": {\"N\": \"6\"},
  \"status\": {\"S\": \"AVAILABLE\"},
  \"createdAt\": {\"S\": \"${NOW_ISO}\"},
  \"updatedAt\": {\"S\": \"${NOW_ISO}\"}
}"

put_pickup "{
  \"pickupId\": {\"S\": \"pickup-005\"},
  \"title\": {\"S\": \"Kids Winter Gear & Scarves\"},
  \"description\": {\"S\": \"Youth jackets, fleece scarves, and waterproof mittens sorted by size.\"},
  \"location\": {\"S\": \"315 Maple Court (Front Porch)\"},
  \"items\": {\"L\": [{\"S\": \"Youth Jackets\"}, {\"S\": \"Scarves\"}, {\"S\": \"Mittens\"}]},
  \"quantity\": {\"N\": \"22\"},
  \"status\": {\"S\": \"AVAILABLE\"},
  \"createdAt\": {\"S\": \"${NOW_ISO}\"},
  \"updatedAt\": {\"S\": \"${NOW_ISO}\"}
}"

echo "Seeding sample shelter requests into ${SHELTER_TABLE}..."

aws dynamodb put-item \
  --table-name "${SHELTER_TABLE}" \
  --item "{
    \"id\": {\"S\": \"sr-001\"},
    \"shelterName\": {\"S\": \"Harbor Lights Emergency Shelter\"},
    \"itemNeeded\": {\"S\": \"Heavy Wool Blankets\"},
    \"quantity\": {\"N\": \"35\"},
    \"urgency\": {\"S\": \"HIGH\"},
    \"status\": {\"S\": \"OPEN\"},
    \"notes\": {\"S\": \"Temperatures dropping below freezing tonight.\"},
    \"createdAt\": {\"S\": \"${NOW_ISO}\"},
    \"updatedAt\": {\"S\": \"${NOW_ISO}\"}
  }" \
  --endpoint-url "${ENDPOINT}" >/dev/null

aws dynamodb put-item \
  --table-name "${SHELTER_TABLE}" \
  --item "{
    \"id\": {\"S\": \"sr-002\"},
    \"shelterName\": {\"S\": \"St. Jude Warming Center\"},
    \"itemNeeded\": {\"S\": \"Thermal Socks (Pairs)\"},
    \"quantity\": {\"N\": \"80\"},
    \"urgency\": {\"S\": \"MEDIUM\"},
    \"status\": {\"S\": \"OPEN\"},
    \"notes\": {\"S\": \"Adult sizes M-XL preferred.\"},
    \"createdAt\": {\"S\": \"${NOW_ISO}\"},
    \"updatedAt\": {\"S\": \"${NOW_ISO}\"}
  }" \
  --endpoint-url "${ENDPOINT}" >/dev/null

echo "Seed complete: 5 pickups and 2 shelter requests added."
