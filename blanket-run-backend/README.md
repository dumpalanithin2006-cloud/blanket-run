# Blanket Run Backend

Production-quality serverless backend for **Blanket Run** — a winter donation and volunteer pickup coordination platform built with **Java 17**, **AWS Lambda**, **API Gateway (REST)**, **Amazon DynamoDB**, and **AWS SAM**.

---

## Architecture Overview

- **8 single-purpose AWS Lambda handlers** behind an explicit `AWS::Serverless::Api` (`BlanketRunApi`, stage `Prod`).
- **3 on-demand DynamoDB tables**:
  - `Pickups` (`PK: pickupId`)
  - `ShelterRequests` (`PK: id`)
  - `Donations` (`PK: donationId`)
- **Atomic concurrency control**: `POST /claim` uses a single DynamoDB `UpdateItem` with a `ConditionExpression` — no in-memory locks, no read-then-write race conditions.
- **Lazy lease expiry**: Claims expire after `CLAIM_TTL_SECONDS` (default `900` seconds / 15 minutes). Expired claims are automatically re-claimable and surfaced as `AVAILABLE` on `GET /pickups` without relying on DynamoDB TTL (which can take up to 48 hours to delete items).
- **Performance**: Static `DynamoDbClient` initialized outside handlers with `UrlConnectionHttpClient`, `MemorySize: 512`, `Timeout: 15`, and **AWS Lambda SnapStart** (`ApplyOn: PublishedVersions` with `AutoPublishAlias: live`).

---

## Prerequisites

- **JDK 17** (`java -version`)
- **Apache Maven 3.8+** (`mvn -version`)
- **Docker** & **Docker Compose** (`docker --version`)
- **AWS CLI v2** (`aws --version`)
- **AWS SAM CLI** (`sam --version`)
- **Postman** (optional, for importing the collection/environments; or Newman CLI for headless runs)

---

## Local Development Setup

All commands below assume you are inside `blanket-run-backend/`.

### 1. Start DynamoDB Local

```bash
docker compose up -d
```

DynamoDB Local runs on `http://localhost:8000` with `-sharedDb -inMemory` on the `blanket-run-net` Docker bridge network.

### 2. Create Local Tables & Seed Sample Data

**Windows (PowerShell):**
```powershell
.\scripts\create-local-tables.ps1
.\scripts\seed-data.ps1
```

**macOS / Linux / Git Bash:**
```bash
chmod +x scripts/*.sh
./scripts/create-local-tables.sh
./scripts/seed-data.sh
```

This creates `blanket-run-pickups`, `blanket-run-shelter-requests`, and `blanket-run-donations`, and seeds 5 realistic winter pickups (`pickup-001` through `pickup-005`) plus 2 open shelter requests (`sr-001`, `sr-002`).

### 3. Build & Run Locally with AWS SAM

```bash
mvn clean package
sam build
```

Start the local API Gateway on `http://127.0.0.1:3000`:

- **Windows / macOS** (`env.json` defaults to `http://host.docker.internal:8000`):
  ```bash
  sam local start-api --env-vars env.json
  ```
- **Linux**: Docker on Linux does not always resolve `host.docker.internal` automatically. Attach SAM containers to the Compose network and point `DYNAMODB_ENDPOINT` to `http://dynamodb-local:8000` in `env.json` (or add `--add-host=host.docker.internal:host-gateway` via `--container-host-interface`):
  ```bash
  sam local start-api --env-vars env.json --docker-network blanket-run-net
  ```

---

## Running Tests

### Unit Tests (Mockito + JUnit 5)

Runs fast without Docker or DynamoDB:

```bash
mvn test
```

### Integration Tests (DynamoDB Local)

Requires DynamoDB Local running on `localhost:8000` (`docker compose up -d`):

```bash
mvn verify
```

`BlanketRunDynamoDbIT` uses a controllable `MutableClock` and tests:
- Claim success & double-claim `409 PICKUP_ALREADY_CLAIMED`
- Expired claim visibility in `GET /pickups` and re-claim after `CLAIM_TTL_SECONDS`
- Confirm success, confirm after expiry (`409 CLAIM_EXPIRED`), confirm by wrong volunteer (`403 NOT_CLAIM_OWNER`)
- Release success, release confirmed pickup (`409 INVALID_STATE`), release by wrong volunteer (`403 NOT_CLAIM_OWNER`)
- Shelter request CRUD & filtering
- Donation validation & persistence
- **20 concurrent claim attempts** via `ExecutorService` + `CountDownLatch` asserting exactly 1 winner and 19 `PICKUP_ALREADY_CLAIMED` conflicts.

