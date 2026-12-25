// =============================================================================
// LIVE DATA TESTS
// =============================================================================
// Pins the parts of src/live that need no browser: times, weather, text and
// encodings.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readArchive } from "../../src/live/bing.js";
import { busyDays, eventTime, monthGrid, upcomingEvents } from "../../src/live/calendar.js";
import { readClock, zoneCity } from "../../src/live/clock.js";
import { decodeText } from "../../src/live/http.js";
import { htmlToText, stripDoctype } from "../../src/live/rss.js";
import {
  comingHours, condition, degrees, forecastUrl, readForecast, skyOf, usesFahrenheit,
} from "../../src/live/weather.js";

const at = (...parts) => new Date(...parts).getTime() / 1000;

test("eventTime words an event by its day", () => {
  const now = at(2026, 2, 4, 9, 0);
  const event = (start, end, allDay = false) => eventTime({ start, end, allDay }, now, "en-GB");
  // Outside the browser, t() gives back the key it was asked for.
  assert.equal(event(at(2026, 2, 4, 10), at(2026, 2, 4, 11)), "10:00\u201311:00");
  assert.equal(event(at(2026, 2, 4, 10), at(2026, 2, 4, 10)), "10:00");
  assert.equal(event(at(2026, 2, 4), at(2026, 2, 5), true), "allDay");
  assert.equal(event(at(2026, 2, 6), at(2026, 2, 7), true), "dayAllDay");
  assert.equal(event(at(2026, 2, 5, 10), at(2026, 2, 5, 11)), "dayTime");
  assert.equal(event(at(2026, 2, 3, 22), at(2026, 2, 4, 11)), "untilTime");
});

test("upcomingEvents leaves out what has ended or is far off", () => {
  const now = 1000000;
  const e = (start, end) => ({ start, end });
  const events = [e(now + 50, now + 60), e(now - 10, now), e(now - 10, now + 5), e(now, now), e(now + 8 * 86400, now + 9 * 86400)];
  assert.deepEqual(upcomingEvents(events, now, 9), [events[2], events[3], events[0]]);
  assert.equal(upcomingEvents(events, now, 1).length, 1);
});

