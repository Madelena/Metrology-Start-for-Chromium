// =============================================================================
// WALLPAPERS
// =============================================================================
// Draws the wallpapers that come with the extension, as shapes in tones of the
// accent color on layers that styles/pages.css moves at different speeds.

const SVG = "http://www.w3.org/2000/svg";
const WIDTH = 1920, HEIGHT = 1080;

// Each wallpaper's layers from the back, as lists of [tone, path, line width];
// tones run from 1, near the background, to 5, and no width means a fill.
const DRAWINGS = { ribbons, ridges, garden, facets, orbits };


// THE WALLPAPER DRAWER
// Draws a wallpaper as one <svg> for each layer, the furthest first.
export function drawWallpaper(name) {
  return DRAWINGS[name](randomizer(name.length * 7919)).map((shapes, depth, all) => {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", `0 0 ${WIDTH} ${HEIGHT}`);
    svg.setAttribute("preserveAspectRatio", "xMidYMax slice");
    svg.setAttribute("class", "layer");
    svg.style.setProperty("--depth", (depth + 1) / all.length);
    for (const [tone, d, width] of shapes) {
      const path = document.createElementNS(SVG, "path");
      path.setAttribute("d", d);
      path.setAttribute("class", `${width ? "line" : "fill"} tone${tone}`);
      if (width) path.setAttribute("stroke-width", width);
      svg.append(path);
    }
    return svg;
  });
}


// RANDOMIZER
// Makes a function giving the same numbers from `min` to `max` in every tab, so
// that a wallpaper never changes.
function randomizer(seed) {
  let state = seed;
  return (min, max) => {
    state = (state * 48271) % 2147483647;
    return min + (state / 2147483647) * (max - min);
  };
}


// SEQUENCE MAKER
// Makes a list of `n` things from their index.
const times = (n, make) => Array.from({ length: n }, (_, i) => make(i));


// CIRCLE DRAWER
// Draws a circle as a path.
const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;


// POLYGON DRAWER
// Draws straight lines through points, closed into a shape.
const polygon = (points) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;


// WAVE DRAWER
// Draws a smooth line across the page through `y(x)`, as points close enough
// together to look curved.
const wave = (y, step = 40) => times(WIDTH / step + 3, (i) => [(i - 1) * step, y((i - 1) * step)]);



// =============================================================================
// THE DRAWINGS
// =============================================================================


// RIBBON DRAWER
// Draws broad ribbons that twist across the page, with fine lines over them.
function ribbons(random) {
  // A ribbon narrows to nothing wherever its two edges cross.
  const ribbon = (tone, y, height, length, phase) => {
    const top = wave((x) => y + Math.sin(x / length + phase) * height + Math.sin(x / length / 2.3) * height * 0.6);
    const bottom = wave((x) => y + Math.sin(x / length + phase + 0.9) * height * 1.1 + 90 + Math.sin(x / length / 2.3 + 0.5) * height * 0.6);
    return [tone, polygon([...top, ...bottom.reverse()])];
  };
  const line = (y, phase) => [4, "M" + wave((x) => y + Math.sin(x / 260 + phase) * 120 + Math.sin(x / 610) * 60).map((p) => p.map((n) => n.toFixed(1)).join(" ")).join("L"), 1.5];
  return [
    [ribbon(1, 330, 190, 420, 0.4), ribbon(1, 760, 160, 510, 2.2)],
    [ribbon(2, 620, 170, 330, 1.2), ribbon(3, 820, 120, 390, 3.4)],
    [...times(9, (i) => line(690 + i * 13, 0.6 + i * 0.09)), ribbon(4, 930, 70, 280, random(4, 5))],
  ];
}


// RIDGE DRAWER
// Draws ranges of mountains under a low sun, with pines in front.
function ridges(random) {
  // Each range is a jagged line from summit to valley.
  const range = (tone, y, height, width) => {
    const points = [[-40, HEIGHT]];
    for (let x = -40, up = true; x < WIDTH + width * 2; up = !up) {
      points.push([x, up ? y - random(0.5, 1) * height : y + random(0, 0.3) * height]);
      x += random(0.5, 1) * width;
    }
    return [tone, polygon([...points, [points.at(-1)[0], HEIGHT]])];
  };
  const pine = (x, height) => [5, times(3, (i) => {
    const top = HEIGHT + 20 - height + i * height * 0.24, half = height * (0.13 + i * 0.06);
    return polygon([[x, top], [x + half, top + height * 0.4], [x - half, top + height * 0.4]]);
  }).join("")];
  return [
    [[1, circle(1380, 420, 300)], [2, circle(1380, 420, 210)], range(1, 620, 260, 260)],
    [range(2, 760, 240, 200), range(3, 900, 200, 230)],
    [range(4, 1040, 110, 280), ...times(26, (i) => pine(i * 78 + random(-30, 30), random(90, 230)))],
  ];
}


