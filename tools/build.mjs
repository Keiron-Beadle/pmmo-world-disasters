// Run with: node tools/build.mjs
// Writes the map, the isle data, every model and every sound. Edit here, not there.
import { writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const LIMIT = 150, SEA = -1.2, BED = -3, LOOKOUT = 6;

// ---- Solids ----------------------------------------------------------------
// Every walkable or solid thing is a box, or a ramp whose top and underside slope
// along one axis. The same list makes the map's meshes, the grid that fire spreads
// over, and the ground the tests walk on.
const PAINT = {
  plaster: ['d9b88f', 'stone'], brick: ['a9583f', 'brick'], roof: ['6b4a4a', 'slate'], timber: ['7b5638', 'wood'], pale: ['e6dcc4', 'stone'],
  sandstone: ['c2a878', 'stone'], ochre: ['b08d5b', 'stone'], umber: ['8d6d49', 'stone'], paving: ['a59a86', 'stone'],
  steel: ['6d7a86', 'steel'], grate: ['87939c', 'steel'], rust: ['b0603a', 'steel'], teal: ['2f7f86', 'steel'], mustard: ['cf9a2f', 'steel'], navy: ['39506e', 'steel'], concrete: ['8f9390', 'stone'],
};
function maker() {
  const solids = [], props = [], pieces = [];
  const box = (x0, z0, x1, z1, y0, y1, paint) => solids.push({ x0, z0, x1, z1, bottom: [y0, y0], top: [y1, y1], axis: 'x', paint });
  // ya is the height at the low end of the axis, yb at the high end. A ramp is solid
  // down to `floor`, or a thin slab when floor is left out.
  const ramp = (axis, x0, z0, x1, z1, ya, yb, paint, floor) => solids.push({ x0, z0, x1, z1, axis, paint, top: [ya, yb], bottom: floor === undefined ? [ya - 0.35, yb - 0.35] : [floor, floor] });
  const prop = (model, x, z, y = 0, yaw = 0, scale = 1) => props.push([model, x, y, z, yaw, scale]);
  // Breakaway pieces: the model's own size is its collision box, base at y.
  const piece = (model, x, y, z) => pieces.push([model, x, y, z]);
  return { solids, props, pieces, box, ramp, prop, piece };
}
// Pieces fall in tremors, twisters and meteor hits. Width, height, depth.
export const PIECES = {
  plank: [3.9, 0.3, 2], awning: [2.2, 0.3, 4.6], chimney: [1.4, 3, 1.4], tank: [2.6, 3, 2.6], crate: [1.6, 1.6, 1.6],
  pillar: [1.1, 3.6, 1.1], lintel: [5, 0.6, 1.4], boulder: [2.4, 2.1, 2.4], plate: [3.9, 0.3, 2.9], hopper: [2.8, 2.6, 2.8], barrels: [1.8, 1.5, 1.8],
};

// ---- The three isles, in local metres. North is negative Z ------------------
function saltmarket() {
  const m = maker(), { box, ramp, prop, piece } = m;
  // Warehouse: a hall with two doors, a flat roof at 5 m, and a loft block to 9.5 m.
  box(-25, -25, -9, -24.5, 0, 5, 'brick'); box(-25, -24.5, -24.5, -11, 0, 5, 'brick');
  box(-24.5, -11.5, -24, -11, 0, 5, 'brick'); box(-21, -11.5, -9, -11, 0, 5, 'brick'); box(-24, -11.5, -21, -11, 3, 5, 'brick');
  box(-9.5, -24.5, -9, -20, 0, 5, 'brick'); box(-9.5, -17, -9, -11.5, 0, 5, 'brick'); box(-9.5, -20, -9, -17, 3, 5, 'brick');
  box(-24.5, -24.5, -9.5, -11.5, 4.6, 5, 'timber');
  box(-25, -25, -17, -11, 5, 9.5, 'plaster');
  ramp('x', -19, -11, -9, -8, 5, 0, 'timber', 0); box(-21, -11, -19, -8, 4.65, 5, 'timber'); box(-21, -8.3, -20.7, -8, 0, 4.65, 'timber');
  ramp('z', -17, -21, -14.5, -12, 9.5, 5, 'timber', 5); box(-17, -25, -14.5, -21, 5, 9.5, 'plaster');
  // Clock tower: a ramp winds round it to the platform at 12 m.
  box(11, -23, 19, -15, 0, 12, 'pale');
  ramp('x', 11, -15, 19, -12.6, 0, 3.6, 'timber', 0); box(19, -15, 21.4, -12.6, 0, 3.6, 'timber');
  ramp('z', 19, -23, 21.4, -15, 7.2, 3.6, 'timber'); box(19, -25.4, 21.4, -23, 6.85, 7.2, 'timber');
  ramp('x', 11, -25.4, 19, -23, 10.8, 7.2, 'timber'); box(8.6, -25.4, 11, -23, 10.45, 10.8, 'timber');
  ramp('z', 8.6, -23, 11, -20, 10.8, 12, 'timber'); box(8.6, -20, 11, -18, 11.65, 12, 'timber');
  for (const [x, z] of [[11.5, -22.5], [18, -22.5], [11.5, -16], [18, -16]]) box(x, z, x + 0.5, z + 0.5, 12, 15.2, 'pale');
  box(10.6, -23.4, 19.4, -14.6, 15.2, 15.6, 'roof');
  // Fish hall: a long roof on posts at 5 m, joined to the warehouse by a plank bridge.
  box(14, -10, 25, 16, 4.6, 5, 'roof'); box(24.5, -9.5, 25, 16, 0, 4.6, 'brick');
  for (let z = -9.5; z <= 15.5; z += 6.25) box(14, z, 14.5, z + 0.5, 0, 4.6, 'timber');
  for (const z of [-4, 3, 10]) box(18, z, 21, z + 1.2, 0, 1, 'timber');
  box(-11, -8, -9, -7.7, 0, 5, 'timber'); box(-11, -11, -9, -7.7, 4.7, 5, 'timber');
  for (let i = 0; i < 6; i++) piece('plank', -7.05 + i * 3.84, 4.7, -9.2);
  // Net shed: three walls and a roof.
  box(-25, 3, -15, 3.5, 0, 3.6, 'plaster'); box(-25, 3.5, -24.5, 14, 0, 3.6, 'plaster'); box(-24.5, 13.5, -15, 14, 0, 3.6, 'plaster'); box(-25.4, 2.6, -14.6, 14.4, 3.6, 4, 'roof');
  box(-2, -2, 2, 2, 0, 0.7, 'paving');
  box(-2.5, 29, 2.5, 47, -0.4, 0.05, 'timber');
  for (const z of [-6, -1, 4, 9]) piece('awning', 12.9, 3.3, z);
  piece('chimney', -23, 9.5, -23); piece('chimney', -19, 9.5, -13); piece('tank', -11.6, 5, -22.5); piece('tank', 22.5, 5, -7.5);
  for (const [x, z] of [[17, 12], [19.5, 13], [16.5, 2]]) piece('crate', x, 5, z);
  piece('crate', -13.5, 0, 5); piece('crate', -13.4, 0, 11); piece('barrels', 9, 0, 14); piece('barrels', -11, 0, -4);
  prop('clock', 15, -14.85, 7.5); prop('clock', 15, -23.15, 7.5, Math.PI); prop('fountain', 0, 0, 0.7);
  for (const [x, z] of [[-13, -10.9], [-11.2, -10.9]]) prop('window', x, z, 3);
  for (const x of [-23, -20.5, -18.6]) prop('window', x, -10.9, 7);
  for (const z of [-14, -22]) prop('window', -8.9, z, 2.2, Math.PI / 2);
  for (const [x, z] of [[1.9, 34], [-1.9, 34], [1.9, 40], [-1.9, 40], [1.9, 46], [-1.9, 46]]) prop('post', x, z, -0.3);
  prop('boat', 6.5, 39, SEA, 0.3); prop('boat', -7, 44, SEA, -1.1);
  for (const [x, z] of [[-6, 6], [6, 6], [-6, -5], [6, -5]]) prop('lamp', x, z);
  for (const [x, z] of [[-28, 20], [27, 22], [-27, -4], [28, -20], [10, 27]]) prop('palm', x, z, 0, x, 1 + (z % 3) * 0.1);
  return m;
}
function terraces() {
  const m = maker(), { box, ramp, prop, piece } = m;
  // Three stone steps. Two crossing tunnels run under the first.
  for (const [x0, x1] of [[-20, -2], [2, 20]]) for (const [z0, z1] of [[-15, -2.5], [2.5, 15]]) box(x0, z0, x1, z1, 0, 3.4, 'sandstone');
  box(-20, -2.5, 20, 2.5, 2.8, 3.4, 'sandstone'); box(-2, -15, 2, -2.5, 2.8, 3.4, 'sandstone'); box(-2, 2.5, 2, 15, 2.8, 3.4, 'sandstone');
  box(-13, -10, 13, 10, 3.4, 6.4, 'ochre'); box(-8, -6.5, 8, 6.5, 6.4, 9.2, 'umber');
  ramp('z', 8, 15, 12, 22, 3.4, 0, 'paving', 0); ramp('z', -12, -22, -8, -15, 0, 3.4, 'paving', 0);
  ramp('x', 13, 2, 19, 6, 6.4, 3.4, 'paving', 3.4); ramp('x', -19, -6, -13, -2, 3.4, 6.4, 'paving', 3.4);
  ramp('x', -4, 6.5, 2, 9.5, 9.2, 6.4, 'paving', 6.4); box(-6, 6.5, -4, 9.5, 6.4, 9.2, 'paving');
  ramp('x', -2, -9.5, 4, -6.5, 6.4, 9.2, 'paving', 6.4); box(4, -9.5, 6, -6.5, 6.4, 9.2, 'paving');
  // Two stone huts out on the grass.
  for (const [x, z] of [[-22, 21], [22, -21]]) {
    for (const [dx, dz] of [[-3, -3], [2.4, -3], [-3, 2.4], [2.4, 2.4]]) box(x + dx, z + dz, x + dx + 0.6, z + dz + 0.6, 0, 2.8, 'ochre');
    box(x - 3.4, z - 3.4, x + 3.4, z + 3.4, 2.8, 3.3, 'umber');
  }
  box(-1.2, -1.2, 1.2, 1.2, 9.2, 10, 'paving');
  for (const [x, z] of [[-6.8, -5.3], [6.8, -5.3], [-6.8, 5.3], [6.8, 5.3]]) piece('pillar', x, 9.2, z);
  for (const [x, z] of [[-11.5, -8.5], [11.5, -8.5], [-11.5, 8.5], [11.5, 8.5]]) piece('pillar', x, 6.4, z);
  piece('lintel', 0, 9.2, 5.4); piece('lintel', 0, 9.2, -5.4);
  for (const [x, z] of [[-18.5, 12], [18.5, 13], [-18, -13], [17, -12.5], [3, 13.6], [-4, -13.6], [-18.5, 6], [18.5, -5]]) piece('boulder', x, 3.4, z);
  piece('boulder', 24, 0, 6); piece('boulder', -25, 0, -8);
  prop('brazier', 0, 0, 10);
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.3; prop('menhir', Math.sin(a) * 28.5, Math.cos(a) * 28.5, 0, a, 0.8 + (i % 3) * 0.2); }
  for (const [x, z] of [[-26, 10], [26, 14], [-15, -26], [14, 27], [-27, -20], [4, -27], [27, -8], [-10, 27]]) prop('cypress', x, z, 0, x, 0.9 + Math.abs(z % 4) * 0.12);
  return m;
}
function breakerYard() {
  const m = maker(), { box, ramp, prop, piece } = m;
  // A steel deck at 4.5 m with a hole of loose plates, and a second deck at 9 m.
  box(-24, -24, 24, -18, 4.1, 4.5, 'grate'); box(-24, -18, -6, -12, 4.1, 4.5, 'grate'); box(6, -18, 24, -12, 4.1, 4.5, 'grate');
  for (let i = 0; i < 3; i++) for (const z of [-16.5, -13.5]) piece('plate', -4 + i * 4, 4.2, z);
  for (const x of [-23.7, -8.4, 7.9, 23.2]) for (const z of [-23.7, -12.5]) box(x, z, x + 0.5, z + 0.5, 0, 4.1, 'steel');
  ramp('z', -24, -12, -20.5, -3, 4.5, 0, 'grate', 0); ramp('z', 20.5, -12, 24, -3, 4.5, 0, 'grate', 0);
  box(-24, -24, -8, -12, 8.6, 9, 'grate');
  for (const x of [-23.7, -8.4]) for (const z of [-20.4, -12.5]) box(x, z, x + 0.4, z + 0.4, 4.5, 8.6, 'steel');
  ramp('x', -8, -24, 1, -21, 9, 4.5, 'grate');
  // The container stack: nine hops of one metre up to 9 m.
  ['rust', 'teal', 'mustard', 'navy'].forEach((c, i) => box(12, 6, 22, 16, i * 2.25, (i + 1) * 2.25, c));
  [[9.5, 13.5, 12, 16], [9.5, 11, 12, 13.5], [9.5, 8.5, 12, 11], [9.5, 6, 12, 8.5], [9.5, 3.5, 12, 6], [12, 3.5, 14.5, 6], [14.5, 3.5, 17, 6], [17, 3.5, 19.5, 6]]
    .forEach(([a, b, c, d], i) => box(a, b, c, d, 0, i + 1, ['navy', 'mustard', 'teal', 'rust'][i % 4]));
  // Workshop: open on two sides.
  box(-25, 4, -12, 17, 3.6, 4, 'rust'); box(-25, 4, -24.5, 17, 0, 3.6, 'concrete'); box(-24.5, 4, -12, 4.5, 0, 3.6, 'concrete'); box(-12.5, 16.5, -12, 17, 0, 3.6, 'steel'); box(-18.5, 16.5, -18, 17, 0, 3.6, 'steel');
  box(-22, 9, -19, 11, 0, 1, 'steel');
  // Loose containers to duck behind.
  box(-4, 2, 2.1, 4.4, 0, 2.6, 'teal'); box(4, -6, 6.4, 0, 0, 2.6, 'mustard'); box(-10, 21, -4, 23.4, 0, 2.6, 'rust');
  piece('hopper', -14, 9, -14.5); piece('hopper', -20, 9, -20); piece('hopper', 15, 4.5, -21);
  for (const [x, z] of [[20, -15], [11, -14.5], [-14, -15]]) piece('crate', x, 4.5, z);
  for (const [x, z] of [[14, 8], [20, 14]]) piece('crate', x, 9, z);
  piece('tank', -22.5, 4, 14.5); piece('tank', -14.5, 4, 6.5); piece('crate', -1, 2.6, 3.2); piece('barrels', -8, 0, 9); piece('barrels', 6, 0, 22); piece('barrels', 9, 0, -9); piece('crate', 21.5, 0, 21);
  prop('crane', 25, 0, 0, Math.PI); prop('hull', -28, -2, 0, 0.1); prop('window', -18, 4, 2, Math.PI);
  for (const [x, z] of [[8, 25], [-26, 22], [26, 24], [-9, -8]]) prop('lamp', x, z);
  for (const [x, z] of [[-14, 26], [14, 21], [27, -8], [-27, -10], [2, 28]]) prop('scrap', x, z, 0, x, 1 + Math.abs(x % 3) * 0.15);
  return m;
}
export const ISLES = [
  { name: 'Saltmarket', x: 0, z: -95, spawn: [0, 16], shore: 'd9c08c', ground: 'a89a82', make: saltmarket },
  { name: 'Kestrel Terraces', x: -88, z: 62, spawn: [-1, 21], shore: 'd8c590', ground: '7f9a4f', make: terraces },
  { name: 'Breaker Yard', x: 88, z: 62, spawn: [0, 14], shore: '9c8d78', ground: '80786c', make: breakerYard },
].map(isle => {
  const m = isle.make(), move = s => ({ ...s, x0: s.x0 + isle.x, x1: s.x1 + isle.x, z0: s.z0 + isle.z, z1: s.z1 + isle.z });
  return { ...isle, solids: m.solids.map(move), props: m.props.map(([v, x, y, z, ...r]) => [v, x + isle.x, y, z + isle.z, ...r]), pieces: m.pieces.map(([v, x, y, z]) => [v, x + isle.x, y, z + isle.z]) };
});
export const SOLIDS = ISLES.flatMap(i => i.solids);

