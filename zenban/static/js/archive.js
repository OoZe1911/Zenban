// Archive page: archived cards, most recently archived first.
// Click a row to view the card (read-only). Restore sends it back to Done;
// the trash icon deletes it for good.
"use strict";

(function () {
  const { el, icon, avatar, priorityPill, api, showError, moveCard, formatDay } = window.Zenban;
  const rows = document.querySelector("#archive [data-cards]");
  const summary = document.getElementById("archive-summary");

  function renderRow(card) {
    const row = el("div", "row row--archive");
    row.dataset.id = card.id;
    Zenban.tagForFilters(row, card);
    row.tabIndex = 0;   // reachable with Tab, Enter opens it
    row.setAttribute("aria-label", `${card.key}: ${card.title}`);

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

    // Archiving is the card's last change (archived cards are read-only).
    row.appendChild(el("span", "row-date", formatDay(card.updated_at)));

    const actions = el("div", "row-actions");
    const restore = el("button", "btn btn-secondary btn-small");
    restore.type = "button";
    restore.dataset.action = "restore";
    restore.appendChild(icon("restore"));
    restore.appendChild(document.createTextNode("Restore"));
    const remove = el("button", "icon-btn icon-btn--danger");
    remove.type = "button";
    remove.dataset.action = "delete";
    remove.setAttribute("aria-label", `Delete ${card.key}`);
    remove.appendChild(icon("trash"));
    actions.append(restore, remove);
    row.appendChild(actions);

    row.dataset.key = card.key;
    return row;
  }

  // Filters, summary and empty message, from what is in the DOM.
  function updateListChrome() {
    const { visible, total } = Zenban.applyFilters(rows);
    const cards = total === 1 ? "1 archived card" : `${total} archived cards`;
    summary.textContent = (Zenban.filtersActive() ? `${visible} of ${cards} shown` : cards)
      + " · restore sends a card back to Done";
    const message = total === 0 ? "No archived cards."
      : visible === 0 ? "No cards match the filters." : "";
    let empty = rows.querySelector(".list-empty");
    if (message && !empty) empty = rows.appendChild(el("p", "list-empty"));
    if (empty && message) empty.textContent = message;
    else if (empty) empty.remove();
  }

  const loadArchive = Zenban.makeLoader({
    fetchData: () => api("/cards?status=archived"),
    render: (cards) => {
      cards.sort((a, b) => b.updated_at.localeCompare(a.updated_at) || b.id - a.id);
      rows.replaceChildren(...cards.map(renderRow));
      updateListChrome();
    },
    errorMessage: "Can't load the archive",
  });

  async function restoreCard(cardId, button) {
    button.disabled = true;
    try {
      await moveCard(cardId, "done");
      await loadArchive();
    } catch (err) {
      await loadArchive();
      showError("Can't restore the card: " + err.message);
    }
  }

  function confirmDelete(cardId, key) {
    Zenban.openConfirm({
      heading: `Delete ${key}?`,
      message: "This card will be permanently deleted. This cannot be undone.",
      confirmLabel: "Delete",
      onConfirm: async () => {
        try {
          await api(`/cards/${cardId}`, { method: "DELETE" });
        } finally {
          await loadArchive();   // also when someone else restored or deleted it
        }
      },
    });
  }

  function openView(cardId) {
    Zenban.openViewCard(cardId, {
      onError: async (err) => {
        await loadArchive();
        showError("Can't open the card: " + err.message);
      },
    });
  }

  rows.addEventListener("click", (event) => {
    const row = event.target.closest(".row");
    if (!row) return;
    const cardId = Number(row.dataset.id);
    const button = event.target.closest("button[data-action]");
    if (!button) openView(cardId);
    else if (button.dataset.action === "restore") restoreCard(cardId, button);
    else if (button.dataset.action === "delete") confirmDelete(cardId, row.dataset.key);
  });
  rows.addEventListener("keydown", (event) => {
    const row = event.target.closest(".row");
    if (row && event.target === row && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      openView(Number(row.dataset.id));
    }
  });

  Zenban.mountFilters(document.getElementById("filters"), updateListChrome);
  loadArchive();
  Zenban.startPolling(() => loadArchive({ onlyIfChanged: true }));
})();
