// =============================================================================
// MENU
// =============================================================================
// Shows context menus and their submenus, for the pointer and the keyboard.

import { el } from "./dom.js";

const EDGE = 8;

// Glyphs of Segoe MDL2 Assets, which Windows 10 and 11 come with.
const GLYPHS = {
  // What a tile opens.
  article: "\ue8a1", site: "\ue774", newTab: "\ue8a7", link: "\ue71b",
  // What can be done to it.
  customize: "\ue771", resize: "\ue740", pin: "\ue718", unpin: "\ue77a", edit: "\ue70f", rename: "\ue8ac",
  move: "\ue7c2", newGroup: "\ue8f4", remove: "\ue711", delete: "\ue74d", show: "\ue890", hide: "\ued1a", more: "\ue712",
  // Tile sizes, and ways to move.
  small: "\ue743", medium: "\ue744", wide: "\ue745", large: "\ue747",
  up: "\ue74a", down: "\ue74b", left: "\ue72b", right: "\ue72a",
  // Kinds of tiles and groups.
  widget: "\ueca5", calendar: "\ue787", weather: "\ue706", clock: "\ue823",
  auto: "\ue8fd", topsites: "\ue734", bookmarks: "\ue8b7", recent: "\ue81c",
};

// Other systems lack that font, and would show boxes for its private codes.
const HAS_GLYPHS = navigator.platform.startsWith("Win");
const [CHECK, FORWARD] = HAS_GLYPHS ? ["\ue73e", "\ue76c"] : ["\u2713", "\u276f"];

let open = null;


// THE MENU OPENER
// Opens a menu at a point of the window, returning focus to `owner` when it
// closes. An item is null for a line, or:
// - `label`: its text
// - `glyph`: the name in GLYPHS of the glyph before it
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
      onclick: () => {
        if (item.items) {
          openSub(button, item.items, true);
          return;
        }
        closeMenu();
        item.run();
      },
      onpointerenter: () => (item.items ? openSub(button, item.items, false) : box === open?.box && closeSub()),
    }, HAS_GLYPHS && el("span", { class: "symbol", "aria-hidden": "true", text: GLYPHS[item.glyph] }), item.label);
    const mark = item.items ? FORWARD : item.checked && CHECK;
    if (mark) button.append(el("span", { class: "mark", "aria-hidden": "true", text: mark }));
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
