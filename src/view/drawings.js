// =============================================================================
// DRAWINGS
// =============================================================================
// The five wallpapers as plain shapes, which src/view/wallpapers.js draws.
//
// A drawing is a list of layers from the back, each a list of shapes:
// - `tone`: from 1, near the background, to 5
// - `d`: the path
// - `width`: the line's, or none for a filled shape
// - `opacity`, `dash`: as in SVG
// - `fade`: a gradient's place and its `stops`, as [offset, opacity]
// - `texture`: "grain" or "worn", for specks

export const WIDTH = 1920, HEIGHT = 1080;
export const DRAWINGS = { ribbons, ridges, garden, facets, orbits };

const TURN = Math.PI * 2;


// RANDOMIZER
// Makes a function giving the same numbers from `min` to `max` in every tab, so
// that a wallpaper never changes.
export function randomizer(seed) {
  let state = seed;
  return (min, max) => {
    state = (state * 48271) % 2147483647;
    return min + (state / 2147483647) * (max - min);
  };
}



// =============================================================================
// GEOMETRY
// =============================================================================


// SEQUENCE MAKER
// Makes a list of `n` things from their index.
const times = (n, make) => Array.from({ length: n }, (_, i) => make(i));


// MIXER
// Mixes two numbers, from all of `a` at 0 to all of `b` at 1.
const mix = (a, b, t) => a + (b - a) * t;


// POINT WRITER
// Writes a point for a path.
const at = ([x, y]) => `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`;


