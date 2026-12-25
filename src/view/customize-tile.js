// =============================================================================
// CUSTOMIZE TILE
// =============================================================================
// The dialog with every option of one tile. Edits show at once, and Cancel puts
// the tile back.

import { askToRead } from "../live/permissions.js";
import { liveEntry, refresh, sourceStatus } from "../live/scheduler.js";
import { readSiteIcon } from "../live/site.js";
import { feedKey, liveKeys, ownKey } from "../live/sources.js";
import { findPlaces } from "../live/weather.js";
import { hexColor } from "../model/color.js";
import { findTile, pinTile, resizeTile } from "../model/edit.js";
import { newShade, newTile, SHADE_EFFECTS, SIZE_NAMES, tileKind, tileTarget } from "../model/layout.js";
import { calendarUrl, hostOf, webUrl } from "../model/links.js";
import { keepPicture } from "../model/store.js";
import { edit, getLayout, holdOtherTabs, setLayout } from "../state.js";
import { t } from "../text.js";
import { fillSite, siteOf, updateSiteColors } from "./add-tile.js";
import { el, toast } from "./dom.js";
import { button, checkbox, colors, dropdown, openCard, slider, textBox, toggle } from "./settings-card.js";
import { ownName } from "./tile-icon.js";
import { TileView } from "./tile.js";

const PREVIEW = { save: false };
const MAX_PICTURE = 4 * 1024 * 1024;

let open = null;


// PREVIEW REFRESHER
// Refreshes the preview when a live key it shows has new data.
export function refreshPreview(key) {
  if (open && liveKeys(open.view.tile).includes(key)) open.view.refresh();
}


// THE TILE CUSTOMIZER
// Opens the dialog for a tile.
export function customizeTile(key) {
  const before = getLayout();
  const release = holdOtherTabs();
  const view = new TileView(findTile(before, key).tile);
  // Ends the edit, keeping or undoing what it changed.
  const end = (keep) => {
    open = null;
    view.dispose();
    setLayout(keep ? getLayout() : before, { save: keep });
    release();
  };
  open = { key, view, card: null };
  open.card = openCard({
    title: t("customizeTile"),
    preview: (pane) => {
      pane.append(el("div", { class: "preview-tile", inert: true }, view.el));
      showPreview();
    },
    fill: fillRows,
    onSubmit: () => end(true),
    onCancel: () => end(false),
  });
}


// EDITED TILE GETTER
// Gets the tile being edited as it is now.
const current = () => findTile(getLayout(), open.key).tile;


// PREVIEW SHOWER
// Shows the tile as it is now in the preview.
function showPreview() {
  open.view.update(current(), getLayout().liveTileAnimation);
}


// TILE CHANGER
// Changes the tile with `change`, and rebuilds the rows when `refill` is set
// because the change decides which there are.
function alter(change, refill = false) {
  edit((layout) => {
    const { tile } = findTile(layout, open.key);
    pinTile(tile);
    change(tile, layout);
  }, PREVIEW);
  showPreview();
  if (refill) open.card.refill();
}


// OPTION SETTER
// Makes a function that sets one of the tile's options.
const set = (option, refill) => (value) => alter((tile) => (tile[option] = value), refill);


// THE ROW FILLER
// Fills the dialog with the rows this kind of tile has.
function fillRows(rows) {
  const tile = current();
  destinationRows(rows, tile);
  appearanceRows(rows, tile);
  contentRows(rows, tile);
}



// =============================================================================
// DESTINATION
// =============================================================================


// DESTINATION ROW ADDER
// Adds the rows that say what selecting the tile opens.
function destinationRows(rows, tile) {
  const kind = tileKind(tile);
  if (!["url", "rss", "calendar", "clock"].includes(kind)) return;
  rows.heading(t("destination"));
  if (kind === "url") {
    rows.row({ label: t("link"), below: true, control: textBox({ value: tileTarget(tile), commit: setSite }) });
  } else if (kind === "rss") {
    rows.row({ label: t("feedUrl"), below: true, control: textBox({ value: tileTarget(tile), commit: setFeed }) });
    rows.row({ label: t("opens"), control: dropdown(
      [["headline", t("opensHeadline")], ["site", t("opensSite")]], tile.opensSite ? "site" : "headline",
      (value) => alter((found) => (found.opensSite = value === "site"))) });
  } else {
    rows.row({ label: t("link"), note: t("linkNote"), below: true, control: textBox({
      value: tile.link,
      commit: (text) => {
        const url = webUrl(text);
        if (text.trim() && !url) return t("badUrl");
        set("link")(url);
        return "";
      },
    }) });
  }
}


