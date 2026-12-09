// Card popup (native <dialog>), shared by every page that creates or edits cards.
//
//   Zenban.openCardModal({
//     heading: "Create card",            // or the card key when editing
//     badge: "In Progress",              // optional pill next to the heading
//     submitLabel: "Create",
//     card: {...},                       // optional: initial values (edit), and
//                                        //   created_at / updated_at shown read-only
//     assignees: ["Alice", ...],         // optional: suggestions for Assignee
//     actions: [{ label, icon, run }],   // optional: buttons on the footer's left
//     onSubmit: async (values) => {...}, // throw to show an error in the popup
//                                        //   values: title, priority, assignee,
//                                        //   due_date ("YYYY-MM-DD" or null), description
//     readOnly: true,                    // optional: view only, a single Close button
//   });
//
// `run` and `onSubmit` are async; the popup closes when they succeed and
// shows the error message when they throw.
"use strict";

(function () {
  const { el, icon, formatDate, datePicker } = window.Zenban;

  const PRIORITIES = [["low", "Low"], ["medium", "Medium"], ["high", "High"]];
  let datalistCounter = 0;

  function field(labelText, control) {
    const label = el("label", "field");
    label.appendChild(el("span", "field-label", labelText));
    label.appendChild(control);
    return label;
  }

  function openCardModal({
    heading, badge, submitLabel, card = {}, assignees = [], actions = [], onSubmit,
    readOnly = false,
  }) {
    const opener = document.activeElement;

    const dialog = el("dialog", "modal");
    dialog.setAttribute("aria-labelledby", "modal-heading");
    const form = el("form", "modal-form");
    form.noValidate = true;   // we show our own message instead of the browser bubble
    dialog.appendChild(form);

    // Header
    const header = el("div", "modal-header");
    const titleGroup = el("div", "modal-title-group");
    const title = el("h2", "modal-heading", heading);
    title.id = "modal-heading";
    titleGroup.appendChild(title);
    if (badge) titleGroup.appendChild(el("span", "modal-badge", badge));
    const closeBtn = el("button", "icon-btn");
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Close");
    closeBtn.appendChild(icon("close"));
    header.append(titleGroup, closeBtn);

    // Fields
    const titleInput = el("input", "input input--title");
    titleInput.name = "title";
    titleInput.maxLength = 200;
    titleInput.autocomplete = "off";
    titleInput.value = card.title || "";

    const prioritySelect = el("select", "input");
    prioritySelect.name = "priority";
    for (const [value, text] of PRIORITIES) {
      const option = el("option", null, text);
      option.value = value;
      prioritySelect.appendChild(option);
    }
    prioritySelect.value = card.priority || "low";

    const assigneeInput = el("input", "input");
    assigneeInput.name = "assignee";
    assigneeInput.maxLength = 100;
    assigneeInput.autocomplete = "off";
    assigneeInput.placeholder = "Anyone";
    assigneeInput.value = card.assignee || "";
    if (assignees.length && !readOnly) {
      const list = el("datalist");
      list.id = "assignee-suggestions-" + ++datalistCounter;
      for (const name of assignees) {
        const option = el("option");
        option.value = name;
        list.appendChild(option);
      }
      assigneeInput.setAttribute("list", list.id);
      form.appendChild(list);
    }

    const descriptionInput = el("textarea", "input input--description");
    descriptionInput.name = "description";
    descriptionInput.value = card.description || "";

    const duePicker = datePicker({ value: card.due_date || null, readOnly });
    // A <div>, not a <label>: a label would forward clicks on the calendar to its button.
    const dueField = el("div", "field");
    dueField.append(el("span", "field-label", "Due date"), duePicker.node);

    const row = el("div", "field-row field-row--3");
    row.append(field("Priority", prioritySelect), field("Assignee", assigneeInput), dueField);

    const parts = [header, field("Title", titleInput), row, field("Description", descriptionInput)];

    if (card.created_at) {
      const dates = el("div", "modal-dates");
      for (const [label, value] of [["Created", card.created_at], ["Last modified", card.updated_at]]) {
        const item = el("span", null, label + " ");
        item.appendChild(el("strong", null, formatDate(value)));
        dates.appendChild(item);
      }
      parts.push(dates);
    }

    const errorBox = el("p", "form-error");
    errorBox.setAttribute("role", "alert");
    errorBox.hidden = true;
    parts.push(errorBox);

    // Footer: secondary actions on the left, Cancel / submit on the right.
    const footer = el("div", "modal-footer");
    const footerStart = el("div", "modal-footer-start");
    const actionButtons = actions.map((action) => {
      const btn = el("button", "btn btn-ghost");
      btn.type = "button";
      if (action.icon) btn.appendChild(icon(action.icon));
      btn.appendChild(document.createTextNode(action.label));
      footerStart.appendChild(btn);
      return [btn, action];
    });
    const footerEnd = el("div", "modal-footer-end");
    const cancelBtn = el("button", "btn btn-secondary", readOnly ? "Close" : "Cancel");
    cancelBtn.type = "button";
    const submitBtn = el("button", "btn btn-primary", submitLabel);
    submitBtn.type = "submit";
    footerEnd.append(cancelBtn);
    if (!readOnly) footerEnd.append(submitBtn);
    footer.append(footerStart, footerEnd);
    parts.push(footer);

    form.append(...parts);

    if (readOnly) {
      dialog.classList.add("modal--readonly");
      for (const input of [titleInput, assigneeInput, descriptionInput]) input.readOnly = true;
      prioritySelect.disabled = true;   // <select> has no readOnly
    }

    const busyButtons = [submitBtn, ...actionButtons.map(([btn]) => btn)];

    function showFormError(message) {
      errorBox.textContent = message;
      errorBox.hidden = !message;
    }

    function close() {
      dialog.close();
    }

    // Run an async task with every button disabled; close on success.
    async function runBusy(task) {
      showFormError("");
      busyButtons.forEach((btn) => { btn.disabled = true; });
      try {
        await task();
        close();
      } catch (err) {
        showFormError(err.message);
      } finally {
        busyButtons.forEach((btn) => { btn.disabled = false; });
      }
    }

    dialog.addEventListener("close", () => {
      dialog.remove();
      if (opener && opener.isConnected && opener.focus) opener.focus();
    });
    // Escape closes the open calendar first, not the whole popup.
    dialog.addEventListener("cancel", (event) => {
      if (duePicker.isOpen) {
        event.preventDefault();
        duePicker.close();
      }
    });
    closeBtn.addEventListener("click", close);
    cancelBtn.addEventListener("click", close);
    titleInput.addEventListener("input", () => {
      titleInput.classList.remove("is-invalid");
      showFormError("");
    });
    for (const [btn, action] of actionButtons) {
      btn.addEventListener("click", () => runBusy(action.run));
    }

    // Cmd/Ctrl + Enter submits from anywhere, including the description.
    form.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        form.requestSubmit();
      }
    });

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (readOnly) return;
      const values = {
        title: titleInput.value.trim(),
        priority: prioritySelect.value,
        assignee: assigneeInput.value.trim(),
        due_date: duePicker.value,
        description: descriptionInput.value,
      };
      if (!values.title) {
        titleInput.classList.add("is-invalid");
        showFormError("Title is required.");
        titleInput.focus();
        return;
      }
      runBusy(() => onSubmit(values));
    });

    document.body.appendChild(dialog);
    dialog.showModal();
    (readOnly ? cancelBtn : titleInput).focus();
    return dialog;
  }

  window.Zenban.openCardModal = openCardModal;
})();

