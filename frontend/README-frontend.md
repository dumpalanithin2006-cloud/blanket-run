# Blanket Run — Frontend (SPA)

A calm, winter-themed Single-Page App (SPA) for **Blanket Run**, built for **WeMakeDevs Winter Hacks (AWS)** using pure vanilla HTML, CSS, and ES Modules—zero frameworks, zero build step, zero npm dependencies.

## Features
- **Hash-Routed SPA**: `#/home`, `#/donor`, `#/shelter`, `#/volunteer`, `#/map`, `#/admin`, `#/profile` + illustrated `404`.
- **Race-Safe Volunteer Claiming**: Atomic 15-minute claim holds (`AVAILABLE -> CLAIMED -> PICKED_UP -> DELIVERED`) with UUID `requestToken` idempotency, real-time cross-tab sync (`BroadcastChannel` + `storage` events + 3s poll), and instant `<Name> just claimed this` conflict handling.
- **Mid-Route Shelter Updates**: Editing a shelter request mid-route automatically flags active claimed/picked-up bundles with an orange **Needs review** (`was X, now Y`) alert and `Got it` acknowledgement.
- **Hand-Drawn SVG Coimbatore Map**: Stock-colored collection hubs, urgent shelter pulse rings, animated route arcs, Stock Heat View, stale-data (>60m) badges, zoom/pan, and keyboard-accessible markers.
- **Admin Operations Console**: KPI sparklines, animated SVG Line/Donut/Bar charts, Shelter Approval queue with Undo toast, searchable/sortable/paginated tables with CSV export, audit log, and Demo Tools (including **20 parallel claims** proof panel).
- **PWA & Offline Support**: `manifest.webmanifest` + `sw.js` offline app shell cache, plus `?offline=1` simulated network retry (`Reconnecting...` with max 5 retries reusing the same `requestToken`).

## Run Locally

Serve the `frontend/` directory with any static server:

```bash
# Option 1: Node serve
npx serve frontend

# Option 2: Python built-in server
python -m http.server 8080 --directory frontend
```

Or open `frontend/index.html` with **VS Code Live Server**.

### Demo URL Parameters
- `?holdSeconds=30` — Shortens the claim hold from 15 minutes to 30 seconds for live expiry demos.
- `?volunteer=Ravi` — Pre-selects a volunteer profile for that browser tab (open a second tab with `?volunteer=Arjun` for live race demos).
- `?offline=1` — Simulates network loss to demonstrate offline detection and idempotent `requestToken` retries.

## Switching to the Real AWS Backend

1. Open `frontend/js/config.js` and update:
   ```js
   export const USE_MOCK = false;
   export const API_BASE_URL = "https://your-api-id.execute-api.ap-south-1.amazonaws.com/prod";
   ```
2. Implement the REST endpoints documented at the top of `frontend/js/api.js`:
   - `POST /donations`, `GET /donations`
   - `POST /requests`, `GET /requests`, `PUT /requests/{id}`, `POST /requests/{id}/approval`
   - `GET /bundles`, `POST /bundles/{id}/claim`, `POST /bundles/{id}/pickup`, `POST /bundles/{id}/deliver`, `POST /bundles/{id}/acknowledge`
   - `GET /stats`, `GET /audit`
3. Enable CORS on API Gateway for your frontend origin:
   - `Access-Control-Allow-Origin: *` (or your Amplify domain)
   - `Access-Control-Allow-Methods: GET, POST, PUT, OPTIONS`
   - `Access-Control-Allow-Headers: Content-Type`
4. On `POST /bundles/{id}/claim`, return HTTP `409 Conflict` with `{ "code": "ALREADY_CLAIMED", "claimedBy": "<name>" }` when DynamoDB conditional write fails, and treat repeated `requestToken` requests idempotently.