// ---- Heights ----------------------------------------------------------------
const STEP = 2.5, N = 2 * LIMIT / STEP + 1;
// Isles are rounded squares with a wavy shore, flat at 0. The lookout is a round hill.
function shape(x, z) {
  for (const { x: cx, z: cz } of ISLES) {
    const dx = x - cx, dz = z - cz, r = (dx ** 4 + dz ** 4) ** 0.25;
    if (r < 45) return Math.max(BED, Math.min(0, (33.5 + 1.5 * Math.sin(3 * Math.atan2(dz, dx) + cx) - r) * 0.55));
  }
  return Math.max(BED, Math.min(LOOKOUT, LOOKOUT - (Math.hypot(x, z) - 14) * 1.1));
}
const round = v => Math.round(v * 100) / 100 + 0;
export const GRID = Array.from({ length: N }, (_, r) => Array.from({ length: N }, (_, c) => round(shape(-LIMIT + c * STEP, -LIMIT + r * STEP))));
export function ground(x, z) {
  const u = Math.max(0, Math.min(N - 1.001, (x + LIMIT) / STEP)), v = Math.max(0, Math.min(N - 1.001, (z + LIMIT) / STEP));
  const c = Math.floor(u), r = Math.floor(v), a = u - c, b = v - r, g = (i, j) => GRID[r + j][c + i];
  return a + b < 1 ? g(0, 0) + a * (g(1, 0) - g(0, 0)) + b * (g(0, 1) - g(0, 0)) : g(1, 1) + (1 - a) * (g(0, 1) - g(1, 1)) + (1 - b) * (g(1, 0) - g(1, 1));
}
const face = (s, side, x, z) => { const t = s.axis === 'x' ? (x - s.x0) / (s.x1 - s.x0) : (z - s.z0) / (s.z1 - s.z0); return s[side][0] + (s[side][1] - s[side][0]) * t; };
// Solids sorted into 5 m squares, so that a lookup only tries the few nearby.
const squares = new Map(), square = v => Math.floor(v / 5);
for (const s of SOLIDS) for (let i = square(s.x0); i <= square(s.x1); i++) for (let j = square(s.z0); j <= square(s.z1); j++) squares.set(i * 1000 + j, [...(squares.get(i * 1000 + j) ?? []), s]);
export const over = (x, z) => (squares.get(square(x) * 1000 + square(z)) ?? []).filter(s => x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1);
// The game's landscape.height: the highest surface below y.
export const height = (x, z, below) => below === undefined ? ground(x, z) : Math.max(ground(x, z), ...over(x, z).flatMap(s => [face(s, 'top', x, z), face(s, 'bottom', x, z)]).filter(y => y < below));
// Every level somebody could stand on at this point, lowest first.
export function floors(x, z) {
  const here = over(x, z);
  return [ground(x, z), ...here.map(s => face(s, 'top', x, z))]
    .filter(y => !here.some(s => face(s, 'top', x, z) > y + 0.01 && face(s, 'bottom', x, z) < y + 1.8)).sort((a, b) => a - b).filter((y, i, l) => !i || y - l[i - 1] > 0.02);
}

