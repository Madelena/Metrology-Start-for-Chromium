// =============================================================================
// ALL BOOKMARKS
// =============================================================================
// The page below the tiles, which lists every bookmark by folder or A to Z, and
// filters them by what is typed.

import { canOpen, faviconUrl, listFolders, openPage } from "../live/browser.js";
import { askForFeature, hasFeature } from "../live/permissions.js";
import { nearestBox } from "../model/arrange.js";
import { webUrl } from "../model/links.js";
import { t } from "../text.js";
import { addAutoGroup, pinPage } from "./add-tile.js";
import { copyLink } from "./commands.js";
import { el, isStrayTyping, toast } from "./dom.js";
import { icon } from "./icons.js";
import { openMenu } from "./menu.js";
import { shownPage, showPage } from "./pages.js";
import { cardIsOpen, openCard, textBox } from "./settings-card.js";

const LETTERS = ["#", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", "\u2026"];
const KEYS = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
// More than this at once opens only after asking.
const MANY_TABS = 10;

let root = null, list = null, views = null, filter = null;
let folders = [];


// BOOKMARKS PAGE MOUNTER
// Mounts the page's header and its empty list.
export function mountBookmarks(section) {
  root = section;
  list = el("div", { id: "bookmarks-list" });
  // Makes the button for one of the two views.
  const choice = (name) => el("button", {
    type: "button", "data-view": name, text: t("view_" + name), "aria-pressed": "false",
    onclick: () => {
      localStorage.setItem("bookmarksView", name);
      draw();
    },
  });
  views = el("div", { class: "segmented", role: "group", "aria-label": t("view") }, choice("folders"), choice("letters"));
  filter = filterBox();
  root.append(el("header", {},
    el("button", { type: "button", id: "to-start", class: "round", title: t("backToStart"), "aria-label": t("backToStart"), onclick: () => showPage("start") }, icon("up")),
    el("h1", { class: "page-title", text: t("allBookmarks") }), filter.parentElement, views), list);
  root.setAttribute("aria-label", t("allBookmarks"));
  list.addEventListener("click", onOpen);
  list.addEventListener("auxclick", onOpen);
  list.addEventListener("keydown", onKey);
  root.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    showItemMenu(event.target, { x: event.clientX, y: event.clientY });
  });
  // On the document, as nothing has the focus after a click on empty space.
  document.addEventListener("keydown", onPageKey);
}


// PAGE KEY HANDLER
// Handles typing, which opens the filter, and Escape, which closes one thing at
// a time and then goes back to the tiles.
function onPageKey(event) {
  if (shownPage() !== "bookmarks" || cardIsOpen() || event.defaultPrevented) return;
  const jumping = root.classList.contains("jumping");
  if (event.key === "Escape") {
    if (jumping) closeJumpGrid();
    else if (filter.parentElement.hidden) showPage("start");
    else {
      closeFilter();
      draw();
      (list.querySelector('[tabindex="0"]') ?? document.getElementById("to-start")).focus({ preventScroll: true });
    }
  } else if (isStrayTyping(event) && !jumping && !views.hidden) {
    // The character itself is typed once this has the focus.
    filter.parentElement.hidden = false;
    filter.focus();
  }
}


// FILTER BOX MAKER
// Makes the text box that filters the bookmarks, hidden until something is
// typed.
function filterBox() {
  const input = el("input", {
    type: "search", placeholder: t("filterHint"), "aria-label": t("filterHint"), autocomplete: "off", spellcheck: "false",
    oninput: () => {
      draw();
      list.scrollTop = 0;
    },
    onblur: () => (input.parentElement.hidden = !input.value),
    onkeydown: (event) => {
      const first = list.querySelector(".bookmark");
      if (!first || !["Enter", "ArrowDown"].includes(event.key) || event.isComposing) return;
      event.preventDefault();
      if (event.key === "ArrowDown") first.focus();
      else if (input.value.trim()) openPage(first.href, event.ctrlKey || event.metaKey);
    },
  });
  el("label", { class: "field", id: "filter", hidden: true }, icon("search"), input);
  return input;
}


// FILTER CLOSER
// Closes the filter and forgets what was typed, leaving the list to be drawn.
export function closeFilter() {
  filter.value = "";
  filter.parentElement.hidden = true;
}


// HIDDEN FOLDER READER
// Reads the ids of the hidden folders. They stay out of the layout, as a backup
// would hide other folders in another browser.
function readHidden() {
  try {
    return new Set(JSON.parse(localStorage.getItem("hiddenFolders")));
  } catch {
    return new Set();
  }
}


