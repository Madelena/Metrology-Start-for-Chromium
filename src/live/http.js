// =============================================================================
// HTTP
// =============================================================================
// Fetches text from other sites without cookies, with limits on time and size.

const MAX_BYTES = 12 * 1024 * 1024;
const TIMEOUT = 20000;


// LIVE ERROR
// Names why a source could not be read: "permission", "network", "blocked" or
// "format".
export class LiveError extends Error {
  constructor(reason) {
    super(reason);
    this.reason = reason;
  }
}


// THE FETCHER
// Fetches a URL and returns its body as bytes, with its type and final URL.
export async function fetchBytes(url) {
  let response;
  try {
    response = await fetch(url, {
      credentials: "omit",
      cache: "no-cache",
      signal: AbortSignal.timeout(TIMEOUT),
    });
    // Cloudflare's bot check, which a fetch can never pass.
    if (response.headers.get("cf-mitigated") === "challenge") throw new LiveError("blocked");
    if (!response.ok) throw new LiveError("network");
    const parts = [];
    let size = 0;
    for await (const part of response.body) {
      size += part.length;
      if (size > MAX_BYTES) throw new LiveError("format");
      parts.push(part);
    }
    const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
    return { bytes, type: response.headers.get("content-type") ?? "", url: response.url };
  } catch (error) {
    throw error instanceof LiveError ? error : new LiveError("network");
  }
}


// TEXT FETCHER
// Fetches a URL as text, in the encoding its header or first line names.
export async function fetchText(url) {
  const { bytes, type, url: finalUrl } = await fetchBytes(url);
  return { text: decodeText(bytes, type), type, url: finalUrl };
}


// TEXT DECODER
// Decodes bytes by the charset in their content type, XML declaration or HTML
// meta tag, else as UTF-8.
export function decodeText(bytes, type = "") {
  const start = new TextDecoder("latin1").decode(bytes.subarray(0, 1024));
  const named = /charset=["']?([\w-]+)/i.exec(type) ??
    /<\?xml[^>]*encoding=["']([\w-]+)/i.exec(start) ??
    /<meta[^>]*charset=["']?([\w-]+)/i.exec(start);
  try {
    return new TextDecoder(named?.[1] ?? "utf-8").decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}
