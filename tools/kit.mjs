// Generators for everything you see. A Sculpt collects solids by colour and material,
// and joins them into as few model parts as it can: the game allows 256 parts across
// all scenery, but 256 triangles in each. Every shape is seeded, so builds repeat.
export const random = seed => () => (seed = seed * 48271 % 2147483647) / 2147483647;
const TAU = 2 * Math.PI, add = (a, b) => a.map((v, i) => v + b[i]), sub = (a, b) => a.map((v, i) => v - b[i]), mid = l => [0, 1, 2].map(k => l.reduce((s, p) => s + p[k], 0) / l.length);
const cross = (u, w) => [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function spin(p, [rx = 0, ry = 0, rz = 0]) {
  let [x, y, z] = p; const t = (a, b, r) => [a * Math.cos(r) - b * Math.sin(r), a * Math.sin(r) + b * Math.cos(r)];
  [x, y] = t(x, y, rz); [y, z] = t(y, z, rx); [z, x] = t(z, x, ry); return [x, y, z];
}
export const circle = (n, r, y = 0, squash = 1, turn = 0) => Array.from({ length: n }, (_, i) => [Math.sin(i * TAU / n + turn) * r, y, Math.cos(i * TAU / n + turn) * r * squash]);
export const turns = (n, fn) => Array.from({ length: n }, (_, i) => fn(i * TAU / n, i));

export class Sculpt {
  constructor(seed = 1, fine = 100) { this.fine = fine; this.rnd = random(seed * 7919 + 13); this.bins = new Map(); this.parts = []; this.stack = []; }
  r(a, b) { return a + (b - a) * this.rnd(); }
  paint(color, material) { const key = color + material; if (!this.bins.has(key)) this.bins.set(key, { color, material, chunks: [] }); this.bin = this.bins.get(key); return this; }
  // Everything made inside fn is turned and moved.
  put(at, yaw, fn) { this.stack.push([at, Array.isArray(yaw) ? yaw : [0, yaw, 0]]); fn(this); this.stack.pop(); return this; }
  // Polygons over points. Faces wind clockwise seen from outside, as the developer's models do.
  solid(points, faces, centre, both) {
    const tris = [];
    for (const f of faces) for (let i = 1; i + 1 < f.length; i++) {
      const t = [f[0], f[i], f[i + 1]], [a, b, c] = t.map(k => points[k]), n = cross(sub(b, a), sub(c, a)); if (dot(n, n) < 1e-9) continue;
      const flip = [t[0], t[2], t[1]]; if (both) tris.push(t, flip); else tris.push(dot(n, sub(a, centre?.(f) ?? mid(points))) > 0 ? flip : t);
    }
    let c = this.bin.chunks.at(-1); if (!c || c.indices.length + tris.length * 3 > 768) this.bin.chunks.push(c = { vertices: [], indices: [] });
    const base = c.vertices.length; let q = points; for (const [at, r] of [...this.stack].reverse()) q = q.map(p => add(spin(p, r), at));
    c.vertices.push(...q.map(p => p.map(v => Math.round(v * this.fine) / this.fine + 0))); c.indices.push(...tris.flat().map(i => i + base)); return this;
  }
  box([x, y, z], [w, h, d], rot = [], taper = 1) {
    const p = []; for (const [k, s] of [[-0.5, 1], [0.5, taper]]) for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) p.push(add(spin([a * w * s, k * h, b * d * s], rot), [x, y, z]));
    return this.solid(p, [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]);
  }
  // Skin over a row of rings that all have the same number of points.
  loft(rings, caps = true) {
    const n = rings[0].length, faces = [], mids = rings.map(mid);
    for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([k * n + i, k * n + j, k * n + n + j, k * n + n + i]); }
    const first = rings[0].map((_, i) => i), last = first.map(i => i + (rings.length - 1) * n), all = mid(mids);
    return this.solid(rings.flat(), caps ? [...faces, first, last] : faces, f => f === first || f === last ? all : mid([mids[Math.floor(f[0] / n)], mids[Math.floor(f[0] / n) + 1]]));
  }
  // A lathe: [height, radius] from bottom to top. The game's own profile shape, so very few bytes.
  lathe(at, sides, rings, color, material, extra = {}) { this.parts.push({ shape: 'profile', position: at, size: [1, 1, 1], color, ink: false, ...(material ? { material } : { glow: true }), sides, profile: rings.map(([y, w, d = w, z = 0]) => [y, w * 2, d * 2, z]), ...extra }); return this; }
  tube(points, radii, sides = 6, caps = true) {
    const rings = points.map((p, i) => {
      const a = sub(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]), l = Math.hypot(...a), d = a.map(v => v / l), side = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], u0 = cross(d, side), ul = Math.hypot(...u0), u = u0.map(v => v / ul), w = cross(d, u), r = radii[i] ?? radii;
      return Array.from({ length: sides }, (_, k) => add(p, u.map((v, q) => (v * Math.cos(k * TAU / sides) + w[q] * Math.sin(k * TAU / sides)) * r)));
    }); return this.loft(rings, caps);
  }
  beam(a, b, r, sides = 3) { return this.tube([a, b], [r, r], sides, false); }
  // A lump of rock or leaves: a rough ball.
  lump([x, y, z], [w, h, d], rough = 0.2, sides = 7, rows = 4) {
    return this.loft(Array.from({ length: rows + 1 }, (_, k) => { const a = (k / rows - 0.5) * Math.PI * 0.94; return circle(sides, 1, 0, 1, k * 0.4).map(([px, , pz]) => { const j = 1 + this.r(-rough, rough); return [x + px * Math.cos(a) * w / 2 * j, y + Math.sin(a) * h / 2 * j, z + pz * Math.cos(a) * d / 2 * j]; }); }));
  }
  // A leaf, flag or sheet seen from both sides: pairs of points along it.
  sheet(pairs) { return this.solid(pairs.flat(), pairs.slice(1).map((_, i) => [2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2]), null, true); }
  blade(at, yaw, length, width, rise, droop, bits = 3) {
    return this.sheet(Array.from({ length: bits + 1 }, (_, k) => { const t = k / bits, w = width * (1 - t) * (t ? 1 : 0.6) + 0.004; return [-w, w].map(s => add(spin([s, rise * t - droop * t * t, length * t], [0, yaw, 0]), at)); }));
  }
  done() {
    for (const { color, material, chunks } of this.bins.values()) for (const c of chunks) this.parts.push({ shape: 'triangles', size: [1, 1, 1], color, ink: false, ...(material === 'glow' ? { glow: true } : { material }), vertices: c.vertices, indices: c.indices });
    return this.parts;
  }
}
// `fine` is the grid points snap to: 100 for centimetres. Big rough shapes use 20 or 10, which
// saves a quarter of their bytes. The whole package has to fit in 512 KB.
const sculpt = (seed, fn, fine) => { const s = new Sculpt(seed, fine); fn(s); return s.done(); };

