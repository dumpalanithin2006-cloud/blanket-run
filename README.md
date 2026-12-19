# Blanket Run

**Blanket Run** coordinates winter relief donations—connecting local donors, collection hubs, shelters, and volunteer drivers so warm blankets and jackets reach vulnerable communities across Coimbatore before cold nights hit. Built for **WeMakeDevs Winter Hacks (AWS)**.

---

## Why This Matters This Winter
During winter cold snaps, relief drives fail not from lack of generosity, but from coordination breakdowns:
- **Double-claims:** Two volunteer drivers arrive at the same hub for the same bundle.
- **Stale mid-route quantities:** A shelter's headcount jumps or drops after a volunteer is already driving, leaving drivers with outdated counts.
- **Unverified shelter requests:** Coordinators need quick vetting (including Indian NGO compliance checks) before dispatching volunteers.

---

## Features
- **2-Step OTP Sign-In (`#/login`):** Role-aware onboarding (`Volunteer`, `Donor`, `Shelter`, `Admin`) with `SecureRandom` 6-digit OTPs, rate limiting (`429`), 5-attempt lockout, 300s expiry, and opaque 32-byte `SecureRandom` Bearer tokens.
- **Donor 3-Step Flow (`#/donor`):** Item picker (`Blankets` / `Jackets`), quantity stepper, Coimbatore hub assignment, confetti confirmation, and personal impact footprint.
- **Shelter Portal (`#/shelter`):** Request submission with urgency segmented control (`LOW`, `MEDIUM`, `URGENT`), Indian NGO compliance assistant, 5-stage progress stepper, partial fulfilment tracking, and mid-route edit modal.
- **Volunteer Hero Workspace (`#/volunteer`):** Phone-first `>= 48px` touch targets, Smart Match score ring (vehicle capacity fit: Bike `<=10`, Car `<=30`, Van unlimited), atomic claim race lock, live 15-minute countdown ring, 2-minute expiry warning, orange **`Needs review`** diff alerts (`was X, now Y`), Google Maps turn-by-turn navigation, and drop-off photo proof.
- **Interactive Relief Map (`#/map`):** Hand-drawn SVG/Leaflet-ready Coimbatore city map, stock-colored hub markers, urgent shelter pulses, animated route lines, Stock Heat View, and stale-data (`>60m`) badges.
- **Admin Operations Console (`#/admin`):** KPI sparklines, animated SVG Line/Donut/Bar charts, Shelter Approvals queue with Undo toast, searchable/sortable/paginated tables with CSV export, audit log, and **20 parallel claims** live proof panel.

---

## Architecture & Current Deployment Status

| Layer | Technology | Status on This Machine |
| :--- | :--- | :--- |
| **Frontend Hosting** | Vanilla HTML/CSS/ES-Modules PWA (`frontend/`), packaged in `frontend.zip` | **Runs locally in Mock Mode (`http://127.0.0.1:8080`)**; Amplify hosting deploy ready (`frontend.zip` built; awaits AWS CLI/login) |
| **API Layer** | Amazon API Gateway (REST + CORS) -> AWS Lambda (Java 17) | **Compiled & unit-tested locally** (`50/50` JUnit tests pass); SAM deploy awaits AWS CLI/SAM CLI + credentials |
| **Database & Concurrency** | Amazon DynamoDB (8 `PAY_PER_REQUEST` tables) | Defined in `blanket-run-backend/template.yaml` + `scripts/create-local-tables.*`; awaits Docker/AWS |
| **Mid-Route Change Sync** | DynamoDB Streams (`NEW_AND_OLD_IMAGES`) -> `ShelterRequestStreamHandler` | **Implemented & unit-tested** (`ShelterRequestStreamHandlerTest`); wired in `template.yaml` |
| **OTP Delivery** | `demo` (default) or `sns_ses` (`AwsOtpDeliveryService`) | **Implemented & unit-tested** (`AuthServiceTest`) |

---

## The Hard Problem & How It Is Solved
1. **Atomic Conditional Claim (Zero Double-Claims):** `BundleRepository.claimBundleAtomic` executes a single DynamoDB `UpdateItem` with `ConditionExpression`:
   `attribute_exists(bundleId) AND (#status = :available OR (#status = :claimed AND holdExpiresAt <= :now))`
   — never a read-then-write. Losing concurrent requests receive HTTP `409` (`ALREADY_CLAIMED`, `claimedBy`).
2. **Idempotent Retries (`requestToken`):** Every claim carries a UUID `requestToken` stored in `IdempotencyTable`. Replaying the same token (e.g., on flaky mobile networks) returns the exact original success payload without claiming twice.
3. **Accurate Hold Expiry (`holdExpiresAt`):** DynamoDB TTL deletion can lag by hours, so `holdExpiresAt` is explicitly enforced in application code at both claim time (`UpdateItem` condition) and read time (`BundleService.listBundles` releases expired holds immediately).
4. **Mid-Route Quantity Change Detection (DynamoDB Streams):** Updating a shelter's quantity writes `previousQuantity` and emits a `MODIFY` stream event; `ShelterRequestStreamHandler` flags all linked `CLAIMED` / `PICKED_UP` bundles with `needsReview = true` so the driver sees `"Needs review: was X, now Y"`.

---

