// =============================================================================
// CLOCK
// =============================================================================
// Writes the time and date for clock tiles, here or in another time zone.

import { t } from "../text.js";


// THE CLOCK READER
// Reads a zone's time, date, and its difference from local time in words; an
// empty zone is local time.
export function readClock(zone, now = new Date(), locale) {
  const timeZone = zone || undefined;
  const parts = new Intl.DateTimeFormat(locale, { timeZone, hour: "numeric", minute: "2-digit" }).formatToParts(now);
  return {
    time: parts.filter((p) => p.type !== "dayPeriod").map((p) => p.value).join("").trim(),
    period: parts.find((p) => p.type === "dayPeriod")?.value ?? "",
    date: now.toLocaleDateString(locale, { timeZone, weekday: "long", month: "long", day: "numeric" }),
    weekday: now.toLocaleDateString(locale, { timeZone, weekday: "long" }),
    difference: zone ? difference(zone, now) : "",
  };
}


// ZONE DIFFERENCE WRITER
// Writes how far a zone is ahead of or behind local time.
//
// Example: "3 hours ahead", "Same time" or "5:30 behind".
function difference(zone, now) {
  // Reads both clocks as if they were UTC, so subtracting gives the difference.
  const wall = (timeZone) => new Date(now.toLocaleString("en-US", { timeZone }) + " UTC").getTime();
  const minutes = Math.round((wall(zone) - wall(undefined)) / 60000);
  if (!minutes) return t("sameTime");
  const hours = Math.floor(Math.abs(minutes) / 60), rest = Math.abs(minutes) % 60;
  const text = rest ? `${hours}:${String(rest).padStart(2, "0")}` : hours === 1 ? t("hourOne") : t("hourMany", hours);
  return t(minutes > 0 ? "timeAhead" : "timeBehind", text);
}


// ZONE NAMER
// Names the city in a time zone's name.
//
// Example: "America/Argentina/Buenos_Aires" gives "Buenos Aires".
export function zoneCity(zone) {
  return zone.split("/").at(-1).replaceAll("_", " ");
}
