// Native HTML5 drag & drop, shared by the board (cards in columns) and the
// backlog (rows in one list).
//
//   Zenban.enableDragAndDrop({
//     root,                 // element containing the lists (event delegation)
//     itemSelector: ".card",
//     onDrop: async ({ id, status, position }) => {...},  // only if something moved
//     onLocalChange: () => {...},  // DOM already updated: refresh counts, empty states
//   });
//
// A list is a [data-cards] element inside a [data-status] container; the whole
// container (column, panel) accepts drops. While dragging, the item is hidden
// and a dashed placeholder shows where it will land.
"use strict";

(function () {
  const { el } = window.Zenban;
  const GHOST_PADDING = 16;   // room for the tilted corners and the shadow

  let drag = null;   // { id, node, placeholder, fromStatus, fromIndex }

  // Tilted copy used as the drag image (Trello-like feel). Chrome ignores a
  // transform on the drag image element itself, so the tilted copy sits inside
  // an untransformed wrapper that is used instead.
  function setDragGhost(event, node) {
    const wrapper = el("div", "drag-ghost");
    wrapper.style.padding = GHOST_PADDING + "px";
    const copy = node.cloneNode(true);
    copy.classList.add("drag-ghost-card");
    copy.style.width = node.offsetWidth + "px";
    wrapper.appendChild(copy);
    document.body.appendChild(wrapper);
    const rect = node.getBoundingClientRect();
    event.dataTransfer.setDragImage(wrapper,
      event.clientX - rect.left + GHOST_PADDING,
      event.clientY - rect.top + GHOST_PADDING);
    setTimeout(() => wrapper.remove(), 0);
  }

  function enableDragAndDrop({ root, itemSelector, onDrop, onLocalChange = () => {} }) {
    const itemsOf = (list) => [...list.querySelectorAll(itemSelector)];

    // Position the API expects: index among the *other* items of the list.
    function indexBefore(list, marker) {
      let index = 0;
      for (const child of list.children) {
        if (child === marker) break;
        if (child.matches(itemSelector) && child !== drag.node) index++;
      }
      return index;
    }

    function endDrag() {
      if (!drag) return;
      drag.node.classList.remove("is-dragging");
      drag.placeholder.remove();
      drag = null;
    }

    root.addEventListener("dragstart", (event) => {
      const node = event.target.closest(itemSelector);
      if (!node) return;
      const placeholder = el("div", "drop-placeholder");
      placeholder.style.height = node.offsetHeight + "px";
      drag = {
        id: Number(node.dataset.id),
        node,
        placeholder,
        fromStatus: node.closest("[data-status]").dataset.status,
        fromIndex: itemsOf(node.parentElement).indexOf(node),
      };
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", node.dataset.id);
      setDragGhost(event, node);
      // Hide the item only after the browser has captured the drag image.
      requestAnimationFrame(() => {
        if (drag && drag.node === node) {
          node.after(placeholder);
          node.classList.add("is-dragging");
        }
      });
    });

    root.addEventListener("dragover", (event) => {
      if (!drag) return;   // ignore files or text dragged from elsewhere
      const container = event.target.closest("[data-status]");
      if (!container || !root.contains(container)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";

      const list = container.querySelector("[data-cards]");
      const before = itemsOf(list).find((n) => {
        if (n === drag.node || n.classList.contains("is-filtered-out")) return false;
        const rect = n.getBoundingClientRect();
        return event.clientY < rect.top + rect.height / 2;
      });
      if (before) {
        if (drag.placeholder.nextElementSibling !== before) list.insertBefore(drag.placeholder, before);
      } else if (list.lastElementChild !== drag.placeholder) {
        list.appendChild(drag.placeholder);
      }
    });

    root.addEventListener("drop", async (event) => {
      if (!drag || !drag.placeholder.parentElement) return;
      event.preventDefault();
      const { id, node, placeholder, fromStatus, fromIndex } = drag;
      const list = placeholder.parentElement;
      const status = list.closest("[data-status]").dataset.status;
      const position = indexBefore(list, placeholder);

      placeholder.replaceWith(node);
      endDrag();
      onLocalChange();
      if (status === fromStatus && position === fromIndex) return;   // dropped where it was
      await onDrop({ id, status, position });
    });

    // Fires after a drop, or when the drag is cancelled (Escape, dropped outside).
    root.addEventListener("dragend", endDrag);
  }

  // The polling refresh (later) must not re-render while this is true.
  function isDragging() {
    return drag !== null;
  }

  Object.assign(window.Zenban, { enableDragAndDrop, isDragging });
})();
