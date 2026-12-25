// =============================================================================
// RSS
// =============================================================================
// Reads RSS 2.0, RSS 1.0 and Atom feeds; the rules come from Metrology Start's
// ParseFeed, and tests/fixtures/feed-* are its own.

import { webUrl } from "../model/links.js";
import { fetchText, LiveError } from "./http.js";

const MAX_ITEMS = 5;
const MAX_DESCRIPTION = 600;
const MAX_HTML = 1 << 18;
// Pictures smaller than this in a post are icons, or count its readers.
const LEAST_PICTURE = 48;

// Tags that join the text around them rather than breaking it.
const INLINE = new Set(("a abbr b cite code em font i mark q s small span strong " +
  "sub sup u").split(" "));

const ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "\u2026",
  mdash: "\u2014", ndash: "\u2013", lsquo: "\u2018", rsquo: "\u2019",
  ldquo: "\u201c", rdquo: "\u201d", laquo: "\u00ab", raquo: "\u00bb",
  copy: "\u00a9", reg: "\u00ae", trade: "\u2122", middot: "\u00b7", bull: "\u2022",
};


// FEED FETCHER
// Fetches a feed, following the link to one when `url` is a web page.
export async function fetchFeed(url) {
  const { text, url: finalUrl } = await fetchText(url);
  const feed = parseFeed(text, finalUrl);
  if (feed) return feed;
  const linked = linkedFeed(new DOMParser().parseFromString(text, "text/html"), finalUrl);
  if (!linked || linked === url) throw new LiveError("format");
  const second = await fetchText(linked);
  const found = parseFeed(second.text, second.url);
  if (!found) throw new LiveError("format");
  return found;
}


// LINKED FEED FINDER
// Finds the feed a web page names in its head, or "".
export function linkedFeed(page, base) {
  const link = page.querySelector(
    'link[rel~="alternate"][type="application/rss+xml"], link[rel~="alternate"][type="application/atom+xml"]');
  return absolute(link?.getAttribute("href"), base);
}


// THE FEED PARSER
// Parses a feed into its title, site and newest items, or null when `text` is
// not one; relative links are kept only when `base` is given.
export function parseFeed(text, base = "") {
  const page = new DOMParser().parseFromString(stripDoctype(text).trim(), "text/xml");
  const root = page.documentElement;
  if (page.querySelector("parsererror") || !/^(rss|RDF|feed)$/.test(root.localName)) return null;
  const atom = root.localName === "feed";
  const channel = atom ? root : childNamed(root, "channel") ?? root;
  // RSS 1.0 keeps its items beside the channel, not inside it.
  const nodes = [...channel.children, ...(channel === root ? [] : root.children)]
    .filter((node) => node.localName === (atom ? "entry" : "item"));
  return {
    title: childText(channel, "title"),
    site: siteLink(channel, atom, base),
    items: nodes.slice(0, MAX_ITEMS).map((node) => readItem(node, atom, base)),
  };
}


// FEED ITEM READER
// Reads one item, keeping only web links and pictures.
function readItem(node, atom, base) {
  const link = atom ? atomLink(node) : childText(node, "link");
  const pictures = ["thumbnail", "content", "enclosure"]
    .map((name) => childNamed(node, name, "url")?.getAttribute("url"));
  const date = atom
    ? childText(node, "published") || childText(node, "updated")
    : childText(node, "pubDate") || childText(node, "date");
  const description = atom
    ? childText(node, "summary") || childText(node, "content")
    : childText(node, "description") || childText(node, "encoded");
  return {
    title: childText(node, "title"),
    link: absolute(link, base),
    image: pictures.map((url) => absolute(url, base)).find(Boolean) ?? postPicture(node, base),
    published: Math.floor(Date.parse(date) / 1000) || 0,
    description: htmlToText(description).slice(0, MAX_DESCRIPTION),
  };
}


// POST PICTURE FINDER
// Finds the first picture inside an item's HTML, or "", as Pinterest and Tumblr
// name theirs nowhere else.
function postPicture(node, base) {
  for (const name of ["description", "encoded", "content", "summary"]) {
    const html = childText(node, name).slice(0, MAX_HTML);
    if (!/<img\b/i.test(html)) continue;
    // A parsed page loads nothing and runs nothing.
    const page = new DOMParser().parseFromString(html, "text/html");
    for (const img of page.querySelectorAll("img[src]:not(.emoji, .wp-smiley)")) {
      const url = absolute(img.getAttribute("src"), base);
      const small = ["width", "height"].some((side) => parseInt(img.getAttribute(side)) < LEAST_PICTURE);
      if (url && !small) return url;
    }
  }
  return "";
}


