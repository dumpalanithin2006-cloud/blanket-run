/**
 * Blanket Run — Interactive Nearby Map Page (#/map)
 * Requests live location access, renders a real OpenStreetMap (Leaflet) centered on the user,
 * supports layer toggles, Stock Heat View, zoom/recenter, and marker detail sheets.
 */

import * as store from "../store.js";
import { navigate } from "../router.js";
import { icons } from "../icons.js";
import {
  createInteractiveMap,
  getStockLevelColor,
  locatePointsNearUser,
  renderLocationGate
} from "../map.js";
import { openSheet } from "../ui.js";
import { escapeHtml, formatRelativeTime, isStale } from "../utils.js";

export function mount(container) {
  const layers = {
    hubs: true,
    shelters: true,
    routes: true,
    heat: false
  };

  let mapController = null;
  let lastMapStatus = null;

  function openMarkerSheet(type, id, resolvedItem) {
    const state = store.getState();
    const uLoc = state.userLocation;
    const located = locatePointsNearUser({
      collectionPoints: state.stats.collectionPoints || [],
      requests: state.requests || [],
      bundles: state.bundles || [],
      userLocation: uLoc
    });

    if (type === "hub") {
      const cp =
        resolvedItem ||
        located.collectionPoints.find((c) => c.id === id);
      if (!cp) return;
      const stale = isStale(cp.updatedAt, 60);
      const stock = getStockLevelColor(cp.totalItems || 0);
      const hubBundles = (state.bundles || []).filter((b) => b.collectionPoint === cp.name);
      const distText =
        typeof cp.distanceFromUserKm === "number"
          ? `${cp.distanceFromUserKm.toFixed(1)} km from you`
          : "";
      const mapsUrl =
        uLoc?.lat != null
          ? `https://www.google.com/maps/dir/?api=1&origin=${uLoc.lat},${uLoc.lng}&destination=${cp.lat},${cp.lng}`
          : `https://www.google.com/maps/search/?api=1&query=${cp.lat},${cp.lng}`;

      const dlg = openSheet({
        title: cp.name,
        content: `
          <div class="flex-col gap-4">
            <div class="flex flex-wrap items-center gap-2">
              <span class="badge" style="background:${stock.fill};color:#FFFFFF;">${stock.label} Stock (${cp.totalItems || 0} items)</span>
              ${distText ? `<span class="badge badge-frost">${escapeHtml(distText)}</span>` : ""}
              ${stale ? `<span class="badge badge-warning">Stale data (&gt;60m)</span>` : `<span class="badge badge-success">Fresh</span>`}
            </div>
            <div class="text-sm text-secondary">
              ${escapeHtml(cp.area)} • Last updated ${formatRelativeTime(cp.updatedAt)}
            </div>
            <div>
              <div class="text-xs text-muted mb-2" style="font-weight:700;">BUNDLES AT THIS HUB (${hubBundles.length})</div>
              <div class="flex-col gap-2">
                ${
                  hubBundles.length
                    ? hubBundles
                        .map(
                          (b) => `
                    <div class="flex items-center justify-between p-2" style="padding:10px 12px;border-radius:12px;background:var(--bg-surface-2);">
                      <span><strong>${b.quantity} ${escapeHtml(b.itemType)}</strong> (${escapeHtml(b.bundleId)})</span>
                      <span class="badge badge-neutral">${escapeHtml(b.status)}</span>
                    </div>
                  `
                        )
                        .join("")
                    : `<div class="text-sm text-muted">No active bundles currently at this hub.</div>`
                }
              </div>
            </div>
          </div>
        `,
        footer: `
          <button type="button" class="btn btn-secondary" data-sheet-close>Close</button>
          <a href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">${icons.navigation(16)}<span>Directions</span></a>
          <button type="button" class="btn btn-primary" data-go-vol>Claim from this hub</button>
        `
      });
      dlg.element.querySelector("[data-sheet-close]")?.addEventListener("click", () => dlg.close());
      dlg.element.querySelector("[data-go-vol]")?.addEventListener("click", () => {
        dlg.close();
        navigate("volunteer");
      });
    } else if (type === "shelter") {
      const req =
        resolvedItem ||
        located.requests.find((r) => r.requestId === id);
      if (!req) return;
      const stale = isStale(req.updatedAt, 60);
      const remaining = Math.max(0, Number(req.quantity) - Number(req.fulfilledQuantity || 0));
      const distText =
        typeof req.distanceFromUserKm === "number"
          ? `${req.distanceFromUserKm.toFixed(1)} km from you`
          : "";
      const mapsUrl =
        uLoc?.lat != null
          ? `https://www.google.com/maps/dir/?api=1&origin=${uLoc.lat},${uLoc.lng}&destination=${req.lat},${req.lng}`
          : `https://www.google.com/maps/search/?api=1&query=${req.lat},${req.lng}`;

      const dlg = openSheet({
        title: req.shelterName,
        content: `
          <div class="flex-col gap-4">
            <div class="flex flex-wrap items-center gap-2">
              <span class="badge ${req.urgency === "URGENT" ? "badge-danger" : req.urgency === "MEDIUM" ? "badge-warning" : "badge-neutral"}">${escapeHtml(req.urgency)}</span>
              <span class="badge badge-frost">${escapeHtml(req.status)}</span>
              ${distText ? `<span class="badge badge-neutral">${escapeHtml(distText)}</span>` : ""}
              ${stale ? `<span class="badge badge-warning">Stale (&gt;60m)</span>` : ""}
            </div>
            <div class="text-sm text-secondary">
              ${escapeHtml(req.location)} • Updated ${formatRelativeTime(req.updatedAt)}
            </div>
            <div class="card" style="background:var(--bg-surface-2);">
              <div class="flex justify-between text-sm">
                <span>Requested</span>
                <strong>${req.quantity} ${escapeHtml(req.itemType)}</strong>
              </div>
              <div class="flex justify-between text-sm mt-2">
                <span>Covered so far</span>
                <strong>${req.fulfilledQuantity || 0} (${remaining} still needed)</strong>
              </div>
            </div>
          </div>
        `,
        footer: `
          <button type="button" class="btn btn-secondary" data-sheet-close>Close</button>
          <a href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary">${icons.navigation(16)}<span>Directions</span></a>
          <button type="button" class="btn btn-warm" data-go-shelter>Manage request</button>
        `
      });
      dlg.element.querySelector("[data-sheet-close]")?.addEventListener("click", () => dlg.close());
      dlg.element.querySelector("[data-go-shelter]")?.addEventListener("click", () => {
        dlg.close();
        navigate("shelter");
      });
    }
  }

  function destroyMap() {
    if (mapController) {
      mapController.destroy();
      mapController = null;
    }
  }

  function render() {
    const state = store.getState();
    const uLoc = state.userLocation;
    const isGranted = uLoc?.status === "granted" && uLoc.lat != null;
    const areaSubtitle = isGranted
      ? `Showing live street map near ${uLoc.label || "your location"} (${uLoc.lat.toFixed(4)}, ${uLoc.lng.toFixed(4)}).`
      : "Grant location access to view real streets, nearby collection hubs, and urgent shelters around you.";

    // If map is already mounted and still granted, update markers & header text without recreating Leaflet instance
    if (mapController && isGranted && lastMapStatus === "granted") {
      const subEl = container.querySelector("[data-map-subtitle]");
      if (subEl) subEl.textContent = areaSubtitle;

      container.querySelectorAll("[data-toggle-layer]").forEach((btn) => {
        const key = btn.dataset.toggleLayer;
        btn.classList.toggle("is-active", Boolean(layers[key]));
        btn.setAttribute("aria-pressed", String(Boolean(layers[key])));
      });

      mapController.updateData({
        userLocation: uLoc,
        collectionPoints: state.stats.collectionPoints || [],
        requests: state.requests || [],
        bundles: state.bundles || [],
        layers
      });
      return;
    }

    destroyMap();
    lastMapStatus = uLoc?.status || "idle";

    container.innerHTML = `
      <div class="flex-col gap-4">
        <div class="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 class="heading-lg">Nearby Winter Relief Map</h2>
            <p class="text-sm text-secondary" data-map-subtitle>${escapeHtml(areaSubtitle)}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="chip" data-request-location>
              ${icons.navigation(16)}
              <span>${isGranted ? "Update my location" : "Use my location"}</span>
            </button>
            <button type="button" class="chip ${layers.heat ? "is-active" : ""}" data-toggle-layer="heat" aria-pressed="${layers.heat}" ${!isGranted ? "disabled" : ""}>
              ${icons.layers(16)}
              <span>Stock heat view</span>
            </button>
          </div>
        </div>

        <div class="map-stage" data-map-stage>
          <div data-map-canvas style="width:100%;height:100%;">
            ${!isGranted ? renderLocationGate(uLoc) : ""}
          </div>

          ${
            isGranted
              ? `
            <!-- Layer Toggles -->
            <div class="map-controls-top">
              <div class="flex flex-wrap gap-2">
                <button type="button" class="chip ${layers.hubs ? "is-active" : ""}" data-toggle-layer="hubs" aria-pressed="${layers.hubs}">Collection points</button>
                <button type="button" class="chip ${layers.shelters ? "is-active" : ""}" data-toggle-layer="shelters" aria-pressed="${layers.shelters}">Shelters</button>
                <button type="button" class="chip ${layers.routes ? "is-active" : ""}" data-toggle-layer="routes" aria-pressed="${layers.routes}">Active routes</button>
              </div>
            </div>

            <!-- Legend -->
            <div class="glass-panel map-legend" aria-label="Map legend">
              <span class="flex items-center gap-1"><span class="legend-dot" style="background:#2563EB;"></span> You</span>
              <span class="flex items-center gap-1"><span class="legend-dot" style="background:#16A34A;"></span> Plenty (&ge;25)</span>
              <span class="flex items-center gap-1"><span class="legend-dot" style="background:#F59E0B;"></span> Low (10–24)</span>
              <span class="flex items-center gap-1"><span class="legend-dot" style="background:#DC2626;"></span> Urgent</span>
              <span class="flex items-center gap-1"><span class="legend-dot" style="background:#F97316;"></span> Route</span>
            </div>

            <!-- Zoom & Re-center Controls -->
            <div class="map-zoom-dock">
              <button type="button" class="btn btn-secondary btn-icon" data-map-zoom="in" aria-label="Zoom in">${icons.plus()}</button>
              <button type="button" class="btn btn-secondary btn-icon" data-map-zoom="out" aria-label="Zoom out">${icons.minus()}</button>
              <button type="button" class="btn btn-secondary btn-icon" data-map-zoom="reset" aria-label="Center on my location">${icons.navigation(16)}</button>
            </div>
          `
              : ""
          }
        </div>
      </div>
    `;

    if (isGranted) {
      const canvasEl = container.querySelector("[data-map-canvas]");
      mapController = createInteractiveMap(canvasEl, {
        userLocation: uLoc,
        collectionPoints: state.stats.collectionPoints || [],
        requests: state.requests || [],
        bundles: state.bundles || [],
        layers,
        onMarkerSelect: openMarkerSheet
      });
    }
  }

  function onClick(e) {
    if (e.target.closest("[data-request-location]")) {
      store.requestUserLocation();
      return;
    }

    const toggleBtn = e.target.closest("[data-toggle-layer]");
    if (toggleBtn) {
      const key = toggleBtn.dataset.toggleLayer;
      layers[key] = !layers[key];
      render();
      return;
    }

    const zoomBtn = e.target.closest("[data-map-zoom]");
    if (zoomBtn && mapController) {
      const act = zoomBtn.dataset.mapZoom;
      if (act === "in") mapController.zoomIn();
      else if (act === "out") mapController.zoomOut();
      else mapController.recenter();
    }
  }

  let lastMapSig = "";

  function computeMapSig(state) {
    const uLoc = state.userLocation || {};
    return JSON.stringify([
      uLoc.status,
      uLoc.lat,
      uLoc.lng,
      uLoc.label,
      uLoc.error,
      layers,
      (state.stats?.collectionPoints || []).map((c) => [c.id, c.totalItems, c.updatedAt]),
      (state.requests || []).map((r) => [r.requestId, r.status, r.quantity, r.fulfilledQuantity, r.urgency]),
      (state.bundles || []).map((b) => [b.bundleId, b.status, b.quantity])
    ]);
  }

  container.addEventListener("click", onClick);
  const unsub = store.subscribe((state) => {
    if (!state.authSession) return;
    const nextSig = computeMapSig(state);
    if (nextSig !== lastMapSig) {
      lastMapSig = nextSig;
      render();
    }
  });
  lastMapSig = computeMapSig(store.getState());
  render();

  return () => {
    container.removeEventListener("click", onClick);
    unsub();
    destroyMap();
  };
}
