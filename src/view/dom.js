// =============================================================================
// DOM HELPERS
// =============================================================================
// Makes elements, and shows the short message at the bottom of the page.


// ELEMENT MAKER
// Makes an element from its tag, properties and children, never from HTML, so
// text from feeds and pages stays text.
// opts:
// - `text`: its text content
// - `on...`: an event listener, as in `onclick`
// - `style`: an object of CSS properties, custom ones included
// - anything else: a property when not a string, else an attribute
export function el(tag, opts = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(opts)) {
    if (value == null || value === false) continue;
    if (key === "text") node.textContent = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key === "style") {
      for (const [name, v] of Object.entries(value)) node.style.setProperty(name, v);
    } else if (key in node && typeof value !== "string") node[key] = value;
    else node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return node;
}


// REDUCED MOTION CHECKER
// Checks whether the system asks for less motion.
export const lessMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;


// STRAY TYPING CHECKER
// Checks whether a key types a character outside any text box or menu.
export function isStrayTyping(event) {
  if (event.key.length !== 1 || event.key === " " || event.ctrlKey || event.metaKey || event.altKey) return false;
  return !event.isComposing && !event.target.closest("input, select, textarea, .menu");
}


// DESIGN PIXEL MEASURER
// Measures one design pixel in CSS pixels, which styles/dimensions.css sets.
export function unit() {
  return length("--u") || 1;
}


// LENGTH READER
// Reads a length that styles/tokens.css registers, in CSS pixels.
export function length(name) {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
}

let toastTimer = 0;


// TOAST SHOWER
// Shows a short message for a few seconds, with a button when `action` is given
// as its label and function.
export function toast(text, action) {
  const box = document.getElementById("toast");
  const hide = () => box.classList.remove("shown");
  clearTimeout(toastTimer);
  box.replaceChildren(el("span", { text }));
  if (action) {
    box.append(el("button", { type: "button", text: action[0], onclick: () => { hide(); action[1](); } }));
  }
  box.classList.add("shown");
  toastTimer = setTimeout(hide, action ? 8000 : 4000);
}
