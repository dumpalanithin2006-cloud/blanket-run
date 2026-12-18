/**
 * Blanket Run — Home Page (#/home)
 */

import * as store from "../store.js";
import { navigate } from "../router.js";
import { icons, illustrations } from "../icons.js";
import { renderDonutChart } from "../charts.js";
import { renderMiniPreviewMap } from "../map.js";
import { animateCountUp, escapeHtml, formatRelativeTime } from "../utils.js";

function getHeroCtaByRole(role) {
  switch (role) {
    case "donor":
      return { label: "Donate winter gear", route: "donor", icon: icons.donor() };
    case "shelter":
      return { label: "Request supplies", route: "shelter", icon: icons.shelter() };
    case "admin":
      return { label: "Open admin console", route: "admin", icon: icons.admin() };
    default:
      return { label: "Claim a pickup", route: "volunteer", icon: icons.volunteer() };
  }
}

function buildSnowMarkup() {
  const flakes = Array.from({ length: 18 }).map((_, i) => {
    const left = (i * 5.7) % 100;
    const size = 4 + (i % 4) * 2;
    const dur = 5 + (i % 5) * 1.4;
    const delay = (i % 6) * -1.1;
    return `<span class="snowflake" style="left:${left}%;width:${size}px;height:${size}px;animation-duration:${dur}s;animation-delay:${delay}s;"></span>`;
  });
  return `<div class="hero-snow" aria-hidden="true">${flakes.join("")}</div>`;
}

