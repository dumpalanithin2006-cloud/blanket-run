/**
 * Blanket Run — Admin Operations Console (#/admin)
 * KPI sparklines, 3 animated SVG charts, Shelter Approvals queue with Undo toast,
 * sortable/filterable/paginated tables with debounced search & CSV export,
 * Stock Heat Grid, Audit Timeline, and Demo Tools (including 20-parallel-claims proof panel).
 */

import * as api from "../api.js";
import * as store from "../store.js";
import { icons } from "../icons.js";
import { renderLineChart, renderDonutChart, renderBarChart, renderSparkline } from "../charts.js";
import { getStockLevelColor } from "../map.js";
import { toast, confirmDialog, emptyState, openModal } from "../ui.js";
import {
  evaluateCompliance,
  formatComplianceSummaryText,
  SAMPLE_COMPLIANCE_APPLICATIONS
} from "../compliance.js";
import {
  animateCountUp,
  debounce,
  downloadCsv,
  escapeHtml,
  formatRelativeTime,
  isStale,
  toCsv,
  uuid
} from "../utils.js";

const PAGE_SIZE = 5;

export function mount(container) {
  let destroyed = false;
  let tableTab = "requests"; // requests | pickups | donations
  let searchQuery = "";
  let statusFilter = "ALL";
  let sortCol = "updatedAt";
  let sortDir = "desc";
  let currentPage = 1;
  let demoBusy = false;
  let proofResult = null;

  function renderTableRows(state) {
    let rows = [];
    const q = searchQuery.trim().toLowerCase();

    if (tableTab === "requests") {
      rows = (state.requests || []).filter((r) => {
        if (statusFilter !== "ALL" && r.approvalStatus !== statusFilter && r.status !== statusFilter) return false;
        if (!q) return true;
        return (
          r.requestId.toLowerCase().includes(q) ||
          r.shelterName.toLowerCase().includes(q) ||
          r.location.toLowerCase().includes(q) ||
          r.itemType.toLowerCase().includes(q)
        );
      });
    } else if (tableTab === "pickups") {
      rows = (state.bundles || []).filter((b) => {
        if (statusFilter !== "ALL" && b.status !== statusFilter) return false;
        if (!q) return true;
        return (
          b.bundleId.toLowerCase().includes(q) ||
          b.collectionPoint.toLowerCase().includes(q) ||
          (b.volunteerName || "").toLowerCase().includes(q) ||
          (b.shelterName || "").toLowerCase().includes(q)
        );
      });
    } else {
      rows = (state.donations || []).filter((d) => {
        if (statusFilter !== "ALL" && d.itemType !== statusFilter) return false;
        if (!q) return true;
        return (
          d.donationId.toLowerCase().includes(q) ||
          d.donorName.toLowerCase().includes(q) ||
          d.location.toLowerCase().includes(q) ||
          d.itemType.toLowerCase().includes(q)
        );
      });
    }

    rows = [...rows].sort((a, b) => {
      const av = a[sortCol] ?? a.createdAt ?? a.updatedAt ?? "";
      const bv = b[sortCol] ?? b.createdAt ?? b.updatedAt ?? "";
      if (typeof av === "number" && typeof bv === "number") {
        return sortDir === "asc" ? av - bv : bv - av;
      }
      return sortDir === "asc"
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });

    const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;
    const paged = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

    return { allFiltered: rows, paged, totalPages };
  }

  function exportCurrentCsv(state) {
    const { allFiltered } = renderTableRows(state);
    if (tableTab === "requests") {
      const headers = ["RequestID", "Shelter", "Location", "Item", "Quantity", "Fulfilled", "Urgency", "Approval", "Status"];
      const rows = allFiltered.map((r) => [
        r.requestId,
        r.shelterName,
        r.location,
        r.itemType,
        r.quantity,
        r.fulfilledQuantity,
        r.urgency,
        r.approvalStatus,
        r.status
      ]);
      downloadCsv("blanket-run-requests.csv", toCsv(headers, rows));
    } else if (tableTab === "pickups") {
      const headers = ["BundleID", "CollectionPoint", "Shelter", "Item", "Quantity", "Status", "Volunteer", "DistanceKm"];
      const rows = allFiltered.map((b) => [
        b.bundleId,
        b.collectionPoint,
        b.shelterName || "",
        b.itemType,
        b.quantity,
        b.status,
        b.volunteerName || "",
        b.distanceKm
      ]);
      downloadCsv("blanket-run-pickups.csv", toCsv(headers, rows));
    } else {
      const headers = ["DonationID", "Donor", "Location", "CollectionPoint", "Item", "Quantity"];
      const rows = allFiltered.map((d) => [
        d.donationId,
        d.donorName,
        d.location,
        d.collectionPoint || "",
        d.itemType,
        d.quantity
      ]);
      downloadCsv("blanket-run-donations.csv", toCsv(headers, rows));
    }
    toast({ title: "CSV exported", message: `Exported ${allFiltered.length} ${tableTab} rows.`, type: "success" });
  }

  function render() {
    if (destroyed) return;
    const state = store.getState();
    const pendingReqs = (state.requests || []).filter((r) => r.approvalStatus === "PENDING");
    const { allFiltered, paged, totalPages } = renderTableRows(state);

    const filterOptions =
      tableTab === "requests"
        ? ["ALL", "PENDING", "APPROVED", "URGENT", "OPEN", "PARTIALLY_FULFILLED", "FULFILLED"]
        : tableTab === "pickups"
        ? ["ALL", "AVAILABLE", "CLAIMED", "PICKED_UP", "DELIVERED"]
        : ["ALL", "Blankets", "Jackets"];

    let tableHead = "";
    let tableBody = "";

    if (tableTab === "requests") {
      tableHead = `
        <tr>
          <th><button type="button" class="sort-btn" data-sort="shelterName">Shelter</button></th>
          <th><button type="button" class="sort-btn" data-sort="itemType">Item</button></th>
          <th><button type="button" class="sort-btn" data-sort="quantity">Covered</button></th>
          <th><button type="button" class="sort-btn" data-sort="urgency">Urgency</button></th>
          <th><button type="button" class="sort-btn" data-sort="approvalStatus">Approval</button></th>
          <th>Status</th>
        </tr>
      `;
      tableBody = paged
        .map(
          (r) => `
        <tr>
          <td data-label="Shelter"><strong>${escapeHtml(r.shelterName)}</strong><div class="text-xs text-muted">${escapeHtml(r.requestId)} • ${escapeHtml(r.location)}</div></td>
          <td data-label="Item">${escapeHtml(r.itemType)}</td>
          <td data-label="Covered" class="tabular-nums">${r.fulfilledQuantity || 0} / ${r.quantity}</td>
          <td data-label="Urgency"><span class="badge ${r.urgency === "URGENT" ? "badge-danger" : r.urgency === "MEDIUM" ? "badge-warning" : "badge-neutral"}">${escapeHtml(r.urgency)}</span></td>
          <td data-label="Approval"><span class="badge ${r.approvalStatus === "APPROVED" ? "badge-success" : r.approvalStatus === "REJECTED" ? "badge-danger" : "badge-warning"}">${escapeHtml(r.approvalStatus)}</span></td>
          <td data-label="Status"><span class="badge badge-frost">${escapeHtml(r.status)}</span></td>
        </tr>
      `
        )
        .join("");
    } else if (tableTab === "pickups") {
      tableHead = `
        <tr>
          <th><button type="button" class="sort-btn" data-sort="bundleId">Bundle</button></th>
          <th><button type="button" class="sort-btn" data-sort="collectionPoint">Hub → Shelter</button></th>
          <th><button type="button" class="sort-btn" data-sort="quantity">Items</button></th>
          <th><button type="button" class="sort-btn" data-sort="volunteerName">Volunteer</button></th>
          <th><button type="button" class="sort-btn" data-sort="status">Status</button></th>
        </tr>
      `;
      tableBody = paged
        .map(
          (b) => `
        <tr>
          <td data-label="Bundle"><strong>${escapeHtml(b.bundleId)}</strong><div class="text-xs text-muted">${formatRelativeTime(b.updatedAt)}</div></td>
          <td data-label="Hub → Shelter">${escapeHtml(b.collectionPoint)} → <strong>${escapeHtml(b.shelterName || "Pool")}</strong></td>
          <td data-label="Items" class="tabular-nums">${b.quantity} ${escapeHtml(b.itemType)}</td>
          <td data-label="Volunteer">${escapeHtml(b.volunteerName || "—")}</td>
          <td data-label="Status"><span class="badge ${b.status === "DELIVERED" ? "badge-success" : b.status === "AVAILABLE" ? "badge-frost" : "badge-warning"}">${escapeHtml(b.status)}</span></td>
        </tr>
      `
        )
        .join("");
    } else {
      tableHead = `
        <tr>
          <th><button type="button" class="sort-btn" data-sort="donationId">ID</button></th>
          <th><button type="button" class="sort-btn" data-sort="donorName">Donor</button></th>
          <th><button type="button" class="sort-btn" data-sort="itemType">Item</button></th>
          <th><button type="button" class="sort-btn" data-sort="quantity">Qty</button></th>
          <th>Hub</th>
        </tr>
      `;
      tableBody = paged
        .map(
          (d) => `
        <tr>
          <td data-label="ID"><strong>${escapeHtml(d.donationId)}</strong></td>
          <td data-label="Donor">${escapeHtml(d.donorName)}<div class="text-xs text-muted">${escapeHtml(d.location)}</div></td>
          <td data-label="Item">${escapeHtml(d.itemType)}</td>
          <td data-label="Qty" class="tabular-nums">${d.quantity}</td>
          <td data-label="Hub">${escapeHtml(d.collectionPoint || d.location)}</td>
        </tr>
      `
        )
        .join("");
    }

    container.innerHTML = `
      <div class="flex-col gap-6">
        <!-- KPI Cards with Sparklines -->
        <section class="grid-4">
          <article class="card kpi-card">
            <div class="flex justify-between items-center">
              <span class="text-sm text-muted">Total Donated</span>
              <span class="badge badge-frost">Items</span>
            </div>
            <div class="kpi-value" data-admin-kpi="total">0</div>
            <div data-spark="total"></div>
          </article>
          <article class="card kpi-card">
            <div class="flex justify-between items-center">
              <span class="text-sm text-muted">Deliveries Done</span>
              <span class="badge badge-success">Verified</span>
            </div>
            <div class="kpi-value" data-admin-kpi="deliveries">0</div>
            <div data-spark="deliveries"></div>
          </article>
          <article class="card kpi-card">
            <div class="flex justify-between items-center">
              <span class="text-sm text-muted">Active Pickups</span>
              <span class="badge badge-warning">In Route</span>
            </div>
            <div class="kpi-value" data-admin-kpi="claimed">0</div>
            <div data-spark="claimed"></div>
          </article>
          <article class="card kpi-card">
            <div class="flex justify-between items-center">
              <span class="text-sm text-muted">Pending Approvals</span>
              <span class="badge ${pendingReqs.length ? "badge-danger" : "badge-neutral"}">Queue</span>
            </div>
            <div class="kpi-value" data-admin-kpi="pending">0</div>
            <div data-spark="pending"></div>
          </article>
        </section>

        <!-- Demo Tools + Shelter Approvals Queue -->
        <section class="split-layout">
          <article class="card">
            <div class="flex items-center justify-between flex-wrap gap-2 mb-3">
              <div>
                <h2 class="heading-md">Shelter Approvals Queue</h2>
                <p class="text-xs text-muted">Run automated Indian NGO compliance & KYC verification before final approval.</p>
              </div>
              <div class="flex items-center gap-2">
                <button type="button" class="btn btn-secondary btn-sm" data-open-compliance-tester>
                  ${icons.shield(14)}
                  <span>Compliance Assistant</span>
                </button>
                <span class="badge badge-warning tabular-nums">${pendingReqs.length} pending</span>
              </div>
            </div>
            ${
              pendingReqs.length
                ? `<div class="flex-col gap-3">
                    ${pendingReqs
                      .map((r) => {
                        const comp = evaluateCompliance(
                          r.complianceProfile || {
                            orgName: r.shelterName,
                            address: r.location
                          }
                        );
                        const compBadgeCls =
                          comp.recommendedStatus === "READY FOR APPROVAL"
                            ? "badge-success"
                            : comp.recommendedStatus === "REJECT - HIGH RISK"
                            ? "badge-danger"
                            : "badge-warning";
                        return `
                      <div class="card" style="background:var(--bg-surface-2);padding:14px;">
                        <div class="flex items-center justify-between flex-wrap gap-3">
                          <div>
                            <div class="flex items-center flex-wrap gap-2">
                              <strong>${escapeHtml(r.shelterName)}</strong>
                              <span class="badge ${r.urgency === "URGENT" ? "badge-danger" : "badge-warning"}">${escapeHtml(r.urgency)}</span>
                              <span class="badge ${compBadgeCls}">${comp.score}/5 • ${escapeHtml(comp.recommendedStatus)}</span>
                            </div>
                            <div class="text-xs text-muted mt-1">${r.quantity} ${escapeHtml(r.itemType)} • ${escapeHtml(r.location)}</div>
                            ${
                              comp.redFlags.length
                                ? `<div class="text-xs mt-1" style="color:var(--color-danger);font-weight:600;">${escapeHtml(comp.redFlags[0])}</div>`
                                : `<div class="text-xs mt-1" style="color:var(--color-success-text);font-weight:600;">All compliance & PAN checks verified (${escapeHtml(r.complianceProfile?.darpanId || "Darpan OK")}).</div>`
                            }
                          </div>
                          <div class="flex flex-wrap gap-2">
                            <button type="button" class="btn btn-secondary btn-sm" data-review-compliance="${escapeHtml(r.requestId)}">${icons.shield(14)}<span>Review Compliance</span></button>
                            <button type="button" class="btn btn-success btn-sm" data-approve-req="${escapeHtml(r.requestId)}" data-approve-val="true">Approve</button>
                            <button type="button" class="btn btn-danger btn-sm" data-approve-req="${escapeHtml(r.requestId)}" data-approve-val="false">Reject</button>
                          </div>
                        </div>
                      </div>
                    `;
                      })
                      .join("")}
                  </div>`
                : emptyState({
                    title: "Approval queue is clear",
                    message: "All submitted shelter requests have been reviewed."
                  })
            }
          </article>

          <!-- Demo Tools Panel -->
          <article class="card" style="background:var(--bg-warm-tint);border-color:rgba(245,158,11,0.35);">
            <div class="flex items-center justify-between mb-3">
              <div>
                <h2 class="heading-md">Demo Tools & Race Proof</h2>
                <p class="text-xs text-secondary">Interactive controls for live hackathon demonstration</p>
              </div>
              <span class="badge badge-warning">${icons.sparkles(13)} Demo</span>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="btn btn-primary btn-sm" data-demo-action="parallel" ${demoBusy ? "disabled" : ""}>
                ${icons.shield(15)}
                <span>Trigger 20 parallel claims</span>
              </button>
              <button type="button" class="btn btn-secondary btn-sm" data-demo-action="donation" ${demoBusy ? "disabled" : ""}>Simulate new donation</button>
              <button type="button" class="btn btn-secondary btn-sm" data-demo-action="edit" ${demoBusy ? "disabled" : ""}>Simulate shelter edit</button>
              <button type="button" class="btn btn-secondary btn-sm" data-demo-action="expire" ${demoBusy ? "disabled" : ""}>Simulate expired hold</button>
              <button type="button" class="btn btn-danger btn-sm" data-demo-action="reset" ${demoBusy ? "disabled" : ""}>Reset demo data</button>
            </div>

            ${
              proofResult
                ? `
              <div class="proof-panel" role="status" aria-live="polite">
                <div class="flex items-center justify-between flex-wrap gap-2">
                  <strong>Atomic Concurrency Proof (${escapeHtml(proofResult.bundleId)})</strong>
                  <span class="badge badge-success">${proofResult.winners.length} Winner / ${proofResult.conflicts.length} Rejected</span>
                </div>
                <p class="text-xs text-secondary mt-1">
                  20 concurrent volunteers raced to claim <strong>${escapeHtml(proofResult.bundleId)}</strong> in ${proofResult.elapsedMs}ms. Winner: <strong>${escapeHtml(proofResult.winners[0] || "None")}</strong>.
                </p>
                <div class="proof-chips">
                  ${proofResult.attempts
                    .map(
                      (a) => `<span class="badge ${a.ok ? "badge-success" : "badge-danger"}">${escapeHtml(a.volunteer)}: ${a.ok ? "WON" : "409"}</span>`
                    )
                    .join("")}
                </div>
              </div>
            `
                : ""
            }
          </article>
        </section>

        <!-- Charts Row -->
        <section class="grid-3">
          <article class="card">
            <h3 class="heading-md mb-3">Donations Over Time</h3>
            <div data-chart-line></div>
          </article>
          <article class="card">
            <h3 class="heading-md mb-3">Items by Type</h3>
            <div data-chart-donut></div>
          </article>
          <article class="card">
            <h3 class="heading-md mb-3">Pickups by Status</h3>
            <div data-chart-bar></div>
          </article>
        </section>

        <!-- Stock Heat Grid -->
        <section class="card">
          <div class="flex items-center justify-between flex-wrap gap-2 mb-4">
            <h2 class="heading-md">Collection Point Stock Heat Grid</h2>
            <span class="text-xs text-muted">Green &ge;25 • Amber 10–24 • Red &lt;10</span>
          </div>
          <div class="stock-heat-grid">
            ${(state.stats.collectionPoints || [])
              .map((cp) => {
                const lvl = getStockLevelColor(cp.totalItems || 0);
                const stale = isStale(cp.updatedAt, 60);
                return `
                  <div class="heat-card ${lvl.cls}">
                    <div class="flex items-center justify-between gap-2">
                      <strong class="text-sm">${escapeHtml(cp.name)}</strong>
                      ${stale ? `<span class="badge badge-warning">Stale data</span>` : ""}
                    </div>
                    <div class="kpi-value tabular-nums mt-2" style="font-size:1.5rem;">${cp.totalItems || 0}</div>
                    <div class="text-xs text-muted">${cp.availableBundles || 0} bundles • Updated ${formatRelativeTime(cp.updatedAt)}</div>
                  </div>
                `;
              })
              .join("")}
          </div>
        </section>

        <!-- Data Tables (Sortable, Filterable, Searchable, Paginated, CSV Export) -->
        <section class="card">
          <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
            <div class="tabs" role="tablist">
              <button type="button" class="tab-btn ${tableTab === "requests" ? "is-active" : ""}" data-table-tab="requests">Requests</button>
              <button type="button" class="tab-btn ${tableTab === "pickups" ? "is-active" : ""}" data-table-tab="pickups">Pickups</button>
              <button type="button" class="tab-btn ${tableTab === "donations" ? "is-active" : ""}" data-table-tab="donations">Donations</button>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-export-csv>
              ${icons.download(16)}
              <span>Export CSV (${allFiltered.length})</span>
            </button>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
            <input type="search" class="input-plain" style="max-width:300px;" placeholder="Search ID, shelter, donor, area..." value="${escapeHtml(searchQuery)}" data-table-search aria-label="Search current table">
            <div class="flex flex-wrap gap-2">
              ${filterOptions
                .map(
                  (f) => `<button type="button" class="chip ${statusFilter === f ? "is-active" : ""}" data-table-filter="${escapeHtml(f)}">${escapeHtml(f)}</button>`
                )
                .join("")}
            </div>
          </div>

          <div class="table-wrap">
            ${
              paged.length
                ? `<table class="data-table"><thead>${tableHead}</thead><tbody>${tableBody}</tbody></table>`
                : emptyState({ title: "No matching records", message: "Try clearing the search query or choosing All." })
            }
          </div>

          <div class="flex items-center justify-between flex-wrap gap-3 mt-4">
            <span class="text-xs text-muted">Showing ${paged.length} of ${allFiltered.length} records</span>
            <div class="flex items-center gap-2">
              <button type="button" class="btn btn-secondary btn-sm" data-page-delta="-1" ${currentPage <= 1 ? "disabled" : ""}>Prev</button>
              <span class="text-xs tabular-nums">Page ${currentPage} / ${totalPages}</span>
              <button type="button" class="btn btn-secondary btn-sm" data-page-delta="1" ${currentPage >= totalPages ? "disabled" : ""}>Next</button>
            </div>
          </div>
        </section>

        <!-- Live Audit Log -->
        <section class="card">
          <div class="flex items-center justify-between mb-4">
            <h2 class="heading-md">Live Audit Log</h2>
            <span class="badge badge-neutral tabular-nums">${(state.auditLog || []).length} events</span>
          </div>
          <div class="timeline">
            ${(state.auditLog || [])
              .slice(0, 14)
              .map(
                (a) => `
              <div class="timeline-item">
                <span class="timeline-dot" aria-hidden="true"></span>
                <div class="flex items-center justify-between flex-wrap gap-2">
                  <span class="text-sm"><strong>${escapeHtml(a.actor)}</strong> — ${escapeHtml(a.message)}</span>
                  <span class="text-xs text-muted">${formatRelativeTime(a.timestamp)}</span>
                </div>
              </div>
            `
              )
              .join("")}
          </div>
        </section>
      </div>
    `;

    // Populate KPI counts & Charts after DOM update
    animateCountUp(container.querySelector('[data-admin-kpi="total"]'), state.stats.totalDonated || 0, 500);
    animateCountUp(container.querySelector('[data-admin-kpi="deliveries"]'), state.stats.deliveriesDone || 0, 500);
    animateCountUp(container.querySelector('[data-admin-kpi="claimed"]'), state.stats.claimedPickups || 0, 500);
    animateCountUp(container.querySelector('[data-admin-kpi="pending"]'), state.stats.pendingApprovals || 0, 500);

    renderSparkline(container.querySelector('[data-spark="total"]'), [42, 65, 98, 125, 158, state.stats.totalDonated || 180], "#3B82C4");
    renderSparkline(container.querySelector('[data-spark="deliveries"]'), [1, 1, 2, 2, 3, state.stats.deliveriesDone || 2], "#16A34A");
    renderSparkline(container.querySelector('[data-spark="claimed"]'), [0, 2, 1, 3, 2, state.stats.claimedPickups || 1], "#F59E0B");
    renderSparkline(container.querySelector('[data-spark="pending"]'), [3, 2, 2, 1, 2, state.stats.pendingApprovals || 1], "#DC2626");

    // Charts
    const donationsAsc = [...(state.donations || [])].reverse();
    let running = 0;
    const lineSeries = donationsAsc.slice(-6).map((d) => {
      running += Number(d.quantity || 0);
      return { label: d.donorName.split(" ")[0], value: running };
    });
    renderLineChart(container.querySelector("[data-chart-line]"), lineSeries);

    renderDonutChart(
      container.querySelector("[data-chart-donut]"),
      [
        { label: "Blankets", value: state.stats.blanketsDonated || 0, color: "#F59E0B" },
        { label: "Jackets", value: state.stats.jacketsDonated || 0, color: "#3B82C4" }
      ],
      "Items"
    );

    const bundles = state.bundles || [];
    renderBarChart(container.querySelector("[data-chart-bar]"), [
      { label: "Available", value: bundles.filter((b) => b.status === "AVAILABLE").length, color: "#3B82C4" },
      { label: "Claimed", value: bundles.filter((b) => b.status === "CLAIMED").length, color: "#F59E0B" },
      { label: "Picked Up", value: bundles.filter((b) => b.status === "PICKED_UP").length, color: "#F97316" },
      { label: "Delivered", value: bundles.filter((b) => b.status === "DELIVERED").length, color: "#16A34A" }
    ]);
  }

  function openComplianceReviewModal({ req = null, initialSampleIdx = 0 } = {}) {
    let draftApp = req
      ? {
          ...(req.complianceProfile || {}),
          orgName: req.complianceProfile?.orgName || req.shelterName,
          address: req.complianceProfile?.address || req.location
        }
      : { ...SAMPLE_COMPLIANCE_APPLICATIONS[initialSampleIdx] };

    const bodyEl = document.createElement("div");
    bodyEl.className = "flex-col gap-4";

    const dlg = openModal({
      centered: true,
      wide: true,
      title: req
        ? `Compliance Review • ${req.shelterName} (${req.requestId})`
        : "Compliance & Verification Assistant (India KYC)",
      content: bodyEl,
      footer: `
        <button type="button" class="btn btn-secondary btn-sm" data-comp-copy>Copy Verification Summary</button>
        ${
          req
            ? `
          <button type="button" class="btn btn-danger btn-sm" data-comp-decide="false">Reject</button>
          <button type="button" class="btn btn-success btn-sm" data-comp-decide="true">Approve Shelter</button>
        `
            : ""
        }
        <button type="button" class="btn btn-ghost btn-sm" data-comp-close>Close</button>
      `
    });

    function renderModalBody() {
      const result = evaluateCompliance(draftApp);
      const statusCls =
        result.recommendedStatus === "READY FOR APPROVAL"
          ? "badge-success"
          : result.recommendedStatus === "REJECT - HIGH RISK"
          ? "badge-danger"
          : "badge-warning";

      bodyEl.innerHTML = `
        ${
          !req
            ? `
          <div class="flex flex-wrap gap-2">
            ${SAMPLE_COMPLIANCE_APPLICATIONS.map(
              (s, i) => `
              <button type="button" class="chip ${draftApp.orgName === s.orgName ? "is-active" : ""}" data-comp-preset="${i}">
                ${escapeHtml(s.label)}
              </button>
            `
            ).join("")}
          </div>
        `
            : ""
        }

        <!-- Verification Output Header -->
        <div class="card" style="background:var(--bg-surface-2);padding:14px;">
          <div class="flex items-center justify-between flex-wrap gap-2">
            <div>
              <div class="text-xs text-muted" style="font-weight:700;">COMPLIANCE REVIEW SUMMARY</div>
              <h3 class="heading-md mt-1">${escapeHtml(result.orgName)} (${escapeHtml(result.entityType)})</h3>
            </div>
            <div class="flex items-center gap-2">
              <span class="badge ${statusCls}">${escapeHtml(result.recommendedStatus)}</span>
              <span class="badge badge-frost">${result.score}/${result.total} Checks Passed</span>
            </div>
          </div>

          <div class="grid-2 mt-3 text-xs text-secondary" style="gap:6px 14px;">
            <div><strong>Reg / Darpan:</strong> ${escapeHtml(draftApp.regNumber || "Missing")} / ${escapeHtml(draftApp.darpanId || "Missing")}</div>
            <div><strong>PAN:</strong> <code>${escapeHtml(draftApp.panNumber || "Missing")}</code></div>
            <div><strong>80G / 12A:</strong> ${escapeHtml(draftApp.cert80g || "N/A")} / ${escapeHtml(draftApp.cert12a || "N/A")}</div>
            <div><strong>Bank:</strong> ${escapeHtml(draftApp.bankAccountName || "Missing")} (${escapeHtml(draftApp.ifsc || "No IFSC")})</div>
          </div>
        </div>

        <!-- Checklist Breakdown -->
        <div class="flex-col gap-2">
          <div class="heading-sm">Checklist Breakdown</div>
          ${result.checklist
            .map((item) => {
              const bCls =
                item.status === "Pass"
                  ? "badge-success"
                  : item.status === "Not Applicable"
                  ? "badge-neutral"
                  : "badge-danger";
              const checkIcon = item.status === "Pass" ? "☑" : "☐";
              return `
              <div class="card" style="padding:10px 12px;">
                <div class="flex items-center justify-between flex-wrap gap-2">
                  <strong class="text-sm">${checkIcon} ${escapeHtml(item.key)}</strong>
                  <span class="badge ${bCls}">${escapeHtml(item.status)}</span>
                </div>
                <div class="text-xs text-secondary mt-1">${escapeHtml(item.note)}</div>
              </div>
            `;
            })
            .join("")}
        </div>

        <!-- Red Flags & Suggested Action -->
        <div class="card" style="background:${result.redFlags.length ? "rgba(220,38,38,0.06)" : "rgba(22,163,74,0.08)"};border-color:${result.redFlags.length ? "rgba(220,38,38,0.28)" : "rgba(22,163,74,0.28)"};padding:12px 14px;">
          <div class="text-sm" style="font-weight:700;">Red Flags / Discrepancies</div>
          ${
            result.redFlags.length
              ? `<ul class="text-xs text-secondary mt-1" style="padding-left:18px;margin-bottom:8px;">
                  ${result.redFlags.map((f) => `<li>${escapeHtml(f)}</li>`).join("")}
                 </ul>`
              : `<p class="text-xs text-secondary mt-1" style="margin-bottom:8px;">None detected across uploaded documents.</p>`
          }
          <div class="text-sm" style="font-weight:700;">Suggested Action for Admin</div>
          <p class="text-xs text-secondary mt-1">${escapeHtml(result.suggestedAction)}</p>
        </div>
      `;
    }

    renderModalBody();

    dlg.element.addEventListener("click", async (evt) => {
      const presetBtn = evt.target.closest("[data-comp-preset]");
      if (presetBtn) {
        const s = SAMPLE_COMPLIANCE_APPLICATIONS[Number(presetBtn.dataset.compPreset)];
        if (s) {
          draftApp = { ...s };
          renderModalBody();
        }
        return;
      }

      if (evt.target.closest("[data-comp-copy]")) {
        const text = formatComplianceSummaryText(evaluateCompliance(draftApp));
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(text).catch(() => {});
        }
        toast({ title: "Verification summary copied", message: "Ready to paste in audit notes.", type: "success" });
        return;
      }

      const decideBtn = evt.target.closest("[data-comp-decide]");
      if (decideBtn && req) {
        const approve = decideBtn.dataset.compDecide === "true";
        dlg.close();
        try {
          await api.approveShelter(req.requestId, approve);
          toast({
            title: approve ? "Shelter approved" : "Shelter rejected",
            message: `${req.shelterName} (${req.requestId}) is now ${approve ? "APPROVED" : "REJECTED"}.`,
            type: approve ? "success" : "warning"
          });
          await store.syncAll({ silent: true });
        } catch (err) {
          toast({ title: "Approval update failed", message: err.message, type: "danger" });
        }
        return;
      }

      if (evt.target.closest("[data-comp-close]")) {
        dlg.close();
      }
    });
  }

  async function runParallelClaimsDemo() {
    demoBusy = true;
    render();
    try {
      let bundles = await api.listBundles();
      let target = bundles.find((b) => b.status === "AVAILABLE");
      if (!target) {
        await api.simulateNewDonation();
        bundles = await api.listBundles();
        target = bundles.find((b) => b.status === "AVAILABLE");
      }
      if (!target) throw new Error("No available bundle found.");

      const started = performance.now();
      const volunteers = Array.from({ length: 20 }).map((_, idx) => `Vol-${idx + 1}`);
      const settled = await Promise.allSettled(
        volunteers.map((name) => api.claimBundle(target.bundleId, name, uuid()))
      );
      const elapsedMs = Math.round(performance.now() - started);

      const attempts = settled.map((res, idx) => ({
        volunteer: volunteers[idx],
        ok: res.status === "fulfilled"
      }));
      const winners = attempts.filter((a) => a.ok).map((a) => a.volunteer);
      const conflicts = attempts.filter((a) => !a.ok).map((a) => a.volunteer);

      proofResult = { bundleId: target.bundleId, elapsedMs, attempts, winners, conflicts };
      demoBusy = false;
      render();
      toast({
        title: `20 parallel claims completed`,
        message: `Exactly ${winners.length} winner (${winners[0] || "none"}), ${conflicts.length} conflicts rejected.`,
        type: winners.length === 1 ? "success" : "warning"
      });
      await store.syncAll({ silent: true });
    } catch (err) {
      if (destroyed) return;
      toast({ title: "Parallel test failed", message: err.message, type: "danger" });
    } finally {
      demoBusy = false;
      render();
    }
  }

  async function handleDemoAction(action) {
    if (action === "parallel") {
      return runParallelClaimsDemo();
    }
    if (action === "reset") {
      const ok = await confirmDialog({
        title: "Reset demo data?",
        message: "This restores the initial Coimbatore seed dataset across all open tabs.",
        confirmLabel: "Reset data",
        danger: true
      });
      if (!ok) return;
      demoBusy = true;
      render();
      try {
        await api.resetDemoData();
        proofResult = null;
        toast({ title: "Demo data reset", message: "Fresh Coimbatore dataset restored.", type: "success" });
        await store.syncAll({ silent: true });
      } finally {
        demoBusy = false;
        render();
      }
      return;
    }

    demoBusy = true;
    render();
    try {
      if (action === "donation") {
        const d = await api.simulateNewDonation();
        toast({ title: "New donation simulated", message: `${d.donorName} donated ${d.quantity} ${d.itemType}.`, type: "success" });
      } else if (action === "edit") {
        const req = await api.simulateShelterEdit();
        toast({ title: "Shelter edit simulated", message: `${req.shelterName} updated to ${req.quantity}. Active pickups flagged!`, type: "warning" });
      } else if (action === "expire") {
        const b = await api.simulateExpiredHold();
        toast({ title: "Hold expiry simulated", message: `${b.bundleId} returned to Available.`, type: "info" });
      }
      await store.syncAll({ silent: true });
    } catch (err) {
      toast({ title: "Simulation error", message: err.message, type: "danger" });
    } finally {
      demoBusy = false;
      render();
    }
  }

  const onSearchInput = debounce((val) => {
    searchQuery = val;
    currentPage = 1;
    render();
  }, 220);

  async function onClick(e) {
    if (e.target.closest("[data-open-compliance-tester]")) {
      openComplianceReviewModal({ initialSampleIdx: 0 });
      return;
    }

    const reviewBtn = e.target.closest("[data-review-compliance]");
    if (reviewBtn) {
      const req = (store.getState().requests || []).find(
        (r) => r.requestId === reviewBtn.dataset.reviewCompliance
      );
      if (req) openComplianceReviewModal({ req });
      return;
    }

    const approveBtn = e.target.closest("[data-approve-req]");
    if (approveBtn) {
      const reqId = approveBtn.dataset.approveReq;
      const approve = approveBtn.dataset.approveVal === "true";
      try {
        await api.approveShelter(reqId, approve);
        toast({
          title: approve ? "Shelter approved" : "Shelter rejected",
          message: `${reqId} is now ${approve ? "APPROVED" : "REJECTED"}.`,
          type: approve ? "success" : "warning",
          actionLabel: "Undo",
          onAction: async () => {
            await api.approveShelter(reqId, !approve);
            await store.syncAll({ silent: true });
          }
        });
        await store.syncAll({ silent: true });
      } catch (err) {
        toast({ title: "Approval failed", message: err.message, type: "danger" });
      }
      return;
    }

    const demoBtn = e.target.closest("[data-demo-action]");
    if (demoBtn) {
      handleDemoAction(demoBtn.dataset.demoAction);
      return;
    }

    const tabBtn = e.target.closest("[data-table-tab]");
    if (tabBtn) {
      tableTab = tabBtn.dataset.tableTab;
      statusFilter = "ALL";
      currentPage = 1;
      sortCol = tableTab === "donations" ? "createdAt" : "updatedAt";
      render();
      return;
    }

    const filterBtn = e.target.closest("[data-table-filter]");
    if (filterBtn) {
      statusFilter = filterBtn.dataset.tableFilter;
      currentPage = 1;
      render();
      return;
    }

    const sortBtn = e.target.closest("[data-sort]");
    if (sortBtn) {
      const col = sortBtn.dataset.sort;
      if (sortCol === col) {
        sortDir = sortDir === "asc" ? "desc" : "asc";
      } else {
        sortCol = col;
        sortDir = "asc";
      }
      render();
      return;
    }

    const pageBtn = e.target.closest("[data-page-delta]");
    if (pageBtn) {
      currentPage += Number(pageBtn.dataset.pageDelta);
      render();
      return;
    }

    if (e.target.closest("[data-export-csv]")) {
      exportCurrentCsv(store.getState());
    }
  }

  function onInput(e) {
    if (e.target.matches("[data-table-search]")) {
      onSearchInput(e.target.value);
    }
  }

  let lastAdminSig = "";

  function computeAdminSig(state) {
    return JSON.stringify([
      tableTab,
      searchQuery,
      statusFilter,
      sortCol,
      sortDir,
      currentPage,
      state.stats,
      (state.requests || []).map((r) => [r.requestId, r.approvalStatus, r.status, r.quantity, r.fulfilledQuantity, r.urgency, r.updatedAt]),
      (state.bundles || []).map((b) => [b.bundleId, b.status, b.quantity, b.volunteerName, b.updatedAt]),
      (state.donations || []).map((d) => [d.donationId, d.quantity]),
      (state.auditLog || []).slice(0, 12).map((a) => [a.id, a.timestamp])
    ]);
  }

  container.addEventListener("click", onClick);
  container.addEventListener("input", onInput);
  const unsub = store.subscribe((state) => {
    if (demoBusy || !state.authSession) return;
    if (document.activeElement && document.activeElement.matches("[data-table-search]")) return;
    const nextSig = computeAdminSig(state);
    if (nextSig !== lastAdminSig) {
      lastAdminSig = nextSig;
      render();
    }
  });
  lastAdminSig = computeAdminSig(store.getState());
  render();

  return () => {
    destroyed = true;
    container.removeEventListener("click", onClick);
    container.removeEventListener("input", onInput);
    unsub();
  };
}