// CIRCLE DRAWER
// Draws a circle as a path.
const circle = (x, y, r) => `M${at([x - r, y])}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;


// POLYGON DRAWER
// Draws straight lines through points, closed into a shape.
const polygon = (points) => `M${points.map(at).join("L")}Z`;


// CURVE DRAWER
// Draws a smooth line that is pulled toward each point in turn.
function curve(points) {
  const middles = points.slice(1, -2).map(([x, y], i) => [[x, y], [(x + points[i + 2][0]) / 2, (y + points[i + 2][1]) / 2]]);
  return `M${at(points[0])}${middles.map(([pull, end]) => `Q${at(pull)} ${at(end)}`).join("")}Q${at(points.at(-2))} ${at(points.at(-1))}`;
}


// ETCHED STROKE DRAWER
// Draws a line that swells in the middle and thins out at both ends, as a cut
// in a plate does; `bend` moves its middle aside.
function etch([ax, ay], [bx, by], width, bend = 0) {
  const long = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / long, ny = (bx - ax) / long;
  const middle = (aside) => at([(ax + bx) / 2 + nx * aside, (ay + by) / 2 + ny * aside]);
  return `M${at([ax, ay])}Q${middle(bend + width)} ${at([bx, by])}Q${middle(bend - width)} ${at([ax, ay])}Z`;
}



// =============================================================================
// RIBBONS
// =============================================================================


// RIBBON DRAWER
// Draws sheets of silk that twist across the page, each woven from fine threads
// over a soft gradient.
function ribbons() {
  // Two edges that cross now and then, which twists what runs between them.
  const silk = (tone, y, height, length, phase, spread, threads, solid) => {
    const edge = (x, t) => y + Math.sin(x / length + phase + t * 1.15) * height * mix(1, 0.72, t)
      + Math.sin(x / (length * 2.3) + phase * 2 + t * 0.6) * height * 0.55 + t * spread;
    const row = (t) => times(26, (i) => [(i - 1) * 80, edge((i - 1) * 80, t)]);
    const sides = (...stops) => ({ x1: 0, x2: WIDTH, y1: 0, y2: 0, stops });
    // Neighbors are bright at opposite ends.
    const flip = Math.sin(phase * 5) > 0;
    const swell = (a, b, c) => (flip ? sides([0, a], [0.45, b], [1, c]) : sides([0, c], [0.55, b], [1, a]));
    // Bands that start further and further in build up the sheen of a fold.
    const bands = [[0, 1], [0.12, 0.8], [0.3, 0.62]].map(([from, to]) => ({
      tone, opacity: solid, d: `${curve(row(from))}L${curve(row(to).reverse()).slice(1)}Z`, fade: swell(0.75, 0.12, 0.5),
    }));
    const woven = times(threads, (i) => curve(row(i / (threads - 1)))).join("");
    return [...bands, { tone: Math.min(5, tone + 1), width: 0.7, d: woven, fade: swell(0.95, 0.3, 0.75) }];
  };
  return [
    [...silk(1, 300, 190, 430, 0.4, 130, 46, 0.7), ...silk(2, 700, 150, 520, 2.3, 170, 44, 0.45)],
    [...silk(3, 640, 170, 340, 1.1, 120, 64, 0.4)],
    [...silk(4, 860, 120, 300, 4.3, 110, 56, 0.4)],
  ];
}



// =============================================================================
// RIDGES
// =============================================================================


// RIDGE DRAWER
// Draws misty mountains under a low sun, with a forest of firs in front.
function ridges(random) {
  // Halves a line again and again, each time moving the new points less.
  const crumple = (points, rough) => {
    for (let move = rough; points.length < 420; move *= 0.52) {
      points = points.flatMap((point, i) => {
        const next = points[i + 1];
        return next ? [point, [(point[0] + next[0]) / 2 + random(-0.3, 0.3) * move, (point[1] + next[1]) / 2 + random(-1, 1) * move]] : [point];
      });
    }
    return points;
  };
  // A range: its body, mist that rises from its foot, and shade on one side.
  const range = (tone, y, height, width) => {
    const turns = [];
    for (let x = -80, up = random(0, 1) < 0.5; x < WIDTH + width; up = !up) {
      turns.push([x, up ? y - random(0.55, 1) * height : y + random(-0.1, 0.25) * height]);
      x += random(0.45, 1) * width;
    }
    const line = crumple(turns, height * 0.2), step = (line.length - 1) / (turns.length - 1);
    const shades = turns.map((top, i) => {
      if (!turns[i + 1] || turns[i + 1][1] < top[1]) return "";
      const foot = turns[i + 1];
      const spur = crumple([
        [foot[0] - width * 0.2, foot[1] + height * 0.4],
        [top[0] + random(0, 0.2) * width, mix(top[1], foot[1], 0.5)],
        top,
      ], height * 0.12);
      return polygon([...line.slice(i * step, (i + 1) * step + 1), ...spur.filter((_, k) => k % 6 === 0)]);
    }).join("");
    const body = polygon([...line, [WIDTH + width * 2, HEIGHT + 40], [-80, HEIGHT + 40]]);
    return [
      { tone, d: body },
      { tone: 4, d: shades, texture: "grain", fade: { x1: 0, x2: 0, y1: y - height, y2: y + height * 0.5, stops: [[0, 0.65], [1, 0]] } },
      { tone: 1, d: body, texture: "grain",
        fade: { x1: 0, x2: 0, y1: y - height * 0.7, y2: y + height * 0.9, stops: [[0, 0], [1, 0.85]] } },
    ];
  };
  // A fir, of uneven boughs that droop and end in needles.
  const fir = (x, foot, height) => {
    const boughs = Math.round(mix(8, 40, Math.min(1, height / 420))), slim = random(0.13, 0.19), lean = random(-0.02, 0.02);
    const side = (way) => times(boughs, (i) => {
      const down = (i + 0.6) / boughs, y = foot - height * (1 - down * 0.94), middle = x + lean * height * (1 - down);
      const reach = height * slim * down ** 0.85 * random(0.5, 1.15), drop = Math.max(height / boughs, reach * 0.3);
      const bough = [[0.5, -0.4], [1, random(0.3, 0.7)], [0.78, 0.36], [0.7, 0.8], [0.52, 0.4]];
      return (height < 100 ? bough.slice(0, 2) : bough).map(([far, fall]) => [middle + way * reach * far, y + drop * fall]);
    }).flat();
    const trunk = height * 0.012;
    const under = foot - height * 0.05;
    return polygon([[x + lean * height, foot - height], ...side(1), [x + trunk, under], [x + trunk, foot + 40],
      [x - trunk, foot + 40], [x - trunk, under], ...side(-1).reverse()]);
  };
  // Firs stand taller toward the sides of the page, which leaves a clearing.
  const forest = (tone, n, foot, low, high) => ({ tone, d: times(n, (i) => {
    const x = (i + random(-1.4, 1.4)) * (WIDTH + 80) / n - 40, side = Math.abs(x / WIDTH - 0.56) * 2;
    return fir(x, foot + random(-8, 14), mix(low, high, side ** 1.4) * random(0.45, 1.15));
  }).join("") });
  const sun = { cx: 1380, cy: 430 };
  return [
    [
      { tone: 2, d: circle(1380, 430, 760), texture: "grain", fade: { ...sun, r: 760, stops: [[0, 0.75], [0.4, 0.3], [1, 0]] } },
      { tone: 2, d: circle(1380, 430, 190) },
      { tone: 4, d: circle(1380, 430, 190), texture: "grain", fade: { x1: 1250, x2: 1450, y1: 250, y2: 560, stops: [[0, 0.65], [1, 0]] } },
      ...range(2, 640, 270, 330),
    ],
    [...range(3, 800, 210, 270), forest(4, 190, 975, 40, 110),
      { tone: 4, d: polygon([...crumple([[-80, 948], [420, 930], [900, 962], [1400, 936], [WIDTH + 80, 955]], 16), [WIDTH + 80, HEIGHT + 40], [-80, HEIGHT + 40]]) },
      { tone: 3, d: `M0 860H${WIDTH}V${HEIGHT + 40}H0Z`, texture: "grain", fade: { x1: 0, x2: 0, y1: 880, y2: 1000, stops: [[0, 0], [1, 1]] } }],
    [forest(4, 90, 1085, 70, 250), forest(5, 52, 1100, 80, 420)],
  ];
}



// =============================================================================
// GARDEN
// =============================================================================


// GARDEN DRAWER
// Draws a botanical print: flat plates of ink, printed a little out of line
// with the etched lines over them.
function garden(random) {
  // One plant: its plate, shifted, and its lines, both in worn ink.
  const print = (tone, plate, lines, slip = 5) => [
    { tone, d: plate.join(""), texture: "worn", slip },
    { tone: Math.min(5, tone + 2), d: lines.join(""), texture: "worn" },
  ];
  // A leaf along a bent rib, ruled closely on its shaded half.
  const leaf = (from, angle, long, fat, bend) => {
    const tip = [from[0] + Math.cos(angle) * long, from[1] + Math.sin(angle) * long];
    const across = [-Math.sin(angle), Math.cos(angle)];
    // Finds a point along the leaf and to one side of its middle.
    const beside = (t, aside) => [0, 1].map((i) => mix(from[i], tip[i], t) + across[i] * aside);
    const bow = (t) => bend * long * 4 * t * (1 - t), rib = (t) => beside(t, bow(t));
    const edge = (t, way) => beside(t, bow(t) + way * long * fat * Math.sin(Math.PI * t ** 0.75) ** 0.9);
    const outline = [...times(13, (i) => edge(i / 12, 1)), ...times(12, (i) => edge(1 - (i + 1) / 12, -1))];
    const veins = Math.max(5, Math.round(long / 13));
    const line = (way, every) => times(veins * every, (i) => {
      const t = mix(0.05, 0.9, i / (veins * every)), short = i % every;
      const start = rib(t), end = edge(Math.min(0.99, t + 0.13), way), reach = short ? random(0.45, 0.75) : random(0.86, 0.97);
      return etch(start, start.map((n, k) => mix(n, end[k], reach)), long / (short ? 260 : 170) + 0.4, way * long * 0.012);
    }).join("");
    return [polygon(outline), etch(from, tip, long / 90 + 0.5, bend * long * 2) + line(1, 1) + line(-1, 3)];
  };
  // A stem, with hatching down one side; returns its points as well.
  const stem = (x, top, lean, thick) => {
    const point = (t) => [x + lean * t * t, mix(HEIGHT + 30, top, t)];
    const sides = (way) => times(12, (i) => {
      const [px, py] = point(i / 11);
      return [px + way * thick * mix(1, 0.6, i / 11), py];
    });
    const hatch = times(Math.round((HEIGHT - top) / 11), (i) => {
      const [px, py] = point(i * 11 / (HEIGHT - top));
      return etch([px + thick * 0.8, py], [px - thick * random(-0.2, 0.3), py + 3], 0.8);
    });
    const outline = (way) => etch(sides(way)[0], sides(way).at(-1), 0.7, lean * -0.25);
    return { point, plate: polygon([...sides(1), ...sides(-1).reverse()]), lines: [...hatch, outline(1), outline(-1)].join("") };
  };
  // A flower seen from a little below, as petals around a dotted heart.
  const bloom = ([cx, cy], size, petals, tilt, squash) => {
    const place = (angle, far) => {
      const x = Math.cos(angle) * far, y = Math.sin(angle) * far * squash;
      return [cx + x * Math.cos(tilt) - y * Math.sin(tilt), cy + x * Math.sin(tilt) + y * Math.cos(tilt)];
    };
    const heart = size * 0.2, each = TURN / petals;
    const drawn = times(petals, (i) => {
      const middle = i * each + random(-0.06, 0.06), long = size * random(0.88, 1.04), wide = each * 0.47;
      // Three soft teeth end each petal.
      const rim = (u) => long * (1 - 0.32 * Math.abs(u) ** 3 + 0.035 * Math.cos(u * Math.PI * 3));
      const spot = (u, t) => place(middle + u * wide * Math.min(1, 0.42 + t * 0.75) * (1 - 0.25 * t * Math.abs(u)), mix(heart * 0.8, rim(u), t));
      const outline = [...times(6, (k) => spot(-1, k / 6)), ...times(13, (k) => spot(k / 6 - 1, 1)), ...times(6, (k) => spot(1, 1 - (k + 1) / 6))];
      const rules = Math.max(6, Math.round(size / 15));
      const lines = times(rules, (k) => {
        const u = mix(-0.88, 0.88, k / (rules - 1)), ruled = etch(spot(u, 0.02), spot(u, random(0.45, 0.92)), size / 105 + 0.2, u * size * -0.03);
        return ruled + (k % 2 ? "" : etch(spot(u, 0.97), spot(u, random(0.68, 0.8)), size / 150));
      });
      const contour = outline.slice(1).map((point, k) => etch(outline[k], point, size / 160 + 0.3));
      return [polygon(outline), [...lines, ...contour].join("")];
    });
    // Seeds sit a golden angle apart, as a sunflower's do.
    const seeds = times(Math.round(size * 0.9), (i) => {
      const far = heart * Math.sqrt(i / (size * 0.9)) * 1.1;
      return circle(...place(i * 2.39996, far), size * mix(0.009, 0.018, far / heart));
    });
    const disc = polygon(times(20, (i) => place(i * TURN / 20, heart)));
    return { plate: drawn.map(([d]) => d).join("") + disc, lines: [...drawn.map(([, d]) => d), ...seeds].join("") };
  };
  const flower = (tone, x, height, size, petals) => {
    const rod = stem(x, HEIGHT - height, random(-110, 110), size / 26 + 1);
    const head = bloom(rod.point(1), size, petals, random(-0.5, 0.5), random(0.55, 0.92));
    const leaves = times(4, (i) => leaf(
      rod.point(0.16 + i * 0.16), (i % 2 ? -0.6 : -2.55) + random(-0.25, 0.25), size * random(1.1, 1.6), random(0.13, 0.19), random(-0.08, 0.08)));
    return [
      ...print(tone, [rod.plate, ...leaves.map(([d]) => d)], [rod.lines, ...leaves.map(([, d]) => d)]),
      ...print(tone, [head.plate], [head.lines]),
    ];
  };
  // A fern, whose fronds shrink toward its curling tip.
  const fern = (tone, x, height, lean) => {
    const rib = (t) => [x + lean * t ** 1.7, HEIGHT + 20 - height * Math.sin(t * 1.45) / Math.sin(1.45)], n = Math.round(height / 26);
    const fronds = times(n * 2, (i) => {
      const t = mix(0.12, 0.985, i / (n * 2)), [ax, ay] = rib(t), [bx, by] = rib(t + 0.01), way = i % 2 ? 1 : -1;
      const angle = Math.atan2(by - ay, bx - ax) + way * mix(1.3, 0.75, t);
      const long = height * 0.21 * Math.sin(Math.PI * mix(0.22, 1, t)) ** 0.8 + 5;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const along = (far, aside) => [ax + cos * far * long - sin * aside, ay + sin * far * long + cos * aside];
      // Each side of a frond is toothed, and only its rib is etched.
      const teeth = Math.max(4, Math.round(long / 11)), fat = Math.min(11, long * 0.17);
      const edge = (side) => times(teeth, (k) => [along(k / teeth, side * fat * 0.45 * (1 - k / teeth)), along((k + 0.55) / teeth, side * fat * (1 - 0.95 * k / teeth))]).flat();
      return [polygon([...edge(1), along(1, 0), ...edge(-1).reverse()]), etch([ax, ay], along(0.92, 0), 0.9)];
    });
    const ribs = times(12, (i) => etch(rib(i / 12), rib((i + 1) / 12), 1.6));
    return print(tone, [...fronds.map(([d]) => d), ...ribs], [...ribs, ...fronds.map(([, d]) => d)], 3);
  };
  // A sun of halftone dots, which are dashes of no length with round ends.
  const halftone = (tone, x, y, r, gap) => times(Math.floor(2 * r / gap), (i) => {
    const up = -r + (i + 0.5) * gap, half = Math.sqrt(r * r - up * up), start = Math.ceil((x - half) / gap) * gap + (i % 2) * gap / 2;
    const dot = gap * mix(1.05, 0.12, i * gap / (2 * r));
    return { tone, d: `M${at([start, y + up])}H${x + half}`, width: dot, dash: `0 ${gap}`, texture: "worn" };
  });
  // Dots that close up toward the bottom, for the ground.
  const ground = (tone, top, gap) => times(Math.ceil((HEIGHT + 20 - top) / gap), (i) => ({
    tone, d: `M${(i % 2) * gap / 2} ${top + i * gap}H${WIDTH}`, width: gap * mix(0.1, 1.15, i * gap / (HEIGHT - top)), dash: `0 ${gap}`, texture: "worn",
  }));
  return [
    [...halftone(1, 1330, 470, 350, 15), ...times(5, (i) => fern(1, 90 + i * 430 + random(-60, 60), random(560, 820), random(-260, 260))).flat()],
    [...ground(1, 800, 15), ...times(6, (i) => flower(2, 170 + i * 330 + random(-60, 60), random(430, 760), random(105, 150), 8 + (i % 3) * 2)).flat()],
    [...times(6, (i) => fern(3, 30 + i * 370 + random(-60, 60), random(180, 300), random(-160, 160))).flat(),
      ...times(8, (i) => flower(3, 70 + i * 262 + random(-50, 50), random(130, 330), random(50, 78), 7 + (i % 2) * 2)).flat()],
  ];
}



// =============================================================================
// FACETS
// =============================================================================


// FACET DRAWER
// Draws cut gems, lit from the top left, that float over a folded sheet.
function facets(random) {
  const light = [-0.48, -0.62, 0.62];
  const cross = ([ax, ay, az], [bx, by, bz]) => [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
  // Finds which way a flat face points, as a direction one unit long.
  const facing = ([a, b, c]) => {
    const found = cross(b.map((n, i) => n - a[i]), c.map((n, i) => n - a[i])), long = Math.hypot(...found) || 1;
    return found.map((n) => n / long);
  };
  const lit = (way) => Math.max(0, way[0] * light[0] + way[1] * light[1] + way[2] * light[2]);
  // Fades a face from its first corner to the far side.
  const sheen = (points, from, to) => {
    const [[x1, y1], next] = points, last = points.at(-1);
    return { x1, y1, x2: (next[0] + last[0]) / 2, y2: (next[1] + last[1]) / 2, stops: [[0, from], [1, to]] };
  };

  const step = 230, grid = times(8, (row) => times(12, (col) => [
    (col - 1) * step + (row % 2) * step * 0.5 + random(-60, 60), (row - 1) * step * 0.82 + random(-46, 46), random(-95, 95)]));
  const sheet = grid.slice(1).flatMap((row, r) => row.slice(1).flatMap((_, c) => {
    const above = grid[r];
    const corners = r % 2
      ? [[above[c], above[c + 1], row[c + 1]], [above[c], row[c + 1], row[c]]]
      : [[above[c], above[c + 1], row[c]], [above[c + 1], row[c + 1], row[c]]];
    return corners.map((points) => {
      const shine = lit(facing(points)) ** 2;
      return { tone: 3, d: polygon(points), fade: sheen(points, shine * 0.75, shine * 0.3) };
    });
  }));

  // Lists a gem's faces from rings of corners, [corners, radius, height, turn],
  // between two flat or pointed ends.
  const cut = (rings, stretch = 1) => {
    const made = rings.map(([n, r, z, turn = 0]) => times(n, (i) => {
      const angle = (i + turn) / n * TURN;
      return [Math.cos(angle) * r, Math.sin(angle) * r * stretch, z];
    }));
    const between = made.slice(1).flatMap((low, k) => {
      const high = made[k], ring = high.length === 1 ? low : high, [end] = high.length === 1 ? high : low;
      const next = (list, i) => list[(i + 1) % list.length];
      if (high.length === 1 || low.length === 1) return ring.map((point, i) => [end, point, next(ring, i)]);
      const turned = Boolean(rings[k + 1][3]);
      if (turned === Boolean(rings[k][3])) return high.map((point, i) => [point, next(high, i), next(low, i), low[i]]);
      // Rings half a step apart are joined by triangles instead.
      return high.flatMap((point, i) => (turned
        ? [[point, next(high, i), low[i]], [next(high, i), low[i], next(low, i)]]
        : [[point, low[i], next(low, i)], [point, next(high, i), next(low, i)]]));
    });
    return [made[0], ...between, made.at(-1)].filter((face) => face.length > 2);
  };
  const brilliant = cut([[8, 0.56, 0.42], [8, 0.84, 0.24, 0.5], [8, 1, 0.02], [8, 0.62, -0.38, 0.5], [1, 0, -0.86]]);
  const stepped = cut([[8, 0.5, 0.36], [8, 0.76, 0.24], [8, 0.94, 0.04], [8, 0.7, -0.24], [8, 0.36, -0.5]], 1.45);
  const quartz = cut([[1, 0, 1.75], [6, 0.52, 1.05], [6, 0.58, -1.05], [1, 0, -1.6]]);
  const gem = (faces, x, y, size, [a, b, c]) => {
    const turned = ([px, py, pz]) => {
      const [y1, z1] = [py * Math.cos(a) - pz * Math.sin(a), py * Math.sin(a) + pz * Math.cos(a)];
      const [x2, z2] = [px * Math.cos(b) + z1 * Math.sin(b), z1 * Math.cos(b) - px * Math.sin(b)];
      return [x + (x2 * Math.cos(c) - y1 * Math.sin(c)) * size, y + (x2 * Math.sin(c) + y1 * Math.cos(c)) * size, z2 * size];
    };
    const middle = turned([0, 0, 0]);
    const placed = faces.map((face) => {
      const points = face.map(turned), way = facing(points);
      const inward = way.reduce((sum, n, i) => sum + n * (points[0][i] + points[1][i] + points[2][i] - 3 * middle[i]), 0) < 0;
      return { points, out: inward ? way.map((n) => -n) : way };
    });
    const front = placed.filter(({ out }) => out[2] > 0), back = placed.filter(({ out }) => out[2] <= 0);
    // A gradient is lost on a small gem, and costs time to draw.
    const shade = (points, from, to) => (size < 50 ? { opacity: (from + to) / 2 } : { fade: sheen(points, from, to) });
    const rim = polygon(hull(placed.flatMap(({ points }) => points)));
    return [
      { tone: 1, d: rim, opacity: 0.88 },
      // The far side shows through, lit from within.
      ...back.map(({ points, out }) => {
        const shine = lit(out.map((n) => -n));
        return { tone: 4, d: polygon(points), ...shade(points, shine * 0.75, shine * 0.15) };
      }),
      ...front.map(({ points, out }) => {
        const shine = lit(out) ** 3;
        return { tone: 5, d: polygon(points), ...shade(points, 0.06 + shine * 0.95, 0.04 + shine * 0.4) };
      }),
      { tone: 5, d: front.map(({ points }) => polygon(points)).join(""), width: Math.max(0.6, size / 170), opacity: 0.75 },
    ];
  };
  return [
    sheet,
    [
      ...gem(quartz, 250, 830, 125, [1.25, 0.5, 0.35]),
      ...gem(brilliant, 760, 640, 130, [1.2, 0.2, -0.25]),
      ...gem(stepped, 1180, 850, 118, [0.7, 0.4, 0.5]),
      ...gem(brilliant, 1720, 500, 160, [0.85, -0.4, 0.35]),
    ],
    [...[[90, 520], [470, 960], [560, 430], [960, 930], [1010, 500], [1330, 610], [1440, 330]].flatMap(([x, y], i) =>
      gem([brilliant, quartz, stepped][i % 3], x, y, random(20, 44), [random(0.6, 1.3), random(-0.8, 0.8), random(-1, 1)])),
      ...gem(brilliant, 1540, 990, 215, [1.05, -0.3, 0.22])],
  ];
}


// HULL FINDER
// Finds the points around the outside of a set.
function hull(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => list.reduce((kept, p) => {
    const turnsIn = () => {
      const [a, b] = kept.slice(-2);
      return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) <= 0;
    };
    while (kept.length > 1 && turnsIn()) kept.pop();
    return [...kept, p];
  }, []);
  return [...half(sorted).slice(0, -1), ...half(sorted.reverse()).slice(0, -1)];
}



// =============================================================================
// ORBITS
// =============================================================================


// ORBIT DRAWER
// Draws rings around two centers, with planets on them that the larger one
// lights.
function orbits(random) {
  const sun = [1500, 760];
  const rings = (x, y, n, gap, tone, width) => times(n, (i) => ({ tone, d: circle(x, y, (i + 1) * gap), width }));
  // A planet: a dark ball, and light that falls off away from the sun.
  const planet = (x, y, r, tone) => {
    const toward = Math.atan2(sun[1] - y, sun[0] - x), cx = x + Math.cos(toward) * r * 0.5, cy = y + Math.sin(toward) * r * 0.5;
    return [
      { tone: tone - 2, d: circle(x, y, r) },
      { tone, d: circle(x, y, r), fade: { cx, cy, r: r * 1.45, stops: [[0, 1], [0.45, 0.85], [1, 0]] } },
    ];
  };
  const planets = (x, y, n, gap, tone) => times(n, (i) => {
    const angle = random(0, 6.28), far = (i + 1) * gap;
    return planet(x + Math.cos(angle) * far, y + Math.sin(angle) * far, random(8, 34), tone);
  }).flat();
  const glow = (tone, r, middle, edge) => ({
    tone, d: circle(...sun, r), fade: { cx: sun[0], cy: sun[1], r, stops: [[0, middle], [0.6, mix(middle, edge, 0.35)], [1, edge]] },
  });
  return [
    [{ tone: 1, d: circle(...sun, 560) }, glow(2, 380, 1, 0.75), ...rings(420, 980, 9, 130, 2, 2)],
    [glow(4, 210, 0.95, 0.4), ...rings(...sun, 8, 105, 3, 2), ...planets(420, 980, 9, 130, 3)],
    [...planets(...sun, 8, 105, 5), ...times(60, () => ({ tone: 4, d: circle(random(0, WIDTH), random(0, HEIGHT), random(1.5, 4)) }))],
  ];
}