// Irregular paving that fills a square: each stone is the ground nearest its own seed.
export function paving(seed, size, across, colors, { gap = 0.05, high = 0.05, rough = 0.38, missing = 0 } = {}) {
  return sculpt(seed, s => {
    const cell = size / across, seeds = []; for (let i = -1; i <= across; i++) for (let j = -1; j <= across; j++) { const f = random((i + across) % across * 97 + (j + across) % across * 31 + seed * 1009 + 7); f(); seeds.push([(i + 0.5 + (f() - 0.5) * 2 * rough + (j & 1) * 0.3) * cell - size / 2, (j + 0.5 + (f() - 0.5) * 2 * rough) * cell - size / 2, i >= 0 && j >= 0 && i < across && j < across]); }
    for (const [x, z, own] of seeds) {
      if (!own || s.rnd() < missing) continue;
      let poly = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * cell * 1.4, z + b * cell * 1.4]);
      for (const [a, b] of seeds) if (a !== x || b !== z) { // cut away what is nearer to a neighbour
        const nx = a - x, nz = b - z, l = Math.hypot(nx, nz), far = p => ((p[0] - x) * nx + (p[1] - z) * nz) / l - l / 2 + gap / 2;
        poly = poly.flatMap((p, i) => { const q = poly[(i + 1) % poly.length], u = far(p), v = far(q), cut = [p[0] + (q[0] - p[0]) * u / (u - v), p[1] + (q[1] - p[1]) * u / (u - v)]; return u <= 0 ? (v <= 0 ? [p] : [p, cut]) : (v <= 0 ? [cut] : []); });
      }
      if (poly.length < 3) continue;
      const y = high * s.r(0.55, 1), cx = poly.reduce((t, p) => t + p[0], 0) / poly.length, cz = poly.reduce((t, p) => t + p[1], 0) / poly.length;
      // A sloping rim and a flat top. Nothing underneath, where nobody looks.
      s.paint(...colors[Math.floor(s.rnd() * colors.length)]).solid([...poly.map(([a, b]) => [a, -0.02, b]), ...poly.map(([a, b]) => [cx + (a - cx) * 0.9, y, cz + (b - cz) * 0.9])], [poly.map((_, i) => i + poly.length), ...poly.map((_, i) => [i, (i + 1) % poly.length, (i + 1) % poly.length + poly.length, i + poly.length])]);
    }
  });
}

const LEAF = 'leaf', WOOD = 'wood', STONE = 'stone', IRON = 'iron', STEEL = 'steel';
// ---- Plants and rocks --------------------------------------------------------
export const palm = seed => sculpt(seed, s => {
  const lean = 1.3, at = t => [lean * t * t, 5.4 * t, 0];
  s.paint('8a6a48', WOOD).tube(Array.from({ length: 7 }, (_, i) => at(i / 6)), Array.from({ length: 7 }, (_, i) => (0.27 - i * 0.015) * (i % 2 ? 0.82 : 1.1)), 6);
  for (let i = 0; i < 9; i++) {
    const yaw = i * 2.4, up = s.r(0.3, 1.3), long = s.r(2.4, 3.1), rib = Array.from({ length: 5 }, (_, k) => { const t = k / 4; return add(spin([0, up * t - 2.5 * t * t, long * t], [0, yaw, 0]), at(1)); });
    s.paint(i % 3 ? '4c8747' : '6b9c4b', LEAF);
    for (const side of [-1, 1]) s.sheet(rib.map((p, k) => [p, add(p, spin([side * [0.12, 0.55, 0.42, 0.5, 0.03][k], -0.16, 0.12], [0, yaw, 0]))]));
  }
  s.paint('6b4526', WOOD); for (let i = 0; i < 3; i++) s.lump(add(at(0.97), [Math.sin(i * 2.1) * 0.25, -0.15, Math.cos(i * 2.1) * 0.25]), [0.26, 0.3, 0.26], 0.05, 4, 2);
}, 50);
export const tree = (seed, leaves, height = 4.2, spread = 1) => sculpt(seed, s => {
  const top = [s.r(-0.4, 0.4), height * 0.5, s.r(-0.4, 0.4)];
  s.paint('65503c', WOOD).tube([[0, -0.2, 0], [0.08, height * 0.2, 0.05], top], [0.34, 0.2, 0.15], 6);
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + s.r(-0.3, 0.3), out = i ? s.r(0.8, 1.35) * spread : 0, at = [top[0] + Math.sin(a) * out, height * s.r(0.62, 0.88) + (i ? 0 : height * 0.12), top[2] + Math.cos(a) * out];
    s.paint('65503c', WOOD).beam(top, at, 0.07, 3); s.paint(leaves[i % leaves.length], LEAF).lump(at, [s.r(1.6, 2.2) * spread, s.r(1.1, 1.6), s.r(1.6, 2.2) * spread], 0.2, 7, 3);
    for (let k = 0; k < 3; k++) { const b = s.r(0, TAU); s.blade(add(at, [Math.sin(b) * 0.75 * spread, s.r(-0.4, 0.5), Math.cos(b) * 0.75 * spread]), b, s.r(0.4, 0.7), 0.2, 0.25, 0.35, 1); }
  }
}, 20);
export const cypress = seed => sculpt(seed, s => {
  s.paint('5a4431', WOOD).beam([0, -0.1, 0], [0, 1, 0], 0.16, 6);
  s.paint('365f39', LEAF).loft(Array.from({ length: 10 }, (_, k) => { const t = k / 9, r = (Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1) ** 0.8) * 0.78 + 0.06) * (k % 2 ? 1 : 0.72) * (k > 7 ? 0.75 : 1); return circle(7, r, 0.5 + t * 4.7, 1, k * 0.39).map(p => [p[0] * s.r(0.85, 1.15), p[1] + s.r(-0.1, 0.1), p[2] * s.r(0.85, 1.15)]); }));
  s.paint('4d7a45', LEAF); for (let i = 0; i < 14; i++) { const t = s.r(0.1, 0.8), a = i * 2.4; s.blade([Math.sin(a) * 0.5 * (1.1 - t), 0.6 + t * 5, Math.cos(a) * 0.5 * (1.1 - t)], a, 0.45, 0.16, 0.5, 0.1, 1); }
}, 20);
export const shrub = (seed, leaves, bloom) => sculpt(seed, s => {
  for (let i = 0; i < 4; i++) s.paint(leaves[i % leaves.length], LEAF).lump([Math.sin(i * 1.9) * 0.42, 0.34 + (i % 2) * 0.16, Math.cos(i * 1.9) * 0.4], [s.r(0.7, 1), s.r(0.6, 0.85), s.r(0.7, 1)], 0.2, 6, 3);
  for (let i = 0; i < 9; i++) s.paint(leaves[i % leaves.length], LEAF).blade([0, 0.4, 0], i * 2.4, s.r(0.7, 1), 0.14, s.r(0.2, 0.7), 0.3, 1);
  if (bloom) { s.paint(bloom, 'canvas'); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = s.r(0.35, 0.72); s.lump([Math.sin(a) * r, 1 - r * 0.75, Math.cos(a) * r], [0.2, 0.16, 0.2], 0.1, 4, 2); } }
});
export const tussock = (seed, colors, tall = 0.42) => sculpt(seed, s => { for (let i = 0; i < 12; i++) s.paint(colors[i % colors.length], 'grass').blade([s.r(-0.12, 0.12), -0.03, s.r(-0.12, 0.12)], i * 2.4, s.r(0.12, 0.34), 0.03, s.r(0.6, 1) * tall * 1.5, tall * 0.4, 2); });
export const flowers = (seed, colors) => sculpt(seed, s => {
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = s.r(0.05, 0.42), x = Math.sin(a) * r, z = Math.cos(a) * r, h = s.r(0.22, 0.42);
    s.paint('5f8745', LEAF).blade([x, 0, z], a, 0.05, 0.014, h, 0, 1).blade([x, 0, z], a + 2, 0.16, 0.035, 0.16, 0.05, 2); s.paint(colors[i % colors.length], 'canvas').loft([circle(5, 0.02, h - 0.02).map(p => add(p, [x, 0, z])), circle(5, 0.075, h + 0.05).map(p => add(p, [x, 0, z]))]);
  }
});
export const fern = seed => sculpt(seed, s => { for (let i = 0; i < 9; i++) { const yaw = i * 2.4; s.paint(i % 2 ? '4b7a42' : '628f49', LEAF); s.sheet(Array.from({ length: 7 }, (_, k) => { const t = k / 6, w = (k % 2 ? 0.15 : 0.07) * (1.2 - t); return [-w, w].map(v => spin([v, 0.75 * t - 0.62 * t * t, 0.85 * t], [0, yaw, 0])); })); } });
// Hangs down a wall from its top edge. Outward is +Z.
export const ivy = seed => sculpt(seed, s => {
  for (let i = 0; i < 9; i++) { let x = -1 + i * 0.25, y = 0.1; const drop = s.r(0.9, 2.8); while (y > -drop) { // single leaves, facing out
    const w = s.r(0.13, 0.24), h = s.r(0.3, 0.44), k = s.r(-0.12, 0.12), z = s.r(0.09, 0.2); s.paint(s.rnd() < 0.6 ? '46723c' : '6a8f45', LEAF).solid([[x, y, 0.02], [x + w, y - h * 0.4, z], [x + k, y - h, 0.05], [x - w, y - h * 0.4, z]], [[0, 1, 2, 3]], () => [x, y, -9]); x += s.r(-0.2, 0.2); y -= h * 0.66; } }
});
export const rock = (seed, color, dark, moss) => sculpt(seed, s => {
  s.paint(color, STONE).lump([0, 0.42, 0], [1.7, 1.25, 1.4], 0.2, 8, 4); s.paint(dark, STONE).lump([0.75, 0.2, 0.3], [0.9, 0.7, 0.8], 0.22, 6, 3).lump([-0.6, 0.14, 0.62], [0.55, 0.45, 0.6], 0.2, 5, 2);
  if (moss) s.paint(moss, LEAF).lump([-0.12, 0.98, 0], [1, 0.3, 0.8], 0.25, 7, 2);
});
// Tall weathered rock standing in the sea. Also the far islands, at a large scale.
export const stack = (seed, wide, color, green) => sculpt(seed, s => {
  const rows = 6, ring = (t, grow) => circle(8, 1, 0, 0.8, t).map(([x, , z], i) => { const j = grow * (1 + 0.16 * Math.sin(i * 2.3 + seed) + s.r(-0.12, 0.12)); return [x * j, 0, z * j]; });
  for (const [cx, cz, h, w] of [[0, 0, 9, wide], [wide * 0.8, wide * 0.4, 5.2, wide * 0.55], [-wide * 0.7, wide * 0.5, 3.4, wide * 0.5]]) {
    const width = t => w * (1.05 - t * 0.62 + (t < 0.15 ? 0.25 : 0) - (t > 0.95 ? 0.22 : 0));
    s.paint(color, STONE).loft(Array.from({ length: rows }, (_, k) => { const t = k / (rows - 1); return ring(t * 0.5, width(t) * (k % 2 ? 0.93 : 1.04)).map(p => [p[0] + cx, t * h - 1.5, p[2] + cz]); }));
    s.paint(green, 'grass').lump([cx, h - 1.45, cz], [width(1) * 2.1, 0.8, width(1) * 1.8], 0.12, 7, 2);
  }
}, 10);
// A far island: a noisy height field, bare rock above and green below.
export const island = seed => sculpt(seed, s => {
  const n = 15, m = 9, bump = Array.from({ length: 5 }, () => [s.r(-9, 9), s.r(-3, 3), s.r(3, 7), s.r(2.5, 7)]), high = (x, z) => bump.reduce((t, [a, b, r, h]) => Math.max(t, h * Math.exp(-((x - a) ** 2 + (z - b) ** 2 * 1.6) / r / r * 1.6)), 0);
  const p = Array.from({ length: n * m }, (_, i) => { const x = (i % n - (n - 1) / 2) * 2, z = (Math.floor(i / n) - (m - 1) / 2) * 1.7, edge = Math.max(0, (x / 14) ** 2 + (z / 6.8) ** 2 - 0.45); return [x + s.r(-0.5, 0.5), high(x, z) * s.r(0.85, 1.12) + 1 - edge * 4.4, z + s.r(-0.5, 0.5)]; });
  for (let k = 0; k + 1 < m; k++) for (let i = 0; i + 1 < n; i++) { const a = k * n + i, y = (p[a][1] + p[a + n + 1][1]) / 2; if (y > 0) s.paint(...y > 4 ? ['8f8272', STONE] : y > 1.5 ? ['647f4d', 'grass'] : ['c9b78c', STONE]).solid([p[a], p[a + 1], p[a + n + 1], p[a + n]], [[0, 1, 2, 3]], () => [p[a][0], -50, p[a][2]]); }
}, 10);
export const seaweed = seed => sculpt(seed, s => { s.paint('4a5a35', LEAF); for (let i = 0; i < 9; i++) s.blade([s.r(-0.3, 0.3), 0.03, s.r(-0.3, 0.3)], i * 2.4, s.r(0.4, 0.9), 0.05, 0.12, 0.13, 3); s.paint('d9cdb4', STONE).lump([0.3, 0.04, 0.4], [0.2, 0.1, 0.16], 0.2, 5, 2); });
export const driftwood = seed => sculpt(seed, s => s.paint('a39580', WOOD).tube([[-1.3, 0.12, 0], [-0.4, 0.2, 0.15], [0.5, 0.16, -0.05], [1.4, 0.32, 0.1]], [0.1, 0.17, 0.14, 0.05], 6).beam([0.3, 0.2, 0], [0.7, 0.65, 0.4], 0.05, 4).beam([-0.5, 0.2, 0.1], [-0.8, 0.5, -0.35], 0.045, 4));