// SITE SETTER
// Sets a website tile's link, then reads the new site's name and icon.
function setSite(text) {
  const url = webUrl(text);
  if (!url) return t("badUrl");
  readAfter(askToRead([url]));
  alter((tile) => Object.assign(tile, { id: "url:" + url, siteName: "", siteIcon: "", siteColor: "" }));
  return "";
}


// SITE READER
// Reads the tile's new site once the answer to `asked` is in.
async function readAfter(asked) {
  const { key } = open;
  await asked;
  // Read after OK, the details need saving by themselves.
  await fillSite(key, () => (open?.key === key ? PREVIEW : undefined));
  if (open?.key === key) showPreview();
}


// FEED SETTER
// Sets an RSS tile's feed.
function setFeed(text) {
  const url = webUrl(text);
  if (!url) return t("badUrl");
  readAfter(askToRead([url]));
  alter((tile) => Object.assign(tile, { id: "rss:" + url, siteName: "", siteIcon: "", siteColor: "" }), true);
  return "";
}



// =============================================================================
// APPEARANCE
// =============================================================================


// APPEARANCE ROW ADDER
// Adds the rows for the tile's name, icon, size, color and shade.
function appearanceRows(rows, tile) {
  const live = tile.live;
  rows.heading(t("appearance"));
  rows.row({ label: t("name"), note: t("nameNote"), control: textBox({
    value: tile.label, placeholder: ownName(tile), commit: (text) => void set("label")(text.trim().slice(0, 200)),
  }) });
  rows.row({ label: t("showName"), note: t("showNameNote"), control: toggle(tile.showName, set("showName")) });
  const { iconNote = tile.image && "customIcon" } = open;
  rows.row({ label: t("icon"), note: iconNote ? t(iconNote) : "", control: [
    button(t("changeIcon"), () => choosePicture(setIcon)),
    ["url", "rss"].includes(tileKind(tile)) && button(t("refresh"), refreshIcon, { disabled: iconNote === "readingIcon" }),
    tile.image && button(t("reset"), () => setIcon("")),
  ] });
  rows.row({ label: t("iconSize"), control: dropdown(
    [["default", t("iconDefault")], ["large", t("iconLarge")], ["fit", t("iconFit")]], tile.iconSize, set("iconSize")) });
  rows.row({ label: t("tileSize"), control: dropdown(
    SIZE_NAMES.map((name, size) => [size, t("size_" + name)]), tile.size,
    (size) => alter((_, layout) => resizeTile(layout, open.key, Number(size)), true)) });
  colorRows(rows, tile.color, t("tileColor"), t("automatic"), getLayout().accent, setColor,
    ["url", "rss"].includes(tileKind(tile)) ? [["site", t("websiteColor")]] : []);
  if (live && (tileKind(tile) === "rss" || tile.feeds.some((feed) => !feed.url.startsWith("ics:")))) shadeRows(rows, tile);
}


// ICON SETTER
// Sets the tile's custom icon, or takes it away for "".
function setIcon(address) {
  open.iconNote = undefined;
  set("image", true)(address);
}


// ICON REFRESHER
// Gets the site's icon from the site again and shows it in place of a custom
// one, keeping the icon there is when the site gives none.
async function refreshIcon() {
  const { key } = open;
  const site = siteOf(current());
  const asked = askToRead([site]);
  // Says how it is going under the row, while the dialog is still open.
  const say = (note) => {
    if (open?.key !== key) return;
    open.iconNote = note;
    open.card.refill();
  };
  say("readingIcon");
  await asked;
  const siteIcon = await readSiteIcon(site);
  const { tile } = findTile(getLayout(), key);
  if (siteIcon && tile && siteOf(tile) === site) {
    edit((layout) => Object.assign(findTile(layout, key).tile, { siteIcon, image: "" }), open?.key === key ? PREVIEW : undefined);
    if (open?.key === key) showPreview();
  }
  say(siteIcon ? "iconRefreshed" : "noSiteIcon");
}


// TILE COLOR SETTER
// Sets the tile's color, reading the site's own again for Website color.
async function setColor(value) {
  const { key } = open;
  const asked = value === "site" && askToRead([siteOf(current())]);
  set("color", true)(value);
  if (!asked) return;
  await asked;
  await updateSiteColors([findTile(getLayout(), key).tile].filter(Boolean), () => (open?.key === key ? PREVIEW : undefined));
  if (open?.key === key) showPreview();
}


