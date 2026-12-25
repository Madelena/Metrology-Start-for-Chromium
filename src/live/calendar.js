// =============================================================================
// CALENDAR
// =============================================================================
// Fetches ICS calendars, and works out what a calendar tile says about them.

import { t } from "../text.js";
import { fetchText, LiveError } from "./http.js";
import { parseCalendar } from "./ics.js";

const DAY = 86400;
const MAX_KEPT = 400;


// CALENDAR FETCHER
// Fetches a calendar and keeps its events from the start of this month to 45
// days from now, enough for the month grid and the events coming up.
export async function fetchCalendar(url) {
  const { text } = await fetchText(url);
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new LiveError("format");
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1).getTime() / 1000;
  const { name, events } = parseCalendar(text, from, now.getTime() / 1000 + 45 * DAY);
  return { name, events: events.slice(0, MAX_KEPT) };
}


// UPCOMING EVENTS PICKER
// Picks at most `max` events that have not ended and start within 7 days of
// `now`, in Unix seconds, soonest first.
export function upcomingEvents(events, now, max) {
  return events
    .filter((e) => (e.end > now || (e.end === e.start && e.start >= now)) && e.start < now + 7 * DAY)
    .sort((a, b) => a.start - b.start || a.end - b.end)
    .slice(0, max);
}


// LOCAL DAY COUNTER
// Counts whole days since 1970 on the local calendar, for comparing dates.
export function localDay(unix) {
  const date = new Date(unix * 1000);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 1000 / DAY;
}


// EVENT TIME WRITER
// Writes when an event is, relative to `now`.
//
// Example: "10:00–11:00" today, "Tomorrow, 10:00–11:00", "Friday, all day" or
// "Until 11:00".
export function eventTime(event, now, locale) {
  const clock = (unix) => new Date(unix * 1000).toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  const weekday = (unix) => new Date(unix * 1000).toLocaleDateString(locale, { weekday: "long" });
  const today = localDay(now), first = localDay(event.start);
  // An end at midnight belongs to the day before it.
  const last = localDay(Math.max(event.end - 1, event.start));
  const day = first <= today ? "" : first === today + 1 ? t("tomorrow") : weekday(event.start);
  if (event.allDay) return day ? t("dayAllDay", day) : t("allDay");
  if (first < today) {
    if (last === today) return t("untilTime", clock(event.end));
    return t("untilTime", last === today + 1 ? t("tomorrowLower") : weekday(event.end - 1));
  }
  let text = clock(event.start);
  if (event.end > event.start && last === first) text += "\u2013" + clock(event.end);
  return day ? t("dayTime", day, text) : text;
}


// FIRST WEEKDAY FINDER
// Finds the day weeks start on where `locale` is used, Sunday 0.
export function firstWeekday(locale = navigator.language) {
  const info = new Intl.Locale(locale);
  return ((info.getWeekInfo?.() ?? info.weekInfo)?.firstDay ?? 1) % 7;
}


// MONTH GRID MAKER
// Makes the weeks of the month holding `date`, each as seven days of the month
// with null outside it.
export function monthGrid(date, firstDay) {
  const year = date.getFullYear(), month = date.getMonth();
  const blanks = (new Date(year, month, 1).getDay() - firstDay + 7) % 7;
  const length = new Date(year, month + 1, 0).getDate();
  const days = [...Array(blanks).fill(null), ...Array.from({ length }, (_, i) => i + 1)];
  while (days.length % 7) days.push(null);
  return Array.from({ length: days.length / 7 }, (_, week) => days.slice(week * 7, week * 7 + 7));
}


// BUSY DAYS FINDER
// Finds the days of the month holding `date` that have an event.
export function busyDays(events, date) {
  const first = localDay(new Date(date.getFullYear(), date.getMonth(), 1) / 1000);
  const length = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const busy = new Set();
  for (const e of events) {
    const last = Math.min(length, localDay(Math.max(e.end - 1, e.start)) - first + 1);
    for (let day = Math.max(1, localDay(e.start) - first + 1); day <= last; day++) busy.add(day);
  }
  return busy;
}
