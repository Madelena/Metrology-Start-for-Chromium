// =============================================================================
// DRAG
// =============================================================================
// Moves tiles and groups by dragging, drawing the layout each drop would make
// as the pointer moves.

import { dropOrder, emptyColumn, MOST_COLUMNS } from "../model/arrange.js";
import { findTile, moveGroup, moveTile } from "../model/edit.js";
import { edit, getLayout, holdOtherTabs } from "../state.js";
import { t } from "../text.js";
import { el, length } from "./dom.js";
import { holdFaces } from "./flip.js";
import { releaseTilt } from "./pointer.js";
import { columnsShown, focusTile, groupSizes, groupView, renderSurface, rowsShown, tileView } from "./surface.js";

const START_DISTANCE = 12;
// Shorter than the browser's own hold, which asks for the menu.
const TOUCH_HOLD = 400;
const EDGE = 60, EDGE_SPEED = 14;

let surface = null;
let waiting = null;
let drag = null;


// DRAG STARTER
// Starts listening for drags on the surface.
export function startDrag(root) {
  surface = root;
  root.addEventListener("pointerdown", press);
  root.addEventListener("dragstart", (event) => event.preventDefault());
  // Once a tile is lifted by touch, moving it must not also scroll.
  addEventListener("touchmove", (event) => drag && event.preventDefault(), { passive: false });
  addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !drag) return;
    event.stopPropagation();
    finish(false);
  }, true);
}


// DRAG CHECKER
// Checks whether something is being dragged.
export const isDragging = () => Boolean(drag);


// MENU YIELDER
// Yields to a menu that `open` shows: at once, or once a finger holding a tile
// lets go, as it may yet drag it.
export function yieldToMenu(open) {
  if (drag) drag.menu = open;
  else {
    forget();
    open();
  }
}


// PRESS HANDLER
// Waits to see whether a press becomes a drag: 12px for a mouse, or holding
// still for a finger, which otherwise scrolls.
function press(event) {
  if (event.button !== 0 || drag) return;
  const group = event.target.closest(".grip")?.closest(".group");
  const tile = event.target.closest(".tile");
  if ((!group && !tile) || tile?.dataset.kind === "notice") return;
  forget();
  waiting = { key: (group ?? tile).dataset.key, group: Boolean(group), x: event.clientX, y: event.clientY, id: event.pointerId };
  if (event.pointerType === "touch" && !group) waiting.timer = setTimeout(begin, TOUCH_HOLD);
  else waiting.distance = START_DISTANCE;
  addEventListener("pointermove", move);
  addEventListener("pointerup", release);
  addEventListener("pointercancel", cancel);
}


// PRESS FORGETTER
// Forgets a press that did not become a drag.
function forget() {
  clearTimeout(waiting?.timer);
  waiting = null;
  removeEventListener("pointermove", move);
  removeEventListener("pointerup", release);
  removeEventListener("pointercancel", cancel);
}


// MOVE HANDLER
// Follows the pointer, beginning the drag once it has gone far enough.
function move(event) {
  if (!drag) {
    if (!waiting) return;
    const distance = Math.hypot(event.clientX - waiting.x, event.clientY - waiting.y);
    if (!waiting.distance) {
      // A finger that moves before the hold is scrolling.
      if (distance > START_DISTANCE) forget();
      return;
    }
    if (distance < waiting.distance) return;
    begin();
  }
  if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 4) drag.moved = true;
  Object.assign(drag, { px: event.clientX, py: event.clientY });
  follow();
}


// THE DRAG BEGINNER
// Lifts the pressed tile or group.
function begin() {
  const { key, group, x, y, id } = waiting;
  const node = (group ? groupView(key) : tileView(key))?.el;
  if (!node) return forget();
  releaseTilt();
  const box = node.getBoundingClientRect();
  const lift = group
    ? el("div", { class: "lifted popup menu", text: groupView(key).name.textContent })
    : node.cloneNode(true);
  lift.classList.add("lifted");
  lift.classList.remove("near");
  drag = {
    key, group, lift, x, y, px: x, py: y, moved: false,
    dx: group ? -12 : box.left - x, dy: group ? -12 : box.top - y,
    base: getLayout(), hold: groupSizes(), target: null,
    bar: el("div", { class: "insert-bar", hidden: true }), home: null,
    release: holdOtherTabs(), frame: 0,
  };
  document.body.append(lift, drag.bar);
  if (!group && drag.base.scroll === "vertical") leaveHome(node);
  node.classList.add("dragging");
  holdFaces(true);
  // The pressed tile may move to another group, which would lose the pointer.
  surface.setPointerCapture(id);
  if (!group) addZones();
  follow();
  const step = () => {
    if (!drag) return;
    if (scrollAtEdge()) aim();
    drag.frame = requestAnimationFrame(step);
  };
  drag.frame = requestAnimationFrame(step);
}