// GARDEN DRAWER
// Draws tall flowers and leaves that grow from the bottom of the page.
function garden(random) {
  // Draws a petal or leaf from a point, at an angle and with a length.
  const leaf = (x, y, angle, length, fat = 0.32) => {
    const at = (along, aside) => [x + Math.cos(angle) * along - Math.sin(angle) * aside, y + Math.sin(angle) * along + Math.cos(angle) * aside]
      .map((n) => n.toFixed(1)).join(" ");
    return `M${at(0, 0)}Q${at(length * 0.45, length * fat)} ${at(length, 0)}Q${at(length * 0.45, -length * fat)} ${at(0, 0)}Z`;
  };
  const flower = (x, height, tone, size, petals) => {
    const lean = random(-90, 90), top = HEIGHT - height, left = random(0, 1) < 0.5;
    const stem = [tone, `M${x} ${HEIGHT + 10}Q${x} ${HEIGHT - height * 0.5} ${x + lean} ${top}`, size / 14];
    const leaves = times(3, (i) => leaf(x + lean * (0.1 + i * 0.12), HEIGHT - height * (0.18 + i * 0.17), (i % 2 === Number(left) ? -0.5 : -2.6) + random(-0.2, 0.2), size * 1.2));
    const head = times(petals, (i) => leaf(x + lean, top, (i / petals) * Math.PI * 2, size, 0.42));
    return [stem, [tone, [...leaves, ...head].join("")], [Math.min(5, tone + 1), circle(x + lean, top, size * 0.24)]];
  };
  return [
    times(6, (i) => flower(120 + i * 340 + random(-60, 60), random(560, 860), 1, 170, 7)).flat(),
    times(7, (i) => flower(240 + i * 280 + random(-70, 70), random(300, 560), 2, 110, 9)).flat(),
    times(9, (i) => flower(60 + i * 225 + random(-50, 50), random(120, 330), 4, 62, 6)).flat(),
  ];
}


// FACET DRAWER
// Draws a folded sheet of triangles, with a few that float in front of it.
function facets(random) {
  const step = 240;
  const grid = times(7, (row) => times(11, (col) => [
    (col - 1) * step + (row % 2) * step * 0.5 + random(-60, 60), (row - 1) * step * 0.9 + random(-50, 50)]));
  const sheet = grid.slice(1).flatMap((row, r) => row.slice(1).flatMap((_, c) => {
    const above = grid[r], tone = () => 1 + Math.floor(random(0, 1) * (r > 2 ? 3 : 2));
    const corners = r % 2 ? [[above[c], above[c + 1], row[c + 1]], [above[c], row[c], row[c + 1]]] : [[above[c], above[c + 1], row[c]], [above[c + 1], row[c], row[c + 1]]];
    return corners.map((points) => [tone(), polygon(points)]);
  }));
  const floating = (tone, n, size, width) => times(n, (i) => {
    const x = (i + 0.5) * (WIDTH / n) + random(-90, 90), y = random(480, 980), turn = random(0, 2);
    return [tone, polygon(times(3, (k) => [x + Math.cos(turn + k * 2.1) * size * random(0.7, 1.2), y + Math.sin(turn + k * 2.1) * size])), width];
  });
  return [sheet, [...floating(3, 6, 120), ...floating(4, 5, 170, 2)], floating(5, 7, 46)];
}


// ORBIT DRAWER
// Draws rings around two centers, with planets on them.
function orbits(random) {
  const rings = (x, y, n, gap, tone, width) => times(n, (i) => [tone, circle(x, y, (i + 1) * gap), width]);
  const planets = (x, y, n, gap, tone) => times(n, (i) => {
    const angle = random(0, 6.28);
    return [tone, circle(x + Math.cos(angle) * (i + 1) * gap, y + Math.sin(angle) * (i + 1) * gap, random(8, 34))];
  });
  return [
    [[1, circle(1500, 760, 560)], [2, circle(1500, 760, 380)], ...rings(420, 980, 9, 130, 2, 2)],
    [[3, circle(1500, 760, 210)], ...rings(1500, 760, 8, 105, 3, 2), ...planets(420, 980, 9, 130, 3)],
    [...planets(1500, 760, 8, 105, 5), ...times(60, () => [4, circle(random(0, WIDTH), random(0, HEIGHT), random(1.5, 4))])],
  ];
}
