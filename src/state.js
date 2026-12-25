// =============================================================================
// STATE
// =============================================================================
// Holds the layout on screen, and tells the view whenever it changes.

import { dropEmptyGroups, settle } from "./model/edit.js";
import { loadLayout, saveLayout, watchLayout } from "./model/store.js";

let layout = null;
let held = 0;
let waiting = null;
const listeners = new Set();


// LAYOUT GETTER
// Gets the layout on screen, which nothing outside this file may change.
export function getLayout() {
  return layout;
}


// LAYOUT SETTER
// Sets the layout on screen, and saves it unless `save` is false, as while a
// dialog previews an edit.
export function setLayout(next, { save = true } = {}) {
  layout = next;
  for (const listener of listeners) listener(layout, save);
  if (save) saveLayout(layout);
}


// LAYOUT EDITOR
// Edits a copy of the layout with `change`, settles it and shows it; the same
// options as setLayout.
export function edit(change, options) {
  const next = structuredClone(layout);
  change(next);
  dropEmptyGroups(next);
  settle(next);
  setLayout(next, options);
}


// LAYOUT LISTENER ADDER
// Adds a function called after every change with the layout, and whether the
// change was saved.
export function onLayout(listener) {
  listeners.add(listener);
}


// OTHER TAB HOLDER
// Holds back layouts from other tabs while a drag or dialog is open, and
// returns the function that lets them in again.
export function holdOtherTabs() {
  held++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--held === 0 && waiting) {
      setLayout(waiting, { save: false });
      waiting = null;
    }
  };
}


// STATE LOADER
// Loads the saved layout, then follows changes made in other tabs.
export async function loadState() {
  layout = await loadLayout();
  settle(layout);
  watchLayout((next) => {
    settle(next);
    if (held) waiting = next;
    else setLayout(next, { save: false });
  });
  return layout;
}
