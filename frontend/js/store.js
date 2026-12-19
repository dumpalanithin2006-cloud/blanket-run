/**
 * Blanket Run — Tiny Reactive Store & Pub/Sub
 * Manages app state, user preferences, notifications, theme, and cross-tab live sync.
 */

import * as api from "./api.js";
import { getQueryParam, uuid } from "./utils.js";

const PREFS_KEY = "blanket_run_prefs_v2";
const VOLUNTEER_SESSION_KEY = "blanket_run_tab_volunteer_v2";
const AUTH_SESSION_KEY = "blanket_run_auth_v1";

function loadAuthSession() {
  const paramName = getQueryParam("volunteer");
  if (paramName && paramName.trim()) {
    const clean = paramName.trim();
    const session = {
      userId: `usr-${clean.toLowerCase().replace(/\s+/g, "-")}`,
      role: "volunteer",
      name: clean,
      phone: "+91 98422 11041",
      area: "RS Puram, Coimbatore",
      vehicleType: "Car",
      signedInAt: Date.now()
    };
    try {
      sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
    } catch (_err) {}
    return session;
  }

  try {
    const tabRaw = sessionStorage.getItem(AUTH_SESSION_KEY);
    if (tabRaw) return JSON.parse(tabRaw);
    const raw = localStorage.getItem(AUTH_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_err) {
    return null;
  }
}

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
const initialAuth = loadAuthSession();

const state = {
  authSession: initialAuth,
  role: initialAuth?.role || initialPrefs.role || "volunteer", // donor | shelter | volunteer | admin
  theme: initialPrefs.theme || "system", // light | dark | system
  reducedMotion: Boolean(initialPrefs.reducedMotion),
  sidebarCollapsed: Boolean(initialPrefs.sidebarCollapsed),
  onboardingSeen: Boolean(initialPrefs.onboardingSeen),
  language: initialPrefs.language || "en",
  donorName: (initialAuth?.role === "donor" && initialAuth.name) || initialPrefs.donorName || "Rahul",
  shelterName: (initialAuth?.role === "shelter" && (initialAuth.shelterName || initialAuth.name)) || initialPrefs.shelterName || "Anbu Shelter",
  volunteerProfile:
    loadTabVolunteer() ||
    (initialAuth?.role === "volunteer"
      ? {
          volunteerName: initialAuth.name,
          phone: initialAuth.phone || "+91 98422 11041",
          area: initialAuth.area || "RS Puram, Coimbatore",
          vehicleType: initialAuth.vehicleType || "Car"
        }
      : null),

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
  lastSyncedAt: null,

  userLocation: {
    status: "idle", // idle | requesting | granted | denied | error
    lat: null,
    lng: null,
    accuracy: null,
    label: "",
    error: null,
    updatedAt: null
  }
};

const warnedExpiringHolds = new Set();
const listeners = new Set();
let hasLoadedOnce = false;
let syncInFlight = null;
let resyncQueued = false;
let pollTimer = null;
let consecutiveSyncFailures = 0;
let lastSyncedSnapshotSig = "";

function computeSnapshotSig({ bundles, requests, donations, stats, auditLog, online, loading, syncError }) {
  try {
    return JSON.stringify([bundles, requests, donations, stats, auditLog, online, loading, syncError]);
  } catch (_err) {
    return String(Date.now());
  }
}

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

let pendingRoute = "home";

export function setPendingRoute(route) {
  if (route && route !== "login") {
    pendingRoute = route;
  }
}

export function consumePendingRoute() {
  const next = pendingRoute || "home";
  pendingRoute = "home";
  return next;
}

export function isAuthenticated() {
  return Boolean(state.authSession);
}

export function loginUser({
  userId = "",
  role = "volunteer",
  name = "Ravi",
  phone = "",
  email = "",
  maskedContact = "",
  area = "RS Puram, Coimbatore",
  vehicleType = "Car",
  shelterName = "",
  token = "",
  tokenExpiresAt = 0
} = {}) {
  const validRole = ["donor", "shelter", "volunteer", "admin"].includes(role) ? role : "volunteer";
  const cleanName = (name || "").trim() || (validRole === "shelter" ? "Anbu Shelter" : "Ravi");
  const session = {
    userId: userId || uuid(),
    role: validRole,
    name: cleanName,
    phone: (phone || "").trim(),
    email: (email || "").trim(),
    maskedContact: maskedContact || "",
    area: (area || "").trim() || "RS Puram, Coimbatore",
    vehicleType: vehicleType || "Car",
    shelterName: (shelterName || cleanName).trim(),
    token: token || "",
    tokenExpiresAt: Number(tokenExpiresAt || 0),
    signedInAt: Date.now()
  };

  state.authSession = session;
  state.role = validRole;
  state.onboardingSeen = true;

  if (validRole === "volunteer") {
    const profile = {
      volunteerName: cleanName,
      phone: session.phone || "+91 98422 11041",
      area: session.area,
      vehicleType: session.vehicleType
    };
    state.volunteerProfile = profile;
    try {
      sessionStorage.setItem(VOLUNTEER_SESSION_KEY, JSON.stringify(profile));
    } catch (_err) {}
  } else if (validRole === "donor") {
    state.donorName = cleanName;
  } else if (validRole === "shelter") {
    state.shelterName = session.shelterName;
  }

  try {
    localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
    sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
  } catch (_err) {}

  persistPrefs();
  notify();
  syncAll({ silent: true });
  return session;
}

export function logoutUser() {
  state.authSession = null;
  state.volunteerProfile = null;
  try {
    localStorage.removeItem(AUTH_SESSION_KEY);
    sessionStorage.removeItem(AUTH_SESSION_KEY);
    sessionStorage.removeItem(VOLUNTEER_SESSION_KEY);
  } catch (_err) {}
  // Strip ?volunteer= query param so refreshing after logout doesn't silently re-authenticate
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has("volunteer")) {
      url.searchParams.delete("volunteer");
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    }
  } catch (_err) {}
  notify();
}

