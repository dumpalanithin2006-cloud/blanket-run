/**
 * Blanket Run — Unified API Layer (ES Module)
 * Supports:
 *  - "mock"        : In-browser localStorage simulation
 *  - "live"        : Full Java 17 AWS Lambda / SAM + DynamoDB backend (blanket-run-backend)
 *  - "node-dryrun" : Local Node HTTP backend (http://127.0.0.1:4000)
 *  - "java-aws"    : Legacy 8-endpoint adapter for older /pickups API
 */

import { API_MODE, USE_MOCK, API_BASE_URL } from "./config.js";
import { mockBackend } from "./mock-backend.js";
import { getQueryParam, uuid } from "./utils.js";

const REQUEST_TIMEOUT_MS = 25000;
const MAX_IDEMPOTENT_RETRIES = 3;

let geoProvider = () => null;
let volunteerNameProvider = () => "Ravi";
let authTokenProvider = () => "";
const localJavaDonations = [];

export function registerContextProviders({ getGeo, getVolunteerName, getAuthToken }) {
  if (typeof getGeo === "function") geoProvider = getGeo;
  if (typeof getVolunteerName === "function") volunteerNameProvider = getVolunteerName;
  if (typeof getAuthToken === "function") authTokenProvider = getAuthToken;
}

function isOfflineForced() {
  return getQueryParam("offline") === "1" || (typeof navigator !== "undefined" && navigator.onLine === false);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildGeoQuery() {
  const g = geoProvider();
  if (!g || g.status !== "granted" || g.lat == null || g.lng == null) return "";
  return `?lat=${encodeURIComponent(g.lat)}&lng=${encodeURIComponent(g.lng)}`;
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
    const reqHeaders = { ...(options.headers || {}) };
    if (options.body !== undefined && !reqHeaders["Content-Type"]) {
      reqHeaders["Content-Type"] = "application/json";
    }
    const bearer = authTokenProvider();
    if (bearer && !options.skipAuth && !reqHeaders.Authorization) {
      reqHeaders.Authorization = `Bearer ${bearer}`;
    }
    const fetchOpts = {
      method: options.method || "GET",
      headers: reqHeaders,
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
      const apiErr = payload?.error;
      const rawCode = apiErr?.code || payload?.code;
      const msg =
        apiErr?.message ||
        payload?.message ||
        payload?.error ||
        `Request failed with status ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      err.code = rawCode === "PICKUP_ALREADY_CLAIMED" ? "ALREADY_CLAIMED" : rawCode;
      if (payload?.claimedBy) err.claimedBy = payload.claimedBy;
      err.data = payload;
      throw err;
    }

    return payload && typeof payload === "object" && "data" in payload ? payload.data : payload;
  } catch (err) {
    if (err.name === "AbortError") {
      const timeoutErr = new Error("Request timed out after 25 seconds.");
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

// ---- Java AWS Backend Adapters (blanket-run-backend) ----
const JAVA_FALLBACK_COORDS = [
  { lat: 11.0085, lng: 76.9510 },
  { lat: 11.0168, lng: 76.9674 },
  { lat: 11.0247, lng: 77.0028 },
  { lat: 10.9985, lng: 76.9742 },
  { lat: 11.0282, lng: 76.9435 }
];

function mapJavaPickup(p, idx = 0) {
  const coords = JAVA_FALLBACK_COORDS[idx % JAVA_FALLBACK_COORDS.length];
  const itemsText = Array.isArray(p.items) ? p.items.join(", ") : "";
  const isJacket = `${itemsText} ${p.title || ""}`.toLowerCase().includes("jacket") ||
    `${itemsText} ${p.title || ""}`.toLowerCase().includes("coat");
  const expiresMs = p.claimExpiresAt ? Number(p.claimExpiresAt) * 1000 : null;

  return {
    bundleId: p.pickupId,
    collectionPoint: p.location || p.title || "Collection Hub",
    itemType: isJacket ? "Jackets" : "Blankets",
    quantity: Number(p.quantity || 1),
    status: p.status === "CONFIRMED" ? "DELIVERED" : p.status,
    volunteerName: p.claimedBy || null,
    holdExpiresAt: expiresMs,
    updatedAt: p.updatedAt ? Date.parse(p.updatedAt) : Date.now(),
    distanceKm: Number((1.2 + (idx % 4) * 0.7).toFixed(1)),
    lat: coords.lat,
    lng: coords.lng,
    requestId: null,
    shelterName: p.title || "Partner Shelter",
    shelterLocation: p.location || "",
    urgency: "MEDIUM",
    needsReview: false,
    previousQuantity: null,
    newQuantity: null,
    description: p.description || ""
  };
}

function mapJavaShelterRequest(r, idx = 0) {
  const coords = JAVA_FALLBACK_COORDS[(idx + 1) % JAVA_FALLBACK_COORDS.length];
  const isJacket = String(r.itemNeeded || "").toLowerCase().includes("jacket") ||
    String(r.itemNeeded || "").toLowerCase().includes("coat");
  const status = r.status === "CLOSED" ? "FULFILLED" : r.status || "OPEN";
  return {
    requestId: r.id,
    shelterName: r.shelterName,
    location: r.notes || "Local Area",
    itemType: isJacket ? "Jackets" : "Blankets",
    quantity: Number(r.quantity || 0),
    previousQuantity: null,
    needsReview: false,
    approvalStatus: "APPROVED",
    urgency: r.urgency === "HIGH" ? "URGENT" : r.urgency || "MEDIUM",
    status,
    fulfilledQuantity: status === "FULFILLED" ? Number(r.quantity || 0) : 0,
    lat: coords.lat,
    lng: coords.lng,
    createdAt: r.createdAt ? Date.parse(r.createdAt) : Date.now(),
    updatedAt: r.updatedAt ? Date.parse(r.updatedAt) : Date.now()
  };
}

export function isMockMode() {
  return Boolean(USE_MOCK);
}

export function getApiMode() {
  return API_MODE;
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
  if (API_MODE === "java-aws") {
    const qty = Number(d.quantity || 1);
    const amount = Number(d.amount || qty * 250);
    const created = await requestJson("/donate", {
      method: "POST",
      body: {
        donorName: d.donorName,
        amount,
        message: `${qty} ${d.itemType || "Blankets"} at ${d.location || "Collection Hub"}`
      }
    });
    const record = {
      donationId: created?.donationId || `DON-${uuid().slice(0, 6)}`,
      donorName: created?.donorName || d.donorName,
      location: d.location || "Local Hub",
      itemType: d.itemType || "Blankets",
      quantity: qty,
      collectionPoint: d.location || "Local Hub",
      createdAt: created?.createdAt ? Date.parse(created.createdAt) : Date.now()
    };
    localJavaDonations.unshift(record);
    return record;
  }
  return requestJson("/donations", { method: "POST", body: d });
}

export async function listDonations() {
  if (USE_MOCK) return mockBackend.listDonations();
  if (API_MODE === "java-aws") return [...localJavaDonations];
  return requestJson("/donations");
}

export async function createRequest(r) {
  if (USE_MOCK) return mockBackend.createRequest(r);
  if (API_MODE === "java-aws") {
    const created = await requestJson("/shelter-requests", {
      method: "POST",
      body: {
        shelterName: r.shelterName,
        itemNeeded: r.itemType || "Blankets",
        quantity: Number(r.quantity || 1),
        urgency: r.urgency === "URGENT" ? "HIGH" : r.urgency || "MEDIUM",
        notes: r.location || ""
      }
    });
    return mapJavaShelterRequest(created);
  }
  return requestJson("/requests", { method: "POST", body: r });
}

export async function listRequests() {
  if (USE_MOCK) return mockBackend.listRequests();
  if (API_MODE === "java-aws") {
    const rows = await requestJson("/shelter-requests");
    return (rows || []).map(mapJavaShelterRequest);
  }
  return requestJson(`/requests${buildGeoQuery()}`);
}

export async function updateRequest(id, changes) {
  if (USE_MOCK) return mockBackend.updateRequest(id, changes);
  if (API_MODE === "java-aws") {
    const updated = await requestJson(`/shelter-requests/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: {
        quantity: changes.quantity !== undefined ? Number(changes.quantity) : undefined,
        urgency: changes.urgency === "URGENT" ? "HIGH" : changes.urgency,
        status: changes.status,
        notes: changes.notes
      },
      idempotent: true
    });
    return mapJavaShelterRequest(updated);
  }
  return requestJson(`/requests/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: changes,
    idempotent: true
  });
}

export async function approveShelter(id, approve) {
  if (USE_MOCK) return mockBackend.approveShelter(id, approve);
  if (API_MODE === "java-aws") {
    return updateRequest(id, { status: approve ? "OPEN" : "CLOSED" });
  }
  return requestJson(`/requests/${encodeURIComponent(id)}/approval`, {
    method: "POST",
    body: { approve: Boolean(approve) }
  });
}

export async function listBundles() {
  if (USE_MOCK) return mockBackend.listBundles();
  if (API_MODE === "java-aws") {
    const rows = await requestJson("/pickups");
    return (rows || []).map(mapJavaPickup);
  }
  return requestJson(`/bundles${buildGeoQuery()}`);
}

export async function claimBundle(id, volunteerName, requestToken) {
  if (USE_MOCK) return mockBackend.claimBundle(id, volunteerName, requestToken);
  if (API_MODE === "java-aws") {
    const res = await requestJson("/claim", {
      method: "POST",
      body: { pickupId: id, volunteerName },
      idempotent: true
    });
    return {
      bundleId: res.pickupId || id,
      volunteerName: res.claimedBy || volunteerName,
      status: res.status || "CLAIMED",
      holdExpiresAt: res.claimExpiresAt ? Number(res.claimExpiresAt) * 1000 : Date.now() + 15 * 60 * 1000
    };
  }
  return requestJson(`/bundles/${encodeURIComponent(id)}/claim`, {
    method: "POST",
    body: { volunteerName, requestToken },
    idempotent: true
  });
}

export async function confirmPickup(id) {
  if (USE_MOCK) return mockBackend.confirmPickup(id);
  if (API_MODE === "java-aws") {
    const res = await requestJson("/confirm-pickup", {
      method: "POST",
      body: { pickupId: id, volunteerName: volunteerNameProvider() }
    });
    return mapJavaPickup({ ...res, status: "CONFIRMED" });
  }
  return requestJson(`/bundles/${encodeURIComponent(id)}/pickup`, {
    method: "POST",
    body: {}
  });
}

export async function releaseBundle(id, volunteerName) {
  if (USE_MOCK) return mockBackend.releaseBundle?.(id, volunteerName) ?? null;
  if (API_MODE === "java-aws") {
    const res = await requestJson("/release", {
      method: "POST",
      body: { pickupId: id, volunteerName: volunteerName || volunteerNameProvider() }
    });
    return mapJavaPickup({ ...res, status: "AVAILABLE" });
  }
  return requestJson(`/bundles/${encodeURIComponent(id)}/release`, {
    method: "POST",
    body: { volunteerName: volunteerName || volunteerNameProvider() }
  });
}

export async function deliverBundle(id, proof = null) {
  if (USE_MOCK) return mockBackend.deliverBundle(id, proof);
  if (API_MODE === "java-aws") {
    const confirmed = await confirmPickup(id);
    return proof ? { ...confirmed, deliveryPhoto: proof } : confirmed;
  }
  return requestJson(`/bundles/${encodeURIComponent(id)}/deliver`, {
    method: "POST",
    body: proof ? { proof } : {}
  });
}

export async function uploadDeliveryProof(id, proof) {
  if (USE_MOCK) return mockBackend.uploadDeliveryProof(id, proof);
  if (API_MODE === "java-aws") {
    return { bundleId: id, deliveryPhoto: proof };
  }
  return requestJson(`/bundles/${encodeURIComponent(id)}/proof`, {
    method: "POST",
    body: proof
  });
}

export async function acknowledgeReview(id) {
  if (USE_MOCK) return mockBackend.acknowledgeReview(id);
  if (API_MODE === "java-aws") {
    return { bundleId: id, needsReview: false };
  }
  return requestJson(`/bundles/${encodeURIComponent(id)}/acknowledge`, {
    method: "POST",
    body: {}
  });
}

export async function updateVolunteerLocation(payload) {
  if (USE_MOCK || API_MODE === "java-aws" || API_MODE === "live") return null;
  return requestJson("/volunteers/location", {
    method: "POST",
    body: payload
  });
}

export async function getStats() {
  if (USE_MOCK) return mockBackend.getStats();
  if (API_MODE === "java-aws") {
    const [bundles, requests] = await Promise.all([listBundles(), listRequests()]);
    const blanketsDonated = bundles
      .filter((b) => b.itemType === "Blankets")
      .reduce((s, b) => s + Number(b.quantity || 0), 0);
    const jacketsDonated = bundles
      .filter((b) => b.itemType === "Jackets")
      .reduce((s, b) => s + Number(b.quantity || 0), 0);
    const collectionPoints = bundles.map((b, idx) => ({
      id: `CP-${idx + 1}`,
      name: b.collectionPoint,
      area: b.shelterLocation || b.collectionPoint,
      lat: b.lat,
      lng: b.lng,
      totalItems: b.status === "AVAILABLE" ? b.quantity : 0,
      availableBundles: b.status === "AVAILABLE" ? 1 : 0,
      updatedAt: b.updatedAt
    }));
    return {
      blanketsDonated,
      jacketsDonated,
      totalDonated: blanketsDonated + jacketsDonated,
      deliveriesDone: bundles.filter((b) => b.status === "DELIVERED").length,
      claimedPickups: bundles.filter((b) => b.status === "CLAIMED" || b.status === "PICKED_UP").length,
      openRequests: requests.filter((r) => r.status !== "FULFILLED").length,
      pendingApprovals: 0,
      activeVolunteers: 5,
      collectionPoints,
      volunteers: []
    };
  }
  return requestJson(`/stats${buildGeoQuery()}`);
}

export async function getAuditLog() {
  if (USE_MOCK) return mockBackend.getAuditLog();
  if (API_MODE === "java-aws") return [];
  return requestJson("/audit");
}

export async function requestOtp(payload) {
  if (USE_MOCK) return mockBackend.requestOtp(payload);
  return requestJson("/auth/request-otp", {
    method: "POST",
    body: payload,
    skipAuth: true
  });
}

export async function verifyOtp(payload) {
  if (USE_MOCK) return mockBackend.verifyOtp(payload);
  return requestJson("/auth/verify-otp", {
    method: "POST",
    body: payload,
    skipAuth: true
  });
}

export async function pingBackend() {
  const started = performance.now();
  await getStats();
  return Math.round(performance.now() - started);
}

// Demo helpers (mock mode or local dry-run backend)
export async function resetDemoData() {
  if (USE_MOCK) return mockBackend.resetDemoData();
  if (API_MODE === "java-aws" || API_MODE === "live") throw new Error("Reset is only available in mock or local dry-run mode.");
  return requestJson("/demo/reset", { method: "POST", body: {} });
}

export async function simulateNewDonation() {
  if (USE_MOCK) return mockBackend.simulateNewDonation();
  if (API_MODE === "java-aws" || API_MODE === "live") throw new Error("Simulation is only available in mock or local dry-run mode.");
  return requestJson("/demo/simulate-donation", { method: "POST", body: {} });
}

export async function simulateShelterEdit() {
  if (USE_MOCK) return mockBackend.simulateShelterEdit();
  if (API_MODE === "java-aws" || API_MODE === "live") throw new Error("Simulation is only available in mock or local dry-run mode.");
  return requestJson("/demo/simulate-edit", { method: "POST", body: {} });
}

export async function simulateExpiredHold() {
  if (USE_MOCK) return mockBackend.simulateExpiredHold();
  if (API_MODE === "java-aws" || API_MODE === "live") throw new Error("Simulation is only available in mock or local dry-run mode.");
  return requestJson("/demo/simulate-expiry", { method: "POST", body: {} });
}
