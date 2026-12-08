// Card popup (native <dialog>), shared by every page that creates or edits cards.
//
//   Zenban.openCardModal({
//     heading: "Create card",
//     submitLabel: "Create",
//     card: {...},                 // optional: initial values (edit)
//     assignees: ["Alice", ...],   // optional: suggestions for the Assignee field
//     onSubmit: async (values) => {...},  // throw to show an error in the popup
//   });
"use strict";

(function () {
  const { el, icon } = window.Zenban;

  const PRIORITIES = [["low", "Low"], ["medium", "Medium"], ["high", "High"]];
  let datalistCounter = 0;

  function field(labelText, control) {
    const label = el("label", "field");
    label.appendChild(el("span", "field-label", labelText));
    label.appendChild(control);
    return label;
  }

  function openCardModal({ heading, submitLabel, card = {}, assignees = [], onSubmit }) {
    const opener = document.activeElement;

    const dialog = el("dialog", "modal");
    dialog.setAttribute("aria-labelledby", "modal-heading");
    const form = el("form", "modal-form");
    form.noValidate = true;   // we show our own message instead of the browser bubble
    dialog.appendChild(form);

    // Header
    const header = el("div", "modal-header");
    const title = el("h2", "modal-heading", heading);
    title.id = "modal-heading";
    const closeBtn = el("button", "icon-btn");
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Close");
    closeBtn.appendChild(icon("close"));
    header.append(title, closeBtn);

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
    if (assignees.length) {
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

    const row = el("div", "field-row");
    row.append(field("Priority", prioritySelect), field("Assignee", assigneeInput));

    const errorBox = el("p", "form-error");
    errorBox.setAttribute("role", "alert");
    errorBox.hidden = true;

    // Footer
    const footer = el("div", "modal-footer");
    const footerEnd = el("div", "modal-footer-end");
    const cancelBtn = el("button", "btn btn-secondary", "Cancel");
    cancelBtn.type = "button";
    const submitBtn = el("button", "btn btn-primary", submitLabel);
    submitBtn.type = "submit";
    footerEnd.append(cancelBtn, submitBtn);
    footer.append(el("div"), footerEnd);   // left side reserved for "Archive" (edit)

    form.append(header, field("Title", titleInput), row,
                field("Description", descriptionInput), errorBox, footer);

    function showFormError(message) {
      errorBox.textContent = message;
      errorBox.hidden = !message;
    }

    function close() {
      dialog.close();
    }

    dialog.addEventListener("close", () => {
      dialog.remove();
      if (opener && opener.focus) opener.focus();
    });
    closeBtn.addEventListener("click", close);
    cancelBtn.addEventListener("click", close);
    titleInput.addEventListener("input", () => {
      titleInput.classList.remove("is-invalid");
      showFormError("");
    });

    // Cmd/Ctrl + Enter submits from anywhere, including the description.
    form.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        form.requestSubmit();
      }
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const values = {
        title: titleInput.value.trim(),
        priority: prioritySelect.value,
        assignee: assigneeInput.value.trim(),
        description: descriptionInput.value,
      };
      if (!values.title) {
        titleInput.classList.add("is-invalid");
        showFormError("Title is required.");
        titleInput.focus();
        return;
      }
      showFormError("");
      submitBtn.disabled = true;
      try {
        await onSubmit(values);
        close();
      } catch (err) {
        showFormError(err.message);
      } finally {
        submitBtn.disabled = false;
      }
    });

    document.body.appendChild(dialog);
    dialog.showModal();
    titleInput.focus();
    return dialog;
  }

  window.Zenban.openCardModal = openCardModal;
})();
