// =============================================================================
// FACES
// =============================================================================
// Builds what a tile shows: its static face, and the live faces it flips
// through. Each face is { node, label, link }, with `article` for a headline's
// page, and `ask` when selecting it should first ask for a permission: a site's
// URL, or a feature's name.

import { busyDays, eventTime, firstWeekday, monthGrid, upcomingEvents } from "../live/calendar.js";
import { readClock } from "../live/clock.js";
import { liveEntry } from "../live/scheduler.js";
import { feedKey, ownKey } from "../live/sources.js";
import { comingHours, condition, degrees, skyOf, usesFahrenheit } from "../live/weather.js";
import { SIZE, tileKind, tileTarget } from "../model/layout.js";
import { t } from "../text.js";
import { el } from "./dom.js";
import { icon } from "./icons.js";
import { tileIcon, tileName } from "./tile-icon.js";

// Lines a headline may take on each tile size.
const HEADLINE_ROOM = [3, 3, 3, 6];

// What a notice tile says for each reason fillGroup gives in src/model/edit.js.
const NOTICES = { allow: "selectToShow", gone: "folderGone", empty: "nothingHere" };

const AUTO_SHADE = { on: ["darken"], darken: 45 };


// FACE MAKER
// Makes a face from its content, with the tile's name, and its small icon when
// `logo` is set, along the bottom.
function face(tile, kind, content, { logo = false, label = "", link = "" } = {}) {
  const node = el("div", { class: `face ${kind}` }, content);
  const name = tile.showName ? el("span", { class: "name", text: tileName(tile) }) : null;
  if (tile.size !== SIZE.small && (name || logo)) {
    node.append(el("div", { class: "branding" }, name, logo && tileIcon(tile)));
  }
  return { node, label, link };
}


// PICTURE LAYER MAKER
// Makes a picture that covers a face, under the shade the tile asks for, or
// `auto` while that is Auto; the face stays plain if the picture fails.
function pictureLayer(tile, src, auto) {
  const shade = tile.shade ?? auto;
  const strength = (effect) => (shade.on.includes(effect) ? shade[effect] : 0);
  const layer = el("div", {
    class: "picture",
    style: {
      "--blur": strength("blur") / 50,
      "--shade-accent": `${strength("accent")}%`,
      "--shade-darken": strength("darken") / 100,
      // 50 ends at half black, as Metrology Start's gallery does.
      "--shade-gradient": strength("gradient") / 100,
    },
  });
  layer.append(el("img", {
    src, alt: "", draggable: false, decoding: "async",
    onload: () => layer.parentElement?.classList.add("pictured"),
    onerror: () => layer.remove(),
  }), el("div", { class: "shade" }));
  return layer;
}


// STATIC FACE MAKER
// Makes the face with a tile's icon and name.
function staticFace(tile, note = "", ask = "") {
  const made = face(tile, "static", tileIcon(tile), { label: note });
  made.ask = ask;
  made.node.dataset.icon = tile.iconSize;
  if (note && tile.size !== SIZE.small) made.node.append(el("p", { class: "note", text: note }));
  return made;
}


// NOTICE FACE MAKER
// Makes the face that says why an automatic group has no tiles.
function noticeFace(tile) {
  const text = t(NOTICES[tileTarget(tile)]);
  return { node: el("div", { class: "face notice" }, el("p", { text })), label: text };
}


// THE FACE LISTER
// Lists a tile's faces in the order they flip.
export function tileFaces(tile) {
  if (tileKind(tile) === "notice") return [noticeFace(tile)];
  const own = tile.live || tileKind(tile) === "clock" ? OWN_FACES[tileKind(tile)]?.(tile) ?? [] : [];
  const added = tile.live ? addedFaces(tile) : [];
  const faces = [...own, ...added];
  // The icon follows sources that were added, to say whose tile it is.
  const withIcon = { always: true, never: false, auto: added.length > 0 }[tile.iconFace];
  if (!faces.length || withIcon) faces.push(staticFace(tile));
  return faces;
}

// What each kind of tile shows by itself.
const OWN_FACES = {
  rss: (tile) => feedFaces(tile, ownKey(tile), tile.feedLook),
  calendar: calendarFaces,
  weather: weatherFaces,
  clock: clockFaces,
};


// ADDED FACE LISTER
// Lists the faces of the sources added to a tile: each feed's headlines, then
// the calendars' next events together.
function addedFaces(tile) {
  const on = tile.feeds.filter((feed) => feed.on);
  const faces = on.filter((feed) => !feed.url.startsWith("ics:"))
    .flatMap((feed) => feedFaces(tile, feedKey(feed.url), feed));
  if (tileKind(tile) !== "calendar") faces.push(...eventFaces(tile));
  return faces;
}



