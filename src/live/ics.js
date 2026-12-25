// =============================================================================
// ICS
// =============================================================================
// Expands an ICS calendar into its events between two times; the rules come
// from Metrology Start's IcsEvents, and tests/fixtures/ics-* are its own.

import { isZone } from "../model/layout.js";
import { WINDOWS_ZONES } from "./zones.js";

const DAY = 86400;
// The most a UTC offset moves a wall time, for checks that skip converting.
const SLACK = 14 * 3600;
// Limits on one calendar, against files that would never finish.
const MAX_EVENTS = 50000;
const MAX_PERIODS = 100000;
const MAX_STEPS = 5000000;
const WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];



// =============================================================================
// DATES
// =============================================================================
// Wall times are seconds since 1970 as if every clock were UTC's, and days are
// those divided by DAY.


// DAY COUNTER
// Counts days from 1970-01-01 to a date, with months from 1.
export function dayOf(year, month, day) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getTime() / 1000 / DAY;
}


// DATE SPLITTER
// Splits a day count into its year, month from 1, and day.
function dateOf(days) {
  const date = new Date(days * DAY * 1000);
  return [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()];
}


// WEEKDAY FINDER
// Finds a day count's weekday, Monday 0.
const weekdayOf = (days) => (((days + 3) % 7) + 7) % 7;


// MONTH LENGTH COUNTER
// Counts the days in a month.
const monthLength = (year, month) => dayOf(year, month + 1, 1) - dayOf(year, month, 1);

const formats = new Map();


// UTC OFFSET FINDER
// Finds a time zone's offset in seconds at a Unix time.
export function offsetAt(zone, unix) {
  if (!formats.has(zone)) {
    formats.set(zone, new Intl.DateTimeFormat("en-US", {
      timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric",
      hour: "numeric", minute: "numeric", second: "numeric",
    }));
  }
  const part = {};
  for (const { type, value } of formats.get(zone).formatToParts(unix * 1000)) part[type] = Number(value);
  const wall = dayOf(part.year, part.month, part.day) * DAY + part.hour * 3600 + part.minute * 60 + part.second;
  return wall - Math.floor(unix);
}


// WALL TIME CONVERTER
// Converts a wall time in a time zone to Unix seconds: the first of the two in
// an hour that repeats, and an hour later in one that is skipped.
export function wallToUnix(zone, wall) {
  const before = offsetAt(zone, wall - DAY), after = offsetAt(zone, wall + DAY);
  const early = wall - before, late = wall - after;
  if (offsetAt(zone, early) === before) return early;
  return offsetAt(zone, late) === after ? late : early;
}



// =============================================================================
// PARSING
// =============================================================================


// LINE SPLITTER
// Splits ICS text into its content lines, unfolded, each with its name,
// parameters and value.
function* contentLines(text) {
  const unfolded = text.replace(/^\uFEFF/, "").replace(/\r?\n[ \t]/g, "");
  for (const line of unfolded.split(/\r?\n/)) {
    const match = /^([^;:]+)((?:;[^=;:]+=(?:"[^"]*"|[^";:])*)*):(.*)$/.exec(line);
    if (!match) continue;
    const params = {};
    for (const [, key, value] of match[2].matchAll(/;([^=;:]+)=((?:"[^"]*"|[^";:])*)/g)) {
      params[key.toUpperCase()] = value.replaceAll('"', "");
    }
    yield { name: match[1].toUpperCase(), params, value: match[3] };
  }
}


// TEXT UNESCAPER
// Unescapes a text value onto one line.
function unescapeText(value) {
  return value.replace(/\\(.)/g, (_, c) => (/n/i.test(c) ? " " : c)).trim();
}


