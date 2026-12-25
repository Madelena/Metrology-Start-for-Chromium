// =============================================================================
// FACES
// =============================================================================
// Builds what a tile shows: its static face, and the live faces it flips
// through. Each face is { node, label, link }, and `ask` when selecting it should
// first ask for a permission: a site's URL, or a feature's name.

import { canOpen, faviconUrl, openPage } from "../live/browser.js";
import { busyDays, eventTime, firstWeekday, monthGrid, upcomingEvents } from "../live/calendar.js";
import { readClock } from "../live/clock.js";
import { liveEntry } from "../live/scheduler.js";
import { feedKey, ownKey } from "../live/sources.js";
import { comingHours, condition, degrees, usesFahrenheit } from "../live/weather.js";
import { SIZE, tileKind, tileTarget } from "../model/layout.js";
import { t } from "../text.js";
import { el } from "./dom.js";
import { icon } from "./icons.js";
import { tileIcon, tileName } from "./tile-icon.js";

// Lines a headline may take on each tile size.
const HEADLINE_ROOM = [3, 3, 3, 6];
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
export function staticFace(tile, note = "", ask = "") {
  const made = face(tile, "static", tileIcon(tile), { label: note });
  made.ask = ask;
  made.node.dataset.icon = tile.iconSize;
  if (note && tile.size !== SIZE.small) made.node.append(el("p", { class: "note", text: note }));
  return made;
}


// THE FACE LISTER
// Lists a tile's faces in the order they flip.
export function tileFaces(tile) {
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
  bookmarks: listFaces,
  topsites: listFaces,
  recent: listFaces,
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
// Makes one headline's face, whose link is its page.
function headlineFace(tile, item, look) {
  const small = tile.size === SIZE.small;
  const room = HEADLINE_ROOM[tile.size];
  const described = !small && item.description && (look.showDescription || !item.title);
  const lines = described && look.headlineLines ? Math.min(look.headlineLines, room) : room;
  const picture = item.image && (look.showPicture || small);
  return face(tile, "headline", [
    picture && pictureLayer(tile, item.image, AUTO_SHADE),
    el("div", { class: "text" },
      item.title && el("h3", { text: item.title, style: { "--lines": lines } }),
      described && el("p", { text: item.description })),
  ], { logo: true, label: item.title || item.description, link: tile.opensSite ? "" : item.link });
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
// Lists a weather tile's face, which shows more the larger the tile is.
function weatherFaces(tile) {
  if (!tileTarget(tile)) return [staticFace(tile, t("choosePlace"))];
  const { data } = liveEntry(ownKey(tile));
  if (!data) return [];
  const fahrenheit = usesFahrenheit(tile.units);
  const now = condition(data.now.code, data.now.isDay);
  const temp = degrees(data.now.temp, fahrenheit);
  const today = data.days[0];
  const range = `${degrees(today.max, fahrenheit)} / ${degrees(today.min, fahrenheit)}`;
  const label = `${temp}, ${t(now.text)}, ${range}`;
  const current = [
    icon(now.icon),
    el("span", { class: "big", text: temp }),
    tile.size !== SIZE.small && el("div", { class: "now" },
      el("span", { text: t(now.text) }), el("span", { class: "quiet", text: range })),
  ];
  const parts = [el("div", { class: "current" }, current)];
  if (tile.size >= SIZE.wide) parts.push(hourStrip(data, fahrenheit));
  if (tile.size === SIZE.large) parts.push(dayList(data, fahrenheit));
  return [face(tile, "weather", parts, { label })];
}


// HOUR STRIP MAKER
// Makes the row of the next 5 times, 2 hours apart, in the place's own time.
function hourStrip(data, fahrenheit) {
  return el("div", { class: "hours" }, comingHours(data, Date.now() / 1000, 5, 2).map((hour) =>
    el("div", {},
      el("span", { class: "quiet", text: placeTime(hour.time, data.offset, { hour: "numeric" }) }),
      icon(condition(hour.code, hour.isDay).icon),
      el("span", { text: degrees(hour.temp, fahrenheit) }))));
}


// DAY LIST MAKER
// Makes the rows of the next 5 days.
function dayList(data, fahrenheit) {
  return el("div", { class: "days" }, data.days.slice(1, 6).map((day) =>
    el("div", {},
      el("span", { text: placeTime(day.time, data.offset, { weekday: "short" }) }),
      icon(condition(day.code).icon),
      el("span", { class: "quiet", text: day.rain ? `${day.rain}%` : "" }),
      el("span", { text: degrees(day.max, fahrenheit) }),
      el("span", { class: "quiet", text: degrees(day.min, fahrenheit) }))));
}


// PLACE TIME WRITER
// Writes a Unix time on the clock of a place `offset` seconds from UTC.
function placeTime(unix, offset, options) {
  return new Date((unix + offset) * 1000).toLocaleString(undefined, { ...options, timeZone: "UTC" });
}



// =============================================================================
// CLOCK AND LISTS
// =============================================================================


// CLOCK FACE LISTER
// Lists a clock tile's face, for local time or another zone.
function clockFaces(tile) {
  const { time, period, date, weekday, difference } = readClock(tileTarget(tile));
  const wide = tile.size >= SIZE.wide;
  const day = wide ? date : weekday;
  // Only Large has room for the day and the difference on lines of their own.
  const lines = tile.size === SIZE.large ? [day, difference] : [difference && wide ? `${weekday}, ${difference}` : difference || day];
  return [face(tile, "clock", [
    el("span", { class: "big" }, time, period && tile.size !== SIZE.small && el("small", { text: period })),
    tile.size !== SIZE.small && lines.filter(Boolean).map((text) => el("span", { class: "quiet", text })),
  ], { label: [time, period, day, difference].filter(Boolean).join(" ") })];
}


// LIST FACE LISTER
// Lists a browser tile's face, whose items open by themselves.
function listFaces(tile) {
  const { data, reason } = liveEntry(ownKey(tile));
  if (!data && reason === "permission") return [staticFace(tile, t("selectToShow"), tileKind(tile))];
  if (!data || tile.size === SIZE.small) return [];
  if (!data.items.length) return [staticFace(tile, t("nothingHere"))];
  const room = tile.size === SIZE.large ? 8 : 3;
  return [face(tile, "list", el("div", { class: "items" }, data.items.slice(0, room).map(listItem)))];
}


// LIST ITEM MAKER
// Makes the link for one page of a list; a closed tab comes back with its
// history rather than as a new visit.
export function listItem({ title, url, session, tabs = 1 }) {
  const text = tabs > 1 ? t("windowOfTabs", title, tabs - 1) : title;
  const open = (event) => {
    const newTab = event.ctrlKey || event.metaKey || event.button === 1;
    if (session) {
      event.preventDefault();
      chrome.sessions.restore(session);
    } else if (!/^https?:/.test(url)) {
      event.preventDefault();
      openPage(url, newTab);
    }
  };
  return el("a", { class: "item", href: canOpen(url) ? url : null, title: text, tabindex: "-1", draggable: false, onclick: open, onauxclick: open },
    el("img", { src: faviconUrl(url, 32), alt: "", draggable: false }), el("span", { text }));
}
