/**
 * Blanket Run — Unified API Layer (ES Module)
 * Pages and stores must use ONLY these functions, never fetch() directly.
 *
 * ============================================================================
 * REAL BACKEND ENDPOINT CONTRACT (AWS API Gateway / Lambda / DynamoDB)
 * Set USE_MOCK = false and API_BASE_URL = "https://..." in js/config.js.
 * ============================================================================
 *
 * 1. POST /donations
 *    Request:  { donorName: string, location: string, itemType: "Blankets"|"Jackets", quantity: number }
 *    Response: { donationId, donorName, location, itemType, quantity, collectionPoint, createdAt }
 *
 * 2. GET /donations
 *    Response: Array<Donation>
 *
 * 3. POST /requests
 *    Request:  { shelterName: string, location: string, itemType: "Blankets"|"Jackets", quantity: number, urgency: "LOW"|"MEDIUM"|"URGENT" }
 *    Response: { requestId, shelterName, location, itemType, quantity, previousQuantity, needsReview, approvalStatus: "PENDING", urgency, status: "OPEN", fulfilledQuantity: 0, lat, lng, createdAt, updatedAt }
 *
 * 4. GET /requests
 *    Response: Array<Request>
 *
 * 5. PUT /requests/{id}
 *    Request:  { quantity?: number, urgency?: "LOW"|"MEDIUM"|"URGENT" }
 *    Response: Updated Request (backend stores previousQuantity and sets needsReview = true on linked CLAIMED/PICKED_UP bundles)
 *
 * 6. POST /requests/{id}/approval
 *    Request:  { approve: boolean }
 *    Response: Updated Request with approvalStatus: "APPROVED" | "REJECTED"
 *
 * 7. GET /bundles
 *    Response: Array<{ bundleId, collectionPoint, itemType, quantity, status, volunteerName, holdExpiresAt, updatedAt, distanceKm, lat, lng, requestId, shelterName, shelterLocation, urgency, needsReview, previousQuantity, newQuantity }>
 *
 * 8. POST /bundles/{id}/claim   (idempotent via requestToken)
 *    Request:  { volunteerName: string, requestToken: string }
 *    Success (200): { bundleId, volunteerName, status: "CLAIMED", holdExpiresAt, bundle }
 *    Conflict (409): { code: "ALREADY_CLAIMED", claimedBy: string, message: string }
 *
 * 9. POST /bundles/{id}/pickup
 *    Request:  {}
 *    Response: Updated Bundle with status: "PICKED_UP"
 *
 * 10. POST /bundles/{id}/deliver
 *     Request:  {}
 *     Response: Updated Bundle with status: "DELIVERED" (and updates linked Request fulfilledQuantity/status)
 *
 * 11. POST /bundles/{id}/acknowledge
 *     Request:  {}
 *     Response: Updated Bundle with needsReview: false
 *
 * 12. GET /stats
 *     Response: { blanketsDonated, jacketsDonated, totalDonated, deliveriesDone, claimedPickups, openRequests, pendingApprovals, activeVolunteers, collectionPoints, volunteers }
 *
 * 13. GET /audit
 *     Response: Array<{ id, type, actor, message, targetId, timestamp }>
 * ============================================================================
 */

import { USE_MOCK, API_BASE_URL } from "./config.js";
import { mockBackend } from "./mock-backend.js";
import { getQueryParam } from "./utils.js";

const REQUEST_TIMEOUT_MS = 10000;
const MAX_IDEMPOTENT_RETRIES = 3;

