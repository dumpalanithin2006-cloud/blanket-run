/**
 * Blanket Run — Professional Donation Portal (#/donor)
 * Supports both physical winter gear pledges and sponsored blanket funds,
 * live shelter allocation, GPS area detection, and an official shareable receipt.
 */

import * as api from "../api.js";
import * as store from "../store.js";
import { navigate } from "../router.js";
import { icons } from "../icons.js";
import { toast, emptyState } from "../ui.js";
import { escapeHtml, formatDateTime, formatNumber, formatRelativeTime } from "../utils.js";

const PRESET_QTYS = [5, 10, 25, 50];
const PRESET_AMOUNTS = [250, 500, 1000, 2500];
const QUICK_AREAS = [
  "RS Puram, Coimbatore",
  "Gandhipuram, Coimbatore",
  "Peelamedu, Coimbatore",
  "Race Course, Coimbatore",
  "Saibaba Colony, Coimbatore"
];

export function mount(container) {
  const initialState = store.getState();
  let destroyed = false;

  const formState = {
    mode: "gear", // "gear" | "fund"
    step: 1,
    itemType: "Blankets",
    quantity: 10,
    amount: 500,
    customAmount: "",
    paymentMethod: "UPI",
    targetRequestId: "general",
    anonymous: false,
    donorName: initialState.donorName || "Rahul",
    location:
      initialState.userLocation?.status === "granted" && initialState.userLocation.label
        ? initialState.userLocation.label
        : "RS Puram, Coimbatore",
    submitting: false,
    lastReceipt: null,
    errors: {}
  };

  function getEffectiveAmount() {
    const raw = String(formState.customAmount || "").trim();
    return raw ? Math.max(0, Number(raw) || 0) : Number(formState.amount || 500);
  }

  function getSponsoredBlankets() {
    return Math.max(1, Math.floor(getEffectiveAmount() / 250));
  }

  function validateStep(step) {
    const errors = {};
    if (formState.mode === "fund") {
      const amt = getEffectiveAmount();
      if (!Number.isFinite(amt) || amt < 100) {
        errors.amount = "Minimum sponsorship amount is Rs 100.";
      }
      if (!formState.anonymous) {
        const name = String(formState.donorName || "").trim();
        if (!name || name.length < 2) {
          errors.donorName = "Enter your name or choose Donate anonymously.";
        }
      }
    } else if (step === 1) {
      const q = Number(formState.quantity);
      if (!Number.isFinite(q) || !Number.isInteger(q) || q <= 0) {
        errors.quantity = "Enter a whole number greater than 0.";
      } else if (q > 5000) {
        errors.quantity = "Maximum 5,000 items per single bundle drop-off.";
      }
    } else if (step === 2) {
      const name = String(formState.donorName || "").trim();
      const loc = String(formState.location || "").trim();
      if (!name || name.length < 2) {
        errors.donorName = "Please enter your name (at least 2 characters).";
      }
      if (!loc || loc.length < 3) {
        errors.location = "Please enter your drop-off area or street address.";
      }
    }
    formState.errors = errors;
    return Object.keys(errors).length === 0;
  }

  function renderReceiptCard() {
    const r = formState.lastReceipt;
    return `
      <article class="card flex-col gap-5" style="border-top:4px solid var(--color-success);">
        <div class="flex items-start justify-between flex-wrap gap-3">
          <div class="flex items-center gap-3">
            <span style="display:grid;place-items:center;width:52px;height:52px;border-radius:16px;background:var(--color-success-soft);color:var(--color-success-text);">
              ${icons.check(28)}
            </span>
            <div>
              <span class="badge badge-success">Verified Contribution</span>
              <h2 class="heading-lg mt-1">Thank you, ${escapeHtml(r.donorName)}</h2>
            </div>
          </div>
          <span class="badge badge-neutral tabular-nums">${escapeHtml(r.donationId)}</span>
        </div>

        <p class="text-body">
          Your contribution is logged and matched to urgent winter relief needs. Volunteers can now claim and deliver this bundle with full tracking.
        </p>

        <div class="card" style="background:var(--bg-surface-2);">
          <div class="text-xs text-muted mb-3" style="font-weight:700;letter-spacing:0.05em;text-transform:uppercase;">Official Receipt Summary</div>
          <div class="flex-col gap-3 text-sm">
            <div class="flex justify-between gap-3">
              <span class="text-secondary">Contribution</span>
              <strong>${r.mode === "fund" ? `Rs ${formatNumber(r.amount)} (${r.quantity} sponsored blankets)` : `${r.quantity} ${escapeHtml(r.itemType)}`}</strong>
            </div>
            <div class="flex justify-between gap-3">
              <span class="text-secondary">${r.mode === "fund" ? "Allocation" : "Assigned Collection Hub"}</span>
              <strong>${escapeHtml(r.collectionPoint || r.location)}</strong>
            </div>
            ${
              r.mode === "fund"
                ? `<div class="flex justify-between gap-3"><span class="text-secondary">Payment Method</span><strong>${escapeHtml(r.paymentMethod)} (Demo Mode)</strong></div>`
                : ""
            }
            <div class="flex justify-between gap-3">
              <span class="text-secondary">Logged At</span>
              <span>${escapeHtml(formatDateTime(r.createdAt))}</span>
            </div>
          </div>
        </div>

        <div class="flex flex-wrap gap-3">
          <button type="button" class="btn btn-primary" data-share-receipt>
            ${icons.download(16)}
            <span>Share / Copy Receipt</span>
          </button>
          <button type="button" class="btn btn-secondary" data-go-map>
            ${icons.map(16)}
            <span>View Relief Map</span>
          </button>
          <button type="button" class="btn btn-ghost" data-donate-again>
            ${icons.plus(16)}
            <span>Make Another Donation</span>
          </button>
        </div>
      </article>
    `;
  }

  function renderFundMode(state) {
    const amt = getEffectiveAmount();
    const blankets = getSponsoredBlankets();
    const openShelters = (state.requests || []).filter(
      (r) => r.approvalStatus !== "REJECTED" && r.status !== "FULFILLED"
    );

    return `
      <div class="flex-col gap-5">
        <div>
          <span class="text-xs text-muted" style="font-weight:700;text-transform:uppercase;letter-spacing:0.05em;">Select Sponsorship Amount</span>
          <div class="grid-4 mt-2">
            ${PRESET_QTYS.map((_, i) => {
              const val = PRESET_AMOUNTS[i];
              const active = !String(formState.customAmount || "").trim() && Number(formState.amount) === val;
              return `
                <button type="button" class="chip ${active ? "is-active" : ""}" style="justify-content:center;min-height:46px;" data-fund-preset="${val}">
                  Rs ${formatNumber(val)}
                </button>
              `;
            }).join("")}
          </div>
        </div>

        <div class="field">
          <div class="float-field">
            <input id="donor-custom-amt" type="number" min="100" step="50" class="float-input ${formState.errors.amount ? "is-invalid" : ""}" placeholder=" " value="${escapeHtml(formState.customAmount)}">
            <label for="donor-custom-amt" class="float-label">Or Enter Custom Amount (Rs)</label>
          </div>
          <div class="field-error" role="alert">${escapeHtml(formState.errors.amount || "")}</div>
        </div>

        <div class="card" style="background:var(--color-success-soft);border-color:rgba(22,163,74,0.3);padding:14px 16px;">
          <div class="flex items-center justify-between flex-wrap gap-2">
            <span class="text-sm" style="color:var(--color-success-text);font-weight:700;">
              Rs ${formatNumber(amt)} sponsors ~${blankets} thermal blanket${blankets === 1 ? "" : "s"} for footpath &amp; shelter relief
            </span>
            <span class="badge badge-success">Direct Impact</span>
          </div>
        </div>

        <div class="field">
          <label for="donor-fund-target" class="heading-sm">Direct Your Contribution</label>
          <select id="donor-fund-target" class="select-input">
            <option value="general" ${formState.targetRequestId === "general" ? "selected" : ""}>General Winter Relief Fund (Highest Need)</option>
            ${openShelters
              .map(
                (s) =>
                  `<option value="${escapeHtml(s.requestId)}" ${formState.targetRequestId === s.requestId ? "selected" : ""}>${escapeHtml(s.shelterName)} — ${s.quantity - (s.fulfilledQuantity || 0)} ${escapeHtml(s.itemType)} needed (${escapeHtml(s.urgency)})</option>`
              )
              .join("")}
          </select>
        </div>

        <div class="grid-2">
          <div class="field">
            <div class="float-field">
              <input id="donor-name-input" type="text" class="float-input ${formState.errors.donorName ? "is-invalid" : ""}" placeholder=" " value="${escapeHtml(formState.donorName)}" ${formState.anonymous ? "disabled" : ""}>
              <label for="donor-name-input" class="float-label">Donor Name</label>
            </div>
            <div class="field-error" role="alert">${escapeHtml(formState.errors.donorName || "")}</div>
          </div>

          <div class="field">
            <label for="donor-pay-method" class="sr-only">Payment method</label>
            <select id="donor-pay-method" class="select-input" style="min-height:52px;">
              <option value="UPI" ${formState.paymentMethod === "UPI" ? "selected" : ""}>Payment: UPI (GPay / PhonePe)</option>
              <option value="Card" ${formState.paymentMethod === "Card" ? "selected" : ""}>Payment: Debit / Credit Card</option>
              <option value="Net Banking" ${formState.paymentMethod === "Net Banking" ? "selected" : ""}>Payment: Net Banking</option>
            </select>
          </div>
        </div>

        <label class="flex items-center gap-2 text-sm text-secondary" style="cursor:pointer;">
          <input type="checkbox" id="donor-anon-check" ${formState.anonymous ? "checked" : ""}>
          <span>Donate anonymously on public activity logs</span>
        </label>

        <div class="flex items-center justify-between flex-wrap gap-3 pt-2" style="border-top:1px solid var(--border-subtle);">
          <span class="badge badge-warning">${icons.shield(13)} Demo mode — no real money charged</span>
          <button type="button" class="btn btn-warm btn-lg" data-submit-fund ${formState.submitting ? "disabled" : ""}>
            ${formState.submitting ? '<span class="spinner" aria-hidden="true"></span><span>Processing...</span>' : `${icons.donor(18)}<span>Sponsor Rs ${formatNumber(amt)}</span>`}
          </button>
        </div>
      </div>
    `;
  }

  function renderFormCard(state) {
    if (formState.lastReceipt) {
      return renderReceiptCard();
    }

    const modeTabs = `
      <div class="segmented mb-5" role="tablist" aria-label="Donation type">
        <button type="button" role="tab" aria-selected="${formState.mode === "gear"}" class="segmented-btn ${formState.mode === "gear" ? "is-active" : ""}" data-donor-mode="gear">
          Donate Blankets / Jackets
        </button>
        <button type="button" role="tab" aria-selected="${formState.mode === "fund"}" class="segmented-btn ${formState.mode === "fund" ? "is-active" : ""}" data-donor-mode="fund">
          Sponsor Blankets (Fund)
        </button>
      </div>
    `;

    if (formState.mode === "fund") {
      return `
        <article class="card">
          ${modeTabs}
          ${renderFundMode(state)}
        </article>
      `;
    }

    const stepsMeta = [
      { id: 1, label: "Select Items" },
      { id: 2, label: "Pickup Area" },
      { id: 3, label: "Confirm" }
    ];

    const stepperHtml = `
      <div class="stepper-bar" role="list" aria-label="Donation steps">
        ${stepsMeta
          .map((s) => {
            const cls = formState.step === s.id ? "is-active" : formState.step > s.id ? "is-done" : "";
            return `
              <div class="stepper-item ${cls}" role="listitem">
                <span class="stepper-dot">${formState.step > s.id ? icons.check(14) : s.id}</span>
                <span>${s.label}</span>
              </div>
            `;
          })
          .join("")}
      </div>
    `;

    let bodyHtml = "";
    if (formState.step === 1) {
      bodyHtml = `
        <div class="flex-col gap-5">
          <div>
            <h2 class="heading-md mb-3">What would you like to donate?</h2>
            <div class="item-picker-grid" role="radiogroup" aria-label="Item type">
              <button type="button" class="item-picker-card ${formState.itemType === "Blankets" ? "is-selected" : ""}" data-pick-item="Blankets" role="radio" aria-checked="${formState.itemType === "Blankets"}">
                <span style="display:grid;place-items:center;width:48px;height:48px;border-radius:14px;background:var(--color-warning-soft);color:var(--color-warning-text);">${icons.blanket(24)}</span>
                <span class="heading-sm">Thermal Blankets</span>
                <span class="text-xs text-muted">Clean woollen or fleece blankets</span>
              </button>
              <button type="button" class="item-picker-card ${formState.itemType === "Jackets" ? "is-selected" : ""}" data-pick-item="Jackets" role="radio" aria-checked="${formState.itemType === "Jackets"}">
                <span style="display:grid;place-items:center;width:48px;height:48px;border-radius:14px;background:var(--brand-ice);color:var(--brand-frost);">${icons.jacket(24)}</span>
                <span class="heading-sm">Winter Jackets</span>
                <span class="text-xs text-muted">Coats, hoodies &amp; sweaters</span>
              </button>
            </div>
          </div>

          <div class="field">
            <label for="donor-qty-input" class="heading-sm">Quantity</label>
            <div class="flex flex-wrap items-center gap-3 mt-1">
              <div class="qty-stepper">
                <button type="button" class="qty-stepper-btn" data-qty-delta="-1" aria-label="Decrease quantity">${icons.minus()}</button>
                <input id="donor-qty-input" type="number" class="qty-stepper-input" value="${escapeHtml(formState.quantity)}" min="1" max="5000" aria-label="Donation quantity">
                <button type="button" class="qty-stepper-btn" data-qty-delta="1" aria-label="Increase quantity">${icons.plus()}</button>
              </div>
              <div class="flex flex-wrap gap-2">
                ${PRESET_QTYS.map(
                  (q) => `<button type="button" class="chip ${Number(formState.quantity) === q ? "is-active" : ""}" data-qty-preset="${q}">${q} items</button>`
                ).join("")}
              </div>
            </div>
            <div class="field-error" role="alert">${escapeHtml(formState.errors.quantity || "")}</div>
          </div>

          <div class="flex justify-between items-center gap-3">
            <span class="text-xs text-muted">Every item is matched to a verified shelter need.</span>
            <button type="button" class="btn btn-primary btn-lg" data-next-step="2">
              <span>Continue</span>
              ${icons.chevronRight()}
            </button>
          </div>
        </div>
      `;
    } else if (formState.step === 2) {
      bodyHtml = `
        <div class="flex-col gap-4">
          <h2 class="heading-md">Donor &amp; Drop-off Location</h2>
          <div class="field">
            <div class="float-field">
              <input id="donor-name-input" type="text" class="float-input ${formState.errors.donorName ? "is-invalid" : ""}" placeholder=" " value="${escapeHtml(formState.donorName)}">
              <label for="donor-name-input" class="float-label">Your Full Name</label>
            </div>
            <div class="field-error" role="alert">${escapeHtml(formState.errors.donorName || "")}</div>
          </div>

          <div class="field">
            <div class="float-field">
              <input id="donor-loc-input" type="text" class="float-input ${formState.errors.location ? "is-invalid" : ""}" placeholder=" " value="${escapeHtml(formState.location)}">
              <label for="donor-loc-input" class="float-label">Neighborhood / Address</label>
            </div>
            <div class="field-error" role="alert">${escapeHtml(formState.errors.location || "")}</div>
          </div>

          <div>
            <div class="flex items-center justify-between flex-wrap gap-2">
              <span class="text-xs text-muted">Quick select area:</span>
              <button type="button" class="chip" data-use-my-loc>${icons.navigation(14)}<span>Use my current location</span></button>
            </div>
            <div class="flex flex-wrap gap-2 mt-2">
              ${QUICK_AREAS.map(
                (area) => `<button type="button" class="chip ${formState.location === area ? "is-active" : ""}" data-area-chip="${escapeHtml(area)}">${escapeHtml(area.split(",")[0])}</button>`
              ).join("")}
            </div>
          </div>

          <div class="flex justify-between gap-3 mt-2">
            <button type="button" class="btn btn-secondary" data-prev-step="1">
              ${icons.chevronLeft()}
              <span>Back</span>
            </button>
            <button type="button" class="btn btn-primary btn-lg" data-next-step="3">
              <span>Review Pledge</span>
              ${icons.chevronRight()}
            </button>
          </div>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="flex-col gap-5">
          <h2 class="heading-md">Review &amp; Confirm Pledge</h2>
          <div class="card" style="background:var(--bg-surface-2);">
            <div class="flex flex-col gap-3">
              <div class="flex justify-between">
                <span class="text-secondary">Donation Item</span>
                <strong>${escapeHtml(formState.itemType)}</strong>
              </div>
              <div class="flex justify-between">
                <span class="text-secondary">Quantity</span>
                <strong class="tabular-nums">${escapeHtml(formState.quantity)} units</strong>
              </div>
              <div class="flex justify-between">
                <span class="text-secondary">Donor Name</span>
                <strong>${escapeHtml(formState.donorName.trim())}</strong>
              </div>
              <div class="flex justify-between">
                <span class="text-secondary">Area</span>
                <strong>${escapeHtml(formState.location.trim())}</strong>
              </div>
            </div>
          </div>

          <div class="flex justify-between gap-3">
            <button type="button" class="btn btn-secondary" data-prev-step="2" ${formState.submitting ? "disabled" : ""}>
              ${icons.chevronLeft()}
              <span>Edit</span>
            </button>
            <button type="button" class="btn btn-warm btn-lg" data-submit-donation ${formState.submitting ? "disabled" : ""}>
              ${formState.submitting ? '<span class="spinner" aria-hidden="true"></span><span>Confirming...</span>' : `${icons.check()}<span>Confirm Donation</span>`}
            </button>
          </div>
        </div>
      `;
    }

    return `
      <article class="card">
        ${modeTabs}
        ${stepperHtml}
        ${bodyHtml}
      </article>
    `;
  }

  function renderSideColumn(state) {
    const myName = (formState.donorName || state.donorName || "").trim().toLowerCase();
    const myDonations = (state.donations || []).filter(
      (d) => !myName || d.donorName.toLowerCase() === myName
    );
    const totalItems = myDonations.reduce((sum, d) => sum + Number(d.quantity || 0), 0);
    const peopleWarmed = Math.round(totalItems * 1.2);
    const urgentShelters = (state.requests || [])
      .filter((r) => r.approvalStatus !== "REJECTED" && r.status !== "FULFILLED")
      .slice(0, 3);

    const timelineHtml = myDonations.length
      ? `
        <div class="timeline">
          ${myDonations
            .slice(0, 6)
            .map(
              (d) => `
            <div class="timeline-item">
              <span class="timeline-dot" aria-hidden="true"></span>
              <div class="flex items-center justify-between gap-2">
                <strong>${d.quantity} ${escapeHtml(d.itemType)}</strong>
                <span class="text-xs text-muted">${formatRelativeTime(d.createdAt)}</span>
              </div>
              <div class="text-xs text-secondary">${escapeHtml(d.donorName)} • ${escapeHtml(d.collectionPoint || d.location)}</div>
            </div>
          `
            )
            .join("")}
        </div>
      `
      : emptyState({
          title: "No donations logged yet",
          message: "Your winter gear pledges and sponsored blankets will appear here."
        });

    return `
      <div class="flex-col gap-5">
        <article class="card" style="background:linear-gradient(135deg,#0F2A43,#1E4976);color:#FFFFFF;border:none;">
          <div class="flex items-center justify-between">
            <div>
              <span class="badge" style="background:rgba(245,158,11,0.22);color:#FCD34D;">Verified Donor Record</span>
              <h2 class="heading-md mt-2" style="color:#FFFFFF;">Your Warmth Footprint</h2>
            </div>
            <div style="color:#F59E0B;">${icons.shield(26)}</div>
          </div>
          <div class="grid-2 mt-4">
            <div>
              <div class="kpi-value tabular-nums" style="color:#FFFFFF;">${formatNumber(totalItems)}</div>
              <div class="text-xs" style="color:rgba(226,232,240,0.8);">Items contributed</div>
            </div>
            <div>
              <div class="kpi-value tabular-nums" style="color:#FCD34D;">${formatNumber(peopleWarmed)}</div>
              <div class="text-xs" style="color:rgba(226,232,240,0.8);">People sheltered from cold</div>
            </div>
          </div>
        </article>

        ${
          urgentShelters.length
            ? `
          <article class="card">
            <div class="flex items-center justify-between mb-3">
              <h2 class="heading-md">Urgent Shelter Needs</h2>
              <span class="badge badge-danger">Live</span>
            </div>
            <div class="flex-col gap-2">
              ${urgentShelters
                .map((s) => {
                  const rem = Math.max(0, Number(s.quantity) - Number(s.fulfilledQuantity || 0));
                  return `
                  <div class="flex items-center justify-between gap-2" style="padding:10px 12px;border-radius:12px;background:var(--bg-surface-2);">
                    <div>
                      <div class="text-sm" style="font-weight:700;">${escapeHtml(s.shelterName)}</div>
                      <div class="text-xs text-muted">${rem} ${escapeHtml(s.itemType)} needed</div>
                    </div>
                    <span class="badge ${s.urgency === "URGENT" ? "badge-danger" : "badge-warning"}">${escapeHtml(s.urgency)}</span>
                  </div>
                `;
                })
                .join("")}
            </div>
          </article>
        `
            : ""
        }

        <article class="card">
          <div class="flex items-center justify-between mb-4">
            <h2 class="heading-md">Recent Contributions</h2>
            <span class="badge badge-neutral tabular-nums">${myDonations.length}</span>
          </div>
          ${timelineHtml}
        </article>
      </div>
    `;
  }

  function render() {
    if (destroyed) return;
    const state = store.getState();
    container.innerHTML = `
      <div class="flex-col gap-5">
        <section class="card flex items-center justify-between flex-wrap gap-3" style="border-left:5px solid var(--brand-orange);">
          <div>
            <span class="badge badge-warning mb-2">${icons.shield(13)} 100% Transparent Relief</span>
            <h1 class="heading-lg">Donate Winter Warmth</h1>
            <p class="text-sm text-secondary mt-1">Pledge physical blankets or jackets at a nearby hub, or sponsor thermal blankets directly for footpath outreach.</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <span class="badge badge-success">${icons.check(13)} Verified Hubs</span>
            <span class="badge badge-frost">${icons.map(13)} Live Tracking</span>
          </div>
        </section>

        <div class="split-layout">
          <div>${renderFormCard(state)}</div>
          <div>${renderSideColumn(state)}</div>
        </div>
      </div>
    `;
  }

  let lastSideSig = "";

  function renderSideOnly(force = false) {
    if (destroyed) return;
    const state = store.getState();
    if (!state.authSession) return;
    const nextSig = JSON.stringify([
      state.donorName,
      (state.donations || []).map((d) => [d.donationId, d.quantity, d.itemType, d.status]),
      (state.stats?.collectionPoints || []).map((c) => [c.id, c.totalItems, c.updatedAt]),
      (state.requests || []).map((r) => [r.requestId, r.status, r.quantity, r.fulfilledQuantity, r.urgency])
    ]);
    if (!force && nextSig === lastSideSig) return;
    lastSideSig = nextSig;
    const sideWrap = container.querySelector(".split-layout > div:last-child");
    if (sideWrap) {
      sideWrap.innerHTML = renderSideColumn(state);
    }
  }

  async function handleSubmit() {
    if (formState.submitting || destroyed) return;
    if (formState.mode === "gear") {
      if (!validateStep(1) || !validateStep(2)) {
        formState.step = formState.errors.quantity ? 1 : 2;
        render();
        return;
      }
    } else if (!validateStep(1)) {
      render();
      return;
    }

    formState.submitting = true;
    render();

    try {
      const uLoc = store.getState().userLocation;
      const state = store.getState();
      const isFund = formState.mode === "fund";
      const donorLabel = isFund && formState.anonymous
        ? "Anonymous Supporter"
        : formState.donorName.trim();
      const selectedShelter = (state.requests || []).find(
        (r) => r.requestId === formState.targetRequestId
      );
      const locationLabel = isFund
        ? selectedShelter
          ? `${selectedShelter.shelterName} (${selectedShelter.location})`
          : "General Winter Relief Fund"
        : formState.location.trim();

      const created = await api.createDonation({
        donorName: donorLabel,
        location: locationLabel,
        itemType: isFund ? "Blankets" : formState.itemType,
        quantity: isFund ? getSponsoredBlankets() : Number(formState.quantity),
        ...(isFund ? { amount: getEffectiveAmount() } : {}),
        ...(uLoc?.status === "granted" && uLoc.lat != null ? { lat: uLoc.lat, lng: uLoc.lng } : {})
      });
      if (destroyed) return;
      formState.lastReceipt = {
        ...created,
        mode: formState.mode,
        amount: isFund ? getEffectiveAmount() : null,
        paymentMethod: formState.paymentMethod
      };
      formState.submitting = false;
      render();
      if (!isFund || !formState.anonymous) {
        store.setDonorName(formState.donorName.trim());
      }
      toast({
        title: isFund ? "Sponsorship confirmed" : "Donation pledge confirmed",
        message: `${created.quantity} ${created.itemType} logged at ${created.collectionPoint}.`,
        type: "success"
      });
      await store.syncAll({ silent: true });
    } catch (err) {
      if (destroyed) return;
      formState.submitting = false;
      toast({
        title: "Could not submit donation",
        message: err.message || "Check your connection and retry.",
        type: "danger"
      });
      render();
    }
  }

  async function shareReceipt() {
    const r = formState.lastReceipt;
    if (!r) return;
    const summary = `Blanket Run Receipt (${r.donationId}): ${
      r.mode === "fund" ? `Rs ${r.amount} sponsoring ${r.quantity} blankets` : `${r.quantity} ${r.itemType}`
    } via ${r.collectionPoint || r.location}.`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Blanket Run Receipt", text: summary });
        return;
      } catch (_err) {}
    }
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(summary).catch(() => {});
    }
    toast({ title: "Receipt copied", message: "Donation summary copied to clipboard.", type: "info" });
  }

  function onClick(e) {
    const modeBtn = e.target.closest("[data-donor-mode]");
    if (modeBtn) {
      formState.mode = modeBtn.dataset.donorMode;
      formState.errors = {};
      render();
      return;
    }

    const fundPreset = e.target.closest("[data-fund-preset]");
    if (fundPreset) {
      formState.amount = Number(fundPreset.dataset.fundPreset);
      formState.customAmount = "";
      formState.errors.amount = "";
      render();
      return;
    }

    const itemBtn = e.target.closest("[data-pick-item]");
    if (itemBtn) {
      formState.itemType = itemBtn.dataset.pickItem;
      render();
      return;
    }

    const deltaBtn = e.target.closest("[data-qty-delta]");
    if (deltaBtn) {
      const next = Math.max(1, (Number(formState.quantity) || 0) + Number(deltaBtn.dataset.qtyDelta));
      formState.quantity = next;
      formState.errors.quantity = "";
      render();
      return;
    }

    const presetBtn = e.target.closest("[data-qty-preset]");
    if (presetBtn) {
      formState.quantity = Number(presetBtn.dataset.qtyPreset);
      formState.errors.quantity = "";
      render();
      return;
    }

    if (e.target.closest("[data-use-my-loc]")) {
      store.requestUserLocation().then((loc) => {
        if (!destroyed && loc?.status === "granted" && loc.label) {
          formState.location = loc.label;
          formState.errors.location = "";
          render();
        }
      });
      return;
    }

    const areaChip = e.target.closest("[data-area-chip]");
    if (areaChip) {
      formState.location = areaChip.dataset.areaChip;
      formState.errors.location = "";
      render();
      return;
    }

    const nextBtn = e.target.closest("[data-next-step]");
    if (nextBtn) {
      if (validateStep(formState.step)) {
        formState.step = Number(nextBtn.dataset.nextStep);
      }
      render();
      return;
    }

    const prevBtn = e.target.closest("[data-prev-step]");
    if (prevBtn) {
      formState.step = Number(prevBtn.dataset.prevStep);
      render();
      return;
    }

    if (e.target.closest("[data-submit-donation]") || e.target.closest("[data-submit-fund]")) {
      handleSubmit();
      return;
    }

    if (e.target.closest("[data-share-receipt]")) {
      shareReceipt();
      return;
    }

    if (e.target.closest("[data-go-map]")) {
      navigate("map");
      return;
    }

    if (e.target.closest("[data-donate-again]")) {
      formState.lastReceipt = null;
      formState.step = 1;
      formState.errors = {};
      render();
    }
  }

  function onInput(e) {
    if (e.target.id === "donor-qty-input") {
      formState.quantity = e.target.value;
      formState.errors.quantity = "";
    } else if (e.target.id === "donor-custom-amt") {
      formState.customAmount = e.target.value;
      formState.errors.amount = "";
    } else if (e.target.id === "donor-name-input") {
      formState.donorName = e.target.value;
      formState.errors.donorName = "";
    } else if (e.target.id === "donor-loc-input") {
      formState.location = e.target.value;
      formState.errors.location = "";
    }
  }

  function onChange(e) {
    if (e.target.id === "donor-fund-target") {
      formState.targetRequestId = e.target.value;
    } else if (e.target.id === "donor-pay-method") {
      formState.paymentMethod = e.target.value;
    } else if (e.target.id === "donor-anon-check") {
      formState.anonymous = Boolean(e.target.checked);
      render();
    }
  }

  container.addEventListener("click", onClick);
  container.addEventListener("input", onInput);
  container.addEventListener("change", onChange);
  const unsub = store.subscribe(() => {
    if (!formState.submitting) renderSideOnly();
  });
  render();

  return () => {
    destroyed = true;
    container.removeEventListener("click", onClick);
    container.removeEventListener("input", onInput);
    container.removeEventListener("change", onChange);
    unsub();
  };
}
