/**
 * Blanket Run — Sign In / Onboarding First Interface (#/login)
 * Mandatory entry gate ensuring every volunteer, donor, shelter, or admin signs in
 * before entering the workspace.
 */

import * as store from "../store.js";
import { navigate } from "../router.js";
import { icons } from "../icons.js";
import { toast } from "../ui.js";
import { escapeHtml } from "../utils.js";

const ROLES = [
  { id: "volunteer", label: "Volunteer", hint: "Claim & deliver routes", icon: () => icons.volunteer(20) },
  { id: "donor", label: "Donor", hint: "Donate gear or sponsor", icon: () => icons.donor(20) },
  { id: "shelter", label: "Shelter", hint: "Request urgent supplies", icon: () => icons.shelter(20) },
  { id: "admin", label: "Admin", hint: "Approve & oversee ops", icon: () => icons.admin(20) }
];

const DEMO_ACCOUNTS = [
  {
    label: "Ravi • Volunteer",
    role: "volunteer",
    name: "Ravi",
    phone: "+91 98422 11041",
    area: "RS Puram, Coimbatore",
    vehicleType: "Car"
  },
  {
    label: "Arjun • Volunteer",
    role: "volunteer",
    name: "Arjun",
    phone: "+91 98422 22089",
    area: "Gandhipuram, Coimbatore",
    vehicleType: "Car"
  },
  {
    label: "Rahul • Donor",
    role: "donor",
    name: "Rahul",
    phone: "+91 98430 55120",
    area: "Peelamedu, Coimbatore"
  },
  {
    label: "Anbu Shelter",
    role: "shelter",
    name: "Anbu Shelter",
    shelterName: "Anbu Shelter",
    phone: "+91 98422 90101",
    area: "Singanallur, Coimbatore"
  },
  {
    label: "Ops Admin",
    role: "admin",
    name: "Ops Admin",
    phone: "+91 98422 00001",
    area: "Control Room"
  }
];

