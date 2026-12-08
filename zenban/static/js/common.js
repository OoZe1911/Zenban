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
    const response = await fetch("/api" + path, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
    if (response.status === 204) return null;
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error((body && body.error) || "Request failed (" + response.status + ")");
    }
    return body;
  }

  function showError(message) {
    const banner = document.getElementById("error-banner");
    if (!banner) return;
    banner.textContent = message;
    banner.hidden = !message;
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

  window.Zenban = {
    el, icon, avatar, priorityPill, api, showError, initials, avatarColor, knownAssignees,
    formatDate, STATUS_LABELS,
  };
})();