test("monthGrid starts weeks where the locale does", () => {
  const march = new Date(2026, 2, 4);
  assert.deepEqual(monthGrid(march, 1)[0], [null, null, null, null, null, null, 1]);
  assert.deepEqual(monthGrid(march, 0)[0], [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(monthGrid(march, 1).length, 6);
  assert.ok(monthGrid(march, 1).every((week) => week.length === 7));
});

test("busyDays covers each day of a long event, inside the month", () => {
  const events = [
    { start: at(2026, 1, 27), end: at(2026, 2, 3) },
    { start: at(2026, 2, 30, 12), end: at(2026, 3, 2) },
    { start: at(2026, 2, 10, 9), end: at(2026, 2, 10, 9) },
  ];
  assert.deepEqual([...busyDays(events, new Date(2026, 2, 4))].sort((a, b) => a - b), [1, 2, 10, 30, 31]);
});

test("readArchive takes only a picture of Bing's own", () => {
  const site = "https://bing.test/";
  const read = (image) => readArchive(JSON.stringify({ images: [image] }), site);
  const image = { urlbase: "/th?id=OHR.Lake_EN-US123", startdate: "20260102", title: "A lake", copyright: "Lake (\u00a9 Someone)", copyrightlink: "javascript:void(0)" };
  assert.deepEqual(read(image), { url: site + "th?id=OHR.Lake_EN-US123", name: "20260102", title: "A lake", credit: "Lake (\u00a9 Someone)", link: "" });
  assert.throws(() => read({ ...image, urlbase: "//evil.test/x" }));
  assert.throws(() => readArchive("<html>", site));
  assert.throws(() => readArchive('{"images":[]}', site));
});

test("the sky goes with the weather and the time of day", () => {
  assert.deepEqual([skyOf("sunny", true), skyOf("night", false), skyOf("rain", true), skyOf("rain", false), skyOf("fog", true)],
    ["clear", "night", "wet", "dim", "dull"]);
});

test("weather codes and units", () => {
  assert.deepEqual(condition(0, false), { icon: "night", text: "weatherClear" });
  assert.equal(condition(2).icon, "partlyDay");
  assert.equal(condition(1234).icon, "cloudy");
  assert.equal(degrees(-0.4, false), "0\u00b0");
  assert.equal(degrees(20.6, true), "69\u00b0");
  assert.equal(usesFahrenheit("automatic", "en-US"), true);
  assert.equal(usesFahrenheit("automatic", "en-GB"), false);
  assert.equal(usesFahrenheit("fahrenheit", "de-DE"), true);
});

test("a forecast is asked for no more precisely than it needs", () => {
  const url = new URL(forecastUrl("52.520008,13.404954"));
  assert.equal(url.host, "api.open-meteo.com");
  assert.equal(url.searchParams.get("latitude"), "52.52");
  assert.equal(url.searchParams.get("longitude"), "13.40");
});

test("readForecast reads the reply and refuses anything else", () => {
  const forecast = readForecast({
    utc_offset_seconds: 3600,
    current: { temperature_2m: 4, apparent_temperature: 1, weather_code: 3, is_day: 1 },
    hourly: { time: [0, 3600, 7200, 10800], temperature_2m: [1, 2, 3, 4], weather_code: [0, 1, 2, 3], is_day: [0, 0, 1, 1] },
    daily: { time: [0], weather_code: [61], temperature_2m_max: [5], temperature_2m_min: [-1] },
  });
  assert.deepEqual(forecast.days[0], { time: 0, code: 61, max: 5, min: -1, rain: null });
  assert.deepEqual(comingHours(forecast, 3600, 5, 1).map((h) => h.temp), [3, 4]);
  assert.throws(() => readForecast({ error: true }), { reason: "format" });
});

test("readClock reads another zone", () => {
  const now = new Date("2026-06-01T12:00:00Z");
  assert.equal(readClock("Asia/Tokyo", now, "en-GB").time, "21:00");
  assert.deepEqual([readClock("UTC", now, "en-US").time, readClock("UTC", now, "en-US").period], ["12:00", "PM"]);
  assert.equal(readClock("", now).difference, "");
  assert.equal(zoneCity("America/Argentina/Buenos_Aires"), "Buenos Aires");
});

test("htmlToText keeps words apart and drops scripts", () => {
  assert.equal(htmlToText("<p>One <b>bo</b>ld</p><p>two&nbsp;&amp; three</p><script>x()</script>"), "One bold two & three");
  assert.equal(htmlToText("a < b and c <3"), "a < b and c <3");
  assert.equal(htmlToText("&#x1F600; &#0; &bogus;"), "\u{1F600} &#0; &bogus;");
  assert.equal(htmlToText("<".repeat(50000)).length, 50000);
});

test("stripDoctype cuts only the declaration", () => {
  assert.equal(stripDoctype('<?xml version="1.0"?><!DOCTYPE rss [<!ENTITY a "b]>">]><rss/>'), '<?xml version="1.0"?><rss/>');
  assert.equal(stripDoctype("<rss><!DOCTYPE x></rss>"), "<rss><!DOCTYPE x></rss>");
  assert.equal(stripDoctype("<!DOCTYPE never ends"), "<!DOCTYPE never ends");
});

test("decodeText goes by the declared encoding", () => {
  const bytes = Buffer.from('<?xml version="1.0" encoding="ISO-8859-1"?><a>caf\xe9</a>', "latin1");
  assert.match(decodeText(bytes), /café/);
  assert.match(decodeText(Buffer.from("café")), /café/);
  assert.match(decodeText(Buffer.from("café"), "text/xml; charset=nonsense"), /café/);
});