// Fire spreads over 5 m cells, one for each level: x, y, z, then its neighbours.
export const CELL = 5, REACH = 6;
function cells(isle) {
  const list = [];
  for (let i = -REACH; i <= REACH; i++) for (let j = -REACH; j <= REACH; j++) {
    const x = isle.x + i * CELL, z = isle.z + j * CELL;
    for (const y of floors(x, z)) if (y > -0.3) list.push({ i, j, x, y, z });
  }
  return list.map((a, n) => [a.x, round(a.y), a.z, ...list.flatMap((b, k) => k !== n && Math.abs(a.i - b.i) + Math.abs(a.j - b.j) <= 1 && (a.i === b.i && a.j === b.j || Math.abs(a.y - b.y) <= 3.7) ? [k + 1] : [])]);
}
// Sixteen places to stand, four rows of four.
const stands = ([cx, cz]) => Array.from({ length: 16 }, (_, n) => [round(cx + (n % 4 - 1.5) * 1.6), round(cz + (Math.floor(n / 4) - 1.5) * 1.6)]);
export const DATA = { isles: ISLES.map(i => ({ name: i.name, x: i.x, z: i.z, pieces: i.pieces, cells: cells(i), props: i.props.map(p => p.map(v => typeof v === 'number' ? round(v) : v)) })), sizes: PIECES };

