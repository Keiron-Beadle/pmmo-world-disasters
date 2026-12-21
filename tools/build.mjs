// Run with: node tools/build.mjs
// Writes the map, the isle data, every model and every sound. Edit here, not there.
import { writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as K from './kit.mjs';

export const LIMIT = 150, SEA = -1.2, BED = -3, LOOKOUT = 6;

// ---- Solids ----------------------------------------------------------------
// Every walkable or solid thing is a box, or a ramp whose top and underside slope
// along one axis. The same list makes the map's meshes, the grid that fire spreads
// over, and the ground the tests walk on.
// Colour and material of the sides, then of the top when that differs.
const PAINT = {
  plaster: ['e2c79f', 'plaster', '8a7a66', 'stone'], brick: ['a55d45', 'brick', '8d8474', 'stone'], roof: ['5c4a48', 'slate'], timber: ['7b5638', 'plank'], pale: ['ddd0b3', 'stone'],
  lime: ['efe2c6', 'plaster'], rose: ['d9a184', 'plaster'], sky: ['a9c0bd', 'plaster'],
  sandstone: ['c2a878', 'stone', '94a05c', 'grass'], ochre: ['b08d5b', 'stone', 'a89a5e', 'grass'], umber: ['967650', 'stone', 'a08a62', 'stone'], paving: ['a59a86', 'stone'],
  steel: ['6d7a86', 'steel'], grate: ['7f8b94', 'steel'], rust: ['a9583a', 'paint'], teal: ['2f7f86', 'paint'], mustard: ['cf9a2f', 'paint'], navy: ['39506e', 'paint'], concrete: ['8f9390', 'concrete'],
};
function maker() {
  const solids = [], props = [], pieces = [], doors = [], lights = [], tiles = [];
  const box = (x0, z0, x1, z1, y0, y1, paint) => solids.push({ x0, z0, x1, z1, bottom: [y0, y0], top: [y1, y1], axis: 'x', paint });
  // ya is the height at the low end of the axis, yb at the high end. A ramp is solid
  // down to `floor`, or a thin slab when floor is left out.
  const ramp = (axis, x0, z0, x1, z1, ya, yb, paint, floor) => solids.push({ x0, z0, x1, z1, axis, paint, top: [ya, yb], bottom: floor === undefined ? [ya - 0.35, yb - 0.35] : [floor, floor] });
  const prop = (model, x, z, y = 0, yaw = 0, scale = 1) => props.push([model, x, y, z, yaw, scale]);
  // Breakaway pieces: the model's own size is its collision box, base at y.
  const piece = (model, x, y, z) => pieces.push([model, x, y, z]);
  // A lit prefab. It is solid, and always stands on the ground.
  const light = (prefab, x, z) => lights.push({ prefab, x, z });
  // A town house: a solid body and gable, dressed by its model. The door faces +Z, or -Z when turned.
  const house = (id, x, z, paint, back) => {
    const { w, d, h, rise, door } = HOUSES[id], k = back ? -1 : 1; box(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 0, h, paint);
    ramp('z', x - w / 2, z - d / 2, x + w / 2, z, h, h + rise, paint, h); ramp('z', x - w / 2, z, x + w / 2, z + d / 2, h + rise, h, paint, h);
    prop(id, x, z, 0, back ? Math.PI : 0); doors.push([x + door * k, z + d / 2 * k]);
  };
  // The corner of a fallen building: walls worn down to uneven heights.
  const ruin = (x, z, sx, sz) => [3, 2.2, 2.6, 1.4, 0.8].forEach((h, i) => { const a = i * 1.3 * sx, b = i * 1.3 * sz, wall = (x0, z0, x1, z1) => box(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), 0, h, 'ochre'); wall(x + a, z, x + a + 1.3 * sx, z + 0.6 * sz); if (i) wall(x, z + b, x + 0.6 * sx, z + b + 1.3 * sz); });
  return { solids, props, pieces, doors, lights, tiles, box, ramp, prop, piece, light, house, ruin };
}
// Pieces fall in tremors, twisters and meteor hits. Width, height, depth.
export const PIECES = {
  plank: [3.9, 0.3, 2], awning: [2.2, 0.3, 4.6], chimney: [1.4, 3, 1.4], tank: [2.6, 3, 2.6], crate: [1.6, 1.6, 1.6],
  pillar: [1.1, 3.6, 1.1], lintel: [5, 0.6, 1.4], boulder: [2.4, 2.1, 2.4], plate: [3.9, 0.3, 2.9], hopper: [2.8, 2.6, 2.8], barrels: [1.8, 1.5, 1.8],
};

const HOUSES = {
  house_low: { w: 7, d: 6, h: 3.4, rise: 2.8, door: -1.9, roof: ['8c4a37', '7c4033', '98543d'] },
  house_tall: { w: 6, d: 6, h: 5.6, rise: 2.7, door: 0, roof: ['4f5d66', '465259', '596872'] },
};