// --- Create / edit flows, shared by the pages ---------------------------------
//
//   Zenban.openCreateCard({ status: "todo", onCreated: async (card) => {...} });
//   Zenban.openEditCard(cardId, {
//     actions: [{ label: "Archive", icon: "archive", status: "archived" }],
//     onChanged: async () => {...},     // after save or move: reload the page data
//     onError: async (err) => {...},    // the card could not be loaded
//   });
(function () {
  const { api, moveCard, knownAssignees, openCardModal, STATUS_LABELS } = window.Zenban;
  let opening = false;

  // Ignore double clicks, and clicks while a popup is already open.
  function canOpenPopup() {
    return !opening && !document.querySelector("dialog[open]");
  }

  // Suggestions are a nice-to-have: the popup works without them.
  function assigneeSuggestions() {
    return knownAssignees().catch(() => []);
  }

  async function openCreateCard({ status, onCreated }) {
    if (!canOpenPopup()) return;
    opening = true;
    let assignees;
    try {
      assignees = await assigneeSuggestions();
    } finally {
      opening = false;
    }
    openCardModal({
      heading: "Create card",
      submitLabel: "Create",
      assignees,
      onSubmit: async (values) => {
        const card = await api("/cards", {
          method: "POST",
          body: JSON.stringify({ ...values, status }),
        });
        await onCreated(card);
      },
    });
  }

  async function openEditCard(cardId, { actions = [], onChanged, onError }) {
    if (!canOpenPopup()) return;
    opening = true;
    let card, assignees;
    try {
      // Always fetch the card: someone else may have changed it since the last refresh.
      [card, assignees] = await Promise.all([api(`/cards/${cardId}`), assigneeSuggestions()]);
    } catch (err) {
      await onError(err);
      return;
    } finally {
      opening = false;
    }
    openCardModal({
      heading: card.key,
      badge: STATUS_LABELS[card.status],
      submitLabel: "Save",
      card,
      assignees,
      actions: actions.map(({ label, icon, status }) => ({
        label,
        icon,
        run: async () => {
          await moveCard(card.id, status);
          await onChanged();
        },
      })),
      onSubmit: async (values) => {
        await api(`/cards/${card.id}`, { method: "PATCH", body: JSON.stringify(values) });
        await onChanged();
      },
    });
  }

  // View only (archived cards): fresh data, no changes possible.
  async function openViewCard(cardId, { onError }) {
    if (!canOpenPopup()) return;
    opening = true;
    let card;
    try {
      card = await api(`/cards/${cardId}`);
    } catch (err) {
      await onError(err);
      return;
    } finally {
      opening = false;
    }
    openCardModal({ heading: card.key, badge: STATUS_LABELS[card.status], card, readOnly: true });
  }

  Object.assign(window.Zenban, { openCreateCard, openEditCard, openViewCard });
})();