// ---- Map ----------------------------------------------------------------------
function meshes() {
  const by = {};
  for (const s of SOLIDS) {
    const [color, material] = PAINT[s.paint], m = by[s.paint] ??= { color, material, vertices: [], triangles: [] }, k = m.vertices.length;
    for (const side of ['bottom', 'top']) for (const [x, z] of [[s.x0, s.z0], [s.x1, s.z0], [s.x1, s.z1], [s.x0, s.z1]]) m.vertices.push([x, face(s, side, x, z), z].map(round));
    for (const [a, b, c, d] of [[4, 5, 6, 7], [0, 1, 2, 3], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) for (const t of [[a, b, c], [a, c, d]]) {
      const [p, q, r] = t.map(i => m.vertices[k + i]), u = q.map((v, i) => v - p[i]), w = r.map((v, i) => v - p[i]);
      if (Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) > 0.001) m.triangles.push(t.map(i => k + i));
    }
  }
  return Object.values(by);
}
const scatter = (visual, count, seed, scale, isle, extra = {}) => ({ visual, origin: [isle.x, 0, isle.z], spread: [30, 0, 30], count, seed, scale, yaw: [0, 6.283], shade: 0.3,
  exclude: isle.solids.filter(s => s.bottom[0] < 0.5 && s.x1 - s.x0 > 1.5 && s.z1 - s.z0 > 1).sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0)).slice(0, 32).map(s => [s.x0, s.z0, s.x1, s.z1].map(round)), ...extra });