// ---- The three isles, in local metres. North is negative Z ------------------
function saltmarket() {
  const m = maker(), { box, ramp, prop, piece, light, house, ruin } = m;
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
  ramp('z', -25.4, 2.6, -14.6, 8.5, 4, 6.4, 'roof', 4); ramp('z', -25.4, 8.5, -14.6, 14.4, 6.4, 4, 'roof', 4);
  // Houses round the square, on ground that was empty.
  house('house_low', -21, 23.5, 'lime', true); house('house_tall', -11.5, 24, 'rose', true); house('house_tall', 13, 24, 'sky', true); house('house_low', 21.5, 23.5, 'rose', true); house('house_tall', 0, -23, 'lime'); 
  box(-2, -2, 2, 2, 0, 0.7, 'paving');
  box(-2.5, 29, 2.5, 47, -0.4, 0.05, 'timber');
  for (const z of [-6, -1, 4, 9]) piece('awning', 12.9, 3.3, z);
  piece('chimney', -23, 9.5, -23); piece('chimney', -19, 9.5, -13); piece('tank', -11.6, 5, -22.5); piece('tank', 22.5, 5, -7.5);
  for (const [x, z] of [[17, 12], [19.5, 13], [16.5, 2]]) piece('crate', x, 5, z);
  piece('crate', -13.5, 0, 5); piece('crate', -13.4, 0, 11); piece('barrels', 9, 0, 14); piece('barrels', -11, 0, -4);
  prop('clock', 15, -14.9, 9); prop('clock', 15, -23.1, 9, Math.PI); prop('clock', 10.9, -19, 9, -Math.PI / 2); prop('clock', 19.1, -19, 9, Math.PI / 2); prop('spire', 15, -19, 15.6); prop('fountain', 0, 0, 0.7); prop('trim_market', 0, 0);
  for (const [x, z] of [[1.9, 34], [-1.9, 34], [1.9, 40], [-1.9, 40], [1.9, 46], [-1.9, 46]]) prop('post', x, z, -0.3);
  for (const x of [-1.9, 1.9]) for (const z of [34, 40]) prop('rope', x, z);
  prop('boat', 6.5, 39, SEA, 0.3); prop('boat', -7, 44, SEA, -1.1);
  for (const [x, z] of [[-6, 6], [6, 6], [-6, -5], [6, -5]]) light('lamp', x, z);
  light('lamp', -4, 27.5); light('lamp', 4, 27.5); light('belfry', 15, -19);
  for (const [x, z] of [[-29, 15], [29, 18], [-28.5, -4], [28, -22], [6.8, 27.5], [-28, -28], [5.5, -27]]) prop('palm', x, z, 0, x, 1 + (z % 3) * 0.1);
  for (const [x, z, yaw] of [[-7.5, 2.5, Math.PI / 2], [-7.5, 11, Math.PI / 2], [9, 5, -Math.PI / 2], [5.5, -13, 0], [-5.5, -13, 0]]) prop('stall', x, z, 0, yaw);
  for (const z of [-3.4, 3.6, 10.6]) prop('fishes', 19.5, z, 1);
  for (const [x, z, yaw] of [[0, 6, 0], [0, -5, 0], [-6, 0.5, Math.PI / 2], [6, 0.5, Math.PI / 2]]) prop('bunting', x, z, 3.1, yaw);
  prop('nets', -20, 4.2, 0, 0); prop('nets', -20, 12.8, 0, Math.PI); prop('nets', 27.6, 3, 0, Math.PI / 2);
  for (const [x, z] of [[-26.5, 9], [-26, -10], [8, 21], [-6.5, 22], [26.8, 12], [-4.5, -25], [27, -12]]) prop('shrub_bloom', x, z, 0, z);
  for (const [x, z] of [[-3, 1], [3, -1.2], [2.2, 13], [-3, 20]]) prop('puddle', x, z, 0.02, z, 0.8);
  return m;
}
function terraces() {
  const m = maker(), { box, ramp, prop, piece, light, house, ruin } = m;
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
  ruin(-25, -25, 1, 1); ruin(25, 25, -1, -1);
  box(-1.2, -1.2, 1.2, 1.2, 9.2, 10, 'paving');
  for (const [x, z] of [[-6.8, -5.3], [6.8, -5.3], [-6.8, 5.3], [6.8, 5.3]]) piece('pillar', x, 9.2, z);
  for (const [x, z] of [[-11.5, -8.5], [11.5, -8.5], [-11.5, 8.5], [11.5, 8.5]]) piece('pillar', x, 6.4, z);
  piece('lintel', 0, 9.2, 5.4); piece('lintel', 0, 9.2, -5.4);
  for (const [x, z] of [[-18.5, 12], [18.5, 13], [-18, -13], [17, -12.5], [3, 13.6], [-4, -13.6], [-18.5, 6], [18.5, -5]]) piece('boulder', x, 3.4, z);
  piece('boulder', 24, 0, 6); piece('boulder', -25, 0, -8);
  prop('brazier_top', 0, 0, 10);
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.3; prop('menhir', Math.sin(a) * 28.5, Math.cos(a) * 28.5, 0, a, 0.8 + (i % 3) * 0.2); }
  for (const [x, z] of [[-26, 10], [26, 14], [-15, -26], [14, 27], [-27, -20], [4, -27], [27, -8], [-10, 27]]) prop('cypress', x, z, 0, x, 0.9 + Math.abs(z % 4) * 0.12);
  for (const [x, z, y] of [[-24, 3.5, 0], [25, -12, 0], [-16, 27, 0], [20, 8, 0], [28, 3, 0], [-6, -26, 0], [-18, 9, 3.4], [17, -8.5, 3.4], [-28, -13, 0], [12, -25, 0], [-29, 16, 0]]) prop('olive', x, z, y, x * z, 0.85 + Math.abs(x % 3) * 0.12);
  for (const [x, z, y] of [[-15, 18, 0], [5, 19.5, 0], [23, -3.5, 0], [-23, -4, 0], [15, 24, 0], [-5, -18, 0], [6, -17.5, 0], [-16, 13.6, 3.4], [15, 9, 3.4], [-15.5, -8, 3.4], [6, -13.5, 3.4], [-28, 24, 0], [28, -16, 0]]) { prop('shrub', x, z, y, z, 0.8 + Math.abs(z % 3) * 0.15); prop('fern', x + 1.1, z + 0.5, y, x); prop('fern', x - 0.9, z - 0.8, y, z, 0.8); }
  for (const [x, z, yaw] of [[6, 24, 0], [14, 24.5, 0], [-6, -24, Math.PI], [-14, -24.5, Math.PI]]) prop('hawk', x, z, 0, yaw);
  for (const [x, z] of [[-19, -27], [19, 27], [-27, -17], [27, 18]]) prop('column', x, z, 0, x);
  for (const [x, z, yaw] of [[0, 15, 0], [0, -15, Math.PI], [20, 0, Math.PI / 2], [-20, 0, -Math.PI / 2]]) prop('mouth', x, z, 0, yaw);
  for (const [x, z] of [[-3.4, 17.5], [3.4, -17.5], [22.5, 4], [-22.5, -5]]) light('brazier', x, z);
  return m;
}
function breakerYard() {
  const m = maker(), { box, ramp, prop, piece, light, house, ruin } = m;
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
  prop('crane', 25, 0, 0, Math.PI); prop('wreck', -31.5, 9, 0, 0.12); prop('trim_yard', 0, 0);
  for (const [x, z] of [[8, 25], [-26, 22], [26, 24], [-9.5, -8]]) light('floodlight', x, z);
  for (const [x, z] of [[-14, 26], [14, 21], [27, -8], [-27, -10], [2, 28]]) prop('scrap', x, z, 0, x, 1.2 + Math.abs(x % 3) * 0.2);
  for (const [x, z] of [[-27, -20], [16, 25], [-27, 1], [11, -3], [-7, 14.5]]) { prop('tyres', x, z, 0, z); prop('tyres', x + 1.2, z + 0.4, 0, x, 0.85); }
  for (const [x, z] of [[-20, 23], [17, 22], [28, -14], [-1, -8.5]]) prop('spool', x, z, 0, x);
  for (const [x, z, yaw] of [[-15, 21, 1.2], [27.5, -19, 0.1], [3, 26.5, 1.5], [-23.4, 7.5, 0]]) prop('pipes', x, z, 0, yaw);
  for (const [x, z] of [[-6, 6], [5, 9], [-16, -7], [14, 23], [-9, 18], [2, -14]]) prop('puddle', x, z, 0.03, x, 1.1 + Math.abs(z % 3) * 0.4);
  for (const [x, z] of [[-29, 14], [29, 10], [-12, 28.5], [29, -26]]) prop('grass', x, z, 0, x, 3);
  return m;
}
// ---- Dressing: detail laid along every edge, wall and ramp by rule -----------------
const EDGE = { brick: 'cornice', plaster: 'cornice', sandstone: 'coping', ochre: 'coping', umber: 'coping', grate: 'girder' };
const SHEETS = { rust: 1, teal: 1, mustard: 1, navy: 1 }, PANES = { brick: 'window_arch', pale: 'window_arch', plaster: 'window_plain', lime: 'window_box', rose: 'window_box', sky: 'window_plain' };
function dress(m) {
  const luck = K.random(m.solids.length * 77 + 5), at = (x, y, z) => m.solids.some(s => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && y > face(s, 'bottom', x, z) && y < face(s, 'top', x, z));
  for (const s of [...m.solids]) {
    const flat = s.top[0] === s.top[1], y0 = s.bottom[0], y1 = s.top[0], cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2, w = s.x1 - s.x0, d = s.z1 - s.z0;
    if (!flat) { // steps on stone ramps, cleats on timber and steel
      const id = { paving: 'step', timber: 'cleat', grate: 'tread' }[s.paint]; if (!id) continue;
      const alongX = s.axis === 'x', run = alongX ? w : d, wide = alongX ? d : w, n = Math.round(run / (id === 'step' ? 0.62 : 0.85));
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = alongX ? s.x0 + t * w : cx, z = alongX ? cz : s.z0 + t * d; m.prop(id === 'step' ? `step_${wide}` : id, x, z, face(s, 'top', x, z), alongX ? Math.PI / 2 : 0, id === 'step' ? 1 : wide / 2.4); }
      continue;
    }
    for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const long = nx ? d : w, yaw = Math.atan2(nx, nz), on = (u, out) => [cx + nx * (w / 2 + out) + nz * u, cz + nz * (d / 2 + out) + nx * u], row = (step, fn) => { const n = Math.max(1, Math.ceil(long / step - 0.05)); for (let i = 0; i < n; i++) fn((i + 0.5) * long / n - long / 2, long / n / step, i); };
      const free = (u, y, out = 0.35) => { const [x, z] = on(u, out); return !at(x, y, z); };
      if (EDGE[s.paint] && long >= 1.5 && y1 >= 2.8) row(5, (u, scale, i) => {
        const [x, z] = on(u, 0); if (!free(u, y1 - 0.2) || !free(u, y1 + 0.3, -0.15)) return;
        m.prop(EDGE[s.paint] + (EDGE[s.paint] === 'coping' ? (y1 - y0 > 2.5 && long > 3 ? '_wall_' : '_') + 'ab'[i % 2] : ''), x, z, y1 + (i % 2) * 0.01, yaw, scale);
        if (EDGE[s.paint] === 'coping' && luck() < 0.7) { const [a, b] = on(u + (luck() - 0.5) * scale * 2.4, 0); m.prop('ivy', a, b, y1, yaw, Math.min(1.2, (y1 - y0) / 2.9 + 0.15)); }
      });
      if (SHEETS[s.paint] && y1 - y0 >= 0.9) for (let y = y0, k = 0, n = Math.max(1, Math.floor((y1 - y0) / 2.2)); k < n; k++, y += (y1 - y0) / n) row(2.5, (u, scale, i) => {
        const [x, z] = on(u, 0), fit = Math.min(scale, (y1 - y0) / n / 2.2); if (!free(u, y + 1.1 * fit)) return; m.prop('sheet_' + s.paint, x, z, y, yaw, fit); if (nz > 0 && i === 0 && fit > 0.9) m.prop('container_door', x, z, y, yaw, fit);
      });
      if (PANES[s.paint] && long >= 2.6 && y1 - y0 >= 2.8) {
        const id = PANES[s.paint], n = Math.floor(long / (id === 'window_arch' ? 3.6 : 2.7)), rows = Math.max(1, Math.floor((y1 - y0) / 2.75) - (id === 'window_arch' && y1 - y0 < 9 ? 1 : 0));
        for (let k = 0; k < rows; k++) for (let i = 0; i < Math.max(1, n); i++) {
          const u = (i + 0.5) * long / Math.max(1, n) - long / 2, y = y0 + (rows === 1 ? Math.min(2.3, (y1 - y0) * 0.55) : (k + 0.62) * (y1 - y0) / rows - (id === 'window_arch' ? 0.3 : 0)), [x, z] = on(u, 0);
          if (m.doors.some(([a, b]) => Math.hypot(a - x, b - z) < 1.9 && y < 3) || [-1, 0, 1].some(a => [-1.1, 0, 1].some(b => !free(u + a, y + b)))) continue; m.prop(id, x, z, y, yaw, id === 'window_arch' ? 0.9 : 1);
        }
      }
    }
  }
  // Paving: five metre tiles where the ground is not already covered.
  const [tile, wanted] = m.doors.length ? ['cobbles', () => true] : m.solids.some(s => s.paint === 'grate') ? ['concrete', (x, z) => (x * 7 + z * 3) % 4 !== 0] : ['slabs', (x, z) => Math.abs(x) < 3 && Math.abs(z) > 14 || Math.abs(z) < 3 && Math.abs(x) > 19 || Math.abs(x + 1) < 6 && z > 17 && z < 25];
  for (let x = -27.5; x < 30; x += 5) for (let z = -27.5; z < 30; z += 5) if (Math.abs(x) + Math.abs(z) < 51 && wanted(x, z) && [[0, 0], [1.6, 1.6], [-1.6, 1.6], [1.6, -1.6], [-1.6, -1.6]].filter(([a, b]) => at(x + a, 0.3, z + b)).length < 4) m.tiles.push([tile, x, z]);
}
// Isles are rounded squares with a ragged shore. This is where the ground starts to fall.
const outline = (cx, a) => 35.2 + 1.5 * Math.sin(3 * a + cx) + 1.1 * Math.sin(5 * a + cx * 2) + 0.6 * Math.sin(9 * a + 1);
const square4 = a => (Math.cos(a) ** 4 + Math.sin(a) ** 4) ** 0.25;
// Rocks, driftwood and weed round the water's edge, and the line of foam.
function shoreline(isle, m) {
  const luck = K.random(isle.x * isle.x + 91), rough = isle.make === breakerYard;
  m.props.push([`foam_${'abc'[[0, -88, 88].indexOf(isle.x)]}`, 0, SEA + 0.14, 0, 0, 2]);
  for (let i = 0; i < 32; i++) {
    const a = i * 2.4 + luck() * 0.2, edge = outline(isle.x, a), out = luck() * 5 - 1.6, r = (edge + out) / square4(a), x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.abs(x) < 5 && z > 25 || rough && x < -26 && z > -5 && z < 23) continue;
    m.prop(i % 3 === 0 ? 'rock_a' : i % 3 === 1 ? 'rock_b' : i % 2 ? 'driftwood' : 'seaweed', x, z, Math.max(-2.2, Math.min(0, -out * 0.55)), i, i % 3 < 2 ? 0.5 + luck() * 1.3 : 1);
  }
}
const face = (s, side, x, z) => { const t = s.axis === 'x' ? (x - s.x0) / (s.x1 - s.x0) : (z - s.z0) / (s.z1 - s.z0); return s[side][0] + (s[side][1] - s[side][0]) * t; };
export const ISLES = [
  { name: 'Saltmarket', x: 0, z: -95, spawn: [0, 16], shore: 'd9c08c', ground: '877e6b', make: saltmarket },
  { name: 'Kestrel Terraces', x: -88, z: 62, spawn: [-1, 21], shore: 'd8c590', ground: '6f8a45', make: terraces },
  { name: 'Breaker Yard', x: 88, z: 62, spawn: [0, 14], shore: '9c8d78', ground: '6f685d', make: breakerYard },
].map(isle => {
  const m = isle.make(); dress(m); shoreline(isle, m); const move = s => ({ ...s, x0: s.x0 + isle.x, x1: s.x1 + isle.x, z0: s.z0 + isle.z, z1: s.z1 + isle.z });
  return { ...isle, tiles: m.tiles, solids: m.solids.map(move), props: m.props.map(([v, x, y, z, ...r]) => [v, x + isle.x, y, z + isle.z, ...r]), lights: m.lights.map(l => ({ ...l, x: l.x + isle.x, z: l.z + isle.z })), pieces: m.pieces.map(([v, x, y, z]) => [v, x + isle.x, y, z + isle.z]) };
});
export const SOLIDS = ISLES.flatMap(i => i.solids);

