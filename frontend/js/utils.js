/**
 * Blanket Run — Shared Utilities
 * Formatting, sanitization, UUID generation, debounce, CSV export, and match scoring.
 */

const HTML_ESCAPE_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
};

export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

export function uuid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function debounce(fn, wait = 250) {
  let timer = null;
  return function debounced(...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), wait);
  };
}

export function formatNumber(n) {
  const num = Number(n) || 0;
  return new Intl.NumberFormat("en-IN").format(num);
}

export function formatRelativeTime(epochMs) {
  if (!epochMs) return "just now";
  const diffSec = Math.max(0, Math.floor((Date.now() - Number(epochMs)) / 1000));
  if (diffSec < 10) return "just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function formatDateTime(epochMs) {
  if (!epochMs) return "—";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(new Date(Number(epochMs)));
  } catch (_err) {
    return String(epochMs);
  }
}

export function formatCountdown(remainingMs) {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function isStale(updatedAt, thresholdMinutes = 60) {
  if (!updatedAt) return false;
  return Date.now() - Number(updatedAt) > thresholdMinutes * 60 * 1000;
}

export function getInitials(name) {
  const parts = String(name || "BR").trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const VEHICLE_LIMITS = {
  Bike: 10,
  Car: 30,
  Van: Infinity
};

/**
 * Computes a 0-100 match score and human-readable reason for a volunteer & bundle.
 */
export function scoreBundleForVolunteer(bundle, request, volunteerProfile) {
  const vehicle = (volunteerProfile && volunteerProfile.vehicleType) || "Car";
  const maxQty = VEHICLE_LIMITS[vehicle] ?? 30;
  const qty = Number(bundle.quantity) || 0;
  const fitsVehicle = qty <= maxQty;

  const urgency = (request && request.urgency) || bundle.urgency || "MEDIUM";
  const urgencyWeight = urgency === "URGENT" ? 42 : urgency === "MEDIUM" ? 26 : 14;

  const dist = Number(bundle.distanceKm) || 3;
  const distanceScore = Math.max(0, 32 - dist * 4.5);

  let capacityScore = 0;
  if (fitsVehicle) {
    const utilization = Number.isFinite(maxQty) ? qty / maxQty : 0.85;
    capacityScore = 16 + Math.round(utilization * 10);
  } else {
    capacityScore = 4;
  }

  const rawScore = Math.round(Math.min(99, Math.max(25, urgencyWeight + distanceScore + capacityScore)));
  const shelterLabel = (request && request.shelterName) || bundle.shelterName || "Local Shelter";
  const fitNote = fitsVehicle
    ? `${vehicle} fit`
    : `exceeds ${vehicle} max (${maxQty})`;

  const reason = `Best match for you: ${qty} ${bundle.itemType.toLowerCase()} to ${shelterLabel}, ${dist.toFixed(1)} km away, ${urgency} (${fitNote})`;

  return {
    score: rawScore,
    fitsVehicle,
    maxQty,
    reason
  };
}

export function animateCountUp(el, target, duration = 650) {
  if (!el) return;
  const end = Number(target) || 0;
  const reduced =
    document.documentElement.classList.contains("reduced-motion") ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (reduced || duration <= 0) {
    el.textContent = formatNumber(end);
    return;
  }

  const start = Number(el.dataset.prevCount || 0);
  el.dataset.prevCount = String(end);
  if (start === end) {
    el.textContent = formatNumber(end);
    return;
  }

  const startTime = performance.now();
  function tick(now) {
    const progress = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = Math.round(start + (end - start) * eased);
    el.textContent = formatNumber(current);
    if (progress < 1) {
      requestAnimationFrame(tick);
    }
  }
  requestAnimationFrame(tick);
}

export function toCsv(headers, rows) {
  const escapeCell = (val) => {
    const s = val === null || val === undefined ? "" : String(val);
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [headers.map(escapeCell).join(",")];
  for (const row of rows) {
    lines.push(row.map(escapeCell).join(","));
  }
  return lines.join("\r\n");
}

export function downloadCsv(filename, csvText) {
  const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function getQueryParam(name) {
  try {
    return new URLSearchParams(window.location.search).get(name);
  } catch (_err) {
    return null;
  }
}