export const MAP = {
  field_limit: LIMIT,
  player_spawns: stands([0, 6]),
  locations: Object.fromEntries([['l', [0, 6]], ...ISLES.map((s, i) => ['abc'[i], [s.x + s.spawn[0], s.z + s.spawn[1]]])].flatMap(([k, at]) => stands(at).map((p, n) => [`${k}${n + 1}`, p]))),
  ground_color: '2a5f78', sky_color: '4f86ad', horizon_color: 'f3d3ad',
  terrain: GRID, terrain_meshes: meshes(),
  environment: {
    margin: 120, fog_color: 'cfd3cc', fog_density: 0.0025, clouds: 0.55, sun_color: 'ffe2b4', sun_energy: 1, sun_rotation: [-0.75, 0.7], ambient_color: 'c3d6e4', ambient_energy: 0.5,
    patches: [
      ...ISLES.flatMap(s => [
        { center: [s.x, s.z], size: [76, 76], color: s.shore, feather: 4, ellipse: false }, { center: [s.x, s.z], size: [58, 58], color: s.ground, feather: 4 },
        { center: [s.x + s.spawn[0], s.z + s.spawn[1] - 2], size: [17, 17], color: s.shore, feather: 3, ellipse: true },
      ]),
      { center: [0, 0], size: [44, 44], color: 'b9a57e', feather: 4, ellipse: true }, { center: [0, 0], size: [29, 29], color: '86a05a', feather: 2, ellipse: true }, { center: [0, 3], size: [15, 15], color: 'c9b48c', feather: 1.5, ellipse: true },
    ],
  },
  scenery: [
    scatter('grass', 1100, 5, [0.6, 1.4], ISLES[1]), scatter('pebble', 90, 7, [0.4, 1.2], ISLES[1]), scatter('pebble', 70, 9, [0.3, 0.9], ISLES[0]), scatter('pebble', 110, 11, [0.4, 1.3], ISLES[2]), scatter('grass', 220, 13, [0.5, 1], ISLES[2]),
    { visual: 'grass', origin: [0, 0, 0], spread: [10, 0, 10], count: 260, seed: 15, scale: [0.6, 1.3], yaw: [0, 6.283], shade: 0.3, exclude: [[-6, -4, 6, 10]] },
  ],
};

// ---- Models ---------------------------------------------------------------------
let seed = 5; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647;
const part = (shape, position, size, color, extra = {}) => ({ shape, position: position.map(round), size: size.map(v => Math.max(0.01, round(v))), color, ink: false, ...extra });
const cube = (...a) => part('cube', ...a), pole = (...a) => part('pole', ...a), blob = (...a) => part('round', ...a), M = material => ({ material }), GLOW = { glow: true };
const turn = (n, fn) => Array.from({ length: n }, (_, i) => fn(i * 2 * Math.PI / n, i));
// A flat glowing ring: short bars round a circle, and a cross in the middle.
const ring = (r, color, inner) => [
  ...turn(16, a => cube([Math.sin(a) * r, 0.06, Math.cos(a) * r], [r * 0.34, 0.06, 0.28], color, { ...GLOW, rotation: [0, a, 0] })),
  ...turn(8, a => cube([Math.sin(a) * r * 0.55, 0.05, Math.cos(a) * r * 0.55], [r * 0.3, 0.05, 0.14], inner, { ...GLOW, rotation: [0, a, 0] })),
  cube([0, 0.05, 0], [r * 0.4, 0.05, 0.18], inner, GLOW), cube([0, 0.05, 0], [0.18, 0.05, r * 0.4], inner, GLOW)];