// HOME LEAVER
// Leaves a dimmed copy of a tile in its cell while Vertical, where the other
// tiles do not close up behind it.
function leaveHome(node) {
  drag.home = node.cloneNode(true);
  drag.home.classList.add("home");
  drag.home.classList.remove("near");
  drag.home.hidden = drag.home.inert = true;
  node.parentElement.prepend(drag.home);
}


// NEW GROUP ZONE ADDER
// Adds the places where dropping a tile starts a new group: under each group
// column while Vertical, or after the last group.
function addZones() {
  const vertical = getLayout().scroll === "vertical";
  const zone = (column) => el("div", { class: "new-group", "data-column": String(column), text: t("dropNewGroup") });
  if (vertical) surface.querySelectorAll(".group-column").forEach((node, i) => node.append(zone(i)));
  else surface.append(zone(Math.max(...getLayout().groups.map((g) => g.column))));
}


// LIFT FOLLOWER
// Keeps the lifted copy under the pointer and aims the drop.
function follow() {
  drag.lift.style.left = `${drag.px + drag.dx}px`;
  drag.lift.style.top = `${drag.py + drag.dy}px`;
  aim();
}


// EDGE SCROLLER
// Scrolls the surface while the pointer is near its edge; returns whether it
// moved.
function scrollAtEdge() {
  const box = surface.getBoundingClientRect();
  const vertical = getLayout().scroll === "vertical";
  const [at, start, end] = vertical ? [drag.py, box.top, box.bottom] : [drag.px, box.left, box.right];
  const speed = at < start + EDGE ? -EDGE_SPEED : at > end - EDGE ? EDGE_SPEED : 0;
  if (!speed || !drag.moved) return false;
  const side = vertical ? "scrollTop" : "scrollLeft";
  const before = surface[side];
  surface[side] += speed;
  return surface[side] !== before;
}


// DROP AIMER
// Aims the drop at what is under the pointer, and draws it when it changes.
function aim() {
  const target = drag.group ? groupTarget() : tileTarget();
  if (!target) return;
  const same = JSON.stringify(target) === JSON.stringify(drag.target);
  drag.target = target;
  if (!same && !drag.group) drawDrop(target);
  // Drawn again even when the same, as the groups may have scrolled.
  if (drag.group) drawBar(target);
  else if (isGap(target)) drawBar(target.spot);
  else drag.bar.hidden = true;
}


// GAP CHECKER
// Checks whether a tile's target is a gap between groups, not a new group zone.
const isGap = ({ group, spot }) => group === null && Boolean(spot.between || spot.before);


// DROP DRAWER
// Draws where a dragged tile would land: its drop slot, with the other tiles
// making room, or the new group zone it is over.
function drawDrop(target) {
  const lands = target.group !== null;
  for (const zone of surface.querySelectorAll(".new-group")) {
    zone.classList.toggle("over", !lands && !isGap(target) && Number(zone.dataset.column) === target.spot.column);
  }
  const next = structuredClone(drag.base);
  if (lands) moveTile(next, drag.key, target.group, { ...target.spot, collapse: false });
  // A group that shrank now would move the gap from under the pointer.
  renderSurface(next, { hold: lands ? drag.hold : groupSizes() });
  tileView(drag.key).el.classList.toggle("slot", lands);
  if (drag.home) drag.home.hidden = !lands;
}


// INSIDE CHECKER
// Checks whether a point is inside a box grown by a margin on every side.
const inside = (box, x, y, margin = 0) =>
  x >= box.left - margin && x <= box.right + margin && y >= box.top - margin && y <= box.bottom + margin;


// TILE TARGET FINDER
// Finds the group and place a dragged tile would drop into, or null to keep the
// last one.
function tileTarget() {
  const { px, py, key, base } = drag;
  for (const zone of surface.querySelectorAll(".new-group")) {
    if (inside(zone.getBoundingClientRect(), px, py)) return { group: null, spot: { column: Number(zone.dataset.column) } };
  }
  const gap = gapTarget();
  if (gap) return gap;
  const over = base.groups.find((group) => {
    const view = groupView(group.key);
    return view && inside(view.el.getBoundingClientRect(), px, py, length("--space-group") / 2);
  });
  if (!over) return null;
  const box = groupView(over.key).box.getBoundingClientRect();
  const pitch = length("--pitch");
  const row = (py + drag.dy - box.top) / pitch, col = (px + drag.dx - box.left) / pitch;
  if (base.scroll === "vertical") {
    return { group: over.key, spot: { row: Math.max(0, Math.round(row)), col: Math.max(0, Math.round(col)) } };
  }
  const { tile } = findTile(base, key);
  const others = over.tiles.filter((other) => other.key !== key);
  return { group: over.key, spot: { index: dropOrder(others, tile.size, rowsShown(), row, col) } };
}


