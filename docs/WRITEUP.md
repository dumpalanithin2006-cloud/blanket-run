# Blanket Run — Hackathon Submission Write-Up

## The Problem
Every winter, community relief drives lose precious blankets and jackets to coordination chaos. Donors drop off supplies without knowing which shelters need them most; volunteer drivers race to the same collection hub only to discover someone else already claimed the bundle; and when shelters experience sudden night-time arrivals and change their requested quantities mid-route, drivers deliver outdated counts with no alert.

## Who Uses It
- **Donors:** Log winter gear drop-offs in three quick steps and track their warmth footprint.
- **Shelters:** Submit urgent blanket/jacket requests, complete Indian NGO compliance checks, and adjust requested quantities mid-route as needs shift.
- **Volunteers:** Claim matched pickups on a phone-first interface with 15-minute holds, Google Maps turn-by-turn routing, and photo-verified drop-off proof.
- **Operations Admins:** Approve verified shelters, monitor hub stock heat maps, review audit logs, and export CSV reports.

## Our Solution & AWS Architecture
Blanket Run is a lightweight, zero-framework web app (`frontend/`) paired with a Java 17 serverless backend (`blanket-run-backend/`) built on AWS:
- **AWS Amplify Hosting** serves the offline-ready Progressive Web App (`frontend/`).
- **Amazon API Gateway & AWS Lambda (Java 17)** handle 2-step OTP authentication (`SecureRandom` + `SHA-256` + `MessageDigest.isEqual` + rate limiting + 32-byte Bearer tokens) and logistics APIs.
- **Amazon DynamoDB (8 tables)** guarantees **zero double-claims** using a single atomic conditional `UpdateItem` (`status = AVAILABLE OR holdExpiresAt <= :now`), `requestToken` idempotency, and server-side `holdExpiresAt` timers.
- **DynamoDB Streams** triggers `ShelterRequestStreamHandler` whenever a shelter updates its quantity, immediately flagging affected in-transit bundles with an orange **Needs review** (`was X, now Y`) alert.

## Current Status & Next Steps
The Java backend compiles and passes all 50 JUnit unit tests (including 20-thread concurrency and DynamoDB Streams tests), and the frontend runs end-to-end locally in mock mode (`localStorage` + `BroadcastChannel`). Next, we will deploy the SAM stack (`ap-south-1`), connect live `API_BASE_URL`, host `frontend/` on AWS Amplify, and verify two SES test emails for live OTP delivery.
