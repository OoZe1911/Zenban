// Backlog page: cards prepared in advance, as a list ordered by priority
// (drag rows to reorder), with a "Send to To Do" button on each row.
"use strict";

(function () {
  const { el, icon, avatar, priorityPill, api, showError, moveCard, highlight, formatDay } =
    window.Zenban;
  const panel = document.getElementById("backlog");
  const rows = panel.querySelector("[data-cards]");
  const summary = document.getElementById("backlog-summary");

  function renderRow(card) {
    const row = el("div", "row");
    row.dataset.id = card.id;
    Zenban.tagForFilters(row, card);
    row.draggable = true;
    row.tabIndex = 0;   // reachable with Tab, Enter opens it
    row.setAttribute("aria-label", `${card.key}: ${card.title}`);

    const grip = icon("grip", "row-grip");
    row.appendChild(grip);
    row.appendChild(el("span", "row-key", card.key));
    row.appendChild(el("span", "row-title", card.title));

    const priority = el("span", "row-priority");
    priority.appendChild(priorityPill(card.priority));
    row.appendChild(priority);

    const assignee = el("span", "row-assignee");
    assignee.appendChild(avatar(card.assignee));
    assignee.appendChild(el("span", card.assignee ? "" : "row-muted", card.assignee || "Unassigned"));
    row.appendChild(assignee);

    const due = el("span", "row-due");
    if (card.due_date) due.appendChild(Zenban.dueChip(card));
    row.appendChild(due);

    row.appendChild(el("span", "row-date", formatDay(card.created_at)));

    const send = el("button", "btn btn-outline btn-small");
    send.type = "button";
    send.dataset.action = "send-to-todo";
    send.appendChild(document.createTextNode("Send to To Do"));
    send.appendChild(icon("toTodo"));
    row.appendChild(send);
    return row;
  }

  // Filters, summary and empty message, from what is in the DOM.
  function updateListChrome() {
    const { visible, total } = Zenban.applyFilters(rows);
    const cards = total === 1 ? "1 card" : `${total} cards`;
    summary.textContent = (Zenban.filtersActive() ? `${visible} of ${cards} shown` : cards)
      + " · drag rows to set the priority order";
    const message = total === 0
      ? "The backlog is empty. Use Create to prepare cards in advance."
      : visible === 0 ? "No cards match the filters." : "";
    let empty = rows.querySelector(".list-empty");
    if (message && !empty) empty = rows.appendChild(el("p", "list-empty"));
    if (empty && message) empty.textContent = message;
    else if (empty) empty.remove();
  }

  const loadBacklog = Zenban.makeLoader({
    fetchData: () => api("/cards?status=backlog"),
    render: (cards) => {
      rows.replaceChildren(...cards.sort((a, b) => a.position - b.position).map(renderRow));
      updateListChrome();
    },
    errorMessage: "Can't load the backlog",
  });

  async function sendToTodo(cardId, button) {
    button.disabled = true;
    try {
      await moveCard(cardId, "todo");
      await loadBacklog();
    } catch (err) {
      await loadBacklog();
      showError("Can't send the card to To Do: " + err.message);
    }
  }

  function openEdit(cardId) {
    Zenban.openEditCard(cardId, {
      actions: [
        { label: "Archive", icon: "archive", status: "archived" },
        { label: "Send to To Do", icon: "toTodo", status: "todo" },
      ],
      onChanged: loadBacklog,
      onError: async (err) => {
        await loadBacklog();
        showError("Can't open the card: " + err.message);
      },
    });
  }

  Zenban.enableDragAndDrop({
    root: panel,
    itemSelector: ".row",
    onLocalChange: updateListChrome,
    onDrop: async ({ id, status, position }) => {
      try {
        await moveCard(id, status, position);
        await loadBacklog();
      } catch (err) {
        await loadBacklog();
        showError("Can't move the card: " + err.message);
      }
    },
  });

  function rowFromEvent(event) {
    const row = event.target.closest(".row");
    return row && !row.classList.contains("is-dragging") ? row : null;
  }

  rows.addEventListener("click", (event) => {
    const row = rowFromEvent(event);
    if (!row) return;
    const button = event.target.closest("[data-action='send-to-todo']");
    if (button) {
      sendToTodo(Number(row.dataset.id), button);
    } else {
      openEdit(Number(row.dataset.id));
    }
  });
  rows.addEventListener("keydown", (event) => {
    const row = rowFromEvent(event);
    if (row && event.target === row && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      openEdit(Number(row.dataset.id));
    }
  });

  document.getElementById("create-btn").addEventListener("click", () => {
    Zenban.openCreateCard({
      status: "backlog",
      onCreated: async (card) => {
        await loadBacklog();
        highlight(card.id);
      },
    });
  });

  Zenban.mountFilters(document.getElementById("filters"), updateListChrome);
  loadBacklog();
  Zenban.startPolling(() => loadBacklog({ onlyIfChanged: true }));
})();
