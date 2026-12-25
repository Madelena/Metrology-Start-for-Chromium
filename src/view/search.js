// =============================================================================
// SEARCH BOX
// =============================================================================
// Finds tiles and bookmarks as you type, or hands the text to the browser's own
// search engine.

import { faviconUrl, openPage } from "../live/browser.js";
import { tileKind, tileTarget } from "../model/layout.js";
import { getLayout } from "../state.js";
import { t } from "../text.js";
import { el } from "./dom.js";
import { icon } from "./icons.js";
import { iconLook } from "./look.js";
import { shownPage } from "./pages.js";
import { cardIsOpen } from "./settings-card.js";
import { currentTile, focusTile } from "./surface.js";
import { tileIcon, tileName } from "./tile-icon.js";
import { tileLink } from "./tile.js";

const MOST_TILES = 5, MOST_BOOKMARKS = 7;
const NO_MATCH = 3;

let input = null, results = null;
let options = [], chosen = -1, asked = 0, finding = null;


// THE SEARCH BOX MAKER
// Makes the search box and its list of results.
export function searchBox() {
  input = el("input", {
    type: "text", role: "combobox", placeholder: t("searchHint"), "aria-label": t("search"),
    "aria-expanded": "false", "aria-controls": "results", "aria-autocomplete": "list",
    autocomplete: "off", spellcheck: "false",
    oninput: startFinding, onfocus: () => input.value && startFinding(), onkeydown: onKey,
  });
  results = el("div", { id: "results", class: "popup", role: "listbox", "aria-label": t("search"), hidden: true,
    // Pressing a result must not take focus, and so close the list, first.
    onpointerdown: (event) => event.preventDefault() });
  const box = el("div", { id: "search", role: "search" }, el("label", { class: "field" }, icon("search"), input), results);
  input.addEventListener("blur", close);
  document.addEventListener("keydown", typeAnywhere);
  return box;
}


// STRAY TYPING CATCHER
// Sends what is typed on the start page, outside any text box, to the search
// box.
function typeAnywhere(event) {
  if (event.key.length !== 1 || event.key === " " || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.isComposing || shownPage() !== "start" || cardIsOpen()) return;
  if (event.target.closest("input, select, textarea, .menu")) return;
  input.focus();
}


// FINDING STARTER
// Starts finding what is typed, keeping the promise for an Enter that comes
// before the results do.
function startFinding() {
  finding = find();
}


// MATCH RANKER
// Ranks how well a tile matches what is typed, from 0 for a name that starts
// with it to 2 for an address that has it, or gives NO_MATCH.
function rankMatch(tile, text) {
  const words = text.toLowerCase().split(/\s+/), name = tileName(tile).toLowerCase();
  const address = tileKind(tile) === "url" ? tileTarget(tile).replace(/^https?:\/\/(www\.)?/i, "").toLowerCase() : "";
  if (!words.every((word) => name.includes(word) || address.includes(word))) return NO_MATCH;
  if (name.startsWith(words.join(" "))) return 0;
  return words.every((word) => name.includes(word)) ? 1 : 2;
}


// THE FINDER
// Finds the tiles and bookmarks that match what is typed, and lists them above
// the web search, the best match first.
async function find() {
  const text = input.value.trim();
  const turn = ++asked;
  if (!text) {
    close();
    return;
  }
  const tiles = getLayout().groups.flatMap((group) => group.tiles)
    .filter((tile) => tileKind(tile) !== "notice").map((tile) => ({ tile, rank: rankMatch(tile, text) }))
    .filter(({ rank }) => rank < NO_MATCH).sort((a, b) => a.rank - b.rank).slice(0, MOST_TILES).map(({ tile }) => tile);
  const bookmarks = chrome.bookmarks
    ? (await chrome.bookmarks.search(text)).filter((item) => /^https?:/.test(item.url ?? "")).slice(0, MOST_BOOKMARKS) : [];
  // Typing goes on while the browser searches.
  if (turn !== asked) return;
  options = [
    ...tiles.map((tile) => ({ name: tileName(tile), picture: tileIcon(tile, iconLook()), section: t("tiles"), run: (newTab) => {
      const link = tileLink(tile);
      if (link) openPage(link, newTab);
      else focusTile(tile.key);
    } })),
    ...bookmarks.map(({ title, url }) => ({
      name: title || url, where: new URL(url).hostname, section: t("bookmarks"),
      picture: el("img", { src: faviconUrl(url, 32), alt: "" }), run: (newTab) => openPage(url, newTab),
    })),
    { name: t("searchWeb", text), picture: icon("search"), run: (newTab) => searchWeb(text, newTab) },
  ];
  draw();
}


// RESULT DRAWER
// Draws the results under the heading of their section, with the first chosen.
function draw() {
  let section = "";
  results.replaceChildren(...options.flatMap((option, i) => {
    const node = el("div", { class: "option", role: "option", id: "option-" + i, "aria-selected": "false",
      onclick: (event) => choose(i, event.ctrlKey || event.metaKey) },
    option.picture, el("span", { text: option.name }), option.where && el("span", { class: "where", text: option.where }));
    const heading = option.section && option.section !== section && el("h2", { text: option.section, role: "presentation" });
    section = option.section;
    return heading ? [heading, node] : [node];
  }));
  results.hidden = false;
  input.setAttribute("aria-expanded", "true");
  select(0);
}


// RESULT SELECTOR
// Marks one result as chosen, the one Enter opens.
function select(index) {
  chosen = index;
  options.forEach((_, i) => {
    const node = document.getElementById("option-" + i);
    node.setAttribute("aria-selected", String(i === index));
    if (i === index) node.scrollIntoView({ block: "nearest" });
  });
  input.setAttribute("aria-activedescendant", "option-" + index);
}


// RESULT CHOOSER
// Does what a result does and puts the box away.
function choose(index, newTab) {
  const option = options[index];
  input.value = "";
  close();
  option.run(newTab);
}


// WEB SEARCHER
// Searches the web with the engine chosen in the browser.
function searchWeb(text, newTab) {
  chrome.search.query({ text, disposition: newTab ? "NEW_TAB" : "CURRENT_TAB" });
}


// RESULT CLOSER
// Closes the list of results.
function close() {
  asked++;
  results.hidden = true;
  results.replaceChildren();
  options = [];
  chosen = -1;
  input.setAttribute("aria-expanded", "false");
  input.removeAttribute("aria-activedescendant");
}


// SEARCH KEY HANDLER
// Moves through the results or opens the chosen one; Escape clears the box,
// then goes back to the tiles.
function onKey(event) {
  const text = input.value.trim();
  if (event.key === "Enter" && text && !event.isComposing) {
    const newTab = event.ctrlKey || event.altKey;
    finding.then(() => options.length && choose(chosen, newTab));
  } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && options.length) {
    const step = event.key === "ArrowDown" ? 1 : -1;
    select((chosen + step + options.length) % options.length);
  } else if (event.key === "ArrowDown" && currentTile()) {
    focusTile(currentTile());
  } else if (event.key === "Escape") {
    if (text) {
      input.value = "";
      close();
    } else if (currentTile()) focusTile(currentTile());
  } else return;
  event.preventDefault();
}
