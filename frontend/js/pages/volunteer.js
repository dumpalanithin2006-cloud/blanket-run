/**
 * Blanket Run — Volunteer Page (#/volunteer)
 * Phone-first hero view: onboarding sheet, Best Match scoring, atomic claim race UX,
 * live 15-min countdown ring, 2-minute expiry banner, Needs Review diff panel,
 * Google Maps route navigation, offline idempotent retry (max 5), and stats history.
 */

import * as api from "../api.js";
import * as store from "../store.js";
import { icons, illustrations } from "../icons.js";
import { toast, openSheet, emptyState, skeletonCards, setupPullToRefresh } from "../ui.js";
import {
  escapeHtml,
  formatCountdown,
  formatRelativeTime,
  scoreBundleForVolunteer,
  uuid
} from "../utils.js";

const QUICK_VOLUNTEERS = [
  { volunteerName: "Ravi", phone: "+91 98422 11041", area: "RS Puram, Coimbatore", vehicleType: "Car" },
  { volunteerName: "Arjun", phone: "+91 98422 22089", area: "Gandhipuram, Coimbatore", vehicleType: "Car" },
  { volunteerName: "Divya", phone: "+91 98422 33112", area: "Peelamedu, Coimbatore", vehicleType: "Bike" },
  { volunteerName: "Karthik", phone: "+91 98422 44210", area: "Race Course, Coimbatore", vehicleType: "Van" }
];

function urgencyBadge(urgency) {
  if (urgency === "URGENT") return `<span class="badge badge-danger">URGENT</span>`;
  if (urgency === "MEDIUM") return `<span class="badge badge-warning">MEDIUM</span>`;
  return `<span class="badge badge-neutral">LOW</span>`;
}

