/**
 * Blanket Run — Shelter Page (#/shelter)
 * Request submission with urgency segmented control, approval/delivery flow stepper,
 * partial fulfilment bars, mid-route edit modal/sheet, and live incoming volunteer ETAs.
 */

import * as api from "../api.js";
import * as store from "../store.js";
import { icons } from "../icons.js";
import { evaluateCompliance, SAMPLE_COMPLIANCE_APPLICATIONS } from "../compliance.js";
import { toast, openModal, emptyState } from "../ui.js";
import { escapeHtml, formatRelativeTime } from "../utils.js";

function computeFlowStep(req, matchedBundles) {
  if (req.status === "FULFILLED") return 5;
  const hasDelivering = matchedBundles.some((b) => b.status === "PICKED_UP");
  if (hasDelivering) return 4;
  const hasClaimed = matchedBundles.some((b) => b.status === "CLAIMED");
  if (hasClaimed) return 3;
  if (req.approvalStatus === "APPROVED") return 2;
  return 1;
}

function urgencyBadge(urgency) {
  if (urgency === "URGENT") return `<span class="badge badge-danger">URGENT</span>`;
  if (urgency === "MEDIUM") return `<span class="badge badge-warning">MEDIUM</span>`;
  return `<span class="badge badge-neutral">LOW</span>`;
}

function approvalBadge(approvalStatus) {
  if (approvalStatus === "APPROVED") return `<span class="badge badge-success">Approved</span>`;
  if (approvalStatus === "REJECTED") return `<span class="badge badge-danger">Rejected</span>`;
  return `<span class="badge badge-warning">Pending admin approval</span>`;
}