// FOLDER HIDER
// Hides or shows folders by their ids, and draws the list again.
function setHidden(ids, hide) {
  const hidden = readHidden();
  for (const id of ids) hidden[hide ? "add" : "delete"](id);
  localStorage.setItem("hiddenFolders", JSON.stringify([...hidden]));
  draw();
}


// HIDDEN FOLDER LISTER
// Lists the hidden folders that have bookmarks.
function hiddenFolders() {
  const hidden = readHidden();
  return folders.filter(({ id, items }) => hidden.has(id) && items.length);
}


// BOOKMARK MATCHER
// Matches the bookmarks with what is typed in the filter, and returns the
// folders in view that have any, with only those.
function matchingFolders() {
  const words = filter.value.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = ({ title, url }) => words.every((word) => `${title} ${url}`.toLowerCase().includes(word));
  const hidden = readHidden();
  return folders.filter(({ id }) => !hidden.has(id)).map((folder) => ({ ...folder, items: folder.items.filter(matches) })).filter((folder) => folder.items.length);
}


// THE BOOKMARKS RENDERER
// Reads the bookmarks and draws them, or explains the permission they need.
export async function renderBookmarks() {
  if (!await hasFeature("bookmarks")) {
    views.hidden = true;
    list.replaceChildren(el("div", { class: "page-note" }, el("p", { text: t("bookmarksWhy") }),
      el("button", { type: "button", class: "button accent", text: t("allowAccess"), onclick: async () => {
        if (await askForFeature("bookmarks")) renderBookmarks();
      } })));
    return;
  }
  folders = await listFolders();
  draw();
}


// BOOKMARKS REFRESHER
// Reads the bookmarks again when they change while the page is open.
export function refreshBookmarks() {
  if (shownPage() === "bookmarks") renderBookmarks();
}


// LIST DRAWER
// Draws the bookmarks that match the filter in the chosen view, keeping the
// place scrolled to.
function draw() {
  const view = localStorage.getItem("bookmarksView") === "letters" ? "letters" : "folders";
  views.hidden = false;
  for (const node of views.children) node.setAttribute("aria-pressed", String(node.dataset.view === view));
  closeJumpGrid();
  const top = list.scrollTop;
  const typed = filter.value.trim(), shown = matchingFolders();
  const sections = view === "letters" ? letterSections(shown) : folderSections(shown);
  list.classList.toggle("filtered", Boolean(typed));
  const hidden = hiddenFolders().length;
  const note = typed ? t("noMatches", typed) : t(hidden ? "allFoldersHidden" : "noBookmarks");
  list.replaceChildren(...(sections.length ? sections : [el("div", { class: "page-note" }, el("p", { text: note }))]));
  if (hidden) {
    list.append(el("button", {
      type: "button", id: "hidden-folders", class: "button", text: t("hiddenFolders", hidden), "aria-haspopup": "menu", onclick: showHiddenMenu,
    }));
  }
  list.scrollTop = top;
  list.querySelector(".bookmark, .section-name")?.setAttribute("tabindex", "0");
}


// SECTION MAKER
// Makes a heading and the bookmarks under it.
function section(heading, items) {
  return el("section", {}, el("h2", {}, heading), el("div", { class: "bookmark-grid" }, items.map((item) =>
    el("a", {
      class: "bookmark", href: canOpen(item.url) ? item.url : null, title: `${item.title}\n${item.url}`,
      tabindex: "-1", "data-id": item.id, draggable: false,
    }, el("img", { src: faviconUrl(item.url, 32), alt: "", loading: "lazy" }), el("span", { text: item.title || item.url })))));
}


// FOLDER SECTION LISTER
// Lists a section for each folder.
function folderSections(shown) {
  return shown.map(({ id, title, path, items }) => section(
    el("button", { type: "button", class: "section-name", tabindex: "-1", "data-folder": id, "aria-haspopup": "menu" },
      title, path.length > 1 && el("span", { class: "path", text: path.slice(0, -1).join(" / ") })), items));
}


// LETTER FINDER
// Finds which letter a title is listed under: A to Z without accents, "#" for
// digits and symbols, and "…" for other scripts.
function letterOf(title) {
  const first = title.trim().normalize("NFD")[0]?.toUpperCase() ?? "#";
  if (/[A-Z]/.test(first)) return first;
  return /\p{L}/u.test(first) ? "\u2026" : "#";
}


