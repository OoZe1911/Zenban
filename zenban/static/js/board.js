// Board page: the To Do / In Progress / Done columns.
"use strict";

(function () {
  const { el, icon, avatar, priorityPill, api, showError, moveCard, highlight,
    formatDueDate, dueLevel } = window.Zenban;
  const BOARD_STATUSES = ["todo", "in_progress", "done"];
  const board = document.getElementById("board");

  // Due date chip. Warning icon when fewer than 4 days are left (orange) or
  // the day has passed (red); no warning on Done cards, they are finished.
  function dueChip(card) {
    const level = card.status === "done" ? "ok" : dueLevel(card.due_date);
    const chip = el("span", "due due--" + level);
    chip.appendChild(icon(level === "ok" ? "calendar" : "warning"));
    chip.appendChild(document.createTextNode(formatDueDate(card.due_date)));
    return chip;
  }

  function renderCard(card) {
    const node = el("article", "card");
    node.dataset.id = card.id;
    Zenban.tagForFilters(node, card);
    node.draggable = true;
    node.tabIndex = 0;   // reachable with Tab, Enter opens it
    node.setAttribute("aria-label", `${card.key}: ${card.title}`);

    node.appendChild(el("span", "card-key", card.key));
    node.appendChild(el("span", "card-title", card.title));

    const footer = el("div", "card-footer");
    const meta = el("div", "card-meta");
    meta.appendChild(priorityPill(card.priority));
    if (card.due_date) meta.appendChild(dueChip(card));
    if (card.description.trim()) {
      const descIcon = icon("description", "icon-description");
      descIcon.removeAttribute("aria-hidden");
      descIcon.setAttribute("role", "img");
      descIcon.setAttribute("aria-label", "Has description");
      meta.appendChild(descIcon);
    }
    footer.appendChild(meta);
    footer.appendChild(avatar(card.assignee));
    node.appendChild(footer);
    return node;
  }

  function renderColumn(column, cards) {
    column.querySelector("[data-cards]").replaceChildren(...cards.map(renderCard));
  }

  // Filters, counts and "No cards" messages, from what is in the DOM.
  function updateColumnsChrome() {
    for (const column of board.querySelectorAll(".column")) {
      const list = column.querySelector("[data-cards]");
      const counts = Zenban.applyFilters(list);
      column.querySelector("[data-count]").textContent = Zenban.countLabel(counts);
      const message = counts.total === 0 ? "No cards" : counts.visible === 0 ? "No matching cards" : "";
      let empty = list.querySelector(".column-empty");
      if (message && !empty) empty = list.appendChild(el("p", "column-empty"));
      if (empty && message) empty.textContent = message;
      else if (empty) empty.remove();
    }
  }

  const loadBoard = Zenban.makeLoader({
    fetchData: () => api("/cards?" + BOARD_STATUSES.map((s) => "status=" + s).join("&")),
    render: (cards) => {
      for (const column of board.querySelectorAll(".column")) {
        const status = column.dataset.status;
        renderColumn(column, cards
          .filter((c) => c.status === status)
          .sort((a, b) => a.position - b.position));
      }
      updateColumnsChrome();
    },
    errorMessage: "Can't load the board",
  });

  function openEdit(cardId) {
    Zenban.openEditCard(cardId, {
      actions: [
        { label: "Archive", icon: "archive", status: "archived" },
        { label: "Move to Backlog", icon: "backlog", status: "backlog" },
      ],
      onChanged: loadBoard,
      onError: async (err) => {
        await loadBoard();
        showError("Can't open the card: " + err.message);
      },
    });
  }

  Zenban.enableDragAndDrop({
    root: board,
    itemSelector: ".card",
    onLocalChange: updateColumnsChrome,
    onDrop: async ({ id, status, position }) => {
      try {
        await moveCard(id, status, position);
        await loadBoard();
      } catch (err) {
        await loadBoard();   // put the board back as the server sees it
        showError("Can't move the card: " + err.message);
      }
    },
  });

  function cardFromEvent(event) {
    const node = event.target.closest(".card");
    return node && !node.classList.contains("is-dragging") ? node : null;
  }

  // Browsers don't fire a click after a drag, so this is a real click.
  board.addEventListener("click", (event) => {
    const node = cardFromEvent(event);
    if (node) openEdit(Number(node.dataset.id));
  });
  board.addEventListener("keydown", (event) => {
    const node = cardFromEvent(event);
    if (node && event.target === node && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      openEdit(Number(node.dataset.id));
    }
  });

  document.getElementById("create-btn").addEventListener("click", () => {
    Zenban.openCreateCard({
      status: "todo",
      onCreated: async (card) => {
        await loadBoard();
        highlight(card.id);
      },
    });
  });

  Zenban.mountFilters(document.getElementById("filters"), updateColumnsChrome);
  loadBoard();
  Zenban.startPolling(() => loadBoard({ onlyIfChanged: true }));
})();
