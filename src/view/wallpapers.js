// =============================================================================
// WALLPAPERS
// =============================================================================
// Turns the shapes from src/view/drawings.js into layers in tones of the accent
// color, which styles/pages.css colors and moves at different speeds.

import { el } from "./dom.js";
import { DRAWINGS, HEIGHT, randomizer, WIDTH } from "./drawings.js";

const SVG = "http://www.w3.org/2000/svg";
// A texture's size in specks.
const NOISE = 256;

// The size of each texture's specks in the drawing, and how much of a shape
// they let through, for a random number from 0 to 1.
const TEXTURES = {
  grain: { speck: 0.6, solid: (n) => (n < 0.52 ? 0 : 1) },
  worn: { speck: 1.5, solid: (n) => (n < 0.05 ? 0.25 : 1) },
};

const textures = new Map();
let drawn = 0;


// THE WALLPAPER DRAWER
// Draws a wallpaper as one element for each layer, the furthest first.
export function drawWallpaper(name) {
  return DRAWINGS[name](randomizer(name.length * 7919)).map((shapes, depth, all) => {
    // Every drawing has names of its own, as a dialog shows copies.
    const id = `drawing${++drawn}-`, defs = node("defs");
    if (shapes[0]?.picture) return el("div", { class: `layer picture ${name}`, style: { "--depth": (depth + 1) / all.length } });
    const svg = node("svg", { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: "xMidYMax slice", class: `layer ${name}` }, defs);
    svg.style.setProperty("--depth", (depth + 1) / all.length);
    let group = null, texture = "";
    for (const shape of shapes) {
      // Neighbors with one texture share a mask, as each mask costs a pass.
      if (!group || texture !== (shape.texture ?? "")) {
        texture = shape.texture ?? "";
        if (texture && !defs.querySelector(`#${id + texture}`)) defs.append(...textureMask(texture, id));
        group = node("g", texture ? { mask: `url(#${id + texture})` } : {});
        svg.append(group);
      }
      group.append(shapePath(shape, defs, id));
    }
    return svg;
  });
}


// SVG NODE MAKER
// Makes an SVG element with attributes and children.
function node(tag, attributes = {}, ...children) {
  const made = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, value);
  made.append(...children);
  return made;
}


// SHAPE PATH MAKER
// Makes the path of a shape, adding its gradient to `defs`.
function shapePath({ tone, d, width, opacity = 1, dash, fade, slip }, defs, id) {
  const path = node("path", { d, class: `${width ? "line" : "fill"} tone${tone}`, opacity });
  if (width) path.setAttribute("stroke-width", width);
  if (dash) path.setAttribute("stroke-dasharray", dash);
  if (slip) path.setAttribute("transform", `translate(${slip} ${slip * -0.7})`);
  if (fade) {
    const name = `${id}fade${defs.childElementCount}`;
    const { stops, ...place } = fade;
    defs.append(node("r" in place ? "radialGradient" : "linearGradient", { id: name, gradientUnits: "userSpaceOnUse", ...place },
      ...stops.map(([offset, solid, light]) => node("stop", { offset, "stop-opacity": solid,
        ...(light === undefined ? { class: `tone${tone}` } : { class: "lit", style: `--light: ${light.toFixed(3)}` }) }))));
    path.style[width ? "stroke" : "fill"] = `url(#${name})`;
  }
  return path;
}


// TEXTURE MASK MAKER
// Makes a mask of random specks over a whole layer.
function textureMask(name, id) {
  if (!textures.has(name)) textures.set(name, noisePicture(TEXTURES[name].solid));
  const everywhere = { width: "100%", height: "100%" };
  return [
    node("pattern", { id: `${id}noise-${name}`, width: NOISE, height: NOISE, patternUnits: "userSpaceOnUse", patternTransform: `scale(${TEXTURES[name].speck})` },
      node("image", { href: textures.get(name), width: NOISE, height: NOISE })),
    node("mask", { id: id + name, maskUnits: "userSpaceOnUse", style: "mask-type: alpha", x: 0, y: 0, ...everywhere },
      node("rect", { fill: `url(#${id}noise-${name})`, ...everywhere })),
  ];
}


// NOISE PICTURE MAKER
// Makes a small picture of specks that repeats, and returns its address.
function noisePicture(solid) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = NOISE;
  // Else the graphics card holds the picture, and reading it back takes most of
  // a second in a new browser.
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const pixels = context.createImageData(NOISE, NOISE), random = randomizer(4099);
  for (let i = 3; i < pixels.data.length; i += 4) pixels.data[i] = solid(random(0, 1)) * 255;
  context.putImageData(pixels, 0, 0);
  return canvas.toDataURL();
}
