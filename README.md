# Blanket Run

**Blanket Run** is a winter donation and volunteer pickup coordination platform built on **AWS** for **WeMakeDevs Winter Hacks**. Donors contribute blankets and jackets, collection hubs track stock, shelters submit urgent supply requests, and volunteers claim pickups with atomic 15-minute holds and real-time mid-route updates.

---

## Architecture

- **Frontend Hosting:** AWS Amplify Hosting serving the vanilla HTML/CSS/ES-Module SPA (`frontend/`).
- **API Layer:** Amazon API Gateway (REST, CORS enabled for `GET,POST,PUT,OPTIONS` and `Content-Type,Authorization`) routing to AWS Lambda (Java 17).
- **Core Concurrency & State:** Amazon DynamoDB (8 tables, `PAY_PER_REQUEST`):
  - **Atomic Claims:** `BundlesTable` conditional `UpdateItem` (`attribute_exists(bundleId) AND (#status = :available OR (#status = :claimed AND holdExpiresAt <= :now))`) + `IdempotencyTable` (`requestToken` deduplication).
  - **2-Step OTP Auth:** `AuthChallengesTable` (SHA-256 OTP hash compared via `MessageDigest.isEqual`, 300s expiry checked in code, 5-attempt limit, 3-per-10-min rate limit) + `AuthSessionsTable` (SHA-256 hash of 32-byte `SecureRandom` Bearer tokens with 24h expiry).
- **Event-Driven Mid-Route Sync:** DynamoDB Streams (`NEW_AND_OLD_IMAGES`) on `ShelterRequestsTable` triggers `ShelterRequestStreamHandler` to flag affected `CLAIMED` / `PICKED_UP` bundles with `needsReview = true` and `previousQuantity` when shelter quantities change mid-route.
- **OTP Delivery:** `demo` mode (hackathon default) or `sns_ses` mode (Amazon SES for email, Amazon SNS for SMS).

> **Security Notice (`OtpDeliveryMode=demo`):** Demo mode returns `demoOtp` in the `/auth/request-otp` JSON response so the UI can show an Auto-Fill pill during the hackathon demo. **Demo mode is for hackathon demonstration only and is NOT secure for production.** Switch `OtpDeliveryMode=sns_ses` and `RequireAuth=true` for production deployments.

---

## API Endpoints

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/request-otp` | Public | Issues 6-digit OTP (`SecureRandom`), 300s expiry, 3 req / 10 min rate limit (`429`). |
| `POST` | `/auth/verify-otp` | Public | Verifies OTP (`MessageDigest.isEqual`), deletes single-use challenge, issues 32-byte Bearer token. |
| `POST` | `/donations` | Bearer* | Logs a winter gear donation and creates an `AVAILABLE` bundle. |
| `GET` | `/donations` | Public | Lists recorded donations. |
| `POST` | `/requests` | Bearer* | Submits a shelter supply request (`approvalStatus: PENDING`). |
| `GET` | `/requests` | Public | Lists shelter requests. |
| `PUT` | `/requests/{id}` | Bearer* | Updates request quantity/urgency and flags active bundles `needsReview`. |
| `POST` | `/requests/{id}/approval` | Bearer* | Admin approves or rejects a pending shelter request. |
| `GET` | `/bundles` | Public | Lists bundles (automatically releases expired holds using `holdExpiresAt`). |
| `POST` | `/bundles/{id}/claim` | Bearer* | Atomically claims a bundle (`409 ALREADY_CLAIMED` on conflict, `requestToken` idempotent). |
| `POST` | `/bundles/{id}/pickup` | Bearer* | Marks a claimed bundle `PICKED_UP` and clears hold timer. |
| `POST` | `/bundles/{id}/deliver` | Bearer* | Marks bundle `DELIVERED` (optional photo proof) and updates shelter fulfilment. |
| `GET` | `/stats` | Public | Dashboard KPIs, collection hub stock heat status, and volunteer leaderboard. |
| `GET` | `/audit` | Public | Chronological operational audit log. |

*\*Protected write endpoints validate `Authorization: Bearer <token>` whenever supplied, and strictly require it when `REQUIRE_AUTH=true`.*

---

## Run Locally

### 1. Backend Unit Tests & Build (Java 17+ & Maven)
```bash
cd blanket-run-backend
mvn -q clean test
mvn -q clean package
```

### 2. Local DynamoDB + SAM Local API (requires Docker Desktop, AWS CLI, SAM CLI)
```bash
cd blanket-run-backend
docker compose up -d
./scripts/create-local-tables.sh        # Windows PowerShell: .\scripts\create-local-tables.ps1
sam build
sam local start-api --docker-network blanket-run-net --port 3000
```

### 3. Run Frontend
```bash
# Python static server (Windows/Mac)
python -m http.server 8080 --directory frontend
```
Open `http://localhost:8080/#/login`.
- To run standalone without Docker/SAM Local, set `export const API_MODE = "mock";` in `frontend/js/config.js`.
- To connect to local SAM API, keep `API_MODE = "live"` and `API_BASE_URL = "http://127.0.0.1:3000"`.

