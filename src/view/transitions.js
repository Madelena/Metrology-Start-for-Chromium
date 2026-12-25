// =============================================================================
// TRANSITIONS
// =============================================================================
// Brings the tiles in as the page opens, and turns a tile into a full page as
// it launches one.

import { el, lessMotion } from "./dom.js";
import { iconLook } from "./look.js";
import { tileIcon } from "./tile-icon.js";

// How each tile style moves; docs/design-spec.md lists the same numbers.
const STYLES = {
  // Tiles come in from the right, and turn over as they launch.
  metro: {
    from: { x: 80, y: 0, scale: 0.9 }, enter: 350, spread: 250, enterEase: "cubic-bezier(.1, .9, .2, 1)",
    turn: -180, launch: 450, leave: 300, launchEase: "cubic-bezier(.45, 0, .15, 1)",
  },
  // Tiles rise into place, and only grow as they launch.
  fluent: {
    from: { x: 0, y: 48, scale: 1 }, enter: 400, spread: 120, enterEase: "cubic-bezier(.1, .9, .2, 1)",
    turn: 0, launch: 350, leave: 200, launchEase: "cubic-bezier(.2, .8, .2, 1)",
  },
};

// How long to wait for a page before bringing the tiles back, as a link may
// turn out to be a download.
const GIVE_UP = 10000;

let launched = null;


// STYLE MOTION GETTER
// Gets the motion of the tile style now shown.
const motion = () => STYLES[document.documentElement.dataset.tileStyle] ?? STYLES.metro;


// THE TILE ENTERER
// Enters the tiles and group names on `surface`, those nearest the left first.
export function enterTiles(surface) {
  if (lessMotion() || document.hidden) return;
  const { from, enter, spread, enterEase } = motion();
  const right = surface.scrollWidth, bottom = surface.scrollHeight;
  const { left: startX, top: startY } = surface.getBoundingClientRect();
  // All are measured before any moves, so the page is laid out only once.
  const boxes = [...surface.querySelectorAll(".tile, .group-header")]
    .map((node) => ({ node, box: node.getBoundingClientRect() }))
    .filter(({ box }) => box.left < innerWidth && box.top < innerHeight);
  for (const { node, box } of boxes) {
    // Starting past the last tile would make a scroll bar flash up.
    const x = Math.max(0, Math.min(from.x, right - (box.right - startX)));
    const y = Math.max(0, Math.min(from.y, bottom - (box.bottom - startY)));
    node.animate(
      { transform: [`translate(${x}px, ${y}px) scale(${from.scale})`, "none"], opacity: [0, 1] },
      { id: "enter", duration: enter, delay: (Math.max(0, box.left) / innerWidth) * spread, easing: enterEase, fill: "backwards" });
  }
}


// THE TILE LAUNCHER
// Launches a tile: grows it over the page and calls `open` just before it has
// finished, so that the page it opens is already on its way.
export function launchTile({ tile, el: node }, open) {
  if (launched) return;
  if (lessMotion()) {
    open();
    return;
  }
  const { turn, launch, leave, launchEase } = motion();
  const box = node.getBoundingClientRect();
  const look = iconLook(tile);
  // Both sides show the icon, as the tile is seen from behind until it turns.
  const sides = ["front", "back"].map((side) => el("div", { class: `side ${side}` }, tileIcon(tile, look)));
  const page = el("div", { id: "launch", "aria-hidden": "true", style: { "--launch-fill": look.fill, "--tile-text": getComputedStyle(node).color } },
    turn ? sides : sides[0]);
  document.body.append(page);
  document.getElementById("start-page").classList.add("launching");
  node.classList.add("launched");
  page.animate({
    inset: [`${box.top}px ${innerWidth - box.right}px ${innerHeight - box.bottom}px ${box.left}px`, "0px"],
    borderRadius: [getComputedStyle(node.querySelector(".plate")).borderRadius, "0px"],
    transform: [`perspective(2000px) rotateY(${turn}deg)`, "perspective(2000px) rotateY(0deg)"],
  }, { duration: launch, easing: launchEase });
  launched = { page, node, timers: [setTimeout(open, leave), setTimeout(endLaunch, GIVE_UP)] };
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
