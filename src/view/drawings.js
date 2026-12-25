// =============================================================================
// DRAWINGS
// =============================================================================
// The seven wallpapers as plain shapes, which src/view/wallpapers.js draws.
//
// A drawing is a list of layers from the back, each a list of shapes:
// - `tone`: from 1, near the background, to 5
// - `d`: the path
// - `width`: the line's, or none for a filled shape
// - `opacity`, `dash`: as in SVG
// - `fade`: a gradient's place and its `stops`, as [offset, opacity], or as
//   [offset, opacity, light] for a color from tone 5 at 0 to tone 1 at 1
// - `texture`: "grain" or "worn", for specks

export const WIDTH = 1920, HEIGHT = 1080;
export const DRAWINGS = { ribbons, ridges, garden, facets, orbits, bloom, aurora };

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



// TRACER
// Traces a line through points in one stroke, which swells and thins as a pen's
// does.
function trace(points, width) {
  const sides = [1, -1].map((way) => points.map(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)], [bx, by] = points[Math.min(points.length - 1, i + 1)];
    const long = Math.hypot(bx - ax, by - ay) || 1, half = way * width / 2 * mix(0.35, 1, Math.sin(Math.PI * i / (points.length - 1)));
    return [x - (by - ay) / long * half, y + (bx - ax) / long * half];
  }));
  return polygon([...sides[0], ...sides[1].reverse()]);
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
      x += random(0.4, 1) * width;
    }
    const line = crumple(turns, height * 0.42), step = (line.length - 1) / (turns.length - 1);
    const shades = turns.map((top, i) => {
      if (!turns[i + 1] || turns[i + 1][1] < top[1]) return "";
      const foot = turns[i + 1];
      const spur = crumple([
        [foot[0] - width * 0.2, foot[1] + height * 0.4],
        [top[0] + random(0, 0.2) * width, mix(top[1], foot[1], 0.5)],
        top,
      ], height * 0.2);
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
      ...range(2, 650, 190, 640),
    ],
    [...range(3, 800, 150, 560), forest(4, 190, 975, 40, 110),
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
  const print = (tone, plate, lines, slip = 5, ink = 2) => [
    { tone, d: plate.join(""), texture: "worn", slip },
    { tone: Math.min(5, tone + ink), d: lines.join(""), texture: "worn" },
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
  // A petal or leaf as leaf() makes, ruled along its length instead.
  const blade = (from, angle, long, fat, bend) => {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const half = (t) => long * fat * Math.sin(Math.PI * t ** 0.8) ** 0.8;
    // Finds a point along it, from one edge at -1 to the other at 1.
    const spot = (t, u) => {
      const aside = bend * long * 4 * t * (1 - t) + u * half(t);
      return [from[0] + cos * long * t - sin * aside, from[1] + sin * long * t + cos * aside];
    };
    const outline = [...times(15, (i) => spot(i / 14, 1)), ...times(14, (i) => spot(1 - (i + 1) / 14, -1))];
    const rules = Math.max(5, Math.round(long * fat / 5));
    const ruled = times(rules, (i) => {
      const u = mix(-0.8, 0.8, i / (rules - 1)), first = random(0.03, 0.12), last = random(0.55, 0.95), middle = (first + last) / 2;
      const bow = (t) => bend * long * 4 * t * (1 - t) + u * half(t);
      return etch(spot(first, u), spot(last, u), long / 260 + 0.4, 2 * (bow(middle) - (bow(first) + bow(last)) / 2));
    });
    return [polygon(outline), ruled.join("") + trace(outline, long / 200 + 0.6)];
  };
  // A broad petal around a middle, as roses and poppies have; `ruffle` waves
  // its rim.
  const fan = ([cx, cy], angle, inner, reach, wide, squash, ruffle) => {
    const shift = random(0, TURN);
    const rim = (u) => reach * (1 - 0.24 * u ** 4 + 0.05 * Math.exp(-9 * u * u) + ruffle * Math.sin(u * 9 + shift));
    const spot = (u, far) => [cx + Math.cos(angle + u * wide) * far, cy + Math.sin(angle + u * wide) * far * squash];
    const edge = times(19, (i) => spot(i / 9 - 1, rim(i / 9 - 1))), rules = Math.max(7, Math.round(reach * wide / 6));
    const lines = times(rules, (i) => {
      const u = mix(-0.9, 0.9, i / (rules - 1));
      return etch(spot(u, inner), spot(u, mix(inner, rim(u), random(0.35, 0.8))), reach / 130 + 0.35);
    });
    // The lip that rolls back runs just inside the rim.
    const lip = times(13, (i) => i / 7.5 - 0.8).map((u) => spot(u, rim(u) * mix(0.86, 0.98, u * u)));
    return [polygon([[cx, cy], ...edge]), lines.join("") + trace(lip, reach / 110 + 0.4) + trace(edge, reach / 45 + 0.8)];
  };
  const rose = (at, size) => {
    const petals = [[5, 1, 0.74, 0.6], [5, 0.8, 0.74, 0.44], [4, 0.6, 0.86, 0.3], [3, 0.42, 1.1, 0.2]].flatMap(([n, reach, wide, inner], ring) =>
      times(n, (i) => fan(at, (i + ring * 0.37) * TURN / n + random(-0.12, 0.12), size * inner, size * reach * random(0.94, 1.04), wide, 0.9, 0.012)));
    const coil = times(26, (i) => [at[0] + Math.cos(i * 0.62) * size * 0.25 * (1 - i / 27), at[1] + Math.sin(i * 0.62) * size * 0.23 * (1 - i / 27)]);
    return [...petals, [circle(...at, size * 0.25), trace(coil, size / 40 + 0.6)]];
  };
  const poppy = (at, size) => {
    const petals = [-1.6, 1.5, -0.1, 3.1].map((angle) => fan(at, angle + random(-0.15, 0.15), size * 0.2, size * random(0.94, 1.08), 0.98, 0.72, 0.035));
    const ring = (n, far, dot) => times(n, (i) => [at[0] + Math.cos(i * TURN / n) * size * far, at[1] + Math.sin(i * TURN / n) * size * far * 0.72, dot]);
    const stamens = ring(34, 0.3, size * 0.022).map(([x, y, dot]) => etch(at, [x, y], size / 160 + 0.3) + circle(x, y, dot)).join("");
    return [...petals, [circle(...at, size * 0.13), stamens + ring(9, 0.12, 0).map((end) => etch(at, end, size / 90)).join("")]];
  };
  const tulip = ([x, y], size) => {
    const petal = (lean, long, fat, bend) => blade([x, y + size * 0.12], lean - Math.PI / 2, size * long, fat, bend);
    return [petal(-0.05, 1.5, 0.3, 0), petal(-0.3, 1.5, 0.25, -0.1), petal(0.3, 1.52, 0.25, 0.1), petal(0.02, 1.36, 0.3, 0)];
  };
  // A globe of small stars, each on its own stalk.
  const allium = ([x, y], size) => {
    const stars = times(84, (i) => {
      const z = 1 - i / 48, far = Math.sqrt(1 - z * z);
      return [x + Math.cos(i * 2.39996) * far * size, y + Math.sin(i * 2.39996) * far * size];
    });
    const star = ([cx, cy], reach) => polygon(times(10, (i) => {
      const angle = i * TURN / 10, far = reach * (i % 2 ? 0.4 : 1);
      return [cx + Math.cos(angle) * far, cy + Math.sin(angle) * far];
    }));
    return [[stars.map((at) => star(at, size * 0.13)).join(""), stars.map((at) => etch([x, y], at, 0.7) + star(at, size * 0.06)).join("")]];
  };
  // Bells down both sides of a stem, which shrink to buds at its top.
  const foxglove = (point, size) => times(17, (i) => {
    const t = i / 16, way = i % 2 ? 1 : -1, [x, y] = point(mix(0.42, 1.0, t)), long = size * mix(0.85, 0.2, t);
    const angle = Math.PI / 2 - way * mix(0.75, 1.5, t), cos = Math.cos(angle), sin = Math.sin(angle);
    const spot = (far, aside) => [x + cos * far * long - sin * aside * long, y + sin * far * long + cos * aside * long];
    const shape = [[0, 0.09], [0.25, 0.17], [0.6, 0.21], [0.86, 0.25], [1, 0.36]];
    const lip = times(7, (k) => spot(1 + 0.12 * Math.sin(k / 6 * Math.PI) + 0.03 * (k % 2), mix(0.36, -0.36, k / 6)));
    const outline = [...shape.map(([far, aside]) => spot(far, aside)), ...lip, ...shape.toReversed().map(([far, aside]) => spot(far, -aside))];
    const ruled = times(6, (k) => etch(spot(0.06, mix(-0.07, 0.07, k / 5)), spot(random(0.6, 0.86), mix(-0.2, 0.2, k / 5)), long / 120 + 0.4));
    const freckles = times(4, (k) => circle(...spot(0.95 + (k % 2) * 0.07, mix(-0.18, 0.18, k / 3)), long * 0.02 + 0.3));
    return [polygon(outline), [...ruled, ...freckles, trace(outline, long / 90 + 0.5)].join("")];
  });
  // A flower seen from a little below, as petals around a dotted heart.
  const daisy = ([cx, cy], size, petals, tilt, squash) => {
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
      return [polygon(outline), lines.join("") + trace(outline, size / 100 + 0.5)];
    });
    // Seeds sit a golden angle apart, as a sunflower's do.
    const seeds = times(Math.round(size * 0.9), (i) => {
      const far = heart * Math.sqrt(i / (size * 0.9)) * 1.1;
      return circle(...place(i * 2.39996, far), size * mix(0.009, 0.018, far / heart));
    });
    const disc = polygon(times(20, (i) => place(i * TURN / 20, heart)));
    return { plate: drawn.map(([d]) => d).join("") + disc, lines: [...drawn.map(([, d]) => d), ...seeds].join("") };
  };
  // Foliage for each kind of flower, from points on its stem.
  const foliage = {
    daisy: (point, size) => times(4, (i) => leaf(
      point(0.16 + i * 0.16), (i % 2 ? -0.6 : -2.55) + random(-0.25, 0.25), size * random(1.1, 1.6), random(0.13, 0.19), random(-0.08, 0.08))),
    rose: (point, size) => times(4, (i) => {
      const from = point(0.2 + i * 0.18), angle = (i % 2 ? -0.5 : -2.64) + random(-0.2, 0.2), long = size * random(0.8, 1);
      const along = (far) => [from[0] + Math.cos(angle) * long * far, from[1] + Math.sin(angle) * long * far];
      return [["", etch(from, along(0.9), 1.4)], ...[[0.5, -0.9], [0.5, 0.9], [0.85, 0]].map(([far, turn]) => leaf(along(far), angle + turn, long * 0.72, 0.29, 0))];
    }).flat(),
    poppy: (point, size) => times(5, (i) => leaf(point(0.08 + i * 0.1), (i % 2 ? -0.8 : -2.35) + random(-0.3, 0.3), size * random(1, 1.5), 0.1, random(-0.15, 0.15))),
    tulip: (point, size) => [-1, 1, -1].map((way, i) => blade(point(0.02 + i * 0.06), -Math.PI / 2 + way * random(0.22, 0.5), size * random(2.3, 3.2), 0.085, way * -0.09)),
    allium: (point, size) => [-1, 1, 1].map((way) => blade(point(0.01), -Math.PI / 2 + way * random(0.3, 0.7), size * random(2, 2.8), 0.06, way * -0.14)),
    foxglove: (point, size) => times(6, (i) => leaf(point(0.03 + i * 0.05), (i % 2 ? -0.45 : -2.7) + random(-0.3, 0.3), size * random(1.2, 1.8), 0.2, random(-0.08, 0.08))),
  };
  const flower = (tone, kind, x, height, size) => {
    const { point, plate, lines } = stem(x, HEIGHT - height, random(-80, 80), size / 26 + 1), top = point(1);
    const leaves = foliage[kind](point, size);
    const heads = {
      daisy: () => [daisy(top, size, 8 + Math.round(random(0, 4)), random(-0.5, 0.5), random(0.55, 0.92))].map((head) => [head.plate, head.lines]),
      rose: () => rose(top, size * 0.82), poppy: () => poppy(top, size), tulip: () => tulip(top, size), allium: () => allium(top, size * 0.8),
      foxglove: () => foxglove(point, size * 0.9),
    };
    return [
      ...print(tone, [plate, ...leaves.map(([d]) => d)], [lines, ...leaves.map(([, d]) => d)]),
      ...heads[kind]().flatMap(([d, etched]) => print(tone, [d], [etched], 5, 3)),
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
    [...halftone(1, 1330, 470, 350, 15), ...times(4, (i) => fern(1, 60 + i * 540 + random(-60, 60), random(560, 800), random(-260, 260))).flat(),
      ...flower(1, "foxglove", 480, 900, 130), ...flower(1, "allium", 1010, 830, 120), ...flower(1, "foxglove", 1660, 860, 130)],
    [...ground(1, 800, 15), ...["poppy", "rose", "allium", "tulip", "foxglove", "daisy", "rose", "poppy", "tulip"].flatMap((kind, i) =>
      flower(2, kind, 110 + i * 232 + random(-30, 30), random(400, 700), random(100, 135)))],
    [...times(4, (i) => fern(3, 190 + i * 560 + random(-60, 60), random(180, 290), random(-160, 160))).flat(),
      ...["tulip", "daisy", "rose", "poppy", "daisy", "tulip", "rose", "daisy", "poppy"].flatMap((kind, i) =>
        flower(3, kind, 40 + i * 240 + random(-40, 40), random(130, 320), random(52, 78)))],
  ];
}



// =============================================================================
// FACETS
// =============================================================================


// FACET DRAWER
// Draws long glassy forms, lit from the top left, that turn through space over
// a folded sheet.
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

  const step = 140, grid = times(12, (row) => times(18, (col) => [
    (col - 1) * step + (row % 2) * step * 0.5 + random(-36, 36), (row - 1) * step * 0.82 + random(-28, 28), random(-58, 58)]));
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

  // A form: a chain of uneven four-cornered solids, each joined to the next by a
  // whole side, which twists along a bent line and thins out at both ends.
  const form = (path, links, thick, turn, flat = 1) => {
    const spine = (t) => [0, 1, 2].map((i) => {
      const [a, b, c, d] = path.map((point) => point[i]);
      return a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3;
    });
    const corners = times(links + 3, (k) => {
      const t = k / (links + 2), [x, y, z] = spine(t), [ax, ay] = spine(Math.max(0, t - 0.02)), [bx, by] = spine(Math.min(1, t + 0.02));
      const long = Math.hypot(bx - ax, by - ay) || 1, reach = thick * Math.sin(Math.PI * mix(0.06, 0.95, t)) ** 0.7 * random(0.6, 1.35), angle = turn + k * 2.3005;
      const aside = Math.cos(angle) * reach;
      return [x - (by - ay) / long * aside, y + (bx - ax) / long * aside, z + Math.sin(angle) * reach * flat];
    });
    const faces = times(links, (k) => {
      const solid = corners.slice(k, k + 4), middle = [0, 1, 2].map((i) => solid.reduce((sum, corner) => sum + corner[i], 0) / 4);
      // The other two sides are shared with the neighbors, and so inside.
      const sides = [[0, 1, 3], [0, 2, 3], ...(k ? [] : [[0, 1, 2]]), ...(k < links - 1 ? [] : [[1, 2, 3]])];
      return sides.map((side) => {
        const points = side.map((i) => solid[i]), way = facing(points);
        const inward = way.reduce((sum, n, i) => sum + n * (points[0][i] - middle[i]), 0) < 0;
        // Turned the same way on the page, so that overlaps add up.
        const out = inward ? way.map((n) => -n) : way, clockwise = way[2] > 0;
        return { points: clockwise ? points : points.toReversed(), out, near: points[0][2] + points[1][2] + points[2][2] };
      });
    }).flat().sort((a, b) => a.near - b.near);
    const front = faces.filter(({ out }) => out[2] > 0), back = faces.filter(({ out }) => out[2] <= 0);
    // A gradient is lost on a small form, and costs time to draw.
    const shade = (points, from, to) => (thick < 40 ? { opacity: (from + to) / 2 } : { fade: sheen(points, from, to) });
    return [
      { tone: 1, d: front.map(({ points }) => polygon(points)).join(""), opacity: 0.85 },
      // The far side shows through, lit from within.
      ...back.map(({ points, out }) => {
        const shine = lit(out.map((n) => -n));
        return { tone: 4, d: polygon(points), ...shade(points, shine * 0.7, shine * 0.1) };
      }),
      ...front.map(({ points, out }) => {
        const shine = lit(out) ** 2.4;
        return { tone: 5, d: polygon(points), ...shade(points, 0.05 + shine * 0.95, 0.03 + shine * 0.3) };
      }),
      { tone: 5, d: front.map(({ points }) => polygon(points)).join(""), width: 0.7, opacity: 0.7 },
    ];
  };
  // Places a form by its middle. `pulls` are the two points it bends toward, in
  // units of its size.
  const place = (x, y, size, angle, thick, links, ...pulls) => {
    const path = [[-1, 0], ...pulls, [1, 0]].map(([along, aside], i) => [
      x + size * (along * Math.cos(angle) - aside * Math.sin(angle)), y + size * (along * Math.sin(angle) + aside * Math.cos(angle)), i % 2 * size * 0.4]);
    return form(path, links, thick, random(0, TURN));
  };
  return [
    sheet,
    [
      ...place(290, 640, 250, -1.15, 60, 21, [-0.3, 0.7], [0.4, -0.6]),
      ...place(980, 290, 200, 0.45, 48, 19, [-0.4, -0.7], [0.3, 0.8]),
      ...place(1660, 380, 220, 2.2, 52, 20, [-0.2, 0.9], [0.5, 0.5]),
    ],
    [
      ...place(1250, 800, 290, -0.5, 68, 23, [-0.4, -0.7], [0.2, 0.9]),
      ...[[110, 260], [690, 900], [700, 470], [1420, 170], [1810, 890]].flatMap(([x, y]) =>
        place(x, y, random(26, 46), random(0, TURN), random(20, 26), 3, [-0.3, 0.2], [0.3, -0.2])),
    ],
  ];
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



// =============================================================================
// BLOOM
// =============================================================================


// BLOOM DRAWER
// Draws two ruffled sheets that open from below like a flower, after the
// wallpaper of Windows 11.
function bloom() {
  const light = [-0.55, -0.55, 0.62];
  const bump = (n, middle, wide) => Math.exp(-(((n - middle) / wide) ** 2));
  // A sheet that hangs from its rim down to a root. Its rim swings from side to
  // side, from the shortest fold in front to the longest at the back.
  // - `root`: where the folds meet
  // - `folds`, `strips`: how many times it swings, and the strips it is drawn as
  // - `way`, `swing`, `reach`: the middle, width and length of a fold, each as
  //   [front, back]
  // - `tip`: the angle at which folds are longest
  // - `glow`: how much light there is, from 0 to 1
  const sheet = ({ root, folds, way, swing, reach, tip, strips, glow }) => {
    // Moves faster at the ends of a fold than between them.
    const ease = (n, much) => n + much * Math.sin(n * TURN) / TURN;
    const spot = (u, v) => {
      const fold = ease(u * folds, 0.55), angle = mix(...way, fold / folds) - 0.16 * Math.sin(v * Math.PI)
        + mix(...swing, fold / folds) * Math.cos(fold * Math.PI) * (1 + 0.16 * Math.sin(fold * 1.9)) * v ** 0.62;
      const wave = 1 + 0.36 * bump(angle, tip, 0.45) + 0.045 * Math.sin(angle * 4.4 + u * 9);
      // Folds lengthen mostly at their ends, which rounds them.
      const far = mix(...reach, ease(fold, 0.85) / folds) * wave * v;
      return [root[0] + Math.cos(angle) * far, root[1] + Math.sin(angle) * far, -fold * 210 - 150 * v * v];
    };
    // Finds how much light a place catches, on either side of the sheet.
    const lit = (u, v) => {
      const here = spot(u, v), [a, b] = [spot(u + 0.0008, v), spot(u, v - 0.02)].map((end) => end.map((n, i) => n - here[i]));
      const out = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], long = Math.hypot(...out) || 1;
      const facing = out.reduce((sum, n, i) => sum + n * light[i], 0) / long * Math.sign(out[2] || 1);
      return Math.max(0, Math.min(1, 0.42 + facing * 0.62)) ** 1.5 * glow;
    };
    // Places the strips closer together where the rim is long or turns.
    const fine = times(strips * 5 + 1, (i) => i / strips / 5), rims = fine.map((u) => spot(u, 1));
    const total = rims.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - rims[i][0], y - rims[i][1]), 0);
    const marks = [0];
    let gone = 0;
    for (let i = 1; i < fine.length; i++) {
      gone += Math.hypot(rims[i][0] - rims[i - 1][0], rims[i][1] - rims[i - 1][1]) / total * 0.5 + 0.5 / (strips * 5);
      if (gone * strips >= marks.length) marks.push(fine[i]);
    }
    const low = 0.2;
    // The back is drawn first, and each strip hides what is behind it.
    return times(marks.length - 1, (i) => {
      // Strips overlap by half, or the page would show between them.
      const [first, middle, last] = [0, 1, 2].map((k) => marks[Math.min(marks.length - 1, marks.length - 2 - i + k)]);
      if (spot(first, 1)[1] > HEIGHT + 60) return [];
      const side = (at) => times(5, (k) => spot(at, mix(low, 1, k / 4)));
      const [x1, y1] = spot(first, low), [x2, y2] = spot(first, 1), rim = [first, middle, last].map((u) => at(spot(u, 1))).join("L");
      const stops = [0.68, 0.84, 0.94, 1].map((v) => [(v - low) / (1 - low), 1, lit(first, v) * mix(0.02, 1.15, ((v - 0.68) / 0.32) ** 1.25)]);
      return [
        { tone: 5, d: polygon([...side(first), spot(middle, 1), ...side(last).reverse()]), fade: { x1, y1, x2, y2, stops } },
        { tone: 1, d: `M${rim}`, width: 1.6, opacity: mix(0.25, 0.9, glow) },
      ];
    }).flat();
  };
  return [
    [{ tone: 2, d: circle(1060, 640, 900), fade: { cx: 1060, cy: 640, r: 900, stops: [[0, 0.7], [0.5, 0.3], [1, 0]] } }],
    sheet({ root: [960, 1330], folds: 9, way: [-1.15, -0.86], swing: [0.3, 0.46], reach: [170, 770], tip: -0.62, strips: 230, glow: 0.62 }),
    sheet({ root: [940, 1330], folds: 13, way: [-1.9, -1.5], swing: [0.34, 0.66], reach: [170, 880], tip: -1.1, strips: 480, glow: 1 }),
  ];
}


// =============================================================================
// AURORA
// =============================================================================


// AURORA DRAWER
// Draws a few upright bands of light that overlap and fade toward the bottom.
function aurora() {
  const band = (tone, x, wide, long, solid) => ({
    tone, d: `M${x} -20h${wide}V${long}h${-wide}Z`,
    fade: { x1: 0, x2: 0, y1: 0, y2: long, stops: [[0, solid], [0.35, solid * 0.6], [0.7, solid * 0.18], [1, 0]] },
  });
  return [
    [band(2, 120, 620, 1080, 0.9), band(2, 1080, 700, 960, 0.8)],
    [band(3, 420, 460, 860, 0.7), band(3, 1420, 300, 1040, 0.7)],
    [band(5, 660, 130, 1000, 0.55), band(4, 1240, 330, 700, 0.55)],
  ];
}
