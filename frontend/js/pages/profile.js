/**
 * Blanket Run — Profile & Settings Page (#/profile)
 */

import * as api from "../api.js";
import * as store from "../store.js";
import { navigate } from "../router.js";
import { icons } from "../icons.js";
import { toast } from "../ui.js";
import { escapeHtml } from "../utils.js";

const ROLES = [
  { id: "volunteer", label: "Volunteer", desc: "Claim pickups, track holds & deliver", icon: icons.volunteer(20) },
  { id: "donor", label: "Donor", desc: "Log winter gear & track impact", icon: icons.donor(20) },
  { id: "shelter", label: "Shelter", desc: "Request supplies & edit counts", icon: icons.shelter(20) },
  { id: "admin", label: "Admin", desc: "Approve shelters & monitor ops", icon: icons.admin(20) }
];

let deferredInstallPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
});

export function mount(container) {
  let destroyed = false;
  let pingStatus = { state: "idle", latencyMs: null, message: "" };

  function render() {
    if (destroyed) return;
    const state = store.getState();
    const vol = state.volunteerProfile || {
      volunteerName: "Ravi",
      phone: "+91 98422 11041",
      area: "RS Puram, Coimbatore",
      vehicleType: "Car"
    };
    const isMock = api.isMockMode();

    const auth = state.authSession;
    const displayUserName = auth?.name || vol.volunteerName;

    container.innerHTML = `
      <div class="flex-col gap-6" style="max-width:960px;margin:0 auto;">
        <!-- Signed-in Session Card -->
        <article class="card flex items-center justify-between flex-wrap gap-3">
          <div>
            <span class="badge badge-success">${icons.lock(13)}<span>Signed In</span></span>
            <h2 class="heading-md mt-2">${escapeHtml(displayUserName)}</h2>
            <p class="text-xs text-muted mt-1">
              Role: <strong style="text-transform:capitalize;">${escapeHtml(state.role)}</strong>
              ${auth?.phone ? ` • ${escapeHtml(auth.phone)}` : auth?.email ? ` • ${escapeHtml(auth.email)}` : ""}
            </p>
          </div>
          <button type="button" class="btn btn-danger btn-sm" data-logout-btn>
            ${icons.logOut(16)}
            <span>Log Out</span>
          </button>
        </article>

        <!-- Role Switcher -->
        <article class="card">
          <h2 class="heading-lg mb-1">Active Role</h2>
          <p class="text-sm text-secondary mb-4">Switch perspectives for your session. Navigation items adapt automatically.</p>
          <div class="role-grid" role="radiogroup" aria-label="Choose active role">
            ${ROLES.map(
              (r) => `
              <button type="button" class="role-card ${state.role === r.id ? "is-active" : ""}" data-set-role="${r.id}" role="radio" aria-checked="${state.role === r.id}">
                <div style="color:var(--brand-frost);">${r.icon}</div>
                <strong class="heading-sm">${r.label}</strong>
                <span class="text-xs text-muted">${r.desc}</span>
              </button>
            `
            ).join("")}
          </div>
        </article>

        <!-- Profile Editing + Preferences -->
        <div class="split-layout">
          <article class="card">
            <h2 class="heading-md mb-4">Identity & Profile</h2>
            <form class="flex-col gap-4" data-profile-form>
              <div class="field">
                <div class="float-field">
                  <input id="prof-vol-name" type="text" class="float-input" placeholder=" " value="${escapeHtml(vol.volunteerName)}">
                  <label for="prof-vol-name" class="float-label">Volunteer Name (this tab)</label>
                </div>
              </div>
              <div class="field">
                <div class="float-field">
                  <input id="prof-vol-area" type="text" class="float-input" placeholder=" " value="${escapeHtml(vol.area)}">
                  <label for="prof-vol-area" class="float-label">Base Area</label>
                </div>
              </div>
              <div class="field">
                <span class="heading-sm">Vehicle Type</span>
                <div class="segmented mt-1">
                  ${["Bike", "Car", "Van"]
                    .map(
                      (v) => `<button type="button" class="segmented-btn ${vol.vehicleType === v ? "is-active" : ""}" data-prof-veh="${v}">${v}</button>`
                    )
                    .join("")}
                </div>
              </div>
              <div class="field">
                <div class="float-field">
                  <input id="prof-donor-name" type="text" class="float-input" placeholder=" " value="${escapeHtml(state.donorName)}">
                  <label for="prof-donor-name" class="float-label">Default Donor Name</label>
                </div>
              </div>
              <button type="submit" class="btn btn-primary">Save Profile</button>
            </form>
          </article>

          <article class="card flex-col gap-5">
            <div>
              <h2 class="heading-md mb-3">Appearance & Accessibility</h2>
              <div class="text-xs text-muted mb-2">Theme</div>
              <div class="segmented" role="radiogroup" aria-label="Theme mode">
                <button type="button" class="segmented-btn ${state.theme === "light" ? "is-active" : ""}" data-set-theme="light">Light</button>
                <button type="button" class="segmented-btn ${state.theme === "dark" ? "is-active" : ""}" data-set-theme="dark">Dark</button>
                <button type="button" class="segmented-btn ${state.theme === "system" ? "is-active" : ""}" data-set-theme="system">System</button>
              </div>
            </div>

            <div class="flex items-center justify-between gap-3">
              <div>
                <div class="heading-sm">Reduced Motion</div>
                <div class="text-xs text-muted">Disable snowfall & slide animations</div>
              </div>
              <button type="button" class="chip ${state.reducedMotion ? "is-active" : ""}" data-toggle-motion aria-pressed="${state.reducedMotion}">
                ${state.reducedMotion ? "Enabled" : "Off"}
              </button>
            </div>

            <div>
              <label for="prof-lang" class="heading-sm">Language</label>
              <select id="prof-lang" class="input-plain mt-2" data-lang-select>
                <option value="en" ${state.language === "en" ? "selected" : ""}>English (Default)</option>
                <option value="ta" ${state.language === "ta" ? "selected" : ""}>தமிழ் (Coming soon)</option>
                <option value="hi" ${state.language === "hi" ? "selected" : ""}>हिन्दी (Coming soon)</option>
              </select>
            </div>

            <div class="flex items-center justify-between gap-3" style="padding-top:12px;border-top:1px solid var(--border-subtle);">
              <div>
                <div class="heading-sm">Install Blanket Run App</div>
                <div class="text-xs text-muted">PWA offline shell ready</div>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" data-install-pwa>
                ${icons.download(16)}
                <span>${deferredInstallPrompt ? "Install App" : "PWA Status"}</span>
              </button>
            </div>
          </article>
        </div>

        <!-- Backend Connection & Architecture -->
        <article class="card flex-col gap-4">
          <div class="flex items-center justify-between flex-wrap gap-3">
            <div>
              <div class="flex items-center gap-2">
                <h2 class="heading-md">Backend & AWS Architecture</h2>
                <span class="badge ${isMock ? "badge-warning" : "badge-success"}">${isMock ? "Mock Mode (localStorage)" : "Live AWS API"}</span>
              </div>
              <p class="text-xs text-muted mt-1">
                ${
                  pingStatus.state === "ok"
                    ? `Ping succeeded in ${pingStatus.latencyMs} ms`
                    : pingStatus.state === "err"
                    ? `Ping failed: ${escapeHtml(pingStatus.message)}`
                    : "Test connectivity to the configured API layer."
                }
              </p>
            </div>
            <button type="button" class="btn btn-secondary" data-ping-api ${pingStatus.state === "loading" ? "disabled" : ""}>
              ${pingStatus.state === "loading" ? '<span class="spinner"></span><span>Pinging...</span>' : `${icons.refresh(16)}<span>Ping API</span>`}
            </button>
          </div>

          <div class="arch-diagram" aria-label="AWS Serverless Architecture">
            <span class="arch-node">AWS Amplify (SPA)</span>
            <span class="text-muted">→</span>
            <span class="arch-node">API Gateway (REST + CORS)</span>
            <span class="text-muted">→</span>
            <span class="arch-node">AWS Lambda (Idempotent Claim)</span>
            <span class="text-muted">→</span>
            <span class="arch-node">Amazon DynamoDB (Conditional Lock)</span>
          </div>

          <p class="text-sm text-secondary">
            <strong>Concurrency guarantee:</strong> Every claim carries a UUID <code>requestToken</code>. DynamoDB enforces <code>attribute_not_exists(claimedBy) OR holdExpiresAt &lt;= :now</code> so simultaneous volunteers never double-claim a bundle, while shelters can edit quantities mid-route with automatic volunteer alerts.
          </p>
        </article>
      </div>
    `;
  }

  let selectedVehicle = (store.getState().volunteerProfile && store.getState().volunteerProfile.vehicleType) || "Car";

  async function onClick(e) {
    if (e.target.closest("[data-logout-btn]")) {
      destroyed = true;
      store.logoutUser();
      toast({ title: "Signed out", message: "Please log in to continue.", type: "info" });
      navigate("login", { replace: true });
      return;
    }

    const roleBtn = e.target.closest("[data-set-role]");
    if (roleBtn) {
      store.setRole(roleBtn.dataset.setRole);
      toast({ title: `Switched to ${roleBtn.dataset.setRole}`, message: "Navigation updated.", type: "info" });
      render();
      return;
    }

    const themeBtn = e.target.closest("[data-set-theme]");
    if (themeBtn) {
      store.setTheme(themeBtn.dataset.setTheme);
      render();
      return;
    }

    if (e.target.closest("[data-toggle-motion]")) {
      store.setReducedMotion(!store.getState().reducedMotion);
      render();
      return;
    }

    const vehBtn = e.target.closest("[data-prof-veh]");
    if (vehBtn) {
      selectedVehicle = vehBtn.dataset.profVeh;
      container.querySelectorAll("[data-prof-veh]").forEach((b) => {
        b.classList.toggle("is-active", b.dataset.profVeh === selectedVehicle);
      });
      return;
    }

    if (e.target.closest("[data-install-pwa]")) {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        render();
      } else {
        toast({
          title: "PWA Ready",
          message: "Use your browser menu ('Install app' / 'Add to Home screen') to install Blanket Run.",
          type: "info"
        });
      }
      return;
    }

    if (e.target.closest("[data-ping-api]")) {
      pingStatus = { state: "loading", latencyMs: null, message: "" };
      render();
      try {
        const ms = await api.pingBackend();
        pingStatus = { state: "ok", latencyMs: ms, message: "" };
        toast({ title: "API reachable", message: `Responded in ${ms} ms`, type: "success" });
      } catch (err) {
        pingStatus = { state: "err", latencyMs: null, message: err.message };
        toast({ title: "API unreachable", message: err.message, type: "danger" });
      }
      render();
    }
  }

  function onSubmit(e) {
    const form = e.target.closest("[data-profile-form]");
    if (!form) return;
    e.preventDefault();
    const volName = container.querySelector("#prof-vol-name")?.value.trim() || "Ravi";
    const volArea = container.querySelector("#prof-vol-area")?.value.trim() || "RS Puram, Coimbatore";
    const donorName = container.querySelector("#prof-donor-name")?.value.trim() || "Rahul";
    const prevVol = store.getState().volunteerProfile || {};

    store.setVolunteerProfile({
      volunteerName: volName,
      phone: prevVol.phone || "+91 98422 11041",
      area: volArea,
      vehicleType: selectedVehicle
    });
    store.setDonorName(donorName);
    toast({ title: "Profile saved", message: `Active volunteer: ${volName} (${selectedVehicle})`, type: "success" });
    render();
  }

  function onChange(e) {
    if (e.target.matches("[data-lang-select]")) {
      store.setLanguage(e.target.value);
      toast({ title: "Language preference saved", message: "Full translations coming in v2.", type: "info" });
    }
  }

  function computeProfileSig(state) {
    const vol = state.volunteerProfile || {};
    const auth = state.authSession || {};
    return JSON.stringify([
      auth.userId,
      auth.name,
      auth.phone,
      auth.email,
      state.role,
      vol.volunteerName,
      vol.phone,
      vol.area,
      vol.vehicleType,
      state.donorName,
      state.theme,
      state.reducedMotion,
      state.language
    ]);
  }

  let lastProfileSig = "";

  container.addEventListener("click", onClick);
  container.addEventListener("submit", onSubmit);
  container.addEventListener("change", onChange);
  const unsub = store.subscribe((state) => {
    if (!state.authSession) return;
    const nextSig = computeProfileSig(state);
    if (nextSig !== lastProfileSig) {
      lastProfileSig = nextSig;
      render();
    }
  });
  lastProfileSig = computeProfileSig(store.getState());
  render();

  return () => {
    destroyed = true;
    container.removeEventListener("click", onClick);
    container.removeEventListener("submit", onSubmit);
    container.removeEventListener("change", onChange);
    unsub();
  };
}
