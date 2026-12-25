// =============================================================================
// ICONS
// =============================================================================
// The interface's and weather tile's icons, drawn as strokes on a 24px grid.

const SVG = "http://www.w3.org/2000/svg";

const CLOUD = "M7 17.5a3.8 3.8 0 0 1-.5-7.6 5.6 5.6 0 0 1 10.8-1 4.3 4.3 0 0 1-.4 8.6Z";
const HIGH_CLOUD = "M7 14.5a3.8 3.8 0 0 1-.5-7.6 5.6 5.6 0 0 1 10.8-1 4.3 4.3 0 0 1-.4 8.6Z";
const LOW_CLOUD = "M8 20a3.2 3.2 0 0 1-.4-6.4 4.7 4.7 0 0 1 9.1-.8 3.6 3.6 0 0 1-.3 7.2Z";

// A dot, which a stroke of no length would draw too small.
const dot = (x, y) => `M${x - 0.5} ${y}a.5.5 0 1 0 1 0 .5.5 0 1 0-1 0`;
const dots = (...points) => points.map(([x, y]) => dot(x, y)).join("");

// Each icon's path, or its parts as a class, which styles/tiles.css colors on
// the weather tile, and a path.
const PATHS = {
  add: "M12 5v14M5 12h14",
  bookmark: "M6.5 4h11v16L12 15.8 6.5 20Z",
  calendar: "M4.5 6h15v13.5h-15ZM4.5 10h15M8.5 3.5V6M15.5 3.5V6",
  check: "M5 12.5 10 17.5 19.5 7",
  chevron: "M8 10l4 4 4-4",
  clock: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM12 7.5V12l3.2 2",
  close: "M6 6l12 12M18 6 6 18",
  down: "M12 4.5v15M5.5 13l6.5 6.5 6.5-6.5",
  folder: "M3.5 6h6l2 2.5h9V19h-17Z",
  forward: "M10 8l4 4-4 4",
  globe: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17",
  grip: dots([9, 6], [15, 6], [9, 12], [15, 12], [9, 18], [15, 18]),
  history: "M4.5 5v4.5H9M4.8 9.5A8 8 0 1 1 4 12M12 8v4.2l2.8 1.8",
  more: dots([5.5, 12], [12, 12], [18.5, 12]),
  rss: `M5 5a14 14 0 0 1 14 14M5 11a8 8 0 0 1 8 8${dot(6, 18)}`,
  search: "M10.5 4.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12ZM15 15l5 5",
  star: "M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7L12 17l-5.1 2.7 1-5.7-4.1-4 5.7-.8Z",
  up: "M12 19.5v-15M5.5 11 12 4.5l6.5 6.5",

  sunny: [["sun", "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"]],
  night: [["sun", "M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z"]],
  partlyDay: [["", LOW_CLOUD], ["sun", "M5.6 11.2a3.7 3.7 0 1 1 6.6-3.1M8.8 2.5V4M3.3 4.8l1.1 1.1M1.5 10H3M14.3 4.8l-1.1 1.1"]],
  partlyNight: [["", LOW_CLOUD], ["sun", "M5 11.5A5.5 5.5 0 0 1 9 3a5.6 5.6 0 0 0 4.5 6.6"]],
  cloudy: CLOUD,
  fog: `${HIGH_CLOUD}M5 17.5h14M8 20.5h8`,
  drizzle: [["", HIGH_CLOUD], ["drop", "M9 17.5v1M13 17.5v1M11 20.5v1"]],
  rain: [["", HIGH_CLOUD], ["drop", "M8.5 17l-1.2 3.5M12.5 17l-1.2 3.5M16.5 17l-1.2 3.5"]],
  sleet: [["", HIGH_CLOUD], ["drop", `M8.5 17l-1.2 3.5M16.5 17l-1.2 3.5${dot(12, 18.8)}`]],
  snow: HIGH_CLOUD + dots([8, 17.6], [12, 17.6], [16, 17.6], [10, 20.6], [14, 20.6]),
  thunder: [["", HIGH_CLOUD], ["sun", "M12.8 15.5 10 19h3.5l-2 3"]],
};


// ICON MAKER
// Makes the icon called `name` in the text color; CSS sets its size.
export function icon(name) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  for (const [part, d] of [PATHS[name]].flatMap((found) => (Array.isArray(found) ? found : [["", found]]))) {
    const path = document.createElementNS(SVG, "path");
    if (part) path.setAttribute("class", part);
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}
