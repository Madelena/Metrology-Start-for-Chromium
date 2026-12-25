// =============================================================================
// CUSTOMIZE GROUP
// =============================================================================
// The dialog with every option of one group, above all what fills it.

import { listFolders } from "../live/browser.js";
import { askForFeature, askToRead, canRead, FEATURES } from "../live/permissions.js";
import { refreshKind } from "../live/scheduler.js";
import { iconKey } from "../live/sources.js";
import { setSource } from "../model/edit.js";
import { SIZE_NAMES, TILE_COUNTS, tileKind } from "../model/layout.js";
import { edit, getLayout, holdOtherTabs, setLayout } from "../state.js";
import { count, t } from "../text.js";
import { el } from "./dom.js";
import { button, dropdown, openCard, textBox } from "./settings-card.js";
import { groupName } from "./tile-icon.js";


// THE GROUP CUSTOMIZER
// Opens the dialog for a group.
export function customizeGroup(key) {
  const before = getLayout();
  const release = holdOtherTabs({ refill: true });
  // Ends the edit, keeping or undoing what it changed.
  const end = (keep) => {
    setLayout(keep ? getLayout() : before, { save: keep });
    release();
  };
  const find = (layout) => layout.groups.find((group) => group.key === key);
  // Changes the group and shows it at once.
  const alter = (change, refill = false) => {
    edit((layout) => change(find(layout)), { save: false });
    if (refill) card.refill();
  };
  const card = openCard({
    title: t("customizeGroup"),
    fill: (rows) => fillRows(rows, find(getLayout()), alter, () => card.dialog.isConnected && card.refill()),
    onSubmit: () => end(true),
    onCancel: () => end(false),
  });
}


// ROW FILLER
// Fills the dialog with the group's name and, for an automatic one, how it
// fills itself; `again` fills it once more.
function fillRows(rows, group, alter, again) {
  const kind = group.source.split(":", 1)[0];
  rows.row({ label: t("name"), control: textBox({
    value: group.name, placeholder: groupName({ ...group, name: "" }),
    commit: (text) => void alter((found) => (found.name = text.trim().slice(0, 200))),
  }) });
  // Turned off with nothing to keep, the group would vanish under the dialog.
  const bare = group.tiles.every((tile) => tileKind(tile) === "notice");
  rows.row({ label: t("fillWith"), note: kind ? t("fillWithNote") : "", control: dropdown(
    [...(bare ? [] : [["", t("onlyPinned")]]), ...Object.keys(FEATURES).map((name) => [name, t("kind_" + name)])], kind,
    async (value) => {
      // Asked first, as the browser only shows its prompt straight from a click.
      const allowed = value && askForFeature(value);
      alter((found) => setSource(found, value && value + ":"), true);
      if (!await allowed) return;
      refreshKind(value);
      again();
    }) });
  if (kind) fillingRows(rows, group, alter);
  iconRow(rows, group, again);
  if (kind && group.hidden.length) {
    rows.row({ label: t("removedTiles"), note: count("tilesRemoved", group.hidden.length),
      control: button(t("showAgain"), () => alter((found) => (found.hidden = []), true)) });
  }
}


// FILLING ROW ADDER
// Adds the options for the tiles that fill an automatic group.
function fillingRows(rows, group, alter) {
  if (group.source.startsWith("bookmarks:")) folderRow(rows, group, alter);
  rows.row({ label: t("mostTiles"), control: dropdown(
    TILE_COUNTS.map((n) => [n, n]), group.count, (n) => alter((found) => (found.count = Number(n)))) });
  rows.row({ label: t("tileSize"), control: dropdown(
    SIZE_NAMES.map((name, size) => [size, t("size_" + name)]), group.size, (size) => alter((found) => (found.size = Number(size)))) });
}


// ICON ROW ADDER
// Adds the button that asks to read the icons of the group's sites, as the
// browser only keeps small ones.
function iconRow(rows, group, again) {
  const urls = [...new Set(group.tiles.map(iconKey).filter(Boolean).map((key) => key.slice(5)))];
  if (!urls.length) return;
  const allow = button(t("allowAccess"), async () => await askToRead(urls) && again());
  rows.row({ label: t("siteIcons"), note: t("siteIconsNote"), control: allow });
  Promise.all(urls.map(canRead)).then((allowed) => {
    if (!allowed.every(Boolean)) return;
    allow.disabled = true;
    allow.textContent = t("allowed");
    // The row named the button by the text it had.
    allow.ariaLabel = `${t("allowed")}, ${t("siteIcons")}`;
  });
}


// FOLDER ROW ADDER
// Adds the choice of a bookmarks group's folder.
function folderRow(rows, group, alter) {
  const choice = dropdown([["", t("bookmarksBar")]], "", (id) => alter((found) => setSource(found, "bookmarks:" + id), true));
  rows.row({ label: t("folder"), control: choice });
  listFolders().then((folders) => {
    // The first folder is the bookmarks bar, which the group shows by default.
    choice.replaceChildren(...folders.map(({ id, path }, i) => {
      const value = i ? id : "";
      return el("option", { value, text: path.join(" / "), selected: "bookmarks:" + value === group.source });
    }));
  }, () => {});
}