export function mount(container) {
  let destroyed = false;
  const initLoc = store.getState().userLocation;

  const formState = {
    shelterName: "",
    location:
      initLoc?.status === "granted" && initLoc.label
        ? initLoc.label
        : "Ukkadam, Coimbatore 641001",
    itemType: "Blankets",
    quantity: 25,
    urgency: "URGENT",
    kycExpanded: true,
    entityType: "Trust",
    regNumber: "",
    darpanId: "",
    panNumber: "",
    cert80g: "",
    cert12a: "",
    bankAccountName: "",
    bankAccountNumber: "",
    ifsc: "",
    contactInfo: "",
    extractedDocumentTexts: "",
    submitting: false,
    filterShelter: "ALL",
    errors: {}
  };

  function validateForm() {
    const errors = {};
    const name = String(formState.shelterName || "").trim();
    const loc = String(formState.location || "").trim();
    const qty = Number(formState.quantity);

    if (!name || name.length < 2) errors.shelterName = "Enter the shelter name (min 2 chars).";
    if (!loc || loc.length < 3) errors.location = "Enter the Coimbatore shelter location.";
    if (!Number.isFinite(qty) || !Number.isInteger(qty) || qty <= 0) {
      errors.quantity = "Quantity must be a whole number above 0.";
    } else if (qty > 5000) {
      errors.quantity = "Maximum 5,000 items per request.";
    }

    formState.errors = errors;
    return Object.keys(errors).length === 0;
  }

  function openEditRequestDialog(req) {
    let editQty = Number(req.quantity);
    let editUrgency = req.urgency || "MEDIUM";
    let saving = false;

    const contentEl = document.createElement("div");
    contentEl.className = "flex-col gap-4";
    contentEl.innerHTML = `
      <p class="text-sm text-secondary">
        Editing <strong>${escapeHtml(req.shelterName)}</strong> (${escapeHtml(req.requestId)}). If a volunteer is already on route, they will receive an orange <strong>Needs review</strong> alert immediately.
      </p>
      <div class="field">
        <label for="edit-req-qty" class="heading-sm">Updated Quantity (${escapeHtml(req.itemType)})</label>
        <div class="qty-stepper mt-1">
          <button type="button" class="qty-stepper-btn" data-edit-delta="-5" aria-label="Decrease by 5">-5</button>
          <input id="edit-req-qty" type="number" class="qty-stepper-input" value="${editQty}" min="1" max="5000">
          <button type="button" class="qty-stepper-btn" data-edit-delta="5" aria-label="Increase by 5">+5</button>
        </div>
        <div class="field-error" data-edit-err role="alert"></div>
      </div>
      <div class="field">
        <span class="heading-sm">Urgency</span>
        <div class="segmented mt-1" role="radiogroup" aria-label="Edit urgency">
          ${["LOW", "MEDIUM", "URGENT"]
            .map(
              (u) => `<button type="button" class="segmented-btn ${u === "URGENT" ? "is-urgent" : ""} ${editUrgency === u ? "is-active" : ""}" data-edit-urg="${u}">${u}</button>`
            )
            .join("")}
        </div>
      </div>
    `;

    const footer = `
      <button type="button" class="btn btn-secondary" data-edit-cancel>Cancel</button>
      <button type="button" class="btn btn-warm" data-edit-save>Save changes</button>
    `;

    const dlg = openModal({
      title: `Edit ${req.requestId}`,
      content: contentEl,
      footer
    });

    const qtyInput = contentEl.querySelector("#edit-req-qty");
    const errEl = contentEl.querySelector("[data-edit-err]");

    contentEl.addEventListener("click", (e) => {
      const deltaBtn = e.target.closest("[data-edit-delta]");
      if (deltaBtn) {
        editQty = Math.max(1, (Number(qtyInput.value) || 0) + Number(deltaBtn.dataset.editDelta));
        qtyInput.value = String(editQty);
        errEl.textContent = "";
      }
      const urgBtn = e.target.closest("[data-edit-urg]");
      if (urgBtn) {
        editUrgency = urgBtn.dataset.editUrg;
        contentEl.querySelectorAll("[data-edit-urg]").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.editUrg === editUrgency);
        });
      }
    });

    dlg.element.querySelector("[data-edit-cancel]")?.addEventListener("click", () => dlg.close());
    const saveBtn = dlg.element.querySelector("[data-edit-save]");
    saveBtn?.addEventListener("click", async () => {
      if (saving) return;
      const val = Number(qtyInput.value);
      if (!Number.isFinite(val) || !Number.isInteger(val) || val <= 0 || val > 5000) {
        errEl.textContent = "Enter a valid whole number between 1 and 5,000.";
        return;
      }
      saving = true;
      saveBtn.disabled = true;
      saveBtn.innerHTML = `<span class="spinner"></span><span>Saving...</span>`;
      try {
        await api.updateRequest(req.requestId, { quantity: val, urgency: editUrgency });
        toast({
          title: "Request updated",
          message: "Volunteers on route will be notified",
          type: "warning"
        });
        dlg.close();
        await store.syncAll({ silent: true });
      } catch (err) {
        saving = false;
        saveBtn.disabled = false;
        saveBtn.textContent = "Save changes";
        toast({ title: "Update failed", message: err.message, type: "danger" });
      }
    });
  }

  function renderRequestCard(req, allBundles) {
    const matched = allBundles.filter((b) => b.requestId === req.requestId);
    const activeMatched = matched.filter((b) => b.status === "CLAIMED" || b.status === "PICKED_UP");
    const step = computeFlowStep(req, matched);
    const qty = Number(req.quantity) || 0;
    const fulfilled = Number(req.fulfilledQuantity) || 0;
    const remaining = Math.max(0, qty - fulfilled);
    const pct = qty > 0 ? Math.min(100, Math.round((fulfilled / qty) * 100)) : 0;

    const steps = ["Submitted", "Approved", "Matched", "Delivering", "Fulfilled"];

    return `
      <article class="card flex-col gap-4">
        <div class="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div class="flex items-center flex-wrap gap-2">
              <h3 class="heading-md">${escapeHtml(req.shelterName)}</h3>
              ${urgencyBadge(req.urgency)}
              ${approvalBadge(req.approvalStatus)}
              ${
                req.complianceProfile
                  ? (() => {
                      const comp = evaluateCompliance(req.complianceProfile);
                      const cls =
                        comp.recommendedStatus === "READY FOR APPROVAL"
                          ? "badge-success"
                          : comp.recommendedStatus === "REJECT - HIGH RISK"
                          ? "badge-danger"
                          : "badge-warning";
                      return `<span class="badge ${cls}">KYC ${comp.score}/5</span>`;
                    })()
                  : ""
              }
            </div>
            <div class="text-xs text-muted mt-1">
              ${escapeHtml(req.requestId)} • ${escapeHtml(req.location)} • Updated ${formatRelativeTime(req.updatedAt)}
            </div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-edit-req="${escapeHtml(req.requestId)}">
            ${icons.edit(15)}
            <span>Edit</span>
          </button>
        </div>

        <!-- Partial fulfilment progress -->
        <div>
          <div class="flex items-center justify-between text-sm mb-2">
            <span><strong>${escapeHtml(req.itemType)}</strong> • ${fulfilled} of ${qty} covered</span>
            <span class="text-xs font-weight-bold text-secondary tabular-nums">
              ${remaining > 0 ? `${remaining} still needed` : "Fully covered"}
            </span>
          </div>
          <div class="progress-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
            <div class="progress-fill" style="width:${pct}%;"></div>
          </div>
        </div>

        <!-- Status Flow Stepper -->
        <div class="flow-stepper" aria-label="Request progress">
          ${steps
            .map((label, idx) => {
              const num = idx + 1;
              const cls = num < step || (step === 5 && num === 5) ? "is-done" : num === step ? "is-current" : "";
              return `
                <div class="flow-step ${cls}">
                  <span class="flow-node">${num < step || step === 5 ? icons.check(12) : num}</span>
                  <span class="text-xs">${label}</span>
                </div>
              `;
            })
            .join("")}
        </div>

        <!-- Incoming Volunteers -->
        ${
          activeMatched.length
            ? `
          <div class="flex-col gap-2" style="padding:12px;border-radius:14px;background:var(--bg-surface-2);">
            <div class="text-xs text-muted" style="font-weight:700;">INCOMING VOLUNTEERS</div>
            ${activeMatched
              .map((b) => {
                const eta = Math.max(4, Math.round((Number(b.distanceKm) || 2) * 5));
                const actionTxt = b.status === "PICKED_UP" ? "En route to you" : "Picking up at hub";
                return `
                  <div class="flex items-center justify-between flex-wrap gap-2 text-sm">
                    <span><strong>${escapeHtml(b.volunteerName)}</strong> (${b.quantity} ${escapeHtml(b.itemType)}) • ${actionTxt}</span>
                    <span class="badge badge-frost tabular-nums">ETA ~${eta} mins</span>
                  </div>
                `;
              })
              .join("")}
          </div>
        `
            : ""
        }
      </article>
    `;
  }

  function render() {
    const state = store.getState();
    const shelterNames = Array.from(new Set((state.requests || []).map((r) => r.shelterName)));
    const filteredReqs = (state.requests || []).filter(
      (r) => formState.filterShelter === "ALL" || r.shelterName === formState.filterShelter
    );

    const html = `
      <div class="split-layout">
        <!-- Request Form -->
        <article class="card">
          <h2 class="heading-lg mb-1">Request Winter Supplies</h2>
          <p class="text-sm text-secondary mb-4">New requests start as <strong>Pending admin approval</strong> before volunteers see them.</p>

          <form class="flex-col gap-4" data-shelter-form novalidate>
            <div class="field">
              <div class="float-field">
                <input id="sh-name" type="text" class="float-input ${formState.errors.shelterName ? "is-invalid" : ""}" placeholder=" " value="${escapeHtml(formState.shelterName)}">
                <label for="sh-name" class="float-label">Shelter Name</label>
              </div>
              <div class="field-error" role="alert">${escapeHtml(formState.errors.shelterName || "")}</div>
            </div>

            <div class="field">
              <div class="float-field">
                <input id="sh-loc" type="text" class="float-input ${formState.errors.location ? "is-invalid" : ""}" placeholder=" " value="${escapeHtml(formState.location)}">
                <label for="sh-loc" class="float-label">Shelter Location</label>
              </div>
              <div class="flex items-center justify-between flex-wrap gap-2 mt-1">
                <div class="field-error" role="alert">${escapeHtml(formState.errors.location || "")}</div>
                <button type="button" class="chip" data-sh-use-loc>${icons.navigation(14)}<span>Use my current location</span></button>
              </div>
            </div>

            <div class="field">
              <span class="heading-sm">Item Needed</span>
              <div class="segmented mt-1" role="radiogroup" aria-label="Item type">
                <button type="button" class="segmented-btn ${formState.itemType === "Blankets" ? "is-active" : ""}" data-sh-item="Blankets">Blankets</button>
                <button type="button" class="segmented-btn ${formState.itemType === "Jackets" ? "is-active" : ""}" data-sh-item="Jackets">Jackets</button>
              </div>
            </div>

            <div class="field">
              <label for="sh-qty" class="heading-sm">Quantity Needed</label>
              <div class="qty-stepper mt-1">
                <button type="button" class="qty-stepper-btn" data-sh-delta="-5" aria-label="Decrease quantity by 5">-5</button>
                <input id="sh-qty" type="number" class="qty-stepper-input" value="${escapeHtml(formState.quantity)}" min="1" max="5000">
                <button type="button" class="qty-stepper-btn" data-sh-delta="5" aria-label="Increase quantity by 5">+5</button>
              </div>
              <div class="field-error" role="alert">${escapeHtml(formState.errors.quantity || "")}</div>
            </div>

            <div class="field">
              <span class="heading-sm">Urgency Level</span>
              <div class="segmented mt-1" role="radiogroup" aria-label="Urgency">
                ${["LOW", "MEDIUM", "URGENT"]
                  .map(
                    (u) => `<button type="button" class="segmented-btn ${u === "URGENT" ? "is-urgent" : ""} ${formState.urgency === u ? "is-active" : ""}" data-sh-urg="${u}">${u}</button>`
                  )
                  .join("")}
              </div>
            </div>

            <!-- Indian NGO / Shelter KYC & Document Verification Section -->
            <div class="card" style="background:var(--bg-surface-2);padding:14px;border-radius:14px;">
              <div class="flex items-center justify-between flex-wrap gap-2">
                <div class="flex items-center gap-2">
                  ${icons.shield(16)}
                  <strong class="heading-sm">NGO / Shelter Compliance & KYC</strong>
                </div>
                <button type="button" class="btn btn-ghost btn-sm" data-sh-toggle-kyc>
                  ${formState.kycExpanded ? "Hide KYC Fields" : "Show KYC Fields"}
                </button>
              </div>
              ${
                formState.kycExpanded
                  ? `
                <div class="flex-col gap-3 mt-3">
                  <div class="flex flex-wrap gap-2">
                    <button type="button" class="chip" data-sh-load-sample="0">Fill Clean Trust Sample</button>
                    <button type="button" class="chip" data-sh-load-sample="2">Fill High-Risk PAN Sample</button>
                  </div>

                  <div class="grid-2">
                    <div class="field">
                      <label for="sh-entity" class="text-xs text-muted" style="font-weight:700;">Entity Type</label>
                      <select id="sh-entity" class="input-plain mt-1">
                        <option value="Trust" ${formState.entityType === "Trust" ? "selected" : ""}>Trust</option>
                        <option value="Society" ${formState.entityType === "Society" ? "selected" : ""}>Society</option>
                        <option value="Section 8 Company" ${formState.entityType === "Section 8 Company" ? "selected" : ""}>Section 8 Company</option>
                      </select>
                    </div>
                    <div class="field">
                      <label for="sh-pan" class="text-xs text-muted" style="font-weight:700;">Organizational PAN (4th char T/A/C)</label>
                      <input id="sh-pan" type="text" class="input-plain mt-1" placeholder="AABTS4921K" value="${escapeHtml(formState.panNumber)}">
                    </div>
                  </div>

                  <div class="grid-2">
                    <div class="field">
                      <label for="sh-reg" class="text-xs text-muted" style="font-weight:700;">Registration Number</label>
                      <input id="sh-reg" type="text" class="input-plain mt-1" placeholder="TN-CBE-TR-2019-0418" value="${escapeHtml(formState.regNumber)}">
                    </div>
                    <div class="field">
                      <label for="sh-darpan" class="text-xs text-muted" style="font-weight:700;">NGO Darpan ID</label>
                      <input id="sh-darpan" type="text" class="input-plain mt-1" placeholder="TN/2020/0264819" value="${escapeHtml(formState.darpanId)}">
                    </div>
                  </div>

                  <div class="grid-2">
                    <div class="field">
                      <label for="sh-80g" class="text-xs text-muted" style="font-weight:700;">80G Certificate No.</label>
                      <input id="sh-80g" type="text" class="input-plain mt-1" placeholder="AABTS4921KF20221" value="${escapeHtml(formState.cert80g)}">
                    </div>
                    <div class="field">
                      <label for="sh-12a" class="text-xs text-muted" style="font-weight:700;">12A Certificate No.</label>
                      <input id="sh-12a" type="text" class="input-plain mt-1" placeholder="AABTS4921KE20214" value="${escapeHtml(formState.cert12a)}">
                    </div>
                  </div>

                  <div class="grid-2">
                    <div class="field">
                      <label for="sh-bank-name" class="text-xs text-muted" style="font-weight:700;">Bank Account Holder Name</label>
                      <input id="sh-bank-name" type="text" class="input-plain mt-1" placeholder="Organization account name" value="${escapeHtml(formState.bankAccountName)}">
                    </div>
                    <div class="field">
                      <label for="sh-bank-ifsc" class="text-xs text-muted" style="font-weight:700;">Account No. & IFSC</label>
                      <div class="flex gap-2 mt-1">
                        <input id="sh-bank-num" type="text" class="input-plain" placeholder="Account No." value="${escapeHtml(formState.bankAccountNumber)}">
                        <input id="sh-bank-ifsc" type="text" class="input-plain" placeholder="IFSC" style="max-width:130px;" value="${escapeHtml(formState.ifsc)}">
                      </div>
                    </div>
                  </div>

                  <div class="field">
                    <label for="sh-contact" class="text-xs text-muted" style="font-weight:700;">Authorized Contact (Phone / Email)</label>
                    <input id="sh-contact" type="text" class="input-plain mt-1" placeholder="+91 98422 77810 / trustee@org.in" value="${escapeHtml(formState.contactInfo)}">
                  </div>

                  <div class="field">
                    <label for="sh-ocr" class="text-xs text-muted" style="font-weight:700;">Uploaded Documents OCR / Extracted Text</label>
                    <textarea id="sh-ocr" rows="3" class="input-plain mt-1" placeholder="Paste extracted OCR text from Registration Certificate, PAN Card, 80G/12A & Cancelled Cheque...">${escapeHtml(formState.extractedDocumentTexts)}</textarea>
                  </div>
                </div>
              `
                  : `<p class="text-xs text-muted mt-2">Expand to attach PAN, NGO Darpan ID, 12A/80G, and Bank Cheque details for automated Admin pre-verification.</p>`
              }
            </div>

            <button type="submit" class="btn btn-primary btn-lg mt-2" ${formState.submitting ? "disabled" : ""}>
              ${formState.submitting ? '<span class="spinner"></span><span>Submitting...</span>' : `${icons.shelter()}<span>Submit Shelter Request</span>`}
            </button>
          </form>
        </article>

        <!-- My Requests List -->
        <div class="flex-col gap-4">
          <div class="flex items-center justify-between flex-wrap gap-2">
            <h2 class="heading-lg">My Requests</h2>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="chip ${formState.filterShelter === "ALL" ? "is-active" : ""}" data-filter-shelter="ALL">All</button>
              ${shelterNames
                .slice(0, 4)
                .map(
                  (name) => `<button type="button" class="chip ${formState.filterShelter === name ? "is-active" : ""}" data-filter-shelter="${escapeHtml(name)}">${escapeHtml(name)}</button>`
                )
                .join("")}
            </div>
          </div>

          ${
            filteredReqs.length
              ? filteredReqs.map((r) => renderRequestCard(r, state.bundles || [])).join("")
              : emptyState({
                  title: "No requests match this filter",
                  message: "Submit a shelter supply request on the left or choose All."
                })
          }
        </div>
      </div>
    `;

    container.innerHTML = html;
  }

  let lastListSig = "";

  function computeListSig(state) {
    return JSON.stringify([
      formState.filterShelter,
      (state.requests || []).map((r) => [
        r.requestId,
        r.shelterName,
        r.location,
        r.itemType,
        r.quantity,
        r.fulfilledQuantity,
        r.urgency,
        r.approvalStatus,
        r.status,
        r.updatedAt
      ]),
      (state.bundles || []).map((b) => [b.bundleId, b.requestId, b.status, b.quantity, b.volunteerName])
    ]);
  }

  function renderListOnly(force = false) {
    if (destroyed) return;
    const state = store.getState();
    if (!state.authSession) return;
    const nextSig = computeListSig(state);
    if (!force && nextSig === lastListSig) return;
    lastListSig = nextSig;
    const shelterNames = Array.from(new Set((state.requests || []).map((r) => r.shelterName)));
    const filteredReqs = (state.requests || []).filter(
      (r) => formState.filterShelter === "ALL" || r.shelterName === formState.filterShelter
    );
    const listWrap = container.querySelector(".split-layout > div:last-child");
    if (!listWrap) return;
    listWrap.innerHTML = `
      <div class="flex items-center justify-between flex-wrap gap-2">
        <h2 class="heading-lg">My Requests</h2>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="chip ${formState.filterShelter === "ALL" ? "is-active" : ""}" data-filter-shelter="ALL">All</button>
          ${shelterNames
            .slice(0, 4)
            .map(
              (name) => `<button type="button" class="chip ${formState.filterShelter === name ? "is-active" : ""}" data-filter-shelter="${escapeHtml(name)}">${escapeHtml(name)}</button>`
            )
            .join("")}
        </div>
      </div>

      ${
        filteredReqs.length
          ? filteredReqs.map((r) => renderRequestCard(r, state.bundles || [])).join("")
          : emptyState({
              title: "No requests match this filter",
              message: "Submit a shelter supply request on the left or choose All."
            })
      }
    `;
  }

  async function onSubmit(e) {
    const form = e.target.closest("[data-shelter-form]");
    if (!form) return;
    e.preventDefault();
    if (formState.submitting || destroyed) return;
    if (!validateForm()) {
      render();
      return;
    }

    formState.submitting = true;
    render();

    try {
      const uLoc = store.getState().userLocation;
      const hasKycFields =
        formState.panNumber.trim() ||
        formState.regNumber.trim() ||
        formState.darpanId.trim() ||
        formState.extractedDocumentTexts.trim();
      const created = await api.createRequest({
        shelterName: formState.shelterName.trim(),
        location: formState.location.trim(),
        itemType: formState.itemType,
        quantity: Number(formState.quantity),
        urgency: formState.urgency,
        ...(uLoc?.status === "granted" && uLoc.lat != null ? { lat: uLoc.lat, lng: uLoc.lng } : {}),
        ...(hasKycFields
          ? {
              complianceProfile: {
                orgName: formState.shelterName.trim(),
                entityType: formState.entityType,
                regNumber: formState.regNumber.trim(),
                darpanId: formState.darpanId.trim(),
                panNumber: formState.panNumber.trim().toUpperCase(),
                cert80g: formState.cert80g.trim(),
                cert12a: formState.cert12a.trim(),
                bankAccountName: formState.bankAccountName.trim(),
                bankAccountNumber: formState.bankAccountNumber.trim(),
                ifsc: formState.ifsc.trim().toUpperCase(),
                address: formState.location.trim(),
                contactInfo: formState.contactInfo.trim(),
                extractedDocumentTexts: formState.extractedDocumentTexts.trim()
              }
            }
          : {})
      });
      if (destroyed) return;
      formState.submitting = false;
      formState.shelterName = "";
      formState.filterShelter = "ALL";
      render();
      toast({
        title: "Request submitted",
        message: `${created.shelterName} (${created.requestId}) is pending admin approval.`,
        type: "success"
      });
      await store.syncAll({ silent: true });
    } catch (err) {
      if (destroyed) return;
      formState.submitting = false;
      toast({ title: "Submission failed", message: err.message, type: "danger" });
      render();
    }
  }

  function onClick(e) {
    const loadSampleBtn = e.target.closest("[data-sh-load-sample]");
    if (loadSampleBtn) {
      const sample = SAMPLE_COMPLIANCE_APPLICATIONS[Number(loadSampleBtn.dataset.shLoadSample)];
      if (sample) {
        formState.shelterName = sample.orgName;
        formState.location = sample.address;
        formState.entityType = sample.entityType;
        formState.regNumber = sample.regNumber;
        formState.darpanId = sample.darpanId;
        formState.panNumber = sample.panNumber;
        formState.cert80g = sample.cert80g;
        formState.cert12a = sample.cert12a;
        formState.bankAccountName = sample.bankAccountName;
        formState.bankAccountNumber = sample.bankAccountNumber;
        formState.ifsc = sample.ifsc;
        formState.contactInfo = sample.contactInfo;
        formState.extractedDocumentTexts = sample.extractedDocumentTexts;
        formState.errors = {};
        render();
      }
      return;
    }
    if (e.target.closest("[data-sh-toggle-kyc]")) {
      formState.kycExpanded = !formState.kycExpanded;
      render();
      return;
    }
    if (e.target.closest("[data-sh-use-loc]")) {
      store.requestUserLocation().then((loc) => {
        if (!destroyed && loc?.status === "granted" && loc.label) {
          formState.location = loc.label;
          formState.errors.location = "";
          render();
        }
      });
      return;
    }
    const itemBtn = e.target.closest("[data-sh-item]");
    if (itemBtn) {
      formState.itemType = itemBtn.dataset.shItem;
      render();
      return;
    }
    const urgBtn = e.target.closest("[data-sh-urg]");
    if (urgBtn) {
      formState.urgency = urgBtn.dataset.shUrg;
      render();
      return;
    }
    const deltaBtn = e.target.closest("[data-sh-delta]");
    if (deltaBtn) {
      formState.quantity = Math.max(1, (Number(formState.quantity) || 0) + Number(deltaBtn.dataset.shDelta));
      formState.errors.quantity = "";
      render();
      return;
    }
    const filterBtn = e.target.closest("[data-filter-shelter]");
    if (filterBtn) {
      formState.filterShelter = filterBtn.dataset.filterShelter;
      render();
      return;
    }
    const editBtn = e.target.closest("[data-edit-req]");
    if (editBtn) {
      const req = (store.getState().requests || []).find((r) => r.requestId === editBtn.dataset.editReq);
      if (req) openEditRequestDialog(req);
    }
  }

  function onInput(e) {
    if (e.target.id === "sh-name") {
      formState.shelterName = e.target.value;
      formState.errors.shelterName = "";
    } else if (e.target.id === "sh-loc") {
      formState.location = e.target.value;
      formState.errors.location = "";
    } else if (e.target.id === "sh-qty") {
      formState.quantity = e.target.value;
      formState.errors.quantity = "";
    } else if (e.target.id === "sh-entity") {
      formState.entityType = e.target.value;
    } else if (e.target.id === "sh-pan") {
      formState.panNumber = e.target.value;
    } else if (e.target.id === "sh-reg") {
      formState.regNumber = e.target.value;
    } else if (e.target.id === "sh-darpan") {
      formState.darpanId = e.target.value;
    } else if (e.target.id === "sh-80g") {
      formState.cert80g = e.target.value;
    } else if (e.target.id === "sh-12a") {
      formState.cert12a = e.target.value;
    } else if (e.target.id === "sh-bank-name") {
      formState.bankAccountName = e.target.value;
    } else if (e.target.id === "sh-bank-num") {
      formState.bankAccountNumber = e.target.value;
    } else if (e.target.id === "sh-bank-ifsc") {
      formState.ifsc = e.target.value;
    } else if (e.target.id === "sh-contact") {
      formState.contactInfo = e.target.value;
    } else if (e.target.id === "sh-ocr") {
      formState.extractedDocumentTexts = e.target.value;
    }
  }

  container.addEventListener("submit", onSubmit);
  container.addEventListener("click", onClick);
  container.addEventListener("input", onInput);
  const unsub = store.subscribe(() => {
    if (!formState.submitting) renderListOnly();
  });
  render();

  return () => {
    destroyed = true;
    container.removeEventListener("submit", onSubmit);
    container.removeEventListener("click", onClick);
    container.removeEventListener("input", onInput);
    unsub();
  };
}
