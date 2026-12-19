/**
 * Blanket Run — Professional Donation & Winter Relief Home Page (#/home)
 */

import * as store from "../store.js";
import { navigate } from "../router.js";
import { icons } from "../icons.js";
import { renderDonutChart } from "../charts.js";
import { renderMiniPreviewMap } from "../map.js";
import { animateCountUp, escapeHtml, formatRelativeTime } from "../utils.js";

function buildWinterAtmosphere() {
  const motes = Array.from({ length: 14 }).map((_, i) => {
    const left = (i * 7.3 + 4) % 96;
    const top = (i * 11.7 + 12) % 86;
    const size = 2 + (i % 3);
    const dur = 7 + (i % 5) * 1.8;
    const delay = (i % 6) * -1.4;
    return `<span class="frost-mote" style="left:${left}%;top:${top}%;width:${size}px;height:${size}px;animation-duration:${dur}s;animation-delay:${delay}s;"></span>`;
  });
  return `
    <div class="hero-aurora" aria-hidden="true"></div>
    <div class="hero-frost-motes" aria-hidden="true">${motes.join("")}</div>
  `;
}

export function mount(container) {
  container.innerHTML = `
    <div class="flex-col gap-6">
      <!-- Professional Winter Relief Hero -->
      <section class="hero-card">
        ${buildWinterAtmosphere()}
        <div class="hero-grid">
          <div>
            <span class="hero-pill">${icons.shield(15)} Verified Winter Relief • 100% Tracked Distribution</span>
            <h1 class="display-xl">Warmth for every person sleeping rough this winter.</h1>
            <p class="hero-subtitle">
              Blanket Run connects your donated blankets and jackets to verified night shelters and footpath outreach teams—with live hub tracking and confirmed doorstep delivery.
            </p>
            <div class="hero-actions">
              <button type="button" class="btn btn-warm btn-lg" data-nav="donor">
                ${icons.donor(18)}
                <span>Donate a Blanket</span>
              </button>
              <button type="button" class="btn btn-secondary btn-lg" data-nav="volunteer">
                ${icons.volunteer(18)}
                <span>Volunteer Pickups</span>
              </button>
              <button type="button" class="btn btn-ghost btn-lg" style="color:#FFFFFF;border:1px solid rgba(255,255,255,0.28);" data-nav="map">
                ${icons.map(18)}
                <span>Nearby Relief Map</span>
              </button>
            </div>
          </div>

          <!-- Glassmorphic Live Relief Impact Card -->
          <aside class="hero-impact-panel flex-col gap-4" aria-label="Live Winter Campaign Progress">
            <div class="flex items-center justify-between gap-2">
              <div>
                <div class="text-xs" style="color:rgba(226,232,240,0.78);font-weight:700;text-transform:uppercase;letter-spacing:0.06em;">Winter 2026 Drive</div>
                <div class="heading-md mt-1" style="color:#FFFFFF;">Tonight&apos;s Warmth Goal</div>
              </div>
              <span class="badge" style="background:rgba(22,163,74,0.24);color:#86EFAC;border:1px solid rgba(134,239,172,0.35);">Live</span>
            </div>

            <div>
              <div class="flex items-center justify-between text-sm mb-2" style="color:rgba(241,245,249,0.9);">
                <span><strong data-hero-total>0</strong> items pledged</span>
                <span data-hero-pct style="font-weight:700;color:#FCD34D;">0% of 300 goal</span>
              </div>
              <div class="hero-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="300" aria-valuenow="0" data-hero-bar-wrap>
                <div class="hero-progress-fill" data-hero-bar style="width:0%;"></div>
              </div>
            </div>

            <div class="hero-mini-stats">
              <div>
                <div class="heading-md tabular-nums" style="color:#FFFFFF;" data-hero-shelters>0</div>
                <div class="text-xs" style="color:rgba(226,232,240,0.74);">Open shelters</div>
              </div>
              <div>
                <div class="heading-md tabular-nums" style="color:#FFFFFF;" data-hero-delivered>0</div>
                <div class="text-xs" style="color:rgba(226,232,240,0.74);">Delivered runs</div>
              </div>
              <div>
                <div class="heading-md tabular-nums" style="color:#FCD34D;" data-hero-vols>0</div>
                <div class="text-xs" style="color:rgba(226,232,240,0.74);">Active couriers</div>
              </div>
            </div>

            <div class="flex items-center justify-between gap-2">
              <span class="text-xs" style="color:rgba(226,232,240,0.82);">1 clean blanket shields 1 footpath sleeper tonight.</span>
              <button type="button" class="btn btn-warm btn-sm" data-nav="shelter">View Needs</button>
            </div>
          </aside>
        </div>
      </section>

      <!-- Institutional Trust Bar -->
      <section class="trust-strip" aria-label="Relief safeguards">
        <div class="trust-item">
          <span style="color:var(--brand-frost);">${icons.map(18)}</span>
          <span>Geo-verified collection hubs</span>
        </div>
        <div class="trust-item">
          <span style="color:var(--brand-orange);">${icons.shield(18)}</span>
          <span>Atomic 15-min pickup locks</span>
        </div>
        <div class="trust-item">
          <span style="color:var(--color-success);">${icons.check(18)}</span>
          <span>Doorstep shelter confirmation</span>
        </div>
        <div class="trust-item">
          <span style="color:var(--brand-amber);">${icons.alert(18)}</span>
          <span>Instant mid-route need sync</span>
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
          <div class="text-xs text-secondary">Logged across active hubs</div>
        </article>
        <article class="card kpi-card">
          <div class="flex items-center justify-between">
            <span class="text-sm text-muted">Jackets Donated</span>
            <span class="badge badge-frost">${icons.jacket(14)} Winter Gear</span>
          </div>
          <div class="kpi-value" data-kpi="jackets">0</div>
          <div class="text-xs text-secondary">Sorted by size for dispatch</div>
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

      <!-- Winter Footpath Reality & How One Blanket Helps -->
      <section class="card" aria-labelledby="winter-crisis-heading">
        <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
          <div>
            <span class="badge badge-danger mb-2">${icons.alert(14)} The Winter Reality on Footpaths</span>
            <h2 id="winter-crisis-heading" class="heading-lg">Why one blanket matters tonight</h2>
            <p class="text-sm text-secondary mt-2" style="max-width:72ch;">
              Every winter, millions sleep outdoors without thermal bedding. Blanket Run turns spare blankets in homes into rapid, accountable relief for footpath sleepers and overstretched night shelters.
            </p>
          </div>
          <button type="button" class="btn btn-warm btn-sm" data-nav="donor">
            ${icons.donor(16)}
            <span>Donate 1 Blanket</span>
          </button>
        </div>

        <div class="grid-4 mb-4">
          <article class="card" style="background:var(--bg-surface-2);border-top:3px solid var(--brand-navy);">
            <div class="flex items-center justify-between mb-2">
              <span class="badge badge-neutral">India • Census 2011</span>
            </div>
            <div class="kpi-value" style="color:var(--brand-navy);">1.77M+</div>
            <div class="heading-sm mt-2">People without a roof</div>
            <p class="text-xs text-secondary mt-2">
              Official Census 2011 recorded <strong>1,773,040</strong> houseless people in India—including <strong>938,000+</strong> in urban areas sleeping on footpaths, stations, and under flyovers.
            </p>
          </article>

          <article class="card" style="background:var(--bg-surface-2);border-top:3px solid var(--brand-frost);">
            <div class="flex items-center justify-between mb-2">
              <span class="badge badge-frost">Global • UN-Habitat</span>
            </div>
            <div class="kpi-value" style="color:var(--brand-frost);">300M+</div>
            <div class="heading-sm mt-2">Rough sleepers worldwide</div>
            <p class="text-xs text-secondary mt-2">
              UN-Habitat reports <strong>300–318 million</strong> people face absolute homelessness globally, with <strong>2.8 billion+</strong> lacking safe, weather-proofed shelter against cold snaps.
            </p>
          </article>

          <article class="card" style="background:var(--bg-surface-2);border-top:3px solid var(--color-danger);">
            <div class="flex items-center justify-between mb-2">
              <span class="badge badge-danger">Shelter Capacity Gap</span>
            </div>
            <div class="kpi-value" style="color:var(--color-danger-text);">1 in 8</div>
            <div class="heading-sm mt-2">Night shelter beds available</div>
            <p class="text-xs text-secondary mt-2">
              Under DAY-NULM urban shelter reviews, major cities often hold only <strong>10,000–20,000</strong> beds against <strong>150,000+</strong> street dwellers—leaving most people on open pavements.
            </p>
          </article>

          <article class="card" style="background:var(--bg-surface-2);border-top:3px solid var(--brand-amber);">
            <div class="flex items-center justify-between mb-2">
              <span class="badge badge-warning">Health • WHO Guidance</span>
            </div>
            <div class="kpi-value" style="color:var(--color-warning-text);">&lt;35°C</div>
            <div class="heading-sm mt-2">Hypothermia threshold</div>
            <p class="text-xs text-secondary mt-2">
              Cold concrete drains body heat through conduction while winter winds strip warmth—triggering hypothermia, pneumonia, and preventable winter fatalities on footpaths.
            </p>
          </article>
        </div>

        <div class="grid-3">
          <article class="card" style="background:var(--bg-surface-2);">
            <div class="flex items-center gap-2 mb-2" style="color:var(--color-warning-text);">
              ${icons.blanket(20)}
              <h3 class="heading-sm">What 1 donated blanket does</h3>
            </div>
            <p class="text-sm text-secondary">
              A single clean thermal blanket traps body heat, blocks cold nighttime wind chill between <strong>2 AM and 5 AM</strong>, and gives immediate protection to someone sleeping on a footpath or in an overstretched shelter.
            </p>
          </article>

          <article class="card" style="background:var(--bg-surface-2);">
            <div class="flex items-center gap-2 mb-2" style="color:var(--brand-frost);">
              ${icons.shelter(20)}
              <h3 class="heading-sm">How this website helps</h3>
            </div>
            <p class="text-sm text-secondary">
              Instead of donations piling up at one center while another runs empty, <strong>Blanket Run</strong> tracks live hub stock, surfaces urgent shelter shortages, and prevents duplicate trips with atomic pickup locks.
            </p>
          </article>

          <article class="card" style="background:var(--bg-surface-2);">
            <div class="flex items-center gap-2 mb-2" style="color:var(--color-success-text);">
              ${icons.volunteer(20)}
              <h3 class="heading-sm">From your doorstep to the street</h3>
            </div>
            <p class="text-sm text-secondary mb-3">
              Pledge a blanket at a nearby hub or claim a bundle on your commute—every verified delivery updates shelter fulfillment in real time.
            </p>
            <div class="flex flex-wrap gap-2">
              <button type="button" class="btn btn-primary btn-sm" data-nav="donor">Donate Now</button>
              <button type="button" class="btn btn-secondary btn-sm" data-nav="shelter">Shelter Needs</button>
            </div>
          </article>
        </div>

        <p class="text-xs text-muted mt-4">
          Verified sources:
          <a href="https://censusindia.gov.in/" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">Census of India (2011 Houseless Population)</a> ·
          <a href="https://unhabitat.org/" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">UN-Habitat (Global Homelessness)</a> ·
          <a href="https://www.who.int/" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">World Health Organization (Cold Exposure)</a> ·
          <a href="https://nulm.gov.in/" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">MoHUA DAY-NULM (Shelters for Urban Homeless)</a>
        </p>
      </section>

      <!-- How It Works -->
      <section class="card">
        <div class="flex items-center justify-between flex-wrap gap-3 mb-4">
          <div>
            <h2 class="heading-lg">How Blanket Run works</h2>
            <p class="text-sm text-secondary">End-to-end accountability from donation pledge to confirmed shelter receipt.</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-nav="volunteer">Open Volunteer Dispatch</button>
        </div>
        <div class="grid-4">
          <div class="card how-step-card">
            <span class="how-step-num">1</span>
            <div style="color:var(--brand-orange);">${icons.donor(24)}</div>
            <h3 class="heading-sm">Donors pledge</h3>
            <p class="text-sm text-secondary">Blankets & jackets are logged at the closest collection point.</p>
          </div>
          <div class="card how-step-card">
            <span class="how-step-num">2</span>
            <div style="color:var(--brand-frost);">${icons.shelter(24)}</div>
            <h3 class="heading-sm">Shelters post needs</h3>
            <p class="text-sm text-secondary">Verified shelters set urgency and update headcounts anytime.</p>
          </div>
          <div class="card how-step-card">
            <span class="how-step-num">3</span>
            <div style="color:var(--color-warning);">${icons.shield(24)}</div>
            <h3 class="heading-sm">15-min pickup lock</h3>
            <p class="text-sm text-secondary">Atomic claims ensure only one volunteer heads to each bundle.</p>
          </div>
          <div class="card how-step-card">
            <span class="how-step-num">4</span>
            <div style="color:var(--color-success);">${icons.volunteer(24)}</div>
            <h3 class="heading-sm">Confirmed delivery</h3>
            <p class="text-sm text-secondary">Live route navigation, Needs Review alerts, and instant audit log.</p>
          </div>
        </div>
      </section>

      <!-- Live Activity + Nearby Map + Impact Donut -->
      <section class="split-layout">
        <div class="flex-col gap-5">
          <article class="card">
            <div class="flex items-center justify-between mb-3">
              <h2 class="heading-md">Recent Verified Activity</h2>
              <span class="badge badge-success">Live feed</span>
            </div>
            <div class="ticker-list" data-home-ticker></div>
          </article>

          <article class="card">
            <div class="flex items-center justify-between mb-3">
              <h2 class="heading-md">Winter Gear Breakdown</h2>
              <span class="text-xs text-muted">Live share</span>
            </div>
            <div data-home-donut></div>
          </article>
        </div>

        <article class="card flex-col gap-4">
          <div class="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 class="heading-md">Nearby Hubs &amp; Urgency Map</h2>
              <p class="text-xs text-muted" data-home-map-sub>Allow location access to view hubs and shelters near you</p>
            </div>
            <button type="button" class="btn btn-primary btn-sm" data-nav="map">Open Full Map</button>
          </div>
          <div style="border-radius:16px;overflow:hidden;border:1px solid var(--border-subtle);height:320px;position:relative;" data-home-minimap></div>
        </article>
      </section>

      <!-- Community Voices -->
      <section class="grid-3">
        <article class="card">
          <div class="flex items-center gap-3 mb-3">
            <span class="avatar avatar-warm">RN</span>
            <div>
              <div class="heading-sm">Rahul N.</div>
              <div class="text-xs text-muted">Community Donor</div>
            </div>
          </div>
          <p class="text-sm text-secondary">&ldquo;Dropped 30 blankets before work and received delivery confirmation the same evening when they reached Anbu Shelter.&rdquo;</p>
        </article>
        <article class="card">
          <div class="flex items-center gap-3 mb-3">
            <span class="avatar">AS</span>
            <div>
              <div class="heading-sm">Anbu Shelter</div>
              <div class="text-xs text-muted">Partner Night Shelter</div>
            </div>
          </div>
          <p class="text-sm text-secondary">&ldquo;When 15 more footpath guests arrived at 8 PM, we updated our request mid-route and the volunteer saw the revised count immediately.&rdquo;</p>
        </article>
        <article class="card">
          <div class="flex items-center gap-3 mb-3">
            <span class="avatar">RK</span>
            <div>
              <div class="heading-sm">Ravi K.</div>
              <div class="text-xs text-muted">Verified Courier</div>
            </div>
          </div>
          <p class="text-sm text-secondary">&ldquo;Zero wasted trips—the 15-minute claim lock guarantees nobody else picks up the same bundle while I am on the road.&rdquo;</p>
        </article>
      </section>
    </div>
  `;

  let miniMapCtrl = null;
  let lastMiniLocKey = null;

  function updateView(s) {
    const blankets = s.stats.blanketsDonated || 0;
    const jackets = s.stats.jacketsDonated || 0;
    const total = blankets + jackets;
    const goal = 300;
    const pct = Math.min(100, Math.round((total / goal) * 100));

    const heroTotalEl = container.querySelector("[data-hero-total]");
    const heroPctEl = container.querySelector("[data-hero-pct]");
    const heroBarEl = container.querySelector("[data-hero-bar]");
    const heroBarWrap = container.querySelector("[data-hero-bar-wrap]");
    const heroSheltersEl = container.querySelector("[data-hero-shelters]");
    const heroDeliveredEl = container.querySelector("[data-hero-delivered]");
    const heroVolsEl = container.querySelector("[data-hero-vols]");

    if (heroTotalEl) heroTotalEl.textContent = String(total);
    if (heroPctEl) heroPctEl.textContent = `${pct}% of ${goal} goal`;
    if (heroBarEl) heroBarEl.style.width = `${pct}%`;
    if (heroBarWrap) heroBarWrap.setAttribute("aria-valuenow", String(total));
    if (heroSheltersEl) heroSheltersEl.textContent = String(s.stats.openRequests || 0);
    if (heroDeliveredEl) heroDeliveredEl.textContent = String(s.stats.deliveriesDone || 0);
    if (heroVolsEl) heroVolsEl.textContent = String(s.stats.activeVolunteers || 0);

    const kpis = {
      blankets,
      jackets,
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
          { label: "Blankets", value: blankets, color: "#F59E0B" },
          { label: "Jackets", value: jackets, color: "#3B82C4" }
        ],
        "Total Items"
      );
    }

    const subEl = container.querySelector("[data-home-map-sub]");
    const uLoc = s.userLocation;
    if (subEl) {
      subEl.textContent =
        uLoc?.status === "granted"
          ? `Centered near ${uLoc.label || "your current location"}`
          : "Allow location access to view hubs and shelters near you";
    }

    const miniMapEl = container.querySelector("[data-home-minimap]");
    if (miniMapEl) {
      const locKey = `${uLoc?.status || "idle"}:${uLoc?.lat ?? ""}:${uLoc?.lng ?? ""}`;
      if (miniMapCtrl && uLoc?.status === "granted" && lastMiniLocKey === locKey) {
        miniMapCtrl.updateData({
          userLocation: uLoc,
          collectionPoints: s.stats.collectionPoints || [],
          requests: s.requests || [],
          bundles: s.bundles || []
        });
      } else {
        if (miniMapCtrl) {
          miniMapCtrl.destroy();
          miniMapCtrl = null;
        }
        lastMiniLocKey = locKey;
        miniMapCtrl = renderMiniPreviewMap(miniMapEl, {
          userLocation: uLoc,
          collectionPoints: s.stats.collectionPoints || [],
          requests: s.requests || [],
          bundles: s.bundles || []
        });
      }
    }
  }

  function onClick(e) {
    if (e.target.closest("[data-request-location]")) {
      store.requestUserLocation();
      return;
    }
    const navBtn = e.target.closest("[data-nav]");
    if (navBtn) {
      navigate(navBtn.dataset.nav);
    }
  }

  let lastHomeSig = "";

  function computeHomeSig(s) {
    const st = s.stats || {};
    const uLoc = s.userLocation || {};
    return JSON.stringify([
      st.blanketsDonated,
      st.jacketsDonated,
      st.deliveriesDone,
      st.openRequests,
      st.activeVolunteers,
      (s.auditLog || []).slice(0, 5).map((a) => [a.id, a.message, a.timestamp]),
      uLoc.status,
      uLoc.lat,
      uLoc.lng,
      uLoc.label,
      (st.collectionPoints || []).map((c) => [c.id, c.totalItems]),
      (s.requests || []).length,
      (s.bundles || []).length
    ]);
  }

  container.addEventListener("click", onClick);
  const unsub = store.subscribe((s) => {
    if (!s.authSession) return;
    const nextSig = computeHomeSig(s);
    if (nextSig !== lastHomeSig) {
      lastHomeSig = nextSig;
      updateView(s);
    }
  });
  lastHomeSig = computeHomeSig(store.getState());
  updateView(store.getState());

  return () => {
    container.removeEventListener("click", onClick);
    unsub();
    if (miniMapCtrl) {
      miniMapCtrl.destroy();
      miniMapCtrl = null;
    }
  };
}