export function setRole(role) {
  if (!["donor", "shelter", "volunteer", "admin"].includes(role)) return;
  state.role = role;
  if (state.authSession) {
    state.authSession = { ...state.authSession, role };
    try {
      localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(state.authSession));
      sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(state.authSession));
    } catch (_err) {}
  }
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
  if (syncInFlight) {
    resyncQueued = true;
    return syncInFlight;
  }

  const browserOnline = isOnlineNow();
  if (!browserOnline) {
    state.online = false;
  }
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

      consecutiveSyncFailures = 0;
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

      const nextSig = computeSnapshotSig(state);
      if (nextSig !== lastSyncedSnapshotSig) {
        lastSyncedSnapshotSig = nextSig;
        notify();
      }
    } catch (err) {
      state.loading = false;
      if (!isOnlineNow()) {
        state.online = false;
      } else if (err.code === "NETWORK_ERROR") {
        consecutiveSyncFailures += 1;
        state.online = consecutiveSyncFailures < 2;
      } else {
        state.online = isOnlineNow();
      }
      state.syncError = err.message || "Failed to sync data";

      const nextSig = computeSnapshotSig(state);
      if (nextSig !== lastSyncedSnapshotSig) {
        lastSyncedSnapshotSig = nextSig;
        notify();
      }
    } finally {
      syncInFlight = null;
      if (resyncQueued) {
        resyncQueued = false;
        setTimeout(() => syncAll({ silent: true }), 0);
      }
    }
  })();

  return syncInFlight;
}

export function startRealtimeSync() {
  api.registerContextProviders({
    getGeo: () => state.userLocation,
    getVolunteerName: () => state.volunteerProfile?.volunteerName || "Ravi",
    getAuthToken: () => state.authSession?.token || ""
  });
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
    const intervalMs = api.isMockMode() ? 3000 : 6000;
    pollTimer = setInterval(() => {
      if (!state.authSession) return;
      const released = api.checkExpiredHolds();
      if (released || isOnlineNow()) {
        syncAll({ silent: true });
      }
      checkTwoMinuteHoldWarnings();
    }, intervalMs);
  }

  // If the user already granted location permission earlier, load their live coordinates right away
  if (typeof navigator !== "undefined" && navigator.permissions && navigator.permissions.query) {
    navigator.permissions
      .query({ name: "geolocation" })
      .then((perm) => {
        if (perm.state === "granted") {
          requestUserLocation();
        }
      })
      .catch(() => {});
  }

  return state.authSession ? syncAll() : Promise.resolve();
}

async function reverseGeocodeArea(lat, lng) {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`,
      { headers: { Accept: "application/json" } }
    );
    if (!res.ok) return "";
    const data = await res.json();
    const addr = data?.address || {};
    const area =
      addr.suburb ||
      addr.neighbourhood ||
      addr.city_district ||
      addr.town ||
      addr.village ||
      "";
    const city = addr.city || addr.state_district || addr.state || "";
    if (area && city && area !== city) return `${area}, ${city}`;
    return area || city || "";
  } catch (_err) {
    return "";
  }
}

export function requestUserLocation() {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    state.userLocation = {
      ...state.userLocation,
      status: "error",
      error: "Geolocation is not supported by your browser."
    };
    notify();
    return Promise.resolve(state.userLocation);
  }

  state.userLocation = {
    ...state.userLocation,
    status: "requesting",
    error: null
  };
  notify();

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracy = Math.round(pos.coords.accuracy || 50);

        state.userLocation = {
          status: "granted",
          lat,
          lng,
          accuracy,
          label: "Your current area",
          error: null,
          updatedAt: Date.now()
        };
        notify();
        syncAll({ silent: true });

        if (state.volunteerProfile?.volunteerName) {
          api.updateVolunteerLocation({
            volunteerName: state.volunteerProfile.volunteerName,
            lat,
            lng
          }).catch(() => {});
        }

        const areaName = await reverseGeocodeArea(lat, lng);
        if (areaName && state.userLocation.status === "granted") {
          state.userLocation = {
            ...state.userLocation,
            label: areaName
          };
          notify();
        }
        resolve(state.userLocation);
      },
      (err) => {
        const denied = err && err.code === 1;
        state.userLocation = {
          ...state.userLocation,
          status: denied ? "denied" : "error",
          error: denied
            ? "Location access was blocked. Allow location permission in your browser to see the map near you."
            : "Could not read your GPS location right now. Please try again."
        };
        notify();
        resolve(state.userLocation);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000
      }
    );
  });
}
