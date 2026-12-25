// =============================================================================
// TRANSITIONS
// =============================================================================
// Brings the tiles in as the page opens, and turns a tile into a full page as
// it launches one.

import { el, lessMotion } from "./dom.js";
import { iconLook } from "./look.js";
import { tileIcon } from "./tile-icon.js";

// Where tiles come in from, how long each takes, and how much later the last
// one starts, as in docs/design-spec.md.
const FROM = { x: 80, scale: 0.9 }, ENTER = 350, SPREAD = 250;
const ENTER_EASE = "cubic-bezier(.1, .9, .2, 1)";
// How long a launch takes, and when it asks for the page.
const LAUNCH = 450, LEAVE = 300;
const LAUNCH_EASE = "cubic-bezier(.45, 0, .15, 1)";

// How long to wait for a page before bringing the tiles back, as a link may
// turn out to be a download.
const GIVE_UP = 10000;

let launched = null;


// THE TILE ENTERER
// Enters the tiles and group names on `surface`, those nearest the left first.
export function enterTiles(surface) {
  if (lessMotion() || document.hidden) return;
  const right = surface.scrollWidth, { left } = surface.getBoundingClientRect();
  // All are measured before any moves, so the page is laid out only once.
  const boxes = [...surface.querySelectorAll(".tile, .group-header")]
    .map((node) => ({ node, box: node.getBoundingClientRect() }))
    .filter(({ box }) => box.left < innerWidth && box.top < innerHeight);
  for (const { node, box } of boxes) {
    // Starting past the last tile would make a scroll bar flash up.
    const x = Math.max(0, Math.min(FROM.x, right - (box.right - left)));
    node.animate(
      { transform: [`translateX(${x}px) scale(${FROM.scale})`, "none"], opacity: [0, 1] },
      { id: "enter", duration: ENTER, delay: (Math.max(0, box.left) / innerWidth) * SPREAD, easing: ENTER_EASE, fill: "backwards" });
  }
}


// THE TILE LAUNCHER
// Launches a tile: turns it over as it grows over the page, and calls `open`
// just before it has finished, so that what it opens is already on its way.
export function launchTile({ tile, el: node }, open) {
  if (launched) return;
  if (lessMotion()) {
    open();
    return;
  }
  const box = node.getBoundingClientRect();
  const look = iconLook(tile);
  // Both sides show the icon, as the tile is seen from behind until it turns.
  const sides = ["front", "back"].map((side) => el("div", { class: `side ${side}` }, tileIcon(tile, look)));
  const page = el("div", { id: "launch", "aria-hidden": "true", style: { "--launch-fill": look.fill, "--tile-text": getComputedStyle(node).color } }, sides);
  document.body.append(page);
  document.getElementById("start-page").classList.add("launching");
  node.classList.add("launched");
  page.animate({
    inset: [`${box.top}px ${innerWidth - box.right}px ${innerHeight - box.bottom}px ${box.left}px`, "0px"],
    borderRadius: [getComputedStyle(node.querySelector(".plate")).borderRadius, "0px"],
    transform: ["perspective(2000px) rotateY(-180deg)", "perspective(2000px) rotateY(0deg)"],
  }, { duration: LAUNCH, easing: LAUNCH_EASE });
  launched = { page, node, timers: [setTimeout(open, LEAVE), setTimeout(endLaunch, GIVE_UP)] };
}


// LAUNCH ENDER
// Ends a launch that led nowhere, bringing the tiles back.
function endLaunch() {
  if (!launched) return;
  launched.timers.forEach(clearTimeout);
  launched.page.remove();
  launched.node.classList.remove("launched");
  document.getElementById("start-page").classList.remove("launching");
  launched = null;
}


// LAUNCH WATCHER
// Watches for what calls a launch off: Escape, which also stops the browser
// loading, and coming back to this page.
export function watchLaunches() {
  addEventListener("keydown", (event) => event.key === "Escape" && endLaunch());
  addEventListener("pageshow", endLaunch);
}