### 20-Concurrent-Claim Test Against `sam local`

With `sam local start-api --env-vars env.json` running and `pickup-001` in `AVAILABLE` state:

**PowerShell:**
```powershell
.\scripts\test-concurrent-claims.ps1 -BaseUrl "http://127.0.0.1:3000" -PickupId "pickup-001"
```

**Bash:**
```bash
./scripts/test-concurrent-claims.sh http://127.0.0.1:3000 pickup-001
```

---

## Deploying to AWS

```bash
mvn clean package
sam build
sam deploy --guided
```

During `sam deploy --guided`, accept defaults or customize:
- **Stack Name**: `blanket-run-backend`
- **AWS Region**: `us-east-1` (or `ap-south-1`, etc.)
- **AllowedOrigin**: `*` (or your frontend origin)
- **ClaimTtlSeconds**: `900`

### Finding the Deployed API URL

After `sam deploy` completes, copy the `ApiUrl` output printed in the terminal, or retrieve it anytime with:

```bash
aws cloudformation describe-stacks \
  --stack-name blanket-run-backend \
  --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" \
  --output text
```

Share that URL with the frontend team and paste it into `postman/BlanketRun.deployed.postman_environment.json`.

---

## API Reference & `curl` Examples

All responses include CORS headers and use camelCase JSON:
- Success envelope: `{ "data": ... }`
- Error envelope: `{ "error": { "code": "...", "message": "...", "requestId": "..." } }`
- `claimExpiresAt` is **epoch seconds** (Number) so the frontend can compute a countdown.
- `createdAt`, `updatedAt`, and `confirmedAt` are **ISO-8601 UTC strings**.

Set `BASE_URL`:
```bash
export BASE_URL="http://127.0.0.1:3000"
```

### 1) `GET /pickups`
Returns `AVAILABLE` pickups plus expired `CLAIMED` pickups (normalized to `AVAILABLE`):
```bash
curl -s "${BASE_URL}/pickups"
```

### 2) `POST /claim`
Atomically claims a pickup for 15 minutes (`CLAIM_TTL_SECONDS`):
```bash
curl -s -X POST "${BASE_URL}/claim" \
  -H "Content-Type: application/json" \
  -d '{"pickupId":"pickup-001","volunteerName":"Alex Rivera"}'
```

### 3) `POST /confirm-pickup`
Marks a claimed pickup as `CONFIRMED` (must be claim owner and before `claimExpiresAt`):
```bash
curl -s -X POST "${BASE_URL}/confirm-pickup" \
  -H "Content-Type: application/json" \
  -d '{"pickupId":"pickup-001","volunteerName":"Alex Rivera"}'
```

### 4) `POST /release`
Releases an active `CLAIMED` pickup back to `AVAILABLE` (cannot release `CONFIRMED`):
```bash
curl -s -X POST "${BASE_URL}/release" \
  -H "Content-Type: application/json" \
  -d '{"pickupId":"pickup-001","volunteerName":"Alex Rivera"}'
```

### 5) `GET /shelter-requests`
Lists shelter requests (optional `?status=OPEN|FULFILLED|CLOSED`):
```bash
curl -s "${BASE_URL}/shelter-requests?status=OPEN"
```

### 6) `POST /shelter-requests`
Creates a new shelter request (`201 Created`):
```bash
curl -s -X POST "${BASE_URL}/shelter-requests" \
  -H "Content-Type: application/json" \
  -d '{"shelterName":"Mercy Shelter","itemNeeded":"Wool Blankets","quantity":25,"urgency":"HIGH","notes":"Before 9 PM"}'
```

### 7) `PUT /shelter-requests/{id}`
Partially updates `itemNeeded`, `quantity`, `urgency`, `status`, or `notes`:
```bash
curl -s -X PUT "${BASE_URL}/shelter-requests/sr-001" \
  -H "Content-Type: application/json" \
  -d '{"status":"FULFILLED","notes":"Delivered by team"}'
```

### 8) `POST /donate`
Mock donation recorder (`amount` > 0 and <= 100000, max 2 decimal places; `201 Created`):
```bash
curl -s -X POST "${BASE_URL}/donate" \
  -H "Content-Type: application/json" \
  -d '{"amount":25.50,"donorName":"Jordan Lee","message":"Stay warm!"}'
```

---

## Error Codes