// TIME PARSER
// Parses a date or time, or null when it is not one; `zone` is empty for a time
// that is local wherever it is read.
//
// Example: "20261221T100000Z" gives { wall: 1797847200, utc: true }.
function parseTime(value, params = {}) {
  const match = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z)?)?/i.exec(value.split("/")[0]);
  if (!match) return null;
  const [year, month, day, hour, minute, second] = match.slice(1, 7).map(Number);
  if (month < 1 || month > 12 || day < 1 || day > monthLength(year, month)) return null;
  const wall = dayOf(year, month, day) * DAY;
  if (!match[4] || params.VALUE === "DATE") return { wall, date: true, utc: false, zone: "" };
  return {
    wall: wall + hour * 3600 + minute * 60 + second,
    date: false,
    utc: Boolean(match[7]),
    // A globally unique zone name starts with a slash.
    zone: match[7] ? "" : (params.TZID ?? "").replace(/^\//, ""),
  };
}


// TIME LIST PARSER
// Parses the comma-separated times that EXDATE and RDATE hold.
const parseTimes = ({ value, params }) =>
  value.split(",").map((v) => parseTime(v, params)).filter(Boolean);


// DURATION PARSER
// Parses a length such as "PT1H30M" or "P1W" in seconds, or -1.
function parseDuration(value) {
  const match = /^\+?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value);
  if (!match) return -1;
  const [weeks, days, hours, minutes, seconds] = match.slice(1).map((n) => Number(n ?? 0));
  const total = (weeks * 7 + days) * DAY + hours * 3600 + minutes * 60 + seconds;
  return total <= 36525 * DAY ? total : -1;
}


// OFFSET PARSER
// Parses a UTC offset such as "-0500" in seconds.
function parseOffset(value) {
  const match = /^([+-])(\d\d)(\d\d)(\d\d)?/.exec(value);
  if (!match) return 0;
  const seconds = match[2] * 3600 + match[3] * 60 + Number(match[4] ?? 0);
  return match[1] === "-" ? -seconds : seconds;
}


// RULE PARSER
// Parses an RRULE, leaving out the parts it does not know, such as BYHOUR.
function parseRule(value) {
  const part = Object.fromEntries(
    value.toUpperCase().split(";").map((p) => p.split("=")).filter((p) => p.length === 2));
  const numbers = (list) => (list ?? "").split(",").map(Number).filter(Boolean);
  return {
    freq: /^(DAILY|WEEKLY|MONTHLY|YEARLY)$/.test(part.FREQ) ? part.FREQ : "",
    interval: Math.max(1, parseInt(part.INTERVAL) || 1),
    count: Math.max(0, parseInt(part.COUNT) || 0),
    until: part.UNTIL ? parseTime(part.UNTIL) : null,
    weekStart: Math.max(0, WEEKDAYS.indexOf(part.WKST ?? "MO")),
    byDay: (part.BYDAY ?? "").split(",").map((item) => ({
      nth: parseInt(item) || 0, weekday: WEEKDAYS.indexOf(item.slice(-2)),
    })).filter((d) => d.weekday >= 0),
    byMonth: numbers(part.BYMONTH),
    byMonthDay: numbers(part.BYMONTHDAY),
    bySetPos: numbers(part.BYSETPOS),
  };
}


