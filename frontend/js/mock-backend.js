/**
 * Blanket Run — Simulated Backend (ES Module)
 * Uses localStorage + BroadcastChannel + storage events to simulate AWS DynamoDB/Lambda:
 * atomic conditional claims, idempotent requestTokens, 15-min claim holds,
 * mid-route shelter quantity edits, partial fulfilment, and real-time cross-tab sync.
 */

import { getQueryParam, uuid } from "./utils.js";

const DB_KEY = "blanket_run_mock_db_v3";
const CHANNEL_NAME = "blanket-run-sync";
const DEFAULT_HOLD_MS = 15 * 60 * 1000;

let channel = null;
if (typeof BroadcastChannel !== "undefined") {
  try {
    channel = new BroadcastChannel(CHANNEL_NAME);
  } catch (_err) {
    channel = null;
  }
}

const listeners = new Set();

function notifyListeners(reason = "update") {
  listeners.forEach((cb) => {
    try {
      cb(reason);
    } catch (_err) {
      // Ignore listener errors
    }
  });
}

if (channel) {
  channel.addEventListener("message", (event) => {
    if (event?.data?.type === "DB_UPDATED") {
      notifyListeners(event.data.reason || "broadcast");
    }
  });
}

window.addEventListener("storage", (event) => {
  if (event.key === DB_KEY) {
    notifyListeners("storage");
  }
});

function broadcastUpdate(reason) {
  if (channel) {
    try {
      channel.postMessage({ type: "DB_UPDATED", reason: reason || "mutation", ts: Date.now() });
    } catch (_err) {
      // Ignore broadcast errors
    }
  }
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function isSimulatedOffline() {
  if (getQueryParam("offline") === "1") return true;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return false;
}

function getHoldDurationMs() {
  const raw = getQueryParam("holdSeconds");
  if (raw !== null) {
    const secs = Number(raw);
    if (Number.isFinite(secs) && secs > 0) {
      return secs * 1000;
    }
  }
  return DEFAULT_HOLD_MS;
}

function simulateLatency() {
  const ms = 300 + Math.floor(Math.random() * 401); // 300-700 ms
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (isSimulatedOffline()) {
        const err = new Error("Network unavailable. Check your connection.");
        err.code = "NETWORK_ERROR";
        reject(err);
        return;
      }
      resolve();
    }, ms);
  });
}

