// Search, assignee and due date filters, shown on every page and kept in
// localStorage, so they stay the same when switching between Board, Backlog
// and Archive.
//
//   Zenban.mountFilters(container, onChange);   // builds the filter bar
//   Zenban.applyFilters(root) -> { visible, total }
//
// Filtering only hides items (class "is-filtered-out"): they stay in the DOM,
// so drag & drop still computes positions in the full, unfiltered list.
// Each item ([data-id]) carries data-key, data-title, data-assignee, data-due
// and data-card-status (see tagForFilters; not data-status, which marks the
// drag & drop lists).
"use strict";

(function () {
  const { el, knownAssignees, datePicker, daysUntil, isFinished, todayISO } = window.Zenban;
  const STORAGE_KEY = "zenban.filters";
  const EVERYONE = "";
  const UNASSIGNED = "__unassigned__";

  // Due date filter. "next7" keeps late cards too: everything to do within 7 days.
  // A day picked in the calendar is stored as "on:YYYY-MM-DD".
  const ANY_DUE = "";
  const ON_A_DATE = "on";
  const DUE_OPTIONS = [
    [ANY_DUE, "Any due date"], ["overdue", "Overdue"], ["today", "Due today"],
    ["next3", "Next 3 days"], ["next7", "Next 7 days"], ["next14", "Next 14 days"],
    ["next30", "Next 30 days"], ["none", "No due date"], [ON_A_DATE, "On a date…"],
  ];

  function isValidDue(value) {
    return DUE_OPTIONS.some(([v]) => v === value && v !== ON_A_DATE)
      || /^on:\d{4}-\d{2}-\d{2}$/.test(value);
  }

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
        due: isValidDue(saved.due) ? saved.due : ANY_DUE,
      };
    } catch (err) {
      return { text: "", assignee: EVERYONE, due: ANY_DUE };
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
    return normalize(state.text) !== "" || state.assignee !== EVERYONE || state.due !== ANY_DUE;
  }

  // Search: the text is contained in the key (ZEN-12) or in the title.
  function matches({ key, title, assignee, due, cardStatus }) {
    const text = normalize(state.text);
    if (text && !normalize(key).includes(text) && !normalize(title).includes(text)) return false;
    if (state.assignee === UNASSIGNED && assignee.trim() !== "") return false;
    if (state.assignee !== EVERYONE && state.assignee !== UNASSIGNED
        && normalize(assignee) !== normalize(state.assignee)) return false;
    return matchesDue(due, cardStatus);
  }

  function matchesDue(due, cardStatus) {
    const filter = state.due;
    if (filter === ANY_DUE) return true;
    if (filter === "none") return !due;
    if (!due) return false;
    if (filter.startsWith("on:")) return due === filter.slice(3);
    const days = daysUntil(due);
    const late = days < 0 && !isFinished(cardStatus);   // like the red warning
    if (filter === "overdue") return late;
    if (filter === "today") return days === 0;
    const within = Number(filter.slice(4));             // "next7" -> 7
    return late || (days >= 0 && days <= within);
  }

  // Store what the filters need on a rendered card or row.
  function tagForFilters(node, card) {
    node.dataset.key = card.key;
    node.dataset.title = card.title;
    node.dataset.assignee = card.assignee;
    node.dataset.due = card.due_date || "";
    node.dataset.cardStatus = card.status;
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

    const dueSelect = el("select", "filter-select filter-select--due");
    dueSelect.setAttribute("aria-label", "Show cards by due date");
    for (const [value, label] of DUE_OPTIONS) {
      const option = el("option", null, label);
      option.value = value;
      dueSelect.appendChild(option);
    }
    dueSelect.value = state.due.startsWith("on:") ? ON_A_DATE : state.due;

    // "On a date…": the calendar's button appears next to the list.
    const duePicker = datePicker({
      value: state.due.startsWith("on:") ? state.due.slice(3) : null,
      placeholder: "Pick a day",
      onChange: (day) => {
        if (day) {
          update({ due: "on:" + day });
        } else {                     // × clears the day: back to "Any due date"
          dueSelect.value = ANY_DUE;
          update({ due: ANY_DUE });
          dueSelect.focus();
        }
      },
    });
    duePicker.node.classList.add("filter-date");

    const clear = el("button", "btn-clear", "Clear filters");
    clear.type = "button";

    bar.append(search, select, dueSelect, duePicker.node, clear);
    container.replaceChildren(bar);

    function refreshLook() {
      search.classList.toggle("is-active", normalize(state.text) !== "");
      select.classList.toggle("is-active", state.assignee !== EVERYONE);
      dueSelect.classList.toggle("is-active", state.due !== ANY_DUE);
      duePicker.node.hidden = !state.due.startsWith("on:");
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
    dueSelect.addEventListener("change", () => {
      if (dueSelect.value !== ON_A_DATE) {
        update({ due: dueSelect.value });
        return;
      }
      // Start on today (preselected in the calendar), then let the user pick.
      const day = duePicker.value || todayISO();
      duePicker.setValue(day);
      update({ due: "on:" + day });
      duePicker.open();
    });
    clear.addEventListener("click", () => {
      input.value = "";
      select.value = EVERYONE;
      dueSelect.value = ANY_DUE;
      duePicker.close({ focusTrigger: false });
      duePicker.setValue(null);
      update({ text: "", assignee: EVERYONE, due: ANY_DUE });
      input.focus();
    });

    refreshOptions();
    refreshLook();
  }

  Object.assign(window.Zenban, {
    mountFilters, applyFilters, tagForFilters, countLabel, filtersActive: isActive,
  });
})();
