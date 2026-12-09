// Small calendar to pick an optional day, used for the card's due date.
//
//   const picker = Zenban.datePicker({
//     value: "2026-12-24",           // or null
//     readOnly: false,
//     placeholder: "No due date",    // shown when no day is chosen
//     onChange: (value) => {...},    // optional: called when a day is picked or cleared
//   });
//   form.appendChild(picker.node);
//   picker.value   // "YYYY-MM-DD" or null
//   picker.setValue("2026-12-24")   // from code: no onChange
//   picker.open() / picker.close()
//
// A button shows the chosen day ("No due date" otherwise) and opens the
// calendar below it. With no day chosen, the calendar opens on today, already
// selected, so Enter or a click on it picks it. The × button clears the day.
// Keyboard: arrows move, Page Up / Page Down change month, Enter picks,
// Escape closes the calendar only (not the popup around it).
// Custom rather than <input type="date">, whose calendar and format follow the
// browser's language instead of the app's English.
"use strict";

(function () {
  const { el, icon, formatDueDate, todayISO } = window.Zenban;

  const MONTH_FORMAT = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  const DAY_LABEL = new Intl.DateTimeFormat("en-US", {
    weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC",
  });
  const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];   // weeks start on Monday

  // Days are handled as UTC midnights, so adding days never trips on daylight saving.
  function toDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }
  function toISO(date) {
    return date.toISOString().slice(0, 10);
  }
  function addDays(iso, days) {
    const date = toDate(iso);
    date.setUTCDate(date.getUTCDate() + days);
    return toISO(date);
  }
  function addMonths(iso, months) {
    const date = toDate(iso);
    const day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + months);
    // Jan 31 + 1 month -> Feb 28/29, not Mar 3.
    const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    date.setUTCDate(Math.min(day, lastDay));
    return toISO(date);
  }

  function datePicker({ value = null, readOnly = false, placeholder = "No due date", onChange } = {}) {
    let selected = value;      // the card's due date, or null
    let active = null;         // the day highlighted in the open calendar

    const node = el("div", "date-picker");
    const trigger = el("button", "input date-trigger");
    trigger.type = "button";
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.setAttribute("aria-expanded", "false");
    const triggerText = el("span", "date-trigger-text");
    trigger.append(icon("calendar"), triggerText);

    const clearBtn = el("button", "date-clear");
    clearBtn.type = "button";
    clearBtn.setAttribute("aria-label", "Remove due date");
    clearBtn.appendChild(icon("close"));

    const calendar = el("div", "calendar");
    calendar.setAttribute("role", "dialog");
    calendar.setAttribute("aria-label", "Choose a due date");
    calendar.hidden = true;

    const monthLabel = el("span", "calendar-month");
    monthLabel.setAttribute("aria-live", "polite");
    const prevBtn = el("button", "icon-btn calendar-nav");
    prevBtn.type = "button";
    prevBtn.setAttribute("aria-label", "Previous month");
    prevBtn.appendChild(icon("chevronLeft"));
    const nextBtn = el("button", "icon-btn calendar-nav");
    nextBtn.type = "button";
    nextBtn.setAttribute("aria-label", "Next month");
    nextBtn.appendChild(icon("chevronRight"));
    const head = el("div", "calendar-head");
    head.append(prevBtn, monthLabel, nextBtn);

    const grid = el("div", "calendar-grid");
    grid.setAttribute("role", "grid");
    calendar.append(head, grid);

    node.append(trigger, clearBtn, calendar);

    function renderTrigger() {
      triggerText.textContent = selected ? formatDueDate(selected, { withYear: true }) : placeholder;
      trigger.classList.toggle("is-empty", !selected);
      clearBtn.hidden = !selected || readOnly;
    }

    function renderCalendar() {
      const first = toDate(active.slice(0, 8) + "01");
      monthLabel.textContent = MONTH_FORMAT.format(first);
      const today = todayISO();
      const cells = WEEKDAYS.map((name) => el("span", "calendar-weekday", name));
      const leading = (first.getUTCDay() + 6) % 7;   // Monday = 0
      for (let i = 0; i < leading; i++) cells.push(el("span"));
      const daysInMonth = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
      for (let day = 1; day <= daysInMonth; day++) {
        const iso = active.slice(0, 8) + String(day).padStart(2, "0");
        const btn = el("button", "calendar-day", String(day));
        btn.type = "button";
        btn.dataset.date = iso;
        btn.tabIndex = iso === active ? 0 : -1;
        btn.setAttribute("aria-label", DAY_LABEL.format(toDate(iso)) + (iso === today ? " (today)" : ""));
        btn.classList.toggle("is-today", iso === today);
        btn.classList.toggle("is-selected", iso === active);
        btn.setAttribute("aria-selected", String(iso === active));
        cells.push(btn);
      }
      grid.replaceChildren(...cells);
    }

    function focusActive() {
      const btn = grid.querySelector(`[data-date="${active}"]`);
      if (btn) btn.focus();
    }

    function moveTo(iso) {
      active = iso;
      renderCalendar();
      focusActive();
    }

    function open() {
      if (readOnly) return;
      active = selected || todayISO();
      renderCalendar();
      calendar.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
      document.addEventListener("pointerdown", closeIfOutside, true);
      focusActive();
    }

    function close({ focusTrigger = true } = {}) {
      if (calendar.hidden) return;
      calendar.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
      document.removeEventListener("pointerdown", closeIfOutside, true);
      if (focusTrigger) trigger.focus();
    }

    function closeIfOutside(event) {
      if (!node.contains(event.target)) close({ focusTrigger: false });
    }

    function pick(iso) {
      selected = iso;
      renderTrigger();
      close();
      if (onChange) onChange(selected);
    }

    trigger.addEventListener("click", () => (calendar.hidden ? open() : close()));
    clearBtn.addEventListener("click", () => {
      selected = null;
      renderTrigger();
      trigger.focus();
      if (onChange) onChange(selected);
    });
    prevBtn.addEventListener("click", () => { active = addMonths(active, -1); renderCalendar(); });
    nextBtn.addEventListener("click", () => { active = addMonths(active, 1); renderCalendar(); });
    grid.addEventListener("click", (event) => {
      const btn = event.target.closest(".calendar-day");
      if (btn) pick(btn.dataset.date);
    });

    calendar.addEventListener("keydown", (event) => {
      const moves = {
        ArrowLeft: () => addDays(active, -1),
        ArrowRight: () => addDays(active, 1),
        ArrowUp: () => addDays(active, -7),
        ArrowDown: () => addDays(active, 7),
        PageUp: () => addMonths(active, -1),
        PageDown: () => addMonths(active, 1),
      };
      if (event.key === "Escape") {
        event.preventDefault();      // keep the card popup open
        event.stopPropagation();
        close();
      } else if (moves[event.key] && event.target.classList.contains("calendar-day")) {
        event.preventDefault();
        moveTo(moves[event.key]());
      }
    });

    if (readOnly) {
      trigger.disabled = true;
      node.classList.add("is-readonly");
    }
    renderTrigger();

    return {
      node,
      get value() { return selected; },
      get isOpen() { return !calendar.hidden; },
      setValue(iso) {
        selected = iso;
        renderTrigger();
      },
      open,
      close,
    };
  }

  window.Zenban.datePicker = datePicker;
})();
