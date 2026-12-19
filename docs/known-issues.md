# Known Issues & Environment Blockers

Updated: 2026-12-19 (Pre-submission release audit)

## 1. AWS Live Deployment & Docker Local Stack Blocked on This Machine
- **Environment observed:** Windows 11 (`Windows_NT`), Java `25.0.2 LTS`, Node `v24.15.0`, Python `3.14`, portable Apache Maven `3.9.9` (in scratch).
- **Missing local tools:**
  - **Docker Desktop** (not installed -> `docker compose up` and `sam local start-api` cannot run on this PC).
  - **AWS CLI v2** (not installed -> `aws sts get-caller-identity` cannot run).
  - **AWS SAM CLI** (not installed -> `sam validate --lint`, `sam build`, and `sam deploy --guided` cannot run).
- **Impact:**
  - `blanket-run-backend` compiled and passed all **50 unit tests** (`mvn -B test`, `mvn -q clean package`), including 20-thread concurrency (`BundleConcurrencyTest`), OTP security rules (`AuthServiceTest`, `AuthHandlerTest`), and DynamoDB Streams flagging (`ShelterRequestStreamHandlerTest`).
  - Live AWS deployment (`ApiUrl`), Amplify live URL, and live DynamoDB `docs/race-test-output.txt` could not be executed from this machine and remain **BLOCKED (manual AWS setup required)**.
- **Mitigation / Fallback Ready:**
  - `frontend/js/config.js` is configured with `API_MODE = "mock"` (`USE_MOCK = true`), providing a complete working fallback submission with 2-step OTP (auto-fill pill), cross-tab atomic claim race (`BroadcastChannel` + `storage`), mid-route `"Needs review"` alerts, photo-verified delivery, Coimbatore map, and admin charts.

## 2. OTP Delivery Mode Limits
- `OtpDeliveryMode=demo` is kept as the default so judges can sign in without external SMS/email setup. It returns `demoOtp` in `/auth/request-otp` and **must not be used in production**.
- `OtpDeliveryMode=sns_ses` is implemented in `AwsOtpDeliveryService.java`, subject to AWS SES sandbox (verified test emails only) and India TRAI DLT registration for SMS.
