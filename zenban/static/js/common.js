// Shared helpers for every Zenban page. Exposed as window.Zenban.
"use strict";

(function () {
  // Inline SVG icons (Lucide-style strokes). Constant markup only:
  // user data is always inserted with textContent, never innerHTML.
  const ICONS = {
    high: '<path d="m17 11-5-5-5 5M17 18l-5-5-5 5"/>',
    medium: '<path d="M5 9h14M5 15h14"/>',
    low: '<path d="m6 9 6 6 6-6"/>',
    description: '<path d="M4 6h16M4 12h16M4 18h10"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M5 20c1.5-3.5 4-5 7-5s5.5 1.5 7 5"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10h14V9M10 13h4"/>',
    backlog: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
    toTodo: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    restore: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    warning: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    chevronLeft: '<path d="m15 18-6-6 6-6"/>',
    chevronRight: '<path d="m9 18 6-6-6-6"/>',
    grip: '<circle cx="9" cy="6" r="0.8"/><circle cx="15" cy="6" r="0.8"/><circle cx="9" cy="12" r="0.8"/><circle cx="15" cy="12" r="0.8"/><circle cx="9" cy="18" r="0.8"/><circle cx="15" cy="18" r="0.8"/>',
  };

  const PRIORITY_LABELS = { low: "Low", medium: "Medium", high: "High" };
  const STATUS_LABELS = {
    backlog: "Backlog", todo: "To Do", in_progress: "In Progress", done: "Done", archived: "Archived",
  };

  // "2026-12-08T09:15:00Z" -> "Dec 8, 2026 · 10:15" (in the viewer's local time)
  const DATE_FORMAT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });
  const TIME_FORMAT = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
  function formatDate(iso) {
    const date = new Date(iso);
    return DATE_FORMAT.format(date) + " · " + TIME_FORMAT.format(date);
  }
  function formatDay(iso) {
    return DATE_FORMAT.format(new Date(iso));
  }

  // --- Due dates: a day "YYYY-MM-DD", compared with today in the viewer's time zone.

  function todayISO() {
    const now = new Date();
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
      .map((n, i) => String(n).padStart(i ? 2 : 4, "0")).join("-");
  }

  function dayNumber(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return Date.UTC(y, m - 1, d) / 86400000;
  }

  // "2026-12-24" -> "Dec 24", or "Dec 24, 2027" outside the current year (or always with withYear).
  const DUE_FORMAT = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const DUE_FORMAT_YEAR = new Intl.DateTimeFormat("en-US", {
    month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
  });
  function formatDueDate(iso, { withYear = false } = {}) {
    const date = new Date(dayNumber(iso) * 86400000);
    const sameYear = iso.slice(0, 4) === todayISO().slice(0, 4);
    return (withYear || !sameYear ? DUE_FORMAT_YEAR : DUE_FORMAT).format(date);
  }

  const DUE_SOON_DAYS = 4;   // fewer days left than this: orange warning

  // Days from today to the due date: 0 today, 1 tomorrow, -2 two days ago.
  function daysUntil(iso) {
    return dayNumber(iso) - dayNumber(todayISO());
  }

  // Finished cards (Done, archived) are never late: no warning, not "overdue".
  function isFinished(status) {
    return status === "done" || status === "archived";
  }

  // "overdue" once the day has passed, "soon" when fewer than 4 days are left, else "ok".
  function dueLevel(card) {
    if (isFinished(card.status)) return "ok";
    const days = daysUntil(card.due_date);
    if (days < 0) return "overdue";
    return days < DUE_SOON_DAYS ? "soon" : "ok";
  }

  // Due date chip: calendar icon, or an orange / red warning icon (see dueLevel).
  function dueChip(card) {
    const level = dueLevel(card);
    const chip = el("span", "due due--" + level);
    chip.appendChild(icon(level === "ok" ? "calendar" : "warning"));
    chip.appendChild(document.createTextNode(formatDueDate(card.due_date)));
    return chip;
  }

  // Avatar colors: all keep white initials readable (contrast >= 4.5:1).
  const AVATAR_COLORS = [
    "#3B6FB6", "#A8520E", "#6B4FA0", "#1F7A6B",
    "#B42318", "#5B6B1F", "#9C2F6E", "#44546A",
  ];

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function icon(name, extraClass) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", "icon" + (extraClass ? " " + extraClass : ""));
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = ICONS[name];
    return svg;
  }

  function initials(name) {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return "";
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[words.length - 1][0]).toUpperCase();
  }

  // Same name -> same color, for everyone, on every page.
  function avatarColor(name) {
    const key = name.trim().toLowerCase();
    let hash = 0;
    for (const ch of key) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
    return AVATAR_COLORS[hash % AVATAR_COLORS.length];
  }

  function avatar(assignee) {
    if (!assignee) {
      const node = el("span", "avatar avatar--none");
      node.title = "Unassigned";
      node.appendChild(icon("user"));
      return node;
    }
    const node = el("span", "avatar", initials(assignee));
    node.title = assignee;
    node.style.background = avatarColor(assignee);
    return node;
  }

  function priorityPill(priority) {
    const node = el("span", "priority priority--" + priority);
    node.appendChild(icon(priority));
    node.appendChild(document.createTextNode(PRIORITY_LABELS[priority]));
    return node;
  }

  async function api(path, options = {}) {
    let response;
    try {
      response = await fetch("api" + path, {
        headers: { "Content-Type": "application/json" },
        ...options,
      });
    } catch (err) {
      throw new Error("the server can't be reached");   // network down, server stopped...
    }
    if (response.status === 204) return null;
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error((body && body.error) || "Request failed (" + response.status + ")");
    }
    return body;
  }

  // Red banner under the top bar. Two kinds of messages:
  // - action errors (showError): hidden after ACTION_ERROR_MS;
  // - load errors (makeLoader): stay while the server can't be reached and
  //   are cleared by the next successful load, which leaves action errors alone.
  const ACTION_ERROR_MS = 10000;
  let bannerTimer = null;
  let bannerIsLoadError = false;

  function setBanner(message, isLoadError) {
    const banner = document.getElementById("error-banner");
    if (!banner) return;
    clearTimeout(bannerTimer);
    banner.textContent = message;
    banner.hidden = !message;
    bannerIsLoadError = Boolean(message) && isLoadError;
    if (message && !isLoadError) bannerTimer = setTimeout(() => setBanner("", false), ACTION_ERROR_MS);
  }

  function showError(message) {
    setBanner(message, false);
  }

  // Move a card to a status; no position = end of the list.
  function moveCard(cardId, status, position) {
    const body = position === undefined ? { status } : { status, position };
    return api(`/cards/${cardId}/move`, { method: "POST", body: JSON.stringify(body) });
  }

  // Scroll to a card or row and flash it briefly.
  function highlight(cardId) {
    const node = document.querySelector(`[data-id="${cardId}"]`);
    if (!node) return;
    node.scrollIntoView({ block: "nearest", behavior: "smooth" });
    node.classList.add("is-new");
    node.addEventListener("animationend", () => node.classList.remove("is-new"), { once: true });
  }

  // Every assignee already used on any card (case-insensitive, sorted),
  // suggested in the popup so the team writes names the same way.
  async function knownAssignees() {
    const cards = await api("/cards");
    const byKey = new Map();
    for (const { assignee } of cards) {
      if (assignee && !byKey.has(assignee.toLowerCase())) byKey.set(assignee.toLowerCase(), assignee);
    }
    return [...byKey.values()].sort((a, b) => a.localeCompare(b));
  }

  // --- Loading and live refresh -------------------------------------------
  //
  // makeLoader() wraps a page's fetch + render. load() always re-renders (use
  // it after the user's own changes); load({ onlyIfChanged: true }) skips the
  // render when the server data is the same as last time, so polling doesn't
  // make the page flicker or lose the keyboard focus.
  function makeLoader({ fetchData, render, errorMessage }) {
    let lastSignature = null;
    return async function load({ onlyIfChanged = false } = {}) {
      try {
        const data = await fetchData();
        // Today's date is part of it, so due-date warnings update after midnight.
        const signature = todayISO() + JSON.stringify(data);
        if (!(onlyIfChanged && signature === lastSignature)) {
          const focused = document.activeElement;
          const focusedId = focused && focused.matches("[data-id]") ? focused.dataset.id : null;
          render(data);
          lastSignature = signature;
          if (focusedId) {
            const again = document.querySelector(`[data-id="${focusedId}"]`);
            if (again) again.focus({ preventScroll: true });
          }
        }
        if (bannerIsLoadError) setBanner("", true);
      } catch (err) {
        setBanner(errorMessage + ": " + err.message + ". Retrying automatically…", true);
      }
    };
  }

  const POLL_INTERVAL_MS = 5000;

  // Refresh the page every few seconds so everyone sees the others' changes.
  // Skipped while the user is busy (popup open, drag in progress) or the tab
  // is hidden; refreshed at once when the tab comes back.
  function startPolling(refresh) {
    let running = false;
    async function tick() {
      const busy = document.querySelector("dialog[open]")
        || (window.Zenban.isDragging && window.Zenban.isDragging());
      if (running || busy || document.hidden) return;
      running = true;
      try {
        await refresh();
      } finally {
        running = false;
      }
    }
    setInterval(tick, POLL_INTERVAL_MS);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) tick();
    });
  }

  window.Zenban = {
    el, icon, avatar, priorityPill, api, showError, initials, avatarColor, knownAssignees,
    formatDate, formatDay, todayISO, formatDueDate, daysUntil, isFinished, dueChip, STATUS_LABELS, moveCard, highlight, makeLoader, startPolling,
  };
})();
