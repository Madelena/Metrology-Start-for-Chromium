// =============================================================================
// KEYBOARD
// =============================================================================
// Moves between tiles and groups, and moves them, from the keyboard.

import { nearestBox } from "../model/arrange.js";
import { findTile, nudgeTile, shiftGroup, stepTile } from "../model/edit.js";
import { edit, getLayout } from "../state.js";
import { showMenu } from "./commands.js";
import { isDragging } from "./drag.js";
import { renameGroup } from "./group-name.js";
import { columnsShown, focusTile, groupView, tileOrder, tileView } from "./surface.js";

const KEYS = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };


// KEYBOARD STARTER
// Starts listening for keys on the surface.
export function startKeys(surface) {
  surface.addEventListener("keydown", onKey);
}


// THE KEY HANDLER
// Handles a key pressed on a tile, an item of its list, or a group's name.
function onKey(event) {
  const { target, key } = event;
  if (isDragging() || target.matches("input")) return;
  const tile = target.closest(".tile")?.dataset.key;
  const group = target.closest(".group")?.dataset.key;
  const direction = KEYS[key];
  const order = tileOrder();
  let done = true;
  if (key === "ContextMenu" || (key === "F10" && event.shiftKey)) showMenu(target);
  else if (target.matches(".item")) done = moveInList(target, key);
  else if (direction && event.ctrlKey && event.shiftKey) moveThing(tile, group, direction);
  else if (direction && !event.ctrlKey && !event.altKey && !event.shiftKey) moveFocus(target, direction);
  else if (key === "Home" && order.length) focusTile(order[0]);
  else if (key === "End" && order.length) focusTile(order.at(-1));
  else if (key === "F2" && group) renameGroup(group);
  // A link does not open with Space by itself.
  else if (key === " " && target.matches("a.hit")) target.click();
  else done = false;
  if (done) event.preventDefault();
}


// LIST MOVER
// Moves through the items of a browser tile, or back out to the tile; returns
// whether the key did anything.
function moveInList(item, key) {
  if (key === "ArrowDown") item.nextElementSibling?.focus();
  else if (key === "ArrowUp" && item.previousElementSibling) item.previousElementSibling.focus();
  else if (key === "Escape" || key === "ArrowUp" || key === "ArrowLeft") focusTile(item.closest(".tile").dataset.key);
  else return false;
  return true;
}


// FOCUS MOVER
// Moves focus to the nearest tile or group name in a direction.
function moveFocus(target, direction) {
  const nodes = [...document.querySelectorAll("#surface .tile, #surface .group-name")];
  const boxes = new Map(nodes.map((node) => [node.getBoundingClientRect(), node]));
  const from = target.closest(".tile, .group-name");
  const start = [...boxes].find(([, node]) => node === from)?.[0];
  const next = start && boxes.get(nearestBox(start, [...boxes.keys()], direction));
  if (!next) return;
  if (next.matches(".tile")) {
    focusTile(next.dataset.key);
    return;
  }
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: "nearest", inline: "nearest" });
}


// TILE AND GROUP MOVER
// Moves the focused tile, or the group when its name has the focus.
function moveThing(tile, group, direction) {
  const layout = getLayout();
  const shown = columnsShown(layout);
  if (!tile) {
    edit((next) => shiftGroup(next, group, direction, shown));
    groupView(group).name.focus();
    return;
  }
  if (layout.scroll === "vertical") {
    edit((next) => nudgeTile(next, tile, direction, shown));
  } else {
    const others = tileOrder().filter((key) => key !== tile).map((key) => tileView(key).el);
    const boxes = new Map(others.map((node) => [node.getBoundingClientRect(), node.dataset.key]));
    const other = boxes.get(nearestBox(tileView(tile).el.getBoundingClientRect(), [...boxes.keys()], direction));
    if (!other) return;
    edit((next) => stepTile(next, tile, other));
  }
  if (findTile(getLayout(), tile).tile) focusTile(tile);
}