// CHILD FINDER
// Finds the first child with a local name, and with `attribute` when given,
// preferring one without a prefix.
function childNamed(node, name, attribute) {
  const found = [...node.children].filter(
    (c) => c.localName === name && (!attribute || c.getAttribute(attribute)));
  return found.find((c) => !c.prefix) ?? found[0];
}


// CHILD TEXT READER
// Reads the text of the first child with a local name, trimmed.
function childText(node, name) {
  return childNamed(node, name)?.textContent.trim() ?? "";
}


// ATOM LINK FINDER
// Finds an entry's page among its links: the "alternate" one, else the first.
function atomLink(node) {
  const links = [...node.children].filter((c) => c.localName === "link" && c.getAttribute("href"));
  const page = links.find((c) => /^(alternate)?$/i.test(c.getAttribute("rel")?.trim() ?? ""));
  return (page ?? links[0])?.getAttribute("href") ?? "";
}


// SITE LINK FINDER
// Finds the page a feed belongs to, not the feed's link to itself.
function siteLink(channel, atom, base) {
  if (atom) {
    const page = [...channel.children].find((c) => c.localName === "link" &&
      /^(alternate)?$/i.test(c.getAttribute("rel")?.trim() ?? ""));
    return absolute(page?.getAttribute("href"), base);
  }
  const page = [...channel.children].find((c) => c.localName === "link" && !c.prefix);
  return absolute(page?.textContent, base);
}


// LINK RESOLVER
// Resolves a link against `base`, or "" when it is not a web URL.
function absolute(link, base) {
  const text = link?.trim();
  if (!text) return "";
  try {
    const url = new URL(text, base || undefined);
    return webUrl(url.href) && url.href;
  } catch {
    return "";
  }
}



// =============================================================================
// TEXT
// =============================================================================


// DOCTYPE STRIPPER
// Strips a document type declaration, whose entities could expand a small feed
// without limit, or returns `text` unchanged when it has none.
//
// Example: '<?xml version="1.0"?><!DOCTYPE rss [<!ENTITY a "b">]><rss/>'
// gives '<?xml version="1.0"?><rss/>'.
export function stripDoctype(text) {
  // Only space, comments and instructions may come before it.
  const before = /^\uFEFF?(?:\s+|<!--[^]*?-->|<\?[^]*?\?>)*/.exec(text)[0].length;
  if (!text.startsWith("<!DOCTYPE", before)) return text;
  // A "]" or ">" inside a string, comment or instruction ends nothing.
  const token = /"[^"]*"|'[^']*'|<!--[^]*?-->|<\?[^]*?\?>|[[\]>]/g;
  token.lastIndex = before + 9;
  let subset = false;
  for (let match; (match = token.exec(text));) {
    if (match[0] === "[") subset = true;
    else if (match[0] === "]") subset = false;
    else if (match[0] === ">" && !subset) return text.slice(0, before) + text.slice(token.lastIndex);
  }
  return text;
}


// TAG STRIPPER
// Strips HTML tags, with a space for any that breaks a line, and drops
// comments, scripts and styles whole.
function stripTags(html) {
  return html
    .replace(/<!--[^]*?(-->|$)/g, " ")
    .replace(/<(script|style)\b[^]*?(<\/\1\s*>|$)/gi, " ")
    .replace(/<\/?([a-z][a-z0-9]*)[^>]*>/gi, (_, name) => (INLINE.has(name.toLowerCase()) ? "" : " "))
    .replace(/<[!?][^>]*>/g, " ");
}


// ENTITY DECODER
// Decodes the common named entities and every numeric one.
function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6});/gi, (whole, name) => {
    if (name[0] !== "#") return ENTITIES[name] ?? whole;
    const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    const valid = code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff);
    return valid ? String.fromCodePoint(code) : whole;
  });
}


// HTML TO TEXT CONVERTER
// Converts a description's HTML to one line of plain text.
export function htmlToText(html) {
  const text = decodeEntities(stripTags(html.slice(0, MAX_HTML)));
  // A feed escaped twice shows its tags only once decoded.
  const again = stripTags(text);
  return (again === text ? text : decodeEntities(again)).replace(/[\s\u00a0]+/g, " ").trim();
}