// GAP TARGET FINDER
// Finds the gap beside a group column that the pointer is in, where a tile
// starts a group, or null when there is none or no room for one more column.
function gapTarget() {
  const { px, base } = drag;
  const columns = [...surface.querySelectorAll(".group-column")];
  const boxes = columns.map((column) => column.getBoundingClientRect());
  // The first column has no gap before it, only the edge of the page.
  const at = boxes.findIndex((box, i) => px < box.left - (i ? 0 : length("--space-group") / 2));
  if (at < 0 || (at && px <= boxes[at - 1].right)) return null;
  if (base.scroll !== "vertical") return { group: null, spot: { before: columns[at].firstElementChild.dataset.key } };
  const more = Math.min(base.columns + 1, MOST_COLUMNS);
  const fits = emptyColumn(base.groups, at) < columnsShown(base) || columnsShown({ ...base, columns: more }) > base.columns;
  return fits ? { group: null, spot: { column: at, between: true } } : null;
}


// GROUP TARGET FINDER
// Finds the group a dragged group would go before, or the column it would end.
function groupTarget() {
  const vertical = drag.base.scroll === "vertical";
  const columns = [...surface.querySelectorAll(".group-column")];
  // Finds the nodes the pointer has not passed the middle of.
  const next = (nodes, start, end, at) => nodes.find((node) => {
    const box = node.getBoundingClientRect();
    return (box[start] + box[end]) / 2 > at;
  });
  if (!vertical) {
    const groups = columns.map((column) => column.firstElementChild);
    const column = Math.max(...drag.base.groups.map((g) => g.column));
    return { before: next(groups, "left", "right", drag.px)?.dataset.key ?? null, column };
  }
  const column = Math.max(0, columns.findIndex((node, i) =>
    drag.px < node.getBoundingClientRect().right + length("--space-column") / 2 || i === columns.length - 1));
  const groups = [...columns[column].querySelectorAll(".group")];
  return { before: next(groups, "top", "bottom", drag.py)?.dataset.key ?? null, column };
}


// INSERT BAR DRAWER
// Draws the bar where a group would land: before another, at the end of a
// column, or `between` that column and the one to its left.
function drawBar({ before, column, between }) {
  const vertical = drag.base.scroll === "vertical" && !between;
  const columns = [...surface.querySelectorAll(".group-column")];
  const last = vertical ? columns[column].lastElementChild : columns.at(-1).firstElementChild;
  const box = (between ? columns[column] : before ? groupView(before).el : last ?? columns[column]).getBoundingClientRect();
  const gap = length(vertical ? "--space-group" : "--space-column") / 2;
  const at = before || between ? (vertical ? box.top : box.left) - gap : (vertical ? box.bottom : box.right) + gap;
  Object.assign(drag.bar.style, vertical
    ? { left: `${box.left}px`, top: `${at - 1}px`, width: `${box.width}px`, height: "2px" }
    : { left: `${at - 1}px`, top: `${box.top}px`, width: "2px", height: `${Math.min(box.bottom, surface.getBoundingClientRect().bottom) - box.top}px` });
  drag.bar.hidden = false;
}


// RELEASE HANDLER
// Drops what is dragged, keeping the release from also opening a tile.
function release() {
  if (!drag) return forget();
  const stop = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  addEventListener("click", stop, { capture: true, once: true });
  setTimeout(() => removeEventListener("click", stop, { capture: true }));
  const { moved, menu } = drag;
  finish(moved);
  if (!moved) menu?.();
}


// CANCEL HANDLER
// Puts everything back when the browser takes the pointer away.
function cancel() {
  if (drag) finish(false);
  else forget();
}


// THE DRAG FINISHER
// Finishes a drag, saving the new layout when `keep` is set and it changed.
function finish(keep) {
  const { key, group, target, base, lift, bar, home, frame, release: letGo } = drag;
  drag = null;
  cancelAnimationFrame(frame);
  lift.remove();
  bar.remove();
  home?.remove();
  for (const node of document.querySelectorAll(".dragging")) node.classList.remove("dragging", "slot");
  for (const zone of surface.querySelectorAll(".new-group")) zone.remove();
  holdFaces(false);
  forget();
  if (keep && target && group) edit((layout) => moveGroup(layout, key, target.before, target.column));
  else if (keep && target && !isSamePlace(base, key, target)) {
    edit((layout) => moveTile(layout, key, target.group, target.spot));
    focusTile(key);
  } else renderSurface(getLayout());
  letGo();
}


// SAME PLACE CHECKER
// Checks whether a tile would drop where it came from, which must not repack
// its group.
function isSamePlace(base, key, { group, spot }) {
  const from = findTile(base, key);
  if (from.group.key !== group) return false;
  if (base.scroll === "vertical") return from.tile.row === spot.row && from.tile.col === spot.col;
  return from.group.tiles.indexOf(from.tile) === spot.index;
}
