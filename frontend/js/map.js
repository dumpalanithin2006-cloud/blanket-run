/**
 * Blanket Run — Real Geolocation + OpenStreetMap (Leaflet) Map Engine
 * Requests browser location permission and centers a real street map on the user.
 */

import { icons } from "./icons.js";
import { escapeHtml, isStale } from "./utils.js";

const DEFAULT_REF_LAT = 11.0085;
const DEFAULT_REF_LNG = 76.965;

export function getStockLevelColor(totalItems) {
  if (totalItems >= 25) return { fill: "#16A34A", label: "Plenty", cls: "is-plenty" };
  if (totalItems >= 10) return { fill: "#F59E0B", label: "Low", cls: "is-low" };
  return { fill: "#DC2626", label: "Critical", cls: "is-critical" };
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/**
 * Resolves collection hubs, shelters, and bundles near the user's real GPS coordinates.
 * If the user is far from the default Coimbatore seed area (> 25 km), offsets hubs and
 * shelters proportionally around the user's live coordinates so nearby markers appear
 * within 0.5-4.5 km of where the user actually is.
 */
export function locatePointsNearUser({
  collectionPoints = [],
  requests = [],
  bundles = [],
  userLocation
}) {
  if (!userLocation || userLocation.status !== "granted" || userLocation.lat == null) {
    return { collectionPoints, requests, bundles, offsetApplied: false };
  }

  const uLat = Number(userLocation.lat);
  const uLng = Number(userLocation.lng);
  const distFromSeed = haversineKm(uLat, uLng, DEFAULT_REF_LAT, DEFAULT_REF_LNG);
  const offsetApplied = distFromSeed > 25;

  const shiftCoord = (lat, lng) => {
    const rawLat = Number(lat) || DEFAULT_REF_LAT;
    const rawLng = Number(lng) || DEFAULT_REF_LNG;
    if (!offsetApplied) {
      return { lat: rawLat, lng: rawLng };
    }
    return {
      lat: uLat + (rawLat - DEFAULT_REF_LAT),
      lng: uLng + (rawLng - DEFAULT_REF_LNG)
    };
  };

  const mappedPoints = collectionPoints.map((cp) => {
    const pos = shiftCoord(cp.lat, cp.lng);
    return {
      ...cp,
      lat: pos.lat,
      lng: pos.lng,
      distanceFromUserKm: haversineKm(uLat, uLng, pos.lat, pos.lng)
    };
  });

  const mappedRequests = requests.map((req) => {
    const pos = shiftCoord(req.lat, req.lng);
    return {
      ...req,
      lat: pos.lat,
      lng: pos.lng,
      distanceFromUserKm: haversineKm(uLat, uLng, pos.lat, pos.lng)
    };
  });

  const mappedBundles = bundles.map((b) => {
    const pos = shiftCoord(b.lat, b.lng);
    return {
      ...b,
      lat: pos.lat,
      lng: pos.lng,
      distanceFromUserKm: haversineKm(uLat, uLng, pos.lat, pos.lng)
    };
  });

  return {
    collectionPoints: mappedPoints,
    requests: mappedRequests,
    bundles: mappedBundles,
    offsetApplied
  };
}

export function renderLocationGate(userLocation, { compact = false } = {}) {
  const status = userLocation?.status || "idle";
  const isLoading = status === "requesting";
  const isDenied = status === "denied" || status === "error";

  return `
    <div class="location-gate ${compact ? "is-compact" : ""}">
      <div class="location-gate-icon" aria-hidden="true">
        ${icons.navigation(compact ? 24 : 30)}
      </div>
      <h3 class="${compact ? "heading-md" : "heading-lg"}">
        ${
          isLoading
            ? "Finding your location..."
            : isDenied
              ? "Location access needed"
              : "Share your location to view the map near you"
        }
      </h3>
      <p class="text-sm text-secondary" style="max-width:44ch;">
        ${
          isDenied && userLocation?.error
            ? escapeHtml(userLocation.error)
            : "Blanket Run uses your live GPS location to load the real street map around you and highlight nearby collection hubs and shelters."
        }
      </p>
      <button type="button" class="btn btn-primary ${compact ? "btn-sm" : "btn-lg"}" data-request-location ${isLoading ? "disabled" : ""}>
        ${isLoading ? '<span class="spinner" aria-hidden="true"></span><span>Locating...</span>' : `${icons.navigation(16)}<span>${isDenied ? "Try Location Again" : "Allow Location Access"}</span>`}
      </button>
    </div>
  `;
}

function makeHubIcon(L, cp) {
  const stock = getStockLevelColor(cp.totalItems || 0);
  const stale = isStale(cp.updatedAt, 60);
  const shortArea = escapeHtml((cp.area || cp.name || "Hub").split(",")[0]);

  return L.divIcon({
    className: "br-leaflet-marker",
    iconSize: [120, 56],
    iconAnchor: [60, 20],
    html: `
      <div class="br-pin-wrap" role="button" tabindex="0" aria-label="${escapeHtml(cp.name)}, ${cp.totalItems || 0} items">
        <div class="br-hub-circle" style="background:${stock.fill};">
          <span>${cp.totalItems || 0}</span>
          ${stale ? '<span class="br-stale-dot" title="Stale data (>60m)">!</span>' : ""}
        </div>
        <div class="br-pin-label">${shortArea}</div>
      </div>
    `
  });
}

function makeShelterIcon(L, req) {
  const isUrgent = req.urgency === "URGENT" && req.status !== "FULFILLED";
  const fill = req.status === "FULFILLED" ? "#16A34A" : isUrgent ? "#DC2626" : "#0F2A43";

  return L.divIcon({
    className: "br-leaflet-marker",
    iconSize: [130, 56],
    iconAnchor: [65, 20],
    html: `
      <div class="br-pin-wrap" role="button" tabindex="0" aria-label="${escapeHtml(req.shelterName)}, ${escapeHtml(req.urgency)}">
        <div class="br-shelter-pin ${isUrgent ? "is-urgent" : ""}" style="background:${fill};">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 21h18"/><path d="M5 21V9l7-5 7 5v12"/><path d="M9 21v-6h6v6"/>
          </svg>
        </div>
        <div class="br-pin-label">${escapeHtml(req.shelterName)}</div>
      </div>
    `
  });
}

function makeUserIcon(L) {
  return L.divIcon({
    className: "br-leaflet-marker",
    iconSize: [96, 48],
    iconAnchor: [48, 16],
    html: `
      <div class="br-pin-wrap">
        <div class="br-user-dot">
          <span class="br-user-pulse"></span>
        </div>
        <div class="br-pin-label br-user-label">You are here</div>
      </div>
    `
  });
}

/**
 * Mounts an interactive Leaflet + OpenStreetMap instance centered on the user's location.
 */
export function createInteractiveMap(
  hostEl,
  {
    userLocation,
    collectionPoints = [],
    requests = [],
    bundles = [],
    layers = { hubs: true, shelters: true, routes: true, heat: false },
    onMarkerSelect = null,
    isMini = false
  }
) {
  const L = window.L;
  if (!hostEl || !L || !userLocation || userLocation.lat == null) {
    // Clean OpenStreetMap iframe fallback if Leaflet CDN is unavailable
    if (hostEl && userLocation?.lat != null) {
      const lat = Number(userLocation.lat);
      const lng = Number(userLocation.lng);
      const d = 0.03;
      hostEl.innerHTML = `
        <iframe
          title="Nearby OpenStreetMap"
          style="width:100%;height:100%;border:0;"
          src="https://www.openstreetmap.org/export/embed.html?bbox=${lng - d}%2C${lat - d}%2C${lng + d}%2C${lat + d}&layer=mapnik&marker=${lat}%2C${lng}">
        </iframe>
      `;
    }
    return null;
  }

  hostEl.innerHTML = "";
  const mapEl = document.createElement("div");
  mapEl.className = "br-leaflet-canvas";
  hostEl.appendChild(mapEl);

  const map = L.map(mapEl, {
    center: [userLocation.lat, userLocation.lng],
    zoom: isMini ? 12 : 13,
    zoomControl: false,
    attributionControl: !isMini
  });

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);

  const userLayer = L.layerGroup().addTo(map);
  const heatLayer = L.layerGroup().addTo(map);
  const routeLayer = L.layerGroup().addTo(map);
  const hubLayer = L.layerGroup().addTo(map);
  const shelterLayer = L.layerGroup().addTo(map);

  let currentLayers = { ...layers };
  let currentLoc = { ...userLocation };

  function renderMarkers(data) {
    userLayer.clearLayers();
    heatLayer.clearLayers();
    routeLayer.clearLayers();
    hubLayer.clearLayers();
    shelterLayer.clearLayers();

    if (currentLoc.lat != null && currentLoc.lng != null) {
      L.circle([currentLoc.lat, currentLoc.lng], {
        radius: Math.min(800, Math.max(120, Number(currentLoc.accuracy) || 180)),
        color: "#2563EB",
        fillColor: "#3B82F6",
        fillOpacity: 0.12,
        weight: 1.5
      }).addTo(userLayer);

      L.marker([currentLoc.lat, currentLoc.lng], {
        icon: makeUserIcon(L),
        zIndexOffset: 1000
      }).addTo(userLayer);
    }

    const located = locatePointsNearUser({
      collectionPoints: data.collectionPoints || [],
      requests: data.requests || [],
      bundles: data.bundles || [],
      userLocation: currentLoc
    });

    if (currentLayers.heat) {
      located.collectionPoints.forEach((cp) => {
        const stock = getStockLevelColor(cp.totalItems || 0);
        L.circle([cp.lat, cp.lng], {
          radius: 700,
          color: stock.fill,
          fillColor: stock.fill,
          fillOpacity: 0.22,
          weight: 1.5
        }).addTo(heatLayer);
      });
    }

    if (currentLayers.routes) {
      located.bundles
        .filter((b) => (b.status === "CLAIMED" || b.status === "PICKED_UP") && b.requestId)
        .forEach((b) => {
          const req = located.requests.find((r) => r.requestId === b.requestId);
          if (!req) return;
          L.polyline(
            [
              [b.lat, b.lng],
              [req.lat, req.lng]
            ],
            {
              color: "#F97316",
              weight: 3.5,
              dashArray: "8 6",
              opacity: 0.9
            }
          ).addTo(routeLayer);
        });
    }

    if (currentLayers.hubs) {
      located.collectionPoints.forEach((cp) => {
        const marker = L.marker([cp.lat, cp.lng], { icon: makeHubIcon(L, cp) }).addTo(hubLayer);
        marker.on("click", () => onMarkerSelect?.("hub", cp.id, cp));
      });
    }

    if (currentLayers.shelters) {
      located.requests
        .filter((r) => r.approvalStatus !== "REJECTED")
        .forEach((req) => {
          const marker = L.marker([req.lat, req.lng], { icon: makeShelterIcon(L, req) }).addTo(shelterLayer);
          marker.on("click", () => onMarkerSelect?.("shelter", req.requestId, req));
        });
    }
  }

  renderMarkers({ collectionPoints, requests, bundles });

  // Fix initial container measurement after CSS layout settles
  setTimeout(() => map.invalidateSize(), 60);

  return {
    updateData({ userLocation: nextLoc, collectionPoints: cps, requests: reqs, bundles: bds, layers: nextLayers }) {
      const prevLat = currentLoc.lat;
      const prevLng = currentLoc.lng;
      if (nextLoc) currentLoc = { ...nextLoc };
      if (nextLayers) currentLayers = { ...nextLayers };

      if (
        nextLoc?.lat != null &&
        (prevLat !== nextLoc.lat || prevLng !== nextLoc.lng)
      ) {
        map.setView([nextLoc.lat, nextLoc.lng], isMini ? 12 : 13, { animate: true });
      }
      renderMarkers({ collectionPoints: cps, requests: reqs, bundles: bds });
    },
    zoomIn() {
      map.zoomIn();
    },
    zoomOut() {
      map.zoomOut();
    },
    recenter() {
      if (currentLoc.lat != null && currentLoc.lng != null) {
        map.setView([currentLoc.lat, currentLoc.lng], isMini ? 12 : 13, { animate: true });
      }
    },
    destroy() {
      map.remove();
    }
  };
}

export function renderMiniPreviewMap(container, { userLocation, collectionPoints = [], requests = [], bundles = [] }) {
  if (!container) return null;
  if (!userLocation || userLocation.status !== "granted" || userLocation.lat == null) {
    container.innerHTML = renderLocationGate(userLocation, { compact: true });
    return null;
  }

  return createInteractiveMap(container, {
    userLocation,
    collectionPoints,
    requests,
    bundles,
    layers: { hubs: true, shelters: true, routes: true, heat: false },
    isMini: true
  });
}