// FILE PARSER
// Parses an ICS file into its name, its events and the time zones it defines.
function parseFile(text) {
  const file = { name: "", events: [], zones: new Map() };
  const open = [];
  let event = null, zone = "", part = null;
  for (const line of contentLines(text)) {
    const { name, params, value } = line;
    const inside = open.at(-1);
    if (name === "BEGIN") {
      const what = value.trim().toUpperCase();
      open.push(what);
      if (what === "VEVENT") {
        event = { uid: "", title: "", location: "", duration: -1, exdates: [], rdates: [] };
        if (file.events.length < MAX_EVENTS) file.events.push(event);
      } else if (what === "VTIMEZONE") {
        zone = "";
      } else if (what === "STANDARD" || what === "DAYLIGHT") {
        part = { start: null, rule: null, from: 0, to: 0, rdates: [] };
      }
    } else if (name === "END") {
      if ((inside === "STANDARD" || inside === "DAYLIGHT") && zone && part.start) {
        file.zones.set(zone, [...(file.zones.get(zone) ?? []), part]);
      }
      open.pop();
    } else if (inside === "VEVENT") {
      if (name === "UID") event.uid = value;
      else if (name === "SUMMARY") event.title = unescapeText(value);
      else if (name === "LOCATION") event.location = unescapeText(value);
      else if (name === "DTSTART") event.start = parseTime(value, params);
      else if (name === "DTEND") event.end = parseTime(value, params);
      else if (name === "DURATION") event.duration = parseDuration(value);
      else if (name === "RECURRENCE-ID") event.replaces = parseTime(value, params);
      else if (name === "EXDATE") event.exdates.push(...parseTimes(line));
      else if (name === "RDATE") event.rdates.push(...parseTimes(line));
      else if (name === "RRULE") event.rule ??= parseRule(value);
      else if (name === "STATUS") event.cancelled = /^cancelled$/i.test(value.trim());
    } else if (inside === "VTIMEZONE" && name === "TZID") {
      zone = value.replace(/^\//, "");
    } else if (inside === "STANDARD" || inside === "DAYLIGHT") {
      // These are wall times in the zone itself, whatever they say.
      if (name === "DTSTART") part.start = parseTime(value);
      else if (name === "TZOFFSETFROM") part.from = parseOffset(value);
      else if (name === "TZOFFSETTO") part.to = parseOffset(value);
      else if (name === "RRULE") part.rule = parseRule(value);
      else if (name === "RDATE") part.rdates.push(...parseTimes({ value, params: {} }));
    } else if (inside === "VCALENDAR" && name === "X-WR-CALNAME") {
      file.name = unescapeText(value);
    }
  }
  return file;
}



// =============================================================================
// RECURRENCE
// =============================================================================


// WEEKDAYS PICKER
// Picks a rule's BYDAY days among the `length` days from `first`, counting
// "2TU" or "-1FR" within them.
function pickWeekdays(byDay, first, length) {
  return byDay.flatMap(({ nth, weekday }) => {
    const start = first + ((weekday - weekdayOf(first) + 7) % 7);
    const all = [];
    for (let day = start; day < first + length; day += 7) all.push(day);
    return nth ? all.slice(nth > 0 ? nth - 1 : nth, nth > 0 ? nth : nth + 1 || undefined) : all;
  });
}


// MONTH DAYS PICKER
// Picks a rule's days in one month, `usual` being the first event's own day.
function pickMonthDays(rule, year, month, usual) {
  const first = dayOf(year, month, 1), length = monthLength(year, month);
  if (!rule.byMonthDay.length) {
    if (rule.byDay.length) return pickWeekdays(rule.byDay, first, length);
    return usual <= length ? [first + usual - 1] : [];
  }
  const days = rule.byMonthDay.map((d) => (d > 0 ? d : length + d + 1))
    .filter((d) => d >= 1 && d <= length).map((d) => first + d - 1);
  if (!rule.byDay.length) return days;
  const weekdays = pickWeekdays(rule.byDay, first, length);
  return days.filter((d) => weekdays.includes(d));
}


// RECURRENCE EXPANDER
// Expands a rule from the wall time `start`, yielding each time in order up to
// `limit`; days before `skipTo` may be left out. `budget.steps` runs out rather
// than let a file go on for ever.
function* expand(rule, start, limit, skipTo, budget) {
  yield start;
  if (!rule?.freq) return;
  const firstDay = Math.floor(start / DAY), time = start - firstDay * DAY;
  const [year0, month0, day0] = dateOf(firstDay);
  const weekStart = firstDay - ((weekdayOf(firstDay) - rule.weekStart + 7) % 7);
  const weekdayListed = (day) => rule.byDay.some((d) => d.weekday === weekdayOf(day));
  const monthListed = (month) => !rule.byMonth.length || rule.byMonth.includes(month);
  const daily = rule.freq === "DAILY", weekly = rule.freq === "WEEKLY";
  let made = 1, period = 0;
  // Days and weeks stand alone, so the ones before the window can be jumped,
  // but COUNT needs every one of them.
  if ((daily || weekly) && !rule.count) {
    const ahead = Math.floor(skipTo / DAY) - 7 - weekStart;
    period = Math.max(0, Math.floor(ahead / ((daily ? 1 : 7) * rule.interval)));
  }
  for (let walked = 0; walked < MAX_PERIODS; walked++, period++) {
    const step = period * rule.interval;
    let first, days = [];
    if (daily) {
      first = firstDay + step;
      const [year, month, day] = dateOf(first);
      const listed = !rule.byMonthDay.length || rule.byMonthDay.includes(day) ||
        rule.byMonthDay.includes(day - monthLength(year, month) - 1);
      if (listed && monthListed(month) && (!rule.byDay.length || weekdayListed(first))) days = [first];
    } else if (weekly) {
      first = weekStart + 7 * step;
      for (let day = first; day < first + 7; day++) {
        const listed = rule.byDay.length ? weekdayListed(day) : weekdayOf(day) === weekdayOf(firstDay);
        if (listed && monthListed(dateOf(day)[1])) days.push(day);
      }
    } else if (rule.freq === "MONTHLY") {
      const index = year0 * 12 + month0 - 1 + step;
      const year = Math.floor(index / 12), month = (index % 12) + 1;
      first = dayOf(year, month, 1);
      if (monthListed(month)) days = pickMonthDays(rule, year, month, day0);
    } else {
      const year = year0 + step;
      first = dayOf(year, 1, 1);
      if (rule.byMonth.length) {
        days = rule.byMonth.flatMap((month) => pickMonthDays(rule, year, month, day0));
      } else if (rule.byMonthDay.length) {
        days = Array.from({ length: 12 }, (_, m) => pickMonthDays(rule, year, m + 1, day0)).flat();
      } else if (rule.byDay.length) {
        days = pickWeekdays(rule.byDay, first, dayOf(year + 1, 1, 1) - first);
      } else {
        days = pickMonthDays(rule, year, month0, day0);
      }
    }
    if (first * DAY > limit || (budget.steps -= 1 + days.length) < 0) return;
    days = [...new Set(days)].sort((a, b) => a - b);
    if (rule.bySetPos.length) {
      days = days.filter((_, i) => rule.bySetPos.includes(i + 1) || rule.bySetPos.includes(i - days.length));
    }
    for (const day of days) {
      const wall = day * DAY + time;
      if (wall <= start) continue;
      if (rule.count && made++ >= rule.count) return;
      yield wall;
    }
  }
}



// =============================================================================
// TIME ZONES
// =============================================================================


// ZONE CONVERTER MAKER
// Makes the function that turns one file's times into Unix seconds: by the
// zones it defines, else the browser's zone of that IANA or Windows name, else
// as local time.
function zoneConverter(zones, localZone, budget) {
  const known = new Map();
  // Finds the latest change to this part of a zone at or before a wall time.
  const onset = (part, wall) => {
    let last = -Infinity;
    const until = part.rule?.until;
    const end = until ? until.wall + (until.utc ? part.from : 0) : Infinity;
    for (const at of expand(part.rule, part.start.wall, wall, -Infinity, budget)) {
      if (at > wall || at > end) break;
      last = at;
    }
    for (const { wall: at, utc } of part.rdates) {
      const local = at + (utc ? part.from : 0);
      if (local <= wall) last = Math.max(last, local);
    }
    return last;
  };
  return (time) => {
    if (time.utc) return time.wall;
    const parts = zones.get(time.zone);
    if (time.date || !time.zone) return wallToUnix(localZone, time.wall);
    if (!parts) {
      const zone = WINDOWS_ZONES[time.zone] ?? time.zone;
      return wallToUnix(isZone(zone) ? zone : localZone, time.wall);
    }
    const key = `${time.zone} ${time.wall}`;
    if (!known.has(key)) {
      const onsets = parts.map((part) => [onset(part, time.wall), part.to]);
      const [when, to] = onsets.reduce((a, b) => (b[0] > a[0] ? b : a));
      const oldest = parts.reduce((a, b) => (b.start.wall < a.start.wall ? b : a));
      known.set(key, time.wall - (when === -Infinity ? oldest.from : to));
    }
    return known.get(key);
  };
}



// =============================================================================
// EVENTS
// =============================================================================


// THE EVENT EXPANDER
// Expands ICS text into the calendar's name and its events that overlap Unix
// seconds `from` up to `to`, soonest first, with cancelled ones left out.
export function parseCalendar(text, from, to, localZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const file = parseFile(text);
  const budget = { steps: MAX_STEPS };
  const toUnix = zoneConverter(file.zones, localZone, budget);
  const replaced = new Map();
  for (const event of file.events) {
    if (!event.replaces || !event.start) continue;
    replaced.set(event.uid, [...(replaced.get(event.uid) ?? []), event.replaces]);
  }
  const events = [];
  for (const event of file.events) {
    if (budget.steps < 0) break;
    if (event.start && !event.cancelled) {
      addOccurrences(events, event, replaced.get(event.uid) ?? [], { from, to, toUnix, budget });
    }
  }
  events.sort((a, b) => a.start - b.start || a.end - b.end || (a.title < b.title ? -1 : 1));
  return { name: file.name, events };
}


// OCCURRENCE ADDER
// Adds to `events` each time an event happens in the window, but not those that
// other events in `replaced` stand in for.
function addOccurrences(events, event, replaced, { from, to, toUnix, budget }) {
  const { start, end } = event;
  const allDay = start.date;
  // All-day lengths are in wall time, so a 25-hour day is still one day.
  let length = Math.max(0, event.duration);
  if (end) length = allDay ? end.wall - start.wall : toUnix(end) - toUnix(start);
  else if (allDay && event.duration < 0) length = DAY;
  length = Math.max(0, length);

  // Tells whether an event at this wall time, in any zone, misses the window.
  const distant = (wall) => wall + SLACK + length < from || wall - SLACK >= to;
  // Adds the occurrence at a wall time, if it overlaps the window.
  const add = (wall, begins) => {
    const ends = allDay ? toUnix({ wall: wall + length, date: true }) : begins + length;
    const overlaps = ends > from || (ends <= begins && begins >= from);
    if (!overlaps || begins >= to) return;
    events.push({ title: event.title, location: event.location, start: begins, end: Math.max(begins, ends), allDay });
  };

  if (event.replaces || (!event.rule?.freq && !event.rdates.length)) {
    if (!distant(start.wall)) add(start.wall, toUnix(start));
    return;
  }
  const skipped = new Set([...event.exdates, ...replaced]
    .filter((time) => !distant(time.wall)).map(toUnix));
  const until = event.rule?.until;
  let last = Infinity;
  if (until) {
    // A date takes in its whole day, and a local time is in the event's zone.
    last = until.date
      ? toUnix({ ...until, wall: until.wall + DAY }) - 1
      : toUnix(until.utc ? until : { ...until, zone: start.zone });
  }
  for (const wall of expand(event.rule, start.wall, to + SLACK, from - SLACK - length, budget)) {
    if (wall - SLACK >= to || wall - SLACK > last) break;
    if (distant(wall)) continue;
    const begins = toUnix({ ...start, wall });
    if (begins > last) break;
    if (!skipped.has(begins)) add(wall, begins);
  }
  for (const extra of event.rdates) {
    if (distant(extra.wall)) continue;
    const begins = toUnix(extra.utc || extra.date || extra.zone ? extra : { ...extra, zone: start.zone });
    if (!skipped.has(begins)) add(extra.wall, begins);
  }
}