function isOfflineForced() {
  return getQueryParam("offline") === "1" || (typeof navigator !== "undefined" && navigator.onLine === false);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(path, options = {}) {
  if (isOfflineForced()) {
    const offlineErr = new Error("Network unavailable. Check your connection.");
    offlineErr.code = "NETWORK_ERROR";
    throw offlineErr;
  }

  const base = (API_BASE_URL || "").replace(/\/+$/, "");
  if (!base) {
    const cfgErr = new Error("API_BASE_URL is not configured in js/config.js.");
    cfgErr.code = "CONFIG_ERROR";
    throw cfgErr;
  }

  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const fetchOpts = {
      method: options.method || "GET",
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {})
      },
      signal: controller.signal
    };

    if (options.body !== undefined) {
      fetchOpts.body = JSON.stringify(options.body);
    }

    const res = await fetch(base + path, fetchOpts);
    const text = await res.text();
    let payload = null;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch (_err) {
        payload = { message: text };
      }
    }

    if (!res.ok) {
      const msg = (payload && (payload.message || payload.error)) || `Request failed with status ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      if (payload?.code) err.code = payload.code;
      if (payload?.claimedBy) err.claimedBy = payload.claimedBy;
      err.data = payload;
      throw err;
    }

    return payload;
  } catch (err) {
    if (err.name === "AbortError") {
      const timeoutErr = new Error("Request timed out after 10 seconds.");
      timeoutErr.code = "NETWORK_ERROR";
      throw timeoutErr;
    }
    if (!err.status && !err.code) {
      err.code = "NETWORK_ERROR";
    }
    throw err;
  } finally {
    clearTimeout(timerId);
  }
}

async function requestJson(path, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const isIdempotent = Boolean(options.idempotent) || method === "GET" || method === "PUT";
  const maxAttempts = isIdempotent ? MAX_IDEMPOTENT_RETRIES + 1 : 1;

  let lastError;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      return await fetchWithTimeout(path, options);
    } catch (err) {
      lastError = err;
      const isRetryable =
        err.code === "NETWORK_ERROR" ||
        (err.status && err.status >= 500 && err.status < 600);
      if (!isIdempotent || !isRetryable || attempt === maxAttempts - 1) {
        throw err;
      }
      await sleep(300 * Math.pow(2, attempt));
    }
  }
  throw lastError;
}

export function isMockMode() {
  return Boolean(USE_MOCK);
}

export function subscribeToUpdates(callback) {
  if (USE_MOCK) {
    return mockBackend.subscribe(callback);
  }
  return () => {};
}

export function checkExpiredHolds() {
  if (USE_MOCK) {
    return mockBackend.checkExpiredHolds();
  }
  return false;
}

export async function createDonation(d) {
  if (USE_MOCK) return mockBackend.createDonation(d);
  return requestJson("/donations", { method: "POST", body: d });
}

export async function listDonations() {
  if (USE_MOCK) return mockBackend.listDonations();
  return requestJson("/donations");
}

export async function createRequest(r) {
  if (USE_MOCK) return mockBackend.createRequest(r);
  return requestJson("/requests", { method: "POST", body: r });
}

export async function listRequests() {
  if (USE_MOCK) return mockBackend.listRequests();
  return requestJson("/requests");
}

export async function updateRequest(id, changes) {
  if (USE_MOCK) return mockBackend.updateRequest(id, changes);
  return requestJson(`/requests/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: changes,
    idempotent: true
  });
}

export async function approveShelter(id, approve) {
  if (USE_MOCK) return mockBackend.approveShelter(id, approve);
  return requestJson(`/requests/${encodeURIComponent(id)}/approval`, {
    method: "POST",
    body: { approve: Boolean(approve) }
  });
}

export async function listBundles() {
  if (USE_MOCK) return mockBackend.listBundles();
  return requestJson("/bundles");
}

export async function claimBundle(id, volunteerName, requestToken) {
  if (USE_MOCK) return mockBackend.claimBundle(id, volunteerName, requestToken);
  return requestJson(`/bundles/${encodeURIComponent(id)}/claim`, {
    method: "POST",
    body: { volunteerName, requestToken },
    idempotent: true
  });
}

export async function confirmPickup(id) {
  if (USE_MOCK) return mockBackend.confirmPickup(id);
  return requestJson(`/bundles/${encodeURIComponent(id)}/pickup`, {
    method: "POST",
    body: {}
  });
}

export async function deliverBundle(id) {
  if (USE_MOCK) return mockBackend.deliverBundle(id);
  return requestJson(`/bundles/${encodeURIComponent(id)}/deliver`, {
    method: "POST",
    body: {}
  });
}

export async function acknowledgeReview(id) {
  if (USE_MOCK) return mockBackend.acknowledgeReview(id);
  return requestJson(`/bundles/${encodeURIComponent(id)}/acknowledge`, {
    method: "POST",
    body: {}
  });
}

export async function getStats() {
  if (USE_MOCK) return mockBackend.getStats();
  return requestJson("/stats");
}

export async function getAuditLog() {
  if (USE_MOCK) return mockBackend.getAuditLog();
  return requestJson("/audit");
}

export async function pingBackend() {
  const started = performance.now();
  await getStats();
  return Math.round(performance.now() - started);
}

// Mock-mode demo helpers
export async function resetDemoData() {
  if (!USE_MOCK) throw new Error("Demo reset is only available in mock mode.");
  return mockBackend.resetDemoData();
}

export async function simulateNewDonation() {
  if (!USE_MOCK) throw new Error("Simulation is only available in mock mode.");
  return mockBackend.simulateNewDonation();
}

export async function simulateShelterEdit() {
  if (!USE_MOCK) throw new Error("Simulation is only available in mock mode.");
  return mockBackend.simulateShelterEdit();
}

export async function simulateExpiredHold() {
  if (!USE_MOCK) throw new Error("Simulation is only available in mock mode.");
  return mockBackend.simulateExpiredHold();
}
