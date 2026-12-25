// =============================================================================
// SITE DETAILS
// =============================================================================
// Finds the name, icon, color and feed of a website tile's site from its page.

import { dominantColor, hexColor, readableFill, siteFill } from "../model/color.js";
import { hostOf } from "../model/links.js";
import { keepPicture } from "../model/store.js";
import { faviconUrl } from "./browser.js";
import { fetchBytes, fetchText } from "./http.js";
import { canRead } from "./permissions.js";
import { linkedFeed } from "./rss.js";

const MAX_ICON = 1024 * 1024;
// The largest icon the browser keeps, in pixels; it makes any larger one it is
// asked for by repeating pixels.
const STORED = 32;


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
      site.siteColor = await pageColor(page, base);
      const icon = await pageIcon(page, base);
      if (icon) {
        site.siteIcon = await keepPicture(icon);
        site.siteColor ||= await pictureColor(icon);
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


// SITE ICON READER
// Reads only a site's icon and returns its address once kept, or "" when it has
// none or may not be read.
export async function readSiteIcon(url) {
  if (!await canRead(url)) return "";
  try {
    const { text, url: base } = await fetchText(url);
    const icon = await pageIcon(new DOMParser().parseFromString(text, "text/html"), base);
    return icon ? await keepPicture(icon) : "";
  } catch {
    return "";
  }
}


// SHARP ICON FETCHER
// Fetches a site's `icon` for a tile that keeps none, or null when it is no
// sharper than the browser's own.
export async function fetchSharpIcon(url) {
  const { text, url: base } = await fetchText(url);
  const icon = await pageIcon(new DOMParser().parseFromString(text, "text/html"), base);
  if (!icon || icon.type === "image/svg+xml") return { icon };
  const { width } = await createImageBitmap(icon).catch(() => ({ width: 0 }));
  return { icon: width > STORED ? icon : null };
}


// SITE COLOR READER
// Reads only the color a site gives itself, or "" when it gives none or may not
// be read.
export async function readSiteColor(url) {
  if (!await canRead(url)) return "";
  try {
    const { text, url: base } = await fetchText(url);
    return await pageColor(new DOMParser().parseFromString(text, "text/html"), base);
  } catch {
    return "";
  }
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
// Reads a tile fill from the color a page asks the browser to use, its web
// app's or the one it asks Windows tiles to use, in that order, or "".
async function pageColor(page, base) {
  const named = (name) => [...page.querySelectorAll(`meta[name="${name}" i]`)].map((tag) => tag.content);
  const first = (texts) => texts.map(cssColor).map((color) => color && siteFill(color)).find(Boolean);
  return first(named("theme-color")) || first([await appColor(page, base)]) || first(named("msapplication-TileColor")) || "";
}


// WEB APP COLOR READER
// Reads the theme color in the page's web app manifest, or "".
async function appColor(page, base) {
  const link = page.querySelector('link[rel~="manifest" i]')?.getAttribute("href");
  try {
    return link ? JSON.parse((await fetchText(new URL(link, base).href)).text).theme_color ?? "" : "";
  } catch {
    return "";
  }
}


// CSS COLOR READER
// Reads any opaque CSS color as "#rrggbb", or "".
function cssColor(text) {
  if (!CSS.supports("color", text)) return "";
  const context = new OffscreenCanvas(1, 1).getContext("2d");
  context.fillStyle = text;
  return hexColor(context.fillStyle);
}


// ICON LINK LISTER
// Lists a page's icons as URLs, the largest first and drawings before those.
function iconLinks(page, base) {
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


// PAGE ICON FINDER
// Finds the best of a page's icons that can be fetched, or null.
async function pageIcon(page, base) {
  for (const link of iconLinks(page, base)) {
    const icon = await fetchIcon(link);
    if (icon) return icon;
  }
  return null;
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
export async function drawPicture(blob) {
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
async function pictureColor(blob) {
  const pixels = await drawPicture(blob);
  return pixels ? dominantColor(pixels) : "";
}



// COLOR ADDER
// Adds to each item of a browser's list the color of the icon the browser has
// for it, which needs no network.
export async function addColors(list) {
  // More than any automatic group shows, even with some removed.
  await Promise.all(list.items.slice(0, 40).map(async (item) => {
    const icon = await browserIcon(item.url);
    const color = icon && await pictureColor(icon);
    if (color) item.color = readableFill(color);
  }));
  return list;
}

let blankIcon = null;


// BROWSER ICON FINDER
// Finds the icon the browser has for a page, or null when it only has the globe
// it uses for sites never visited.
async function browserIcon(url) {
  const read = async (page) => new Uint8Array(await (await fetch(faviconUrl(page, STORED))).arrayBuffer());
  try {
    blankIcon ??= await read("https://never-visited.invalid/");
    const icon = await read(url);
    const same = icon.length === blankIcon.length && icon.every((byte, i) => byte === blankIcon[i]);
    return same ? null : new Blob([icon], { type: "image/png" });
  } catch {
    return null;
  }
}


// BROWSER ICON URL FINDER
// Finds the URL of the browser's icon for a page at the size it was kept, or ""
// when it has none.
export async function browserIconUrl(page) {
  const icon = await browserIcon(page);
  if (!icon) return "";
  const context = new OffscreenCanvas(STORED, STORED).getContext("2d", { willReadFrequently: true });
  context.drawImage(await createImageBitmap(icon), 0, 0);
  const pixels = new Uint32Array(context.getImageData(0, 0, STORED, STORED).data.buffer);
  // Every pixel twice each way means that only a 16 pixel icon was kept.
  const doubled = pixels.every((pixel, i) => pixel === pixels[i - i % 2 - (Math.floor(i / STORED) % 2) * STORED]);
  return faviconUrl(page, doubled ? STORED / 2 : STORED);
}


// SITE NAME FALLBACK
// Falls back to a name from the URL for a site that gave none.
//
// Example: "https://news.example.com/x" gives "news.example.com".
export const siteFallbackName = (url) => hostOf(url) || url;
