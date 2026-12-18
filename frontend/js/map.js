/**
 * Blanket Run — Hand-Drawn Stylised SVG City Map (Coimbatore)
 * Zero external map tiles. Supports layers, stock heat zones, routes, zoom & pan.
 */

import { escapeHtml, isStale } from "./utils.js";

const LAT_MIN = 10.960;
const LAT_MAX = 11.042;
const LNG_MIN = 76.932;
const LNG_MAX = 77.036;
const MAP_W = 1000;
const MAP_H = 660;

export function projectCoord(lat, lng) {
  const safeLat = Math.min(LAT_MAX, Math.max(LAT_MIN, Number(lat) || 11.0085));
  const safeLng = Math.min(LNG_MAX, Math.max(LNG_MIN, Number(lng) || 76.965));
  const x = 80 + ((safeLng - LNG_MIN) / (LNG_MAX - LNG_MIN)) * (MAP_W - 160);
  const y = MAP_H - 70 - ((safeLat - LAT_MIN) / (LAT_MAX - LAT_MIN)) * (MAP_H - 140);
  return { x, y };
}

export function getStockLevelColor(totalItems) {
  if (totalItems >= 25) return { fill: "#16A34A", label: "Plenty", cls: "is-plenty" };
  if (totalItems >= 10) return { fill: "#F59E0B", label: "Low", cls: "is-low" };
  return { fill: "#DC2626", label: "Critical", cls: "is-critical" };
}

function buildCityBaseSvg({ showHeat = false, heatZones = [] }) {
  const heatPolygons = showHeat
    ? heatZones
        .map(
          (z) => `
      <ellipse cx="${z.cx}" cy="${z.cy}" rx="120" ry="86" fill="${z.color}" opacity="0.18"/>
      <text x="${z.cx}" y="${z.cy + 62}" text-anchor="middle" font-size="11" font-weight="700" fill="${z.color}">${escapeHtml(z.label)} (${z.items})</text>
    `
        )
        .join("")
    : "";

  return `
    <!-- Background tint -->
    <rect x="0" y="0" width="${MAP_W}" height="${MAP_H}" fill="var(--bg-surface-2)"/>

    <!-- Subtle grid -->
    <g stroke="var(--border-subtle)" stroke-width="1">
      <line x1="200" y1="0" x2="200" y2="${MAP_H}"/>
      <line x1="400" y1="0" x2="400" y2="${MAP_H}"/>
      <line x1="600" y1="0" x2="600" y2="${MAP_H}"/>
      <line x1="800" y1="0" x2="800" y2="${MAP_H}"/>
      <line x1="0" y1="165" x2="${MAP_W}" y2="165"/>
      <line x1="0" y1="330" x2="${MAP_W}" y2="330"/>
      <line x1="0" y1="495" x2="${MAP_W}" y2="495"/>
    </g>

    <!-- Parks & Lakes -->
    <ellipse cx="330" cy="485" rx="68" ry="26" fill="rgba(59, 130, 196, 0.22)" stroke="rgba(59,130,196,0.4)" stroke-width="1.5"/>
    <text x="330" y="489" text-anchor="middle" font-size="10" fill="var(--brand-frost)" font-weight="600">Ukkadam Lake</text>

    <ellipse cx="775" cy="410" rx="54" ry="24" fill="rgba(59, 130, 196, 0.2)" stroke="rgba(59,130,196,0.35)" stroke-width="1.5"/>
    <text x="775" y="414" text-anchor="middle" font-size="10" fill="var(--brand-frost)" font-weight="600">Singanallur Tank</text>

    <rect x="445" y="340" width="94" height="58" rx="18" fill="rgba(22, 163, 74, 0.14)" stroke="rgba(22,163,74,0.3)" stroke-width="1.5"/>
    <text x="492" y="373" text-anchor="middle" font-size="10" fill="#16A34A" font-weight="700">Race Course</text>

    <rect x="375" y="210" width="76" height="44" rx="14" fill="rgba(22, 163, 74, 0.12)"/>
    <text x="413" y="236" text-anchor="middle" font-size="10" fill="#16A34A" font-weight="600">VOC Park</text>

    <!-- Noyyal River -->
    <path d="M 30 515 Q 240 440 460 510 T 970 465" fill="none" stroke="rgba(59, 130, 196, 0.35)" stroke-width="16" stroke-linecap="round"/>

    <!-- Major Arterial Roads -->
    <g fill="none" stroke="var(--border-default)" stroke-linecap="round">
      <!-- Avinashi Rd -->
      <path d="M 320 275 Q 560 250 930 165" stroke-width="8"/>
      <!-- Mettupalayam Rd -->
      <path d="M 225 65 L 340 450 L 315 620" stroke-width="7"/>
      <!-- Trichy Rd -->
      <path d="M 355 310 Q 590 365 925 385" stroke-width="7"/>
      <!-- Crosscut & DB Rd -->
      <path d="M 135 280 L 490 250" stroke-width="5"/>
      <path d="M 260 155 L 620 175" stroke-width="4.5"/>
    </g>

    <text x="640" y="215" font-size="11" fill="var(--text-muted)" font-weight="600" transform="rotate(-11 640 215)">Avinashi Road</text>
    <text x="620" y="346" font-size="11" fill="var(--text-muted)" font-weight="600" transform="rotate(6 620 346)">Trichy Road</text>

    <!-- Neighborhood Labels -->
    <g font-size="11" font-weight="700" fill="var(--text-muted)" opacity="0.8">
      <text x="155" y="135">SAIBABA COLONY</text>
      <text x="175" y="295">RS PURAM</text>
      <text x="395" y="160">GANDHIPURAM</text>
      <text x="680" y="140">PEELAMEDU</text>
      <text x="740" y="330">SINGANALLUR</text>
      <text x="235" y="575">KUNIYAMUTHUR</text>
    </g>

    ${heatPolygons}
  `;
}