// ---- Heights ----------------------------------------------------------------
const STEP = 3, N = 2 * LIMIT / STEP + 1;
// Isles are flat at 0. The lookout is a round hill.
function shape(x, z) {
  for (const { x: cx, z: cz } of ISLES) {
    const dx = x - cx, dz = z - cz, r = (dx ** 4 + dz ** 4) ** 0.25;
    if (r < 45) return Math.max(BED, Math.min(0, (outline(cx, Math.atan2(dz, dx)) - r) * 0.55));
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
// The Lookout, the open sea, and what stands on the horizon.
const around = (n, r, fn) => K.turns(n, (a, i) => fn(Math.sin(a) * r, Math.cos(a) * r, a, i));
const WORLD = [
  ...around(26, 13, (x, z, a) => ['fence', x, LOOKOUT, z, a, 1]), ...around(4, 9.6, (x, z, a) => ['bench', x, LOOKOUT, z, a, 1]).map(p => { const a = p[4] + Math.PI / 4; return ['bench', Math.sin(a) * 9.6, LOOKOUT, Math.cos(a) * 9.6, a + Math.PI, 1]; }),
  ...[[-2.5, 3.5], [2.5, 3.5], [-2.5, 8.5], [2.5, 8.5], [0, -1.5]].map(([x, z]) => ['slabs', x, LOOKOUT, z, 0, 1]), ['signpost', 4.6, LOOKOUT, -4, 0, 1],
  ...[[-10.5, 5], [10.6, -4], [-5.5, -10.5], [9, 8.5]].map(([x, z], i) => ['olive', x, LOOKOUT, z, i * 2, 0.8 + i * 0.08]), ...around(9, 11.6, (x, z, a, i) => [i % 2 ? 'shrub_bloom' : 'shrub', x, LOOKOUT, z, i, 0.7]),
  ...around(16, 18, (x, z, a, i) => [i % 2 ? 'rock_a' : 'rock_b', x * (1 + i % 3 * 0.09), Math.max(BED, LOOKOUT - (18 * (1 + i % 3 * 0.09) - 14) * 1.1), z * (1 + i % 3 * 0.09), i, 1 + i % 4 * 0.3]), ['foam_l', 0, SEA + 0.14, 0, 0, 2],
  ...[-2, -1, 0, 1, 2].flatMap(i => [-2, -1, 0, 1, 2].map(j => ['tide', i * 120, SEA, j * 120, 0, 2])),
  ...[[-62, -40, 0.8], [55, -30, 0.7], [-38, 118, 1.1], [30, 108, 0.8], [128, -40, 1.2], [-130, -60, 1.3], [-70, -128, 1], [75, -125, 1.2], [140, 125, 1], [-10, 62, 0.6]].map(([x, z, k], i) => [i % 2 ? 'stack_a' : 'stack_b', x, BED, z, i, k]),
  ...around(9, 1, (x, z, a, i) => { const r = 235 + i % 3 * 34; return [i % 2 ? 'island_a' : 'island_b', x * r, SEA, z * r, a + (i % 3 - 1) * 0.4, 3 + i % 4 * 0.9]; }),
  ['boat', 28, SEA, -30, 1, 1.3], ['boat', -30, SEA, 20, 2.4, 1.2], ['boat', 45, SEA, 0, 4, 1.3],
].map(p => p.map(v => typeof v === 'number' ? round(v) : v));
export const DATA = { world: WORLD, isles: ISLES.map(i => ({ name: i.name, x: i.x, z: i.z, pieces: i.pieces, cells: cells(i), props: i.props.map(p => p.map(v => typeof v === 'number' ? round(v) : v)) })), sizes: PIECES };

// ---- Map ----------------------------------------------------------------------
function meshes() {
  const by = {};
  for (const s of SOLIDS) {
    const [side, stuff, cap = side, top = stuff] = PAINT[s.paint], corners = ['bottom', 'top'].flatMap(k => [[s.x0, s.z0], [s.x1, s.z0], [s.x1, s.z1], [s.x0, s.z1]].map(([x, z]) => [x, face(s, k, x, z), z].map(round)));
    for (const [color, material, faces] of [[side, stuff, [[0, 1, 2, 3], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]], [cap, top, [[4, 5, 6, 7]]]]) {
      const m = by[color + material] ??= { color, material, vertices: [], triangles: [] }, seen = new Map(), use = i => { if (!seen.has(i)) { seen.set(i, m.vertices.length); m.vertices.push(corners[i]); } return seen.get(i); };
      for (const [a, b, c, d] of faces) for (const t of [[a, b, c], [a, c, d]]) {
        const [p, q, r] = t.map(i => corners[i]), u = q.map((v, i) => v - p[i]), w = r.map((v, i) => v - p[i]);
        if (Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) > 0.001) m.triangles.push(t.map(use));
      }
    }
  }
  return Object.values(by);
}
const scatter = (visual, count, seed, scale, isle, extra = {}) => ({ visual, origin: [isle.x, 0, isle.z], spread: [31, 0, 31], count, seed, scale, yaw: [0, 6.283], shade: 0.3,
  exclude: isle.solids.filter(s => s.bottom[0] < 0.5 && s.x1 - s.x0 > 1.5 && s.z1 - s.z0 > 1).sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0)).slice(0, 32).map(s => [s.x0, s.z0, s.x1, s.z1].map(round)), ...extra });
