// =============================================================================
// TEST SITE
// =============================================================================
// A local web site with a page, a feed and a calendar, and the forecast that
// stands in for Open-Meteo and the picture that stands in for Bing's.

import { readFile } from "node:fs/promises";
import { createServer } from "node:http";

const HOUR = 3600 * 1000, DAY = 24 * HOUR;


// HOME PAGE WRITER
// Writes a page with the tags that src/live/site.js looks for.
const home = () => `<!doctype html><title>Welcome | Fixture Site</title>
  <meta property="og:site_name" content="Fixture Site"><meta name="theme-color" content="#7a1fa2">
  <link rel="icon" href="/icon.svg" type="image/svg+xml">
  <link rel="alternate" type="application/rss+xml" href="/news.xml"><h1>Fixture Site</h1>`;


// PICTURE WRITER
// Writes a drawing in a color.
const drawing = (color) => `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">
  <rect width="640" height="480" fill="${color}"/><circle cx="430" cy="150" r="90" fill="#ffd166"/>
  <path d="M0 480V330l170-140 150 130 110-90 210 170v80Z" fill="#073b4c"/></svg>`;


// Bing's list for a day, and the picture it names.
export const daily = { images: [{
  startdate: "20260102", urlbase: "/th?id=OHR.Lake_EN-US123", title: "A quiet lake",
  copyright: "Lake at dawn (\u00a9 Fixture)", copyrightlink: "https://www.bing.com/search?q=lake",
}] };
export const PICTURE = drawing("#118ab2");


// FEED WRITER
// Writes a feed of three headlines, the first two with pictures.
const news = (base) => `<?xml version="1.0"?><rss version="2.0"><channel><title>Fixture News</title><link>${base}</link>
  ${["Harbor bridge reopens after two years of repairs", "Museum finds a lost sketch behind a frame", "Rain expected all weekend"].map((title, i) => `
  <item><title>${title}</title><link>${base}story/${i + 1}</link><pubDate>${new Date(Date.now() - i * HOUR).toUTCString()}</pubDate>
  <description>The longer description of story ${i + 1}, which goes on for a while so that it wraps.</description>
  ${i < 2 ? `<enclosure url="${base}photo-${i}.svg" type="image/svg+xml" length="1"/>` : ""}</item>`).join("")}</channel></rss>`;


// CALENDAR WRITER
// Writes a calendar of events later today, tomorrow and in 3 days.
function calendar() {
  const stamp = (time) => new Date(time).toISOString().replace(/[-:]|\.\d+/g, "");
  const events = [["Design review", HOUR, 2 * HOUR], ["Lunch with Sam", DAY, DAY + HOUR], ["Dentist", 3 * DAY, 3 * DAY + HOUR]];
  return ["BEGIN:VCALENDAR", "VERSION:2.0", ...events.flatMap(([title, from, to], i) => [
    "BEGIN:VEVENT", `UID:${i}`, `SUMMARY:${title}`, `DTSTART:${stamp(Date.now() + from)}`, `DTEND:${stamp(Date.now() + to)}`, "END:VEVENT",
  ]), "END:VCALENDAR", ""].join("\r\n");
}


// FORECAST WRITER
// Writes a week's forecast in Open-Meteo's shape.
export function forecast() {
  const hour = Math.floor(Date.now() / HOUR) * 3600;
  const day = Math.floor(Date.now() / DAY) * 86400;
  const hours = Array.from({ length: 168 }, (_, i) => i), days = [0, 1, 2, 3, 4, 5, 6];
  return {
    utc_offset_seconds: 0,
    current: { temperature_2m: 12.4, apparent_temperature: 10, weather_code: 2, is_day: 1 },
    hourly: {
      time: hours.map((i) => hour + i * 3600), temperature_2m: hours.map((i) => 12 + (i % 6)),
      weather_code: hours.map((i) => [2, 3, 61, 80, 0][i % 5]), is_day: hours.map(() => 1),
    },
    daily: {
      time: days.map((i) => day + i * 86400), weather_code: [2, 61, 3, 0, 71, 95, 45],
      temperature_2m_max: [15, 13, 12, 16, 3, 9, 8], temperature_2m_min: [7, 6, 5, 8, -2, 3, 2],
      precipitation_probability_max: [10, 85, 30, 0, 70, 60, 20],
    },
  };
}


// The two places that Open-Meteo's search finds for any name.
export const places = { results: [
  { name: "Springfield", latitude: 39.8, longitude: -89.64, admin1: "Illinois", country: "United States" },
  { name: "Springfield", latitude: 37.21, longitude: -93.29, admin1: "Missouri", country: "United States" },
] };


// THE SITE STARTER
// Starts the site on a free port; `hits` lists what was asked for.
export async function startSite() {
  const hits = [];
  const server = createServer(async (request, response) => {
    const name = request.url.slice(1).split("?")[0];
    const base = `http://127.0.0.1:${server.address().port}/`;
    hits.push(name);
    const send = (type, body) => response.writeHead(200, { "content-type": type }).end(body);
    if (!name) send("text/html", home());
    else if (name === "news.xml") send("application/rss+xml", news(base));
    else if (name === "blocked.xml") response.writeHead(403, { "content-type": "text/html", "cf-mitigated": "challenge" }).end("<title>Just a moment...</title>");
    else if (name === "today.ics") send("text/calendar", calendar());
    else if (name === "icon.svg") send("image/svg+xml", drawing("#7a1fa2"));
    else if (name.startsWith("photo")) send("image/svg+xml", drawing(name.includes("0") ? "#118ab2" : "#ef476f"));
    else if (name.startsWith("story")) send("text/html", `<!doctype html><title>${name}</title>`);
    else {
      try {
        send("text/plain", await readFile(new URL(`../fixtures/${name.replaceAll("..", "")}`, import.meta.url)));
      } catch {
        response.writeHead(404).end();
      }
    }
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${server.address().port}/`, hits, close: () => server.close() };
}