export function mount(container) {
  let destroyed = false;
  let authMode = "login"; // login | signup
  let selectedRole = store.getState().role || "volunteer";
  let selectedVehicle = "Car";
  let errorMsg = "";
  let formDraft = {
    name: "",
    contact: "",
    passcode: "",
    area: "RS Puram, Coimbatore"
  };

  function getNameMeta(role) {
    if (role === "shelter") return { label: "Shelter / Organization Name", placeholder: "e.g., Anbu Night Shelter" };
    if (role === "admin") return { label: "Coordinator Name", placeholder: "e.g., Priya Nair" };
    if (role === "donor") return { label: "Donor Full Name", placeholder: "e.g., Rahul Menon" };
    return { label: "Volunteer Full Name", placeholder: "e.g., Ravi Kumar" };
  }

  function render() {
    if (destroyed) return;
    const stats = store.getState().stats || {};
    const nameMeta = getNameMeta(selectedRole);

    container.innerHTML = `
      <section class="login-shell" aria-label="Sign in to Blanket Run">
        <div class="login-grid">
          <!-- Left Humanitarian Brand & Trust Brief -->
          <aside class="login-hero">
            <div class="hero-aurora" aria-hidden="true"></div>
            <div class="frost-mote" aria-hidden="true"></div>
            <div class="frost-mote" aria-hidden="true"></div>

            <div class="login-hero-content">
              <span class="hero-pill">
                ${icons.shield(14)}
                <span>Verified Winter Relief Network</span>
              </span>

              <h1 class="heading-xl" style="color:#FFFFFF;font-size:clamp(1.75rem,3.4vw,2.45rem);line-height:1.15;">
                Sign in to coordinate winter deliveries tonight.
              </h1>

              <p class="text-body" style="color:rgba(255,255,255,0.84);max-width:46ch;">
                Every signed-in member helps move warm blankets and jackets from local collection points to verified shelters and footpath outreach teams with complete accountability.
              </p>

              <div class="login-trust-list">
                <div class="login-trust-item">
                  <span class="login-trust-icon">${icons.lock(16)}</span>
                  <div>
                    <strong>Atomic 15-Minute Pickup Locks</strong>
                    <span>Prevents two volunteers from racing for the same bundle.</span>
                  </div>
                </div>
                <div class="login-trust-item">
                  <span class="login-trust-icon">${icons.navigation(16)}</span>
                  <div>
                    <strong>GPS & Google Maps Route Guidance</strong>
                    <span>Direct turn-by-turn directions from pickup hub to shelter drop-off.</span>
                  </div>
                </div>
                <div class="login-trust-item">
                  <span class="login-trust-icon">${icons.camera(16)}</span>
                  <div>
                    <strong>Photo-Verified Drop-Off Proof</strong>
                    <span>Every completed shelter delivery records timestamped photo evidence.</span>
                  </div>
                </div>
              </div>

              <div class="login-kpi-row">
                <div class="login-kpi">
                  <strong>${Number(stats.deliveriesDone || 4).toLocaleString()}</strong>
                  <span>Completed Drops</span>
                </div>
                <div class="login-kpi">
                  <strong>${Number(stats.openRequests || 3).toLocaleString()}</strong>
                  <span>Open Shelters</span>
                </div>
                <div class="login-kpi">
                  <strong>${Number(stats.activeVolunteers || 5).toLocaleString()}</strong>
                  <span>Active Volunteers</span>
                </div>
              </div>
            </div>
          </aside>

          <!-- Right Sign-In / Sign-Up Form Card -->
          <article class="card login-card">
            <div class="login-card-header">
              <div>
                <span class="badge badge-frost mb-2">${icons.lock(13)}<span>Member Access Required</span></span>
                <h2 class="heading-lg">${authMode === "login" ? "Sign in to your account" : "Create your Blanket Run account"}</h2>
                <p class="text-sm text-secondary mt-1">
                  ${authMode === "login" ? "Enter your credentials or pick a role profile below to begin." : "Register your role once to access live maps, pickups, and receipts."}
                </p>
              </div>
            </div>

            <div class="segmented" role="tablist" aria-label="Authentication mode">
              <button type="button" role="tab" aria-selected="${authMode === "login"}" class="segmented-btn ${authMode === "login" ? "is-active" : ""}" data-auth-mode="login">
                Log In
              </button>
              <button type="button" role="tab" aria-selected="${authMode === "signup"}" class="segmented-btn ${authMode === "signup" ? "is-active" : ""}" data-auth-mode="signup">
                Sign Up
              </button>
            </div>

            <form class="flex-col gap-4" data-login-form novalidate>
              <div>
                <span class="heading-sm" style="display:block;margin-bottom:8px;">Select Your Role</span>
                <div class="login-role-grid" role="radiogroup" aria-label="Select role">
                  ${ROLES.map(
                    (r) => `
                    <button type="button" role="radio" aria-checked="${selectedRole === r.id}" class="role-card ${selectedRole === r.id ? "is-active" : ""}" data-login-role="${r.id}">
                      <div style="color:var(--brand-frost);">${r.icon()}</div>
                      <strong class="heading-sm">${r.label}</strong>
                      <span class="text-xs text-muted">${r.hint}</span>
                    </button>
                  `
                  ).join("")}
                </div>
              </div>

              <div class="field">
                <label for="login-name" class="heading-sm">${escapeHtml(nameMeta.label)}</label>
                <input id="login-name" type="text" class="input-plain mt-1" placeholder="${escapeHtml(nameMeta.placeholder)}" value="${escapeHtml(formDraft.name)}" required autocomplete="name">
              </div>

              <div class="grid-2">
                <div class="field">
                  <label for="login-contact" class="heading-sm">Phone or Email</label>
                  <input id="login-contact" type="text" class="input-plain mt-1" placeholder="+91 98422 11041" value="${escapeHtml(formDraft.contact)}" required autocomplete="username">
                </div>
                <div class="field">
                  <label for="login-pass" class="heading-sm">Password / PIN</label>
                  <input id="login-pass" type="password" class="input-plain mt-1" placeholder="Min. 4 characters" value="${escapeHtml(formDraft.passcode)}" required autocomplete="current-password">
                </div>
              </div>

              ${
                selectedRole === "volunteer"
                  ? `
                <div class="grid-2">
                  <div class="field">
                    <label for="login-area" class="heading-sm">Dispatch Area</label>
                    <input id="login-area" type="text" class="input-plain mt-1" placeholder="RS Puram, Coimbatore" value="${escapeHtml(formDraft.area)}">
                  </div>
                  <div class="field">
                    <span class="heading-sm" style="display:block;margin-bottom:6px;">Vehicle</span>
                    <div class="segmented">
                      ${["Bike", "Car", "Van"]
                        .map(
                          (v) => `<button type="button" class="segmented-btn ${selectedVehicle === v ? "is-active" : ""}" data-login-veh="${v}">${v}</button>`
                        )
                        .join("")}
                    </div>
                  </div>
                </div>
              `
                  : ""
              }

              ${
                errorMsg
                  ? `<div class="banner banner-danger" role="alert" style="padding:10px 12px;"><span class="text-sm" style="font-weight:600;">${escapeHtml(errorMsg)}</span></div>`
                  : ""
              }

              <button type="submit" class="btn btn-primary btn-lg w-full">
                ${icons.check(18)}
                <span>${authMode === "login" ? `Log In as ${ROLES.find((r) => r.id === selectedRole)?.label || "Member"}` : `Create Account & Enter`}</span>
              </button>
            </form>

            <div class="login-demo-divider">
              <span>Or 1-tap demo account</span>
            </div>

            <div class="flex flex-wrap gap-2" aria-label="Quick demo sign-in accounts">
              ${DEMO_ACCOUNTS.map(
                (acct, idx) => `
                <button type="button" class="chip" data-demo-login="${idx}">
                  ${escapeHtml(acct.label)}
                </button>
              `
              ).join("")}
            </div>
          </article>
        </div>
      </section>
    `;
  }

  function syncDraftFromDom() {
    formDraft.name = container.querySelector("#login-name")?.value ?? formDraft.name;
    formDraft.contact = container.querySelector("#login-contact")?.value ?? formDraft.contact;
    formDraft.passcode = container.querySelector("#login-pass")?.value ?? formDraft.passcode;
    const areaEl = container.querySelector("#login-area");
    if (areaEl) formDraft.area = areaEl.value;
  }

  function finishSignIn(payload) {
    store.loginUser(payload);
    toast({
      title: `Welcome, ${payload.name}`,
      message: `Signed in as ${payload.role}.`,
      type: "success"
    });
    const nextRoute = store.consumePendingRoute?.() || "home";
    navigate(nextRoute === "login" ? "home" : nextRoute);
  }

  function onClick(e) {
    const modeBtn = e.target.closest("[data-auth-mode]");
    if (modeBtn) {
      syncDraftFromDom();
      authMode = modeBtn.dataset.authMode;
      errorMsg = "";
      render();
      return;
    }

    const roleBtn = e.target.closest("[data-login-role]");
    if (roleBtn) {
      syncDraftFromDom();
      selectedRole = roleBtn.dataset.loginRole;
      errorMsg = "";
      render();
      return;
    }

    const vehBtn = e.target.closest("[data-login-veh]");
    if (vehBtn) {
      selectedVehicle = vehBtn.dataset.loginVeh;
      container.querySelectorAll("[data-login-veh]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.loginVeh === selectedVehicle);
      });
      return;
    }

    const demoBtn = e.target.closest("[data-demo-login]");
    if (demoBtn) {
      const idx = Number(demoBtn.dataset.demoLogin);
      const acct = DEMO_ACCOUNTS[idx];
      if (acct) {
        finishSignIn(acct);
      }
    }
  }

  function onSubmit(e) {
    const form = e.target.closest("[data-login-form]");
    if (!form) return;
    e.preventDefault();
    syncDraftFromDom();

    const name = formDraft.name.trim();
    const contact = formDraft.contact.trim();
    const pass = formDraft.passcode.trim();

    if (name.length < 2) {
      errorMsg = "Please enter your name or organization name (at least 2 characters).";
      render();
      container.querySelector("#login-name")?.focus();
      return;
    }
    if (contact.length < 4) {
      errorMsg = "Please enter a valid phone number or email address.";
      render();
      container.querySelector("#login-contact")?.focus();
      return;
    }
    if (pass.length < 4) {
      errorMsg = "Please enter a password or PIN with at least 4 characters.";
      render();
      container.querySelector("#login-pass")?.focus();
      return;
    }

    const isEmail = contact.includes("@");
    finishSignIn({
      role: selectedRole,
      name,
      shelterName: selectedRole === "shelter" ? name : "",
      phone: isEmail ? "" : contact,
      email: isEmail ? contact : "",
      area: formDraft.area.trim() || "RS Puram, Coimbatore",
      vehicleType: selectedVehicle
    });
  }

  container.addEventListener("click", onClick);
  container.addEventListener("submit", onSubmit);
  render();

  return () => {
    destroyed = true;
    container.removeEventListener("click", onClick);
    container.removeEventListener("submit", onSubmit);
  };
}
