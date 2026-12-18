/**
 * Blanket Run — Main Application Shell & Bootstrap
 */

import * as store from "./store.js";
import { initRouter, navigate, onRouteChange, getCurrentRoute } from "./router.js";
import { icons, illustrations } from "./icons.js";
import { openCommandPalette, openModal } from "./ui.js";
import { escapeHtml, formatRelativeTime, getInitials, getQueryParam } from "./utils.js";

import * as homePage from "./pages/home.js";
import * as donorPage from "./pages/donor.js";
import * as shelterPage from "./pages/shelter.js";
import * as volunteerPage from "./pages/volunteer.js";
import * as adminPage from "./pages/admin.js";
import * as mapPage from "./pages/map.js";
import * as profilePage from "./pages/profile.js";

const ROUTES = {
  home: homePage.mount,
  donor: donorPage.mount,
  shelter: shelterPage.mount,
  volunteer: volunteerPage.mount,
  admin: adminPage.mount,
  map: mapPage.mount,
  profile: profilePage.mount
};

const ALL_NAV = [
  { route: "home", label: "Home", icon: () => icons.home(20), roles: ["donor", "shelter", "volunteer", "admin"] },
  { route: "donor", label: "Donate", icon: () => icons.donor(20), roles: ["donor", "admin"] },
  { route: "shelter", label: "Shelter", icon: () => icons.shelter(20), roles: ["shelter", "admin"] },
  { route: "volunteer", label: "Volunteer", icon: () => icons.volunteer(20), roles: ["volunteer", "admin"] },
  { route: "admin", label: "Admin", icon: () => icons.admin(20), roles: ["admin"] },
  { route: "map", label: "City Map", icon: () => icons.map(20), roles: ["donor", "shelter", "volunteer", "admin"] },
  { route: "profile", label: "Profile", icon: () => icons.profile(20), roles: ["donor", "shelter", "volunteer", "admin"] }
];

function getActivityRouteForRole(role) {
  if (role === "donor") return "donor";
  if (role === "shelter") return "shelter";
  return "admin";
}

function renderSidebarNav(state, currentRoute) {
  const navEl = document.getElementById("sidebar-nav");
  if (!navEl) return;

  const visibleItems = ALL_NAV.filter((item) => item.roles.includes(state.role));
  navEl.innerHTML = visibleItems
    .map(
      (item) => `
      <a href="#/${item.route}" class="nav-item ${currentRoute === item.route ? "is-active" : ""}" aria-current="${currentRoute === item.route ? "page" : "false"}" title="${escapeHtml(item.label)}">
        <span style="flex-shrink:0;">${item.icon()}</span>
        <span class="nav-label">${escapeHtml(item.label)}</span>
      </a>
    `
    )
    .join("");

  const userName =
    state.role === "volunteer"
      ? state.volunteerProfile?.volunteerName || "Ravi"
      : state.role === "donor"
      ? state.donorName
      : state.role === "shelter"
      ? state.shelterName
      : "Ops Admin";

  const avatarEl = document.getElementById("sidebar-avatar");
  const nameEl = document.getElementById("sidebar-username");
  const roleEl = document.getElementById("sidebar-role");
  if (avatarEl) avatarEl.textContent = getInitials(userName);
  if (nameEl) nameEl.textContent = userName;
  if (roleEl) roleEl.textContent = state.role;
}

function renderBottomNav(state, currentRoute) {
  const bottomEl = document.getElementById("bottom-nav");
  if (!bottomEl) return;
  const activityRoute = getActivityRouteForRole(state.role);
  const tabs = [
    { route: "home", label: "Home", icon: icons.home(20), active: currentRoute === "home" },
    { route: "volunteer", label: "Volunteer", icon: icons.volunteer(20), active: currentRoute === "volunteer" },
    { route: "map", label: "Map", icon: icons.map(20), active: currentRoute === "map" },
    { route: activityRoute, label: "Activity", icon: icons.admin(20), active: ["donor", "shelter", "admin"].includes(currentRoute) },
    { route: "profile", label: "Profile", icon: icons.profile(20), active: currentRoute === "profile" }
  ];

  bottomEl.innerHTML = tabs
    .map(
      (t) => `
      <a href="#/${t.route}" class="bottom-tab ${t.active ? "is-active" : ""}" aria-current="${t.active ? "page" : "false"}">
        <span class="bottom-tab-pill">${t.icon}</span>
        <span>${t.label}</span>
      </a>
    `
    )
    .join("");
}

function renderThemeIcon() {
  const btn = document.getElementById("theme-toggle-btn");
  if (!btn) return;
  const current = document.documentElement.getAttribute("data-theme") || "light";
  btn.innerHTML = current === "dark" ? icons.sun(18) : icons.moon(18);
  btn.setAttribute("aria-label", current === "dark" ? "Switch to light mode" : "Switch to dark mode");
}