const [PW, PH, PD] = [0, 1, 2].map(k => id => PIECES[id][k]);
// A twister half: stacked rings of dust, wider as they rise. Two halves turn against each other.
const funnel = (from, to, colors) => turn(28, (_, i) => {
  const t = from + (to - from) * i / 27, y = 0.4 + t * 27, r = 0.9 + t * t * 8.5, a = i * 2.4;
  return blob([Math.sin(a) * r * 0.45, y, Math.cos(a) * r * 0.45], [r * 1.5, 1.7, r * 1.5], colors[i % colors.length], { rotation: [0.12 * Math.sin(a), 0, 0.12 * Math.cos(a)] });
});
const flames = [[0, 0, 1], [-1.4, 1.1, 0.7], [1.5, 0.9, 0.8], [0.9, -1.5, 0.65], [-1.2, -1.3, 0.75], [0.1, 1.8, 0.5], [-1.9, -0.1, 0.55], [1.9, -0.4, 0.5]];
export const MODELS = {
  // Signs of danger.
  ring_meteor: ring(4.5, 'ff3b1f', 'ff9a3c'), ring_bolt: ring(4, 'fff27a', 'ffffff'), ring_rubble: ring(3.2, 'ff8c2a', 'ffd08a'), ring_fissure: ring(3, 'ff4fa0', 'ffc0dd'), ring_drip: ring(2.4, 'a8ff3a', 'e3ffb0'),
  meteor: [blob([0, 0, 0], [2.4, 2.2, 2.3], '3a2a26'), blob([0.5, 0.4, 0.3], [1.7, 1.6, 1.7], 'ff7a2a', GLOW), blob([-0.5, -0.3, -0.4], [1.5, 1.4, 1.5], 'ffc04a', GLOW)],
  tide: [-15, 15].flatMap(x => [-15, 15].map(z => part('plate', [x, 0, z], [30, 0.1, 30], '3d8fae', M('water')))),
  sea: [part('plate', [0, 0, 0], [30, 0.1, 30], '2f7a99', M('water'))],
  funnel_low: funnel(0, 0.62, ['8a7a66', '9d8d78', '75674f']), funnel_high: funnel(0.45, 1, ['a39a8c', '8b857b', 'b5ada0']),
  ember: [...flames.map(([x, z, s]) => blob([x, 0.05, z], [s * 1.5, 0.16, s * 1.3], 'ff7a22', GLOW)), ...flames.map(([x, z, s]) => blob([x * 0.8, 0.5 + s, z * 0.8], [s, s * 0.8, s], '4b4744'))],
  flame: [cube([0, 0.04, 0], [4.7, 0.06, 4.7], '2b1a14'), ...flames.flatMap(([x, z, s]) => [part('cone', [x, s * 1.2, z], [s * 1.3, s * 2.4, s * 1.3], 'ff6a1a', GLOW), part('cone', [x, s * 0.8, z], [s * 0.8, s * 1.5, s * 0.8], 'ffd34a', GLOW)])],
  ash: [cube([0, 0.03, 0], [4.8, 0.05, 4.8], '3b3836'), ...flames.slice(1, 6).map(([x, z, s]) => blob([x, 0.06, z], [s, 0.14, s * 0.8], '55504c'))],
  // Breakaway pieces, sized to PIECES.
  plank: [...turn(6, (_, i) => cube([-1.62 + i * 0.65, 0.17, 0], [0.6, 0.22, 2], i % 2 ? '8a6240' : '7b5638', M('wood'))), cube([0, 0.04, 0.8], [3.9, 0.08, 0.2], '5a3f2a', M('wood')), cube([0, 0.04, -0.8], [3.9, 0.08, 0.2], '5a3f2a', M('wood'))],
  awning: turn(4, (_, i) => cube([0, 0.15, -1.72 + i * 1.15], [2.2, 0.2, 1.15], i % 2 ? 'efe3cb' : 'c8503c', M('canvas'))),
  chimney: [cube([0, 1.3, 0], [1.2, 2.6, 1.2], 'a9583f', M('brick')), cube([0, 2.7, 0], [1.4, 0.3, 1.4], '7d4030', M('brick')), pole([0, 2.9, 0], [0.6, 0.3, 0.6], '3a3230')],
  tank: [pole([0, 1.8, 0], [2.6, 2, 2.6], '7f8b8f', M('steel')), part('cone', [0, 2.9, 0], [2.6, 0.3, 2.6], '5d676b', M('steel')), ...[[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]].map(([x, z]) => cube([x, 0.4, z], [0.2, 0.8, 0.2], '4b5256', M('steel')))],
  crate: [cube([0, 0.8, 0], [1.5, 1.5, 1.5], 'a37a4c', M('wood')), ...[[0, 0.1], [0, 1.5]].flatMap(([, y]) => [cube([0, y, 0.74], [1.6, 0.2, 0.12], '6d4d2e', M('wood')), cube([0, y, -0.74], [1.6, 0.2, 0.12], '6d4d2e', M('wood')), cube([0.74, y, 0], [0.12, 0.2, 1.6], '6d4d2e', M('wood')), cube([-0.74, y, 0], [0.12, 0.2, 1.6], '6d4d2e', M('wood'))])],
  pillar: [cube([0, 0.2, 0], [1.1, 0.4, 1.1], 'a08357', M('stone')), pole([0, 1.8, 0], [0.8, 2.9, 0.8], 'cdb588', M('stone')), cube([0, 3.4, 0], [1.1, 0.4, 1.1], 'a08357', M('stone'))],
  lintel: [cube([0, 0.3, 0], [5, 0.6, 1.4], 'bfa477', M('stone')), cube([0, 0.62, 0], [2, 0.05, 0.6], '8d6d49', M('stone'))],
  boulder: [blob([0, 1, 0], [2.4, 2.1, 2.3], '9b8560', M('stone')), blob([0.5, 0.6, 0.4], [1.4, 1.2, 1.4], '87724f', M('stone'))],
  plate: [cube([0, 0.17, 0], [3.9, 0.26, 2.9], 'cf9a2f', M('steel')), ...turn(3, (_, i) => cube([-1.3 + i * 1.3, 0.31, 0], [0.4, 0.03, 2.9], '3b3a36', M('steel')))],
  hopper: [part('taper', [0, 1.4, 0], [2.8, 2.4, 2.8], 'b0603a', M('steel')), cube([0, 0.15, 0], [2, 0.3, 2], '5d3a28', M('steel'))],
  barrels: [[-0.45, -0.4, 'b0603a'], [0.45, -0.35, '2f7f86'], [0, 0.45, 'cf9a2f']].flatMap(([x, z, c]) => [pole([x, 0.6, z], [0.8, 1.2, 0.8], c, M('steel')), pole([x, 1.22, z], [0.84, 0.08, 0.84], '4b5256', M('steel'))]),
  // Scenery.
  clock: [pole([0, 0, 0], [3.4, 0.2, 3.4], 'f4ecd8', { rotation: [Math.PI / 2, 0, 0] }), cube([0, 0.5, 0.14], [0.16, 1.2, 0.06], '2c2620'), cube([0.35, 0, 0.14], [0.8, 0.16, 0.06], '2c2620')],
  fountain: [pole([0, 0.25, 0], [3.2, 0.5, 3.2], 'b5ab98', M('stone')), pole([0, 0.45, 0], [2.7, 0.14, 2.7], '4fa3bd', M('water')), pole([0, 0.9, 0], [0.5, 1.4, 0.5], 'b5ab98', M('stone')), blob([0, 1.7, 0], [0.8, 0.6, 0.8], 'cfc6b2', M('stone'))],
  window: [cube([0, 0, 0], [1.3, 1.5, 0.12], '5a3f2a', M('wood')), cube([0, 0, 0.05], [1.05, 1.25, 0.08], '8fc3d6', GLOW), cube([0, 0, 0.1], [0.08, 1.3, 0.06], '5a3f2a'), cube([0, 0, 0.1], [1.1, 0.08, 0.06], '5a3f2a')],
  post: [pole([0, 0.4, 0], [0.4, 2.4, 0.4], '5a3f2a', M('wood')), pole([0, 1.5, 0], [0.46, 0.2, 0.46], 'e6dcc4')],
  boat: [blob([0, 0.2, 0], [1.8, 0.9, 4.6], 'c8503c'), cube([0, 0.55, 0], [1.3, 0.12, 3.4], '7b5638', M('wood')), pole([0, 1.8, 0.4], [0.12, 2.8, 0.12], '5a3f2a', M('wood')), cube([0.5, 2, 0.4], [1.1, 1.7, 0.05], 'efe3cb', M('canvas'))],
  lamp: [pole([0, 1.6, 0], [0.14, 3.2, 0.14], '3a3f42', M('steel')), part('gem', [0, 3.4, 0], [0.45, 0.6, 0.45], 'ffd58a', GLOW)],
  palm: [...turn(5, (_, i) => pole([Math.sin(i * 0.3) * 0.5, 0.5 + i, 0], [0.42 - i * 0.04, 1.1, 0.42 - i * 0.04], i % 2 ? '8a6a48' : '7a5c3d', M('wood'))), ...turn(7, a => cube([0.45 + Math.sin(a) * 1.2, 5, Math.cos(a) * 1.2], [0.6, 0.08, 2.5], '4f8a4a', { rotation: [0.35, a, 0] }))],
  brazier: [part('taper', [0, 0.3, 0], [0.9, 0.6, 0.9], '4b4744', M('steel')), part('cone', [0, 0.95, 0], [0.6, 0.9, 0.6], 'ff9a3c', GLOW)],
  menhir: [cube([0, 1.1, 0], [0.9, 2.4, 0.6], '8f8468', { ...M('stone'), rotation: [0.05, 0, 0.07] }), cube([0, 1.4, 0.31], [0.3, 0.8, 0.04], 'c2a878')],
  cypress: [pole([0, 0.5, 0], [0.3, 1, 0.3], '5a3f2a', M('wood')), part('cone', [0, 2.6, 0], [1.5, 4, 1.5], '3f6b3c'), part('cone', [0, 3.9, 0], [1, 3, 1], '4d7d45')],
  crane: [...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => cube([x, 7, z], [0.3, 14, 0.3], 'cf9a2f', M('steel'))), ...turn(6, (_, i) => cube([0, 1.5 + i * 2.3, 0], [2.3, 0.18, 2.3], 'a87a22', M('steel'))), cube([6, 14.2, 0], [18, 0.7, 1], 'cf9a2f', M('steel')), cube([-3.5, 13.6, 0], [2, 1.6, 2], '5d676b', M('steel')), cube([13, 11.5, 0], [0.1, 5, 0.1], '2c2c2c'), blob([13, 9, 0], [0.8, 0.8, 0.8], '3a3f42', M('steel'))],
  hull: [cube([0, 1.6, 0], [2.4, 4.4, 13], '8a4a33', { ...M('steel'), rotation: [0, 0, 0.12] }), cube([0.2, 3.9, 0], [2.6, 0.3, 13.2], '5d3a28', { ...M('steel'), rotation: [0, 0, 0.12] }), cube([0.4, 5, -4], [2, 2, 3], '9aa3a6', { ...M('steel'), rotation: [0, 0, 0.12] })],
  scrap: [blob([0, 0.2, 0], [2.6, 0.9, 2.2], '6a5a4c'), cube([0.3, 0.6, 0.1], [1.4, 0.15, 0.7], 'b0603a', { ...M('steel'), rotation: [0.3, 0.6, 0.4] }), pole([-0.5, 0.7, -0.2], [0.2, 1.6, 0.2], '6d7a86', { ...M('steel'), rotation: [0.9, 0, 0.5] })],
  siren: [...[[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]].map(([x, z]) => cube([x, 4, z], [0.25, 8, 0.25], '9aa3a6', M('steel'))), ...turn(4, (_, i) => cube([0, 1 + i * 2, 0], [2, 0.14, 2], '6d7a86', M('steel'))), cube([0, 8.2, 0], [2.6, 0.3, 2.6], '4b5256', M('steel')), ...turn(4, a => part('cone', [Math.sin(a) * 1.1, 9.2, Math.cos(a) * 1.1], [1.5, 1.8, 1.5], 'd8432f', { ...M('steel'), rotation: [-Math.PI / 2, a, 0] })), part('gem', [0, 10.6, 0], [0.7, 0.9, 0.7], 'ff5a3c', GLOW)],
  bench: [cube([0, 0.45, 0], [2.4, 0.12, 0.6], '8a6240', M('wood')), cube([-0.9, 0.2, 0], [0.16, 0.4, 0.5], '5a3f2a', M('wood')), cube([0.9, 0.2, 0], [0.16, 0.4, 0.5], '5a3f2a', M('wood'))],
  rail: [cube([0, 0.9, 0], [3.1, 0.12, 0.12], '8a6240', M('wood')), cube([0, 0.5, 0], [3.1, 0.1, 0.1], '8a6240', M('wood')), pole([-1.5, 0.5, 0], [0.18, 1.1, 0.18], '5a3f2a', M('wood'))],
  grass: turn(3, a => part('cone', [Math.sin(a) * 0.12, 0.18, Math.cos(a) * 0.12], [0.1, 0.42, 0.1], '7fa04f', { rotation: [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3] })),
  pebble: [blob([0, 0.12, 0], [0.8, 0.36, 0.6], '9a917f', M('stone'))],
};

