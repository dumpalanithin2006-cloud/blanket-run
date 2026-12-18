/**
 * Blanket Run — Animated Inline SVG Charts
 * Line chart, Bar chart, Donut chart, and KPI Sparklines.
 */

import { escapeHtml } from "./utils.js";

function attachTooltip(box, tooltipEl) {
  box.addEventListener("mousemove", (e) => {
    const target = e.target.closest("[data-tip]");
    if (!target) {
      tooltipEl.style.opacity = "0";
      return;
    }
    const rect = box.getBoundingClientRect();
    tooltipEl.textContent = target.dataset.tip;
    tooltipEl.style.opacity = "1";
    tooltipEl.style.left = `${Math.min(rect.width - 140, Math.max(8, e.clientX - rect.left + 10))}px`;
    tooltipEl.style.top = `${Math.max(8, e.clientY - rect.top - 34)}px`;
  });
  box.addEventListener("mouseleave", () => {
    tooltipEl.style.opacity = "0";
  });
}

export function renderSparkline(container, values = [], color = "#3B82C4") {
  if (!container) return;
  const pts = values.length ? values : [4, 7, 6, 10, 12, 15];
  const w = 120;
  const h = 36;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const coords = pts.map((v, i) => {
    const x = (i / Math.max(1, pts.length - 1)) * (w - 8) + 4;
    const y = h - 6 - ((v - min) / span) * (h - 12);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  container.innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" fill="none" aria-hidden="true">
      <polyline points="${coords.join(" ")}" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" pathLength="100" stroke-dasharray="100" stroke-dashoffset="0"/>
    </svg>
  `;
}

export function renderLineChart(container, series = []) {
  if (!container) return;
  const data = series.length ? series : [{ label: "Today", value: 0 }];
  const w = 480;
  const h = 210;
  const padL = 36;
  const padR = 16;
  const padT = 16;
  const padB = 34;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const maxVal = Math.max(10, ...data.map((d) => d.value));

  const points = data.map((d, i) => {
    const x = padL + (i / Math.max(1, data.length - 1)) * innerW;
    const y = padT + innerH - (d.value / maxVal) * innerH;
    return { ...d, x, y };
  });

  const linePath = points.map((p, idx) => `${idx === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${points[points.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L${points[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;

  const gridLines = [0, 0.5, 1]
    .map((ratio) => {
      const y = padT + innerH - ratio * innerH;
      const val = Math.round(maxVal * ratio);
      return `
        <line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="var(--border-subtle)" stroke-dasharray="4 4"/>
        <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="10" fill="var(--text-muted)">${val}</text>
      `;
    })
    .join("");

  container.innerHTML = `
    <div class="chart-box">
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="210" role="img" aria-label="Donations over time line chart">
        <defs>
          <linearGradient id="brLineGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#3B82C4" stop-opacity="0.34"/>
            <stop offset="100%" stop-color="#3B82C4" stop-opacity="0.02"/>
          </linearGradient>
        </defs>
        ${gridLines}
        <path d="${areaPath}" fill="url(#brLineGrad)"/>
        <path d="${linePath}" fill="none" stroke="#3B82C4" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        ${points
          .map(
            (p) => `
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5" fill="#FFFFFF" stroke="#3B82C4" stroke-width="2.5" data-tip="${escapeHtml(p.label)}: ${p.value} items"/>
          <text x="${p.x.toFixed(1)}" y="${h - 10}" text-anchor="middle" font-size="10" fill="var(--text-muted)">${escapeHtml(p.label)}</text>
        `
          )
          .join("")}
      </svg>
      <div class="chart-tooltip"></div>
    </div>
  `;

  attachTooltip(container.querySelector(".chart-box"), container.querySelector(".chart-tooltip"));
}

export function renderBarChart(container, bars = []) {
  if (!container) return;
  const data = bars.length ? bars : [{ label: "None", value: 0, color: "#3B82C4" }];
  const w = 440;
  const h = 210;
  const padL = 32;
  const padB = 34;
  const padT = 16;
  const innerH = h - padT - padB;
  const maxVal = Math.max(4, ...data.map((d) => d.value));
  const slotW = (w - padL - 16) / data.length;
  const barW = Math.min(44, slotW * 0.56);

  container.innerHTML = `
    <div class="chart-box">
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="210" role="img" aria-label="Pickups by status bar chart">
        ${data
          .map((d, i) => {
            const barH = Math.max(4, (d.value / maxVal) * innerH);
            const x = padL + i * slotW + (slotW - barW) / 2;
            const y = padT + innerH - barH;
            return `
              <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" rx="8" fill="${d.color || "#3B82C4"}" data-tip="${escapeHtml(d.label)}: ${d.value}"/>
              <text x="${(x + barW / 2).toFixed(1)}" y="${y - 6}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--text-primary)">${d.value}</text>
              <text x="${(x + barW / 2).toFixed(1)}" y="${h - 10}" text-anchor="middle" font-size="10" fill="var(--text-muted)">${escapeHtml(d.label)}</text>
            `;
          })
          .join("")}
      </svg>
      <div class="chart-tooltip"></div>
    </div>
  `;

  attachTooltip(container.querySelector(".chart-box"), container.querySelector(".chart-tooltip"));
}

export function renderDonutChart(container, segments = [], centerLabel = "Items") {
  if (!container) return;
  const total = segments.reduce((s, seg) => s + Number(seg.value || 0), 0);
  const r = 64;
  const c = 2 * Math.PI * r;
  let offset = 0;

  const arcs = segments
    .map((seg) => {
      const val = Number(seg.value || 0);
      const frac = total > 0 ? val / total : 0;
      const len = frac * c;
      const arc = `
        <circle cx="90" cy="90" r="${r}" fill="none" stroke="${seg.color}" stroke-width="22"
          stroke-dasharray="${len.toFixed(2)} ${(c - len).toFixed(2)}"
          stroke-dashoffset="${(-offset).toFixed(2)}"
          transform="rotate(-90 90 90)"
          data-tip="${escapeHtml(seg.label)}: ${val}"/>
      `;
      offset += len;
      return arc;
    })
    .join("");

  container.innerHTML = `
    <div class="chart-box flex flex-wrap items-center justify-center gap-5" style="min-height:190px;">
      <svg viewBox="0 0 180 180" width="170" height="170" role="img" aria-label="Items distribution donut chart">
        <circle cx="90" cy="90" r="${r}" fill="none" stroke="var(--bg-surface-2)" stroke-width="22"/>
        ${arcs}
        <text x="90" y="86" text-anchor="middle" font-size="22" font-weight="800" fill="var(--text-primary)">${total}</text>
        <text x="90" y="105" text-anchor="middle" font-size="11" fill="var(--text-muted)">${escapeHtml(centerLabel)}</text>
      </svg>
      <div class="flex-col gap-2">
        ${segments
          .map(
            (seg) => `
          <div class="flex items-center gap-2 text-sm">
            <span class="legend-dot" style="background:${seg.color};"></span>
            <span class="text-secondary">${escapeHtml(seg.label)}</span>
            <strong class="tabular-nums">${seg.value}</strong>
          </div>
        `
          )
          .join("")}
      </div>
      <div class="chart-tooltip"></div>
    </div>
  `;

  attachTooltip(container.querySelector(".chart-box"), container.querySelector(".chart-tooltip"));
}
