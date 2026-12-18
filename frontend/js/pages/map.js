/**
 * Blanket Run — Interactive City Map Page (#/map)
 * Hand-drawn Coimbatore SVG map with layer toggles, Stock Heat View, zoom & pan,
 * keyboard-accessible markers, and detail bottom sheets.
 */

import * as store from "../store.js";
import { navigate } from "../router.js";
import { icons } from "../icons.js";
import { renderCityMapSvg, getStockLevelColor } from "../map.js";
import { openSheet } from "../ui.js";
import { escapeHtml, formatRelativeTime, isStale } from "../utils.js";

export function mount(container) {
  const layers = {
    hubs: true,
    shelters: true,
    routes: true,
    heat: false
  };

  const transform = {
    x: 0,
    y: 0,
    scale: 1
  };

  let dragging = false;
  let movedDistance = 0;
  let dragStart = { x: 0, y: 0 };
  let originStart = { x: 0, y: 0 };

  function clampTransform() {
    transform.scale = Math.min(2.6, Math.max(0.75, transform.scale));
    transform.x = Math.min(340, Math.max(-340, transform.x));
    transform.y = Math.min(260, Math.max(-260, transform.y));
  }

  function applyCameraInPlace() {
    const cam = container.querySelector(".map-camera");
    if (cam) {
      cam.setAttribute("transform", `translate(${transform.x}, ${transform.y}) scale(${transform.scale})`);
    }
  }

  function openMarkerSheet(type, id) {
    const state = store.getState();
    if (type === "hub") {
      const cp = (state.stats.collectionPoints || []).find((c) => c.id === id);
      if (!cp) return;
      const stale = isStale(cp.updatedAt, 60);
      const stock = getStockLevelColor(cp.totalItems || 0);
      const hubBundles = (state.bundles || []).filter((b) => b.collectionPoint === cp.name);

      const dlg = openSheet({
        title: cp.name,
        content: `
          <div class="flex-col gap-4">
            <div class="flex flex-wrap items-center gap-2">
              <span class="badge" style="background:${stock.fill};color:#FFFFFF;">${stock.label} Stock (${cp.totalItems || 0} items)</span>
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
          <button type="button" class="btn btn-primary" data-go-vol>Claim from this hub</button>
        `
      });
      dlg.element.querySelector("[data-sheet-close]")?.addEventListener("click", () => dlg.close());
      dlg.element.querySelector("[data-go-vol]")?.addEventListener("click", () => {
        dlg.close();
        navigate("volunteer");
      });
    } else if (type === "shelter") {
      const req = (state.requests || []).find((r) => r.requestId === id);
      if (!req) return;
      const stale = isStale(req.updatedAt, 60);
      const remaining = Math.max(0, Number(req.quantity) - Number(req.fulfilledQuantity || 0));

      const dlg = openSheet({
        title: req.shelterName,
        content: `
          <div class="flex-col gap-4">
            <div class="flex flex-wrap items-center gap-2">
              <span class="badge ${req.urgency === "URGENT" ? "badge-danger" : req.urgency === "MEDIUM" ? "badge-warning" : "badge-neutral"}">${escapeHtml(req.urgency)}</span>
              <span class="badge badge-frost">${escapeHtml(req.status)}</span>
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

  function render() {
    const state = store.getState();
    container.innerHTML = `
      <div class="flex-col gap-4">
        <div class="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 class="heading-lg">Coimbatore Winter Logistics Map</h2>
            <p class="text-sm text-secondary">Drag to pan, scroll or tap +/- to zoom, and select any hub or shelter marker.</p>
          </div>
          <button type="button" class="chip ${layers.heat ? "is-active" : ""}" data-toggle-layer="heat" aria-pressed="${layers.heat}">
            ${icons.layers(16)}
            <span>Stock heat view</span>
          </button>
        </div>

        <div class="map-stage" data-map-stage>
          ${renderCityMapSvg({
            collectionPoints: state.stats.collectionPoints || [],
            requests: state.requests || [],
            bundles: state.bundles || [],
            layers,
            transform
          })}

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
            <span class="flex items-center gap-1"><span class="legend-dot" style="background:#16A34A;"></span> Plenty (&ge;25)</span>
            <span class="flex items-center gap-1"><span class="legend-dot" style="background:#F59E0B;"></span> Low (10–24)</span>
            <span class="flex items-center gap-1"><span class="legend-dot" style="background:#DC2626;"></span> Critical / Urgent</span>
            <span class="flex items-center gap-1"><span class="legend-dot" style="background:#F97316;"></span> Active route</span>
          </div>

          <!-- Zoom Controls -->
          <div class="map-zoom-dock">
            <button type="button" class="btn btn-secondary btn-icon" data-map-zoom="in" aria-label="Zoom in">${icons.plus()}</button>
            <button type="button" class="btn btn-secondary btn-icon" data-map-zoom="out" aria-label="Zoom out">${icons.minus()}</button>
            <button type="button" class="btn btn-secondary btn-icon" data-map-zoom="reset" aria-label="Reset map view">${icons.refresh(16)}</button>
          </div>
        </div>
      </div>
    `;
  }

  function onClick(e) {
    const toggleBtn = e.target.closest("[data-toggle-layer]");
    if (toggleBtn) {
      const key = toggleBtn.dataset.toggleLayer;
      layers[key] = !layers[key];
      render();
      return;
    }

    const zoomBtn = e.target.closest("[data-map-zoom]");
    if (zoomBtn) {
      const act = zoomBtn.dataset.mapZoom;
      if (act === "in") transform.scale += 0.25;
      else if (act === "out") transform.scale -= 0.25;
      else {
        transform.x = 0;
        transform.y = 0;
        transform.scale = 1;
      }
      clampTransform();
      applyCameraInPlace();
      return;
    }

    if (movedDistance > 6) return;
    const marker = e.target.closest("[data-marker-id]");
    if (marker) {
      openMarkerSheet(marker.dataset.markerType, marker.dataset.markerId);
    }
  }

  function onKeyDown(e) {
    if (e.key === "Enter" || e.key === " ") {
      const marker = e.target.closest("[data-marker-id]");
      if (marker) {
        e.preventDefault();
        openMarkerSheet(marker.dataset.markerType, marker.dataset.markerId);
      }
    }
  }

  function onPointerDown(e) {
    if (e.target.closest("button")) return;
    const stage = e.target.closest("[data-map-stage]");
    if (!stage) return;
    dragging = true;
    movedDistance = 0;
    dragStart = { x: e.clientX, y: e.clientY };
    originStart = { x: transform.x, y: transform.y };
  }

  function onPointerMove(e) {
    if (!dragging) return;
    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;
    movedDistance = Math.hypot(dx, dy);
    transform.x = originStart.x + dx;
    transform.y = originStart.y + dy;
    clampTransform();
    applyCameraInPlace();
  }

  function onPointerUp() {
    dragging = false;
  }

  function onWheel(e) {
    const stage = e.target.closest("[data-map-stage]");
    if (!stage) return;
    e.preventDefault();
    transform.scale += e.deltaY < 0 ? 0.14 : -0.14;
    clampTransform();
    applyCameraInPlace();
  }

  container.addEventListener("click", onClick);
  container.addEventListener("keydown", onKeyDown);
  container.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  container.addEventListener("wheel", onWheel, { passive: false });

  const unsub = store.subscribe(render);
  render();

  return () => {
    container.removeEventListener("click", onClick);
    container.removeEventListener("keydown", onKeyDown);
    container.removeEventListener("pointerdown", onPointerDown);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    container.removeEventListener("wheel", onWheel);
    unsub();
  };
}
