// Search and assignee filters, shown on every page and kept in localStorage,
// so they stay the same when switching between Board, Backlog and Archive.
//
//   Zenban.mountFilters(container, onChange);   // builds the filter bar
//   Zenban.applyFilters(root) -> { visible, total }
//
// Filtering only hides items (class "is-filtered-out"): they stay in the DOM,
// so drag & drop still computes positions in the full, unfiltered list.
// Each item ([data-id]) carries data-key, data-title and data-assignee
// (see tagForFilters).
"use strict";

(function () {
  const { el, knownAssignees } = window.Zenban;
  const STORAGE_KEY = "zenban.filters";
  const EVERYONE = "";
  const UNASSIGNED = "__unassigned__";

  // Case- and accent-insensitive: "chloe" finds "Chloé".
  function normalize(text) {
    return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  }

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      return {
        text: typeof saved.text === "string" ? saved.text : "",
        assignee: typeof saved.assignee === "string" ? saved.assignee : EVERYONE,
      };
    } catch (err) {
      return { text: "", assignee: EVERYONE };
    }
  }

  let state = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      // Private browsing or storage full: filters just won't be remembered.
    }
  }

  function isActive() {
    return normalize(state.text) !== "" || state.assignee !== EVERYONE;
  }

  // Search: the text is contained in the key (ZEN-12) or in the title.
  function matches({ key, title, assignee }) {
    const text = normalize(state.text);
    if (text && !normalize(key).includes(text) && !normalize(title).includes(text)) return false;
    if (state.assignee === UNASSIGNED) return assignee.trim() === "";
    if (state.assignee !== EVERYONE) return normalize(assignee) === normalize(state.assignee);
    return true;
  }

  // Store what the filters need on a rendered card or row.
  function tagForFilters(node, card) {
    node.dataset.key = card.key;
    node.dataset.title = card.title;
    node.dataset.assignee = card.assignee;
  }

  function applyFilters(root) {
    let visible = 0;
    let total = 0;
    for (const node of root.querySelectorAll("[data-id]")) {
      total++;
      const show = matches(node.dataset);
      node.classList.toggle("is-filtered-out", !show);
      if (show) visible++;
    }
    return { visible, total };
  }

  // "3" without filters, "1 / 3" with filters.
  function countLabel({ visible, total }) {
    return isActive() ? `${visible} / ${total}` : String(total);
  }

  function mountFilters(container, onChange) {
    const bar = el("div", "filters");

    const search = el("label", "filter-search");
    const searchIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    searchIcon.setAttribute("viewBox", "0 0 24 24");
    searchIcon.setAttribute("class", "icon");
    searchIcon.setAttribute("aria-hidden", "true");
    searchIcon.innerHTML = '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>';
    const input = el("input", "filter-input");
    input.type = "search";
    input.placeholder = "Search key or title";
    input.setAttribute("aria-label", "Search by key or title");
    input.autocomplete = "off";
    input.value = state.text;
    search.append(searchIcon, input);

    const select = el("select", "filter-select");
    select.setAttribute("aria-label", "Show cards assigned to");

    const clear = el("button", "btn-clear", "Clear filters");
    clear.type = "button";

    bar.append(search, select, clear);
    container.replaceChildren(bar);

    function refreshLook() {
      search.classList.toggle("is-active", normalize(state.text) !== "");
      select.classList.toggle("is-active", state.assignee !== EVERYONE);
      clear.hidden = !isActive();
    }

    function update(changes) {
      state = { ...state, ...changes };
      saveState();
      refreshLook();
      onChange();
    }

    // Names already used on any card. The selected one is kept even if no
    // card uses it anymore, so the selection never silently changes.
    async function refreshOptions() {
      let names = [];
      try {
        names = await knownAssignees();
      } catch (err) {
        // Keep the current options if the server can't be reached.
        if (select.options.length) return;
      }
      const special = [UNASSIGNED, EVERYONE];
      if (!special.includes(state.assignee)
          && !names.some((n) => normalize(n) === normalize(state.assignee))) {
        names.push(state.assignee);
      }
      const options = [["Everyone", EVERYONE], ["Unassigned", UNASSIGNED]]
        .concat(names.map((name) => [name, name]));
      select.replaceChildren(...options.map(([label, value]) => {
        const option = el("option", null, label);
        option.value = value;
        return option;
      }));
      select.value = state.assignee;
    }

    input.addEventListener("input", () => update({ text: input.value }));
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && input.value) {
        input.value = "";
        update({ text: "" });
      }
    });
    select.addEventListener("change", () => update({ assignee: select.value }));
    select.addEventListener("focus", refreshOptions);   // names may have changed
    clear.addEventListener("click", () => {
      input.value = "";
      select.value = EVERYONE;
      update({ text: "", assignee: EVERYONE });
      input.focus();
    });

    refreshOptions();
    refreshLook();
  }

  Object.assign(window.Zenban, {
    mountFilters, applyFilters, tagForFilters, countLabel, filtersActive: isActive,
  });
})();
