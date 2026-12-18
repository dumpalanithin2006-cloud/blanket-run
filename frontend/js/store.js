/**
 * Blanket Run — Tiny Reactive Store & Pub/Sub
 * Manages app state, user preferences, notifications, theme, and cross-tab live sync.
 */

import * as api from "./api.js";
import { getQueryParam, uuid } from "./utils.js";

const PREFS_KEY = "blanket_run_prefs_v2";
const VOLUNTEER_SESSION_KEY = "blanket_run_tab_volunteer_v2";

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (_err) {
    return {};
  }
}

function savePrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch (_err) {
    // Ignore storage quota errors
  }
}

function loadTabVolunteer() {
  const paramName = getQueryParam("volunteer");
  if (paramName && paramName.trim()) {
    const profile = {
      volunteerName: paramName.trim(),
      phone: "+91 98422 11041",
      area: "RS Puram, Coimbatore",
      vehicleType: "Car"
    };
    try {
      sessionStorage.setItem(VOLUNTEER_SESSION_KEY, JSON.stringify(profile));
    } catch (_err) {}
    return profile;
  }

  try {
    const raw = sessionStorage.getItem(VOLUNTEER_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_err) {
    return null;
  }
}

const initialPrefs = loadPrefs();

const state = {
  role: initialPrefs.role || "volunteer", // donor | shelter | volunteer | admin
  theme: initialPrefs.theme || "system", // light | dark | system
  reducedMotion: Boolean(initialPrefs.reducedMotion),
  sidebarCollapsed: Boolean(initialPrefs.sidebarCollapsed),
  onboardingSeen: Boolean(initialPrefs.onboardingSeen),
  language: initialPrefs.language || "en",
  donorName: initialPrefs.donorName || "Rahul",
  shelterName: initialPrefs.shelterName || "Anbu Shelter",
  volunteerProfile: loadTabVolunteer(),

  donations: [],
  requests: [],
  bundles: [],
  auditLog: [],
  stats: {
    blanketsDonated: 0,
    jacketsDonated: 0,
    totalDonated: 0,
    deliveriesDone: 0,
    claimedPickups: 0,
    openRequests: 0,
    pendingApprovals: 0,
    activeVolunteers: 5,
    collectionPoints: [],
    volunteers: []
  },

  notifications: [
    {
      id: "notif-welcome",
      title: "Coimbatore Winter Drive Live",
      body: "Anbu Shelter urgently needs 50 blankets. Ready for pickup at RS Puram.",
      type: "info",
      route: "#/volunteer",
      createdAt: Date.now() - 4 * 60 * 1000,
      read: false
    }
  ],

  online: isOnlineNow(),
  loading: true,
  syncError: null,
  lastSyncedAt: null
};

const warnedExpiringHolds = new Set();
const listeners = new Set();
let hasLoadedOnce = false;
let syncInFlight = null;
let pollTimer = null;

function isOnlineNow() {
  if (getQueryParam("offline") === "1") return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  return true;
}

function notify() {
  listeners.forEach((fn) => {
    try {
      fn(state);
    } catch (_err) {
      // Never break sibling subscribers
    }
  });
}

export function getState() {
  return state;
}

export function setState(partial) {
  Object.assign(state, partial);
  notify();
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function persistPrefs() {
  savePrefs({
    role: state.role,
    theme: state.theme,
    reducedMotion: state.reducedMotion,
    sidebarCollapsed: state.sidebarCollapsed,
    onboardingSeen: state.onboardingSeen,
    language: state.language,
    donorName: state.donorName,
    shelterName: state.shelterName
  });
}

export function applyTheme() {
  const prefersDark =
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  const resolved = state.theme === "system" ? (prefersDark ? "dark" : "light") : state.theme;
  document.documentElement.setAttribute("data-theme", resolved);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", resolved === "dark" ? "#08131E" : "#0F2A43");
  }

  document.documentElement.classList.toggle("reduced-motion", Boolean(state.reducedMotion));
}

export function setRole(role) {
  if (!["donor", "shelter", "volunteer", "admin"].includes(role)) return;
  state.role = role;
  persistPrefs();
  notify();
}

export function setTheme(theme) {
  if (!["light", "dark", "system"].includes(theme)) return;
  state.theme = theme;
  persistPrefs();
  applyTheme();
  notify();
}

export function toggleThemeQuick() {
  const current = document.documentElement.getAttribute("data-theme") || "light";
  setTheme(current === "dark" ? "light" : "dark");
}

export function setReducedMotion(enabled) {
  state.reducedMotion = Boolean(enabled);
  persistPrefs();
  applyTheme();
  notify();
}

export function setSidebarCollapsed(collapsed) {
  state.sidebarCollapsed = Boolean(collapsed);
  persistPrefs();
  notify();
}

export function setOnboardingSeen(seen = true) {
  state.onboardingSeen = Boolean(seen);
  persistPrefs();
  notify();
}

export function setDonorName(name) {
  if (name && name.trim()) {
    state.donorName = name.trim();
    persistPrefs();
    notify();
  }
}

export function setShelterName(name) {
  if (name && name.trim()) {
    state.shelterName = name.trim();
    persistPrefs();
    notify();
  }
}

export function setLanguage(lang) {
  state.language = lang || "en";
  persistPrefs();
  notify();
}

export function setVolunteerProfile(profile) {
  state.volunteerProfile = profile ? { ...profile } : null;
  try {
    if (profile) {
      sessionStorage.setItem(VOLUNTEER_SESSION_KEY, JSON.stringify(profile));
    } else {
      sessionStorage.removeItem(VOLUNTEER_SESSION_KEY);
    }
  } catch (_err) {}
  notify();
}

export function addNotification({ title, body, type = "info", route = "#/home" }) {
  const item = {
    id: uuid(),
    title,
    body,
    type,
    route,
    createdAt: Date.now(),
    read: false
  };
  state.notifications = [item, ...state.notifications].slice(0, 30);
  notify();
  return item;
}

export function markAllNotificationsRead() {
  state.notifications = state.notifications.map((n) => ({ ...n, read: true }));
  notify();
}

export function markNotificationRead(id) {
  state.notifications = state.notifications.map((n) => (n.id === id ? { ...n, read: true } : n));
  notify();
}

function detectDiffNotifications(prevBundles, nextBundles, prevRequests, nextRequests) {
  if (!hasLoadedOnce) return;
  const myVol = state.volunteerProfile?.volunteerName?.toLowerCase() || "";

  const prevBundleMap = new Map(prevBundles.map((b) => [b.bundleId, b]));
  for (const next of nextBundles) {
    const prev = prevBundleMap.get(next.bundleId);
    if (!prev) continue;

    if (prev.status === "AVAILABLE" && next.status === "CLAIMED") {
      const isMine = myVol && next.volunteerName?.toLowerCase() === myVol;
      if (!isMine) {
        addNotification({
          title: `${next.volunteerName} just claimed ${next.bundleId}`,
          body: `${next.quantity} ${next.itemType} for ${next.shelterName || "shelter"}`,
          type: "warning",
          route: "#/volunteer"
        });
      }
    } else if (prev.status === "CLAIMED" && next.status === "AVAILABLE") {
      addNotification({
        title: `Hold expired: ${next.bundleId}`,
        body: `Returned to Available at ${next.collectionPoint}`,
        type: "info",
        route: "#/volunteer"
      });
    } else if (!prev.needsReview && next.needsReview) {
      addNotification({
        title: `Request edited: ${next.shelterName || next.bundleId}`,
        body: `Quantity changed from ${next.previousQuantity ?? "?"} to ${next.newQuantity ?? next.quantity}. Review before delivery.`,
        type: "warning",
        route: "#/volunteer"
      });
    } else if (prev.status !== "DELIVERED" && next.status === "DELIVERED") {
      addNotification({
        title: `Delivery completed: ${next.bundleId}`,
        body: `${next.volunteerName || "Volunteer"} delivered ${next.quantity} ${next.itemType}`,
        type: "success",
        route: "#/admin"
      });
    }
  }

  const prevReqMap = new Map(prevRequests.map((r) => [r.requestId, r]));
  for (const nextR of nextRequests) {
    const prevR = prevReqMap.get(nextR.requestId);
    if (!prevR) continue;
    if (prevR.approvalStatus === "PENDING" && nextR.approvalStatus === "APPROVED") {
      addNotification({
        title: `Shelter approved: ${nextR.shelterName}`,
        body: `${nextR.quantity} ${nextR.itemType} (${nextR.urgency}) is now live for volunteers.`,
        type: "success",
        route: "#/shelter"
      });
    }
  }
}

export function checkTwoMinuteHoldWarnings() {
  const myVol = state.volunteerProfile?.volunteerName?.toLowerCase();
  if (!myVol) return;
  const now = Date.now();
  for (const b of state.bundles) {
    if (
      b.status === "CLAIMED" &&
      b.volunteerName?.toLowerCase() === myVol &&
      b.holdExpiresAt
    ) {
      const remaining = Number(b.holdExpiresAt) - now;
      const key = `${b.bundleId}:${b.holdExpiresAt}`;
      if (remaining > 0 && remaining <= 120 * 1000 && !warnedExpiringHolds.has(key)) {
        warnedExpiringHolds.add(key);
        addNotification({
          title: `Hold expiring soon (${b.bundleId})`,
          body: `Less than 2 minutes left to confirm pickup for ${b.shelterName || "shelter"}.`,
          type: "warning",
          route: "#/volunteer"
        });
      }
    }
  }
}

export async function syncAll({ silent = false } = {}) {
  if (syncInFlight) return syncInFlight;

  state.online = isOnlineNow();
  if (!silent && !hasLoadedOnce) {
    state.loading = true;
    notify();
  }

  syncInFlight = (async () => {
    try {
      const prevBundles = state.bundles;
      const prevRequests = state.requests;

      const [bundles, requests, donations, stats, auditLog] = await Promise.all([
        api.listBundles(),
        api.listRequests(),
        api.listDonations(),
        api.getStats(),
        api.getAuditLog()
      ]);

      state.bundles = bundles || [];
      state.requests = requests || [];
      state.donations = donations || [];
      state.stats = stats || state.stats;
      state.auditLog = auditLog || [];
      state.online = isOnlineNow();
      state.syncError = null;
      state.loading = false;
      state.lastSyncedAt = Date.now();

      detectDiffNotifications(prevBundles, state.bundles, prevRequests, state.requests);
      checkTwoMinuteHoldWarnings();
      hasLoadedOnce = true;
      notify();
    } catch (err) {
      state.loading = false;
      state.online = err.code === "NETWORK_ERROR" ? false : isOnlineNow();
      state.syncError = err.message || "Failed to sync data";
      notify();
    } finally {
      syncInFlight = null;
    }
  })();

  return syncInFlight;
}

export function startRealtimeSync() {
  applyTheme();

  if (window.matchMedia) {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", () => {
      if (state.theme === "system") applyTheme();
    });
  }

  window.addEventListener("online", () => {
    state.online = isOnlineNow();
    notify();
    syncAll({ silent: true });
  });

  window.addEventListener("offline", () => {
    state.online = false;
    notify();
  });

  api.subscribeToUpdates(() => {
    syncAll({ silent: true });
  });

  if (!pollTimer) {
    pollTimer = setInterval(() => {
      const released = api.checkExpiredHolds();
      if (released || state.online) {
        syncAll({ silent: true });
      }
      checkTwoMinuteHoldWarnings();
    }, 3000);
  }

  return syncAll();
}