// Paving goes down in rows of twelve, so that it does not use up the 1024 scripted placements.
const paved = isle => Array.from({ length: 12 }, (_, r) => -27.5 + r * 5).flatMap(z => {
  const row = isle.tiles.filter(t => t[2] === z); if (!row.length) return [];
  const gaps = Array.from({ length: 12 }, (_, c) => -27.5 + c * 5).filter(x => !row.some(t => t[1] === x));
  return [{ visual: row[0][0], origin: [isle.x - 27.5, 0, isle.z + z], step: [5, 0, 0], count: 12, exclude: gaps.map(x => [isle.x + x - 1, isle.z + z - 1, isle.x + x + 1, isle.z + z + 1]) }];
});
const PREFABS = {
  lamp: { model: 'blocks', visual: 'lamp', size: [0.4, 3.8, 0.4], player_radius: 0.35, light: { color: 'ffc470', height: 3.2, range: 9, energy: 2.6 } },
  belfry: { model: 'blocks', visual: 'belfry', size: [1, 2, 1], player_radius: 0.5, light: { color: 'ffc470', height: 13.6, range: 12, energy: 3 } },
  brazier: { model: 'blocks', visual: 'brazier', size: [0.8, 1, 0.8], player_radius: 0.55, light: { color: 'ff9440', height: 1.7, range: 9, energy: 3.4 } },
  floodlight: { model: 'blocks', visual: 'floodlight', size: [0.8, 7, 0.8], player_radius: 0.6, light: { color: 'fff0cc', height: 6.4, range: 16, energy: 4 } },
  campfire: { model: 'blocks', visual: 'campfire', size: [1.8, 0.6, 1.8], player_radius: 1, light: { color: 'ff8c38', height: 1.3, range: 10, energy: 4 } },
  siren: { model: 'blocks', visual: 'siren', size: [2.4, 10, 2.4], player_radius: 1.5, light: { color: 'ff5a3c', height: 11.8, range: 14, energy: 4 } },
};
export const MAP = {
  field_limit: LIMIT,
  player_spawns: stands([0, 6]),
  locations: Object.fromEntries([['l', [0, 6]], ...ISLES.map((s, i) => ['abc'[i], [s.x + s.spawn[0], s.z + s.spawn[1]]])].flatMap(([k, at]) => stands(at).map((p, n) => [`${k}${n + 1}`, p]))),
  ground_color: '2a5f78', sky_color: '3f7fb5', horizon_color: 'f6cf9f',
  terrain: GRID, terrain_meshes: meshes(),
  prefabs: PREFABS, objects: [...ISLES.flatMap(i => i.lights), { prefab: 'siren', x: 0, z: -5 }, { prefab: 'campfire', x: -6.8, z: -0.5 }].map(o => ({ ...o, x: round(o.x), z: round(o.z) })),
  // A low warm sun and cool shade. From pbr to saturation, and variation, grain, wind,
  // slope_blend and rock_color, the settings are copied in kind from the developer's Fantasy
  // map, not from the docs. If a build of the game refuses the map, remove those first.
  environment: {
    pbr: true, exposure: 0.4, saturation: 1.15, grain: 0.35, wind: 0.6, slope_blend: 0.7, rock_color: '8f7f66', variation: '9c8f68', noise_scale: 38,
    margin: 160, fog_color: 'd6c9b6', fog_density: 0.0032, clouds: 0.45, sun_color: 'ffd9a0', sun_energy: 1.15, sun_rotation: [-0.6, 0.75], ambient_color: 'b4cfee', ambient_energy: 0.36,
    patches: [
      ...ISLES.flatMap(s => [
        { center: [s.x, s.z], size: [76, 76], color: s.shore, feather: 4, ellipse: false }, { center: [s.x, s.z], size: [58, 58], color: s.ground, feather: 4 },
        { center: [s.x + s.spawn[0], s.z + s.spawn[1] - 2], size: [17, 17], color: s.shore, feather: 3, ellipse: true },
      ]),
      { center: [0, 0], size: [44, 44], color: 'b9a57e', feather: 4, ellipse: true }, { center: [0, 0], size: [29, 29], color: '86a05a', feather: 2, ellipse: true }, { center: [0, 3], size: [15, 15], color: 'c9b48c', feather: 1.5, ellipse: true },
    ],
  },
  scenery: [
    scatter('grass', 2400, 5, [0.7, 1.7], ISLES[1]), scatter('grass_dry', 900, 6, [0.7, 1.5], ISLES[1]), scatter('flowers', 330, 8, [0.8, 1.5], ISLES[1]), scatter('pebble', 260, 7, [0.4, 1.4], ISLES[1]),
    scatter('pebble', 200, 9, [0.3, 0.9], ISLES[0]), scatter('grass_dry', 320, 10, [0.4, 0.9], ISLES[0]),
    scatter('pebble', 420, 11, [0.4, 1.6], ISLES[2]), scatter('grass_dry', 620, 13, [0.5, 1.2], ISLES[2]),
    // Turf on the terraces, one storey up at a time.
    ...[[3.4, 19, 14, 700, [-13.3, -10.3, 13.3, 10.3]], [6.4, 12, 9, 240, [-8.3, -9.8, 8.3, 9.8]]].flatMap(([y, w, d, count, inner], i) => ['grass', 'grass_dry'].map((visual, k) => { const { x, z } = ISLES[1]; return { visual, origin: [x, y, z], spread: [w, 0, d], count, seed: 20 + i * 2 + k, scale: [0.5, 1.2], yaw: [0, 6.283], shade: 0.3, exclude: [inner, ...(i ? [] : [[13, 2, 19, 6], [-19, -6, -13, -2]])].map(q => q.map((v, n) => round(v + (n % 2 ? z : x)))) }; })),
    ...[['grass', 900, 15], ['flowers', 130, 16], ['grass_dry', 260, 17]].map(([visual, count, seed]) => ({ visual, origin: [0, 0, 0], spread: [13, 0, 13], count, seed, scale: [0.7, 1.5], yaw: [0, 6.283], shade: 0.3, exclude: [[-4.8, -3.8, 4.8, 10.8]] })),
    ...ISLES.flatMap(paved),
  ],
};

