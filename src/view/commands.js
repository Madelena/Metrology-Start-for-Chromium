// =============================================================================
// COMMANDS
// =============================================================================
// The menus for tiles, groups and the space around them.

import { openPage } from "../live/browser.js";
import { FEATURES } from "../live/permissions.js";
import { addTile, findTile, moveTile, pinTile, removeGroup, removeTile, resizeTile, shiftGroup } from "../model/edit.js";
import { SIZE_NAMES, tileKind } from "../model/layout.js";
import { edit, getLayout } from "../state.js";
import { t } from "../text.js";
import { addAutoGroup, addFeedTile, addSiteTile, addWidget } from "./add-tile.js";
import { customizeGroup } from "./customize-group.js";
import { customizeStart } from "./customize-start.js";
import { customizeTile } from "./customize-tile.js";
import { toast } from "./dom.js";
import { yieldToMenu } from "./drag.js";
import { renameGroup } from "./group-name.js";
import { openMenu } from "./menu.js";
import { columnsShown, focusTile, tileOrder, tileView } from "./surface.js";
import { groupName, tileName } from "./tile-icon.js";
import { tileLink } from "./tile.js";
import { launchTile } from "./transitions.js";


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
  if (tileKind(tile) === "notice") return groupMenu(group.key);
  const { hit } = tileView(key);
  const link = hit.href ?? "";
  return [
    ...openItems(tile),
    { label: t("resize"), glyph: "resize", items: SIZE_NAMES.map((name, size) => ({
      label: t("size_" + name), glyph: name, checked: tile.size === size,
      run: () => {
        edit((layout) => resizeTile(layout, key, size));
        focusTile(key);
      },
    })) },
    { label: t("customizeMenu"), glyph: "customize", run: () => customizeTile(key) },
    ...(tile.auto ? [{ label: t("pinToGroup"), glyph: "pin", run: () => {
      edit((layout) => pinTile(findTile(layout, key).tile));
      focusTile(key);
    } }] : []),
    { label: t(tile.auto ? "removeFromGroup" : "unpin"), glyph: tile.auto ? "remove" : "unpin", run: () => unpin(key) },
    { label: t("more"), glyph: "more", items: [
      { label: t("openNewTab"), glyph: "newTab", disabled: !link, run: () => openPage(link, true) },
      { label: t("copyLink"), glyph: "link", disabled: !link, run: () => copyLink(link) },
      { label: t("moveNewGroup"), glyph: "newGroup", disabled: group.tiles.length < 2, run: () => {
        edit((layout) => moveTile(layout, key, null));
        focusTile(key);
      } },
    ] },
  ];
}


// OPEN ITEM LISTER
// Lists the commands that open the article a feed's tile is showing, or its
// site; none for a tile without a feed.
function openItems(tile) {
  if (tileKind(tile) !== "rss" && !tile.feeds.some((feed) => feed.on && !feed.url.startsWith("ics:"))) return [];
  const view = tileView(tile.key);
  // Read now, as the tile may turn to another headline behind the menu.
  const { article } = view.shown, site = tileLink(tile, {});
  return [
    { label: t("openArticle"), glyph: "article", disabled: !article, run: () => launchTile(view, () => openPage(article)) },
    { label: t("openSite"), glyph: "site", disabled: !site, run: () => launchTile(view, () => openPage(site)) },
    null,
  ];
}


// LINK COPIER
// Copies a link and says so.
export async function copyLink(link) {
  await navigator.clipboard.writeText(link);
  toast(t("linkCopied"));
}


// TILE UNPINNER
// Removes a tile, from an automatic group for good, offering to put it back.
function unpin(key) {
  const before = getLayout();
  const { tile, group } = findTile(before, key);
  const order = tileOrder();
  edit((layout) => removeTile(layout, key));
  const after = getLayout();
  focusTile(order[order.indexOf(key) + 1] ?? order.at(-2));
  toast(t(tile.auto ? "removed" : "unpinned", tileName(tile)), [t("undo"), () => {
    edit((layout) => {
      // Only an untouched layout can go back to exactly what it was.
      if (getLayout() === after) {
        layout.groups = structuredClone(before.groups);
        return;
      }
      const home = layout.groups.find((other) => other.key === group.key);
      if (home) home.hidden = [...group.hidden];
      if (!tile.auto) addTile(layout, structuredClone(tile), group.key);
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
  const group = layout.groups.find((found) => found.key === key);
  return [
    { label: t("customizeMenu"), glyph: "customize", run: () => customizeGroup(key) },
    { label: t("rename"), glyph: "rename", run: () => renameGroup(key) },
    { label: t("moveGroup"), glyph: "move", items: ways.map((way) => ({
      label: t("way_" + way), glyph: way,
      disabled: !shiftGroup(structuredClone(layout), key, way, shown),
      run: () => edit((next) => shiftGroup(next, key, way, shown)),
    })) },
    ...(group.source ? [{ label: t("removeGroup"), glyph: "delete", run: () => dropGroup(group) }] : []),
    null,
    ...addItems(key),
  ];
}


// GROUP DROPPER
// Removes a group, offering to put it back.
function dropGroup(group) {
  edit((layout) => removeGroup(layout, group.key));
  focusTile(tileOrder()[0]);
  toast(t("removed", groupName(group)), [t("undo"), () => edit((layout) => layout.groups.push(structuredClone(group)))]);
}


// START MENU LISTER
// Lists the commands for the page, whose new tiles go in the group `key`.
export function startMenu(key) {
  return [{ label: t("customizeMenu"), glyph: "customize", run: customizeStart }, null, ...addItems(key)];
}


// ADD ITEM LISTER
// Lists the commands that add a tile to a group, or a group after it.
function addItems(key) {
  return [
    { label: t("addSiteMenu"), glyph: "site", run: () => addSiteTile(key) },
    { label: t("addFeedMenu"), glyph: "article", run: () => addFeedTile(key) },
    { label: t("addWidget"), glyph: "widget", items: ["calendar", "weather", "clock"].map((kind) => ({
      label: t("kind_" + kind), glyph: kind, run: () => addWidget(kind, key),
    })) },
    { label: t("addAuto"), glyph: "auto", items: Object.keys(FEATURES).map((kind) => ({
      label: t("kind_" + kind), glyph: kind, run: () => addAutoGroup(kind, key),
    })) },
  ];
}