function buildSeedData() {
  const now = Date.now();
  const min = 60 * 1000;

  const collectionPoints = [
    { id: "CP-1", name: "RS Puram Community Hall", area: "RS Puram, Coimbatore", lat: 11.0085, lng: 76.9510, updatedAt: now - 12 * min, capacity: 120 },
    { id: "CP-2", name: "Gandhipuram Bus Stand Hub", area: "Gandhipuram, Coimbatore", lat: 11.0168, lng: 76.9674, updatedAt: now - 18 * min, capacity: 140 },
    { id: "CP-3", name: "Peelamedu PSG Tech Gate", area: "Peelamedu, Coimbatore", lat: 11.0247, lng: 77.0028, updatedAt: now - 8 * min, capacity: 100 },
    { id: "CP-4", name: "Race Course Civic Center", area: "Race Course, Coimbatore", lat: 10.9985, lng: 76.9742, updatedAt: now - 82 * min, capacity: 90 },
    { id: "CP-5", name: "Saibaba Colony Welfare Depot", area: "Saibaba Colony, Coimbatore", lat: 11.0282, lng: 76.9435, updatedAt: now - 25 * min, capacity: 80 }
  ];

  const volunteers = [
    { id: "VOL-1", volunteerName: "Ravi", phone: "+91 98422 11041", area: "RS Puram, Coimbatore", vehicleType: "Car", deliveriesCount: 14, itemsMoved: 310, reliabilityScore: 98, streakDays: 6 },
    { id: "VOL-2", volunteerName: "Arjun", phone: "+91 98422 22089", area: "Gandhipuram, Coimbatore", vehicleType: "Car", deliveriesCount: 11, itemsMoved: 245, reliabilityScore: 96, streakDays: 4 },
    { id: "VOL-3", volunteerName: "Divya", phone: "+91 98422 33112", area: "Peelamedu, Coimbatore", vehicleType: "Bike", deliveriesCount: 9, itemsMoved: 84, reliabilityScore: 99, streakDays: 7 },
    { id: "VOL-4", volunteerName: "Karthik", phone: "+91 98422 44210", area: "Race Course, Coimbatore", vehicleType: "Van", deliveriesCount: 19, itemsMoved: 640, reliabilityScore: 97, streakDays: 9 },
    { id: "VOL-5", volunteerName: "Meena", phone: "+91 98422 55390", area: "Saibaba Colony, Coimbatore", vehicleType: "Bike", deliveriesCount: 6, itemsMoved: 58, reliabilityScore: 95, streakDays: 3 }
  ];

  const requests = [
    {
      requestId: "REQ-201",
      shelterName: "Anbu Shelter",
      location: "Ukkadam, Coimbatore",
      itemType: "Blankets",
      quantity: 50,
      previousQuantity: null,
      needsReview: false,
      approvalStatus: "APPROVED",
      urgency: "URGENT",
      status: "PARTIALLY_FULFILLED",
      fulfilledQuantity: 20,
      lat: 10.9906,
      lng: 76.9606,
      createdAt: now - 160 * min,
      updatedAt: now - 18 * min
    },
    {
      requestId: "REQ-202",
      shelterName: "Mercy Care Home",
      location: "Kuniyamuthur, Coimbatore",
      itemType: "Jackets",
      quantity: 25,
      previousQuantity: null,
      needsReview: false,
      approvalStatus: "APPROVED",
      urgency: "URGENT",
      status: "OPEN",
      fulfilledQuantity: 0,
      lat: 10.9675,
      lng: 76.9532,
      createdAt: now - 120 * min,
      updatedAt: now - 22 * min
    },
    {
      requestId: "REQ-203",
      shelterName: "Hope Shelter",
      location: "RS Puram, Coimbatore",
      itemType: "Blankets",
      quantity: 40,
      previousQuantity: null,
      needsReview: false,
      approvalStatus: "APPROVED",
      urgency: "MEDIUM",
      status: "OPEN",
      fulfilledQuantity: 0,
      lat: 11.0052,
      lng: 76.9465,
      createdAt: now - 95 * min,
      updatedAt: now - 20 * min
    },
    {
      requestId: "REQ-204",
      shelterName: "Karuna Home",
      location: "Peelamedu, Coimbatore",
      itemType: "Jackets",
      quantity: 30,
      previousQuantity: null,
      needsReview: false,
      approvalStatus: "APPROVED",
      urgency: "LOW",
      status: "PARTIALLY_FULFILLED",
      fulfilledQuantity: 15,
      lat: 11.0298,
      lng: 77.0110,
      createdAt: now - 180 * min,
      updatedAt: now - 40 * min
    },
    {
      requestId: "REQ-205",
      shelterName: "Sneha Trust",
      location: "14B Kamarajar Road, Singanallur, Coimbatore 641005",
      itemType: "Blankets",
      quantity: 25,
      previousQuantity: null,
      needsReview: false,
      approvalStatus: "PENDING",
      urgency: "MEDIUM",
      status: "OPEN",
      fulfilledQuantity: 0,
      lat: 10.9998,
      lng: 77.0245,
      complianceProfile: {
        orgName: "Sneha Trust",
        entityType: "Trust",
        regNumber: "TN-CBE-TR-2019-0418",
        darpanId: "TN/2020/0264819",
        panNumber: "AABTS4921K",
        cert80g: "AABTS4921KF20221",
        cert12a: "AABTS4921KE20214",
        bankAccountName: "Sneha Trust",
        bankAccountNumber: "38910420001874",
        ifsc: "SBIN0004512",
        address: "14B Kamarajar Road, Singanallur, Coimbatore, Tamil Nadu 641005",
        contactInfo: "+91 98422 77810 / trustee@snehatrust.org",
        extractedDocumentTexts:
          "FORM 10AC 12A CERTIFICATE No AABTS4921KE20214 ACTIVE VALID UNTIL 2027 — SNEHA TRUST — REG NO TN-CBE-TR-2019-0418 — DARPAN ID TN/2020/0264819 — 80G CERTIFICATE No AABTS4921KF20221 ACTIVE IN FORCE — PAN CARD: SNEHA TRUST AABTS4921K — CANCELLED CHEQUE CURRENT ACCOUNT A/C 38910420001874 IFSC SBIN0004512 SNEHA TRUST — 14B KAMARAJAR ROAD SINGANALLUR COIMBATORE 641005"
      },
      createdAt: now - 15 * min,
      updatedAt: now - 15 * min
    },
    {
      requestId: "REQ-207",
      shelterName: "Aasha Night Shelter Home",
      location: "Near Bus Stand, Ukkadam, Coimbatore",
      itemType: "Blankets",
      quantity: 35,
      previousQuantity: null,
      needsReview: false,
      approvalStatus: "PENDING",
      urgency: "URGENT",
      status: "OPEN",
      fulfilledQuantity: 0,
      lat: 10.9882,
      lng: 76.9631,
      complianceProfile: {
        orgName: "Aasha Night Shelter Home",
        entityType: "Trust",
        regNumber: "TR-112/2023",
        darpanId: "MISSING",
        panNumber: "AFZPK7192R",
        cert80g: "",
        cert12a: "",
        bankAccountName: "Mr. Ramesh Kumar (Personal Savings)",
        bankAccountNumber: "50100239184421",
        ifsc: "HDFC0001022",
        address: "Near Bus Stand, Ukkadam, Coimbatore",
        contactInfo: "ramesh88",
        extractedDocumentTexts:
          "PAN CARD: RAMESH KUMAR AFZPK7192R — SAVINGS ACCOUNT MR RAMESH KUMAR PERSONAL A/C 50100239184421 HDFC0001022"
      },
      createdAt: now - 9 * min,
      updatedAt: now - 9 * min
    },
    {
      requestId: "REQ-206",
      shelterName: "Udhayam Night Refuge",
      location: "Gandhipuram, Coimbatore",
      itemType: "Blankets",
      quantity: 20,
      previousQuantity: null,
      needsReview: false,
      approvalStatus: "APPROVED",
      urgency: "MEDIUM",
      status: "FULFILLED",
      fulfilledQuantity: 20,
      lat: 11.0205,
      lng: 76.9735,
      createdAt: now - 240 * min,
      updatedAt: now - 55 * min
    }
  ];

  const donations = [
    { donationId: "DON-101", donorName: "Rahul", location: "RS Puram, Coimbatore", itemType: "Blankets", quantity: 30, collectionPoint: "RS Puram Community Hall", createdAt: now - 20 * min },
    { donationId: "DON-102", donorName: "Priya", location: "Peelamedu, Coimbatore", itemType: "Jackets", quantity: 25, collectionPoint: "Peelamedu PSG Tech Gate", createdAt: now - 42 * min },
    { donationId: "DON-103", donorName: "Karthik S", location: "Gandhipuram, Coimbatore", itemType: "Blankets", quantity: 40, collectionPoint: "Gandhipuram Bus Stand Hub", createdAt: now - 85 * min },
    { donationId: "DON-104", donorName: "Ananya", location: "Race Course, Coimbatore", itemType: "Blankets", quantity: 20, collectionPoint: "Race Course Civic Center", createdAt: now - 115 * min },
    { donationId: "DON-105", donorName: "Vikram", location: "Saibaba Colony, Coimbatore", itemType: "Jackets", quantity: 15, collectionPoint: "Saibaba Colony Welfare Depot", createdAt: now - 150 * min },
    { donationId: "DON-106", donorName: "Lakshmi", location: "RS Puram, Coimbatore", itemType: "Blankets", quantity: 10, collectionPoint: "RS Puram Community Hall", createdAt: now - 190 * min },
    { donationId: "DON-107", donorName: "Suresh", location: "Peelamedu, Coimbatore", itemType: "Jackets", quantity: 18, collectionPoint: "Peelamedu PSG Tech Gate", createdAt: now - 230 * min },
    { donationId: "DON-108", donorName: "Deepa", location: "Gandhipuram, Coimbatore", itemType: "Blankets", quantity: 22, collectionPoint: "Gandhipuram Bus Stand Hub", createdAt: now - 280 * min }
  ];

  const bundles = [
    {
      bundleId: "BND-301",
      collectionPoint: "RS Puram Community Hall",
      itemType: "Blankets",
      quantity: 30,
      status: "AVAILABLE",
      volunteerName: null,
      holdExpiresAt: null,
      updatedAt: now - 12 * min,
      distanceKm: 1.8,
      lat: 11.0085,
      lng: 76.9510,
      requestId: "REQ-201",
      shelterName: "Anbu Shelter",
      shelterLocation: "Ukkadam, Coimbatore",
      urgency: "URGENT",
      needsReview: false,
      previousQuantity: null,
      newQuantity: null
    },
    {
      bundleId: "BND-302",
      collectionPoint: "Gandhipuram Bus Stand Hub",
      itemType: "Jackets",
      quantity: 20,
      status: "AVAILABLE",
      volunteerName: null,
      holdExpiresAt: null,
      updatedAt: now - 18 * min,
      distanceKm: 3.1,
      lat: 11.0168,
      lng: 76.9674,
      requestId: "REQ-202",
      shelterName: "Mercy Care Home",
      shelterLocation: "Kuniyamuthur, Coimbatore",
      urgency: "URGENT",
      needsReview: false,
      previousQuantity: null,
      newQuantity: null
    },
    {
      bundleId: "BND-303",
      collectionPoint: "RS Puram Community Hall",
      itemType: "Blankets",
      quantity: 8,
      status: "AVAILABLE",
      volunteerName: null,
      holdExpiresAt: null,
      updatedAt: now - 10 * min,
      distanceKm: 1.1,
      lat: 11.0085,
      lng: 76.9510,
      requestId: "REQ-203",
      shelterName: "Hope Shelter",
      shelterLocation: "RS Puram, Coimbatore",
      urgency: "MEDIUM",
      needsReview: false,
      previousQuantity: null,
      newQuantity: null
    },
    {
      bundleId: "BND-304",
      collectionPoint: "Peelamedu PSG Tech Gate",
      itemType: "Jackets",
      quantity: 15,
      status: "AVAILABLE",
      volunteerName: null,
      holdExpiresAt: null,
      updatedAt: now - 8 * min,
      distanceKm: 2.2,
      lat: 11.0247,
      lng: 77.0028,
      requestId: "REQ-204",
      shelterName: "Karuna Home",
      shelterLocation: "Peelamedu, Coimbatore",
      urgency: "LOW",
      needsReview: false,
      previousQuantity: null,
      newQuantity: null
    },
    {
      bundleId: "BND-305",
      collectionPoint: "Gandhipuram Bus Stand Hub",
      itemType: "Blankets",
      quantity: 25,
      status: "AVAILABLE",
      volunteerName: null,
      holdExpiresAt: null,
      updatedAt: now - 28 * min,
      distanceKm: 2.7,
      lat: 11.0168,
      lng: 76.9674,
      requestId: "REQ-203",
      shelterName: "Hope Shelter",
      shelterLocation: "RS Puram, Coimbatore",
      urgency: "MEDIUM",
      needsReview: false,
      previousQuantity: null,
      newQuantity: null
    },
    {
      bundleId: "BND-306",
      collectionPoint: "Saibaba Colony Welfare Depot",
      itemType: "Jackets",
      quantity: 10,
      status: "AVAILABLE",
      volunteerName: null,
      holdExpiresAt: null,
      updatedAt: now - 25 * min,
      distanceKm: 4.3,
      lat: 11.0282,
      lng: 76.9435,
      requestId: "REQ-202",
      shelterName: "Mercy Care Home",
      shelterLocation: "Kuniyamuthur, Coimbatore",
      urgency: "URGENT",
      needsReview: false,
      previousQuantity: null,
      newQuantity: null
    },
    {
      bundleId: "BND-307",
      collectionPoint: "Race Course Civic Center",
      itemType: "Blankets",
      quantity: 12,
      status: "AVAILABLE",
      volunteerName: null,
      holdExpiresAt: null,
      updatedAt: now - 82 * min, // Intentionally > 60 min for stale-data badge
      distanceKm: 1.9,
      lat: 10.9985,
      lng: 76.9742,
      requestId: "REQ-201",
      shelterName: "Anbu Shelter",
      shelterLocation: "Ukkadam, Coimbatore",
      urgency: "URGENT",
      needsReview: false,
      previousQuantity: null,
      newQuantity: null
    },
    {
      bundleId: "BND-308",
      collectionPoint: "Peelamedu PSG Tech Gate",
      itemType: "Blankets",
      quantity: 18,
      status: "CLAIMED",
      volunteerName: "Karthik",
      holdExpiresAt: now + 11 * min,
      updatedAt: now - 4 * min,
      distanceKm: 3.4,
      lat: 11.0247,
      lng: 77.0028,
      requestId: "REQ-203",
      shelterName: "Hope Shelter",
      shelterLocation: "RS Puram, Coimbatore",
      urgency: "MEDIUM",
      needsReview: false,
      previousQuantity: null,
      newQuantity: null
    },
    {
      bundleId: "BND-309",
      collectionPoint: "Gandhipuram Bus Stand Hub",
      itemType: "Blankets",
      quantity: 20,
      status: "DELIVERED",
      volunteerName: "Ravi",
      holdExpiresAt: null,
      updatedAt: now - 55 * min,
      distanceKm: 1.4,
      lat: 11.0168,
      lng: 76.9674,
      requestId: "REQ-206",
      shelterName: "Udhayam Night Refuge",
      shelterLocation: "Gandhipuram, Coimbatore",
      urgency: "MEDIUM",
      needsReview: false,
      previousQuantity: null,
      newQuantity: null
    },
    {
      bundleId: "BND-310",
      collectionPoint: "Peelamedu PSG Tech Gate",
      itemType: "Jackets",
      quantity: 15,
      status: "DELIVERED",
      volunteerName: "Divya",
      holdExpiresAt: null,
      updatedAt: now - 40 * min,
      distanceKm: 1.6,
      lat: 11.0247,
      lng: 77.0028,
      requestId: "REQ-204",
      shelterName: "Karuna Home",
      shelterLocation: "Peelamedu, Coimbatore",
      urgency: "LOW",
      needsReview: false,
      previousQuantity: null,
      newQuantity: null
    }
  ];

  const auditLog = [
    { id: "AUD-1", type: "DELIVERY", actor: "Divya", message: "Delivered 15 Jackets (BND-310) to Karuna Home", targetId: "BND-310", timestamp: now - 40 * min },
    { id: "AUD-2", type: "DELIVERY", actor: "Ravi", message: "Delivered 20 Blankets (BND-309) to Udhayam Night Refuge", targetId: "BND-309", timestamp: now - 55 * min },
    { id: "AUD-3", type: "REQUEST", actor: "Sneha Trust", message: "Requested 25 Blankets (Pending approval)", targetId: "REQ-205", timestamp: now - 15 * min },
    { id: "AUD-4", type: "DONATION", actor: "Rahul", message: "Donated 30 Blankets at RS Puram Community Hall", targetId: "DON-101", timestamp: now - 20 * min },
    { id: "AUD-5", type: "CLAIM", actor: "Karthik", message: "Claimed BND-308 (18 Blankets) for Hope Shelter", targetId: "BND-308", timestamp: now - 4 * min }
  ];

  return {
    collectionPoints,
    volunteers,
    donations,
    requests,
    bundles,
    auditLog,
    processedTokens: {},
    counters: {
      donation: 108,
      request: 206,
      bundle: 310,
      audit: 5
    }
  };
}

