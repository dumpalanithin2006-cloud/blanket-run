/**
 * Blanket Run — Donor Page (#/donor)
 * 3-step donation stepper, inline validation, confetti confirmation, and personal impact timeline.
 */

import * as api from "../api.js";
import * as store from "../store.js";
import { icons, illustrations } from "../icons.js";
import { toast, emptyState } from "../ui.js";
import { escapeHtml, formatNumber, formatRelativeTime } from "../utils.js";

const PRESET_QTYS = [5, 10, 25, 50];
const COIMBATORE_AREAS = [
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
    step: 1,
    itemType: "Blankets",
    quantity: 10,
    donorName: initialState.donorName || "Rahul",
    location: "RS Puram, Coimbatore",
    submitting: false,
    lastDonation: null,
    errors: {}
  };

  function validateStep(step) {
    const errors = {};
    if (step === 1) {
      const q = Number(formState.quantity);
      if (!Number.isFinite(q) || !Number.isInteger(q) || q <= 0) {
        errors.quantity = "Enter a whole number greater than 0.";
      } else if (q > 5000) {
        errors.quantity = "Maximum 5,000 items per single bundle drop-off.";
      }
    }
    if (step === 2) {
      const name = String(formState.donorName || "").trim();
      const loc = String(formState.location || "").trim();
      if (!name || name.length < 2) {
        errors.donorName = "Please enter your name (at least 2 characters).";
      }
      if (!loc || loc.length < 3) {
        errors.location = "Please enter a Coimbatore drop-off area or address.";
      }
    }
    formState.errors = errors;
    return Object.keys(errors).length === 0;
  }

  function renderConfetti() {
    const colors = ["#3B82C4", "#F59E0B", "#F97316", "#16A34A", "#60A5FA"];
    return Array.from({ length: 24 })
      .map((_, i) => {
        const left = (i * 4.2) % 100;
        const delay = (i % 7) * 0.08;
        const color = colors[i % colors.length];
        return `<span class="confetti-piece" style="left:${left}%;background:${color};animation-delay:${delay}s;"></span>`;
      })
      .join("");
  }

  function renderFormCard() {
    if (formState.lastDonation) {
      const d = formState.lastDonation;
      return `
        <article class="card confetti-stage">
          ${renderConfetti()}
          <div style="position:relative;z-index:1;">
            <div style="display:inline-grid;place-items:center;width:64px;height:64px;border-radius:50%;background:var(--color-success-soft);color:var(--color-success-text);margin:0 auto 14px;">
              ${icons.check(32)}
            </div>
            <h2 class="heading-lg">Thank you, ${escapeHtml(d.donorName)}!</h2>
            <p class="text-body mt-2">
              Your donation of <strong>${d.quantity} ${escapeHtml(d.itemType)}</strong> (${escapeHtml(d.donationId)}) has been logged at <strong>${escapeHtml(d.collectionPoint)}</strong> and is now live for volunteers to claim.
            </p>
            <div class="flex flex-wrap justify-center gap-3 mt-6">
              <button type="button" class="btn btn-primary btn-lg" data-donate-again>
                ${icons.plus()}
                <span>Donate again</span>
              </button>
            </div>
          </div>
        </article>
      `;
    }

    const stepsMeta = [
      { id: 1, label: "Items" },
      { id: 2, label: "Location" },
      { id: 3, label: "Review" }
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
            <h2 class="heading-md mb-3">Choose winter item</h2>
            <div class="item-picker-grid" role="radiogroup" aria-label="Item type">
              <button type="button" class="item-picker-card ${formState.itemType === "Blankets" ? "is-selected" : ""}" data-pick-item="Blankets" role="radio" aria-checked="${formState.itemType === "Blankets"}">
                ${illustrations.blanket()}
                <span class="heading-sm">Blankets</span>
                <span class="text-xs text-muted">Thermal & woollen</span>
              </button>
              <button type="button" class="item-picker-card ${formState.itemType === "Jackets" ? "is-selected" : ""}" data-pick-item="Jackets" role="radio" aria-checked="${formState.itemType === "Jackets"}">
                ${illustrations.jacket()}
                <span class="heading-sm">Jackets</span>
                <span class="text-xs text-muted">Coats & sweaters</span>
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
                  (q) => `<button type="button" class="chip ${Number(formState.quantity) === q ? "is-active" : ""}" data-qty-preset="${q}">+${q}</button>`
                ).join("")}
              </div>
            </div>
            <div class="field-error" role="alert">${escapeHtml(formState.errors.quantity || "")}</div>
          </div>

          <div class="flex justify-between gap-3">
            <span></span>
            <button type="button" class="btn btn-primary btn-lg" data-next-step="2">
              <span>Continue to Location</span>
              ${icons.chevronRight()}
            </button>
          </div>
        </div>
      `;
    } else if (formState.step === 2) {
      bodyHtml = `
        <div class="flex-col gap-4">
          <h2 class="heading-md">Where are you donating from?</h2>
          <div class="field">
            <div class="float-field">
              <input id="donor-name-input" type="text" class="float-input ${formState.errors.donorName ? "is-invalid" : ""}" placeholder=" " value="${escapeHtml(formState.donorName)}">
              <label for="donor-name-input" class="float-label">Your Name</label>
            </div>
            <div class="field-error" role="alert">${escapeHtml(formState.errors.donorName || "")}</div>
          </div>

          <div class="field">
            <div class="float-field">
              <input id="donor-loc-input" type="text" class="float-input ${formState.errors.location ? "is-invalid" : ""}" placeholder=" " value="${escapeHtml(formState.location)}">
              <label for="donor-loc-input" class="float-label">Drop-off / Pickup Location (Coimbatore)</label>
            </div>
            <div class="field-error" role="alert">${escapeHtml(formState.errors.location || "")}</div>
          </div>

          <div>
            <span class="text-xs text-muted">Quick select Coimbatore area:</span>
            <div class="flex flex-wrap gap-2 mt-2">
              ${COIMBATORE_AREAS.map(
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
              <span>Review Donation</span>
              ${icons.chevronRight()}
            </button>
          </div>
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="flex-col gap-5">
          <h2 class="heading-md">Review & confirm</h2>
          <div class="card" style="background:var(--bg-surface-2);">
            <div class="flex flex-col gap-3">
              <div class="flex justify-between">
                <span class="text-secondary">Item</span>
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
              ${formState.submitting ? '<span class="spinner" aria-hidden="true"></span><span>Submitting...</span>' : `${icons.check()}<span>Submit Donation</span>`}
            </button>
          </div>
        </div>
      `;
    }

    return `
      <article class="card">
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

    const timelineHtml = myDonations.length
      ? `
        <div class="timeline">
          ${myDonations
            .slice(0, 8)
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
          title: "No donations yet",
          message: "Your winter gear drop-offs will appear here with collection hub details."
        });

    return `
      <div class="flex-col gap-5">
        <article class="card" style="background:var(--bg-warm-tint);border-color:rgba(245,158,11,0.3);">
          <div class="flex items-center justify-between">
            <div>
              <span class="badge badge-warning">Personal Impact</span>
              <h2 class="heading-md mt-2">Your Warmth Footprint</h2>
            </div>
            <div style="color:var(--brand-orange);">${icons.flame(28)}</div>
          </div>
          <div class="grid-2 mt-4">
            <div>
              <div class="kpi-value tabular-nums">${formatNumber(totalItems)}</div>
              <div class="text-xs text-secondary">Items donated</div>
            </div>
            <div>
              <div class="kpi-value tabular-nums">${formatNumber(peopleWarmed)}</div>
              <div class="text-xs text-secondary">Est. people warmed</div>
            </div>
          </div>
        </article>

        <article class="card">
          <div class="flex items-center justify-between mb-4">
            <h2 class="heading-md">My Donations</h2>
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
      <div class="split-layout">
        <div>${renderFormCard()}</div>
        <div>${renderSideColumn(state)}</div>
      </div>
    `;
  }

  function renderSideOnly() {
    if (destroyed) return;
    const sideWrap = container.querySelector(".split-layout > div:last-child");
    if (sideWrap) {
      sideWrap.innerHTML = renderSideColumn(store.getState());
    }
  }

  async function handleSubmit() {
    if (formState.submitting || destroyed) return;
    if (!validateStep(1) || !validateStep(2)) {
      formState.step = formState.errors.quantity ? 1 : 2;
      render();
      return;
    }

    formState.submitting = true;
    render();

    try {
      const created = await api.createDonation({
        donorName: formState.donorName.trim(),
        location: formState.location.trim(),
        itemType: formState.itemType,
        quantity: Number(formState.quantity)
      });
      if (destroyed) return;
      formState.lastDonation = created;
      formState.submitting = false;
      render();
      store.setDonorName(formState.donorName.trim());
      toast({
        title: "Donation logged!",
        message: `${created.quantity} ${created.itemType} added at ${created.collectionPoint}.`,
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

  function onClick(e) {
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

    const areaChip = e.target.closest("[data-area-chip]");
    if (areaChip) {
      formState.location = areaChip.dataset.areaChip;
      formState.errors.location = "";
      render();
      return;
    }

    const nextBtn = e.target.closest("[data-next-step]");
    if (nextBtn) {
      const currentStep = formState.step;
      if (validateStep(currentStep)) {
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

    if (e.target.closest("[data-submit-donation]")) {
      handleSubmit();
      return;
    }

    if (e.target.closest("[data-donate-again]")) {
      formState.lastDonation = null;
      formState.step = 1;
      formState.errors = {};
      render();
    }
  }

  function onInput(e) {
    if (e.target.id === "donor-qty-input") {
      formState.quantity = e.target.value;
      formState.errors.quantity = "";
    } else if (e.target.id === "donor-name-input") {
      formState.donorName = e.target.value;
      formState.errors.donorName = "";
    } else if (e.target.id === "donor-loc-input") {
      formState.location = e.target.value;
      formState.errors.location = "";
    }
  }

  container.addEventListener("click", onClick);
  container.addEventListener("input", onInput);
  const unsub = store.subscribe(() => {
    if (!formState.submitting) renderSideOnly();
  });
  render();

  return () => {
    destroyed = true;
    container.removeEventListener("click", onClick);
    container.removeEventListener("input", onInput);
    unsub();
  };
}