// ---- Models ---------------------------------------------------------------------
const rnd = K.random(5), { sculpt, turns } = K;
const part = (shape, position, size, color, extra = {}) => ({ shape, position: position.map(round), size: size.map(v => Math.max(0.01, round(v))), color, ink: false, ...extra });
const blob = (...a) => part('round', ...a), M = material => ({ material }), GLOW = { glow: true };
// Flames on map objects flicker. Scenery has to stay still.
const alive = parts => parts.map(p => p.material === 'fire' || p.glow ? { ...p, motion: 'pulse' } : p), raise = (parts, y) => parts.map(p => ({ ...p, position: [p.position?.[0] ?? 0, (p.position?.[1] ?? 0) + y, p.position?.[2] ?? 0] }));
const brazier = sculpt(31, s => { s.lathe([0, 0, 0], 9, [[0, 0.42], [0.1, 0.42], [0.2, 0.16], [0.6, 0.14], [0.75, 0.4], [1, 0.52], [1, 0.42], [0.86, 0.3], [0.86, 0]], '4b4744', 'iron'); s.put([0, 0, 0], 0, () => K.flameParts(s, [[0, 0, 0.8], [0.18, 0.1, 0.5], [-0.17, 0.08, 0.55]].map(([x, z, h]) => [x, z, h]))); }).map((p, i) => i ? { ...p, position: [p.position[0], p.position[1] + 0.8, p.position[2]] } : p);
// Hand-placed detail on the big buildings, in each isle's own metres.
const trimMarket = sculpt(32, s => {
  for (const yaw of [0, Math.PI]) s.put([-20, 0, 8.5], yaw, () => K.slope(s, 10.9, 6, 4, 2.45, ['4f5d66', '465259', '596872']));
  s.paint('55402e', 'wood'); for (let z = -6.4; z < 15; z += 6.25) { s.box([19.3, 4.35, z], [10.2, 0.28, 0.28]).box([15, 3.7, z], [0.16, 1.7, 0.16], [0, 0, 0.75]).box([15.6, 4.2, z], [0.2, 0.2, 0.2]); } // beams under the fish hall
  for (const z of [-10.1, 16.1]) s.box([19.5, 4.85, z], [11.4, 0.5, 0.16]); s.box([13.9, 4.85, 3], [0.16, 0.5, 26.4]).box([25.1, 4.85, 3], [0.16, 0.5, 26.4]);
  s.box([-22.5, 1.5, -10.9], [0.24, 3, 0.2], [], 1).box([-24.1, 1.5, -10.9], [0.24, 3, 0.2]).box([-20.9, 1.5, -10.9], [0.24, 3, 0.2]).box([-22.5, 3.1, -10.85], [3.6, 0.3, 0.3]); // warehouse door frame
  s.box([-21, 9.1, -10.2], [0.3, 0.3, 2.4]).beam([-21, 9, -9.3], [-21, 6.4, -9.3], 0.03, 3); s.paint('a37a4c', 'wood').box([-21, 6, -9.3], [0.9, 0.8, 0.9]); // the hoist, with a load
  s.paint('4a3c3b', 'slate'); for (let z = -9; z < 16; z += 1.7) s.box([19.5, 5.01, z], [10.9, 0.06, 0.14]); // seams and skylights on the fish hall
  for (const [x, z] of [[17, -4], [22, -1], [17, 7], [22, 9]]) { s.paint('43484b', 'iron').box([x, 5.04, z], [1.9, 0.1, 1.3]); s.paint('9fd0dc', 'glow'); for (const k of [-0.42, 0.42]) s.box([x + k, 5.07, z], [0.74, 0.08, 1.06]); }
  s.paint('8f4c39', 'brick'); for (const x of [-25, -17, -9]) for (const z of [-25, -11]) s.box([x, 2.3, z], [0.8, 4.6, 0.8]);
  s.paint('b3a58a', 'stone'); for (const x of [11, 19]) for (const z of [-23, -15]) for (let i = 0; i < 6; i++) s.box([x, 1 + i * 2, z], i % 2 ? [0.95, 0.9, 0.7] : [0.7, 0.9, 0.95]);
  s.box([15, 11.9, -19], [8.7, 0.3, 8.7]).box([15, 6.1, -19], [8.25, 0.24, 8.25]);
  s.paint('ffcf7a', 'glow'); for (let z = -3.3; z < 13; z += 6.25) s.box([19.5, 3.7, z], [0.3, 0.4, 0.3]);
  s.paint('3f6f78', 'paint').box([-14, 4.1, -10.8], [4.6, 0.8, 0.14]); s.paint('efc04f', 'paint').box([-14, 4.1, -10.72], [3.6, 0.1, 0.06]).box([-14, 4.32, -10.72], [2.2, 0.1, 0.06]).box([-14, 3.88, -10.72], [2.8, 0.1, 0.06]);
});
const trimYard = sculpt(33, s => {
  s.paint('5d676b', 'steel'); const X = (x0, x1, y0, y1, z) => s.beam([x0, y0, z], [x1, y1, z], 0.05).beam([x0, y1, z], [x1, y0, z], 0.05); X(-23.4, -8.2, 0.1, 4, -23.6); X(8, 23.4, 0.1, 4, -23.6); X(-8, 8, 0.1, 4, -23.6); X(-23.4, -8.2, 4.6, 8.5, -20.2);
  for (let z = -22; z > -24; z -= 1.9) s.box([0, 3.95, z], [47, 0.26, 0.16]); for (let x = -22; x <= 22; x += 4) s.box([x, 3.95, -18.2], [0.16, 0.26, 11]);
  for (let i = 0; i < 7; i++) s.box([-18.5, 4.15, 5.2 + i * 1.8], [12.8, 0.12, 0.2]); // workshop roof ribs
  s.beam([-24.3, 0, 17.1], [-24.3, 4.4, 17.1], 0.09, 6).beam([-18.4, 4.3, 17.1], [-24.3, 4.3, 17.1], 0.09, 6);
  s.paint('8a6240', 'wood').box([-20.5, 1.06, 10], [3.4, 0.12, 2.3]); s.paint('c0392f', 'paint').box([-21.5, 1.3, 9.6], [0.8, 0.4, 0.4]).box([-24.2, 1, 13], [0.5, 2, 1.4]).box([-24.2, 0.9, 10.5], [0.5, 1.8, 1]); s.paint('ced4d6', 'steel'); for (let i = 0; i < 6; i++) s.box([-24.42, 2.2 + (i % 2) * 0.25, 5.5 + i * 0.45], [0.06, 0.6, 0.12], [0.2 * (i % 3 - 1), 0, 0]);
  s.paint('2a2d30', 'canvas'); for (const [a, b] of [[[-9.5, 6.6, -8], [-16, 4.3, 4]], [[25, 12, 0], [24, 9.2, -12]], [[-8, 8.9, -13], [7.5, 4.6, -12]]]) s.tube([0, 1, 2, 3, 4, 5].map(k => a.map((v, i) => v + (b[i] - v) * k / 5 - (i === 1 ? Math.sin(k / 5 * Math.PI) * 1.1 : 0))), 0.035, 3);
  s.paint('ffcf5a', 'glow'); for (let i = 0; i < 6; i++) s.box([-22 + i * 9, 4.0, -17.8], [0.5, 0.1, 0.2]);
  s.paint('d9a531', 'paint'); for (const [x, z] of [[-22, -2.7], [22, -2.7]]) for (let i = 0; i < 5; i++) s.box([x - 1.4 + i * 0.7, 0.05, z + 0.6], [0.34, 0.03, 1.1], [0, 0.6, 0]);
});
const flames = [[0, 0, 1], [-1.4, 1.1, 0.7], [1.5, 0.9, 0.8], [0.9, -1.5, 0.65], [-1.2, -1.3, 0.75], [0.1, 1.8, 0.5], [-1.9, -0.1, 0.55], [1.9, -0.4, 0.5]];
export const MODELS = {
  // Signs of danger.
  ring_meteor: K.mark(4.5, 'ff3b1f', 'ff9a3c'), ring_bolt: K.mark(4, 'fff27a', 'ffffff'), ring_rubble: K.mark(3.2, 'ff8c2a', 'ffd08a'), ring_fissure: K.mark(3, 'ff4fa0', 'ffc0dd'), ring_drip: K.mark(2.4, 'a8ff3a', 'e3ffb0'),
  meteor: [...sculpt(40, s => { s.paint('3a2a26', 'stone').lump([0, 0, 0], [2.7, 2.4, 2.6], 0.2, 8, 5); K.flameParts(s, [[0, 0.3, 1.5], [0.5, -0.2, 1.1], [-0.5, 0, 1.2]]); }), blob([0.5, 0.4, 0.3], [1.7, 1.6, 1.7], 'ff7a2a', GLOW), blob([-0.5, -0.3, -0.4], [1.5, 1.4, 1.5], 'ffc04a', GLOW)],
  tide: [-15, 15].flatMap(x => [-15, 15].map(z => part('plate', [x, 0, z], [30, 0.1, 30], '3d8fae', M('water')))),
  funnel_low: K.twister(9, 0, 0.62, ['8a7a66', '9d8d78', '6b5e4a']), funnel_high: K.twister(11, 0.5, 1, ['a39a8c', '8b857b', 'bdb4a8']),
  ember: sculpt(41, s => { s.paint('2b2220', 'stone'); for (const [x, z, k] of flames) s.lump([x, 0.05, z], [k * 1.7, 0.24, k * 1.5], 0.25, 5, 2); s.paint('ff7a22', 'glow'); for (const [x, z, k] of flames) for (let i = 0; i < 1; i++) s.box([x + Math.sin(i * 2) * k * 0.5, 0.15, z + Math.cos(i * 2) * k * 0.5], [k * 0.45, 0.1, k * 0.12], [0, i + x, 0]); s.paint('4b4744', 'canvas'); for (const [x, z, k] of flames) s.lump([x * 0.8, 0.6 + k, z * 0.8], [k, k * 0.8, k], 0.25, 5, 2); }, 20),
  flame: sculpt(42, s => { s.paint('2b1a14', 'stone').lump([0, 0, 0], [5, 0.2, 5], 0.12, 11, 2); K.flameParts(s, flames.map(([x, z, k]) => [x, z, k * 1.5]), 'ff5a1a', 'ffd34a'); }),
  ash: sculpt(43, s => { s.paint('3b3836', 'stone').lump([0, 0, 0], [5, 0.14, 5], 0.14, 11, 2); s.paint('5f5a55', 'stone'); for (const [x, z, k] of flames) s.lump([x, 0.06, z], [k * 1.2, 0.2, k], 0.3, 5, 2); }, 20),
  // Breakaway pieces, sized to PIECES.
  plank: sculpt(44, s => { for (let i = 0; i < 8; i++) s.paint(i % 3 ? '8a6240' : '74512f', 'wood').box([-1.7 + i * 0.486, 0.18, s.r(-0.04, 0.04)], [0.45, 0.13, 1.94], [0, s.r(-0.03, 0.03), 0]); s.paint('5a3f2a', 'wood').box([0, 0.06, 0.75], [3.9, 0.12, 0.16]).box([0, 0.06, -0.75], [3.9, 0.12, 0.16]); }),
  awning: sculpt(45, s => { for (let i = 0; i < 8; i++) { const z = -2.3 + i * 0.575; s.paint(i % 2 ? 'efe3cb' : 'c8503c', 'canvas').sheet([[-1.1, 0.28], [0, 0.23], [1, 0.12], [1.1, 0]].map(([x, y]) => [[-x, y, z], [-x, y, z + 0.575]])); } s.paint('55402e', 'wood').box([1.04, 0.24, 0], [0.12, 0.1, 4.6]); }),
  chimney: sculpt(46, s => { s.paint('a55d45', 'brick').box([0, 1.25, 0], [1.16, 2.5, 1.16]); s.paint('7d4030', 'brick').box([0, 0.12, 0], [1.4, 0.24, 1.4]).box([0, 2.38, 0], [1.4, 0.16, 1.4]).box([0, 2.55, 0], [1.26, 0.16, 1.26]); s.lathe([0, 2.6, 0], 9, [[0, 0.3], [0.3, 0.24], [0.4, 0.3], [0.4, 0.2], [0.2, 0]], 'b9694c', 'brick'); }),
  tank: sculpt(47, s => { s.lathe([0, 0, 0], 16, [[0.75, 1.2], [0.8, 1.26], [1.3, 1.24], [1.32, 1.3], [1.4, 1.3], [1.42, 1.24], [2.1, 1.24], [2.12, 1.3], [2.2, 1.3], [2.22, 1.24], [2.6, 1.24], [2.66, 1.3], [2.94, 0.3], [3, 0]], '8d7355', 'wood'); s.paint('4b5256', 'steel'); for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) s.box([x, 0.4, z], [0.16, 0.8, 0.16]); s.box([0, 0.7, 0], [1.9, 0.12, 1.9]).beam([-0.8, 0.1, 0.8], [0.8, 0.65, 0.8], 0.04).beam([-0.8, 0.1, -0.8], [0.8, 0.65, -0.8], 0.04); }),
  crate: sculpt(48, s => { s.paint('a37a4c', 'wood').box([0, 0.8, 0], [1.46, 1.46, 1.46]); s.paint('6d4d2e', 'wood'); for (const y of [0.09, 1.51]) for (const k of [-0.74, 0.74]) s.box([0, y, k], [1.6, 0.18, 0.12]).box([k, y, 0], [0.12, 0.18, 1.6]); for (const x of [-0.72, 0.72]) for (const z of [-0.72, 0.72]) s.box([x, 0.8, z], [0.16, 1.4, 0.16]); for (const k of [-0.75, 0.75]) s.box([0, 0.8, k], [1.75, 0.14, 0.06], [0, 0, 0.78]).box([k, 0.8, 0], [0.06, 0.14, 1.75], [0.78, 0, 0]); }),
  pillar: sculpt(49, s => s.lathe([0, 0, 0], 14, [[0, 0.55], [0.22, 0.55], [0.26, 0.46], [0.36, 0.5], [0.44, 0.4], [1.9, 0.38], [3, 0.35], [3.06, 0.42], [3.14, 0.42], [3.3, 0.5]], 'cdb588', 'stone').paint('a08357', 'stone').box([0, 3.45, 0], [1.1, 0.3, 1.1])),
  lintel: sculpt(50, s => { s.paint('bfa477', 'stone'); for (let i = 0; i < 3; i++) s.box([-1.66 + i * 1.66, 0.28, 0], [1.62, 0.54, 1.36], [0, 0, s.r(-0.01, 0.01)]); s.paint('8d6d49', 'stone').box([0, 0.57, 0], [5, 0.06, 1.4]); for (let i = 0; i < 7; i++) s.box([-2.1 + i * 0.7, 0.28, 0], [0.24, 0.24, 1.4], [0, 0, 0.78]); }),
  boulder: sculpt(51, s => { s.paint('9b8560', 'stone').lump([0, 1, 0], [2.2, 2, 2.1], 0.12, 9, 5); s.paint('7b8a4e', 'leaf').lump([0.1, 1.86, 0], [1.3, 0.4, 1.2], 0.14, 8, 2); }),
  plate: sculpt(52, s => { s.paint('cf9a2f', 'paint').box([0, 0.15, 0], [3.9, 0.22, 2.9]); s.paint('3b3a36', 'steel'); for (let i = 0; i < 5; i++) s.box([-1.5 + i * 0.75, 0.27, 0], [0.26, 0.03, 2.8], [0, 0.35, 0]); s.paint('9aa3a6', 'steel'); for (const x of [-1.8, 1.8]) for (const z of [-1.3, 0, 1.3]) s.box([x, 0.29, z], [0.13, 0.06, 0.13]); }),
  hopper: sculpt(53, s => { s.paint('b0603a', 'paint').loft([[0.35, 0.6], [1.3, 1.32], [2.3, 1.36]].map(([y, r]) => [[-r, y, -r], [r, y, -r], [r, y, r], [-r, y, r]])); s.paint('5d3a28', 'steel').box([0, 2.4, 0], [2.8, 0.24, 2.8]).box([0, 1.32, 0], [2.74, 0.12, 2.74]); for (const x of [-1.1, 1.1]) for (const z of [-1.1, 1.1]) s.box([x, 0.7, z], [0.18, 1.4, 0.18]); s.paint('5a4c3e', 'stone').lump([0, 2.42, 0], [2.3, 0.34, 2.3], 0.1, 9, 2); }),
  barrels: sculpt(54, s => { for (const [x, z, c] of [[-0.45, -0.4, 'a9583a'], [0.45, -0.35, '2f7f86'], [0, 0.45, 'cf9a2f']]) s.lathe([x, 0, z], 12, [[0, 0.4], [0.04, 0.42], [0.08, 0.39], [0.4, 0.39], [0.43, 0.42], [0.47, 0.39], [0.8, 0.39], [0.83, 0.42], [0.87, 0.39], [1.18, 0.39], [1.22, 0.42], [1.24, 0.36], [1.18, 0.34], [1.18, 0]], c, 'paint'); }),
  // Buildings, and the modules laid along them.
  ...Object.fromEntries(Object.entries(HOUSES).map(([id, h], i) => [id, K.house(60 + i, h)])), trim_market: trimMarket, trim_yard: trimYard, spire: K.spire, clock: K.clockFace,
  window_arch: K.archWindow, window_plain: K.windowUnit(62, '4f7a80'), window_box: K.windowUnit(63, '7f8f5a', true), cornice: K.cornice('cfc2a6', '9c8f78'), coping_a: K.coping(64, ['b99b69', 'a68858', 'c7ad7d']), coping_b: K.coping(65, ['a68858', 'c7ad7d', '93784e']), coping_wall_a: K.coping(64, ['b99b69', 'a68858', 'c7ad7d'], true), coping_wall_b: K.coping(65, ['a68858', 'c7ad7d', '93784e'], true),
  girder: K.girder, sheet_rust: K.corrugated('b0603a'), sheet_teal: K.corrugated('35868d'), sheet_mustard: K.corrugated('d6a23a'), sheet_navy: K.corrugated('435c7c'), container_door: K.containerDoor,
  step_4: K.step(4, 'b3a78f', 'stone'), step_3: K.step(3, 'b3a78f', 'stone'), cleat: K.cleat(2.4, '9a7048', 'wood'), tread: K.cleat(2.4, '9aa3a6', 'steel'), mouth: K.tunnelMouth(4.4, 66), ivy: K.ivy(68),
  cobbles: K.paving(70, 5, 5, [['a3957c', 'stone'], ['8f836d', 'stone'], ['b3a68c', 'stone']]), slabs: K.paving(71, 5, 4, [['b7a37a', 'stone'], ['a39069', 'stone']], { gap: 0.09, high: 0.06, rough: 0.25, missing: 0.1 }), concrete: K.paving(72, 5, 2, [['8b8981', 'concrete'], ['7d7b74', 'concrete']], { gap: 0.07, high: 0.05, rough: 0.12 }),
  // Lights: prefabs, so they may flicker.
  lamp: K.lampPost, belfry: raise(K.bell, 12.7), brazier: alive(brazier), brazier_top: brazier, floodlight: K.floodlight, campfire: alive(K.campfire), siren: alive(K.sirenTower),
  // Things.
  fountain: K.fountain, stall: K.stall(80, 'c8503c'), fishes: K.fishes(82), bunting: K.bunting(83, 12, 0.5), nets: K.nets(84), boat: K.boat(85), hawk: K.hawk, column: K.column(86, 2.3), menhir: K.standing(87),
  crane: K.crane, wreck: K.wreck, tyres: K.tyres, spool: K.spool, pipes: K.pipes, scrap: K.scrap(88), puddle: K.puddle(89), fence: K.fence, bench: K.benchSeat, signpost: K.signpost,
  rope: sculpt(91, s => s.paint('c9b68c', 'canvas').tube([0, 1, 2, 3, 4].map(k => [0, 1.2 - Math.sin(k / 4 * Math.PI) * 0.5, k * 1.5]), 0.04, 4)),
  post: sculpt(90, s => s.lathe([0, 0, 0], 9, [[-1.5, 0.22], [1.3, 0.2], [1.36, 0.24], [1.5, 0.24], [1.62, 0]], '5a4431', 'wood').lathe([0, 0.95, 0], 9, [[0, 0.24], [0.08, 0.27], [0.24, 0.27], [0.32, 0.24]], 'c9b68c', 'canvas')),
  // Nature.
  palm: K.palm(100), olive: K.tree(101, ['5f7f48', '75935a', '4f6f40']), cypress: K.cypress(102), shrub: K.shrub(103, ['4f7a40', '66904a']), shrub_bloom: K.shrub(104, ['4a7540', '5f8a4a'], 'd9587a'), fern: K.fern(105),
  grass: K.tussock(106, ['7fa04f', '94b05a']), grass_dry: K.tussock(107, ['b5a862', '9d9a55'], 0.36), flowers: K.flowers(108, ['f1d458', 'e8e4f0', 'c96fa8']), rock_a: K.rock(109, '8f8572', '776d5d'), rock_b: K.rock(110, '9a8d76', '857965', '6f8a4a'), pebble: sculpt(111, s => s.paint('9a917f', 'stone').lump([0, 0.08, 0], [0.5, 0.26, 0.4], 0.15, 6, 3)),
  island_a: K.island(118), island_b: K.island(119), driftwood: K.driftwood(112), seaweed: K.seaweed(113), stack_a: K.stack(114, 4, '8a7a68', '7d9655'), stack_b: K.stack(115, 5, '94836c', '71894c'),
  ...Object.fromEntries(ISLES.map((s, i) => [`foam_${'abc'[i]}`, K.foam(120 + i, a => (outline(s.x, a) + 2.2) / square4(a))])), foam_l: K.foam(123, () => 14 + (LOOKOUT - SEA) / 1.1),
};

