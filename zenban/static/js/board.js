// Board page: the To Do / In Progress / Done columns, card creation and drag & drop.
"use strict";

(function () {
  const { el, icon, avatar, priorityPill, api, showError } = window.Zenban;
  const BOARD_STATUSES = ["todo", "in_progress", "done"];

  function renderCard(card) {
    const node = el("article", "card");
    node.dataset.id = card.id;
    node.draggable = true;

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

  // --- Drag & drop (native HTML5) -----------------------------------------
  //
  // While dragging, the card is hidden and a dashed placeholder shows where it
  // will land. On drop the DOM is updated at once, then the server is told;
  // the board is reloaded from the server either way.

  const board = document.getElementById("board");
  let drag = null;   // { id, node, placeholder, fromStatus, fromIndex }

  function cardNodes(list) {
    return [...list.querySelectorAll(".card")];
  }

  // Position the API expects: index among the *other* cards of the list.
  function indexBefore(list, marker) {
    let index = 0;
    for (const child of list.children) {
      if (child === marker) break;
      if (child.classList.contains("card") && child !== drag.node) index++;
    }
    return index;
  }

  // Tilted copy of the card used as the drag image (Trello-like feel).
  // Chrome ignores a transform on the drag image element itself, so the
  // tilted card sits inside an untransformed wrapper that is used instead.
  const GHOST_PADDING = 16;   // room for the rotated corners and the shadow

  function setDragGhost(event, node) {
    const wrapper = el("div", "drag-ghost");
    wrapper.style.padding = GHOST_PADDING + "px";
    const card = node.cloneNode(true);
    card.classList.add("drag-ghost-card");
    card.style.width = node.offsetWidth + "px";
    wrapper.appendChild(card);
    document.body.appendChild(wrapper);
    const rect = node.getBoundingClientRect();
    event.dataTransfer.setDragImage(wrapper,
      event.clientX - rect.left + GHOST_PADDING,
      event.clientY - rect.top + GHOST_PADDING);
    setTimeout(() => wrapper.remove(), 0);
  }

  function updateColumnsChrome() {
    for (const column of document.querySelectorAll(".column")) {
      const list = column.querySelector("[data-cards]");
      const count = cardNodes(list).length;
      column.querySelector("[data-count]").textContent = count;
      const empty = list.querySelector(".column-empty");
      if (count === 0 && !empty) list.appendChild(el("p", "column-empty", "No cards"));
      if (count > 0 && empty) empty.remove();
    }
  }

  function endDrag() {
    if (!drag) return;
    drag.node.classList.remove("is-dragging");
    drag.placeholder.remove();
    drag = null;
  }

  board.addEventListener("dragstart", (event) => {
    const node = event.target.closest(".card");
    if (!node) return;
    const list = node.parentElement;
    const placeholder = el("div", "drop-placeholder");
    placeholder.style.height = node.offsetHeight + "px";
    drag = {
      id: Number(node.dataset.id),
      node,
      placeholder,
      fromStatus: node.closest(".column").dataset.status,
      fromIndex: cardNodes(list).indexOf(node),
    };
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", node.dataset.id);
    setDragGhost(event, node);
    // Hide the card only after the browser has captured the drag image.
    requestAnimationFrame(() => {
      if (drag && drag.node === node) {
        node.after(placeholder);
        node.classList.add("is-dragging");
      }
    });
  });

  board.addEventListener("dragover", (event) => {
    if (!drag) return;   // ignore files or text dragged from elsewhere
    const column = event.target.closest(".column");
    if (!column) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";

    const list = column.querySelector("[data-cards]");
    const before = cardNodes(list).find((n) => {
      if (n === drag.node) return false;
      const rect = n.getBoundingClientRect();
      return event.clientY < rect.top + rect.height / 2;
    });
    if (before) {
      if (drag.placeholder.nextElementSibling !== before) list.insertBefore(drag.placeholder, before);
    } else if (list.lastElementChild !== drag.placeholder) {
      list.appendChild(drag.placeholder);
    }
  });

  board.addEventListener("drop", async (event) => {
    if (!drag || !drag.placeholder.parentElement) return;
    event.preventDefault();
    const { id, node, placeholder, fromStatus, fromIndex } = drag;
    const list = placeholder.parentElement;
    const status = list.closest(".column").dataset.status;
    const position = indexBefore(list, placeholder);

    placeholder.replaceWith(node);
    endDrag();
    updateColumnsChrome();
    if (status === fromStatus && position === fromIndex) return;   // dropped where it was

    try {
      await api(`/cards/${id}/move`, {
        method: "POST",
        body: JSON.stringify({ status, position }),
      });
      await loadBoard();
    } catch (err) {
      await loadBoard();   // put the board back as the server sees it
      showError("Can't move the card: " + err.message);
    }
  });

  // Fires after a drop, or when the drag is cancelled (Escape, dropped outside).
  board.addEventListener("dragend", endDrag);

  document.getElementById("create-btn").addEventListener("click", openCreate);
  loadBoard();
})();