// COLOR ROW ADDER
// Adds a color choice, with the palette under it while it is Custom; `more` are
// choices to put after the automatic one.
export function colorRows(rows, value, label, automatic, start, change, more = []) {
  const custom = Boolean(hexColor(value));
  rows.row({ label, control: dropdown(
    [["auto", automatic], ...more, ["accent", t("accentColor")], ["custom", t("custom")]], custom ? "custom" : value,
    (choice) => change(choice === "custom" ? start : choice)) });
  if (custom) rows.row({ label: t("customColor"), below: true, control: colors(value, change) });
}


// SHADE ROW ADDER
// Adds the tile shade choice and, inside it, each effect's switch and strength.
function shadeRows(rows, tile) {
  const { shade } = tile;
  rows.group({ key: "shade", label: t("tileShade"), note: t("tileShadeNote"), control: dropdown(
    [["auto", t("auto")], ["custom", t("custom")]], shade ? "custom" : "auto",
    (value) => {
      open.card.open[value === "custom" ? "add" : "delete"]("shade");
      set("shade", true)(value === "custom" ? newShade() : null);
    }) }, (inner) => {
    const shown = shade ?? newShade();
    for (const effect of SHADE_EFFECTS) {
      const on = shown.on.includes(effect);
      inner.row({ label: t("shade_" + effect), disabled: !shade, control: [
        slider(shown[effect], { disabled: !on }, (value) => alter((found) => (found.shade[effect] = value))),
        checkbox(on, (checked) => alter((found) => {
          found.shade.on = SHADE_EFFECTS.filter((e) => (e === effect ? checked : found.shade.on.includes(e)));
        }, true)),
      ] });
    }
  });
}


// PICTURE CHOOSER
// Lets someone choose a picture file and hands on its address once kept.
export function choosePicture(use, most = MAX_PICTURE) {
  const input = el("input", { type: "file", accept: "image/*", onchange: async () => {
    const [file] = input.files;
    if (!file?.type.startsWith("image/")) return;
    if (file.size > most) {
      toast(t("pictureTooBig", Math.round(most / 1024 / 1024)));
      return;
    }
    use(await keepPicture(file));
  } });
  input.click();
}



// =============================================================================
// LIVE TILE CONTENT
// =============================================================================


// CONTENT ROW ADDER
// Adds the rows for what the tile shows live.
function contentRows(rows, tile) {
  const kind = tileKind(tile);
  rows.heading(t("liveContent"));
  if (kind === "clock") {
    zoneRow(rows, tile);
    return;
  }
  rows.row({ label: t("showLive"), control: toggle(tile.live, set("live", true)) });
  if (!tile.live) return;
  if (kind === "weather") weatherRows(rows, tile);
  if (kind === "weather") return;
  rows.row({ label: t("iconBetween"), control: dropdown(
    [["auto", t("automatic")], ["always", t("always")], ["never", t("never")]], tile.iconFace, set("iconFace")) });
  if (kind === "rss") {
    rows.group({ key: "own", label: t("feedLook"), status: () => sourceStatus(ownKey(tile)), control: allowButton(ownKey(tile)) },
      (inner) => feedLookRows(inner, tile.feedLook, (option, value) => alter((found) => (found.feedLook[option] = value))));
  }
  tile.feeds.forEach((feed) => sourceRows(rows, feed));
  const calendar = () => rows.row({ label: t("addCalendar"), note: t("addCalendarNote"), below: true, control: addBox(t("calendarHint"), addCalendar) });
  const feed = () => rows.row({ label: t("addFeed"), note: t("addFeedNote"), below: true, control: addBox("https://", addFeed) });
  for (const add of kind === "calendar" ? [calendar, feed] : [feed, calendar]) add();
}


// SOURCE ROW ADDER
// Adds the group of rows for one added source.
function sourceRows(rows, { url }) {
  const calendar = url.startsWith("ics:");
  const key = feedKey(url);
  const feed = current().feeds.find((f) => f.url === url);
  // Finds the source again in the copy being edited.
  const alterFeed = (change, refill) => alter((tile) => change(tile.feeds.find((f) => f.url === url), tile), refill);
  // Only the host of a calendar link is ever shown, as the rest may be a secret.
  const label = calendar ? t("calendarOn", hostOf(url.slice(4))) : liveEntry(key).data?.title || hostOf(url);
  rows.group({ key, label, status: () => sourceStatus(key), control: [
    allowButton(key), toggle(feed.on, (on) => alterFeed((found) => (found.on = on))),
  ] }, (inner) => {
    if (!calendar) feedLookRows(inner, feed, (option, value) => alterFeed((found) => (found[option] = value)));
    inner.row({ label: t(calendar ? "kind_calendar" : "feed"), note: calendar ? "" : url, control: button(t("remove"),
      () => alterFeed((_, tile) => (tile.feeds = tile.feeds.filter((f) => f.url !== url)), true)) });
  });
}


