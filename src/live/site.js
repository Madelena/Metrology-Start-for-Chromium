// =============================================================================
// SITE DETAILS
// =============================================================================
// Finds the name, icon, color and feed of a website tile's site from its page.

import { dominantColor, hexColor, readableFill } from "../model/color.js";
import { hostOf } from "../model/links.js";
import { keepPicture } from "../model/store.js";
import { faviconUrl } from "./browser.js";
import { fetchBytes, fetchText } from "./http.js";
import { canRead } from "./permissions.js";
import { linkedFeed } from "./rss.js";

const MAX_ICON = 1024 * 1024;


// THE SITE READER
// Reads a site's details for a tile: siteName, siteIcon, siteColor, and the
// `feed` it offers; without permission to read the page, only what the browser
// already has.
export async function readSite(url) {
  const site = { siteName: "", siteIcon: "", siteColor: "", feed: "" };
  if (await canRead(url)) {
    try {
      const { text, url: base } = await fetchText(url);
      const page = new DOMParser().parseFromString(text, "text/html");
      site.siteName = pageName(page);
      site.feed = linkedFeed(page, base);
      site.siteColor = pageColor(page);
      for (const icon of iconLinks(page, base)) {
        const blob = await fetchIcon(icon);
        if (!blob) continue;
        site.siteIcon = await keepPicture(blob);
        site.siteColor ||= await pictureColor(blob);
        break;
      }
    } catch {
      // An unreachable site still gets a tile, with the browser's icon.
    }
  }
  if (!site.siteColor) {
    const icon = await browserIcon(url);
    if (icon) site.siteColor = await pictureColor(icon);
  }
  if (site.siteColor) site.siteColor = readableFill(site.siteColor);
  return site;
}


// META READER
// Reads a <meta> tag by its name or property.
function meta(page, name) {
  return page.querySelector(`meta[name="${name}" i], meta[property="${name}" i]`)?.content?.trim() ?? "";
}


// PAGE NAMER
// Names a site as it names itself, or by the shortest part of its page title.
//
// Example: "Home | Example News" gives "Home", but a page with og:site_name
// "Example News" gives that.
function pageName(page) {
  const named = meta(page, "application-name") || meta(page, "og:site_name") ||
    meta(page, "apple-mobile-web-app-title");
  const title = page.querySelector("title")?.textContent ?? "";
  return (named || title.split(/\s[|\u2013\u2014-]\s/)[0]).replace(/\s+/g, " ").trim().slice(0, 60);
}


// PAGE COLOR READER
// Reads the color a page asks tiles or the browser to use, unless it is a gray
// that says nothing about the site.
function pageColor(page) {
  for (const name of ["msapplication-TileColor", "theme-color"]) {
    const color = hexColor(meta(page, name));
    if (color && dominantColor([1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16)).concat(255))) return color;
  }
  return "";
}


// ICON LINK LISTER
// Lists a page's icons as URLs, the largest first and drawings before those.
export function iconLinks(page, base) {
  const links = [...page.querySelectorAll('link[rel~="icon" i], link[rel="apple-touch-icon" i], link[rel="apple-touch-icon-precomposed" i]')];
  const size = (link) => {
    if (/svg/i.test(link.type) || /\.svg(\?|$)/i.test(link.getAttribute("href"))) return 1000;
    const given = parseInt(link.getAttribute("sizes")) || 0;
    return given || (/apple/i.test(link.rel) ? 180 : 16);
  };
  const urls = links.filter((l) => l.getAttribute("href"))
    .sort((a, b) => size(b) - size(a))
    .map((l) => URL.parse(l.getAttribute("href"), base)?.href)
    .filter((href) => /^https?:/.test(href ?? ""));
  return [...new Set([...urls, new URL("/favicon.ico", base).href])].slice(0, 5);
}


// ICON FETCHER
// Fetches a picture that a tile can show, or null.
async function fetchIcon(url) {
  try {
    const { bytes, type } = await fetchBytes(url);
    if (bytes.length > MAX_ICON || !bytes.length) return null;
    const svg = /svg/i.test(type) || /\.svg(\?|$)/i.test(url);
    const blob = new Blob([bytes], { type: svg ? "image/svg+xml" : type });
    return await drawPicture(blob) && blob;
  } catch {
    return null;
  }
}


// PICTURE DRAWER
// Draws a picture small and returns its pixels, or null when it is not one.
async function drawPicture(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = new OffscreenCanvas(48, 48);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0, 48, 48);
    return context.getImageData(0, 0, 48, 48).data;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}


// PICTURE COLOR FINDER
// Finds the main color of a picture, or "".
export async function pictureColor(blob) {
  const pixels = await drawPicture(blob);
  return pixels ? dominantColor(pixels) : "";
}

let blankIcon = null;


// BROWSER ICON FINDER
// Finds the icon the browser has for a page, or null when it only has the globe
// it uses for sites never visited.
export async function browserIcon(url) {
  const read = async (page) => new Uint8Array(await (await fetch(faviconUrl(page, 64))).arrayBuffer());
  try {
    blankIcon ??= await read("https://never-visited.invalid/");
    const icon = await read(url);
    const same = icon.length === blankIcon.length && icon.every((byte, i) => byte === blankIcon[i]);
    return same ? null : new Blob([icon], { type: "image/png" });
  } catch {
    return null;
  }
}


// SITE NAME FALLBACK
// Falls back to a name from the URL for a site that gave none.
//
// Example: "https://news.example.com/x" gives "news.example.com".
export const siteFallbackName = (url) => hostOf(url) || url;
