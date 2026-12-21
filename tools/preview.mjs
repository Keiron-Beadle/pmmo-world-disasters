// Run with: node tools/preview.mjs [out.png] [top | x,y,z,tx,ty,tz]
// A small software renderer, to look at the map without the game. It ignores
// materials, fog and textures, so it shows layout and colour, not the final look.
import { writeFileSync } from 'node:fs';
import * as zlib from 'node:zlib';
import { MAP, MODELS, DATA, SEA, ground } from './build.mjs';

const [, , file = 'preview.png', view = 'top'] = process.argv;
const W = 1200, H = view === 'top' ? 1200 : 700, S = 2; // drawn at twice the size, then averaged
const w = W * S, h = H * S, depth = new Float32Array(w * h).fill(Infinity), pix = new Uint8Array(w * h * 3).fill(150);
const eye = view === 'top' ? null : view.split(',').map(Number);
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const fwd = eye && unit(sub(eye.slice(3), eye.slice(0, 3))), right = eye && unit(cross(fwd, [0, 1, 0])), up = eye && cross(right, fwd), sun = unit([-0.45, 0.8, 0.4]);
function project(p) {
  if (!eye) return [(p[0] + 150) / 300 * w, (p[2] + 150) / 300 * h, 200 - p[1]];
  const d = sub(p, eye.slice(0, 3)), z = dot(d, fwd); return z < 0.3 ? null : [w / 2 + dot(d, right) / z * w * 0.7, h / 2 - dot(d, up) / z * w * 0.7, z];
}
function triangle(a, b, c, color, glow) {
  const p = [a, b, c].map(project); if (p.some(v => !v)) return;
  const n = unit(cross(sub(b, a), sub(c, a))), light = glow ? 1.1 : 0.55 + 0.5 * Math.abs(dot(n, sun)), rgb = [0, 2, 4].map(i => Math.min(255, parseInt(color.slice(i, i + 2), 16) * light));
  const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = p, area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(area) < 1e-6) return;
  for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= Math.min(h - 1, Math.max(ay, by, cy)); y++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); x <= Math.min(w - 1, Math.max(ax, bx, cx)); x++) {
    const v = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area, u = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area; if (v < 0 || u < 0 || u + v > 1) continue;
    const z = eye ? 1 / ((1 - u - v) / az + v / bz + u / cz) : az + v * (bz - az) + u * (cz - az), at = y * w + x; if (z < depth[at]) { depth[at] = z; pix.set(rgb, at * 3); }
  }
}
// Rings of points from bottom to top make every shape here.
const rings = (n, list) => { const t = []; for (let k = 0; k + 1 < list.length; k++) for (let i = 0; i < n; i++) { const at = ([y, r], j) => [Math.sin(j * 2 * Math.PI / n + Math.PI / n) * r, y, Math.cos(j * 2 * Math.PI / n + Math.PI / n) * r]; const [a, b, c, d] = [at(list[k], i), at(list[k], i + 1), at(list[k + 1], i + 1), at(list[k + 1], i)]; t.push([a, b, c], [a, c, d]); } return t; };
const Q = Math.SQRT1_2, SHAPE = { cube: rings(4, [[-0.5, 0], [-0.5, Q], [0.5, Q], [0.5, 0]]), taper: rings(4, [[-0.5, 0], [-0.5, Q], [0.5, Q * 0.6], [0.5, 0]]), pole: rings(12, [[-0.5, 0], [-0.5, 0.5], [0.5, 0.5], [0.5, 0]]), cone: rings(12, [[-0.5, 0], [-0.5, 0.5], [0.5, 0]]), gem: rings(4, [[-0.5, 0], [0, 0.5], [0.5, 0]]), round: rings(12, [[-0.5, 0], [-0.35, 0.36], [0, 0.5], [0.35, 0.36], [0.5, 0]]) };
SHAPE.plate = SHAPE.cube;
function model(id, x, y, z, yaw = 0, scale = 1) {
  for (const p of MODELS[id]) for (const t of SHAPE[p.shape]) triangle(...t.map(v => {
    let q = v.map((c, i) => c * p.size[i]); const [rx, ry, rz] = p.rotation ?? [0, 0, 0], spin = (i, j, a) => { const c = Math.cos(a), s = Math.sin(a), o = [...q]; o[i] = q[i] * c - q[j] * s; o[j] = q[i] * s + q[j] * c; q = o; };
    spin(0, 1, rz); spin(1, 2, rx); spin(2, 0, ry); q = q.map((c, i) => (c + p.position[i]) * scale); spin(2, 0, yaw); return [q[0] + x, q[1] + y, q[2] + z];
  }), p.color, p.glow);
}
const inside = (p, x, z) => { const u = (x - p.center[0]) / p.size[0] * 2, v = (z - p.center[1]) / p.size[1] * 2; return p.ellipse ? u * u + v * v < 1 : Math.abs(u) < 1 && Math.abs(v) < 1; };
for (let x = -150; x < 150; x += 1.25) for (let z = -150; z < 150; z += 1.25) {
  const color = MAP.environment.patches.reduce((c, p) => inside(p, x + 0.6, z + 0.6) ? p.color : c, MAP.ground_color), at = (a, b) => [a, ground(a, b), b], [a, b, c, d] = [at(x, z), at(x + 1.25, z), at(x + 1.25, z + 1.25), at(x, z + 1.25)];
  triangle(a, b, c, color); triangle(a, c, d, color);
}
for (const m of MAP.terrain_meshes) for (const t of m.triangles) triangle(...t.map(i => m.vertices[i]), m.color);
for (const isle of DATA.isles) { for (const [id, x, y, z, yaw, s] of isle.props) model(id, x, y, z, yaw, s); for (const [id, x, y, z] of isle.pieces) model(id, x, y, z); }
model('siren', 0, LOOK(), -5); function LOOK() { return ground(0, -5); }
for (let x = -165; x <= 165; x += 30) for (let z = -165; z <= 165; z += 30) model('sea', x, SEA, z);
for (const a of (process.argv[4] ?? '').split(';').filter(Boolean)) { const [id, ...r] = a.split(','); model(id, ...r.map(Number)); } // extra models, for looking at effects

const out = Buffer.alloc(H * (W * 3 + 1)), chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]), o = Buffer.alloc(8 + b.length); o.writeUInt32BE(data.length); b.copy(o, 4); o.writeUInt32BE(crc(b), 4 + b.length); return o; };
function crc(b) { let c = -1; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; }
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 3; k++) { let v = 0; for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) v += pix[((y * S + i) * w + x * S + j) * 3 + k]; out[y * (W * 3 + 1) + 1 + x * 3 + k] = v / S / S; }
const head = Buffer.alloc(13); head.writeUInt32BE(W); head.writeUInt32BE(H, 4); head.set([8, 2, 0, 0, 0], 8);
writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(out)), chunk('IEND', Buffer.alloc(0))]));
