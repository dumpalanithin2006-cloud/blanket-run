/**
 * Blanket Run — Hash Router
 * Supports #/home, #/donor, #/shelter, #/volunteer, #/admin, #/map, #/profile
 * Cleans up previous page listeners/timers and animates route transitions.
 */

import { icons, illustrations } from "./icons.js";

const ROUTE_TITLES = {
  login: "Sign In",
  home: "Home",
  donor: "Donate Winter Gear",
  shelter: "Shelter Requests",
  volunteer: "Volunteer Pickups",
  admin: "Operations Admin",
  map: "City Stock & Route Map",
  profile: "Profile & Settings"
};

let routesMap = {};
let viewportEl = null;
let titleEl = null;
let authCheckFn = null;
let onRedirectFn = null;
let activeCleanup = null;
let currentRoute = null;
let hasMountedRoute = false;
let renderSeq = 0;
const routeListeners = new Set();

function replaceHashSilently(target) {
  if (window.location.hash === target) return;
  try {
    const url = `${window.location.pathname}${window.location.search}${target}`;
    window.history.replaceState(null, "", url);
  } catch (_err) {
    window.location.replace(target);
  }
}

export function parseHash() {
  const raw = (window.location.hash || "#/home").replace(/^#\/?/, "");
  const clean = raw.split("?")[0].replace(/\/+$/, "").toLowerCase();
  return clean || "home";
}

export function navigate(routeName, { replace = false, force = false } = {}) {
  const normalized = routeName.replace(/^#\/?/, "").split("?")[0].replace(/\/+$/, "").toLowerCase() || "home";
  const target = `#/${normalized}`;
  const isAuthedAtLogin = normalized === "login" && typeof authCheckFn === "function" && authCheckFn("home");
  if (!force && !isAuthedAtLogin && currentRoute === normalized && window.location.hash === target) {
    return;
  }
  if (replace) {
    replaceHashSilently(target);
    renderRoute();
    return;
  }
  if (window.location.hash === target) {
    renderRoute();
  } else {
    window.location.hash = target;
  }
}

export function getCurrentRoute() {
  return currentRoute;
}

export function onRouteChange(fn) {
  routeListeners.add(fn);
  return () => routeListeners.delete(fn);
}

function renderNotFound(container, badRoute) {
  container.innerHTML = `
    <section class="card empty-state" style="max-width:540px;margin:32px auto;">
      <div style="width:180px;">${illustrations.notFound()}</div>
      <h1 class="heading-lg">Page not found</h1>
      <p class="text-body">We couldn't find route <code>#/${badRoute}</code> in Blanket Run.</p>
      <button type="button" class="btn btn-primary" data-go-home>
        ${icons.home()}
        <span>Back to Home</span>
      </button>
    </section>
  `;
  container.querySelector("[data-go-home]")?.addEventListener("click", () => navigate("home"));
}

export async function renderRoute() {
  if (!viewportEl) return;

  const prevRoute = currentRoute;
  let route = parseHash();
  if (typeof authCheckFn === "function") {
    const allowed = authCheckFn(route);
    if (!allowed) {
      if (typeof onRedirectFn === "function" && route !== "login") {
        onRedirectFn(route);
      }
      route = "login";
      replaceHashSilently("#/login");
    } else if (route === "login" && authCheckFn("home")) {
      route = "home";
      replaceHashSilently("#/home");
    }
  }

  if (prevRoute === route && hasMountedRoute) {
    return;
  }

  const mySeq = ++renderSeq;

  if (typeof activeCleanup === "function") {
    try {
      activeCleanup();
    } catch (_err) {
      // Ignore cleanup errors
    }
    activeCleanup = null;
  }

  currentRoute = route;
  hasMountedRoute = true;
  const pageTitle = ROUTE_TITLES[route] || "Page Not Found";

  document.title = `${pageTitle} — Blanket Run`;
  if (titleEl) {
    titleEl.textContent = pageTitle;
  }

  routeListeners.forEach((fn) => {
    try {
      fn(route);
    } catch (_err) {}
  });

  // Trigger clean fade+slide transition only when switching routes
  if (prevRoute !== route) {
    viewportEl.classList.remove("page-enter");
    void viewportEl.offsetWidth;
    viewportEl.classList.add("page-enter");
  }

  const handler = routesMap[route];
  if (!handler) {
    renderNotFound(viewportEl, route);
    return;
  }

  try {
    const cleanup = await handler(viewportEl);
    if (mySeq !== renderSeq) {
      if (typeof cleanup === "function") {
        try {
          cleanup();
        } catch (_err) {}
      }
      return;
    }
    if (typeof cleanup === "function") {
      activeCleanup = cleanup;
    }
  } catch (err) {
    if (mySeq !== renderSeq) return;
    viewportEl.innerHTML = `
      <section class="card empty-state">
        <h2 class="heading-md">Something went wrong</h2>
        <p class="text-body">${err?.message || "Unable to render this view."}</p>
        <button type="button" class="btn btn-primary" data-retry-route>Retry</button>
      </section>
    `;
    viewportEl.querySelector("[data-retry-route]")?.addEventListener("click", () => navigate(route, { force: true }));
  }
}

export function initRouter({ routes, viewport, pageTitleEl, canActivate, onAuthRequired }) {
  routesMap = routes || {};
  viewportEl = viewport;
  titleEl = pageTitleEl;
  authCheckFn = canActivate || null;
  onRedirectFn = onAuthRequired || null;

  if (!window.location.hash) {
    const initial = typeof authCheckFn === "function" && !authCheckFn("home") ? "#/login" : "#/home";
    replaceHashSilently(initial);
  }

  window.addEventListener("hashchange", renderRoute);
  renderRoute();
}
