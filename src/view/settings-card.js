// =============================================================================
// SETTINGS CARD
// =============================================================================
// The dialog behind Customize tile, Customize Metrology Start and the smaller
// ones, with Metrology Start's rows and controls.

import { PALETTE } from "../model/color.js";
import { t } from "../text.js";
import { el } from "./dom.js";
import { icon } from "./icons.js";

const cards = new Set();


// THE CARD OPENER
// Opens a card and returns it, with `refill` to rebuild its rows and `close`.
// opts:
// - `title`: its heading
// - `fill`: adds the rows, given a Rows
// - `preview`: fills the pane beside the rows, given its element; default none
// - `submit`: the main button's text, default OK
// - `onSubmit`: called once every text box is valid; false keeps the card open
// - `onCancel`: undoes what the rows changed
export function openCard({ title, fill, preview, submit = t("ok"), onSubmit, onCancel }) {
  const owner = document.activeElement;
  const box = el("div", { class: "rows" });
  const pane = preview && el("div", { class: "preview-pane" }, el("h2", { text: t("preview") }));
  const form = el("form", { novalidate: true },
    el("h1", { text: title, id: "card-title" }),
    el("div", { class: "card-body" }, pane, box),
    el("footer", {},
      el("button", { type: "submit", class: "button accent", text: submit }),
      el("button", { type: "button", class: "button", text: t("cancel"), onclick: () => cancel() })));
  const dialog = el("dialog", { class: `card${preview ? " wide" : ""}`, "aria-labelledby": "card-title" }, form);
  const card = { dialog, open: new Set(), statuses: [], refill, close };

  // Rebuilds the rows where they were, with the same groups open and the same
  // control focused.
  function refill() {
    const focused = document.activeElement?.closest?.("[data-id]")?.dataset.id;
    const top = box.scrollTop;
    card.statuses = [];
    box.replaceChildren();
    fill(new Rows(card, box));
    box.scrollTop = top;
    if (focused) box.querySelector(`[data-id="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }
  // Closes the card and gives focus back.
  function close() {
    if (!cards.delete(card)) return;
    dialog.close();
    dialog.remove();
    if (owner?.isConnected) owner.focus({ preventScroll: true });
  }
  // Undoes everything and closes.
  function cancel() {
    onCancel?.();
    close();
  }
  // Checks every text box, then submits.
  async function trySubmit() {
    for (const input of box.querySelectorAll("input[data-checked]")) {
      const error = input.check();
      if (!error) continue;
      input.closest(".row-children")?.removeAttribute("hidden");
      input.focus();
      return;
    }
    if (await onSubmit?.() !== false) close();
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    trySubmit();
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    cancel();
  });
  // Only a press that both starts and ends on the scrim closes the card, so
  // selecting text and letting go outside does not.
  let pressed = null;
  dialog.addEventListener("pointerdown", (event) => (pressed = event.target));
  dialog.addEventListener("click", (event) => event.target === dialog && pressed === dialog && cancel());

  document.body.append(dialog);
  preview?.(pane);
  cards.add(card);
  refill();
  dialog.showModal();
  box.querySelector("input:not([type=checkbox]), select, button")?.focus({ focusVisible: false });
  return card;
}


// STATUS REFRESHER
// Refreshes the source statuses in every open card.
export function refreshStatuses() {
  for (const card of cards) {
    for (const { node, read } of card.statuses) node.textContent = read();
  }
}


// OPEN CARD CHECKER
// Checks whether a card is open.
export const cardIsOpen = () => cards.size > 0;


// Adds headings, rows and groups of rows to a card.
class Rows {
  constructor(card, box, child = false) {
    this.card = card;
    this.box = box;
    this.child = child;
  }

  // HEADING ADDER
  // Adds a heading over the rows that follow.
  heading(text) {
    this.box.append(el("h2", { text }));
  }

  // ROW ADDER
  // Adds a row and returns its element.
  // opts:
  // - `label`: what it sets
  // - `note`: a short fragment under it, default none
  // - `status`: a function whose text replaces the note as live data changes
  // - `control`: an element or a list of them
  // - `below`: puts the control under the text, default false
  // - `disabled`: dims the row, default false
  row(opts) {
    const node = this.build(opts);
    this.box.append(node);
    return node;
  }

  // ROW BUILDER
  // Builds a row, naming its controls after its label for screen readers and
  // for finding the focused one again.
  build({ label, note = "", status, control, below = false, disabled = false }) {
    const controls = [control].flat().filter(Boolean);
    const noteNode = el("p", { class: "row-note", text: status ? status() : note });
    if (status) this.card.statuses.push({ node: noteNode, read: status });
    controls.forEach((node, i) => {
      for (const input of node.matches("input, select, button") ? [node] : node.querySelectorAll("input, select, button")) {
        // Only a button's value stays the same when the row is used.
        input.dataset.id ??= `${label} ${i} ${input.tagName === "BUTTON" ? input.value || input.textContent : input.type}`;
        if (!input.textContent || input.tagName === "SELECT") input.ariaLabel ??= label;
        else if (input.tagName === "BUTTON") input.ariaLabel ??= `${input.textContent}, ${label}`;
        if (disabled) input.disabled = true;
      }
    });
    return el("div", { class: ["row", below && "below", this.child && "child", disabled && "off"].filter(Boolean).join(" ") },
      el("div", { class: "row-text" }, el("p", { class: "row-label", text: label }), (note || status) && noteNode),
      el("div", { class: "row-control" }, controls));
  }

  // ROW GROUP ADDER
  // Adds a row whose children, from `fill`, show when it is expanded; it takes
  // the same options as `row`, and a `key` that remembers whether it is open.
  group({ key, ...opts }, fill) {
    const open = this.card.open.has(key);
    const children = el("div", { class: "row-children", hidden: !open });
    const toggle = el("button", {
      type: "button", class: "expand", "aria-expanded": String(open), "aria-label": t("moreOptions", opts.label),
      "data-id": "expand " + key,
    }, icon("chevron"));
    const row = this.build(opts);
    row.querySelector(".row-control").append(toggle);
    row.addEventListener("click", (event) => {
      if (event.target.closest("input, select, label, a, button:not(.expand)")) return;
      const now = children.hidden;
      children.hidden = !now;
      toggle.setAttribute("aria-expanded", String(now));
      if (now) this.card.open.add(key);
      else this.card.open.delete(key);
    });
    fill(new Rows(this.card, children, true));
    this.box.append(el("div", { class: "row-group" }, row, children));
  }
}



// =============================================================================
// CONTROLS
// =============================================================================


// BUTTON MAKER
// Makes a button; one with `accent` set is the card's own color.
export function button(text, onclick, { disabled = false, accent = false } = {}) {
  return el("button", { type: "button", class: `button${accent ? " accent" : ""}`, text, onclick, disabled });
}


// DROPDOWN MAKER
// Makes a dropdown from [value, text] pairs, calling `change` with the value
// chosen.
export function dropdown(options, value, change) {
  const select = el("select", { class: "dropdown", onchange: () => change(select.value) },
    options.map(([key, text]) => el("option", { value: String(key), text, selected: String(key) === String(value) })));
  return select;
}


// SWITCH MAKER
// Makes an on and off switch with its state written beside it.
export function toggle(on, change) {
  const state = el("span", { text: t(on ? "on" : "off"), "aria-hidden": "true" });
  const input = el("input", { type: "checkbox", role: "switch", checked: on, onchange: () => {
    state.textContent = t(input.checked ? "on" : "off");
    change(input.checked);
  } });
  return el("label", { class: "toggle" }, state, input);
}


// CHECKBOX MAKER
// Makes a checkbox.
export function checkbox(on, change) {
  const input = el("input", { type: "checkbox", checked: on, onchange: () => change(input.checked) });
  return input;
}


// SLIDER MAKER
// Makes a slider with its value written before it by `format`.
export function slider(value, { min = 0, max = 100, format = (v) => `${v}%`, disabled = false }, change) {
  const shown = el("output", { text: format(value) });
  const input = el("input", { type: "range", min: String(min), max: String(max), value: String(value), disabled, oninput: () => {
    shown.textContent = format(Number(input.value));
    change(Number(input.value));
  } });
  return el("span", { class: "slider" }, shown, input);
}


// TEXT BOX MAKER
// Makes a text box.
// opts:
// - `commit`: takes the text on leaving the box or pressing OK, and returns an
//   error to show under it, or nothing
// - `value`, `placeholder`: default empty
// - `required`: only commits on pressing OK, and then even when empty; default
//   false
export function textBox({ value = "", placeholder = "", required = false, commit }) {
  const error = el("p", { class: "row-error", role: "alert", hidden: true });
  const input = el("input", { type: "text", class: "text-box", value, placeholder, spellcheck: "false", autocomplete: "off", "data-checked": "" });
  let last = required ? null : value;
  input.check = () => {
    // Taking the same text twice would ask for a permission twice.
    if (input.value === last && error.hidden) return "";
    last = input.value;
    const message = commit(input.value) ?? "";
    error.textContent = message;
    error.hidden = !message;
    input.setAttribute("aria-invalid", String(Boolean(message)));
    return message;
  };
  if (!required) input.addEventListener("change", input.check);
  return el("span", { class: "text-field" }, input, error);
}


// COLOR PICKER MAKER
// Makes the row of palette colors and one for any other.
export function colors(value, change) {
  const swatch = (color) => el("button", {
    type: "button", class: "swatch", value: color, title: color, "aria-label": color,
    "aria-pressed": String(color === value), style: { "--swatch": color }, onclick: () => change(color),
  });
  const other = el("input", { type: "color", value, title: t("otherColor"), "aria-label": t("otherColor"), onchange: () => change(other.value) });
  return el("span", { class: "swatches" }, PALETTE.map(swatch), other);
}
