// =============================================================================
// ICS TESTS
// =============================================================================
// Runs src/live/ics.js on Metrology Start's calendars and compares the events
// with the lists it expects, which were made in Adelaide's time zone.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseCalendar, wallToUnix } from "../../src/live/ics.js";

const ZONE = "Australia/Adelaide";


// FIXTURE READER
// Reads a fixture file as text.
const read = (name) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8");


// ISO FORMATTER
// Formats Unix seconds as the fixtures write times.
const iso = (unix) => new Date(unix * 1000).toISOString().replace(".000", "");

for (const name of ["ics-basic", "ics-recurring", "ics-zones"]) {
  test(`${name} expands to the events Metrology Start finds`, () => {
    const expected = read(`${name}.events.txt`).replaceAll("\r", "").trimEnd().split("\n");
    const [from, to] = /window: (\S+) to (\S+)/.exec(expected[1]).slice(1).map((s) => Date.parse(s) / 1000);
    const { name: title, events } = parseCalendar(read(`${name}.ics`), from, to, ZONE);
    const lines = events.map((e) => `${iso(e.start)}  ${iso(e.end)}  ` +
      `${e.allDay ? "all-day" : "timed  "}  ${e.title}${e.location ? " @ " + e.location : ""}`);
    assert.equal(title, expected[0].replace("calendar: ", ""));
    assert.deepEqual(lines, expected.slice(3).map((l) => l.trimEnd()));
  });
}

test("a rule that never ends, or never matches, stops", () => {
  const event = (rule) => `BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:19700101T000000Z\nRRULE:${rule}\nEND:VEVENT\nEND:VCALENDAR`;
  const day = Date.parse("2026-03-02T00:00:00Z") / 1000;
  assert.equal(parseCalendar(event("FREQ=DAILY"), day, day + 86400, "UTC").events.length, 1);
  assert.equal(parseCalendar(event("FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30"), day, day + 86400, "UTC").events.length, 0);
  assert.equal(parseCalendar(event("FREQ=WEEKLY;COUNT=5"), day, day + 86400, "UTC").events.length, 0);
});

test("BYSETPOS picks the last weekday of a month", () => {
  const text = "BEGIN:VEVENT\nDTSTART:20260130T090000Z\nRRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1\nEND:VEVENT";
  const from = Date.parse("2026-01-01T00:00:00Z") / 1000;
  const { events } = parseCalendar(text, from, from + 120 * 86400, "UTC");
  assert.deepEqual(events.map((e) => iso(e.start).slice(0, 10)), ["2026-01-30", "2026-02-27", "2026-03-31", "2026-04-30"]);
});

test("text that is not a calendar has no events", () => {
  for (const text of ["", "<html>", "BEGIN:VEVENT", "END:VEVENT\nEND:X", ";;;:::"]) {
    assert.deepEqual(parseCalendar(text, 0, 1e10, "UTC").events, []);
  }
});

test("wallToUnix takes the first of a repeated hour and skips a missing one", () => {
  const wall = (text) => Date.parse(text + "Z") / 1000;
  assert.equal(iso(wallToUnix("Europe/Berlin", wall("2026-10-25T02:30:00"))), "2026-10-25T00:30:00Z");
  assert.equal(iso(wallToUnix("Europe/Berlin", wall("2026-03-29T02:30:00"))), "2026-03-29T01:30:00Z");
  assert.equal(iso(wallToUnix("Asia/Kolkata", wall("2026-06-01T05:30:00"))), "2026-06-01T00:00:00Z");
});