export function mount(container) {
  let destroyed = false;
  let activeTab = "available"; // available | route | history
  const claimingIds = new Set();
  const reconnectingState = new Map(); // bundleId -> { token, attempt, timerId }
  const conflictNotices = new Map(); // bundleId -> claimedByName
  const actionBusyIds = new Set();
  let onboardingOpen = false;
  let tickTimer = null;
  let lastHoldTotalMs = 15 * 60 * 1000;

  function openVolunteerProfileSheet({ forced = false } = {}) {
    if (onboardingOpen) return;
    onboardingOpen = true;

    const current = store.getState().volunteerProfile || {
      volunteerName: "Ravi",
      phone: "+91 98422 11041",
      area: "RS Puram, Coimbatore",
      vehicleType: "Car"
    };

    let draft = { ...current };
    const contentEl = document.createElement("div");
    contentEl.className = "flex-col gap-4";

    function renderSheetBody() {
      contentEl.innerHTML = `
        <div>
          <div class="text-xs text-muted mb-2" style="font-weight:700;">QUICK SWITCH VOLUNTEER (PER TAB)</div>
          <div class="flex flex-wrap gap-2">
            ${QUICK_VOLUNTEERS.map(
              (v) => `<button type="button" class="chip ${draft.volunteerName === v.volunteerName ? "is-active" : ""}" data-quick-vol="${escapeHtml(v.volunteerName)}">${escapeHtml(v.volunteerName)} (${v.vehicleType})</button>`
            ).join("")}
          </div>
        </div>

        <div class="field">
          <div class="float-field">
            <input id="vol-name-in" type="text" class="float-input" placeholder=" " value="${escapeHtml(draft.volunteerName)}">
            <label for="vol-name-in" class="float-label">Volunteer Name</label>
          </div>
          <div class="field-error" data-vol-err></div>
        </div>

        <div class="grid-2">
          <div class="field">
            <div class="float-field">
              <input id="vol-phone-in" type="tel" class="float-input" placeholder=" " value="${escapeHtml(draft.phone)}">
              <label for="vol-phone-in" class="float-label">Phone</label>
            </div>
          </div>
          <div class="field">
            <div class="float-field">
              <input id="vol-area-in" type="text" class="float-input" placeholder=" " value="${escapeHtml(draft.area)}">
              <label for="vol-area-in" class="float-label">Base Area</label>
            </div>
          </div>
        </div>

        <div class="field">
          <span class="heading-sm">Vehicle Capacity</span>
          <div class="vehicle-grid mt-2">
            ${[
              { type: "Bike", cap: "Max 10", ill: illustrations.bike() },
              { type: "Car", cap: "Max 30", ill: illustrations.car() },
              { type: "Van", cap: "Unlimited", ill: illustrations.van() }
            ]
              .map(
                (veh) => `
              <button type="button" class="vehicle-card ${draft.vehicleType === veh.type ? "is-selected" : ""}" data-pick-veh="${veh.type}">
                ${veh.ill}
                <strong class="text-sm">${veh.type}</strong>
                <span class="text-xs text-muted">${veh.cap}</span>
              </button>
            `
              )
              .join("")}
          </div>
        </div>
      `;
    }

    renderSheetBody();

    const dlg = openSheet({
      title: forced ? "Welcome, Volunteer!" : "Switch Volunteer Profile",
      content: contentEl,
      footer: `
        ${forced ? "<span></span>" : `<button type="button" class="btn btn-secondary" data-vol-cancel>Cancel</button>`}
        <button type="button" class="btn btn-primary btn-lg" data-vol-save>Start Volunteering</button>
      `,
      onClose: () => {
        onboardingOpen = false;
        if (!store.getState().volunteerProfile) {
          store.setVolunteerProfile(draft);
        }
      }
    });

    contentEl.addEventListener("click", (e) => {
      const quick = e.target.closest("[data-quick-vol]");
      if (quick) {
        const preset = QUICK_VOLUNTEERS.find((v) => v.volunteerName === quick.dataset.quickVol);
        if (preset) {
          draft = { ...preset };
          renderSheetBody();
        }
        return;
      }
      const veh = e.target.closest("[data-pick-veh]");
      if (veh) {
        draft.vehicleType = veh.dataset.pickVeh;
        renderSheetBody();
      }
    });

    contentEl.addEventListener("input", (e) => {
      if (e.target.id === "vol-name-in") draft.volunteerName = e.target.value;
      if (e.target.id === "vol-phone-in") draft.phone = e.target.value;
      if (e.target.id === "vol-area-in") draft.area = e.target.value;
    });

    dlg.element.querySelector("[data-vol-cancel]")?.addEventListener("click", () => dlg.close());
    dlg.element.querySelector("[data-vol-save]")?.addEventListener("click", () => {
      const cleanName = String(draft.volunteerName || "").trim();
      if (cleanName.length < 2) {
        const err = contentEl.querySelector("[data-vol-err]");
        if (err) err.textContent = "Enter a valid volunteer name.";
        return;
      }
      store.setVolunteerProfile({
        volunteerName: cleanName,
        phone: String(draft.phone || "").trim() || "+91 98422 00000",
        area: String(draft.area || "").trim() || "Coimbatore",
        vehicleType: draft.vehicleType || "Car"
      });
      toast({
        title: `Active as ${cleanName}`,
        message: `${draft.vehicleType} profile saved for this tab.`,
        type: "success"
      });
      dlg.close();
      render();
    });
  }

  function renderCountdownRing(bundle) {
    const remainingMs = Math.max(0, Number(bundle.holdExpiresAt || 0) - Date.now());
    const radius = 20;
    const circ = 2 * Math.PI * radius;
    const ratio = Math.min(1, Math.max(0, remainingMs / Math.max(1000, lastHoldTotalMs)));
    const offset = circ * (1 - ratio);
    const isWarning = remainingMs > 0 && remainingMs <= 120 * 1000;

    return `
      <div class="flex items-center gap-3">
        <div class="ring-wrap" style="width:48px;height:48px;">
          <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true">
            <circle cx="24" cy="24" r="${radius}" fill="none" stroke="var(--border-default)" stroke-width="4"/>
            <circle data-ring-id="${escapeHtml(bundle.bundleId)}" data-circ="${circ.toFixed(2)}" cx="24" cy="24" r="${radius}" fill="none"
              stroke="${isWarning ? "#F97316" : "#3B82C4"}" stroke-width="4" stroke-linecap="round"
              stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"/>
          </svg>
          <span class="ring-label text-xs" style="font-size:0.65rem;">HOLD</span>
        </div>
        <div>
          <div class="text-xs text-muted">Hold expires in</div>
          <div class="heading-sm tabular-nums" style="color:${isWarning ? "var(--brand-orange)" : "inherit"};"
               data-countdown-id="${escapeHtml(bundle.bundleId)}" data-expires="${bundle.holdExpiresAt}" aria-live="off">
            ${formatCountdown(remainingMs)}
          </div>
        </div>
      </div>
    `;
  }

  function renderBundleCard(b, profile, reqMap) {
    const myName = profile?.volunteerName?.toLowerCase() || "";
    const isMine = b.volunteerName && b.volunteerName.toLowerCase() === myName;
    const isClaimedByOther = (b.status === "CLAIMED" || b.status === "PICKED_UP") && !isMine;
    const conflictBy = conflictNotices.get(b.bundleId);
    const recon = reconnectingState.get(b.bundleId);
    const isClaiming = claimingIds.has(b.bundleId);
    const isBusy = actionBusyIds.has(b.bundleId);
    const req = reqMap.get(b.requestId);
    const match = scoreBundleForVolunteer(b, req, profile);

    const cardClasses = [
      "card",
      "bundle-card",
      "stagger-item",
      isMine ? "is-claimed-by-me" : "",
      isMine && b.needsReview ? "is-needs-review" : "",
      conflictBy ? "anim-shake" : ""
    ]
      .filter(Boolean)
      .join(" ");

    let actionHtml = "";
    if (recon) {
      actionHtml = `
        <button type="button" class="btn btn-warm btn-lg w-full" disabled>
          <span class="spinner" aria-hidden="true"></span>
          <span>Reconnecting... (Attempt ${recon.attempt}/5)</span>
        </button>
      `;
    } else if (b.status === "AVAILABLE" && !conflictBy) {
      actionHtml = `
        <button type="button" class="btn btn-primary btn-lg w-full" data-claim-bundle="${escapeHtml(b.bundleId)}" ${isClaiming ? "disabled" : ""}>
          ${isClaiming ? '<span class="spinner" aria-hidden="true"></span><span>Locking bundle...</span>' : `${icons.shield()}<span>Claim Pickup</span>`}
        </button>
      `;
    } else if (conflictBy || isClaimedByOther) {
      const who = conflictBy || b.volunteerName || "Another volunteer";
      actionHtml = `
        <div class="flex items-center justify-between gap-3" style="padding:12px 14px;border-radius:14px;background:var(--color-danger-soft);color:var(--color-danger-text);">
          <strong>${escapeHtml(who)} just claimed this</strong>
          <button type="button" class="btn btn-sm btn-secondary" data-refresh-bundles>Refresh</button>
        </div>
      `;
    } else if (isMine && b.status === "CLAIMED") {
      actionHtml = `
        <div class="flex flex-wrap items-center justify-between gap-3">
          ${renderCountdownRing(b)}
          <div class="flex flex-wrap gap-2" style="flex:1;justify-content:flex-end;">
            <button type="button" class="btn btn-warm btn-lg" data-pickup-bundle="${escapeHtml(b.bundleId)}" ${isBusy ? "disabled" : ""}>
              ${isBusy ? '<span class="spinner"></span>' : icons.box()}
              <span>Picked up</span>
            </button>
          </div>
        </div>
      `;
    } else if (isMine && b.status === "PICKED_UP") {
      actionHtml = `
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span class="badge badge-frost">In transit to ${escapeHtml(b.shelterName || "shelter")}</span>
          <button type="button" class="btn btn-success btn-lg" data-deliver-bundle="${escapeHtml(b.bundleId)}" ${isBusy ? "disabled" : ""}>
            ${isBusy ? '<span class="spinner"></span>' : icons.check()}
            <span>Delivered</span>
          </button>
        </div>
      `;
    }

    const needsReviewHtml =
      isMine && b.needsReview
        ? `
      <div class="needs-review-box" role="alert">
        <div>
          <div class="flex items-center gap-2">
            <span class="badge" style="background:var(--brand-orange);color:#FFFFFF;">Needs review</span>
            <strong>Shelter updated request mid-route</strong>
          </div>
          <div class="text-sm mt-1">
            Quantity changed: <strong>was ${escapeHtml(b.previousQuantity ?? "?")}, now ${escapeHtml(b.newQuantity ?? b.quantity)}</strong>
          </div>
        </div>
        <button type="button" class="btn btn-warm" data-ack-review="${escapeHtml(b.bundleId)}">Got it</button>
      </div>
    `
        : "";

    return `
      <article class="${cardClasses}" data-bundle-card="${escapeHtml(b.bundleId)}">
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-3">
            <span class="avatar ${b.itemType === "Blankets" ? "avatar-warm" : ""}">
              ${b.itemType === "Blankets" ? icons.blanket(20) : icons.jacket(20)}
            </span>
            <div>
              <div class="flex items-center flex-wrap gap-2">
                <h3 class="heading-md">${b.quantity} ${escapeHtml(b.itemType)}</h3>
                ${urgencyBadge(b.urgency)}
                ${isMine ? `<span class="badge badge-frost">Claimed by you</span>` : ""}
              </div>
              <div class="text-xs text-muted mt-1">
                ${escapeHtml(b.bundleId)} • From ${escapeHtml(b.collectionPoint)}
              </div>
            </div>
          </div>
          <div class="text-right">
            <div class="heading-sm tabular-nums">${Number(b.distanceKm || 0).toFixed(1)} km</div>
            <div class="text-xs text-muted">Updated ${formatRelativeTime(b.updatedAt)}</div>
          </div>
        </div>

        <div class="flex items-center justify-between flex-wrap gap-2 text-sm" style="padding:10px 12px;border-radius:12px;background:var(--bg-surface-2);">
          <span>Deliver to: <strong>${escapeHtml(b.shelterName || "Local Shelter")}</strong> (${escapeHtml(b.shelterLocation || "Coimbatore")})</span>
          <span class="text-xs text-muted">${match.fitsVehicle ? `Fits ${profile?.vehicleType || "Car"}` : `Heavy for ${profile?.vehicleType || "Car"}`}</span>
        </div>

        ${needsReviewHtml}
        ${actionHtml}
      </article>
    `;
  }

  function renderBestMatchHero(available, profile, reqMap) {
    if (!available.length) return "";
    const scored = available
      .map((b) => ({
        bundle: b,
        meta: scoreBundleForVolunteer(b, reqMap.get(b.requestId), profile)
      }))
      .sort((a, b) => b.meta.score - a.meta.score);

    const top = scored[0];
    const r = 28;
    const c = 2 * Math.PI * r;
    const offset = c * (1 - top.meta.score / 100);
    const isClaiming = claimingIds.has(top.bundle.bundleId);

    return `
      <article class="card best-match-hero">
        <div class="flex items-center justify-between flex-wrap gap-4">
          <div class="flex items-center gap-4" style="flex:1;min-width:240px;">
            <div class="ring-wrap" style="width:70px;height:70px;flex-shrink:0;">
              <svg width="70" height="70" viewBox="0 0 70 70" aria-hidden="true">
                <circle cx="35" cy="35" r="${r}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="6"/>
                <circle cx="35" cy="35" r="${r}" fill="none" stroke="#F59E0B" stroke-width="6" stroke-linecap="round"
                  stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"/>
              </svg>
              <span class="ring-label" style="font-size:1rem;">${top.meta.score}%</span>
            </div>
            <div>
              <span class="badge" style="background:rgba(245,158,11,0.25);color:#FDE68A;">${icons.sparkles(13)} Smart Match</span>
              <h2 class="heading-md mt-2">${escapeHtml(top.meta.reason)}</h2>
              <p class="text-xs mt-1" style="color:rgba(255,255,255,0.8);">
                Hub: ${escapeHtml(top.bundle.collectionPoint)} • ${top.bundle.bundleId}
              </p>
            </div>
          </div>
          <button type="button" class="btn btn-warm btn-lg" data-claim-bundle="${escapeHtml(top.bundle.bundleId)}" ${isClaiming ? "disabled" : ""}>
            ${isClaiming ? '<span class="spinner"></span><span>Claiming...</span>' : `${icons.shield()}<span>Claim Best Match</span>`}
          </button>
        </div>
      </article>
    `;
  }

  function renderMyRouteTab(myActiveBundles) {
    if (!myActiveBundles.length) {
      return emptyState({
        title: "Your route is empty",
        message: "Claim a bundle from the Available tab to start a 15-minute pickup hold and build your route.",
        actionLabel: "Browse available bundles",
        actionAttr: 'data-vol-tab="available"'
      });
    }

    const sorted = [...myActiveBundles].sort((a, b) => Number(a.distanceKm) - Number(b.distanceKm));
    return `
      <div class="timeline">
        ${sorted
          .map((b, idx) => {
            const dest = encodeURIComponent(b.shelterLocation || `${b.shelterName || "Shelter"}, Coimbatore`);
            const navUrl = `https://www.google.com/maps/dir/?api=1&destination=${dest}`;
            const isBusy = actionBusyIds.has(b.bundleId);

            return `
            <article class="card timeline-item flex-col gap-3 ${b.needsReview ? "is-needs-review" : ""}">
              <span class="timeline-dot" aria-hidden="true"></span>
              <div class="flex items-start justify-between flex-wrap gap-2">
                <div>
                  <span class="badge badge-frost">Stop ${idx + 1} • ${b.status === "PICKED_UP" ? "En Route" : "Pickup Pending"}</span>
                  <h3 class="heading-md mt-2">${escapeHtml(b.collectionPoint)} → ${escapeHtml(b.shelterName || "Shelter")}</h3>
                  <div class="text-sm text-secondary">${b.quantity} ${escapeHtml(b.itemType)} • ${Number(b.distanceKm).toFixed(1)} km</div>
                </div>
                <a class="btn btn-secondary" href="${navUrl}" target="_blank" rel="noopener noreferrer">
                  ${icons.navigation()}
                  <span>Navigate</span>
                </a>
              </div>

              ${
                b.needsReview
                  ? `
                <div class="needs-review-box" role="alert">
                  <div>
                    <span class="badge" style="background:var(--brand-orange);color:#FFFFFF;">Needs review</span>
                    <span class="text-sm" style="margin-left:8px;">was ${escapeHtml(b.previousQuantity ?? "?")}, now ${escapeHtml(b.newQuantity ?? b.quantity)}</span>
                  </div>
                  <button type="button" class="btn btn-warm btn-sm" data-ack-review="${escapeHtml(b.bundleId)}">Got it</button>
                </div>
              `
                  : ""
              }

              <div class="flex flex-wrap items-center justify-between gap-3">
                ${b.status === "CLAIMED" ? renderCountdownRing(b) : `<span class="badge badge-success">Picked up from hub</span>`}
                ${
                  b.status === "CLAIMED"
                    ? `<button type="button" class="btn btn-warm btn-lg" data-pickup-bundle="${escapeHtml(b.bundleId)}" ${isBusy ? "disabled" : ""}>${icons.box()}<span>Picked up</span></button>`
                    : `<button type="button" class="btn btn-success btn-lg" data-deliver-bundle="${escapeHtml(b.bundleId)}" ${isBusy ? "disabled" : ""}>${icons.check()}<span>Delivered</span></button>`
                }
              </div>
            </article>
          `;
          })
          .join("")}
      </div>
    `;
  }

  function renderHistoryTab(state, profile) {
    const myName = profile?.volunteerName?.toLowerCase() || "";
    const myDelivered = (state.bundles || []).filter(
      (b) => b.status === "DELIVERED" && (!myName || b.volunteerName?.toLowerCase() === myName)
    );
    const volStats = (state.stats.volunteers || []).find(
      (v) => v.volunteerName.toLowerCase() === myName
    );
    const totalDeliveredCount = volStats ? volStats.deliveriesCount : myDelivered.length;
    const totalItemsMoved = volStats
      ? volStats.itemsMoved
      : myDelivered.reduce((s, b) => s + Number(b.quantity || 0), 0);
    const reliability = volStats ? volStats.reliabilityScore : 98;
    const streak = volStats ? volStats.streakDays : 3;

    return `
      <div class="flex-col gap-5">
        <article class="card" style="background:var(--bg-warm-tint);">
          <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
            <h2 class="heading-md">${escapeHtml(profile?.volunteerName || "Volunteer")} Stats</h2>
            <span class="badge badge-warning">${icons.award(14)} ${streak}-day streak</span>
          </div>
          <div class="grid-3">
            <div>
              <div class="kpi-value tabular-nums">${totalDeliveredCount}</div>
              <div class="text-xs text-secondary">Deliveries completed</div>
            </div>
            <div>
              <div class="kpi-value tabular-nums">${totalItemsMoved}</div>
              <div class="text-xs text-secondary">Items moved</div>
            </div>
            <div>
              <div class="kpi-value tabular-nums">${reliability}%</div>
              <div class="text-xs text-secondary">Reliability score</div>
            </div>
          </div>
        </article>

        ${
          myDelivered.length
            ? myDelivered
                .map(
                  (b) => `
              <article class="card flex items-center justify-between flex-wrap gap-3">
                <div>
                  <div class="flex items-center gap-2">
                    <span class="badge badge-success">DELIVERED</span>
                    <strong>${b.quantity} ${escapeHtml(b.itemType)}</strong>
                  </div>
                  <div class="text-xs text-muted mt-1">
                    ${escapeHtml(b.bundleId)} • ${escapeHtml(b.collectionPoint)} → ${escapeHtml(b.shelterName || "Shelter")}
                  </div>
                </div>
                <span class="text-xs text-muted">${formatRelativeTime(b.updatedAt)}</span>
              </article>
            `
                )
                .join("")
            : emptyState({
                title: "No completed deliveries yet",
                message: "Claim and deliver a winter gear bundle to build your streak."
              })
        }
      </div>
    `;
  }

  function render() {
    if (destroyed) return;
    const state = store.getState();
    const profile = state.volunteerProfile;
    const reqMap = new Map((state.requests || []).map((r) => [r.requestId, r]));
    const allBundles = state.bundles || [];
    const myName = profile?.volunteerName?.toLowerCase() || "";

    const myActive = allBundles.filter(
      (b) => (b.status === "CLAIMED" || b.status === "PICKED_UP") && myName && b.volunteerName?.toLowerCase() === myName
    );
    const availablePlusMine = allBundles.filter(
      (b) =>
        b.status === "AVAILABLE" ||
        conflictNotices.has(b.bundleId) ||
        (myName && (b.status === "CLAIMED" || b.status === "PICKED_UP") && b.volunteerName?.toLowerCase() === myName)
    );
    const availableOnly = allBundles.filter((b) => b.status === "AVAILABLE");

    // Check 2-minute hold expiry banner
    const now = Date.now();
    const expiringSoon = myActive.find(
      (b) => b.status === "CLAIMED" && b.holdExpiresAt && Number(b.holdExpiresAt) - now > 0 && Number(b.holdExpiresAt) - now <= 120 * 1000
    );

    let tabBody = "";
    if (state.loading && !allBundles.length) {
      tabBody = skeletonCards(3);
    } else if (activeTab === "available") {
      tabBody = `
        ${renderBestMatchHero(availableOnly, profile, reqMap)}
        <div class="flex-col gap-4">
          ${
            availablePlusMine.length
              ? availablePlusMine.map((b) => renderBundleCard(b, profile, reqMap)).join("")
              : emptyState({
                  title: "All bundles are currently claimed",
                  message: "Check back shortly or donate new blankets from the Donor tab."
                })
          }
        </div>
      `;
    } else if (activeTab === "route") {
      tabBody = renderMyRouteTab(myActive);
    } else {
      tabBody = renderHistoryTab(state, profile);
    }

    container.innerHTML = `
      <div class="volunteer-shell">
        ${
          !state.online
            ? `<div class="offline-banner" style="border-radius:16px;" role="alert">${icons.wifiOff()}<span>You are offline. Reconnecting...</span></div>`
            : ""
        }

        ${
          expiringSoon
            ? `<div class="warning-banner" role="alert">${icons.clock()}<span>Hold expiring in under 2 minutes for ${escapeHtml(expiringSoon.bundleId)}! Confirm pickup soon.</span></div>`
            : ""
        }

        <!-- Volunteer Identity Bar -->
        <article class="card flex items-center justify-between flex-wrap gap-3">
          <div class="flex items-center gap-3">
            <span class="avatar">${escapeHtml((profile?.volunteerName || "V").slice(0, 2).toUpperCase())}</span>
            <div>
              <div class="flex items-center gap-2">
                <h2 class="heading-md">${escapeHtml(profile?.volunteerName || "Guest Volunteer")}</h2>
                <span class="badge badge-frost">${escapeHtml(profile?.vehicleType || "Car")}</span>
              </div>
              <div class="text-xs text-muted">${escapeHtml(profile?.area || "Coimbatore")} • Real-time sync every 3s</div>
            </div>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn btn-secondary" data-switch-volunteer>
              ${icons.profile()}
              <span>Switch volunteer</span>
            </button>
          </div>
        </article>

        <!-- Tabs -->
        <div class="flex items-center justify-between flex-wrap gap-3">
          <div class="tabs" role="tablist" aria-label="Volunteer views">
            <button type="button" class="tab-btn ${activeTab === "available" ? "is-active" : ""}" data-vol-tab="available" role="tab" aria-selected="${activeTab === "available"}">
              Available <span class="badge badge-neutral tabular-nums">${availableOnly.length}</span>
            </button>
            <button type="button" class="tab-btn ${activeTab === "route" ? "is-active" : ""}" data-vol-tab="route" role="tab" aria-selected="${activeTab === "route"}">
              My Route <span class="badge badge-frost tabular-nums">${myActive.length}</span>
            </button>
            <button type="button" class="tab-btn ${activeTab === "history" ? "is-active" : ""}" data-vol-tab="history" role="tab" aria-selected="${activeTab === "history"}">
              History
            </button>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-refresh-bundles>
            ${icons.refresh(16)}
            <span>Sync</span>
          </button>
        </div>

        ${tabBody}
      </div>
    `;
  }

  async function attemptClaimWithRetry(bundleId, volunteerName, token, attempt = 1) {
    try {
      const res = await api.claimBundle(bundleId, volunteerName, token);
      if (destroyed) return;
      reconnectingState.delete(bundleId);
      claimingIds.delete(bundleId);
      if (res.holdExpiresAt) {
        lastHoldTotalMs = Math.max(10000, Number(res.holdExpiresAt) - Date.now());
      }
      if (res.bundle) {
        const cur = store.getState().bundles || [];
        store.setState({
          bundles: cur.map((b) => (b.bundleId === bundleId ? res.bundle : b))
        });
      }
      toast({
        title: `Claimed ${bundleId}!`,
        message: `15-min hold active. Pick up at ${res.bundle?.collectionPoint || "hub"}.`,
        type: "success"
      });
      render();
      await store.syncAll({ silent: true });
    } catch (err) {
      if (destroyed) return;
      if (err.code === "ALREADY_CLAIMED") {
        reconnectingState.delete(bundleId);
        claimingIds.delete(bundleId);
        const winner = err.claimedBy || "Another volunteer";
        conflictNotices.set(bundleId, winner);
        toast({
          title: `${winner} just claimed this`,
          message: `${bundleId} was locked by ${winner} first.`,
          type: "danger"
        });
        render();
        setTimeout(() => {
          conflictNotices.delete(bundleId);
          store.syncAll({ silent: true });
        }, 4000);
        return;
      }

      if (err.code === "NETWORK_ERROR" && attempt <= 5) {
        const delayMs = 800 * Math.pow(1.6, attempt - 1);
        const timerId = setTimeout(() => {
          attemptClaimWithRetry(bundleId, volunteerName, token, attempt + 1);
        }, delayMs);
        reconnectingState.set(bundleId, { token, attempt, timerId });
        render();
        return;
      }

      reconnectingState.delete(bundleId);
      claimingIds.delete(bundleId);
      toast({
        title: "Claim failed",
        message: err.message || "Could not claim bundle after retries.",
        type: "danger"
      });
      render();
    }
  }

  function handleClaim(bundleId) {
    const profile = store.getState().volunteerProfile;
    if (!profile) {
      openVolunteerProfileSheet({ forced: true });
      return;
    }
    if (claimingIds.has(bundleId) || reconnectingState.has(bundleId)) return;

    claimingIds.add(bundleId);
    const token = uuid(); // Same idempotency token preserved across all offline retries
    render();
    attemptClaimWithRetry(bundleId, profile.volunteerName, token, 1);
  }

  async function handlePickup(bundleId) {
    if (actionBusyIds.has(bundleId) || destroyed) return;
    actionBusyIds.add(bundleId);
    render();
    try {
      const updated = await api.confirmPickup(bundleId);
      if (destroyed) return;
      if (updated) {
        const cur = store.getState().bundles || [];
        store.setState({
          bundles: cur.map((b) => (b.bundleId === bundleId ? updated : b))
        });
      }
      toast({ title: "Pickup confirmed", message: `${bundleId} is now in transit.`, type: "success" });
      actionBusyIds.delete(bundleId);
      render();
      await store.syncAll({ silent: true });
    } catch (err) {
      if (destroyed) return;
      toast({ title: "Pickup update failed", message: err.message, type: "danger" });
      actionBusyIds.delete(bundleId);
      render();
    }
  }

  async function handleDeliver(bundleId) {
    if (actionBusyIds.has(bundleId) || destroyed) return;
    actionBusyIds.add(bundleId);
    render();
    try {
      const updated = await api.deliverBundle(bundleId);
      if (destroyed) return;
      if (updated) {
        const cur = store.getState().bundles || [];
        store.setState({
          bundles: cur.map((b) => (b.bundleId === bundleId ? updated : b))
        });
      }
      toast({ title: "Delivery completed!", message: `Thank you for warming Coimbatore!`, type: "success" });
      actionBusyIds.delete(bundleId);
      render();
      await store.syncAll({ silent: true });
    } catch (err) {
      if (destroyed) return;
      toast({ title: "Delivery update failed", message: err.message, type: "danger" });
      actionBusyIds.delete(bundleId);
      render();
    }
  }

  async function handleAcknowledge(bundleId) {
    if (actionBusyIds.has(bundleId)) return;
    actionBusyIds.add(bundleId);
    try {
      await api.acknowledgeReview(bundleId);
      toast({ title: "Update acknowledged", message: "Route summary synced.", type: "info" });
      await store.syncAll({ silent: true });
    } catch (err) {
      toast({ title: "Could not acknowledge", message: err.message, type: "danger" });
    } finally {
      actionBusyIds.delete(bundleId);
      render();
    }
  }

  function onClick(e) {
    const tabBtn = e.target.closest("[data-vol-tab]");
    if (tabBtn) {
      activeTab = tabBtn.dataset.volTab;
      render();
      return;
    }
    if (e.target.closest("[data-switch-volunteer]")) {
      openVolunteerProfileSheet({ forced: false });
      return;
    }
    if (e.target.closest("[data-refresh-bundles]")) {
      store.syncAll();
      return;
    }
    const claimBtn = e.target.closest("[data-claim-bundle]");
    if (claimBtn) {
      handleClaim(claimBtn.dataset.claimBundle);
      return;
    }
    const pickupBtn = e.target.closest("[data-pickup-bundle]");
    if (pickupBtn) {
      handlePickup(pickupBtn.dataset.pickupBundle);
      return;
    }
    const deliverBtn = e.target.closest("[data-deliver-bundle]");
    if (deliverBtn) {
      handleDeliver(deliverBtn.dataset.deliverBundle);
      return;
    }
    const ackBtn = e.target.closest("[data-ack-review]");
    if (ackBtn) {
      handleAcknowledge(ackBtn.dataset.ackReview);
    }
  }

  function updateCountdownsInPlace() {
    const now = Date.now();
    let anyExpired = false;
    container.querySelectorAll("[data-countdown-id]").forEach((el) => {
      const exp = Number(el.dataset.expires || 0);
      const rem = Math.max(0, exp - now);
      el.textContent = formatCountdown(rem);
      if (rem <= 120 * 1000) {
        el.style.color = "var(--brand-orange)";
      }
      const id = el.dataset.countdownId;
      const ring = container.querySelector(`[data-ring-id="${id}"]`);
      if (ring) {
        const circ = Number(ring.dataset.circ || 125.66);
        const ratio = Math.min(1, Math.max(0, rem / Math.max(1000, lastHoldTotalMs)));
        ring.setAttribute("stroke-dashoffset", (circ * (1 - ratio)).toFixed(2));
        if (rem <= 120 * 1000) ring.setAttribute("stroke", "#F97316");
      }
      if (rem === 0) anyExpired = true;
    });

    if (anyExpired) {
      const released = api.checkExpiredHolds();
      if (released) {
        toast({ title: "Claim hold expired", message: "Unpicked bundle returned to Available.", type: "warning" });
        store.syncAll({ silent: true });
      }
    }
  }

  tickTimer = setInterval(updateCountdownsInPlace, 1000);
  container.addEventListener("click", onClick);
  const cleanupPull = setupPullToRefresh(container, () => store.syncAll());
  const unsub = store.subscribe(() => render());

  render();
  if (!store.getState().volunteerProfile) {
    openVolunteerProfileSheet({ forced: true });
  }

  return () => {
    destroyed = true;
    clearInterval(tickTimer);
    reconnectingState.forEach((entry) => clearTimeout(entry.timerId));
    reconnectingState.clear();
    container.removeEventListener("click", onClick);
    cleanupPull();
    unsub();
  };
}
