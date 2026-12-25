// =============================================================================
// CUSTOMIZE METROLOGY START
// =============================================================================
// The dialog for the look of the whole page, and for backups.

import { askToRead } from "../live/permissions.js";
import { readBackup, sitesToRead, writeBackup } from "../model/backup.js";
import { setCells } from "../model/edit.js";
import { firstLayout } from "../model/layout.js";
import { keepPicture, pictureBlob } from "../model/store.js";
import { edit, getLayout, holdOtherTabs, setLayout } from "../state.js";
import { count, t } from "../text.js";
import { refreshSiteColors } from "./add-tile.js";
import { choosePicture, colorRows } from "./customize-tile.js";
import { el, toast } from "./dom.js";
import { button, checkbox, colors, dropdown, openCard, toggle } from "./settings-card.js";

const MAX_BACKGROUND = 20 * 1024 * 1024;


// THE START CUSTOMIZER
// Opens the dialog.
export function customizeStart() {
  const before = getLayout();
  const release = holdOtherTabs();
  let calendars = false;
  // Ends the edit, keeping or undoing what it changed.
  const end = (keep) => {
    setLayout(keep ? getLayout() : before, { save: keep });
    release();
  };
  // Makes a function that sets an option, rebuilding the rows that go by it.
  const set = (option, refill = false) => (value) => {
    edit((layout) => (layout[option] = value), { save: false });
    if (refill) card.refill();
  };
  // Closes this dialog, keeping what it changed, before another one opens.
  const leave = (next) => () => {
    end(true);
    card.close();
    next();
  };

  const card = openCard({
    title: t("customizeStart"),
    onSubmit: () => end(true),
    onCancel: () => end(false),
    fill: (rows) => {
      const layout = getLayout();
      lookRows(rows, layout, set, leave);
      tileRows(rows, layout, set);
      rows.heading(t("backup"));
      rows.row({ label: t("export"), note: t("exportNote"), control: button(t("exportButton"), () => exportLayout(calendars)) });
      rows.row({ label: t("includeCalendars"), note: t("includeCalendarsNote"), control: checkbox(calendars, (on) => (calendars = on)) });
      rows.row({ label: t("import"), note: t("importNote"), control: button(t("importButton"), leave(importLayout)) });
      rows.row({ label: t("resetStart"), note: t("resetStartNote"), control: button(t("resetButton"), leave(resetLayout)) });
      rows.heading(t("about"));
      rows.row({ label: t("appName") + " " + chrome.runtime.getManifest().version, note: t("credits") });
    },
  });
}


// LOOK ROW ADDER
// Adds the rows for the tile style, theme, colors and background.
function lookRows(rows, layout, set, leave) {
  const fluent = layout.tileStyle === "fluent";
  rows.heading(t("appearance"));
  rows.row({ label: t("tileStyle"), control: dropdown(
    [["metro", "Metro"], ["fluent", "Fluent"]], layout.tileStyle, set("tileStyle", true)) });
  if (fluent) {
    rows.row({ label: t("tileBackplate"), note: t("tileBackplateNote"), control: toggle(layout.tileBackplate, set("tileBackplate")) });
    if (layout.background === "picture") {
      rows.row({ label: t("tileBlur"), note: t("tileBlurNote"), control: toggle(layout.tileBlur, set("tileBlur")) });
    }
  }
  rows.row({ label: t("iconStyle"), control: dropdown(
    [["color", t("iconColor")], ["glass", t("glass")]], layout.iconStyle, set("iconStyle")) });
  rows.row({ label: t("siteColors"), note: t("siteColorsNote"), control: toggle(layout.siteColors, set("siteColors")) });
  rows.row({ label: t("updateColors"), note: t("updateColorsNote"), control: button(t("update"), leave(refreshSiteColors)) });
  rows.row({ label: t("theme"), control: dropdown(
    [["automatic", t("automatic")], ["light", t("light")], ["dark", t("dark")]], layout.theme, set("theme")) });
  rows.row({ label: t("accentColor"), below: true, control: colors(layout.accent, set("accent", true)) });
  rows.row({ label: t("background"), control: dropdown(
    [["flat", t("flatColor")], ["picture", t("picture")], ["acrylic", t("acrylic")]], layout.background, set("background", true)) });
  if (layout.background === "flat") {
    colorRows(rows, layout.backgroundColor, t("backgroundColor"), t("matchTheme"), layout.accent, set("backgroundColor", true));
    return;
  }
  rows.row({ label: t("backgroundPicture"), note: layout.backgroundPicture ? "" : t("noPicture"), control: [
    button(t("choosePicture"), () => choosePicture(set("backgroundPicture", true), MAX_BACKGROUND)),
    layout.backgroundPicture && button(t("remove"), () => set("backgroundPicture", true)("")),
  ] });
  if (layout.background === "picture") {
    rows.row({ label: t("backgroundShade"), note: t("backgroundShadeNote"), control: toggle(layout.backgroundShade, set("backgroundShade")) });
  }
}