// --- Confirmation popup ---------------------------------------------------------
//
//   Zenban.openConfirm({
//     heading: "Delete ZEN-4?",
//     message: "This card will be permanently deleted. This cannot be undone.",
//     confirmLabel: "Delete",
//     onConfirm: async () => {...},   // throw to show the error in the popup
//   });
//
// A custom <dialog>, never window.confirm(). Cancel has the focus, so pressing
// Enter by reflex doesn't delete anything.
(function () {
  const { el } = window.Zenban;

  function openConfirm({ heading, message, confirmLabel, onConfirm }) {
    if (document.querySelector("dialog[open]")) return;
    const opener = document.activeElement;

    const dialog = el("dialog", "modal modal--small");
    dialog.setAttribute("role", "alertdialog");
    dialog.setAttribute("aria-labelledby", "confirm-heading");
    dialog.setAttribute("aria-describedby", "confirm-message");
    const box = el("div", "modal-form");
    const title = el("h2", "modal-heading", heading);
    title.id = "confirm-heading";
    const text = el("p", "modal-message", message);
    text.id = "confirm-message";
    const errorBox = el("p", "form-error");
    errorBox.setAttribute("role", "alert");
    errorBox.hidden = true;

    const buttons = el("div", "modal-footer-end modal-footer-end--alone");
    const cancelBtn = el("button", "btn btn-secondary", "Cancel");
    cancelBtn.type = "button";
    const confirmBtn = el("button", "btn btn-danger", confirmLabel);
    confirmBtn.type = "button";
    buttons.append(cancelBtn, confirmBtn);
    box.append(title, text, errorBox, buttons);
    dialog.appendChild(box);

    dialog.addEventListener("close", () => {
      dialog.remove();
      if (opener && opener.isConnected && opener.focus) opener.focus();
    });
    cancelBtn.addEventListener("click", () => dialog.close());
    confirmBtn.addEventListener("click", async () => {
      confirmBtn.disabled = true;
      errorBox.hidden = true;
      try {
        await onConfirm();
        dialog.close();
      } catch (err) {
        errorBox.textContent = err.message;
        errorBox.hidden = false;
      } finally {
        confirmBtn.disabled = false;
      }
    });

    document.body.appendChild(dialog);
    dialog.showModal();
    cancelBtn.focus();
  }

  window.Zenban.openConfirm = openConfirm;
})();
