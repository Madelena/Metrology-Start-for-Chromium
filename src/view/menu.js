// =============================================================================
// MENU
// =============================================================================
// Shows context menus and their submenus, for the pointer and the keyboard.

import { el } from "./dom.js";

const EDGE = 8;
// Characters that Segoe UI Symbol has, and other systems' fonts too.
const CHECK = "\u2713", FORWARD = "\u276f";

let open = null;


// THE MENU OPENER
// Opens a menu at a point of the window, returning focus to `owner` when it
// closes. An item is null for a line, or:
// - `label`: its text
// - `run`: what selecting it does
// - `items`: a submenu's items instead
// - `checked`, `disabled`: default false
export function openMenu(items, { x, y, owner = document.activeElement }) {
  closeMenu(false);
  const box = buildMenu(items);
  document.body.append(box);
  place(box, x, y);
  open = { box, owner, sub: null };
  box.querySelector("button:enabled")?.focus({ focusVisible: false });
  addEventListener("pointerdown", outside, true);
  addEventListener("blur", closeMenu);
  addEventListener("resize", closeMenu);
}


// MENU CLOSER
// Closes the open menu, giving focus back unless `refocus` is false.
function closeMenu(refocus = true) {
  if (!open) return;
  const { box, owner, sub } = open;
  open = null;
  sub?.box.remove();
  box.remove();
  removeEventListener("pointerdown", outside, true);
  removeEventListener("blur", closeMenu);
  removeEventListener("resize", closeMenu);
  if (refocus) owner?.focus?.({ preventScroll: true });
}


// OUTSIDE PRESS HANDLER
// Closes the menu on a press anywhere else.
function outside(event) {
  if (!event.target.closest?.(".menu")) closeMenu(false);
}


// MENU BUILDER
// Builds the element for a list of items.
function buildMenu(items) {
  const box = el("div", { class: "menu popup", role: "menu", onkeydown: onKey, oncontextmenu: (e) => e.preventDefault() });
  for (const item of items) {
    if (!item) {
      box.append(el("hr"));
      continue;
    }
    const button = el("button", {
      type: "button",
      role: item.checked === undefined ? "menuitem" : "menuitemradio",
      "aria-checked": item.checked === undefined ? null : String(item.checked),
      "aria-haspopup": item.items ? "menu" : null,
      "aria-expanded": item.items ? "false" : null,
      disabled: item.disabled,
      text: item.label,
      onclick: () => {
        if (item.items) {
          openSub(button, item.items, true);
          return;
        }
        closeMenu();
        item.run();
      },
      onpointerenter: () => (item.items ? openSub(button, item.items, false) : box === open?.box && closeSub()),
    });
    const mark = item.items ? FORWARD : item.checked && CHECK;
    if (mark) button.append(el("span", { class: "symbol", "aria-hidden": "true", text: mark }));
    box.append(button);
  }
  return box;
}


// SUBMENU OPENER
// Opens a submenu beside its item, moving focus into it when `focus` is set.
function openSub(button, items, focus) {
  if (open.sub?.button !== button) {
    closeSub();
    const box = buildMenu(items);
    document.body.append(box);
    const from = button.getBoundingClientRect();
    place(box, from.right, from.top - 5, from.left);
    button.setAttribute("aria-expanded", "true");
    open.sub = { box, button };
  }
  if (focus) (open.sub.box.querySelector('[aria-checked="true"]') ?? open.sub.box.querySelector("button:enabled"))?.focus();
}


// SUBMENU CLOSER
// Closes the open submenu, if there is one.
function closeSub() {
  open?.sub?.button.setAttribute("aria-expanded", "false");
  open?.sub?.box.remove();
  if (open) open.sub = null;
}


// MENU PLACER
// Places a menu at a point, or to the left of `flip` when it would not fit.
function place(box, x, y, flip = x) {
  const { offsetWidth: width, offsetHeight: height } = box;
  const left = x + width + EDGE > innerWidth ? Math.max(EDGE, flip - width) : x;
  box.style.left = `${left}px`;
  box.style.top = `${Math.max(EDGE, Math.min(y, innerHeight - height - EDGE))}px`;
}


// MENU KEY HANDLER
// Moves through a menu with the arrow keys, Home, End and Escape.
function onKey(event) {
  const buttons = [...event.currentTarget.querySelectorAll("button:enabled")];
  const at = buttons.indexOf(document.activeElement);
  const inSub = open?.sub?.box === event.currentTarget;
  // Gives focus back to the item a submenu came from.
  const leaveSub = () => {
    const { button } = open.sub;
    closeSub();
    button.focus();
  };
  const actions = {
    ArrowDown: () => buttons[(at + 1) % buttons.length]?.focus(),
    ArrowUp: () => buttons[(at - 1 + buttons.length) % buttons.length]?.focus(),
    Home: () => buttons[0]?.focus(),
    End: () => buttons.at(-1)?.focus(),
    ArrowRight: () => document.activeElement.getAttribute("aria-haspopup") && document.activeElement.click(),
    ArrowLeft: () => inSub && leaveSub(),
    Escape: () => (inSub ? leaveSub() : closeMenu()),
    Tab: () => closeMenu(),
  };
  if (!actions[event.key]) return;
  event.preventDefault();
  event.stopPropagation();
  actions[event.key]();
}
