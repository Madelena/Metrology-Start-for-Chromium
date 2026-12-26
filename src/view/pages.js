// =============================================================================
// PAGES
// =============================================================================
// Pans the tiles, and moves between them and All bookmarks, by the buttons or
// by pulling past the end of the tiles.

import { closeFilter, renderBookmarks } from "./bookmarks-page.js";
import { lessMotion } from "./dom.js";
import { isDragging } from "./drag.js";
import { currentTile, focusTile } from "./surface.js";

// Wheel events further apart than this begin a new gesture. A finger takes up
// to 300ms to go back for another turn of the wheel, which must not count as
// one.
const GESTURE_GAP = 350;
// How far past the end to scroll, and how long to wait before springing back.
const THRESHOLD = 240, SPRING_WAIT = 180;
const MOST_SHOWN = 160;
// A finger moves less than a wheel scrolls.
const TOUCH_GAIN = 2;

let pages = null, surface = null, list = null;
let page = "start";
let pulled = 0;
let springTimer = 0;
// Starting at 0 would ignore a scroll made as soon as the tab opens.
let gesture = { last: -Infinity, pulls: false, spent: false };
let panTarget = 0, panned = 0;


// PAGE STARTER
// Starts listening for wheels and touches on both pages.
export function startPages() {
  pages = document.getElementById("pages");
  surface = document.getElementById("surface");
  list = document.getElementById("bookmarks-list");
  pages.addEventListener("wheel", onWheel, { passive: false });
  startTouch();
  // While Vertical, the bar below the tiles only shows at their end.
  document.getElementById("bottom-bar").addEventListener("focusin", () => {
    if (document.documentElement.dataset.scroll === "vertical") surface.scrollTop = surface.scrollHeight;
  });
  // Focusing something on the hidden page would scroll it into view.
  pages.addEventListener("scroll", () => (pages.scrollTop = 0));
}


// SHOWN PAGE GETTER
// Gets which page is showing, "start" or "bookmarks".
export const shownPage = () => page;


// THE PAGE SHOWER
// Slides to a page and moves the keyboard's focus there.
export function showPage(name) {
  settle();
  if (name === page) return;
  page = name;
  const bookmarks = name === "bookmarks";
  if (bookmarks) {
    closeFilter();
    renderBookmarks();
  }
  document.getElementById("start-page").inert = bookmarks;
  document.getElementById("bookmarks-page").inert = !bookmarks;
  pages.classList.toggle("bookmarks", bookmarks);
  if (bookmarks) document.getElementById("to-start").focus({ preventScroll: true, focusVisible: false });
  else if (currentTile()) focusTile(currentTile());
}



// =============================================================================
// PULLING
// =============================================================================


// PULL ADDER
// Adds to the pull, drawing less of it the further it goes, and changes page
// once it is past the threshold unless `hold` is set; returns whether it is.
function pull(amount, hold = false) {
  pulled = Math.max(0, pulled + amount);
  const past = pulled >= THRESHOLD;
  if (past && !hold) {
    turnPage();
    return true;
  }
  if (!lessMotion()) {
    pages.classList.add("pulling");
    pages.style.setProperty("--pull", MOST_SHOWN * (1 - Math.exp(-pulled / THRESHOLD)));
  }
  return past;
}


// PAGE TURNER
// Turns to the other page.
const turnPage = () => showPage(page === "start" ? "bookmarks" : "start");


// PULL SETTLER
// Lets go of the pull, so the page springs back or slides on.
function settle() {
  clearTimeout(springTimer);
  pulled = 0;
  pages.classList.remove("pulling");
  pages.style.removeProperty("--pull");
}


// END CHECKER
// Checks whether scrolling can go no further toward the other page.
function atEnd() {
  if (page === "bookmarks") return list.scrollTop <= 0;
  return document.documentElement.dataset.scroll === "vertical"
    ? surface.scrollTop >= surface.scrollHeight - surface.clientHeight - 1
    : surface.scrollLeft >= surface.scrollWidth - surface.clientWidth - 1;
}


// WHEEL HANDLER
// Pans or pulls. A pull only starts with a new gesture made at the end, so the
// momentum of a fast scroll stops there.
function onWheel(event) {
  if (event.ctrlKey || isDragging() || event.target.closest(".popup")) return;
  const scale = [1, 40, innerHeight][event.deltaMode];
  const down = event.deltaY * scale;
  const now = performance.now();
  if (now - gesture.last > GESTURE_GAP) gesture = { pulls: atEnd(), spent: false };
  gesture.last = now;
  if (gesture.spent) {
    event.preventDefault();
    return;
  }
  const toward = page === "start" ? down : -down;
  if ((gesture.pulls && toward > 0 && Math.abs(event.deltaY) > Math.abs(event.deltaX)) || pulled) {
    event.preventDefault();
    clearTimeout(springTimer);
    if (pull(toward)) gesture.spent = true;
    else springTimer = setTimeout(settle, SPRING_WAIT);
    return;
  }
  if (page === "start" && document.documentElement.dataset.scroll !== "vertical" && !event.shiftKey && Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
    event.preventDefault();
    pan(down);
  }
}


// SIDEWAYS PANNER
// Pans the tiles sideways: smoothly for the large steps of a mouse wheel, and
// directly for a touchpad's small ones.
function pan(amount) {
  const now = performance.now();
  // Steps that come before the last one has finished add up.
  const from = now - panned < 300 ? panTarget : surface.scrollLeft;
  panned = now;
  panTarget = Math.max(0, Math.min(surface.scrollWidth - surface.clientWidth, from + amount));
  const smooth = Math.abs(amount) >= 50 && !lessMotion();
  surface.scrollTo({ left: panTarget, behavior: smooth ? "smooth" : "instant" });
}


// TOUCH STARTER
// Starts pulling by swipe, which turns the page when the finger lets go.
function startTouch() {
  let from = null;
  pages.addEventListener("touchstart", (event) => {
    const fits = event.touches.length === 1 && atEnd() && !event.target.closest(".popup, input");
    from = fits ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
  }, { passive: true });
  pages.addEventListener("touchmove", (event) => {
    if (!from || isDragging()) return;
    const { clientX: x, clientY: y } = event.touches[0];
    const toward = (page === "start" ? from.y - y : y - from.y) * TOUCH_GAIN;
    if (!pulled && Math.abs(x - from.x) > Math.abs(y - from.y)) {
      from = null;
      return;
    }
    pull(toward - pulled, true);
  }, { passive: true });
  for (const type of ["touchend", "touchcancel"]) {
    pages.addEventListener(type, () => {
      if (from && pulled >= THRESHOLD && type === "touchend") turnPage();
      else if (from) settle();
      from = null;
    });
  }
}