export function renderCityMapSvg({
  collectionPoints = [],
  requests = [],
  bundles = [],
  layers = { hubs: true, shelters: true, routes: true, heat: false },
  transform = { x: 0, y: 0, scale: 1 }
}) {
  const heatZones = collectionPoints.map((cp) => {
    const p = projectCoord(cp.lat, cp.lng);
    const level = getStockLevelColor(cp.totalItems || 0);
    return {
      cx: p.x,
      cy: p.y,
      color: level.fill,
      label: cp.area.split(",")[0],
      items: cp.totalItems || 0
    };
  });

  const routeLines = layers.routes
    ? bundles
        .filter((b) => (b.status === "CLAIMED" || b.status === "PICKED_UP") && b.requestId)
        .map((b) => {
          const req = requests.find((r) => r.requestId === b.requestId);
          if (!req) return "";
          const from = projectCoord(b.lat, b.lng);
          const to = projectCoord(req.lat, req.lng);
          const midX = (from.x + to.x) / 2;
          const midY = (from.y + to.y) / 2 - 28;
          return `
            <g>
              <path d="M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}"
                fill="none" stroke="#F97316" stroke-width="3.5" class="route-dash" stroke-linecap="round"/>
              <circle cx="${midX.toFixed(1)}" cy="${(midY + 12).toFixed(1)}" r="10" fill="#F97316"/>
              <text x="${midX.toFixed(1)}" y="${(midY + 16).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="800" fill="#FFFFFF">${b.quantity}</text>
            </g>
          `;
        })
        .join("")
    : "";

  const hubMarkers = layers.hubs
    ? collectionPoints
        .map((cp) => {
          const { x, y } = projectCoord(cp.lat, cp.lng);
          const stock = getStockLevelColor(cp.totalItems || 0);
          const stale = isStale(cp.updatedAt, 60);
          return `
            <g class="map-marker" transform="translate(${x.toFixed(1)}, ${y.toFixed(1)})" tabindex="0" role="button"
               data-marker-type="hub" data-marker-id="${escapeHtml(cp.id)}"
               aria-label="${escapeHtml(cp.name)}, ${cp.totalItems || 0} items available${stale ? ", stale data" : ""}">
              <circle class="marker-focus" r="22" fill="transparent"/>
              <circle r="16" fill="${stock.fill}" stroke="#FFFFFF" stroke-width="3"/>
              <text y="4" text-anchor="middle" font-size="11" font-weight="800" fill="#FFFFFF">${cp.totalItems || 0}</text>
              ${stale ? `<circle cx="14" cy="-14" r="7" fill="#F59E0B" stroke="#FFFFFF" stroke-width="2"/><text x="14" y="-11" text-anchor="middle" font-size="9" font-weight="800" fill="#FFFFFF">!</text>` : ""}
              <rect x="-56" y="21" width="112" height="19" rx="9" fill="var(--bg-elevated)" stroke="var(--border-default)"/>
              <text y="34" text-anchor="middle" font-size="10" font-weight="700" fill="var(--text-primary)">${escapeHtml(cp.area.split(",")[0])}</text>
            </g>
          `;
        })
        .join("")
    : "";

  const shelterMarkers = layers.shelters
    ? requests
        .filter((r) => r.approvalStatus !== "REJECTED")
        .map((req) => {
          const { x, y } = projectCoord(req.lat, req.lng);
          const isUrgent = req.urgency === "URGENT" && req.status !== "FULFILLED";
          const fill = req.status === "FULFILLED" ? "#16A34A" : isUrgent ? "#DC2626" : "#0F2A43";
          return `
            <g class="map-marker" transform="translate(${x.toFixed(1)}, ${y.toFixed(1)})" tabindex="0" role="button"
               data-marker-type="shelter" data-marker-id="${escapeHtml(req.requestId)}"
               aria-label="${escapeHtml(req.shelterName)}, ${req.urgency} ${req.itemType} request">
              <circle class="marker-focus" r="22" fill="transparent"/>
              ${isUrgent ? `<circle r="18" fill="none" stroke="#DC2626" stroke-width="2.5" class="pulse-ring"/>` : ""}
              <path d="M -14 4 L 0 -13 L 14 4 L 11 4 L 11 14 L -11 14 L -11 4 Z" fill="${fill}" stroke="#FFFFFF" stroke-width="2.5" stroke-linejoin="round"/>
              <rect x="-46" y="18" width="92" height="18" rx="9" fill="var(--bg-elevated)" stroke="var(--border-default)"/>
              <text y="30" text-anchor="middle" font-size="9.5" font-weight="700" fill="var(--text-primary)">${escapeHtml(req.shelterName)}</text>
            </g>
          `;
        })
        .join("")
    : "";

  return `
    <svg class="map-svg" viewBox="0 0 ${MAP_W} ${MAP_H}" role="img" aria-label="Interactive Coimbatore collection points and shelter map">
      <g class="map-camera" transform="translate(${transform.x}, ${transform.y}) scale(${transform.scale})">
        ${buildCityBaseSvg({ showHeat: layers.heat, heatZones })}
        ${routeLines}
        ${hubMarkers}
        ${shelterMarkers}
      </g>
    </svg>
  `;
}

export function renderMiniPreviewMap(container, { collectionPoints = [], requests = [], bundles = [] }) {
  if (!container) return;
  container.innerHTML = renderCityMapSvg({
    collectionPoints,
    requests,
    bundles,
    layers: { hubs: true, shelters: true, routes: true, heat: false },
    transform: { x: 0, y: 0, scale: 1 }
  });
}
