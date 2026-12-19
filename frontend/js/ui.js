/**
 * Blanket Run — Shared UI Primitives
 * Toasts (with Undo), accessible Modals & Bottom Sheets (focus trap + ESC),
 * Confirm Dialogs, Command Palette (Ctrl+K), Skeletons, Empty States, Pull-to-Refresh.
 */

import { icons, illustrations } from "./icons.js";
import { escapeHtml } from "./utils.js";

let toastRoot = null;
let overlayRoot = null;

function ensureRoots() {
  if (!toastRoot) {
    toastRoot = document.getElementById("toast-root");
  }
  if (!overlayRoot) {
    overlayRoot = document.getElementById("overlay-root");
  }
}

export function toast({ title, message = "", type = "info", duration = 4500, actionLabel = "", onAction = null }) {
  ensureRoots();
  if (!toastRoot) return null;

  const el = document.createElement("div");
  el.className = `toast is-${type}`;
  el.setAttribute("role", type === "danger" ? "alert" : "status");

  const iconSvg =
    type === "success"
      ? icons.check(18)
      : type === "warning"
      ? icons.alert(18)
      : type === "danger"
      ? icons.alert(18)
      : icons.info(18);

  el.innerHTML = `
    <span style="margin-top:2px;flex-shrink:0;">${iconSvg}</span>
    <div style="flex:1;min-width:0;">
      <div class="heading-sm" style="font-size:0.9rem;">${escapeHtml(title)}</div>
      ${message ? `<div class="text-xs text-secondary" style="margin-top:2px;">${escapeHtml(message)}</div>` : ""}
      ${actionLabel ? `<button type="button" class="btn btn-sm btn-secondary mt-2" data-toast-action>${escapeHtml(actionLabel)}</button>` : ""}
    </div>
    <button type="button" class="btn btn-ghost btn-icon" style="width:32px;height:32px;min-height:32px;" aria-label="Dismiss notification" data-toast-close>
      ${icons.close(16)}
    </button>
  `;

  const remove = () => {
    if (!el.parentNode) return;
    el.style.opacity = "0";
    el.style.transform = "translateX(16px)";
    el.style.transition = "opacity 140ms ease, transform 140ms ease";
    setTimeout(() => el.remove(), 150);
  };

  el.querySelector("[data-toast-close]")?.addEventListener("click", remove);
  el.querySelector("[data-toast-action]")?.addEventListener("click", () => {
    if (typeof onAction === "function") onAction();
    remove();
  });

  toastRoot.appendChild(el);
  if (duration > 0) {
    setTimeout(remove, duration);
  }
  return remove;
}

function getFocusableElements(container) {
  return Array.from(
    container.querySelectorAll(
      'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => el.offsetParent !== null);
}

function openDialogInternal({ title, content, footer = "", sheet = false, wide = false, centered = false, onClose = null }) {
  ensureRoots();
  if (!overlayRoot) return { close: () => {}, element: null };

  const previousFocus = document.activeElement;
  const isMobile = window.innerWidth < 900;
  const useSheet = centered ? false : (sheet || isMobile);

  const backdrop = document.createElement("div");
  backdrop.className = `overlay-backdrop${useSheet ? " is-sheet" : ""}${centered ? " is-centered" : ""}`;
  backdrop.innerHTML = `
    <div class="${useSheet ? "sheet-panel" : `modal-panel${wide ? " is-wide" : ""}`}" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      ${useSheet ? '<div class="sheet-handle" aria-hidden="true"></div>' : ""}
      <div class="flex items-center justify-between gap-3 mb-4">
        <h2 class="heading-md">${escapeHtml(title)}</h2>
        <button type="button" class="btn btn-ghost btn-icon" aria-label="Close dialog" data-dialog-close>
          ${icons.close(18)}
        </button>
      </div>
      <div class="dialog-body"></div>
      ${footer ? `<div class="dialog-footer flex flex-wrap justify-between gap-3 mt-6">${footer}</div>` : ""}
    </div>
  `;

  const bodyEl = backdrop.querySelector(".dialog-body");
  if (typeof content === "string") {
    bodyEl.innerHTML = content;
  } else if (content instanceof Node) {
    bodyEl.appendChild(content);
  }

  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener("keydown", onKeyDown);
    backdrop.remove();
    if (previousFocus && typeof previousFocus.focus === "function") {
      previousFocus.focus();
    }
    if (typeof onClose === "function") onClose();
  }

  function onKeyDown(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === "Tab") {
      const panel = backdrop.querySelector('[role="dialog"]');
      const focusables = getFocusableElements(panel);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });
  backdrop.querySelector("[data-dialog-close]")?.addEventListener("click", close);
  document.addEventListener("keydown", onKeyDown);

  overlayRoot.appendChild(backdrop);

  const panel = backdrop.querySelector('[role="dialog"]');
  const focusables = getFocusableElements(panel);
  if (focusables[0]) {
    setTimeout(() => focusables[0].focus(), 20);
  }

  return { close, element: backdrop };
}