// LETTER SECTION LISTER
// Lists a section for each letter that has bookmarks, in alphabetical order.
function letterSections(shown) {
  const order = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
  const items = shown.flatMap((folder) => folder.items).sort((a, b) => order.compare(a.title || a.url, b.title || b.url));
  const groups = Map.groupBy(items, (item) => letterOf(item.title || item.url));
  return LETTERS.filter((letter) => groups.has(letter)).map((letter) => section(
    el("button", { type: "button", class: "section-name", tabindex: "-1", "data-letter": letter, text: letter, title: t("jumpToLetter") }),
    groups.get(letter)));
}



// =============================================================================
// JUMP GRID
// =============================================================================


// JUMP GRID OPENER
// Opens the grid of letters over the list.
function openJumpGrid() {
  const names = new Set([...list.querySelectorAll("[data-letter]")].map((node) => node.dataset.letter));
  const grid = el("div", { id: "jump-grid", role: "group", "aria-label": t("jumpToLetter") }, LETTERS.map((letter) =>
    el("button", { type: "button", text: letter, disabled: !names.has(letter), onclick: () => {
      closeJumpGrid();
      const name = list.querySelector(`[data-letter="${letter}"]`);
      name.closest("section").scrollIntoView({ block: "start" });
      name.focus({ preventScroll: true });
    } })));
  grid.addEventListener("click", (event) => event.target === grid && closeJumpGrid());
  grid.addEventListener("keydown", (event) => moveFocus(event, [...grid.querySelectorAll("button:enabled")]));
  root.classList.add("jumping");
  list.inert = true;
  root.append(grid);
  grid.querySelector("button:enabled")?.focus({ focusVisible: false });
}


// JUMP GRID CLOSER
// Closes the grid of letters, if it is open.
function closeJumpGrid() {
  root.classList.remove("jumping");
  list.inert = false;
  document.getElementById("jump-grid")?.remove();
}



// =============================================================================
// USING BOOKMARKS
// =============================================================================


// OPEN HANDLER
// Opens what was selected; web pages are links the browser opens by itself.
function onOpen(event) {
  const heading = event.target.closest(".section-name");
  if (heading && event.button === 0) {
    if (heading.dataset.letter) openJumpGrid();
    else showItemMenu(heading);
    return;
  }
  const link = event.target.closest(".bookmark");
  if (!link?.href || /^https?:/.test(link.href) || event.button > 1) return;
  event.preventDefault();
  openPage(link.href, event.ctrlKey || event.metaKey || event.button === 1);
}


// FOCUS MOVER
// Moves focus from one of `nodes` to the nearest in an arrow key's direction.
function moveFocus(event, nodes) {
  const from = event.target.closest("a, button");
  if (!KEYS[event.key] || event.ctrlKey || event.altKey || !nodes.includes(from)) return null;
  event.preventDefault();
  const boxes = new Map(nodes.map((node) => [node.getBoundingClientRect(), node]));
  const start = [...boxes].find(([, node]) => node === from)[0];
  const next = boxes.get(nearestBox(start, [...boxes.keys()], KEYS[event.key]));
  next?.focus();
  return next;
}


// LIST KEY HANDLER
// Moves through the list with the arrow keys, and opens menus.
function onKey(event) {
  if (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) {
    event.preventDefault();
    showItemMenu(event.target);
    return;
  }
  const at = event.target.closest("section");
  // Only the sections either side can hold the nearest one.
  const near = [at?.previousElementSibling, at, at?.nextElementSibling].filter(Boolean);
  const next = moveFocus(event, near.flatMap((node) => [...node.querySelectorAll(".section-name, .bookmark")]));
  if (!next) return;
  for (const node of list.querySelectorAll('[tabindex="0"]')) node.setAttribute("tabindex", "-1");
  next.setAttribute("tabindex", "0");
}


// ITEM MENU SHOWER
// Shows the menu of a bookmark or a folder's heading.
function showItemMenu(target, point) {
  const node = target.closest(".bookmark, [data-folder]");
  if (!node) return;
  const { left, bottom } = node.getBoundingClientRect();
  const { x, y } = point ?? { x: left, y: bottom };
  const items = node.dataset.folder ? folderMenu(folders.find((f) => f.id === node.dataset.folder)) : bookmarkMenu(node.dataset.id);
  openMenu(items, { x, y, owner: node });
}