## Concurrency / Race-Test Results
- **Unit Concurrency Proof (`BundleConcurrencyTest` — Verified Locally):**
  20 simultaneous threads raced on the same bundle with a `CountDownLatch`: **1 winner (`WON`), 19 `ALREADY_CLAIMED` conflicts**, plus verified idempotent replay with duplicate `requestToken`.
- **Live HTTP / DynamoDB Race Script (`scripts/RaceTest.mjs` & `scripts/race-test.sh`):**
  Ready to run 20 concurrent `POST /bundles/{id}/claim` calls against local SAM or deployed API Gateway once Docker / AWS CLI & SAM CLI are configured (see [docs/known-issues.md](docs/known-issues.md)).

---

## API Endpoint Contract

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/request-otp` | Public | Issues 6-digit `SecureRandom` OTP, 300s expiry, 3 req / 10 min rate limit (`429`). |
| `POST` | `/auth/verify-otp` | Public | Verifies SHA-256 OTP (`MessageDigest.isEqual`), deletes single-use challenge, issues 32-byte Bearer token. |
| `POST` | `/donations` | Bearer* | Logs winter gear donation and creates an `AVAILABLE` bundle. |
| `GET` | `/donations` | Public | Lists recorded donations. |
| `POST` | `/requests` | Bearer* | Submits shelter request (`approvalStatus: PENDING`). |
| `GET` | `/requests` | Public | Lists shelter requests. |
| `PUT` | `/requests/{id}` | Bearer* | Updates request quantity/urgency and flags active bundles `needsReview`. |
| `POST` | `/requests/{id}/approval` | Bearer* | Admin approves or rejects a pending shelter request. |
| `GET` | `/bundles` | Public | Lists bundles (releases expired holds via `holdExpiresAt`). |
| `POST` | `/bundles/{id}/claim` | Bearer* | Atomically claims a bundle (`409 ALREADY_CLAIMED` on conflict, `requestToken` idempotent). |
| `POST` | `/bundles/{id}/pickup` | Bearer* | Marks bundle `PICKED_UP` and clears hold timer. |
| `POST` | `/bundles/{id}/deliver` | Bearer* | Marks bundle `DELIVERED` (with optional photo proof) and updates shelter fulfilment. |
| `GET` | `/stats` | Public | Dashboard KPIs, hub stock heat metrics, and volunteer leaderboard. |
| `GET` | `/audit` | Public | Chronological operational audit log. |

*\*Mutation endpoints validate `Authorization: Bearer <token>` whenever provided and strictly require it when `REQUIRE_AUTH=true`.*

> **Demo OTP Security Note:** Demo mode returns `demoOtp` in the `/auth/request-otp` API response so the UI can show an Auto-Fill pill. **This is for hackathon demonstration only and is NOT secure for production.** Production deployments would use `OtpDeliveryMode=sns_ses` (Amazon SES for email or Amazon SNS for SMS—noting that SES starts in sandbox mode for verified emails, and SMS in India requires TRAI DLT registration).

---

## How to Run Locally

### Mock Mode (Zero Backend Required — Active Default)
Ensure `frontend/js/config.js` has `export const API_MODE = "mock";`, then start a static server:
```bash
python -m http.server 8080 --directory frontend
```
Open `http://localhost:8080/#/login`.

### Live Mode (Local DynamoDB + SAM Local)
Requires Docker Desktop, AWS CLI v2, SAM CLI, Java 17+, and Maven:
```bash
cd blanket-run-backend
mvn -q clean package
docker compose up -d
./scripts/create-local-tables.sh          # Windows: .\scripts\create-local-tables.ps1
sam build
sam local start-api --docker-network blanket-run-net --port 3000
```
Set `API_MODE = "live"` and `API_BASE_URL = "http://127.0.0.1:3000"` in `frontend/js/config.js`.

---

## How to Deploy to AWS
1. Configure credentials (`aws configure` or `aws configure sso` in `ap-south-1`), verify with `aws sts get-caller-identity`.
2. Deploy backend:
   ```bash
   cd blanket-run-backend
   sam validate --lint
   sam build
   sam deploy --guided   # stack: blanket-run-backend, region: ap-south-1, CAPABILITY_IAM, OtpDeliveryMode=demo
   ```
3. Set `API_BASE_URL` to the `ApiUrl` output and `API_MODE = "live"` in `frontend/js/config.js`, re-zip `frontend/` into `frontend.zip`, and upload via **AWS Amplify Hosting -> Deploy without Git**.

---

## Known Limitations
See [docs/known-issues.md](docs/known-issues.md). In summary: Docker Desktop, AWS CLI v2, and AWS SAM CLI are not installed on this local Windows machine, so live AWS deployment and live DynamoDB Local execution are pending manual setup.

## Team Roles & Tech Stack
- **Frontend:** Vanilla HTML5, CSS3 (Light/Dark tokens, frosted glass, responsive 320px–1920px), ES Modules, Service Worker PWA.
- **Backend:** Java 17, AWS Lambda, Amazon API Gateway, Amazon DynamoDB (+ Streams), Maven Shade, JUnit 5, Mockito, AssertJ.
- **Hackathon Team:** Full-stack / Cloud & Frontend Coordination (`WeMakeDevs Winter Hacks`).