function renderNotifications(state, open) {
  const badge = document.getElementById("notif-badge");
  const dropdown = document.getElementById("notif-dropdown");
  const unread = (state.notifications || []).filter((n) => !n.read).length;

  if (badge) {
    badge.hidden = unread === 0;
    badge.textContent = unread > 9 ? "9+" : String(unread);
  }

  if (!dropdown) return;
  dropdown.hidden = !open;
  if (!open) return;

  const list = state.notifications || [];
  dropdown.innerHTML = `
    <div class="flex items-center justify-between" style="padding:12px 16px;border-bottom:1px solid var(--border-subtle);">
      <strong class="heading-sm">Notifications</strong>
      <button type="button" class="btn btn-ghost btn-sm" style="min-height:30px;padding:0 10px;" data-mark-all-read>Mark all read</button>
    </div>
    <div class="notif-list">
      ${
        list.length
          ? list
              .map(
                (n) => `
            <button type="button" class="notif-item ${n.read ? "" : "is-unread"}" data-notif-id="${escapeHtml(n.id)}" data-notif-route="${escapeHtml(n.route || "#/home")}">
              <span class="notif-dot" style="opacity:${n.read ? 0.2 : 1};"></span>
              <div style="flex:1;min-width:0;">
                <div class="text-sm" style="font-weight:700;">${escapeHtml(n.title)}</div>
                <div class="text-xs text-secondary mt-1">${escapeHtml(n.body)}</div>
                <div class="text-xs text-muted mt-1">${formatRelativeTime(n.createdAt)}</div>
              </div>
            </button>
          `
              )
              .join("")
          : `<div class="text-sm text-muted" style="padding:24px;text-align:center;">All caught up!</div>`
      }
    </div>
  `;
}

function showOnboardingCarousel() {
  const state = store.getState();
  if (state.onboardingSeen || getQueryParam("volunteer")) {
    if (!state.onboardingSeen) store.setOnboardingSeen(true);
    return;
  }

  let slide = 0;
  let chosenRole = state.role || "volunteer";
  const slides = [
    {
      title: "Coimbatore Winter Relief",
      body: "Blanket Run connects donors, collection points, shelters, and volunteers to deliver blankets & jackets before cold nights hit."
    },
    {
      title: "Zero Double-Claims & Live Edits",
      body: "Every pickup uses an atomic 15-minute lock so two volunteers never claim the same bundle, and mid-route shelter edits trigger instant alerts."
    },
    {
      title: "Choose Your Role to Start",
      body: "Pick how you want to explore Blanket Run right now. You can switch anytime in Profile."
    }
  ];

  const contentEl = document.createElement("div");
  contentEl.className = "flex-col gap-4";

  const dlg = openModal({
    title: "Welcome to Blanket Run",
    content: contentEl,
    footer: `<div class="flex items-center justify-between w-full gap-2" data-onb-footer></div>`,
    onClose: () => store.setOnboardingSeen(true)
  });

  function renderSlide() {
    const s = slides[slide];
    contentEl.innerHTML = `
      <div style="text-align:center;padding:8px 0;">
        <div style="display:flex;justify-content:center;margin-bottom:12px;">${illustrations.onboarding(slide)}</div>
        <h3 class="heading-lg">${escapeHtml(s.title)}</h3>
        <p class="text-body mt-2">${escapeHtml(s.body)}</p>
        ${
          slide === 2
            ? `
          <div class="grid-2 mt-4" style="text-align:left;">
            ${[
              { id: "volunteer", label: "Volunteer", hint: "Claim & deliver" },
              { id: "donor", label: "Donor", hint: "Donate gear" },
              { id: "shelter", label: "Shelter", hint: "Request items" },
              { id: "admin", label: "Admin", hint: "Approve & monitor" }
            ]
              .map(
                (r) => `
              <button type="button" class="role-card ${chosenRole === r.id ? "is-active" : ""}" data-onb-role="${r.id}">
                <strong class="heading-sm">${r.label}</strong>
                <span class="text-xs text-muted">${r.hint}</span>
              </button>
            `
              )
              .join("")}
          </div>
        `
            : ""
        }
        <div class="flex justify-center gap-2 mt-5" aria-label="Slide indicator">
          ${[0, 1, 2]
            .map(
              (idx) => `<span style="width:${idx === slide ? "22px" : "8px"};height:8px;border-radius:999px;background:${idx === slide ? "var(--brand-frost)" : "var(--border-default)"};transition:all 200ms;"></span>`
            )
            .join("")}
        </div>
      </div>
    `;

    const footerEl = dlg.element.querySelector("[data-onb-footer]");
    if (footerEl) {
      footerEl.innerHTML = `
        <button type="button" class="btn btn-ghost" data-onb-skip>${slide === 2 ? "Back" : "Skip"}</button>
        <button type="button" class="btn btn-primary" data-onb-next>${slide === 2 ? "Get Started" : "Next"}</button>
      `;
    }
  }

  dlg.element.addEventListener("click", (e) => {
    const roleBtn = e.target.closest("[data-onb-role]");
    if (roleBtn) {
      chosenRole = roleBtn.dataset.onbRole;
      store.setRole(chosenRole);
      renderSlide();
      return;
    }
    if (e.target.closest("[data-onb-skip]")) {
      if (slide === 2) {
        slide = 1;
        renderSlide();
      } else {
        store.setOnboardingSeen(true);
        dlg.close();
      }
      return;
    }
    if (e.target.closest("[data-onb-next]")) {
      if (slide < 2) {
        slide += 1;
        renderSlide();
      } else {
        store.setRole(chosenRole);
        store.setOnboardingSeen(true);
        dlg.close();
        if (chosenRole !== "volunteer" || getCurrentRoute() === "home") {
          navigate(chosenRole === "volunteer" ? "volunteer" : chosenRole);
        }
      }
    }
  });

  renderSlide();
}

