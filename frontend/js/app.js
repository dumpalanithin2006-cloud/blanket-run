/**
 * Blanket Run — Main Application Shell & Bootstrap
 */

import * as store from "./store.js";
import { initRouter, navigate, onRouteChange, getCurrentRoute } from "./router.js";
import { icons } from "./icons.js";
import { openCommandPalette } from "./ui.js";
import { escapeHtml, formatRelativeTime, getInitials } from "./utils.js";

import * as homePage from "./pages/home.js";
import * as donorPage from "./pages/donor.js";
import * as shelterPage from "./pages/shelter.js";
import * as volunteerPage from "./pages/volunteer.js";
import * as adminPage from "./pages/admin.js";
import * as mapPage from "./pages/map.js";
import * as profilePage from "./pages/profile.js";
import * as loginPage from "./pages/login.js";

const ROUTES = {
  login: loginPage.mount,
  home: homePage.mount,
  donor: donorPage.mount,
  shelter: shelterPage.mount,
  volunteer: volunteerPage.mount,
  admin: adminPage.mount,
  map: mapPage.mount,
  profile: profilePage.mount
};

const ALL_NAV = [
  { route: "home", label: "Home", icon: () => icons.home(17) },
  { route: "donor", label: "Donate", icon: () => icons.donor(17) },
  { route: "shelter", label: "Shelters", icon: () => icons.shelter(17) },
  { route: "volunteer", label: "Volunteer", icon: () => icons.volunteer(17) },
  { route: "map", label: "Relief Map", icon: () => icons.map(17) },
  { route: "admin", label: "Admin", icon: () => icons.admin(17) },
  { route: "profile", label: "Profile", icon: () => icons.profile(17) }
];

function renderTopTaskbar(state, currentRoute) {
  const navTargets = [
    document.getElementById("top-taskbar-inline"),
    document.getElementById("top-taskbar")
  ].filter(Boolean);

  const availableCount = (state.bundles || []).filter((b) => b.status === "AVAILABLE").length;
  const pendingCount = (state.requests || []).filter((r) => r.approvalStatus === "PENDING").length;

  const navMarkup = ALL_NAV.map((item) => {
    const badgeCount =
      item.route === "volunteer"
        ? availableCount
        : item.route === "admin"
          ? pendingCount
          : 0;
    const badgeHtml =
      badgeCount > 0 ? `<span class="top-tab-badge">${badgeCount}</span>` : "";

    return `
      <a href="#/${item.route}" class="top-tab ${currentRoute === item.route ? "is-active" : ""}" aria-current="${currentRoute === item.route ? "page" : "false"}">
        <span style="flex-shrink:0;display:grid;place-items:center;">${item.icon()}</span>
        <span>${escapeHtml(item.label)}</span>
        ${badgeHtml}
      </a>
    `;
  }).join("");

  navTargets.forEach((el) => {
    el.innerHTML = navMarkup;
  });

  const userName =
    state.role === "volunteer"
      ? state.volunteerProfile?.volunteerName || "Ravi"
      : state.role === "donor"
      ? state.donorName
      : state.role === "shelter"
      ? state.shelterName
      : "Ops Admin";

  const avatarEl = document.getElementById("topbar-avatar");
  const nameEl = document.getElementById("topbar-username");
  const roleSelectEl = document.getElementById("topbar-role-select");
  if (avatarEl) avatarEl.textContent = getInitials(userName);
  if (nameEl) nameEl.textContent = userName;
  if (roleSelectEl && roleSelectEl.value !== state.role) {
    roleSelectEl.value = state.role;
  }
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

function triggerCommandPalette() {
  if (!store.isAuthenticated()) return;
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
      navigator.serviceWorker
        .register("./sw.js", { updateViaCache: "none" })
        .then((reg) => {
          reg.update().catch(() => {});
        })
        .catch(() => {
          // Ignore registration error in unsupported contexts
        });
    });
  }
}

function bootstrap() {
  const viewportEl = document.getElementById("page-viewport");
  const titleEl = document.getElementById("topbar-title");
  const topShellEl = document.getElementById("top-shell");
  const globalOfflineEl = document.getElementById("global-offline-banner");
  let notifOpen = false;
  let lastTaskbarSig = "";
  let lastNotifSig = "";
  let lastThemeAttr = "";
  let redirectingToLogin = false;

  function computeTaskbarSig(state, route) {
    const availableCount = (state.bundles || []).filter((b) => b.status === "AVAILABLE").length;
    const pendingCount = (state.requests || []).filter((r) => r.approvalStatus === "PENDING").length;
    const userName =
      state.role === "volunteer"
        ? state.volunteerProfile?.volunteerName || "Ravi"
        : state.role === "donor"
        ? state.donorName
        : state.role === "shelter"
        ? state.shelterName
        : "Ops Admin";
    return `${route}|${state.role}|${userName}|${availableCount}|${pendingCount}`;
  }

  function computeNotifSig(state, open) {
    const list = state.notifications || [];
    const unread = list.filter((n) => !n.read).length;
    const ids = list.map((n) => `${n.id}:${n.read ? 1 : 0}`).join(",");
    return `${open ? 1 : 0}|${unread}|${ids}`;
  }

  function syncThemeIconIfChanged() {
    const current = document.documentElement.getAttribute("data-theme") || "light";
    if (current === lastThemeAttr) return;
    lastThemeAttr = current;
    renderThemeIcon();
  }

  function syncShell(state) {
    const authed = Boolean(state.authSession);
    const route = getCurrentRoute();

    if (globalOfflineEl) {
      globalOfflineEl.hidden = !authed || state.online;
    }
    if (topShellEl) {
      topShellEl.classList.toggle("is-auth-locked", !authed);
    }

    if (!authed) {
      notifOpen = false;
      const overlayRoot = document.getElementById("overlay-root");
      if (overlayRoot && overlayRoot.children.length > 0) {
        overlayRoot.innerHTML = "";
      }
      const nextNotifSig = computeNotifSig(state, false);
      if (nextNotifSig !== lastNotifSig) {
        lastNotifSig = nextNotifSig;
        renderNotifications(state, false);
      }
      syncThemeIconIfChanged();
      if (route !== "login" && !redirectingToLogin) {
        redirectingToLogin = true;
        try {
          navigate("login", { replace: true });
        } finally {
          redirectingToLogin = false;
        }
      }
      return;
    }

    const nextTaskbarSig = computeTaskbarSig(state, route);
    if (nextTaskbarSig !== lastTaskbarSig) {
      lastTaskbarSig = nextTaskbarSig;
      renderTopTaskbar(state, route);
    }

    const nextNotifSig = computeNotifSig(state, notifOpen);
    if (nextNotifSig !== lastNotifSig) {
      lastNotifSig = nextNotifSig;
      renderNotifications(state, notifOpen);
    }
    syncThemeIconIfChanged();
  }

  document.getElementById("topbar-role-select")?.addEventListener("change", (e) => {
    store.setRole(e.target.value);
  });

  document.getElementById("topbar-user-btn")?.addEventListener("click", () => {
    navigate("profile");
  });

  document.getElementById("topbar-logout-btn")?.addEventListener("click", () => {
    lastTaskbarSig = "";
    store.logoutUser();
    navigate("login", { replace: true });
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
  initRouter({
    routes: ROUTES,
    viewport: viewportEl,
    pageTitleEl: titleEl,
    canActivate: (route) => route === "login" || store.isAuthenticated(),
    onAuthRequired: (route) => store.setPendingRoute(route)
  });
  syncShell(store.getState());
  registerServiceWorker();
}

bootstrap();
