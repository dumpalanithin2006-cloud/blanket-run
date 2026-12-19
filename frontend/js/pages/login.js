/**
 * Blanket Run — 2-Step OTP Sign In / Onboarding First Interface (#/login)
 * Step 1: Choose role + enter name & phone/email -> POST /auth/request-otp
 * Step 2: Enter 6-digit OTP (with Demo Auto-Fill pill when OtpDeliveryMode=demo) -> POST /auth/verify-otp
 */

import * as api from "../api.js";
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
  let step = 1; // 1 = request OTP, 2 = verify OTP
  let selectedRole = store.getState().role || "volunteer";
  let selectedVehicle = "Car";
  let busy = false;
  let errorMsg = "";
  let otpChallenge = null; // { maskedContact, expiresInSeconds, deliveryMode, demoOtp }
  let formDraft = {
    name: "",
    contact: "",
    otp: "",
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
                Sign in with 2-step OTP verification.
              </h1>

              <p class="text-body" style="color:rgba(255,255,255,0.84);max-width:46ch;">
                Every signed-in member helps move warm blankets and jackets from local collection points to verified shelters and outreach teams with complete accountability.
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

          <!-- Right 2-Step OTP Sign-In / Sign-Up Card -->
          <article class="card login-card">
            <div class="login-card-header">
              <div>
                <span class="badge badge-frost mb-2">${icons.lock(13)}<span>Step ${step} of 2 • OTP Verification</span></span>
                <h2 class="heading-lg">${step === 1 ? (authMode === "login" ? "Sign in to your account" : "Create your Blanket Run account") : "Enter your 6-digit verification code"}</h2>
                <p class="text-sm text-secondary mt-1">
                  ${
                    step === 1
                      ? "Enter your phone or email to receive a one-time 6-digit verification code."
                      : `We sent a 6-digit code to ${escapeHtml(otpChallenge?.maskedContact || "your contact")}. Expires in 5 minutes.`
                  }
                </p>
              </div>
            </div>

            ${
              step === 1
                ? `
              <div class="segmented" role="tablist" aria-label="Authentication mode">
                <button type="button" role="tab" aria-selected="${authMode === "login"}" class="segmented-btn ${authMode === "login" ? "is-active" : ""}" data-auth-mode="login">
                  Log In
                </button>
                <button type="button" role="tab" aria-selected="${authMode === "signup"}" class="segmented-btn ${authMode === "signup" ? "is-active" : ""}" data-auth-mode="signup">
                  Sign Up
                </button>
              </div>

              <form class="flex-col gap-4" data-request-otp-form novalidate>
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

                <div class="grid-2">
                  <div class="field">
                    <label for="login-name" class="heading-sm">${escapeHtml(nameMeta.label)}</label>
                    <input id="login-name" type="text" class="input-plain mt-1" placeholder="${escapeHtml(nameMeta.placeholder)}" value="${escapeHtml(formDraft.name)}" required autocomplete="name">
                  </div>
                  <div class="field">
                    <label for="login-contact" class="heading-sm">Phone or Email</label>
                    <input id="login-contact" type="text" class="input-plain mt-1" placeholder="+91 98422 11041 or email" value="${escapeHtml(formDraft.contact)}" required autocomplete="username">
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

                <button type="submit" class="btn btn-primary btn-lg w-full" ${busy ? "disabled" : ""}>
                  ${busy ? '<span class="spinner"></span><span>Sending OTP...</span>' : `${icons.shield(18)}<span>Send Verification Code</span>`}
                </button>
              </form>
            `
                : `
              <form class="flex-col gap-4" data-verify-otp-form novalidate>
                ${
                  otpChallenge?.demoOtp
                    ? `
                  <div class="card" style="background:var(--bg-warm-tint);border-color:rgba(245,158,11,0.35);padding:12px 14px;">
                    <div class="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <span class="badge badge-warning">Hackathon Demo Mode</span>
                        <div class="text-xs text-secondary mt-1">Demo OTP ready (not enabled in production).</div>
                      </div>
                      <button type="button" class="btn btn-warm btn-sm" data-autofill-otp="${escapeHtml(otpChallenge.demoOtp)}">
                        Auto-Fill ${escapeHtml(otpChallenge.demoOtp)}
                      </button>
                    </div>
                  </div>
                `
                    : ""
                }

                <div class="field">
                  <label for="login-otp" class="heading-sm">6-Digit OTP Code</label>
                  <input id="login-otp" type="text" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" class="input-plain mt-1 tabular-nums" style="font-size:1.35rem;letter-spacing:0.28em;text-align:center;font-weight:800;" placeholder="000000" value="${escapeHtml(formDraft.otp)}" autocomplete="one-time-code" required>
                </div>

                ${
                  errorMsg
                    ? `<div class="banner banner-danger" role="alert" style="padding:10px 12px;"><span class="text-sm" style="font-weight:600;">${escapeHtml(errorMsg)}</span></div>`
                    : ""
                }

                <button type="submit" class="btn btn-primary btn-lg w-full" ${busy ? "disabled" : ""}>
                  ${busy ? '<span class="spinner"></span><span>Verifying...</span>' : `${icons.check(18)}<span>Verify & Sign In</span>`}
                </button>

                <div class="flex items-center justify-between flex-wrap gap-2">
                  <button type="button" class="btn btn-ghost btn-sm" data-back-step1 ${busy ? "disabled" : ""}>
                    ${icons.chevronLeft(16)}
                    <span>Change contact</span>
                  </button>
                  <button type="button" class="btn btn-secondary btn-sm" data-resend-otp ${busy ? "disabled" : ""}>
                    ${icons.refresh(15)}
                    <span>Resend OTP</span>
                  </button>
                </div>
              </form>
            `
            }

            <div class="login-demo-divider">
              <span>Or 1-tap demo account</span>
            </div>

            <div class="flex flex-wrap gap-2" aria-label="Quick demo sign-in accounts">
              ${DEMO_ACCOUNTS.map(
                (acct, idx) => `
                <button type="button" class="chip" data-demo-login="${idx}" ${busy ? "disabled" : ""}>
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
    const nameEl = container.querySelector("#login-name");
    const contactEl = container.querySelector("#login-contact");
    const otpEl = container.querySelector("#login-otp");
    const areaEl = container.querySelector("#login-area");
    if (nameEl) formDraft.name = nameEl.value;
    if (contactEl) formDraft.contact = contactEl.value;
    if (otpEl) formDraft.otp = otpEl.value;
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

  async function submitOtpRequest({ autoComplete = false, demoAccount = null } = {}) {
    if (busy) return;
    const role = demoAccount ? demoAccount.role : selectedRole;
    const name = demoAccount ? demoAccount.name : formDraft.name.trim();
    const contact = demoAccount ? demoAccount.phone : formDraft.contact.trim();
    const area = demoAccount ? demoAccount.area : (formDraft.area.trim() || "RS Puram, Coimbatore");
    const vehicleType = demoAccount ? (demoAccount.vehicleType || "Car") : selectedVehicle;
    const shelterName = demoAccount ? (demoAccount.shelterName || demoAccount.name) : (role === "shelter" ? name : "");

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

    busy = true;
    errorMsg = "";
    render();

    try {
      const res = await api.requestOtp({
        contact,
        role,
        name,
        area,
        vehicleType,
        shelterName
      });
      if (destroyed) return;

      if (autoComplete && res?.demoOtp) {
        const verified = await api.verifyOtp({
          contact,
          otp: res.demoOtp,
          role,
          name,
          area,
          vehicleType,
          shelterName
        });
        if (destroyed) return;
        busy = false;
        const u = verified.user || {};
        finishSignIn({
          userId: u.userId,
          role: u.role || role,
          name: u.name || name,
          shelterName: u.shelterName || shelterName,
          phone: contact.includes("@") ? "" : contact,
          email: contact.includes("@") ? contact : "",
          maskedContact: u.maskedContact || res.maskedContact,
          area: u.area || area,
          vehicleType: u.vehicleType || vehicleType,
          token: verified.token,
          tokenExpiresAt: verified.expiresAt
        });
        return;
      }

      otpChallenge = res;
      formDraft.otp = "";
      step = 2;
      busy = false;
      render();
      container.querySelector("#login-otp")?.focus();
      toast({
        title: "Verification code sent",
        message: `Check ${res.maskedContact} (valid for 5 minutes).`,
        type: "info"
      });
    } catch (err) {
      if (destroyed) return;
      busy = false;
      if (autoComplete && demoAccount) {
        // Fallback when backend isn't reachable for 1-tap demo exploration
        finishSignIn(demoAccount);
        return;
      }
      if (err.code === "NETWORK_ERROR") {
        errorMsg = "Cannot reach the backend API. Start SAM Local on port 3000 or set API_MODE = \"mock\" in js/config.js.";
      } else {
        errorMsg = err.message || "Could not send verification code.";
      }
      render();
    }
  }

  async function submitOtpVerify() {
    if (busy) return;
    syncDraftFromDom();
    const otp = formDraft.otp.trim();
    if (!/^\d{6}$/.test(otp)) {
      errorMsg = "Enter the 6-digit numeric verification code.";
      render();
      container.querySelector("#login-otp")?.focus();
      return;
    }

    busy = true;
    errorMsg = "";
    render();

    const contact = formDraft.contact.trim();
    const name = formDraft.name.trim();
    try {
      const verified = await api.verifyOtp({
        contact,
        otp,
        role: selectedRole,
        name,
        area: formDraft.area.trim() || "RS Puram, Coimbatore",
        vehicleType: selectedVehicle,
        shelterName: selectedRole === "shelter" ? name : ""
      });
      if (destroyed) return;
      busy = false;
      const u = verified.user || {};
      finishSignIn({
        userId: u.userId,
        role: u.role || selectedRole,
        name: u.name || name,
        shelterName: u.shelterName || (selectedRole === "shelter" ? name : ""),
        phone: contact.includes("@") ? "" : contact,
        email: contact.includes("@") ? contact : "",
        maskedContact: u.maskedContact || otpChallenge?.maskedContact || "",
        area: u.area || formDraft.area.trim() || "RS Puram, Coimbatore",
        vehicleType: u.vehicleType || selectedVehicle,
        token: verified.token,
        tokenExpiresAt: verified.expiresAt
      });
    } catch (err) {
      if (destroyed) return;
      busy = false;
      errorMsg = err.message || "Invalid or expired verification code.";
      render();
    }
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

    const fillBtn = e.target.closest("[data-autofill-otp]");
    if (fillBtn) {
      formDraft.otp = fillBtn.dataset.autofillOtp;
      const otpInput = container.querySelector("#login-otp");
      if (otpInput) {
        otpInput.value = formDraft.otp;
        otpInput.focus();
      }
      return;
    }

    if (e.target.closest("[data-back-step1]")) {
      step = 1;
      errorMsg = "";
      render();
      return;
    }

    if (e.target.closest("[data-resend-otp]")) {
      submitOtpRequest({ autoComplete: false });
      return;
    }

    const demoBtn = e.target.closest("[data-demo-login]");
    if (demoBtn) {
      const idx = Number(demoBtn.dataset.demoLogin);
      const acct = DEMO_ACCOUNTS[idx];
      if (acct) {
        submitOtpRequest({ autoComplete: true, demoAccount: acct });
      }
    }
  }

  function onSubmit(e) {
    if (e.target.closest("[data-request-otp-form]")) {
      e.preventDefault();
      syncDraftFromDom();
      submitOtpRequest({ autoComplete: false });
      return;
    }
    if (e.target.closest("[data-verify-otp-form]")) {
      e.preventDefault();
      submitOtpVerify();
    }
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