### 4. Run 20-Claim Atomic Race Test
```bash
./blanket-run-backend/scripts/race-test.sh http://127.0.0.1:3000
```

---

## Deploy to AWS (SAM + Amplify)

1. Configure AWS credentials (`aws configure sso` or IAM user credentials; never commit keys) and verify with `aws sts get-caller-identity`.
2. Validate, build, and deploy:
   ```bash
   cd blanket-run-backend
   sam validate --lint
   sam build
   sam deploy --guided   # stack name: blanket-run, region: ap-south-1, CAPABILITY_IAM, OtpDeliveryMode=demo
   ```
3. Copy the `ApiUrl` CloudFormation output into `API_BASE_URL` in `frontend/js/config.js` (`API_MODE = "live"`).
4. Deploy `frontend/` via **AWS Amplify Hosting** (connect the repo or drag-and-drop zip upload of `frontend/`).

### Real OTP Delivery Limits (`OtpDeliveryMode=sns_ses`)
- **Email via SES (Recommended for hackathon live delivery):** New AWS SES accounts start in **sandbox mode**, meaning only verified email addresses can send and receive OTPs. Verify your sender (`OtpFromEmail`) and 2 test recipient email addresses in **AWS Console -> Amazon SES -> Identities -> Create identity -> Email address** (click the verification link in each inbox).
- **SMS via SNS (India):** Sending transactional SMS to Indian mobile numbers requires **TRAI DLT registration** (entity ID + sender header + approved templates), which cannot be completed in a hackathon day. Use SES email OTP for real delivery demos.

---

## 3-Minute Demo Script

1. **Login & Shelter Request (`0:00–0:45`):** Open `http://localhost:8080/#/login`, sign in via 2-step OTP (using the Demo Auto-Fill pill). Switch to **Shelters** (`#/shelter`), submit an `URGENT` request for `30` blankets (`Pending admin approval`).
2. **Admin Approval (`0:45–1:10`):** Open **Admin** (`#/admin`), approve the pending shelter request in the Approvals Queue (show the Undo toast & audit log).
3. **Two-Volunteer Claim Race (`1:10–2:00`):** Open two browser tabs (`?holdSeconds=30&volunteer=Ravi#/volunteer` and `?holdSeconds=30&volunteer=Arjun#/volunteer`). Click **Claim Pickup** on the same bundle in both tabs—one wins with a live countdown ring, and the other shakes and shows `"Ravi just claimed this"`.
4. **Mid-Route Shelter Edit (`2:00–2:35`):** In the Shelter tab, edit the active request's quantity (`50 -> 35`). Switch to the winning volunteer tab to show the orange **Needs review** (`was 50, now 35`) alert triggered via DynamoDB update/stream, click **Got it**, and show **Picked up** -> **Delivered**.
5. **Map Heat View & Architecture (`2:35–3:00`):** Open **Relief Map** (`#/map`) to show stock heat zones and route lines, then open **Profile** (`#/profile`) to walk through the AWS Amplify -> API Gateway -> Lambda -> DynamoDB + Streams architecture.