// BOOKMARK MENU LISTER
// Lists one bookmark's commands.
function bookmarkMenu(id) {
  const { title, url } = folders.flatMap((folder) => folder.items).find((item) => item.id === id);
  return [
    { label: t("openNewTab"), glyph: "newTab", disabled: !canOpen(url), run: () => openPage(url, true) },
    { label: t("pinToStart"), glyph: "pin", disabled: !webUrl(url), run: () => {
      pinPage(url, title);
      toast(t("pinned"), [t("showStart"), () => showPage("start")]);
    } },
    { label: t("copyLink"), glyph: "link", run: () => copyLink(url) },
    null,
    { label: t("editMenu"), glyph: "edit", run: () => editBookmark(id, title, url) },
    { label: t("deleteMenu"), glyph: "delete", run: () => deleteBookmark(id, title || url) },
  ];
}


// FOLDER MENU LISTER
// Lists one folder's commands.
function folderMenu({ id, title, items }) {
  const urls = items.map((item) => item.url).filter(canOpen);
  const openAll = () => urls.forEach((url) => openPage(url, true));
  return [
    { label: t("openAll", urls.length), glyph: "newTab", disabled: !urls.length, run: () => {
      if (urls.length <= MANY_TABS) openAll();
      else confirm(t("openAllTitle", urls.length), t("openAllNote", title), t("open"), openAll);
    } },
    { label: t("pinToStart"), glyph: "pin", run: () => {
      addAutoGroup("bookmarks", undefined, id);
      toast(t("pinned"), [t("showStart"), () => showPage("start")]);
    } },
    null,
    { label: t("hideFolder"), glyph: "remove", run: () => hideFolder(id, title) },
  ];
}


// FOLDER HIDE COMMAND
// Hides a folder, moves the focus to the one that takes its place, and offers
// to undo it.
function hideFolder(id, title) {
  const names = () => [...list.querySelectorAll("[data-folder]")];
  const place = names().findIndex((node) => node.dataset.folder === id);
  setHidden([id], true);
  (names()[place] ?? names().at(-1) ?? document.getElementById("hidden-folders"))?.focus({ preventScroll: true, focusVisible: false });
  toast(t("folderHidden", title), [t("undo"), () => showFolders([id])]);
}


// FOLDER SHOWER
// Shows hidden folders again, and goes to the first of them.
function showFolders(ids) {
  setHidden(ids, false);
  const name = list.querySelector(`[data-folder="${ids[0]}"]`);
  name?.closest("section").scrollIntoView({ block: "nearest" });
  (name ?? list.querySelector('[tabindex="0"]'))?.focus({ preventScroll: true, focusVisible: false });
}


// HIDDEN MENU SHOWER
// Shows the menu of hidden folders, each of which can be shown again.
function showHiddenMenu({ currentTarget: owner }) {
  const hidden = hiddenFolders(), { left, bottom } = owner.getBoundingClientRect();
  const items = hidden.map(({ id, title }) => ({ label: t("showFolder", title), glyph: "show", run: () => showFolders([id]) }));
  if (hidden.length > 1) items.push(null, { label: t("showAllFolders"), glyph: "show", run: () => showFolders(hidden.map(({ id }) => id)) });
  openMenu(items, { x: left, y: bottom, owner });
}


// CONFIRMER
// Asks before doing something that is hard to undo.
function confirm(title, note, submit, run) {
  openCard({ title, submit, onSubmit: () => void run(), fill: (rows) => rows.row({ label: note }) });
}


// BOOKMARK EDITOR
// Opens a small dialog to change a bookmark's name and URL.
function editBookmark(id, title, url) {
  const next = { title, url };
  openCard({
    title: t("editBookmark"),
    onSubmit: () => void chrome.bookmarks.update(id, next),
    fill: (rows) => {
      rows.row({ label: t("name"), below: true, control: textBox({ value: title, commit: (text) => void (next.title = text.trim()) }) });
      rows.row({ label: t("link"), below: true, control: textBox({ value: url, commit: (text) => {
        if (!URL.canParse(text.trim())) return t("badBookmark");
        next.url = text.trim();
        return "";
      } }) });
    },
  });
}


// BOOKMARK DELETER
// Asks, then deletes a bookmark from the browser.
function deleteBookmark(id, title) {
  confirm(t("deleteTitle"), title, t("deleteSubmit"), () => chrome.bookmarks.remove(id));
}
