// Board page: shows the To Do / In Progress / Done columns (read-only for now).
"use strict";

(function () {
  const { el, icon, avatar, priorityPill, api, showError } = window.Zenban;
  const BOARD_STATUSES = ["todo", "in_progress", "done"];

  function renderCard(card) {
    const node = el("article", "card");
    node.dataset.id = card.id;

    node.appendChild(el("span", "card-key", card.key));
    node.appendChild(el("span", "card-title", card.title));

    const footer = el("div", "card-footer");
    const meta = el("div", "card-meta");
    meta.appendChild(priorityPill(card.priority));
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
    const list = column.querySelector("[data-cards]");
    column.querySelector("[data-count]").textContent = cards.length;
    if (cards.length === 0) {
      list.replaceChildren(el("p", "column-empty", "No cards"));
    } else {
      list.replaceChildren(...cards.map(renderCard));
    }
  }

  async function loadBoard() {
    const query = BOARD_STATUSES.map((s) => "status=" + s).join("&");
    try {
      const cards = await api("/cards?" + query);
      for (const column of document.querySelectorAll(".column")) {
        const status = column.dataset.status;
        renderColumn(column, cards
          .filter((c) => c.status === status)
          .sort((a, b) => a.position - b.position));
      }
      showError("");
    } catch (err) {
      showError("Can't load the board: " + err.message);
    }
  }

  loadBoard();
})();
