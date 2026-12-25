// =============================================================================
// STATE
// =============================================================================
// Holds the layout on screen, and tells the view whenever it changes.

import { liveEntry } from "./live/scheduler.js";
import { dropEmptyGroups, fillGroup, settle } from "./model/edit.js";
import { loadLayout, saveLayout, watchLayout } from "./model/store.js";

let layout = null;
let held = 0, still = 0;
let waiting = null, stale = false;
const listeners = new Set();


// LAYOUT GETTER
// Gets the layout on screen, which nothing outside this file may change.
export function getLayout() {
  return layout;
}


// LAYOUT COMPLETER
// Completes a copy of a layout: fills its automatic groups with what the
// browser has now, and settles every tile.
function complete(next) {
  const whole = structuredClone(next);
  for (const group of whole.groups) if (group.source) fillGroup(group, liveEntry(group.source));
  settle(whole);
  return whole;
}


// LAYOUT SETTER
// Sets the layout on screen, and saves it unless `save` is false, as while a
// dialog previews an edit.
export function setLayout(next, { save = true } = {}) {
  layout = complete(next);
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
  setLayout(next, options);
}


// GROUP REFILLER
// Refills the automatic groups after their live data changed, or once nothing
// holds their tiles still.
export function refillGroups() {
  if (still) stale = true;
  else setLayout(layout, { save: false });
}


// LAYOUT LISTENER ADDER
// Adds a function called after every change with the layout, and whether the
// change was saved.
export function onLayout(listener) {
  listeners.add(listener);
}


// OTHER TAB HOLDER
// Holds back layouts from other tabs while a drag or dialog is open, and
// returns the function that lets them in again. Automatic groups keep their
// tiles as well, unless `refill` is set.
export function holdOtherTabs({ refill = false } = {}) {
  const holds = Number(!refill);
  held++;
  still += holds;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    still -= holds;
    if (--held === 0 && (waiting || stale)) {
      setLayout(waiting ?? layout, { save: false });
      waiting = null;
      stale = false;
    }
  };
}


// STATE LOADER
// Loads the saved layout, then follows changes made in other tabs.
export async function loadState() {
  layout = complete(await loadLayout());
  watchLayout((next) => {
    if (held) waiting = next;
    else setLayout(next, { save: false });
  });
  return layout;
}