function readDbRaw() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) {
      const seeded = buildSeedData();
      localStorage.setItem(DB_KEY, JSON.stringify(seeded));
      return seeded;
    }
    return JSON.parse(raw);
  } catch (_err) {
    const seeded = buildSeedData();
    localStorage.setItem(DB_KEY, JSON.stringify(seeded));
    return seeded;
  }
}

function writeDbRaw(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function appendAudit(db, type, actor, message, targetId = "") {
  db.counters.audit = (db.counters.audit || 0) + 1;
  db.auditLog.unshift({
    id: `AUD-${db.counters.audit}`,
    type,
    actor,
    message,
    targetId,
    timestamp: Date.now()
  });
  if (db.auditLog.length > 100) {
    db.auditLog = db.auditLog.slice(0, 100);
  }
}

function releaseExpiredHoldsInDb(db) {
  const now = Date.now();
  let changed = false;
  for (const b of db.bundles) {
    if (b.status === "CLAIMED" && b.holdExpiresAt && Number(b.holdExpiresAt) <= now) {
      const prevVol = b.volunteerName || "Volunteer";
      b.status = "AVAILABLE";
      b.volunteerName = null;
      b.holdExpiresAt = null;
      b.updatedAt = now;
      b.needsReview = false;
      appendAudit(db, "HOLD_EXPIRED", "System", `Hold expired for ${b.bundleId} (was claimed by ${prevVol}) — returned to Available`, b.bundleId);
      changed = true;
    }
  }
  return changed;
}

function pickCollectionPointForLocation(db, locationText) {
  const lower = String(locationText || "").toLowerCase();
  const match = db.collectionPoints.find((cp) => {
    const key = cp.area.split(",")[0].toLowerCase();
    return lower.includes(key);
  });
  return match || db.collectionPoints[0];
}

function findMatchingRequest(db, itemType) {
  const openApproved = db.requests
    .filter((r) => r.approvalStatus === "APPROVED" && r.status !== "FULFILLED" && r.itemType === itemType)
    .sort((a, b) => {
      const rank = { URGENT: 3, MEDIUM: 2, LOW: 1 };
      return (rank[b.urgency] || 0) - (rank[a.urgency] || 0);
    });
  return openApproved[0] || db.requests.find((r) => r.approvalStatus === "APPROVED") || null;
}

function recalcRequestStatus(req) {
  const qty = Number(req.quantity) || 0;
  const fulfilled = Number(req.fulfilledQuantity) || 0;
  if (fulfilled >= qty && qty > 0) {
    req.status = "FULFILLED";
  } else if (fulfilled > 0) {
    req.status = "PARTIALLY_FULFILLED";
  } else {
    req.status = "OPEN";
  }
}

function enrichBundle(b, db) {
  const req = db.requests.find((r) => r.requestId === b.requestId);
  if (req) {
    return {
      ...b,
      shelterName: req.shelterName,
      shelterLocation: req.location,
      urgency: req.urgency
    };
  }
  return { ...b };
}

export const mockBackend = {
  subscribe(callback) {
    listeners.add(callback);
    return () => listeners.delete(callback);
  },

  checkExpiredHolds() {
    const db = readDbRaw();
    const changed = releaseExpiredHoldsInDb(db);
    if (changed) {
      writeDbRaw(db);
      broadcastUpdate("hold_expired");
      notifyListeners("hold_expired");
    }
    return changed;
  },

  async createDonation(donation) {
    await simulateLatency();
    const db = readDbRaw();
    releaseExpiredHoldsInDb(db);

    db.counters.donation += 1;
    db.counters.bundle += 1;
    const now = Date.now();
    const cp = pickCollectionPointForLocation(db, donation.location);
    cp.updatedAt = now;

    const newDonation = {
      donationId: `DON-${db.counters.donation}`,
      donorName: String(donation.donorName || "").trim(),
      location: String(donation.location || "").trim(),
      itemType: donation.itemType === "Jackets" ? "Jackets" : "Blankets",
      quantity: Number(donation.quantity),
      collectionPoint: cp.name,
      createdAt: now
    };
    db.donations.unshift(newDonation);

    const matchedReq = findMatchingRequest(db, newDonation.itemType);
    const newBundle = {
      bundleId: `BND-${db.counters.bundle}`,
      collectionPoint: cp.name,
      itemType: newDonation.itemType,
      quantity: newDonation.quantity,
      status: "AVAILABLE",
      volunteerName: null,
      holdExpiresAt: null,
      updatedAt: now,
      distanceKm: Number((1.2 + Math.random() * 2.8).toFixed(1)),
      lat: cp.lat,
      lng: cp.lng,
      requestId: matchedReq ? matchedReq.requestId : null,
      shelterName: matchedReq ? matchedReq.shelterName : "Coimbatore Central Pool",
      shelterLocation: matchedReq ? matchedReq.location : cp.area,
      urgency: matchedReq ? matchedReq.urgency : "MEDIUM",
      needsReview: false,
      previousQuantity: null,
      newQuantity: null
    };
    db.bundles.unshift(newBundle);

    appendAudit(
      db,
      "DONATION",
      newDonation.donorName,
      `Donated ${newDonation.quantity} ${newDonation.itemType} (${newBundle.bundleId} at ${cp.name})`,
      newDonation.donationId
    );

    writeDbRaw(db);
    broadcastUpdate("donation_created");
    notifyListeners("donation_created");
    return clone(newDonation);
  },

  async listDonations() {
    await simulateLatency();
    const db = readDbRaw();
    return clone(db.donations);
  },

  async createRequest(reqInput) {
    await simulateLatency();
    const db = readDbRaw();
    releaseExpiredHoldsInDb(db);

    db.counters.request += 1;
    const now = Date.now();
    const urgency = ["LOW", "MEDIUM", "URGENT"].includes(reqInput.urgency) ? reqInput.urgency : "MEDIUM";
    const cp = pickCollectionPointForLocation(db, reqInput.location);

    const newReq = {
      requestId: `REQ-${db.counters.request}`,
      shelterName: String(reqInput.shelterName || "").trim(),
      location: String(reqInput.location || "").trim(),
      itemType: reqInput.itemType === "Jackets" ? "Jackets" : "Blankets",
      quantity: Number(reqInput.quantity),
      previousQuantity: null,
      needsReview: false,
      approvalStatus: "PENDING",
      urgency,
      status: "OPEN",
      fulfilledQuantity: 0,
      lat: reqInput.lat != null ? Number(reqInput.lat) : Number((cp.lat + (Math.random() - 0.5) * 0.025).toFixed(4)),
      lng: reqInput.lng != null ? Number(reqInput.lng) : Number((cp.lng + (Math.random() - 0.5) * 0.025).toFixed(4)),
      complianceProfile: reqInput.complianceProfile || null,
      createdAt: now,
      updatedAt: now
    };
    db.requests.unshift(newReq);

    appendAudit(
      db,
      "REQUEST",
      newReq.shelterName,
      `Submitted ${newReq.urgency} request for ${newReq.quantity} ${newReq.itemType} (Pending approval)`,
      newReq.requestId
    );

    writeDbRaw(db);
    broadcastUpdate("request_created");
    notifyListeners("request_created");
    return clone(newReq);
  },

  async listRequests() {
    await simulateLatency();
    const db = readDbRaw();
    return clone(db.requests);
  },

  async updateRequest(requestId, changes) {
    await simulateLatency();
    const db = readDbRaw();
    releaseExpiredHoldsInDb(db);

    const req = db.requests.find((r) => r.requestId === requestId);
    if (!req) {
      const err = new Error("Request not found");
      err.status = 404;
      throw err;
    }

    const now = Date.now();
    const oldQty = Number(req.quantity);
    const nextQty = changes.quantity !== undefined ? Number(changes.quantity) : oldQty;
    const qtyChanged = nextQty !== oldQty;

    if (qtyChanged) {
      req.previousQuantity = oldQty;
      req.quantity = nextQty;
      req.needsReview = true;
    }
    if (changes.urgency && ["LOW", "MEDIUM", "URGENT"].includes(changes.urgency)) {
      req.urgency = changes.urgency;
    }
    req.updatedAt = now;
    recalcRequestStatus(req);

    // Flag any claimed or picked-up bundles linked to this request
    let flaggedCount = 0;
    for (const b of db.bundles) {
      if (b.requestId === requestId && (b.status === "CLAIMED" || b.status === "PICKED_UP")) {
        if (qtyChanged) {
          b.needsReview = true;
          b.previousQuantity = oldQty;
          b.newQuantity = nextQty;
        }
        b.urgency = req.urgency;
        b.updatedAt = now;
        flaggedCount += 1;
      } else if (b.requestId === requestId && b.status === "AVAILABLE") {
        b.urgency = req.urgency;
      }
    }

    appendAudit(
      db,
      "REQUEST_EDIT",
      req.shelterName,
      qtyChanged
        ? `Updated ${req.requestId} quantity: ${oldQty} -> ${nextQty}${flaggedCount ? ` (${flaggedCount} active pickup flagged Needs Review)` : ""}`
        : `Updated ${req.requestId} urgency to ${req.urgency}`,
      req.requestId
    );

    writeDbRaw(db);
    broadcastUpdate("request_updated");
    notifyListeners("request_updated");
    return clone(req);
  },

  async approveShelter(requestId, approve) {
    await simulateLatency();
    const db = readDbRaw();
    const req = db.requests.find((r) => r.requestId === requestId);
    if (!req) {
      const err = new Error("Request not found");
      err.status = 404;
      throw err;
    }

    req.approvalStatus = approve ? "APPROVED" : "REJECTED";
    req.updatedAt = Date.now();

    appendAudit(
      db,
      "APPROVAL",
      "Admin",
      `${approve ? "Approved" : "Rejected"} ${req.shelterName} (${req.requestId})`,
      req.requestId
    );

    writeDbRaw(db);
    broadcastUpdate("shelter_approval");
    notifyListeners("shelter_approval");
    return clone(req);
  },

  async listBundles() {
    await simulateLatency();
    const db = readDbRaw();
    const changed = releaseExpiredHoldsInDb(db);
    if (changed) {
      writeDbRaw(db);
      broadcastUpdate("hold_expired");
    }
    return clone(db.bundles.map((b) => enrichBundle(b, db)));
  },

  /**
   * ATOMIC CLAIM with idempotent requestToken:
   * Notice that readDbRaw() -> check -> writeDbRaw() executes synchronously AFTER simulateLatency()
   * with zero awaits in between, guaranteeing strict atomicity even across 20 concurrent calls.
   */
  async claimBundle(bundleId, volunteerName, requestToken) {
    await simulateLatency();

    const db = readDbRaw();
    releaseExpiredHoldsInDb(db);

    const token = requestToken || uuid();
    if (db.processedTokens && db.processedTokens[token]) {
      return clone(db.processedTokens[token]);
    }

    const bundle = db.bundles.find((b) => b.bundleId === bundleId);
    if (!bundle) {
      const err = new Error("Bundle not found");
      err.status = 404;
      throw err;
    }

    if (bundle.status !== "AVAILABLE") {
      const err = new Error(`${bundle.volunteerName || "Another volunteer"} just claimed this`);
      err.status = 409;
      err.code = "ALREADY_CLAIMED";
      err.claimedBy = bundle.volunteerName || "Another volunteer";
      throw err;
    }

    const now = Date.now();
    const holdExpiresAt = now + getHoldDurationMs();
    bundle.status = "CLAIMED";
    bundle.volunteerName = String(volunteerName || "Volunteer").trim();
    bundle.holdExpiresAt = holdExpiresAt;
    bundle.updatedAt = now;

    const resultPayload = {
      bundleId: bundle.bundleId,
      volunteerName: bundle.volunteerName,
      status: bundle.status,
      holdExpiresAt,
      bundle: enrichBundle(bundle, db)
    };

    db.processedTokens = db.processedTokens || {};
    db.processedTokens[token] = resultPayload;

    appendAudit(
      db,
      "CLAIM",
      bundle.volunteerName,
      `Claimed ${bundle.bundleId} (${bundle.quantity} ${bundle.itemType}) for ${resultPayload.bundle.shelterName || "shelter"}`,
      bundle.bundleId
    );

    writeDbRaw(db);
    broadcastUpdate("bundle_claimed");
    notifyListeners("bundle_claimed");
    return clone(resultPayload);
  },

  async confirmPickup(bundleId) {
    await simulateLatency();
    const db = readDbRaw();
    const bundle = db.bundles.find((b) => b.bundleId === bundleId);
    if (!bundle) {
      const err = new Error("Bundle not found");
      err.status = 404;
      throw err;
    }
    bundle.status = "PICKED_UP";
    bundle.holdExpiresAt = null;
    bundle.updatedAt = Date.now();

    appendAudit(
      db,
      "PICKUP",
      bundle.volunteerName || "Volunteer",
      `Picked up ${bundle.bundleId} from ${bundle.collectionPoint}`,
      bundle.bundleId
    );

    writeDbRaw(db);
    broadcastUpdate("bundle_picked_up");
    notifyListeners("bundle_picked_up");
    return clone(enrichBundle(bundle, db));
  },

  async releaseBundle(bundleId, volunteerName) {
    await simulateLatency();
    const db = readDbRaw();
    const bundle = db.bundles.find((b) => b.bundleId === bundleId);
    if (!bundle) {
      const err = new Error("Bundle not found");
      err.status = 404;
      throw err;
    }
    bundle.status = "AVAILABLE";
    bundle.volunteerName = null;
    bundle.holdExpiresAt = null;
    bundle.needsReview = false;
    bundle.updatedAt = Date.now();

    appendAudit(
      db,
      "RELEASE",
      volunteerName || "Volunteer",
      `Released hold on ${bundle.bundleId}`,
      bundle.bundleId
    );

    writeDbRaw(db);
    broadcastUpdate("bundle_released");
    notifyListeners("bundle_released");
    return clone(enrichBundle(bundle, db));
  },

  async deliverBundle(bundleId, proof = null) {
    await simulateLatency();
    const db = readDbRaw();
    const bundle = db.bundles.find((b) => b.bundleId === bundleId);
    if (!bundle) {
      const err = new Error("Bundle not found");
      err.status = 404;
      throw err;
    }
    const now = Date.now();
    bundle.status = "DELIVERED";
    bundle.holdExpiresAt = null;
    bundle.needsReview = false;
    bundle.updatedAt = now;
    if (proof && proof.dataUrl) {
      bundle.deliveryPhoto = {
        dataUrl: proof.dataUrl,
        fileName: proof.fileName || "dropoff-proof.jpg",
        note: proof.note || "",
        uploadedAt: proof.uploadedAt || now
      };
    }

    // Update linked shelter request partial fulfilment
    const req = db.requests.find((r) => r.requestId === bundle.requestId);
    if (req) {
      req.fulfilledQuantity = Number(req.fulfilledQuantity || 0) + Number(bundle.quantity || 0);
      req.updatedAt = now;
      recalcRequestStatus(req);
    }

    // Update volunteer stats
    const vol = db.volunteers.find((v) => v.volunteerName.toLowerCase() === String(bundle.volunteerName || "").toLowerCase());
    if (vol) {
      vol.deliveriesCount += 1;
      vol.itemsMoved += Number(bundle.quantity || 0);
    }

    appendAudit(
      db,
      "DELIVERY",
      bundle.volunteerName || "Volunteer",
      `Delivered ${bundle.quantity} ${bundle.itemType} (${bundle.bundleId}) to ${req ? req.shelterName : "shelter"}${bundle.deliveryPhoto ? " with photo proof" : ""}`,
      bundle.bundleId
    );

    writeDbRaw(db);
    broadcastUpdate("bundle_delivered");
    notifyListeners("bundle_delivered");
    return clone(enrichBundle(bundle, db));
  },

  async uploadDeliveryProof(bundleId, proof) {
    await simulateLatency();
    const db = readDbRaw();
    const bundle = db.bundles.find((b) => b.bundleId === bundleId);
    if (!bundle) {
      const err = new Error("Bundle not found");
      err.status = 404;
      throw err;
    }
    const now = Date.now();
    bundle.deliveryPhoto = {
      dataUrl: proof.dataUrl,
      fileName: proof.fileName || "dropoff-proof.jpg",
      note: proof.note || "",
      uploadedAt: proof.uploadedAt || now
    };
    bundle.updatedAt = now;

    appendAudit(
      db,
      "PHOTO_PROOF",
      bundle.volunteerName || "Volunteer",
      `Uploaded drop-off proof photo for ${bundle.bundleId}`,
      bundle.bundleId
    );

    writeDbRaw(db);
    broadcastUpdate("proof_uploaded");
    notifyListeners("proof_uploaded");
    return clone(enrichBundle(bundle, db));
  },

  async acknowledgeReview(bundleId) {
    await simulateLatency();
    const db = readDbRaw();
    const bundle = db.bundles.find((b) => b.bundleId === bundleId);
    if (!bundle) {
      const err = new Error("Bundle not found");
      err.status = 404;
      throw err;
    }
    bundle.needsReview = false;
    bundle.updatedAt = Date.now();

    appendAudit(
      db,
      "ACKNOWLEDGE",
      bundle.volunteerName || "Volunteer",
      `Acknowledged mid-route update on ${bundle.bundleId} (now ${bundle.newQuantity ?? bundle.quantity} items)`,
      bundle.bundleId
    );

    writeDbRaw(db);
    broadcastUpdate("review_acknowledged");
    notifyListeners("review_acknowledged");
    return clone(enrichBundle(bundle, db));
  },

  async getStats() {
    await simulateLatency();
    const db = readDbRaw();
    releaseExpiredHoldsInDb(db);

    const blanketsDonated = db.donations
      .filter((d) => d.itemType === "Blankets")
      .reduce((sum, d) => sum + Number(d.quantity || 0), 0);
    const jacketsDonated = db.donations
      .filter((d) => d.itemType === "Jackets")
      .reduce((sum, d) => sum + Number(d.quantity || 0), 0);
    const deliveriesDone = db.bundles.filter((b) => b.status === "DELIVERED").length;
    const claimedPickups = db.bundles.filter((b) => b.status === "CLAIMED" || b.status === "PICKED_UP").length;
    const openRequests = db.requests.filter((r) => r.status !== "FULFILLED" && r.approvalStatus !== "REJECTED").length;
    const pendingApprovals = db.requests.filter((r) => r.approvalStatus === "PENDING").length;

    const cpStock = db.collectionPoints.map((cp) => {
      const availableBundles = db.bundles.filter(
        (b) => b.collectionPoint === cp.name && b.status === "AVAILABLE"
      );
      const totalItems = availableBundles.reduce((s, b) => s + Number(b.quantity || 0), 0);
      const latestBundleUpdate = availableBundles.reduce((m, b) => Math.max(m, b.updatedAt || 0), cp.updatedAt || 0);
      return {
        ...cp,
        availableBundles: availableBundles.length,
        totalItems,
        updatedAt: latestBundleUpdate
      };
    });

    return clone({
      blanketsDonated,
      jacketsDonated,
      totalDonated: blanketsDonated + jacketsDonated,
      deliveriesDone,
      claimedPickups,
      openRequests,
      pendingApprovals,
      activeVolunteers: db.volunteers.length,
      collectionPoints: cpStock,
      volunteers: db.volunteers
    });
  },

  async getAuditLog() {
    await simulateLatency();
    const db = readDbRaw();
    return clone(db.auditLog);
  },

  async requestOtp(payload = {}) {
    await simulateLatency();
    const raw = String(payload.contact || "").trim();
    if (!raw || raw.length < 4) {
      const err = new Error("Phone number or email is required.");
      err.status = 400;
      err.code = "VALIDATION_ERROR";
      throw err;
    }

    const contactKey = raw.includes("@")
      ? raw.toLowerCase()
      : raw.replace(/[\s\-()]/g, "");
    const maskedContact = raw.includes("@")
      ? `${raw.slice(0, 2)}***${raw.slice(raw.indexOf("@"))}`
      : `${contactKey.slice(0, 3)}******${contactKey.slice(-4)}`;

    const db = readDbRaw();
    db.authChallenges = db.authChallenges || {};
    const now = Date.now();
    const existing = db.authChallenges[contactKey];
    let windowStart = now;
    let rateCount = 1;
    if (existing && now - existing.rateWindowStartMs < 10 * 60 * 1000) {
      if (existing.rateRequestCount >= 3) {
        const err = new Error("Too many verification requests. Please wait before trying again.");
        err.status = 429;
        err.code = "RATE_LIMITED";
        throw err;
      }
      windowStart = existing.rateWindowStartMs;
      rateCount = existing.rateRequestCount + 1;
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    db.authChallenges[contactKey] = {
      contactKey,
      otp,
      expiresAtMs: now + 300 * 1000,
      attempts: 0,
      rateWindowStartMs: windowStart,
      rateRequestCount: rateCount,
      role: payload.role || "volunteer",
      name: (payload.name || "").trim() || "Member",
      area: payload.area || "RS Puram, Coimbatore",
      vehicleType: payload.vehicleType || "Car",
      shelterName: payload.shelterName || ""
    };
    writeDbRaw(db);
    return {
      challengeSent: true,
      maskedContact,
      expiresInSeconds: 300,
      deliveryMode: "demo",
      demoOtp: otp
    };
  },

  async verifyOtp(payload = {}) {
    await simulateLatency();
    const raw = String(payload.contact || "").trim();
    const otp = String(payload.otp || "").trim();
    const contactKey = raw.includes("@")
      ? raw.toLowerCase()
      : raw.replace(/[\s\-()]/g, "");

    const db = readDbRaw();
    db.authChallenges = db.authChallenges || {};
    const ch = db.authChallenges[contactKey];
    const now = Date.now();

    if (!ch || now > ch.expiresAtMs || ch.attempts >= 5) {
      if (ch) {
        delete db.authChallenges[contactKey];
        writeDbRaw(db);
      }
      const err = new Error("Invalid or expired verification code.");
      err.status = 401;
      err.code = "UNAUTHORIZED";
      throw err;
    }

    if (!/^\d{6}$/.test(otp) || otp !== ch.otp) {
      ch.attempts += 1;
      if (ch.attempts >= 5) {
        delete db.authChallenges[contactKey];
      }
      writeDbRaw(db);
      const err = new Error("Invalid or expired verification code.");
      err.status = 401;
      err.code = "UNAUTHORIZED";
      throw err;
    }

    delete db.authChallenges[contactKey];
    const role = payload.role || ch.role || "volunteer";
    const name = (payload.name || ch.name || "Member").trim();
    const maskedContact = raw.includes("@")
      ? `${raw.slice(0, 2)}***${raw.slice(raw.indexOf("@"))}`
      : `${contactKey.slice(0, 3)}******${contactKey.slice(-4)}`;
    const userId = `usr-${uuid().slice(0, 8)}`;
    const token = `${uuid()}${uuid()}`.replace(/-/g, "");
    const expiresAt = now + 24 * 60 * 60 * 1000;

    appendAudit(db, "AUTH_LOGIN", name, `Signed in via 2-step OTP (${role}, ${maskedContact})`, userId);
    writeDbRaw(db);
    broadcastUpdate("auth_login");
    notifyListeners("auth_login");

    return {
      token,
      tokenType: "Bearer",
      expiresAt,
      user: {
        userId,
        role,
        name,
        maskedContact,
        area: payload.area || ch.area || "RS Puram, Coimbatore",
        vehicleType: payload.vehicleType || ch.vehicleType || "Car",
        shelterName: payload.shelterName || ch.shelterName || name
      }
    };
  },

  // ---- DEMO TOOLS ----
  async resetDemoData() {
    await simulateLatency();
    const fresh = buildSeedData();
    writeDbRaw(fresh);
    broadcastUpdate("demo_reset");
    notifyListeners("demo_reset");
    return clone(fresh);
  },

  async simulateNewDonation() {
    const names = ["Aarav", "Nithya", "Senthil", "Kavya"];
    const areas = ["RS Puram, Coimbatore", "Gandhipuram, Coimbatore", "Peelamedu, Coimbatore"];
    const name = names[Math.floor(Math.random() * names.length)];
    const loc = areas[Math.floor(Math.random() * areas.length)];
    const itemType = Math.random() > 0.4 ? "Blankets" : "Jackets";
    const quantity = [10, 15, 25, 30][Math.floor(Math.random() * 4)];
    return this.createDonation({ donorName: name, location: loc, itemType, quantity });
  },

  async simulateShelterEdit() {
    const db = readDbRaw();
    let targetBundle = db.bundles.find((b) => (b.status === "CLAIMED" || b.status === "PICKED_UP") && b.requestId);
    if (!targetBundle) {
      // Claim BND-301 for Ravi automatically so the demo simulation is never a no-op
      const avail = db.bundles.find((b) => b.status === "AVAILABLE" && b.requestId);
      if (avail) {
        avail.status = "CLAIMED";
        avail.volunteerName = "Ravi";
        avail.holdExpiresAt = Date.now() + getHoldDurationMs();
        avail.updatedAt = Date.now();
        writeDbRaw(db);
        targetBundle = avail;
      }
    }
    if (!targetBundle) {
      throw new Error("No active bundle linked to a request found.");
    }
    const req = db.requests.find((r) => r.requestId === targetBundle.requestId);
    const currentQty = Number(req.quantity || 40);
    const nextQty = currentQty > 25 ? currentQty - 15 : currentQty + 15;
    return this.updateRequest(req.requestId, { quantity: nextQty });
  },

  async simulateExpiredHold() {
    await simulateLatency();
    const db = readDbRaw();
    let claimed = db.bundles.find((b) => b.status === "CLAIMED");
    if (!claimed) {
      const avail = db.bundles.find((b) => b.status === "AVAILABLE");
      if (!avail) throw new Error("No bundle available to expire.");
      avail.status = "CLAIMED";
      avail.volunteerName = "Arjun";
      avail.holdExpiresAt = Date.now() - 2000;
      claimed = avail;
    } else {
      claimed.holdExpiresAt = Date.now() - 2000;
    }
    releaseExpiredHoldsInDb(db);
    writeDbRaw(db);
    broadcastUpdate("hold_expired");
    notifyListeners("hold_expired");
    return clone(claimed);
  }
};