// ---- Buildings -----------------------------------------------------------------
// Overlapping rows of tiles up one slope, from z = far (at y) in to z = 0 (at y + rise).
export function slope(s, width, far, y, rise, colors) {
  const rows = Math.ceil(Math.hypot(far, rise) / 0.62), line = []; // a saw-tooth sheet: a lip, then a run up to the next lip
  for (let k = 0; k < rows; k++) line.push([y + rise * k / rows + 0.04, far * (1 - k / rows)], [y + rise * k / rows + 0.17, far * (1 - k / rows) + 0.03]);
  line.push([y + rise + 0.1, 0]); s.paint(colors[0], 'slate').solid(line.flatMap(([h, z], i) => { const w = width / 2 + (i % 4 < 2 ? 0.05 : -0.03); return [[-w, h, z], [w, h, z]]; }), line.slice(1).map((_, i) => [2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2]), () => [0, y - 9, -far]);
}
// A timber-framed town house round a w by d box, ridge along X, door on +Z.
export const house = (seed, { w, d, h, rise, roof, beam = '55402e', door }) => sculpt(seed, s => {
  const X = w / 2, Z = d / 2, t = 0.18;
  s.paint('8d8474', STONE); for (const z of [-Z, Z]) for (let x = -X; x < X - 0.1; x += w / 3) if (z < 0 || Math.abs(x + w / 6 - door) > 1.6) s.box([x + w / 6, 0.28, z], [w / 3 - 0.05, s.r(0.5, 0.72), 0.24]); // footing stones
  for (const x of [-X, X]) s.box([x, 0.28, 0], [0.24, 0.6, d + 0.2]);
  s.paint(beam, WOOD);
  for (const x of [-X, X]) for (const z of [-Z, Z]) s.box([x, h / 2, z], [0.32, h, 0.32]);
  for (const y of h > 4.5 ? [h - 0.1, h * 0.52] : [h - 0.1]) { for (const z of [-Z, Z]) s.box([0, y, z], [w + 0.5, 0.24, 0.3]); for (const x of [-X, X]) s.box([x, y, 0], [0.3, 0.24, d + 0.5]); }
  for (const x of [-X, X]) {
    s.box([x, h + rise * 0.45, 0], [t, rise * 0.9, 0.2]); for (const k of [-1, 1]) s.box([x, h + rise * 0.28, k * Z * 0.42], [t, rise * 0.75, 0.16], [k * 0.75, 0, 0]);
    for (const k of [-1, 1]) s.box([x * 1.075, h + rise / 2 + 0.06, k * Z / 2], [0.12, 0.3, Math.hypot(Z, rise) + 0.5], [k * Math.atan2(rise, Z), 0, 0]); // boards along the gable
  }
  for (const k of [-1, 1]) s.box([k * X * 0.86, h * 0.8, Z + 0.02], [0.14, h * 0.45, 0.16], [0, 0, k * 0.7]);
  for (const yaw of [0, Math.PI]) s.put([0, 0, 0], yaw, () => slope(s, w + 0.8, Z + 0.45, h - 0.32, rise + 0.32, roof));
  s.paint(roof[0], 'slate').box([0, h + rise + 0.2, 0], [w + 0.7, 0.16, 0.34]);
  s.paint('9a5a44', 'brick').box([-X * 0.55, h + rise * 0.9, -Z * 0.4], [0.75, rise * 1.1, 0.75]).box([-X * 0.55, h + rise * 1.47, -Z * 0.4], [0.95, 0.18, 0.95]);
  s.put([door, 0, Z], 0, () => {
    s.paint('3e6470', 'paint').box([0, 1.15, 0.03], [1.1, 2.2, 0.12]); s.paint(beam, WOOD).box([-0.65, 1.2, 0.08], [0.18, 2.4, 0.26]).box([0.65, 1.2, 0.08], [0.18, 2.4, 0.26]).box([0, 2.4, 0.12], [1.7, 0.2, 0.36]);
    s.paint('8d8474', STONE).box([0, 0.08, 0.4], [1.6, 0.16, 0.7]); s.paint('ffcf7a', 'glow').box([0.95, 2.05, 0.28], [0.16, 0.26, 0.16]);
  });
});
// Modules that the build script lays along walls. Outward is +Z, and the origin is on the wall.
export const windowUnit = (seed, shutter, box) => sculpt(seed, s => {
  s.paint('54402f', WOOD).box([-0.5, 0, 0.05], [0.12, 1.4, 0.16]).box([0.5, 0, 0.05], [0.12, 1.4, 0.16]).box([0, 0.7, 0.07], [1.24, 0.14, 0.22]).box([0, -0.72, 0.1], [1.36, 0.12, 0.3]).box([0, 0, 0.06], [0.07, 1.4, 0.1]).box([0, 0.12, 0.06], [1, 0.07, 0.1]);
  s.paint('ffd28a', 'glow').box([0, 0, 0.02], [0.94, 1.32, 0.05]);
  s.paint(shutter, 'paint'); for (const k of [-1, 1]) s.box([k * 0.82, 0, 0.1], [0.52, 1.36, 0.07], [0, k * -0.14, 0]).box([k * 0.82, 0.4, 0.14], [0.4, 0.1, 0.06], [0, k * -0.14, 0]).box([k * 0.82, -0.4, 0.14], [0.4, 0.1, 0.06], [0, k * -0.14, 0]);
  if (box) { s.paint('7a5a3c', WOOD).box([0, -0.86, 0.26], [1.2, 0.22, 0.28]); s.paint('56813f', LEAF).lump([-0.3, -0.7, 0.3], [0.6, 0.3, 0.34], 0.25, 6, 2).lump([0.3, -0.7, 0.3], [0.6, 0.3, 0.34], 0.25, 6, 2); s.paint('d9506a', 'canvas'); for (let i = 0; i < 6; i++) s.lump([-0.5 + i * 0.2, -0.56 + (i % 2) * 0.05, 0.36], [0.13, 0.11, 0.13], 0.1, 4, 2); }
});
export const archWindow = sculpt(3, s => {
  s.paint('d8cdb4', STONE); for (const k of [-1, 1]) for (let i = 0; i < 4; i++) s.box([k * 0.68, -0.8 + i * 0.44, 0.06], [i % 2 ? 0.3 : 0.42, 0.42, 0.22]);
  for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * Math.PI; s.box([Math.sin(a) * 0.68, 0.78 + Math.cos(a) * 0.68, 0.08], [0.32, i === 3 ? 0.5 : 0.36, 0.26], [0, 0, -a]); } s.box([0, -1.08, 0.12], [1.9, 0.16, 0.36]);
  s.paint('ffd28a', 'glow').loft([0, 0.05].map(z => [[-0.55, -1, z], [0.55, -1, z], [0.55, 0.75, z], [0.32, 1.2, z], [0, 1.35, z], [-0.32, 1.2, z], [-0.55, 0.75, z]]));
  s.paint('3c3f44', IRON).box([0, 0.1, 0.06], [0.06, 2.4, 0.06]); for (const y of [-0.5, 0, 0.5]) s.box([0, y, 0.06], [1.1, 0.05, 0.06]);
});
// Five metres of worn stones along the top of a wall.
// With `wall`, a few blocks stand proud of the face below as well.
export const coping = (seed, colors, wall, deep = 0.55, tall = 0.42) => sculpt(seed, s => { let x = -2.5; while (x < 2.4) { const w = Math.min(2.52 - x, s.r(0.55, 1)); s.paint(colors[Math.floor(s.rnd() * colors.length)], STONE).box([x + w / 2, 0.05 - tall / 2 + s.r(-0.02, 0.03), 0.1 - deep / 2 + s.r(-0.02, 0.05)], [w - 0.04, tall, deep], [s.r(-0.02, 0.02), s.r(-0.03, 0.03), 0], 0.94); x += w; } if (wall) for (let i = 0; i < 15; i++) s.paint(colors[i % colors.length], STONE).box([-1.95 + (i % 5) * 0.92 + s.r(-0.12, 0.12) + (i / 5 & 1) * 0.25, -0.85 - Math.floor(i / 5) * 0.72, 0], [s.r(0.5, 0.95), s.r(0.36, 0.6), s.r(0.1, 0.22)]); });
export const cornice = (color, dark) => sculpt(4, s => { s.paint(color, STONE).box([0, -0.08, 0.05], [5, 0.24, 0.5]).box([0, -0.3, 0.02], [5, 0.2, 0.28]); s.paint(dark, STONE); for (let i = 0; i < 8; i++) s.box([-2.19 + i * 0.625, -0.3, 0.16], [0.2, 0.2, 0.18]); });
export const girder = sculpt(5, s => { s.paint('59646e', STEEL).box([0, -0.03, 0.04], [5, 0.1, 0.32]).box([0, -0.23, 0], [5, 0.4, 0.08]).box([0, -0.45, 0.04], [5, 0.08, 0.32]); for (let i = 0; i < 5; i++) s.box([-2 + i, -0.24, 0.08], [0.08, 0.36, 0.2]); s.paint('d9a531', 'paint'); for (let i = 0; i < 7; i++) s.box([-2.14 + i * 0.714, -0.03, 0.205], [0.36, 0.09, 0.02]); });
// Folded steel sheet, 2.5 m wide and 2.2 m tall, with its base at 0.
export const corrugated = color => sculpt(6, s => {
  const p = Array.from({ length: 21 }, (_, i) => [-1.25 + i * 0.125, 0.02 + (Math.floor((i + 1) / 2) % 2) * 0.09]);
  s.paint(color, 'paint').solid([...p.map(([x, z]) => [x, 0.12, z]), ...p.map(([x, z]) => [x, 2.06, z])], p.slice(1).map((_, i) => [i, i + 1, i + 22, i + 21]), () => [0, 1, -50]); s.box([0, 0.07, 0.06], [2.5, 0.14, 0.14]).box([0, 2.12, 0.06], [2.5, 0.14, 0.14]);
});
export const containerDoor = sculpt(7, s => { s.paint('c9ced0', STEEL); for (const x of [-0.75, -0.35, 0.35, 0.75]) s.beam([x, 0.1, 0.18], [x, 2.05, 0.18], 0.035, 5).box([x, 0.9, 0.2], [0.3, 0.05, 0.05]); s.paint('e9e2cf', 'paint').box([0.55, 1.65, 0.14], [0.7, 0.3, 0.03]).box([-0.6, 1.4, 0.14], [0.3, 0.3, 0.03]); });
export const step = (w, color, material, jitter = 0.03) => sculpt(8, s => { s.paint(color, material); const n = material === STONE ? Math.round(w / 0.9) : 1; for (let i = 0; i < n; i++) s.box([-w / 2 + (i + 0.5) * w / n, -0.12 + s.r(-jitter, jitter) / 2, 0], [w / n - 0.02, 0.34, 0.66]); });
export const cleat = (w, color, material) => sculpt(9, s => s.paint(color, material).box([0, 0.02, 0], [w, 0.09, 0.14]).box([-w / 2 + 0.05, 0.05, 0], [0.12, 0.2, 0.7]).box([w / 2 - 0.05, 0.05, 0], [0.12, 0.2, 0.7]));
// The ring of cut stones round a tunnel mouth 4 m wide and 2.8 m high.
export const tunnelMouth = (wide, seed) => sculpt(seed, s => { s.paint('b99b69', STONE); for (const k of [-1, 1]) for (let i = 0; i < 5; i++) s.box([k * (wide / 2 + 0.25), 0.28 + i * 0.56, 0.1], [i % 2 ? 0.55 : 0.8, 0.54, 0.4]); for (let i = 0; i < 9; i++) s.box([(i - 4) * wide / 8, 3.08, 0.12], [wide / 8 - 0.03, i === 4 ? 0.85 : 0.6, 0.44], [0, 0, (i - 4) * -0.05]); s.paint('7d6540', STONE).box([0, 3.12, 0.38], [0.34, 0.5, 0.1]); });

