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

  function highlightCard(cardId) {
    const node = document.querySelector(`.card[data-id="${cardId}"]`);
    if (!node) return;
    node.scrollIntoView({ block: "nearest", behavior: "smooth" });
    node.classList.add("is-new");
    node.addEventListener("animationend", () => node.classList.remove("is-new"), { once: true });
  }

  let opening = false;

  async function openCreate() {
    // Ignore double clicks, and clicks while a popup is already open.
    if (opening || document.querySelector("dialog[open]")) return;
    opening = true;
    let assignees = [];
    try {
      assignees = await Zenban.knownAssignees();
    } catch (err) {
      // Suggestions are a nice-to-have: the popup works without them.
    } finally {
      opening = false;
    }
    Zenban.openCardModal({
      heading: "Create card",
      submitLabel: "Create",
      assignees,
      onSubmit: async (values) => {
        const card = await api("/cards", {
          method: "POST",
          body: JSON.stringify({ ...values, status: "todo" }),
        });
        await loadBoard();
        highlightCard(card.id);
      },
    });
  }

  document.getElementById("create-btn").addEventListener("click", openCreate);
  loadBoard();
})();