| HTTP Status | `error.code` | Cause |
|---|---|---|
| `400` | `INVALID_JSON` | Request body is not valid JSON |
| `400` | `VALIDATION_ERROR` | Missing body, invalid field length/range, invalid enum, or empty `PUT` payload |
| `403` | `NOT_CLAIM_OWNER` | Volunteer attempting `/confirm-pickup` or `/release` does not match `claimedBy` |
| `404` | `PICKUP_NOT_FOUND` | `pickupId` does not exist in `Pickups` |
| `404` | `SHELTER_REQUEST_NOT_FOUND` | `id` does not exist in `ShelterRequests` |
| `409` | `PICKUP_ALREADY_CLAIMED` | Pickup is already actively claimed or confirmed by another volunteer |
| `409` | `CLAIM_EXPIRED` | `POST /confirm-pickup` attempted after `claimExpiresAt` passed |
| `409` | `INVALID_STATE` | Operation invalid for current pickup status (e.g., releasing a `CONFIRMED` pickup) |
| `500` | `INTERNAL_ERROR` | Unhandled server error (generic message only; details logged to CloudWatch) |

---

## Design Notes & Trade-offs

1. **Conditional-Write Claiming**:
   `POST /claim` issues a single `UpdateItem` with:
   ```
   ConditionExpression: attribute_exists(pickupId) AND (#status = :available OR (#status = :claimed AND claimExpiresAt < :now))
   ```
   DynamoDB serializes conditional writes per item key, guaranteeing strict mutual exclusion across concurrent Lambda containers without distributed locks or read-then-write races. On `ConditionalCheckFailedException`, a follow-up `GetItem` differentiates `404 PICKUP_NOT_FOUND` from `409 PICKUP_ALREADY_CLAIMED` without ever exposing the winning volunteer's name.
2. **Scan vs. GSI on `status`**:
   `GET /pickups` and `GET /shelter-requests` currently use `Scan` with a `FilterExpression`, which is cost-effective and simple at hackathon scale. At production scale, add a **Global Secondary Index (GSI)** on `status` (e.g., `status-claimExpiresAt-index`) and switch to `Query` to avoid reading `CONFIRMED` / `CLOSED` historical items.
3. **Java 17 SnapStart Trade-offs**:
   `template.yaml` enables `SnapStart: ApplyOn: PublishedVersions` with `AutoPublishAlias: live`. This cuts cold-start latency dramatically by snapshotting initialized JVM + SDK classes, at the trade-off of slightly slower deployments (snapshot creation) and requiring stateless static initialization (no pre-captured timestamps or unique IDs in static fields — timestamps and UUIDs are generated per request via injected `Clock` and `UUID.randomUUID()`).

---

## Troubleshooting

- **Docker networking (`sam local` cannot reach DynamoDB Local)**:
  - On **Windows/macOS**, ensure `env.json` uses `http://host.docker.internal:8000` and Docker Desktop is running.
  - On **Linux**, update `DYNAMODB_ENDPOINT` in `env.json` to `http://dynamodb-local:8000` and pass `--docker-network blanket-run-net` to `sam local start-api`.
- **AWS CLI / SDK complaining about missing credentials locally**:
  DynamoDB Local requires non-empty dummy credentials (`AWS_ACCESS_KEY_ID=local`, `AWS_SECRET_ACCESS_KEY=local`). `DynamoClientFactory` supplies these automatically whenever `DYNAMODB_ENDPOINT` is set, and the helper scripts set them for `aws` CLI.
- **CORS errors in the browser**:
  Verify `ALLOWED_ORIGIN` matches your frontend origin (default `*`). Both API Gateway (`BlanketRunApi.Cors`) and `ResponseBuilder` return `Access-Control-Allow-Origin`, `Access-Control-Allow-Headers`, and `Access-Control-Allow-Methods` on every response, including 4xx/5xx errors.
- **Cold starts during local testing**:
  The first `sam local` invocation pulls the Java 17 Lambda image and warms the JVM. Subsequent requests reuse the warm container unless `--warm-containers EAGER` is not enabled (`sam local start-api --warm-containers EAGER` keeps containers warm between requests).

---

## Team Coordination & API Changelog

- **Backend Owner**: Member 2
- **Frontend Consumer**: Member 1
- **Contract**: Section 4 API specification is the source of truth.
- **Changelog**:
  - `1.0.0`: Initial release of all 8 endpoints, Postman collection, local/deployed environments, and DynamoDB Local test suite.