function triggerCommandPalette() {
  const state = store.getState();
  const items = [
    ...ALL_NAV.map((n) => ({
      label: n.label,
      hint: `#/${n.route}`,
      group: "Page",
      icon: n.icon(),
      action: () => navigate(n.route)
    })),
    {
      label: "Toggle Dark / Light Theme",
      hint: "Switch color theme",
      group: "Action",
      icon: icons.moon(18),
      action: () => store.toggleThemeQuick()
    },
    ...(state.bundles || []).slice(0, 8).map((b) => ({
      label: `${b.bundleId} — ${b.quantity} ${b.itemType}`,
      hint: `${b.collectionPoint} → ${b.shelterName || "Shelter"} (${b.status})`,
      group: "Bundle",
      icon: icons.box(18),
      action: () => navigate("volunteer")
    })),
    ...(state.requests || []).slice(0, 6).map((r) => ({
      label: `${r.shelterName} (${r.requestId})`,
      hint: `${r.quantity} ${r.itemType} • ${r.urgency}`,
      group: "Shelter",
      icon: icons.shelter(18),
      action: () => navigate("shelter")
    }))
  ];

  openCommandPalette({
    items,
    onSelect: (item) => item.action()
  });
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {
        // Ignore registration error in unsupported contexts
      });
    });
  }
}

function bootstrap() {
  const shellEl = document.getElementById("app-shell");
  const viewportEl = document.getElementById("page-viewport");
  const titleEl = document.getElementById("topbar-title");
  const globalOfflineEl = document.getElementById("global-offline-banner");
  let notifOpen = false;

  function syncShell(state) {
    shellEl?.classList.toggle("is-collapsed", Boolean(state.sidebarCollapsed));
    if (globalOfflineEl) {
      globalOfflineEl.hidden = state.online;
    }
    const route = getCurrentRoute();
    renderSidebarNav(state, route);
    renderBottomNav(state, route);
    renderThemeIcon();
    renderNotifications(state, notifOpen);
  }

  document.getElementById("sidebar-collapse-btn")?.addEventListener("click", () => {
    store.setSidebarCollapsed(!store.getState().sidebarCollapsed);
  });

  document.getElementById("sidebar-user-btn")?.addEventListener("click", () => {
    navigate("profile");
  });

  document.getElementById("theme-toggle-btn")?.addEventListener("click", () => {
    store.toggleThemeQuick();
  });

  document.getElementById("cmd-palette-btn")?.addEventListener("click", triggerCommandPalette);

  const notifBtn = document.getElementById("notif-btn");
  const notifDropdown = document.getElementById("notif-dropdown");

  notifBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    notifOpen = !notifOpen;
    renderNotifications(store.getState(), notifOpen);
  });

  notifDropdown?.addEventListener("click", (e) => {
    if (e.target.closest("[data-mark-all-read]")) {
      store.markAllNotificationsRead();
      return;
    }
    const item = e.target.closest("[data-notif-id]");
    if (item) {
      store.markNotificationRead(item.dataset.notifId);
      notifOpen = false;
      renderNotifications(store.getState(), false);
      const target = (item.dataset.notifRoute || "#/home").replace(/^#\/?/, "");
      navigate(target);
    }
  });

  document.addEventListener("click", (e) => {
    if (notifOpen && !e.target.closest(".notif-wrap")) {
      notifOpen = false;
      renderNotifications(store.getState(), false);
    }
  });

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      triggerCommandPalette();
    }
  });

  store.subscribe(syncShell);
  onRouteChange(() => syncShell(store.getState()));

  store.startRealtimeSync();
  initRouter({ routes: ROUTES, viewport: viewportEl, pageTitleEl: titleEl });
  syncShell(store.getState());
  showOnboardingCarousel();
  registerServiceWorker();
}

bootstrap();