export function mount(container) {
  const state = store.getState();
  const cta = getHeroCtaByRole(state.role);

  container.innerHTML = `
    <div class="flex-col gap-6">
      <section class="hero-card">
        ${buildSnowMarkup()}
        <div class="hero-grid">
          <div>
            <span class="hero-pill">${icons.snowflake(16)} Coimbatore Winter Relief Network • AWS Serverless</span>
            <h1 class="display-xl">Warmth delivered fast, with zero double-claims.</h1>
            <p class="hero-subtitle">
              Blanket Run connects local winter donors, collection hubs, shelters, and verified volunteers with atomic pickup locks and live mid-route sync.
            </p>
            <div class="hero-actions">
              <button type="button" class="btn btn-warm btn-lg" data-nav="${cta.route}">
                ${cta.icon}
                <span>${escapeHtml(cta.label)}</span>
              </button>
              <button type="button" class="btn btn-secondary btn-lg" data-nav="map">
                ${icons.map()}
                <span>Live Stock Map</span>
              </button>
            </div>
          </div>
          <div style="max-width:360px;margin:0 auto;width:100%;">
            ${illustrations.heroWinter()}
          </div>
        </div>
      </section>

      <!-- Live Count-Up KPIs -->
      <section class="grid-4" aria-label="Live impact statistics">
        <article class="card kpi-card">
          <div class="flex items-center justify-between">
            <span class="text-sm text-muted">Blankets Donated</span>
            <span class="badge badge-warning">${icons.blanket(14)} Warmth</span>
          </div>
          <div class="kpi-value" data-kpi="blankets">0</div>
          <div class="text-xs text-secondary">Across 5 Coimbatore hubs</div>
        </article>
        <article class="card kpi-card">
          <div class="flex items-center justify-between">
            <span class="text-sm text-muted">Jackets Donated</span>
            <span class="badge badge-frost">${icons.jacket(14)} Winter Gear</span>
          </div>
          <div class="kpi-value" data-kpi="jackets">0</div>
          <div class="text-xs text-secondary">Sorted & ready for dispatch</div>
        </article>
        <article class="card kpi-card">
          <div class="flex items-center justify-between">
            <span class="text-sm text-muted">Deliveries Done</span>
            <span class="badge badge-success">${icons.check(14)} Verified</span>
          </div>
          <div class="kpi-value" data-kpi="deliveries">0</div>
          <div class="text-xs text-secondary">Confirmed at shelter doors</div>
        </article>
        <article class="card kpi-card">
          <div class="flex items-center justify-between">
            <span class="text-sm text-muted">Active Volunteers</span>
            <span class="badge badge-neutral">${icons.volunteer(14)} Fleet</span>
          </div>
          <div class="kpi-value" data-kpi="volunteers">0</div>
          <div class="text-xs text-secondary">Bike, car & van couriers</div>
        </article>
      </section>

      <!-- How It Works -->
      <section class="card">
        <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
          <div>
            <h2 class="heading-lg">How Blanket Run works</h2>
            <p class="text-sm text-secondary">Built to keep stock accurate under race conditions and mid-route shelter edits.</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-nav="volunteer">Try volunteer flow</button>
        </div>
        <div class="grid-4">
          <div class="card how-step-card">
            <span class="how-step-num">1</span>
            <div style="color:var(--brand-orange);">${icons.donor(24)}</div>
            <h3 class="heading-sm">Donors drop off</h3>
            <p class="text-sm text-secondary">Blankets & jackets are logged at nearby collection points.</p>
          </div>
          <div class="card how-step-card">
            <span class="how-step-num">2</span>
            <div style="color:var(--brand-frost);">${icons.shelter(24)}</div>
            <h3 class="heading-sm">Shelters request</h3>
            <p class="text-sm text-secondary">Verified shelters set urgency and can update counts anytime.</p>
          </div>
          <div class="card how-step-card">
            <span class="how-step-num">3</span>
            <div style="color:var(--color-warning);">${icons.shield(24)}</div>
            <h3 class="heading-sm">Atomic 15-min claim</h3>
            <p class="text-sm text-secondary">Only one volunteer wins each bundle; others see instant lock status.</p>
          </div>
          <div class="card how-step-card">
            <span class="how-step-num">4</span>
            <div style="color:var(--color-success);">${icons.volunteer(24)}</div>
            <h3 class="heading-sm">Route & deliver</h3>
            <p class="text-sm text-secondary">One-tap pickup, live Needs Review alerts, and verified delivery.</p>
          </div>
        </div>
      </section>

      <!-- Live Activity + Mini Map + Impact Donut -->
      <section class="split-layout">
        <div class="flex-col gap-5">
          <article class="card">
            <div class="flex items-center justify-between mb-3">
              <h2 class="heading-md">Live Coimbatore Activity</h2>
              <span class="badge badge-success">Real-time sync</span>
            </div>
            <div class="ticker-list" data-home-ticker></div>
          </article>

          <article class="card">
            <div class="flex items-center justify-between mb-3">
              <h2 class="heading-md">Winter Gear Impact</h2>
              <span class="text-xs text-muted">Live breakdown</span>
            </div>
            <div data-home-donut></div>
          </article>
        </div>

        <article class="card flex-col gap-4">
          <div class="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 class="heading-md">Collection Hubs & Urgency Map</h2>
              <p class="text-xs text-muted">Pulsing red markers show urgent shelter needs</p>
            </div>
            <button type="button" class="btn btn-primary btn-sm" data-nav="map">Open Full Map</button>
          </div>
          <div style="border-radius:16px;overflow:hidden;border:1px solid var(--border-subtle);height:320px;" data-home-minimap></div>
        </article>
      </section>

      <!-- Testimonials -->
      <section class="grid-3">
        <article class="card">
          <div class="flex items-center gap-3 mb-3">
            <span class="avatar avatar-warm">RH</span>
            <div>
              <div class="heading-sm">Rahul N.</div>
              <div class="text-xs text-muted">Donor • RS Puram</div>
            </div>
          </div>
          <p class="text-sm text-secondary">"Dropped 30 blankets before work and got confirmation the same evening when Ravi delivered them to Anbu Shelter."</p>
        </article>
        <article class="card">
          <div class="flex items-center gap-3 mb-3">
            <span class="avatar">AS</span>
            <div>
              <div class="heading-sm">Anbu Shelter</div>
              <div class="text-xs text-muted">Partner Shelter • Ukkadam</div>
            </div>
          </div>
          <p class="text-sm text-secondary">"When 15 more guests arrived at 8 PM, we edited our request mid-route and the volunteer saw the updated count immediately."</p>
        </article>
        <article class="card">
          <div class="flex items-center gap-3 mb-3">
            <span class="avatar">RV</span>
            <div>
              <div class="heading-sm">Ravi K.</div>
              <div class="text-xs text-muted">Volunteer • Car Courier</div>
            </div>
          </div>
          <p class="text-sm text-secondary">"No more wasted trips—the 15-minute claim hold guarantees nobody else grabs the same bundle while I'm driving."</p>
        </article>
      </section>
    </div>
  `;

  function updateView(s) {
    const kpis = {
      blankets: s.stats.blanketsDonated || 0,
      jackets: s.stats.jacketsDonated || 0,
      deliveries: s.stats.deliveriesDone || 0,
      volunteers: s.stats.activeVolunteers || 0
    };
    Object.entries(kpis).forEach(([key, val]) => {
      animateCountUp(container.querySelector(`[data-kpi="${key}"]`), val, 600);
    });

    const tickerEl = container.querySelector("[data-home-ticker]");
    if (tickerEl) {
      const items = (s.auditLog || []).slice(0, 5);
      tickerEl.innerHTML = items.length
        ? items
            .map(
              (a) => `
          <div class="ticker-row">
            <div style="min-width:0;">
              <div class="text-sm" style="font-weight:600;">${escapeHtml(a.message)}</div>
              <div class="text-xs text-muted">${escapeHtml(a.actor)} • ${escapeHtml(a.type)}</div>
            </div>
            <span class="text-xs text-muted tabular-nums" style="white-space:nowrap;">${formatRelativeTime(a.timestamp)}</span>
          </div>
        `
            )
            .join("")
        : `<div class="text-sm text-muted">Waiting for first activity...</div>`;
    }

    const donutEl = container.querySelector("[data-home-donut]");
    if (donutEl) {
      renderDonutChart(
        donutEl,
        [
          { label: "Blankets", value: s.stats.blanketsDonated || 0, color: "#F59E0B" },
          { label: "Jackets", value: s.stats.jacketsDonated || 0, color: "#3B82C4" }
        ],
        "Total Items"
      );
    }

    const miniMapEl = container.querySelector("[data-home-minimap]");
    if (miniMapEl) {
      renderMiniPreviewMap(miniMapEl, {
        collectionPoints: s.stats.collectionPoints || [],
        requests: s.requests || [],
        bundles: s.bundles || []
      });
    }
  }

  function onClick(e) {
    const navBtn = e.target.closest("[data-nav]");
    if (navBtn) {
      navigate(navBtn.dataset.nav);
    }
  }

  container.addEventListener("click", onClick);
  const unsub = store.subscribe(updateView);
  updateView(store.getState());

  return () => {
    container.removeEventListener("click", onClick);
    unsub();
  };
}