// TILE ROW ADDER
// Adds the rows for how the tiles are laid out and move.
function tileRows(rows, layout, set) {
  const vertical = layout.scroll === "vertical";
  rows.heading(t("tiles"));
  rows.row({ label: t("scrollDirection"), note: t("scrollDirectionNote"), control: dropdown(
    [["horizontal", t("horizontal")], ["vertical", t("vertical")]], layout.scroll, set("scroll", true)) });
  rows.row({ label: t("groupColumns"), note: t(vertical ? "groupColumnsNote" : "onlyVertical"), disabled: !vertical,
    control: dropdown([1, 2, 3, 4, 5, 6].map((n) => [n, n]), layout.columns, (n) => set("columns")(Number(n))) });
  rows.row({ label: t("tilesPerGroup"), note: vertical ? "" : t("onlyVertical"), disabled: !vertical, control: dropdown(
    [[6, t("mediumTiles", 3)], [8, t("mediumTiles", 4)]], layout.cells,
    (cells) => edit((next) => setCells(next, Number(cells)), { save: false })) });
  rows.row({ label: t("liveTileAnimation"), control: dropdown(
    [["slide", t("slide")], ["flip", t("flip")]], layout.liveTileAnimation, set("liveTileAnimation")) });
}



// =============================================================================
// BACKUP
// =============================================================================


// DATA URL READER
// Reads a kept picture as a data URL, "" when it is gone.
async function readPicture(address) {
  const blob = await pictureBlob(address);
  if (!blob) return "";
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}


// LAYOUT EXPORTER
// Saves a backup as a file.
async function exportLayout(calendars) {
  const backup = await writeBackup(getLayout(), readPicture, { calendars });
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
  const day = new Date().toLocaleDateString("sv");
  el("a", { href: url, download: `metrology-start-${day}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}


// LAYOUT IMPORTER
// Lets someone choose a backup, says what is in it, and replaces the layout.
function importLayout() {
  const input = el("input", { type: "file", accept: ".json,application/json", onchange: async () => {
    const found = readBackup(await input.files[0].text());
    if (!found) {
      toast(t("badBackup"));
      return;
    }
    const tiles = found.layout.groups.reduce((sum, group) => sum + group.tiles.length, 0);
    const sites = sitesToRead(found.layout);
    openCard({
      title: t("importTitle"),
      submit: t("importSubmit"),
      fill: (rows) => rows.row({
        label: count("importTiles", tiles),
        note: [found.skipped && count("importSkipped", found.skipped), sites.length && t("importSites"), t("importReplaces")].filter(Boolean).join(". "),
      }),
      onSubmit: async () => {
        // Asks first, as the browser only shows its prompt straight from a click.
        await askToRead(sites);
        for (const [address, data] of Object.entries(found.images)) {
          await keepPicture(await (await fetch(data)).blob(), address.slice(6));
        }
        replaceLayout(found.layout);
      },
    });
  } });
  input.click();
}


// LAYOUT RESETTER
// Asks, then goes back to the layout of a new install.
function resetLayout() {
  openCard({
    title: t("resetTitle"),
    submit: t("resetSubmit"),
    fill: (rows) => rows.row({ label: t("resetWarning"), note: t("resetWarningNote") }),
    onSubmit: () => replaceLayout(firstLayout([t("firstGroupGlance"), t("firstGroupBrowser")])),
  });
}


// LAYOUT REPLACER
// Replaces the whole layout, offering to undo it.
function replaceLayout(layout) {
  const before = getLayout();
  setLayout(layout);
  edit(() => {});
  toast(t("layoutReplaced"), [t("undo"), () => setLayout(before)]);
}