// =============================================================================
// FEEDS
// =============================================================================


// FEED FACE LISTER
// Lists a face for each headline of a feed, drawn as `look` says.
function feedFaces(tile, key, look) {
  const { data, reason } = liveEntry(key);
  if (!data && reason === "permission") return [staticFace(tile, t("selectToAllow"), key.slice(4))];
  return (data?.items ?? []).filter((item) => item.title || item.description || item.image)
    .map((item) => headlineFace(tile, item, look));
}


// HEADLINE FACE MAKER
// Makes one headline's face, whose link is its page unless the tile opens its
// site.
function headlineFace(tile, item, look) {
  const small = tile.size === SIZE.small;
  const room = HEADLINE_ROOM[tile.size];
  const described = !small && item.description && (look.showDescription || !item.title);
  const lines = described && look.headlineLines ? Math.min(look.headlineLines, room) : room;
  const picture = item.image && (look.showPicture || small);
  const made = face(tile, "headline", [
    picture && pictureLayer(tile, item.image, AUTO_SHADE),
    el("div", { class: "text" },
      item.title && el("h3", { text: item.title, style: { "--lines": lines } }),
      described && el("p", { text: item.description })),
  ], { logo: true, label: item.title || item.description, link: tile.opensSite ? "" : item.link });
  made.article = item.link;
  return made;
}



// =============================================================================
// CALENDAR
// =============================================================================


// EVENT COLLECTOR
// Collects the events of every calendar switched on for a tile.
function tileEvents(tile) {
  return tile.feeds.filter((feed) => feed.on && feed.url.startsWith("ics:"))
    .flatMap((feed) => liveEntry(feed.url).data?.events ?? []);
}


// EVENT LIST MAKER
// Makes the title and time of each event, with its place where that fits.
function eventList(events, now) {
  return events.map((event) => el("div", { class: "event" },
    el("h3", { text: event.title || t("untitledEvent"), style: { "--lines": 1 } }),
    el("p", { text: [eventTime(event, now), event.location].filter(Boolean).join(", ") })));
}


// EVENT FACE LISTER
// Lists the one face with a tile's next events: 3 on Large, else 1.
function eventFaces(tile) {
  const now = Date.now() / 1000;
  const events = upcomingEvents(tileEvents(tile), now, tile.size === SIZE.large ? 3 : 1);
  if (!events.length || tile.size === SIZE.small) return [];
  const label = events.map((e) => `${e.title}, ${eventTime(e, now)}`).join(". ");
  return [face(tile, "events", el("div", { class: "text" }, eventList(events, now)), { logo: true, label })];
}


// CALENDAR FACE LISTER
// Lists a calendar tile's faces: the date, which flips to the next event, or on
// Large the month and the next events together.
function calendarFaces(tile) {
  const today = new Date();
  const date = (options) => today.toLocaleDateString(undefined, options);
  const label = date({ weekday: "long", month: "long", day: "numeric" });
  const day = el("span", { class: "big", text: today.getDate() });
  if (tile.size === SIZE.small) return [face(tile, "date", day, { label })];
  if (tile.size === SIZE.large) return [monthFace(tile, today, label)];
  const weekday = el("span", { class: "weekday", text: date({ weekday: "long" }) });
  const month = el("span", { class: "month", text: date({ month: "long" }) });
  return [face(tile, "date", [day, el("div", {}, weekday, month)], { label }), ...eventFaces(tile)];
}


// MONTH FACE MAKER
// Makes a Large calendar: the month with a dot on days that have events, over
// the next 3 events or, without a calendar, today's date.
function monthFace(tile, today, label) {
  const now = today / 1000;
  const events = tileEvents(tile);
  const first = firstWeekday();
  const busy = busyDays(events, today);
  // 1 March 2026 is a Sunday, so this names each weekday from the first.
  const names = Array.from({ length: 7 }, (_, i) =>
    new Date(2026, 2, 1 + first + i).toLocaleDateString(undefined, { weekday: "narrow" }));
  const grid = el("div", { class: "month-grid" },
    names.map((text) => el("b", { text })),
    monthGrid(today, first).flat().map((day) => el("span", {
      text: day ?? "", class: [day === today.getDate() && "today", busy.has(day) && "busy"].filter(Boolean).join(" "),
    })));
  const next = upcomingEvents(events, now, 3);
  const month = today.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  // Three events only fit as one line each, with just the time they start.
  const starts = (e) => eventTime(e.allDay || e.start < now ? e : { ...e, end: e.start }, now);
  const list = next.length
    ? next.map((e) => el("div", { class: "event" }, el("b", { text: e.title || t("untitledEvent") }), el("span", { class: "quiet", text: starts(e) })))
    : tile.feeds.length ? el("p", { text: t("nothingComing") }) : el("p", { text: label });
  const said = [label, ...next.map((e) => `${e.title}, ${eventTime(e, now)}`)].join(". ");
  return face(tile, "month", [el("h3", { text: month }), grid, el("div", { class: "text" }, list)], { label: said });
}



