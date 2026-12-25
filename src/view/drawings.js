// =============================================================================
// DRAWINGS
// =============================================================================
// The nine wallpapers as plain shapes, which src/view/wallpapers.js draws.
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
export const DRAWINGS = { ribbons, ridges, garden, facets, orbits, willow, cute, cityscape, aurora };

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
// Draws misty mountains under a small moon, with a forest of firs in front.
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
  const moon = { cx: 1380, cy: 330 };
  return [
    [
      { tone: 2, d: circle(1380, 330, 620), texture: "grain", fade: { ...moon, r: 620, stops: [[0, 0.75], [0.4, 0.3], [1, 0]] } },
      { tone: 2, d: circle(1380, 330, 47.5) },
      { tone: 4, d: circle(1380, 330, 47.5), texture: "grain", fade: { x1: 1348, x2: 1398, y1: 285, y2: 362, stops: [[0, 0.5], [1, 0]] } },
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
    [...halftone(1, 1330, 470, 350, 15), ...fern(1, 1540, 620, -190), ...flower(1, "foxglove", 960, 780, 120)],
    [...ground(1, 860, 15), ...[["rose", 230, 560], ["allium", 640, 690], ["poppy", 1250, 480], ["tulip", 1670, 620]].flatMap(([kind, x, height]) =>
      flower(2, kind, x, height, random(108, 134)))],
    [...fern(3, 1010, 210, 80), ...[["daisy", 440, 280], ["daisy", 1500, 250]].flatMap(([kind, x, height]) =>
      flower(3, kind, x, height, random(58, 76)))],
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

  // Cuts a triangle into `n` * `n` smaller ones.
  const split = ([a, b, c], n) => {
    const spot = (i, k) => [0, 1, 2].map((axis) => a[axis] + (b[axis] - a[axis]) * i / n + (c[axis] - a[axis]) * k / n);
    return times(n, (i) => times(n - i, (k) => [[spot(i, k), spot(i + 1, k), spot(i, k + 1)],
      ...(i + k < n - 1 ? [[spot(i + 1, k), spot(i + 1, k + 1), spot(i, k + 1)]] : [])])).flat(2);
  };
  const eight = [1, -1].flatMap((x) => [1, -1].flatMap((y) => [1, -1].map((z) => [[x, 0, 0], [0, y, 0], [0, 0, z]])));
  // The sides of a twenty-sided solid are the corners that are nearest.
  const golden = (1 + Math.sqrt(5)) / 2, corners = [1, -1].flatMap((a) => [golden, -golden].flatMap((b) => [[0, a, b], [a, b, 0], [b, 0, a]]));
  const touch = (a, b) => Math.hypot(...a.map((n, i) => n - b[i])) < 2.01;
  const twenty = corners.flatMap((a, i) => corners.slice(i + 1).flatMap((b, k) => corners.slice(i + k + 2)
    .filter((c) => touch(a, b) && touch(b, c) && touch(a, c)).map((c) => [a, b, c])));
  // A round solid with a point raised on every side, each cut into `n` * `n`,
  // or sunk for a `height` under 0.
  const burst = (sides, height, n = 1) => {
    const reach = (point, far) => point.map((x) => x / Math.hypot(...point) * far);
    return sides.flatMap((side) => split(side, n)).flatMap((small) => {
      const three = small.map((point) => reach(point, 1)), top = reach([0, 1, 2].map((i) => three[0][i] + three[1][i] + three[2][i]), 1 + height);
      return three.map((point, i) => [point, three[(i + 1) % 3], top]);
    });
  };
  // Draws a solid turned in space, stretched by `scale` along each axis.
  const form = (faces, x, y, size, scale, [a, b, c]) => {
    const turn = (point) => {
      const [px, py, pz] = point.map((n, i) => n * scale[i]);
      const [y1, z1] = [py * Math.cos(a) - pz * Math.sin(a), py * Math.sin(a) + pz * Math.cos(a)];
      const [x2, z2] = [px * Math.cos(b) + z1 * Math.sin(b), z1 * Math.cos(b) - px * Math.sin(b)];
      return [x + (x2 * Math.cos(c) - y1 * Math.sin(c)) * size, y + (x2 * Math.sin(c) + y1 * Math.cos(c)) * size, z2 * size];
    };
    return faces.map((points) => {
      const placed = points.map(turn), way = facing(placed);
      const inward = way.reduce((sum, n, i) => sum + n * (placed[0][i] - [x, y, 0][i]), 0) < 0;
      return { placed, out: inward ? way.map((n) => -n) : way, near: placed[0][2] + placed[1][2] + placed[2][2] };
    }).filter(({ out }) => out[2] > 0).sort((one, other) => one.near - other.near).flatMap(({ placed, out }) => {
      const d = polygon(placed), shine = lit(out) ** 1.8, [from, to] = [0.34 + shine * 0.66, 0.2 + shine * 0.5].map((n) => 1 - n);
      return [{ tone: 5, d, fade: { ...sheen(placed, 0, 0), stops: [[0, 0.94, from], [1, 0.94, to]] } }, { tone: 5, d, width: 0.6, opacity: 0.4 }];
    });
  };
  return [
    sheet,
    [
      ...form(burst(twenty, -0.34), 1010, 250, 112, [1.1, 1, 0.95], [0.4, 0.5, 0.3]),
      ...form(burst(twenty, 0.2, 2), 1690, 340, 128, [1, 1, 1], [0.6, 0.5, 0.35]),
    ],
    [
      ...form(burst(eight, 0.2), 330, 690, 165, [1, 1.12, 0.9], [0.55, 0.62, 0.3]),
      ...form(burst(twenty, 0.34), 1310, 780, 118, [1, 1, 1], [0.7, 0.3, 0.1]),
      ...[
        [120, 260, burst(twenty, -0.3)], [730, 900, burst(eight, 0.25)], [690, 470, burst(twenty, 0.3)],
        [1420, 130, burst(eight, 0.2)], [1800, 860, burst(twenty, -0.2)],
      ].flatMap(([x, y, faces]) =>
        form(faces, x, y, random(26, 40), [1, random(0.85, 1.1), 1], [random(0.3, 1), random(0.3, 1), random(0, 3)])),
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
// WILLOW
// =============================================================================


// WILLOW DRAWER
// Draws the hanging branches of a willow in flat color, woven through bands of
// cloud, with birds around them.
function willow(random) {
  // A cloud, whose sides wind in and out in rounded tongues of uneven height.
  // - `left`, `right`: how far each tongue reaches, out and in by turns
  const cloud = (tone, top, tall, left, right) => {
    // Follows a side down from `y`, or up it for a `way` of -1.
    const side = (reach, y, way) => {
      const rows = reach.map(() => random(0.7, 1.4)), all = rows.reduce((sum, n) => sum + n, 0);
      return reach.map((x, i) => {
        const end = y + way * tall * rows[i] / all, out = (i % 2 ? -way : way) * Math.abs(end - y) * 0.8, start = y;
        y = end;
        return `L${at([x, start])}C${at([x + out, start])} ${at([x + out, end])} ${at([x, end])}`;
      }).join("");
    };
    return { tone, d: `M${at([left[0], top])}${side(right, top, 1)}${side(left.toReversed(), top + tall, -1)}Z` };
  };
  // The middle of a branch: straight runs with a quarter circle between them.
  const route = (corners, r) => corners.flatMap((here, i) => {
    const [before, after] = [corners[i - 1], corners[i + 1]];
    if (!before || !after) return [here];
    const [u, v] = [before, after].map((end) => [Math.sign(end[0] - here[0]), Math.sign(end[1] - here[1])]);
    return times(13, (k) => [0, 1].map((axis) => here[axis] + r * (u[axis] * (1 - Math.sin(k / 12 * TURN / 4)) + v[axis] * (1 - Math.cos(k / 12 * TURN / 4)))));
  });
  // A branch along a route, as wide as `from`, thinning to `to` after its last
  // corner.
  const branch = (corners, from, to, r) => {
    const line = route(corners, r), last = line.length - 1;
    const sides = [1, -1].map((way) => line.map(([x, y], i) => {
      const [ax, ay] = line[Math.max(0, i - 1)], [bx, by] = line[Math.min(last, i + 1)], long = Math.hypot(bx - ax, by - ay);
      const half = way * (i === last ? to : from) / 2;
      return [x - (by - ay) / long * half, y + (bx - ax) / long * half];
    }));
    return polygon([...sides[0], ...sides[1].reverse()]);
  };
  const drop = (x, y, size) => `M${at([x, y - size * 2.2])}C${at([x + size * 0.2, y - size])} ${at([x + size, y - size * 0.7])} ${at([x + size, y])}`
    + `A${size} ${size} 0 0 1 ${at([x - size, y])}C${at([x - size, y - size * 0.7])} ${at([x - size * 0.2, y - size])} ${at([x, y - size * 2.2])}Z`;
  // A slim leaf that hangs from a strand to one side.
  const leaf = (x, y, long, way) => {
    const spot = (aside, down) => at([x + way * long * aside, y + long * down]);
    return `M${at([x, y])}C${spot(0.36, 0)} ${spot(0.5, 0.45)} ${spot(0.38, 1)}C${spot(0.14, 0.8)} ${spot(0, 0.5)} ${at([x, y])}Z`;
  };
  // A thin strand with leaves on both sides, ending in a drop.
  const strand = (x, y, long, size) => {
    const pairs = Math.max(1, Math.floor(long / size - 1.2));
    return [polygon([[x - size * 0.11, y], [x + size * 0.11, y], [x + 1, y + long], [x - 1, y + long]]), drop(x, y + long + size * 0.5, size * 0.24),
      ...times(pairs, (i) => leaf(x, y + (i + 0.7) * size, size * mix(1.6, 1, i / pairs), i % 2 ? 1 : -1))];
  };
  // A limb runs out, turns down and thins into a strand. Strands hang under it,
  // and smaller limbs leave it on both sides.
  const limb = (x, y, way, wide, reach, fall, depth) => {
    const end = x + way * reach, size = mix(24, 34, Math.min(1, wide / 60)), hung = Math.floor((reach - wide) / 95);
    return [
      branch([[x, y], [end, y], [end, y + fall]], wide, size * 0.22, wide / 2 + 14),
      ...strand(end, y + fall - 2, fall * random(0.5, 0.9), size),
      ...times(hung, (i) => strand(mix(x, end, (i + 0.8) / (hung + 0.8)), y + wide * 0.45, fall * random(0.7, 1.25), size * 0.9)).flat(),
      ...depth ? limb(end, y + fall * random(0.3, 0.4), way, wide * 0.62, reach * random(0.55, 0.68), fall * random(0.75, 0.9), depth - 1) : [],
      ...depth ? limb(end, y + fall * random(0.58, 0.7), -way, wide * 0.5, reach * random(0.32, 0.42), fall * random(0.5, 0.65), depth - 1) : [],
    ];
  };
  // A bough comes down from above the page through square turns, then parts
  // into a limb on each side.
  // - `left`, `right`: the width, reach, fall and depth of each limb
  const bough = (wide, corners, left, right, long) => {
    const [x, y] = corners.at(-1), end = y + Math.min(left[0], right[0]) / 2;
    return [
      branch([[corners[0][0], -80], ...corners.slice(0, -1), [x, end]], wide, wide, wide / 2 + 22), ...strand(x, end - 2, long, 32),
      ...limb(x, y, -1, ...left), ...limb(x, y, 1, ...right),
    ];
  };
  const tree = [
    ...bough(98, [[610, 230], [330, 230], [330, 440]], [54, 170, 260, 1], [50, 140, 230, 1], 330),
    ...bough(98, [[610, 490], [800, 490], [800, 650]], [42, 120, 190, 1], [40, 96, 180, 0], 250),
    ...bough(108, [[1230, 190], [1540, 190], [1540, 400]], [54, 150, 240, 1], [58, 170, 270, 1], 350),
    ...bough(108, [[1230, 410], [1050, 410], [1050, 580]], [44, 104, 220, 0], [44, 136, 200, 1], 300),
    ...bough(46, [[1800, 290]], [26, 70, 180, 0], [28, 84, 200, 0], 260), ...bough(40, [[70, 250]], [22, 60, 170, 0], [24, 76, 200, 0], 280),
    ...[[470, 278, 130], [545, 278, 210], [705, 534, 36], [1360, 246, 270], [1440, 246, 120], [1140, 460, 50]].flatMap((at) => strand(...at, 32)),
  ].map((d) => ({ tone: 5, d }));
  // A bird in flight, or one that sits on a branch, with its feet at `y`.
  // - `way`: 1 to face right, or -1 for left
  const bird = (x, y, size, way, sits) => {
    const spot = (aside, down) => at([x + way * aside * size, y + (down - (sits ? 0.95 : 0)) * size]);
    // The tip of a folded wing sticks out over the tail.
    const back = sits ? `M${spot(-1.6, 0.8)}L${spot(-0.72, 0.2)}L${spot(-1.4, -0.12)}C${spot(-0.8, -0.2)} ${spot(-0.3, -0.2)} ${spot(0.12, -0.46)}`
      : `M${spot(-1.55, 0.1)}C${spot(-0.9, 0.1)} ${spot(-0.3, -0.05)} ${spot(0.12, -0.42)}`;
    const body = `${back}C${spot(0.4, -0.72)} ${spot(0.98, -0.6)} ${spot(0.98, -0.14)}C${spot(0.98, 0.5)} ${spot(0.4, 0.75)} ${spot(-0.1, 0.72)}`
      + `C${spot(-0.6, 0.7)} ${spot(-0.9, 0.5)} ${sits ? spot(-1.6, 0.8) : spot(-1.55, 0.1)}Z`;
    const beak = `M${spot(0.9, -0.36)}L${spot(1.45, -0.14)}L${spot(0.9, 0.02)}Z`;
    const wing = `M${spot(0.3, 0.1)}C${spot(0.35, -0.7)} ${spot(-0.1, -1.35)} ${spot(-0.85, -1.5)}C${spot(-0.95, -1)} ${spot(-0.85, -0.4)} ${spot(-0.45, 0.25)}Z`;
    const legs = [-0.1, 0.2].map((aside) => `M${spot(aside, 0.6)}V${y}`).join("");
    const eye = [x + way * size * 0.6, y - size * (sits ? 1.17 : 0.22)];
    return [
      { tone: 4, d: body }, { tone: 4, d: beak }, sits ? { tone: 4, d: legs, width: size * 0.08 } : { tone: 4, d: wing }, { tone: 3, d: circle(...eye, size * 0.11) },
    ];
  };
  const perched = [[235, 413, 26, 1, true], [1632, 371, 26, -1, true], [1140, 356, 22, 1, true]].flatMap((one) => bird(...one));
  const flying = [[410, 935, 28, 1], [530, 985, 19, 1], [905, 250, 30, -1], [985, 325, 20, -1], [1440, 965, 28, -1], [1090, 990, 20, 1]].flatMap((one) => bird(...one));
  const rain = times(8, (i) => times(11, (k) => drop(70 + i * 58, 190 + k * 74 + (i % 2) * 37, 6))).flat().join("");
  const edge = WIDTH + 90;
  return [
    [
      cloud(3, 150, 460, [-90, -90, -90, -90, -90], [760, 430, 900, 560, 690]),
      { tone: 2, d: rain },
      cloud(1, 130, 330, [980, 1240, 900, 1330], [edge, edge, edge, edge]),
      cloud(1, 640, 400, [380, 610, 300, 560, 420], [1420, 1180, 1610, 1290, edge]),
    ],
    [
      cloud(2, 330, 250, [700, 910, 640], [1240, 1090, 1330]),
      ...tree,
      cloud(2, 330, 110, [500, 575, 470], [740, 680, 800]),
      cloud(2, 250, 80, [1120, 1170], [1330, 1290]),
      ...perched,
    ],
    [
      cloud(1, 900, 230, [-90, -90, -90, -90], [560, 330, 760, 610]),
      cloud(3, 940, 190, [1290, 1530, 1180], [edge, edge, edge]),
      ...flying,
    ],
  ];
}



// =============================================================================
// CUTE
// =============================================================================


// CUTE DRAWER
// Draws tubes that weave up from below in square turns, each ending in the face
// of an animal.
function cute() {
  const pill = (x, y, wide, tall) => `M${at([x - wide / 2, y])}v${tall - wide}a${wide / 2} ${wide / 2} 0 0 0 ${wide} 0v${wide - tall}a${wide / 2} ${wide / 2} 0 0 0 ${-wide} 0Z`;
  const oval = (x, y, rx, ry) => `M${at([x - rx, y])}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
  // Ears and horns behind a head, for its middle and the width of its tube.
  // Each gives what is drawn in the tube's tone, and what is drawn over that.
  const ears = {
    bunny: (x, y, w) => [-1, 1].map((way) => ({
      d: pill(x + way * w * 0.22, y - w * 1.12, w * 0.27, w),
      inner: pill(x + way * w * 0.22, y - w * 1.02, w * 0.12, w * 0.62)
    })),
    cat: (x, y, w) => [-1, 1].map((way) => {
      const ear = (size) => {
        const [out, tip, back] = [[0.5, 0.02], [0.45, -0.66], [0.04, -0.42]].map(([far, up]) => [x + way * w * mix(0.33, far, size), y + w * mix(-0.34, up, size)]);
        return `M${at(out)}L${at([0, 1].map((i) => mix(out[i], tip[i], 0.86)))}Q${at(tip)} ${at([0, 1].map((i) => mix(back[i], tip[i], 0.82)))}L${at(back)}Z`;
      };
      return { d: ear(1), inner: ear(0.5) };
    }),
    bear: (x, y, w) => [-1, 1].map((way) => ({ d: circle(x + way * w * 0.38, y - w * 0.36, w * 0.19), inner: circle(x + way * w * 0.38, y - w * 0.36, w * 0.09) })),
    mouse: (x, y, w) => [-1, 1].map((way) => ({ d: circle(x + way * w * 0.5, y - w * 0.4, w * 0.33), inner: circle(x + way * w * 0.5, y - w * 0.4, w * 0.19) })),
    puppy: (x, y, w) => [-1, 1].map((way) => Object.fromEntries(["d", "inner"].map((part) => [part, pill(x + way * w * 0.47, y - w * 0.16, w * 0.25, w * 0.62)]))),
    deer: (x, y, w) => [-1, 1].map((way) => {
      const [bx, by] = [x + way * w * 0.17, y - w * 0.4];
      const ear = (size) => `M${at([x + way * w * 0.4, y - w * 0.2])}q${way * w * 0.1 * size} ${-w * 0.26 * size} ${way * w * 0.42 * size} ${-w * 0.2 * size}`
        + `q${-way * w * 0.1 * size} ${w * 0.3 * size} ${-way * w * 0.42 * size} ${w * 0.2 * size}Z`;
      const horn = `M${at([bx, by])}V${by - w * 0.3}q0 ${-w * 0.12} ${way * w * 0.12} ${-w * 0.12}h${way * w * 0.06}q${way * w * 0.1} 0 ${way * w * 0.1} ${-w * 0.12}v${-w * 0.08}`
        + `M${at([bx, by - w * 0.28])}V${by - w * 0.56}`;
      return { d: ear(1), inner: ear(0.6), horn };
    }),
  };
  // A face: two eyes, far apart, blushing cheeks and a small mouth.
  const face = (kind, x, y, w) => {
    const low = y + w * 0.01, smile = (from, to, deep) => `M${at([x + from * w, low + w * 0.09])}q${(to - from) * w / 2} ${deep * w} ${(to - from) * w} 0`;
    const twice = ["cat", "bunny", "mouse"].includes(kind);
    return [
      { tone: 5, d: [-1, 1].map((way) => oval(x + way * w * 0.34, low + w * 0.1, w * 0.075, w * 0.045)).join(""), opacity: 0.22 },
      { tone: 5, d: [-1, 1].map((way) => circle(x + way * w * 0.23, low, w * 0.056)).join("") + (twice ? "" : oval(x, low + w * 0.05, w * 0.055, w * 0.038)) },
      { tone: 5, d: twice ? smile(-0.09, 0, 0.09) + smile(0, 0.09, 0.09) : smile(-0.06, 0.06, 0.09), width: Math.max(2, w * 0.028) },
    ];
  };
  // A tube through square turns. `over` lists the straight runs, from the first
  // at 0, that pass over the tubes drawn after it.
  const tube = (kind, tone, wide, corners, over = []) => {
    const last = corners.length - 1, [x, top] = corners[last], y = top + wide / 2, gap = Math.max(9, wide * 0.13), r = wide * 0.5 + 16;
    const near = (from, to) => {
      const long = Math.hypot(to[0] - from[0], to[1] - from[1]), far = Math.min(r, long / 2) / long;
      return [0, 1].map((i) => mix(from[i], to[i], far));
    };
    const d = `M${at(corners[0])}${corners.slice(1, -1).map((here, i) => `L${at(near(here, corners[i]))}Q${at(here)} ${at(near(here, corners[i + 2]))}`).join("")}L${at([x, y])}`;
    const parts = ears[kind](x, y, wide), outline = parts.map((part) => part.d).join("");
    const horns = parts.map((part) => part.horn ?? "").join("");
    return {
      drawn: [
        { tone: 1, d, width: wide + gap * 2 }, ...outline ? [{ tone: 1, d: outline, width: gap * 2 }] : [],
        ...horns ? [{ tone: 1, d: horns, width: wide * 0.07 + gap * 2 }, { tone, d: horns, width: wide * 0.07 }] : [],
        { tone, d, width: wide }, ...outline ? [{ tone, d: outline }] : [],
        { tone: 5, d: parts.map((part) => part.inner).join(""), opacity: 0.22 }, ...face(kind, x, y, wide),
      ],
      again: over.flatMap((i) => {
        const [a, b] = [near(corners[i], corners[i + 1]), near(corners[i + 1], corners[i])], across = a[0] === b[0] ? [1, 0] : [0, 1];
        const along = [across[1] * Math.sign(b[0] - a[0]), across[0] * Math.sign(b[1] - a[1])];
        // The fill runs a little past the gaps beside it, so no seam shows.
        const run = (half, past) => polygon([a, b, b, a].map((end, k) => end.map((n, axis) => n + across[axis] * (k < 2 ? half : -half) + along[axis] * (k % 3 ? past : -past))));
        return [{ tone: 1, d: run(wide / 2 + gap, 0) }, { tone, d: run(wide / 2, 1.5) }];
      }),
    };
  };
  const weave = (tubes) => tubes.map((one) => tube(...one))
    .reduceRight(({ drawn, again }, one) => ({ drawn: [...one.drawn, ...drawn], again: [...again, ...one.again] }), { drawn: [], again: [] });
  const layer = (...tubes) => Object.values(weave(tubes)).flat();
  const foot = HEIGHT + 90;
  return [
    layer(
      ["mouse", 2, 46, [[330, foot], [330, 560], [740, 560], [740, 405]]],
      ["cat", 2, 58, [[1311, foot], [1311, 560], [880, 560], [880, 365]]],
      ["bear", 2, 50, [[1500, foot], [1500, 540], [1650, 540], [1650, 390]]],
    ),
    layer(
      ["bunny", 4, 124, [[250, foot], [250, 820], [640, 820], [640, 470]], [1]],
      ["cat", 3, 82, [[430, foot], [430, 640], [190, 640], [190, 440]]],
      ["mouse", 3, 66, [[850, foot], [850, 660], [525, 660], [525, 395]], [0]],
      ["deer", 4, 144, [[980, foot], [980, 740], [1290, 740], [1290, 435]], [0, 1]],
      ["bear", 3, 74, [[1135, foot], [1135, 590], [1010, 590], [1010, 425]]],
      ["puppy", 3, 112, [[1640, foot], [1640, 800], [1490, 800], [1490, 480]], [0]],
      ["bunny", 4, 70, [[1400, foot], [1400, 940], [1760, 940], [1760, 450]]],
      ["cat", 3, 54, [[1230, foot], [1230, 985], [763, 985], [763, 790]]],
      ["puppy", 4, 70, [[1311, foot], [1311, 880]]],
    ),
    layer(
      ["cat", 4, 150, [[40, foot], [40, 610]]],
      ["bear", 4, 156, [[1890, foot], [1890, 560]]],
    ),
  ];
}



// =============================================================================
// CITYSCAPE
// =============================================================================


// CITYSCAPE DRAWER
// Draws three rows of plain blocks with a few lit windows, in grainy mist under
// a round moon.
function cityscape(random) {
  const box = (x, y, wide, tall) => `M${x} ${y}h${wide}v${tall}h${-wide}Z`;
  // A smaller block on a roof, or none.
  const roofs = [
    () => "",
    (x, y, wide) => box(x + wide * 0.2, y - wide * 0.3, wide * 0.6, wide * 0.3),
    (x, y, wide) => box(x + wide * 0.12, y - wide * 0.16, wide * 0.34, wide * 0.16),
  ];
  // A row of buildings, from the left edge of the page to the right.
  // - `low`, `high`: their heights
  // - `pane`: the size of a window, and `lit`: how many have a light on
  // - `mist`: how thick it is at the foot
  const row = (tone, low, high, slim, broad, pane, lit, mist) => {
    const blocks = [], sides = [], lights = [];
    for (let x = -60, wide; x < WIDTH + 60; x += wide + (random(0, 1) < 0.3 ? 14 : 0)) {
      wide = Math.round(random(slim, broad) / 10) * 10;
      const tall = Math.round(random(low, high) / 10) * 10, y = HEIGHT - tall, depth = Math.round(wide * 0.2);
      blocks.push(box(x, y, wide, tall + 40), roofs[Math.floor(random(0, roofs.length - 0.01))](x, y, wide));
      sides.push(box(x + wide - depth, y, depth, tall + 40));
      const step = pane * 2, across = Math.floor((wide - depth - pane) / step), left = x + (wide - depth - across * step + step - pane) / 2;
      for (let i = 0; i < across; i++) for (let k = 0; k * step < tall - pane; k++) {
        if (random(0, 1) < lit) lights.push(box(Math.round(left + i * step), Math.round(y + pane + k * step), pane, pane));
      }
    }
    const down = { x1: 0, x2: 0, y1: HEIGHT - high, y2: HEIGHT };
    return [
      { tone, d: blocks.join("") },
      { tone: 4, d: sides.join(""), texture: "grain", fade: { ...down, stops: [[0, 0.8], [1, 0.1]] } },
      { tone: 1, d: blocks.join(""), texture: "grain", fade: { ...down, stops: [[0, 0], [1, mist]] } },
      { tone: 5, d: lights.join(""), opacity: mix(0.3, 0.85, (tone - 2) / 2) },
    ];
  };
  return [
    [
      { tone: 2, d: circle(1330, 390, 620), texture: "grain", fade: { cx: 1330, cy: 390, r: 620, stops: [[0, 0.7], [0.4, 0.3], [1, 0]] } },
      { tone: 2, d: circle(1330, 390, 130) },
      { tone: 4, d: circle(1330, 390, 130), texture: "grain", fade: { x1: 1240, x2: 1390, y1: 280, y2: 470, stops: [[0, 0.5], [1, 0]] } },
      ...row(2, 330, 720, 110, 200, 14, 0.13, 0.9),
    ],
    row(3, 200, 480, 140, 240, 18, 0.14, 0.75),
    row(4, 80, 260, 170, 300, 24, 0.12, 0.4),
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