// ---- Sounds: [start, length, from Hz, to Hz, volume, noise share] --------------
const RATE = 8000;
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
  const finish = (metallic, roughness, pattern) => ({ metallic, roughness, ...(pattern && { pattern }) });
  out('materials.json', { steel: finish(0.78, 0.36, 'steel'), iron: finish(0.74, 0.42), brass: finish(0.7, 0.3), paint: finish(0.2, 0.58), wood: finish(0, 0.72, 'timber'), plank: finish(0, 0.8, 'wood'), stone: finish(0, 0.87, 'stone'), concrete: finish(0, 0.94, 'plaster'), plaster: finish(0, 0.94, 'plaster'), brick: finish(0, 0.92, 'masonry'), slate: finish(0.06, 0.62, 'shingles'),
    canvas: finish(0, 0.9, 'canvas'), leaf: finish(0, 0.78, 'foliage'), grass: finish(0, 0.9, 'grass'), quartz: finish(0.2, 0.2), water: finish(0.3, 0.15, 'water'), fire: finish(0, 1, 'flame') });
  out('player.json', { max_hp: 100, regen_delay: 5, regen_per_second: 3 });
  const sounds = {
    siren: clip([[0, 1, 280, 620, 0.35], [0, 1, 283, 627, 0.25], [0.9, 1.1, 620, 260, 0.45], [0.9, 1.1, 627, 263, 0.3]]),
    boom: clip([[0, 0.9, 90, 30, 0.7], [0, 0.9, 700, 100, 0.8, 1]]), thunder: clip([[0, 0.12, 3000, 1500, 0.9, 1], [0.05, 1.1, 400, 60, 0.9, 1], [0.05, 1, 60, 35, 0.4]]),
    crack: clip([[0, 0.1, 1200, 200, 0.7, 0.7], [0.12, 0.4, 500, 80, 0.8, 1]]), splash: clip([[0, 0.5, 1400, 500, 0.5, 1], [0, 0.2, 500, 180, 0.3]]),
    roar: clip([[0, 1.4, 260, 260, 0.55, 1], [0, 1.4, 55, 55, 0.12]], true),
    win: clip([[0, 0.3, 523, 523, 0.3], [0.13, 0.3, 659, 659, 0.3], [0.26, 0.5, 784, 784, 0.35]]), lose: clip([[0, 0.5, 330, 300, 0.35], [0.3, 0.7, 247, 180, 0.35]]), tick: clip([[0, 0.12, 880, 880, 0.3]]),
  };
  for (const [id, wav] of Object.entries(sounds)) out(`audio/${id}.wav`, wav);
  const files = ['materials.json', 'player.json', 'data/isles.json', ...Object.keys(MODELS).map(m => `models/${m}.json`), ...Object.keys(sounds).map(s => `audio/${s}.wav`), 'scripts/server/rounds.luau', 'scripts/client/screen.luau'];
  writeFileSync(new URL('world.json', root), JSON.stringify({ name: 'Siren Isles', engine_version: 1, entry_map: 'isles', max_players: 16, files }, null, 2) + '\n');
};
if (process.argv[1] === fileURLToPath(import.meta.url)) build();
