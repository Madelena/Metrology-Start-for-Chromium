// =============================================================================
// BING'S DAILY PICTURE
// =============================================================================
// Fetches the picture of the day from Bing's home page, with its credit.

import { keepPicture } from "../model/store.js";
import { webUrl } from "../model/links.js";
import { fetchBytes, fetchText, LiveError } from "./http.js";


// THE DAILY PICTURE FETCHER
// Fetches today's picture from `site`, keeping `old` when it is still today's.
export async function fetchBing(site, old) {
  const { text } = await fetchText(`${site}HPImageArchive.aspx?` + new URLSearchParams({
    format: "js", idx: "0", n: "1", mkt: navigator.language,
  }));
  const found = readArchive(text, site);
  if (old?.name === found.name) return old;
  const large = screen.width * devicePixelRatio > 1920 ? "UHD" : "1920x1080";
  const { bytes, type } = await fetchBytes(`${found.url}_${large}.jpg`);
  if (!type.startsWith("image/")) throw new LiveError("format");
  const image = await keepPicture(new Blob([bytes], { type }), "bing-" + found.name);
  return { image, name: found.name, title: found.title, credit: found.credit, link: found.link };
}


// ARCHIVE READER
// Reads Bing's list of pictures: the first one's URL without its size, its date
// as a `name`, and what to say about it.
export function readArchive(text, site) {
  let picture;
  try {
    [picture] = JSON.parse(text).images;
  } catch {
    throw new LiveError("format");
  }
  const { urlbase = "", startdate = "", title = "", copyright = "", copyrightlink = "" } = picture ?? {};
  if (!/^\/th\?id=[\w.-]+$/.test(urlbase) || !/^\d{8}$/.test(startdate)) throw new LiveError("format");
  // Bing gives a link of "javascript:void(0)" when it has none.
  const link = /^https:/.test(copyrightlink) ? webUrl(copyrightlink) : "";
  return { url: new URL(urlbase, site).href, name: startdate, title: String(title), credit: String(copyright), link };
}