// FEED LOOK ROW ADDER
// Adds the rows for how a feed's headlines show.
function feedLookRows(rows, look, change) {
  rows.row({ label: t("showPictures"), control: toggle(look.showPicture, (on) => change("showPicture", on)) });
  rows.row({ label: t("showDescriptions"), note: t("notOnSmall"), control: toggle(look.showDescription, (on) => change("showDescription", on)) });
  rows.row({ label: t("headlineLines"), note: t("headlineLinesNote"), control: dropdown(
    [[0, t("automatic")], ...[1, 2, 3, 4, 5, 6].map((n) => [n, n])], look.headlineLines, (n) => change("headlineLines", Number(n))) });
}


// ALLOW BUTTON MAKER
// Makes the button that asks to read a source's site, or null when it already
// may.
function allowButton(key) {
  if (liveEntry(key).reason !== "permission") return null;
  return button(t("allowAccess"), async () => {
    if (!await askToRead([key.slice(4)])) return;
    await refresh(key, true);
    open?.card.refill();
  });
}


// ADD BOX MAKER
// Makes a text box with an Add button, for a new source.
function addBox(placeholder, add) {
  const field = textBox({ placeholder, commit: (text) => (text.trim() ? add(text) : "") });
  field.append(button(t("add"), () => field.querySelector("input").check()));
  return field;
}


// FEED ADDER
// Adds an RSS feed to the tile, or returns why it can't.
function addFeed(text) {
  const url = webUrl(text);
  return url ? addSource(url, url) : t("badUrl");
}


// CALENDAR ADDER
// Adds a calendar to the tile, or returns why it can't.
function addCalendar(text) {
  const url = calendarUrl(text);
  return url ? addSource("ics:" + url, url) : t("badCalendar");
}


// SOURCE ADDER
// Asks to read a source's site and adds the source, unless the tile has it.
function addSource(id, url) {
  if (current().feeds.some((feed) => feed.url === id)) return t("alreadyAdded");
  const asked = askToRead([url]);
  alter((tile) => tile.feeds.push(newTile("clock:", { feeds: [{ url: id }] }).feeds[0]));
  asked.then(async () => {
    await refresh(feedKey(id), true);
    open?.card.refill();
  });
  // The box is replaced by an empty one only after it has finished with this.
  setTimeout(() => open?.card.refill());
  return "";
}


// WEATHER ROW ADDER
// Adds the place search and the units.
function weatherRows(rows, tile) {
  const list = el("div", { class: "places", role: "group", "aria-label": t("places") });
  const input = el("input", { type: "text", class: "text-box", value: tile.place, placeholder: t("placeHint"), autocomplete: "off" });
  // Lists the places that match, to choose from.
  const search = async () => {
    const name = input.value.trim();
    if (!name) return;
    list.replaceChildren(el("p", { class: "row-note", text: t("statusLoading") }));
    const places = await findPlaces(name, navigator.language.slice(0, 2)).catch(() => null);
    list.replaceChildren(...(places?.length ? places.map((place) => el("button", {
      type: "button",
      onclick: () => alter((found) => Object.assign(found, { id: "weather:" + place.id, place: place.name }), true),
    }, place.name, el("span", { text: place.region }))) : [el("p", { class: "row-note", text: t(places ? "noPlaces" : "statusNetwork") })]));
    list.querySelector("button")?.focus();
  };
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    // Enter would otherwise press OK.
    event.preventDefault();
    search();
  });
  rows.row({ label: t("place"), note: t("placeNote"), below: true, control: [
    el("span", { class: "text-field" }, input, button(t("find"), search)), list,
  ] });
  rows.row({ label: t("units"), control: dropdown(
    [["automatic", t("automatic")], ["celsius", "\u00b0C"], ["fahrenheit", "\u00b0F"]], tile.units, set("units")) });
  if (tileTarget(tile)) {
    rows.row({ label: t("weatherData"), status: () => sourceStatus(ownKey(tile)),
      control: el("a", { href: "https://open-meteo.com/", target: "_blank", rel: "noreferrer", text: "Open-Meteo" }) });
  }
}


// TIME ZONE ROW ADDER
// Adds the clock's time zone choice.
function zoneRow(rows, tile) {
  const zones = Intl.supportedValuesOf("timeZone").map((zone) => [zone, zone.replaceAll("_", " ")]);
  rows.row({ label: t("timeZone"), control: dropdown([["", t("localTime")], ...zones], tileTarget(tile),
    (zone) => alter((found) => (found.id = "clock:" + zone), true)) });
}