// ---- Sounds: [start, length, from Hz, to Hz, volume, noise share] --------------
const RATE = 11025;
function clip(notes, loop) {
  const total = Math.max(...notes.map(n => n[0] + n[1])), samples = Math.ceil(RATE * total), wav = Buffer.alloc(44 + 2 * samples);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(2 * samples, 40);
  const phase = notes.map(() => 0), hiss = notes.map(() => 0);
  for (let i = 0; i < samples; i++) {
    let v = 0; const t = i / RATE;
    notes.forEach(([start, length, from, to, volume, noise = 0], n) => {
      const x = t - start; if (x < 0 || x > length) return;
      const hz = from + (to - from) * x / length; phase[n] += 2 * Math.PI * hz / RATE;
      hiss[n] += (rnd() * 2 - 1 - hiss[n]) * Math.min(1, hz / 1500); // noise, duller for low notes
      const env = loop ? 1 : Math.min(1, x * 90) * Math.exp(-x * 4 / length);
      v += volume * env * ((1 - noise) * Math.sin(phase[n]) + noise * hiss[n] * 1.6);
    });
    wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + 2 * i);
  }
  return wav;
}
const build = () => {
  const root = new URL('../', import.meta.url), out = (path, value) => writeFileSync(new URL(path, root), Buffer.isBuffer(value) ? value : JSON.stringify(value) + '\n');
  out('maps/isles.json', MAP); out('data/isles.json', DATA);
  for (const [id, parts] of Object.entries(MODELS)) out(`models/${id}.json`, parts);
  out('materials.json', { steel: { metallic: 0.7, roughness: 0.42 }, wood: { metallic: 0, roughness: 0.78, pattern: 'wood' }, stone: { metallic: 0, roughness: 0.88, pattern: 'stone' }, brick: { metallic: 0, roughness: 0.92, pattern: 'masonry' }, slate: { metallic: 0.06, roughness: 0.65, pattern: 'shingles' }, canvas: { metallic: 0, roughness: 0.9, pattern: 'canvas' }, water: { metallic: 0.25, roughness: 0.18, pattern: 'water' } });
  out('player.json', { max_hp: 100, regen_delay: 5, regen_per_second: 3 });
  const sounds = {
    siren: clip([[0, 1.3, 280, 620, 0.35], [0, 1.3, 283, 627, 0.25], [1.2, 1.4, 620, 260, 0.45], [1.2, 1.4, 627, 263, 0.3]]),
    boom: clip([[0, 1.2, 90, 30, 0.7], [0, 0.9, 700, 100, 0.8, 1]]), thunder: clip([[0, 0.12, 3000, 1500, 0.9, 1], [0.05, 1.6, 400, 60, 0.9, 1], [0.05, 1, 60, 35, 0.4]]),
    crack: clip([[0, 0.1, 1200, 200, 0.7, 0.7], [0.12, 0.4, 500, 80, 0.8, 1]]), splash: clip([[0, 0.5, 1400, 500, 0.5, 1], [0, 0.2, 500, 180, 0.3]]),
    roar: clip([[0, 2.4, 260, 260, 0.55, 1], [0, 2.4, 55, 55, 0.12]], true),
    win: clip([[0, 0.3, 523, 523, 0.3], [0.13, 0.3, 659, 659, 0.3], [0.26, 0.7, 784, 784, 0.35]]), lose: clip([[0, 0.5, 330, 300, 0.35], [0.3, 0.9, 247, 180, 0.35]]), tick: clip([[0, 0.12, 880, 880, 0.3]]),
  };
  for (const [id, wav] of Object.entries(sounds)) out(`audio/${id}.wav`, wav);
  const files = ['materials.json', 'player.json', 'data/isles.json', ...Object.keys(MODELS).map(m => `models/${m}.json`), ...Object.keys(sounds).map(s => `audio/${s}.wav`), 'scripts/server/rounds.luau', 'scripts/client/screen.luau'];
  writeFileSync(new URL('world.json', root), JSON.stringify({ name: 'Siren Isles', engine_version: 1, entry_map: 'isles', max_players: 16, files }, null, 2) + '\n');
};
if (process.argv[1] === fileURLToPath(import.meta.url)) build();