export function openModal(options) {
  return openDialogInternal({ ...options, sheet: false });
}

export function openSheet(options) {
  return openDialogInternal({ ...options, sheet: true });
}

export function confirmDialog({ title, message, confirmLabel = "Confirm", danger = false }) {
  return new Promise((resolve) => {
    let settled = false;
    const footer = `
      <button type="button" class="btn btn-secondary" data-confirm-cancel>Cancel</button>
      <button type="button" class="btn ${danger ? "btn-danger" : "btn-primary"}" data-confirm-ok>${escapeHtml(confirmLabel)}</button>
    `;
    const dlg = openModal({
      title,
      content: `<p class="text-body">${escapeHtml(message)}</p>`,
      footer,
      onClose: () => {
        if (!settled) {
          settled = true;
          resolve(false);
        }
      }
    });

    dlg.element.querySelector("[data-confirm-cancel]")?.addEventListener("click", () => {
      settled = true;
      dlg.close();
      resolve(false);
    });
    dlg.element.querySelector("[data-confirm-ok]")?.addEventListener("click", () => {
      settled = true;
      dlg.close();
      resolve(true);
    });
  });
}

export function openCommandPalette({ items = [], onSelect }) {
  ensureRoots();
  if (!overlayRoot) return null;

  const previousFocus = document.activeElement;
  const backdrop = document.createElement("div");
  backdrop.className = "overlay-backdrop palette-backdrop";
  backdrop.innerHTML = `
    <div class="palette-panel" role="dialog" aria-modal="true" aria-label="Command palette">
      <div class="palette-input-wrap">
        <span class="text-muted">${icons.search(18)}</span>
        <input type="text" class="palette-input" placeholder="Jump to page, bundle ID, or shelter..." aria-label="Search pages and bundles">
        <span class="kbd-hint">ESC</span>
      </div>
      <div class="palette-list" role="listbox"></div>
    </div>
  `;

  const input = backdrop.querySelector(".palette-input");
  const listEl = backdrop.querySelector(".palette-list");
  let selectedIndex = 0;
  let filtered = items.slice();

  function close() {
    document.removeEventListener("keydown", handleGlobalKey);
    backdrop.remove();
    if (previousFocus && typeof previousFocus.focus === "function") {
      previousFocus.focus();
    }
  }

  function renderList() {
    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="text-sm text-muted" style="padding:20px;text-align:center;">No matching pages or bundles.</div>`;
      return;
    }
    if (selectedIndex >= filtered.length) selectedIndex = 0;
    listEl.innerHTML = filtered
      .map(
        (item, idx) => `
        <button type="button" class="palette-item ${idx === selectedIndex ? "is-selected" : ""}" data-palette-idx="${idx}" role="option" aria-selected="${idx === selectedIndex}">
          <div class="flex items-center gap-3" style="min-width:0;">
            <span class="text-muted">${item.icon || icons.chevronRight(16)}</span>
            <div style="min-width:0;">
              <div class="heading-sm" style="font-size:0.9rem;">${escapeHtml(item.label)}</div>
              ${item.hint ? `<div class="text-xs text-muted">${escapeHtml(item.hint)}</div>` : ""}
            </div>
          </div>
          <span class="badge badge-neutral">${escapeHtml(item.group || "Go")}</span>
        </button>
      `
      )
      .join("");
  }

  function activate(idx) {
    const item = filtered[idx];
    if (!item) return;
    close();
    if (typeof onSelect === "function") onSelect(item);
  }

  input.addEventListener("input", () => {
    const q = input.value.trim().toLowerCase();
    filtered = !q
      ? items.slice()
      : items.filter(
          (i) =>
            i.label.toLowerCase().includes(q) ||
            (i.hint && i.hint.toLowerCase().includes(q)) ||
            (i.group && i.group.toLowerCase().includes(q))
        );
    selectedIndex = 0;
    renderList();
  });

  listEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-palette-idx]");
    if (btn) activate(Number(btn.dataset.paletteIdx));
  });

  function handleGlobalKey(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filtered.length) {
        selectedIndex = (selectedIndex + 1) % filtered.length;
        renderList();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filtered.length) {
        selectedIndex = (selectedIndex - 1 + filtered.length) % filtered.length;
        renderList();
      }
    } else if (e.key === "Enter") {
      if (document.activeElement === input || backdrop.contains(document.activeElement)) {
        e.preventDefault();
        activate(selectedIndex);
      }
    }
  }

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) close();
  });
  document.addEventListener("keydown", handleGlobalKey);

  overlayRoot.appendChild(backdrop);
  renderList();
  setTimeout(() => input.focus(), 20);
  return close;
}

export function skeletonCards(count = 3) {
  return Array.from({ length: count })
    .map(
      () => `
      <div class="card flex-col gap-3">
        <div class="skeleton" style="height:20px;width:45%;"></div>
        <div class="skeleton" style="height:14px;width:75%;"></div>
        <div class="skeleton" style="height:42px;width:100%;border-radius:999px;"></div>
      </div>
    `
    )
    .join("");
}

export function emptyState({ title, message, actionLabel = "", actionAttr = "" }) {
  return `
    <div class="empty-state">
      ${illustrations.emptyBox()}
      <h3 class="heading-md">${escapeHtml(title)}</h3>
      <p class="text-sm text-secondary" style="max-width:42ch;">${escapeHtml(message)}</p>
      ${actionLabel ? `<button type="button" class="btn btn-primary" ${actionAttr}>${escapeHtml(actionLabel)}</button>` : ""}
    </div>
  `;
}

export function setupPullToRefresh(container, onRefresh) {
  if (!container || typeof onRefresh !== "function") return () => {};
  let startY = 0;
  let pulling = false;
  let indicator = null;

  function onTouchStart(e) {
    if (window.scrollY > 4) return;
    startY = e.touches[0].clientY;
    pulling = true;
  }

  function onTouchMove(e) {
    if (!pulling) return;
    const delta = e.touches[0].clientY - startY;
    if (delta > 65 && !indicator) {
      indicator = document.createElement("div");
      indicator.className = "pull-indicator";
      indicator.textContent = "Release to refresh...";
      container.prepend(indicator);
    }
  }

  async function onTouchEnd() {
    if (!pulling) return;
    pulling = false;
    if (indicator) {
      indicator.textContent = "Refreshing...";
      try {
        await onRefresh();
      } finally {
        indicator?.remove();
        indicator = null;
      }
    }
  }

  container.addEventListener("touchstart", onTouchStart, { passive: true });
  container.addEventListener("touchmove", onTouchMove, { passive: true });
  container.addEventListener("touchend", onTouchEnd, { passive: true });

  return () => {
    container.removeEventListener("touchstart", onTouchStart);
    container.removeEventListener("touchmove", onTouchMove);
    container.removeEventListener("touchend", onTouchEnd);
    indicator?.remove();
  };
}
