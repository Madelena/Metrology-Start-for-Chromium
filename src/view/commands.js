// =============================================================================
// COMMANDS
// =============================================================================
// The menus for tiles, groups and the space around them.

import { openPage } from "../live/browser.js";
import { FEATURES } from "../live/permissions.js";
import { addTile, findTile, moveTile, removeTile, resizeTile, shiftGroup } from "../model/edit.js";
import { SIZE_NAMES } from "../model/layout.js";
import { edit, getLayout } from "../state.js";
import { t } from "../text.js";
import { addFeedTile, addOtherTile, addSiteTile } from "./add-tile.js";
import { customizeStart } from "./customize-start.js";
import { customizeTile } from "./customize-tile.js";
import { toast } from "./dom.js";
import { yieldToMenu } from "./drag.js";
import { renameGroup } from "./group-name.js";
import { openMenu } from "./menu.js";
import { columnsShown, focusTile, tileOrder, tileView } from "./surface.js";
import { tileName } from "./tile-icon.js";


// THE MENU SHOWER
// Shows the menu for whatever is at `target`, at a point, or beside the target
// itself when the keyboard asked.
export function showMenu(target, point) {
  const node = target.closest(".tile, .group-name") ?? target;
  const box = node.getBoundingClientRect();
  const at = point ?? { x: box.left + Math.min(box.width / 2, 60), y: Math.min(box.bottom, innerHeight) - Math.min(box.height / 2, 60) };
  const tile = target.closest(".tile")?.dataset.key;
  const group = target.closest(".group-header")?.closest(".group").dataset.key;
  const items = tile ? tileMenu(tile) : group ? groupMenu(group) : startMenu(target.closest(".group")?.dataset.key);
  openMenu(items, { ...at, owner: tile ? tileView(tile).hit : target.closest("button") });
}


// CONTEXT MENU HANDLER
// Handles a right-click or a touch hold on the start page.
export function onContextMenu(event) {
  if (event.target.closest("input")) return;
  event.preventDefault();
  const { target, clientX: x, clientY: y } = event;
  yieldToMenu(() => showMenu(target, { x, y }));
}


// TILE MENU LISTER
// Lists a tile's commands.
function tileMenu(key) {
  const { tile, group } = findTile(getLayout(), key);
  const { hit } = tileView(key);
  const link = hit.href ?? "";
  return [
    { label: t("resize"), items: SIZE_NAMES.map((name, size) => ({
      label: t("size_" + name), checked: tile.size === size,
      run: () => {
        edit((layout) => resizeTile(layout, key, size));
        focusTile(key);
      },
    })) },
    { label: t("customizeMenu"), run: () => customizeTile(key) },
    { label: t("unpin"), run: () => unpin(key) },
    { label: t("more"), items: [
      { label: t("openNewTab"), disabled: !link, run: () => openPage(link, true) },
      { label: t("copyLink"), disabled: !link, run: () => copyLink(link) },
      { label: t("moveNewGroup"), disabled: group.tiles.length < 2, run: () => {
        edit((layout) => moveTile(layout, key, null));
        focusTile(key);
      } },
    ] },
  ];
}


// LINK COPIER
// Copies a link and says so.
export async function copyLink(link) {
  await navigator.clipboard.writeText(link);
  toast(t("linkCopied"));
}


// TILE UNPINNER
// Removes a tile, offering to put it back.
function unpin(key) {
  const before = getLayout();
  const { tile, group } = findTile(before, key);
  const order = tileOrder();
  edit((layout) => removeTile(layout, key));
  const after = getLayout();
  focusTile(order[order.indexOf(key) + 1] ?? order.at(-2));
  toast(t("unpinned", tileName(tile)), [t("undo"), () => {
    edit((layout) => {
      // Only an untouched layout can go back to exactly what it was.
      if (getLayout() === after) layout.groups = structuredClone(before.groups);
      else addTile(layout, structuredClone(tile), group.key);
    });
    focusTile(key);
  }]);
}


// GROUP MENU LISTER
// Lists a group's commands.
function groupMenu(key) {
  const layout = getLayout();
  const shown = columnsShown(layout);
  const ways = layout.scroll === "vertical" ? ["up", "down", "left", "right"] : ["left", "right"];
  return [
    { label: t("rename"), run: () => renameGroup(key) },
    { label: t("moveGroup"), items: ways.map((way) => ({
      label: t("way_" + way),
      disabled: !shiftGroup(structuredClone(layout), key, way, shown),
      run: () => edit((next) => shiftGroup(next, key, way, shown)),
    })) },
    null,
    ...addItems(key),
  ];
}


// START MENU LISTER
// Lists the commands for the page, whose new tiles go in the group `key`.
export function startMenu(key) {
  return [{ label: t("customizeMenu"), run: customizeStart }, null, ...addItems(key)];
}


// ADD ITEM LISTER
// Lists the commands that add a tile to a group.
function addItems(key) {
  return [
    { label: t("addSiteMenu"), run: () => addSiteTile(key) },
    { label: t("addFeedMenu"), run: () => addFeedTile(key) },
    { label: t("addOther"), items: ["calendar", "weather", "clock", ...Object.keys(FEATURES)].map((kind) => ({
      label: t("kind_" + kind), run: () => addOtherTile(kind, key),
    })) },
  ];
}