// =============================================================================
// WEATHER
// =============================================================================


// WEATHER FACE LISTER
// Lists a weather tile's faces, laid out as Microsoft's Weather tile is: the
// weather now, which flips to the next hours and, on Wide, the next days; Large
// has the days under the weather now, and flips them to the hours.
function weatherFaces(tile) {
  if (!tileTarget(tile)) return [staticFace(tile, t("choosePlace"))];
  const { data } = liveEntry(ownKey(tile));
  if (!data) return [];
  const { isDay } = data.now;
  const now = condition(data.now.code, isDay);
  const show = (celsius) => degrees(celsius, usesFahrenheit(tile.units));
  const [today] = data.days;
  const high = show(today.max), low = show(today.min);
  const label = `${show(data.now.temp)}, ${t(now.text)}, ${t("highLow", high, low)}`;
  const big = el("span", { class: "big", text: show(data.now.temp) });
  // Makes one face, under the sky there is now.
  const make = (...parts) => {
    const made = face(tile, "weather", parts, { label });
    made.node.dataset.sky = skyOf(now.icon, isDay);
    return made;
  };
  if (tile.size === SIZE.small) return [make(icon(now.icon), big)];
  // Makes the weather now, new for each face as a node can only be in one.
  const current = () => [
    el("div", { class: "condition", text: t(now.text) }),
    el("div", { class: "now" }, big.cloneNode(true), el("div", { class: "range" }, el("span", { text: high }), el("span", { class: "quiet", text: low }))),
  ];
  const hours = hourColumns(data, show, tile.size === SIZE.medium ? 3 : 5);
  const days = tile.size !== SIZE.medium && dayColumns(data, show);
  if (tile.size === SIZE.large) return [make(current(), days), make(current(), hours)];
  return [make(current()), make(hours), days && make(days)].filter(Boolean);
}


// HOUR SHORTENER
// Shortens "10 AM" to "10a", as Microsoft's Weather tile does.
const shortHour = (text) => text.replace(/\s*([AP])M$/, (_, half) => half.toLowerCase());


// HOUR COLUMN MAKER
// Makes a column for each of the next `n` hours, in the place's own time.
function hourColumns(data, show, n) {
  return el("div", { class: "forecast" }, comingHours(data, Date.now() / 1000, n).map((hour) => el("div", {},
    el("span", { text: shortHour(placeTime(hour.time, data.offset, { hour: "numeric" })) }),
    icon(condition(hour.code, hour.isDay).icon),
    el("span", { text: show(hour.temp) }))));
}


// DAY COLUMN MAKER
// Makes a column for each of 5 days from today, with its high over its low.
function dayColumns(data, show) {
  return el("div", { class: "forecast" }, data.days.slice(0, 5).map((day) => el("div", {},
    el("span", { text: placeTime(day.time, data.offset, { weekday: "short" }) }),
    icon(condition(day.code).icon),
    el("span", { text: show(day.max) }),
    el("span", { class: "quiet", text: show(day.min) }))));
}


// PLACE TIME WRITER
// Writes a Unix time on the clock of a place `offset` seconds from UTC.
function placeTime(unix, offset, options) {
  return new Date((unix + offset) * 1000).toLocaleString(undefined, { ...options, timeZone: "UTC" });
}



// =============================================================================
// CLOCK
// =============================================================================


// CLOCK FACE LISTER
// Lists a clock tile's face, for local time or another zone.
function clockFaces(tile) {
  const { time, period, date, weekday, difference } = readClock(tileTarget(tile));
  const wide = tile.size >= SIZE.wide;
  const day = wide ? date : weekday;
  // Only Large has room for the day and the difference on lines of their own.
  const lines = tile.size === SIZE.large ? [day, difference] : [difference && wide ? `${weekday} \u00b7 ${difference}` : difference || day];
  return [face(tile, "clock", [
    el("span", { class: "big" }, time, period && tile.size !== SIZE.small && el("small", { text: period })),
    tile.size !== SIZE.small && lines.filter(Boolean).map((text) => el("span", { class: "quiet", text })),
  ], { label: [time, period, day, difference].filter(Boolean).join(" ") })];
}
