// =============================================================================
// LINKS
// =============================================================================
// Checks and cleans the URLs people type or import, before they reach a tile.


// WEB URL READER
// Reads `text` as a web page's URL, adding https:// to a bare domain; returns
// "" when it is neither http nor https.
export function webUrl(text) {
  let url = String(text ?? "").trim();
  if (!url) return "";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(url) || /^[^/:]+:\d+(\/|$)/.test(url)) {
    if (!/^(localhost|[^\s/]+\.[^\s/.]+)(:\d+)?([/?#]|$)/i.test(url)) return "";
    url = "https://" + url;
  }
  try {
    const parsed = new URL(url);
    return /^https?:$/.test(parsed.protocol) && parsed.hostname ? parsed.href : "";
  } catch {
    return "";
  }
}


// CALENDAR URL READER
// Reads `text` as an ICS calendar's URL, turning webcal:// into https://;
// returns "" for anything not encrypted, as these links often hold a secret.
export function calendarUrl(text) {
  const url = webUrl(String(text ?? "").trim().replace(/^webcals?:\/\//i, "https://"));
  if (!url) return "";
  const { protocol, hostname } = new URL(url);
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(hostname);
  return protocol === "https:" || local ? url : "";
}


// HOST NAMER
// Names a URL's host without its "www.", the only part of a calendar link that
// may be shown.
export function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}


// ORIGIN PATTERN MAKER
// Makes the match pattern that chrome.permissions takes for a URL's site.
//
// Example: "https://example.com:8080/feed.xml" gives "https://example.com/*",
// as a pattern with no port covers every port.
export function originPattern(url) {
  const { protocol, hostname } = new URL(url);
  return `${protocol}//${hostname}/*`;
}