// ---- Things -------------------------------------------------------------------------
export const lampPost = sculpt(10, s => {
  s.lathe([0, 0, 0], 10, [[0, 0.24], [0.12, 0.24], [0.2, 0.15], [0.5, 0.12], [0.6, 0.07], [2.9, 0.05], [3, 0.12], [3.06, 0.12]], '33393e', IRON); s.lathe([0, 3.08, 0], 6, [[0, 0.12], [0.42, 0.2], [0.46, 0]], 'ffd58a'); s.lathe([0, 3.5, 0], 6, [[0, 0.3], [0.06, 0.28], [0.26, 0.06], [0.4, 0]], '33393e', IRON);
  s.paint('33393e', IRON); for (const k of [-1, 1]) s.beam([k * 0.45, 2.75, 0], [0, 2.75, 0], 0.025).beam([k * 0.42, 2.75, 0], [0, 2.4, 0], 0.02);
});
export const floodlight = sculpt(11, s => { s.paint('6d7a86', STEEL); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) s.beam([x * 0.35, 0, z * 0.35], [x * 0.14, 7, z * 0.14], 0.045); for (let i = 0; i < 6; i++) for (const k of [-1, 1]) { const a = 0.35 - i * 0.035, b = a - 0.035, y = i * 1.15; s.beam([-a * k, y, 0.35 - i * 0.035], [b * k, y + 1.15, b], 0.022, 3).beam([-a * k, y, -a], [b * k, y + 1.15, -b], 0.022, 3); } s.paint('33393e', IRON).box([0, 7.15, 0.1], [1.9, 0.75, 0.3], [0.35, 0, 0]); s.paint('fff1c9', 'glow'); for (const x of [-0.6, 0, 0.6]) s.box([x, 7.1, 0.27], [0.45, 0.5, 0.06], [0.35, 0, 0]); });
export const boat = seed => sculpt(seed, s => {
  const at = t => { const w = Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) ** 0.7 * 0.92, lift = (t - 0.4) ** 2 * 1.2; return [[-w, 0.62 + lift], [-w * 0.8, 0.12 + lift * 0.6], [0, -0.22 + lift * 0.5], [w * 0.8, 0.12 + lift * 0.6], [w, 0.62 + lift]].map(([x, y]) => [x, y, -2.4 + t * 4.8]); }, ribs = Array.from({ length: 8 }, (_, i) => at(i / 7 * 0.98));
  s.paint('b9503c', 'paint').solid(ribs.flat(), ribs.slice(1).flatMap((_, k) => [0, 1, 2, 3].map(i => [k * 5 + i, k * 5 + i + 1, k * 5 + i + 6, k * 5 + i + 5])), null, true); s.solid(ribs[0], [[0, 1, 2, 3, 4]], null, true);
  s.paint('e9dfc8', 'paint'); for (const i of [0, 4]) s.tube(ribs.map(r => r[i]), 0.06, 4); s.paint('8a6240', WOOD); for (const z of [-1.4, -0.2, 1]) s.box([0, 0.42, z], [1.5, 0.08, 0.36]);
  s.beam([0, 0, 0.5], [0, 3.4, 0.5], 0.05, 6).beam([0, 1, 0.5], [0, 1.1, -1.8], 0.04, 5).beam([0.4, 0.55, -1.8], [0.6, 0.6, 1.3], 0.03, 4); s.paint('efe3cb', 'canvas').tube([[0, 1.16, 0.3], [0, 1.24, -0.6], [0, 1.2, -1.7]], [0.13, 0.17, 0.08], 6);
});
export const stall = (seed, cloth) => sculpt(seed, s => {
  s.paint('7b5638', WOOD); for (const x of [-1.3, 1.3]) for (const z of [-0.8, 0.8]) s.box([x, z < 0 ? 1.35 : 1.15, z], [0.1, z < 0 ? 2.7 : 2.3, 0.1]); s.box([0, 0.85, 0.1], [2.7, 0.08, 1.4]).box([0, 0.45, 0.72], [2.6, 0.7, 0.06]);
  for (let i = 0; i < 6; i++) { const x = -1.5 + i * 0.5; s.paint(i % 2 ? 'efe3cb' : cloth, 'canvas').sheet([[[x, 2.75, -0.95], [x + 0.5, 2.75, -0.95]], [[x, 2.62, 0.1], [x + 0.5, 2.62, 0.1]], [[x, 2.25, 1.15], [x + 0.5, 2.25, 1.15]], [[x + 0.12, 1.98, 1.17], [x + 0.38, 1.98, 1.17]]]); }
  [['d2622f', -0.85], ['c43f3a', 0], ['8fa53c', 0.85]].forEach(([c, x]) => { s.paint('a37a4c', WOOD).box([x, 0.98, 0.2], [0.72, 0.18, 0.9], [0.15, 0, 0]); s.paint(c, 'canvas'); for (let i = 0; i < 9; i++) s.lump([x - 0.22 + (i % 3) * 0.22, 1.1, -0.06 + Math.floor(i / 3) * 0.24], [0.24, 0.2, 0.24], 0.08, 4, 2); });
});
export const fishes = seed => sculpt(seed, s => { s.paint('dbe9ec', 'quartz').box([0, 0.05, 0], [2.7, 0.12, 1]); for (let i = 0; i < 9; i++) s.paint(i % 3 ? '7f97a3' : 'c9775c', 'quartz').put([-1.2 + i * 0.3, 0.16, s.r(-0.12, 0.12)], s.r(-0.2, 0.2), () => s.loft([[-0.34, 0.02], [-0.06, 0.09], [0.27, 0.015]].map(([z, r]) => [[-r, 0, z], [0, r, z], [r, 0, z], [0, -r * 0.7, z]])).sheet([[[0, 0, 0.26], [0, 0.02, 0.26]], [[-0.02, -0.08, 0.4], [0.02, 0.1, 0.4]]])); });
export const bunting = (seed, long, sag) => sculpt(seed, s => { const at = t => [(t - 0.5) * long, -sag * 4 * t * (1 - t), 0], n = Math.round(long / 0.7); s.paint('3a3230', WOOD).tube(Array.from({ length: 7 }, (_, i) => at(i / 6)), 0.02, 3, false); for (let i = 0; i < n; i++) { const p = at((i + 0.5) / n), z = s.r(-0.12, 0.12); s.paint(['d8573f', 'efc04f', '3f8f95'][i % 3], 'canvas').sheet([[add(p, [-0.2, 0, 0]), add(p, [0.2, 0, 0])], [add(p, [-0.01, -0.44, z]), add(p, [0.01, -0.44, z])]]); } });
export const nets = seed => sculpt(seed, s => { s.paint('5a4a38', WOOD).beam([-1.7, 0, 0], [-1.7, 2.1, 0], 0.06, 5).beam([1.7, 0, 0], [1.7, 2.1, 0], 0.06, 5).beam([-1.9, 2, 0], [1.9, 2, 0], 0.05, 5); s.paint('8c8f6e', 'canvas'); for (let i = 0; i < 9; i++) s.beam([-1.6 + i * 0.4, 2, 0], [-1.6 + i * 0.4 + s.r(-0.15, 0.15), s.r(0.3, 0.6), s.r(0.1, 0.3)], 0.018, 3); for (let i = 0; i < 4; i++) s.beam([-1.6, 1.7 - i * 0.35, 0.05 + i * 0.05], [1.6, 1.65 - i * 0.35, 0.05 + i * 0.05], 0.018, 3); ['d8573f', 'efc04f', 'd8573f'].forEach((c, i) => s.paint(c, 'paint').lump([-1 + i, 0.45 + (i % 2) * 0.2, 0.3], [0.32, 0.36, 0.32], 0.02, 7, 4)); });
export const fountain = sculpt(12, s => { s.lathe([0, 0, 0], 16, [[0, 1.7], [0.14, 1.75], [0.2, 1.6], [0.5, 1.62], [0.58, 1.72], [0.64, 1.7], [0.64, 1.45], [0.3, 1.4], [0.3, 0]], 'c4b9a2', STONE).lathe([0, 0.3, 0], 16, [[0, 1.42], [0.2, 1.42], [0.21, 0]], '58acc4', 'water').lathe([0, 0.3, 0], 12, [[0, 0.32], [0.3, 0.3], [0.5, 0.16], [0.95, 0.14], [1.05, 0.75], [1.18, 0.85], [1.2, 0.72], [1.1, 0.3], [1.5, 0.12], [1.75, 0.3], [1.82, 0.32], [1.84, 0]], 'b5ab98', STONE).lathe([0, 1.42, 0], 12, [[0, 0.7], [0.04, 0.7], [0.05, 0]], '58acc4', 'water'); s.paint('bfe4ea', 'water'); turns(8, a => s.sheet([[0.72, 1.45, 0.06], [0.92, 1.38, 0.06], [1.05, 1, 0.05], [1.12, 0.5, 0.05]].map(([r, y, w]) => [-w, w].map(x => spin([x, y, r], [0, a, 0]))))); });
export const spire = sculpt(13, s => { // on a roof slab 8.8 m across
  for (let i = 0; i < 9; i++) { const t = i / 9; s.paint(i % 2 ? '54585f' : '474b53', 'slate').loft([0, 1].map(k => { const w = (4.7 - k * 0.62) * (1 - t) ** 1.12 + 0.12; return [[-w, 0, -w], [w, 0, -w], [w, 0, w], [-w, 0, w]].map(p => add(p, [0, i * 0.68 + k * 0.74, 0])); })); }
  s.lathe([0, 6, 0], 8, [[0, 0.16], [0.3, 0.05], [0.7, 0.05], [0.8, 0.2], [1, 0.2], [1.1, 0.03], [2.1, 0.02]], 'c99b45', 'brass'); s.paint('c99b45', 'brass').box([0, 7.75, 0], [1.3, 0.05, 0.05]).sheet([[[0.4, 7.55, 0], [0.4, 7.95, 0]], [[0.75, 7.75, 0], [0.75, 7.78, 0]]]);
});
export const bell = sculpt(14, s => { s.lathe([0, 0, 0], 14, [[0, 0.75], [0.08, 0.78], [0.3, 0.6], [0.7, 0.46], [1, 0.4], [1.15, 0.22], [1.2, 0]], 'b98a3a', 'brass'); s.paint('55402e', WOOD).box([0, 1.45, 0], [7, 0.26, 0.3]).box([0, 1.28, 0], [0.5, 0.2, 0.4]); });
export const clockFace = sculpt(15, s => { s.lathe([0, 0, 0], 20, [[-0.05, 1.75], [0.1, 1.75], [0.12, 1.55], [0.04, 1.5], [0.04, 0]], '8d8474', STONE, { rotation: [Math.PI / 2, 0, 0] }); s.lathe([0, 0, 0.05], 20, [[0, 1.5], [0.04, 1.5], [0.05, 0]], 'fff0cc', null, { rotation: [Math.PI / 2, 0, 0] }); s.paint('2c2620', IRON); turns(12, (a, i) => s.box([Math.sin(a) * 1.26, Math.cos(a) * 1.26, 0.13], [0.09, i % 3 ? 0.2 : 0.36, 0.04], [0, 0, -a])); s.box([0.02, 0.5, 0.15], [0.09, 1.2, 0.04]).box([0.32, -0.12, 0.15], [0.8, 0.11, 0.04], [0, 0, -0.35]).box([0, 0, 0.16], [0.2, 0.2, 0.06]); });
export const hawk = sculpt(16, s => { // the guardian of Kestrel Terraces
  s.paint('9a8055', STONE).box([0, 0.35, 0], [1.6, 0.7, 1.6], [], 0.92).box([0, 0.8, 0], [1.2, 0.24, 1.2]); s.paint('c2a878', STONE).loft([[0.9, 0.3, 0.1], [1.4, 0.46, 0.05], [1.9, 0.5, 0.05], [2.3, 0.34, 0.12], [2.55, 0.3, 0.2], [2.85, 0.27, 0.22], [3, 0.1, 0.2]].map(([y, r, z]) => circle(8, r, y).map(p => add(p, [0, 0, z]))));
  s.paint('ae9264', STONE); for (const k of [-1, 1]) for (let i = 0; i < 4; i++) s.box([k * (0.46 + i * 0.05), 1.75 - i * 0.2, -0.05 - i * 0.16], [0.12, 1.25 - i * 0.12, 0.32], [0.22, 0, k * 0.1]); s.box([0, 1, -0.45], [0.5, 0.12, 0.8], [-0.4, 0, 0]);
  s.paint('6e5a39', STONE).loft([[[-0.1, 2.72, 0.42], [0.1, 2.72, 0.42], [0.07, 2.56, 0.42], [-0.07, 2.56, 0.42]], [[-0.02, 2.55, 0.72], [0.02, 2.55, 0.72], [0.02, 2.46, 0.7], [-0.02, 2.46, 0.7]]]); s.paint('ffb84a', 'glow'); for (const k of [-1, 1]) s.box([k * 0.17, 2.74, 0.4], [0.08, 0.08, 0.08]);
});
export const column = (seed, tall) => sculpt(seed, s => { s.lathe([0, 0, 0], 12, [[-0.1, 0.62], [0.2, 0.62], [0.26, 0.5], [0.4, 0.52], [0.46, 0.42], [tall - 0.1, 0.37], [tall, 0.2]], 'cdb588', STONE); s.paint('b99b69', STONE).lump([0.95, 0.2, 0.5], [0.8, 0.5, 0.6], 0.2, 6, 3); s.put([-1.1, 0.34, -0.4], [Math.PI / 2, 0.7, 0], () => s.loft([circle(9, 0.38, -0.5), circle(9, 0.36, 0.4)])); });
export const standing = seed => sculpt(seed, s => { s.paint('8f8468', STONE).loft([0, 0.35, 0.7, 0.92, 1].map((t, k) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x * (0.5 - t * 0.12 - (k === 4 ? 0.12 : 0)) + s.r(-0.06, 0.06) + t * 0.15, t * 2.7 - 0.1, z * (0.32 - t * 0.06) + s.r(-0.04, 0.04)]))); s.paint('f0c36a', 'glow'); for (const [y, w] of [[1.2, 0.3], [1.45, 0.2], [1.7, 0.3]]) s.box([0.05, y, 0.33], [w, 0.05, 0.03]); s.paint('6f8a4a', LEAF).lump([0, 0.05, 0], [1.4, 0.3, 1], 0.25, 7, 2); });
const torus = (s, at, R, r, n = 12, m = 5, flat = true) => { for (const [i] of Array.from({ length: n }, (_, i) => [i])) { const ring = a => Array.from({ length: m }, (_, k) => { const b = k * TAU / m, q = R + Math.cos(b) * r; return add(at, flat ? [Math.sin(a) * q, Math.sin(b) * r, Math.cos(a) * q] : [Math.sin(a) * q, Math.cos(a) * q, Math.sin(b) * r]); }); s.loft([ring(i * TAU / n), ring((i + 1) * TAU / n)], false); } };
// Three tyres in a stack: one lathe whose rings bulge.
export const tyres = sculpt(17, s => s.lathe([0, 0, 0], 12, [...[0, 1, 2].flatMap(i => [[0, 0.46], [0.07, 0.58], [0.25, 0.58], [0.32, 0.46]].map(([y, r]) => [y + i * 0.33, r])), [0.98, 0.32], [0.7, 0.3], [0.7, 0]], '2b2c2e', 'canvas'));
export const spool = sculpt(18, s => { s.lathe([0, 0, 0], 14, [[0, 0.95], [0.12, 0.95], [0.12, 0.5], [0.95, 0.5], [0.95, 0.95], [1.07, 0.95], [1.07, 0]], '9a7950', WOOD).lathe([0, 0.14, 0], 14, [[0, 0.5], [0, 0.78], [0.2, 0.82], [0.4, 0.78], [0.6, 0.82], [0.79, 0.78], [0.79, 0.5]], '2f3a46', 'canvas'); });
export const pipes = sculpt(19, s => { s.paint('8d5a3f', STEEL); for (const [y, n] of [[0.3, 3], [0.82, 2], [1.34, 1]]) for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.62; s.loft([circle(7, 0.3), circle(7, 0.3)].map((r, k) => r.map(([a, , b]) => [x + a, y + b, k ? 2.4 : -2.4]))); } s.paint('2a2422', IRON); for (const [y, n] of [[0.3, 3], [0.82, 2], [1.34, 1]]) for (let i = 0; i < n; i++) for (const z of [-2.41, 2.41]) s.box([(i - (n - 1) / 2) * 0.62, y, z], [0.34, 0.34, 0.02], [0, 0, 0.78]); });
export const scrap = seed => sculpt(seed, s => { for (let i = 0; i < 11; i++) { const a = i * 2.4, r = s.r(0, 1.1); s.paint(['b0603a', '6d7a86', '7b4a35', '2f7f86'][i % 4], STEEL).box([Math.sin(a) * r, 0.25 + (1.1 - r) * 0.5, Math.cos(a) * r], [s.r(0.3, 1.3), s.r(0.05, 0.4), s.r(0.3, 0.9)], [s.r(-0.6, 0.6), a, s.r(-0.6, 0.6)]); } s.paint('8d5a3f', STEEL).beam([-0.6, 0.2, 0.2], [0.5, 1.7, -0.3], 0.07, 6).beam([0.5, 0.2, 0.5], [-0.3, 1.3, 0.8], 0.04, 5); });
export const puddle = seed => sculpt(seed, s => { const p = circle(11, 1).map(([x, , z]) => { const j = s.r(0.65, 1.15); return [x * j, 0.035, z * j * 0.7]; }); s.paint('4d6470', 'water').solid(p, [p.map((_, i) => i)], () => [0, -9, 0]); });
export const truss = (s, a, b, wide, bays, r) => { // a square lattice mast between two points
  const d = sub(b, a), l = Math.hypot(...d), n = d.map(v => v / l), u = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], v = cross(n, u), corner = (t, i, j) => add(add(a, d.map(q => q * t)), u.map((q, k) => (q * i + v[k] * j) * wide / 2)), C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [i, j] of C) s.beam(corner(0, i, j), corner(1, i, j), r); for (let k = 0; k < bays; k++) C.forEach(([i, j], q) => { const [e, f] = C[(q + 1) % 4]; s.beam(corner(k / bays, i, j), corner((k + 1) / bays, e, f), r * 0.55); });
};
export const crane = sculpt(20, s => { s.paint('d09a2c', 'paint'); truss(s, [0, 0, 0], [0, 14, 0], 2, 7, 0.12); truss(s, [-4, 14.6, 0], [16, 14.6, 0], 1.1, 11, 0.08); s.beam([0, 14, 0], [0, 18, 0], 0.12).paint('2f3336', IRON).beam([0, 18, 0], [14, 15.1, 0], 0.035, 3).beam([0, 18, 0], [-4, 15.1, 0], 0.035, 3).beam([13, 14, 0], [13, 9.4, 0], 0.03, 3); s.paint('7d858a', 'concrete').box([-3.4, 13.4, 0], [1.6, 1.8, 1.4]); s.paint('e8e3d4', 'paint').box([1.6, 13.2, 1.1], [1.6, 1.7, 1.3]); s.paint('8fc3d6', 'glow').box([2.42, 13.4, 1.1], [0.05, 0.9, 1.1]); s.paint('2f3336', IRON).box([13, 9.2, 0], [0.5, 0.6, 0.3]); torus(s, [13, 8.6, 0], 0.3, 0.07, 6, 3, false); s.paint('8f9390', 'concrete').box([0, 0.25, 0], [3.2, 0.5, 3.2]); }, 20);
export const wreck = sculpt(21, s => { // a beached ship, bow on +Z
  const at = t => { const w = (t < 0.7 ? 2.6 : 2.6 * Math.cos((t - 0.7) / 0.3 * Math.PI / 2) + 0.05), top = 4.4 + 1.8 * Math.max(0, t - 0.5) ** 1.5 * 2, z = -11 + t * 22; return [[-w, top, z], [-w * 0.96, 2.2, z], [-w * 0.6, 0.3, z - t], [0, -0.5, z - t * 1.4], [w * 0.6, 0.3, z - t], [w * 0.96, 2.2, z], [w, top, z]]; }, ribs = Array.from({ length: 11 }, (_, i) => at(i / 10)), strip = rows => ribs.slice(1).flatMap((_, k) => rows.map(i => [k * 7 + i, k * 7 + i + 1, k * 7 + i + 8, k * 7 + i + 7])), inside = () => [0, 3, -2];
  s.put([0, 0, 0], [0, 0, 0.14], () => {
    s.paint('7c3b2b', STEEL).solid(ribs.flat(), strip([1, 2, 3, 4]), inside); s.paint('2f4050', 'paint').solid(ribs.flat(), strip([0, 5]), inside); s.paint('75634e', WOOD).solid(ribs.flatMap(r => [add(r[0], [0, -0.5, 0]), add(r[6], [0, -0.5, 0])]), ribs.slice(1).map((_, i) => [2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2]), inside); s.paint('7c3b2b', STEEL).solid(ribs[0], [[0, 1, 2, 3, 4, 5, 6]], inside);
    s.paint('d9d3c2', 'paint').box([0, 5.4, -6.5], [3.8, 3, 4.6]).box([0, 7.7, -6.2], [3, 1.7, 3]).box([0, 8.65, -6.2], [3.6, 0.16, 3.6]); s.paint('27343d', 'quartz').box([0, 7.8, -4.68], [2.6, 0.7, 0.06]); for (const k of [-1, 1]) for (const z of [-8, -6.5, -5]) s.box([k * 1.92, 5.7, z], [0.05, 0.6, 0.6]);
    s.paint('b0492f', 'paint').loft([circle(9, 0.75, 8.5), circle(9, 0.65, 11)].map(r => r.map(p => add(p, [0, 0, -7.6])))); s.paint('8d8478', STEEL).beam([0, 4.4, 3], [0, 11, 3], 0.1, 6).beam([0, 6, 3], [0, 9, 8], 0.07, 5); for (const k of [-1, 1]) s.tube(ribs.map(r => add(r[k < 0 ? 0 : 6], [0, 0.6, 0])), 0.035, 3); for (let i = 0; i < 6; i++) s.box([2.66, 2.4 + (i % 3) * 0.4, -8 + i * 2], [0.06, 0.8, 1]);
  });
}, 20);
export const sirenTower = sculpt(22, s => { s.paint('9aa3a6', STEEL); truss(s, [0, -0.3, 0], [0, 8, 0], 1.9, 5, 0.1); s.paint('5d676b', STEEL).box([0, 8.1, 0], [3.2, 0.2, 3.2]); for (const [a, b] of [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]]) s.beam([a, 8.2, b], [a, 9, b], 0.04).beam([a, 9, b], [-b, 9, a], 0.03, 3); s.paint('8f9390', 'concrete').box([0, 0.1, 0], [3, 0.5, 3]); turns(4, a => { for (const y of [9.6, 10.7]) s.lathe([Math.sin(a) * 0.4, y, Math.cos(a) * 0.4], 12, [[0, 0.12], [0.3, 0.16], [0.6, 0.28], [0.85, 0.52], [0.95, 0.6], [0.9, 0.5], [0.5, 0.1]], 'd8432f', 'paint', { rotation: [Math.PI / 2, a, 0] }); }); s.lathe([0, 8.2, 0], 8, [[0, 0.3], [0.3, 0.16], [3, 0.12], [3.1, 0.35], [3.2, 0.35], [3.2, 0]], '4b5256', IRON).lathe([0, 11.4, 0], 10, [[0, 0.28], [0.35, 0.26], [0.5, 0]], 'ff5a3c'); });
export const campfire = sculpt(23, s => { turns(9, (a, i) => s.paint(i % 2 ? '7c7468' : '948b7b', STONE).lump([Math.sin(a) * 0.85, 0.12, Math.cos(a) * 0.85], [0.5, 0.36, 0.42], 0.15, 5, 2)); s.paint('4a3425', WOOD); turns(5, a => s.beam([Math.sin(a) * 0.6, 0.08, Math.cos(a) * 0.6], [Math.sin(a) * -0.08, 0.75, Math.cos(a) * -0.08], 0.08, 5)); flameParts(s, [[0, 0, 0.75], [0.25, 0.15, 0.45], [-0.22, 0.12, 0.5], [0, -0.26, 0.42]]); });
// Flames use the developer's own "flame" pattern, round a glowing core that shows either way.
export function flameParts(s, spots, dark = 'eb6233', light = 'ffc64a') { for (const [x, z, h] of spots) s.lathe([x, 0.05, z], 7, [[0, 0.28 * h], [0.35 * h, 0.4 * h], [0.8 * h, 0.3 * h, 0.3 * h, 0.05], [1.2 * h, 0.17 * h, 0.17 * h, -0.05], [1.45 * h, 0.12 * h]], dark, 'fire').lathe([x, 0.08, z], 6, [[0, 0.2 * h], [0.4 * h, 0.27 * h], [1.3 * h, 0.14 * h], [2 * h, 0]], light); }
export const fence = sculpt(24, s => { s.paint('6b4f36', WOOD).loft([circle(6, 0.12, -0.2), circle(6, 0.1, 1.05), circle(6, 0.03, 1.2)].map(r => r.map(p => add(p, [-1.5, 0, 0])))); s.paint('c9b68c', 'canvas'); for (const y of [0.95, 0.55]) s.tube(Array.from({ length: 5 }, (_, i) => [-1.5 + i * 0.77, y - 0.3 * i / 4 * (1 - i / 4) * 2, 0]), 0.035, 4); });
export const benchSeat = sculpt(25, s => { s.paint('8a6240', WOOD); for (const z of [-0.18, 0.02, 0.22]) s.box([0, 0.46, z], [2.2, 0.07, 0.17]); for (const y of [0.72, 0.92]) s.box([0, y, -0.32 - (y - 0.7) * 0.2], [2.2, 0.15, 0.06], [-0.2, 0, 0]); s.paint('33393e', IRON); for (const x of [-0.9, 0.9]) s.box([x, 0.22, -0.05], [0.08, 0.44, 0.5]).beam([x, 0.4, -0.27], [x, 1, -0.42], 0.035); });
export const signpost = sculpt(26, s => { s.paint('6b4f36', WOOD).beam([0, -0.2, 0], [0, 3, 0], 0.1, 6); [['c2a878', 2.7, 2.6], ['7a9a58', 2.3, -0.9], ['b0603a', 1.9, 0.95]].forEach(([c, y, a]) => s.put([0, y, 0], a, () => s.paint(c, 'paint').loft([-0.04, 0.04].map(x => [[x, -0.15, 0.05], [x, -0.15, 1.2], [x, 0, 1.42], [x, 0.15, 1.2], [x, 0.15, 0.05]])))); });
// A flat glowing mark: a broken outer ring, a dashed inner one, and a cross.
export const mark = (r, color, inner) => sculpt(30, s => {
  const arc = (from, to, a, b) => s.sheet(Array.from({ length: 4 }, (_, k) => [from, to].map(q => spin([0, 0.05, q], [0, a + (b - a) * k / 3, 0]))));
  s.paint(color, 'glow'); turns(8, a => { arc(r - 0.3, r, a, a + TAU / 8 * 0.86); s.sheet([[[-0.3, 0.05, r - 0.4], [0.3, 0.05, r - 0.4]], [[-0.01, 0.05, r - 0.95], [0.01, 0.05, r - 0.95]]].map(pair => pair.map(p => spin(p, [0, a + TAU / 18, 0])))); });
  s.paint(inner, 'glow'); turns(6, a => arc(r * 0.5, r * 0.5 + 0.14, a, a + 0.6)); for (const a of [0, Math.PI / 2]) s.sheet([[[-0.09, 0.04, -r * 0.22], [0.09, 0.04, -r * 0.22]], [[-0.09, 0.04, r * 0.22], [0.09, 0.04, r * 0.22]]].map(p => p.map(q => spin(q, [0, a, 0]))));
});
// Half a twister: a leaning, ridged skin of dust with ribbons and wreckage flung round it.
export const twister = (seed, from, to, colors) => sculpt(seed, s => {
  const R = t => 0.8 + t * t * 8.5, sway = t => [Math.sin(t * 6) * 0.9 * t, Math.cos(t * 5) * 0.9 * t], at = (t, a, r) => [sway(t)[0] + Math.sin(a) * r, 0.2 + t * 27, sway(t)[1] + Math.cos(a) * r], rows = 9;
  s.paint(colors[0], 'canvas').loft(Array.from({ length: rows }, (_, k) => { const t = from + (to - from) * k / (rows - 1); return Array.from({ length: 11 }, (_, i) => at(t, i * TAU / 11 + k * 0.33, R(t) * (i % 2 ? 0.86 : 1.05) * s.r(0.94, 1.06))); }), false);
  for (let q = 0; q < 5; q++) { const t = from + (to - from) * (q + 0.3) / 5; s.paint(colors[1 + q % 2], 'canvas').sheet(Array.from({ length: 9 }, (_, k) => { const a = q * 2.1 + k * 0.42, u = t + k * 0.008, w = Math.sin((k + 0.4) / 9 * Math.PI) * 0.028; return [at(u - w, a, R(u) * 1.14), at(u + w, a, R(u) * 1.2)]; })); }
  for (let i = 0; i < 14; i++) { const t = s.r(from, to), a = s.r(0, TAU); s.paint(['7b5638', 'a9583f', '56813f'][i % 3], 'canvas').box(at(t, a, R(t) * 1.2 + s.r(0.6, 2.4)), [s.r(0.3, 1.4), s.r(0.1, 0.2), s.r(0.2, 0.6)], [s.r(0, 3), s.r(0, 3), 0]); }
}, 20);
// White water where the sea meets a shore: radius(angle) gives the line. Made at half size.
export const foam = (seed, radius) => sculpt(seed, s => { const n = 44, p = Array.from({ length: n }, (_, i) => { const a = i * TAU / n, r = radius(a) + s.r(-0.35, 0.35), v = s.r(0.16, 0.6); return [r - v, r + v].map(q => [Math.cos(a) * q / 2, 0, Math.sin(a) * q / 2]); }); s.paint('eaf4ee', 'canvas').solid(p.flat(), p.map((_, i) => { const j = (i + 1) % n; return [2 * i, 2 * i + 1, 2 * j + 1, 2 * j]; }), () => [0, -99, 0]); });
export { sculpt };
