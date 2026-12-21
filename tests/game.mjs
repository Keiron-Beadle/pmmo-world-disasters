// The mock engine, map and bots that the tests share. It runs the real server and client scripts in a mock of the engine, on the real map,
// with players who walk about. It checks the documented limits. It cannot prove the
// real engine agrees.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { run, toTable, fromTable, Table, pairs, ipairs, math } from './luau.mjs';
import { MAP, DATA, MODELS, PIECES, ISLES, SOLIDS, height, floors, ground } from '../tools/build.mjs';

export const root = new URL('../', import.meta.url), HZ = 60, ID = /^[A-Za-z0-9_-]{1,64}$/;
export const read = path => readFileSync(new URL(path, root), 'utf8'), json = path => JSON.parse(read(path)), bytes = s => Buffer.byteLength(s);
export const world = json('world.json'), SERVER = read('scripts/server/rounds.luau'), CLIENT = read('scripts/client/screen.luau');
export const DISASTERS = ['tide', 'starfall', 'storm', 'fire', 'tremor', 'twister', 'rain'];

// Repeatable luck, shared by the mock engine and the bots.
let seed = 1; const luck = () => (seed = seed * 48271 % 2147483647) / 2147483647;
const maths = { ...math, pi: Math.PI, sqrt: Math.sqrt, random: (a, b) => a === undefined ? luck() : b === undefined ? 1 + Math.floor(luck() * a) : (assert.ok(b >= a, `random(${a}, ${b})`), a + Math.floor(luck() * (b - a + 1))) };
const tables = { insert(t, at, v) { if (v === undefined) return t.set(t.length + 1, at); for (let i = t.length; i >= at; i--) t.set(i + 1, t.get(i)); t.set(at, v); }, remove(t, at = t.length) { const v = t.get(at), n = t.length; for (let i = at; i < n; i++) t.set(i, t.get(i + 1)); t.set(n, undefined); return v; }, clear(t) { t.map.clear(); }, clone: t => new Table(t.map) };
const finite = (...v) => v.forEach(x => assert.ok(Number.isFinite(x), `bad number ${x}`));
function fields(value, most, where) {
  assert.ok(Object.keys(value).length <= most, `${where} has too many fields`);
  for (const [k, v] of Object.entries(value)) {
    assert.match(k, ID); assert.ok(['boolean', 'number', 'string'].includes(typeof v), `${where}.${k} is ${typeof v}`);
    if (typeof v === 'string') assert.ok(bytes(v) <= 128, `${where}.${k} is too long`); if (typeof v === 'number') finite(v);
  }
}
function hooks() {
  const events = {};
  return { table: toTable({ Add(event, id, fn) { (events[event] ??= new Map()).set(id, fn); } }), fire(event, ...args) { let out; for (const fn of events[event]?.values() ?? []) { const r = fn(...args); if (r !== undefined) out = r; } return out; } };
}
const effect = o => { const f = fromTable(o); assert.match(f.color, /^[0-9a-f]{6}$/); finite(f.size, f.lifetime); return f; };

export class Client {
  constructor(game) {
    this.hooks = hooks(); this.view = toTable({ data: {}, width: 1280, height: 720, hud: { hp: 100, maxHp: 100 } }); this.models = []; this.sounds = []; this.widgets = []; this.effects = []; this.most = 0; this.receivers = {};
    const inbox = () => this.inbox.shift(), point = p => finite(...['x', 'y', 'z'].map(k => p.get(k))), clip = c => { assert.ok(world.files.includes(`audio/${c}.wav`), `clip ${c}`); this.sounds.push(c); };
    const add = (o, burst) => { this.effects.push({ burst, until: this.time + effect(o).lifetime }); };
    const widget = kind => (parent, props = new Table()) => { assert.ok(parent instanceof Table, `${kind} needs a parent`); this.widgets.push({ w: props, parent, kind }); return props; };
    const globals = {
      view: this.view, hook: this.hooks.table, math: toTable(maths), table: toTable(tables), ipairs, pairs,
      net: toTable({ receive: (n, fn) => { this.receivers[n] = fn; }, readUInt: inbox, readFloat: inbox }),
      camera: toTable({ shake: (a, t) => { finite(a, t); assert.ok(a >= 0); } }), audio: toTable({ play: clip, playAt: (c, p) => { clip(c); point(p); }, stop() {} }),
      ecs: toTable({ nearby: (p, r, names) => toTable([...game.entities.values()].filter(e => ipairs(names).every(([, n]) => e.data[n]) && Math.hypot(e.data.Position.x - p.get('x'), e.data.Position.z - p.get('z')) < r).map(e => ({ id: e.id, ...e.data }))) }),
      scene: toTable({ model: (id, m, ...v) => { finite(...v); assert.equal(v.length, 4); assert.ok(world.files.includes(`models/${m}.json`), `model ${m}`); assert.equal(typeof id, 'string'); this.models.push({ id, m, x: v[0], y: v[1], z: v[2] }); }, beam: (a, b, o) => { point(a); point(b); add(o); }, light: (p, o) => { point(p); add(o); }, trail: (id, p, o) => { point(p); effect(o); }, particles: (p, o) => { point(p); add(o, true); } }),
      ui: toTable({ hud: () => new Table(), px: n => (finite(n), n), percent: n => (finite(n), n), node: widget('node'), text: widget('text'), meter: widget('meter') }),
    };
    this.time = 0; this.tokens = run(CLIENT, globals, { client: true });
  }
  receive(name, values) { this.inbox = [...values]; this.receivers[name](0); assert.equal(this.inbox.length, 0, 'every value is read'); }
  frame(dt) {
    this.time += dt; this.models = []; this.effects = this.effects.filter(e => e.until > this.time);
    this.hooks.fire('Update', dt); this.hooks.fire('Render', dt); this.hooks.fire('Present');
    assert.ok(this.models.length <= 16, `${this.models.length} local models`); assert.equal(new Set(this.models.map(m => m.id)).size, this.models.length, 'model names are unique');
    this.most = Math.max(this.most, this.effects.filter(e => !e.burst).length); assert.ok(this.most <= 64, `${this.most} effects`); assert.ok(this.effects.filter(e => e.burst).length <= 12, 'too many bursts');
    for (const { w } of this.widgets) for (const k of ['text', 'color']) if (w.get(k) !== undefined) assert.equal(typeof w.get(k), 'string');
  }
  texts() { const shown = w => { for (let x = this.widgets.find(e => e.w === w); x; x = this.widgets.find(e => e.w === x.parent)) if (x.w.get('visible') === false) return false; return true; }; return this.widgets.filter(x => x.kind === 'text' && shown(x.w)).map(x => x.w.get('text')).filter(Boolean); }
}

export class Game {
  constructor(count, { only, isle, luckSeed = 7, client = true } = {}) {
    seed = luckSeed; for (let i = 0; i < 20; i++) luck(); // nearby seeds start out alike
    this.tick = 0; this.entities = new Map(); this.players = []; this.hooks = hooks(); this.placed = []; this.peak = 0; this.messages = 0; this.logs = [];
    const game = this;
    const value = v => { finite(v); this.message.values.push(v); };
    // Only `only` can be drawn, by leaving the others out of the bag.
    const source = only ? SERVER.replace('for _, d in ipairs(disasters) do table.insert(bag, math.random(1, #bag + 1), d) end', `for _, d in ipairs(disasters) do if ${only.map(o => `d.id == "${o}"`).join(' or ')} then table.insert(bag, d) end end`) : SERVER;
    if (only) assert.notEqual(source, SERVER);
    this.source = only?.length === 2 ? source.replace('round >= PAIRS_FROM and math.random() < 0.5 and 2 or 1', '2') : source;
    if (isle) { const pick = '(isleIndex + math.random(0, 1)) % #isles + 1'; assert.ok(this.source.includes(pick)); this.source = this.source.replace(pick, `${isle}`); }
    run(this.source, {
      HZ, world: toTable({ data: { isles: DATA }, log: m => this.logs.push(m) }), hook: this.hooks.table, math: toTable(maths), table: toTable(tables), ipairs, pairs,
      ecs: toTable({ find: id => this.entities.get(id), spawn: id => this.spawn(id), query: names => toTable([...this.entities.values()].filter(e => ipairs(names).every(([, n]) => e.data[n]))) }),
      landscape: toTable({ height: (x, z, y) => (finite(x, z), height(x, z, y)), place: (m, x, y, z, yaw = 0, s = 1) => { finite(x, y, z, yaw, s); assert.ok(world.files.includes(`models/${m}.json`), m); this.placed.push(m); } }),
      net: toTable({ start: name => { this.message = { name, values: [] }; }, writeUInt: (v, b) => { assert.ok(Number.isInteger(v) && v >= 0 && v < 2 ** b, `${v} in ${b} bits`); value(v); }, writeFloat: value, send: to => { this.messages++; for (const s of ipairs(to)) this.players.find(p => p.id === s[1].get('id')).client?.receive(this.message.name, this.message.values); } }),
    });
    this.hooks.fire('Start');
    for (let i = 0; i < count; i++) this.join(`Player ${i + 1}`, client && i < 2);
  }
  spawn(id) {
    assert.match(id, ID); assert.ok(!this.entities.has(id));
    const e = toTable({ id }); e.id = id; e.data = {};
    e.set('set', (_, name, v) => { const f = fromTable(v); fields(f, 12, name); if (name === 'Bounds') for (const s of Object.values(f)) assert.ok(s >= 0.01 && s <= 16); if (name === 'Model') assert.ok(MODELS[f.id], f.id); e.data[name] = f; });
    e.set('get', (_, name) => toTable(e.data[name])); e.set('has', (_, name) => name in e.data); e.set('remove', (_, name) => { delete e.data[name]; }); e.set('despawn', () => { this.entities.delete(id); });
    this.entities.set(id, e); this.peak = Math.max(this.peak, this.entities.size); assert.ok(this.entities.size <= 128, `${this.entities.size} entities`);
    return e;
  }
  join(name, client, store = {}) {
    const id = this.players.length + 1, [x, z] = MAP.player_spawns[id - 1];
    const p = { id, name, store, x, z, y: ground(x, z), hp: 100, vx: 0, vz: 0, vy: 0, pushes: 0, taken: 0, view: {}, timers: {}, speed: 1, client: client ? new Client(this) : undefined };
    this.players.push(p); this.hooks.fire('Join', this.api(p), ''); return p;
  }
  api(p) {
    return toTable({
      id: p.id, name: p.name, hp: p.hp, x: p.x, y: p.y + 0.9, z: p.z, read: (_, k) => p.store[k], save: (_, k, v) => { assert.ok(Number.isInteger(v)); p.store[k] = v; },
      timer: (_, id, s) => { assert.ok(s >= 0.05); p.timers[id] = this.tick + Math.ceil(s * HZ); return true; }, respawn: () => { const [x, z] = MAP.player_spawns[p.id - 1]; Object.assign(p, { x, z, y: ground(x, z), hp: 100, vx: 0, vz: 0, vy: 0 }); },
      damage: (_, n) => { assert.ok(Number.isInteger(n) && n >= 1 && n <= 255, `damage ${n}`); if (p.hp <= 0) return; p.taken += n; p.hp = Math.max(0, p.hp - n); if (!p.hp) this.hooks.fire('Death', this.api(p), ''); },
      push: (_, x, y, z) => { for (const v of [x, y, z]) assert.ok(Math.abs(v) <= 60, `push ${v}`); p.pushes++; Object.assign(p, { vx: x, vy: y, vz: z }); }, entity: () => toTable({ get: () => toTable({ x: p.vx, y: p.vy, z: p.vz }) }),
    });
  }
  // One tick. `think` returns where a player walks to, as {x, y, z}, or nothing.
  step(think) {
    this.tick++;
    for (const p of this.players) if (p.hp > 0) this.move(p, think?.(p));
    const snaps = this.players.map(p => toTable({ id: p.id, name: p.name, hp: p.hp, x: p.x, y: p.y + 0.9, z: p.z }));
    this.blocked = this.hooks.fire('Step', this.tick, toTable(snaps), new Table());
    this.players.forEach((p, i) => {
      const s = snaps[i], reset = s.get('reset'); p.speed = s.get('speed_scale') ?? 1; assert.ok(p.speed >= 0 && p.speed <= 4);
      if (this.tick % 3 === 0) { p.view = fromTable(s.get('view')) ?? {}; fields(p.view, 48, 'view'); } // a snapshot goes out every third tick
      if (reset) { const [x, z] = MAP.locations[reset]; Object.assign(p, { x, z, y: ground(x, z), hp: 100, vx: 0, vz: 0, vy: 0, resets: (p.resets ?? 0) + 1 }); }
      if (p.hp > 0 && p.regen && this.tick % 20 === 0) p.hp = Math.min(100, p.hp + 1);
      if (p.client && this.tick % 3 === 0) { p.client.view.set('data', toTable(p.view)); p.client.view.set('player', toTable({ x: p.x, y: p.y + 0.9, z: p.z, hp: p.hp })); p.client.frame(3 / HZ); }
    });
    for (const p of this.players) { for (const [id, at] of Object.entries(p.timers)) if (at <= this.tick) { delete p.timers[id]; this.hooks.fire('Timer', this.api(p), id); } if (this.tick % HZ === 0) this.hooks.fire('Tick', this.api(p), ''); }
  }
  move(p, to) {
    let vx = 0, vz = 0;
    if (to) { const dx = to.x - p.x, dz = to.z - p.z, far = Math.hypot(dx, dz); if (far > 0.001) { const v = Math.min(5.4 * p.speed, far * HZ); vx = dx / far * v; vz = dz / far * v; } }
    const drag = p.vy > 0 || p.air ? 0.995 : 0.85; p.vx *= drag; p.vz *= drag; // a push fades quickly on the ground
    p.x = Math.max(-149, Math.min(149, p.x + (vx + p.vx) / HZ)); p.z = Math.max(-149, Math.min(149, p.z + (vz + p.vz) / HZ));
    p.vy -= 24 / HZ; const floor = height(p.x, p.z, Math.max(p.y, to?.y ?? -9) + 0.7);
    p.y = Math.max(floor, p.y + p.vy / HZ); p.air = p.y > floor + 0.05; if (!p.air) p.vy = 0;
  }
  // Runs to a phase and returns the ticks it took.
  until(phase, think, most = 140 * HZ) { let n = 0; while (this.players[0].view.phase !== phase) { this.step(think); assert.ok(++n < most, `never reached ${phase}`); } return n; }
}

// ---- Bots: they walk a one metre grid of the real floors --------------------------------
export const grids = ISLES.map(isle => {
  const nodes = [], at = new Map(), R = 31;
  for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
    const x = isle.x + i, z = isle.z + j;
    // Keep a body's width away from walls.
    for (const y of floors(x, z)) if (y > -0.3 && [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].every(([a, b]) => !isle.solids.some(s => x + a > s.x0 && x + a < s.x1 && z + b > s.z0 && z + b < s.z1 && s.axis === 'x' && s.top[0] === s.top[1] && s.bottom[0] < y + 1.7 && s.top[0] > y + 1.15))) {
      const n = { x, y, z, i, j, out: [], column: (Math.round(i / 5) + 9) * 100 + Math.round(j / 5) + 9, seen: 0, from: undefined }; nodes.push(n); at.set(`${i},${j}`, [...(at.get(`${i},${j}`) ?? []), n]);
    }
  }
  for (const n of nodes) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const m of at.get(`${n.i + a},${n.j + b}`) ?? []) if (m.y - n.y <= 1.05 && n.y - m.y <= 4) n.out.push(m);
  for (const n of nodes) { const top = height(n.x, n.z, 100); n.roofed = top > n.y + 1.5; n.edge = Math.max(Math.abs(n.i), Math.abs(n.j)); }
  return { isle, nodes, at };
});
export const gridOf = p => grids.find(g => Math.abs(p.x - g.isle.x) < 45 && Math.abs(p.z - g.isle.z) < 45);
export function nodeAt(p) { const g = gridOf(p); let best, d = 1e9; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const n of g?.at.get(`${Math.round(p.x - g.isle.x) + a},${Math.round(p.z - g.isle.z) + b}`) ?? []) { const far = Math.hypot(n.x - p.x, n.z - p.z) + Math.abs(n.y - p.y) * 2; if (far < d) { d = far; best = n; } } return best; }
// The shortest walk to the first node that passes `want`, trying to stay out of `avoid`.
let walks = 0;
function walk(p, want, avoid = () => false) {
  const from = nodeAt(p); if (!from) return;
  const queue = [from], turn = ++walks; from.seen = turn; from.from = undefined;
  for (let h = 0; h < queue.length; h++) {
    const n = queue[h];
    if (want(n)) { let a = n; const path = []; while (a) { path.unshift(a); a = a.from; } if (path.length > 1) path.shift(); return path; }
    for (const m of n.out) if (m.seen !== turn && !avoid(m)) { m.seen = turn; m.from = n; queue.push(m); }
  }
}
// What a careful player does. It sees only what the game shows: markers, flames, the funnel.
export function careful(game) {
  const marks = p => (p.client ?? game.players[0].client).models.filter(m => m.m.startsWith('ring_')), RADIUS = { ring_meteor: 4.5, ring_bolt: 4, ring_rubble: 3.2, ring_fissure: 3, ring_drip: 2.4 };
  const good = { tide: n => n.y >= 8.5, storm: n => n.y < 1, tremor: n => n.y < 1 && !n.roofed, rain: n => n.roofed && n.y < 1, fire: () => true, starfall: () => true, twister: () => true };
  return p => {
    if (!p.view.inside || !['warn', 'live'].includes(p.view.phase)) return;
    if (game.tick % 9 === p.id % 9 || !p.path) {
      const v = p.view, now = DISASTERS.filter(d => v[d]), names = { 'KING TIDE': 'tide', STARFALL: 'starfall', 'SKY FORGE': 'storm', WILDFIRE: 'fire', TREMOR: 'tremor', 'THE REAPING WIND': 'twister', 'GREEN RAIN': 'rain' };
      const list = now.length ? now : [names[v.title], names[v.title2]].filter(Boolean), rings = marks(p);
      const hot = new Map(), g = gridOf(p); // burning or smouldering columns, and at what heights
      if (v.fire && g) for (const e of game.entities.values()) if (e.data.Fire && e.data.Model.id !== 'ash') { const at = e.data.Position, key = (Math.round((at.x - g.isle.x) / 5) + 9) * 100 + Math.round((at.z - g.isle.z) / 5) + 9; hot.set(key, [...(hot.get(key) ?? []), at.y]); }
      const flaming = n => hot.get(n.column)?.some(y => Math.abs(y - n.y) < 2.6) ?? false;
      const ringed = n => rings.some(r => Math.hypot(r.x - n.x, r.z - n.z) < RADIUS[r.m] + 0.7 && (r.m === 'ring_meteor' || Math.abs(r.y - n.y) < 3));
      const windy = n => v.tx !== undefined && Math.hypot(v.tx - n.x, v.tz - n.z) < 12;
      const safe = n => list.every(d => good[d](n)) && n.edge <= 30 && !ringed(n) && !flaming(n) && !windy(n);
      p.path = walk(p, safe, n => windy(n) && Math.hypot(v.tx - n.x, v.tz - n.z) < 7) ?? walk(p, n => !ringed(n) && !flaming(n) && list.every(d => good[d](n))) ?? walk(p, n => list.every(d => good[d](n)));
    }
    while (p.path?.length > 1 && Math.hypot(p.path[0].x - p.x, p.path[0].z - p.z) < 0.35 && Math.abs(p.path[0].y - p.y) < 0.7) p.path.shift();
    return p.path?.[0];
  };
}

// A full round of one disaster, alone and with sixteen, played well and played badly.
export function fullRounds(id) {
  const isles = new Set(); let kept = 0, total = 0, idle = 0, hurt = 0, solo = 0;
  for (const count of [1, 16]) for (let s = 1; s <= (count === 1 ? 9 : 3); s++) {
    const g = new Game(count, { only: [id], isle: s % 3 + 1, luckSeed: s * 977 + 5 }); g.until('scout'); const bot = careful(g);
    g.until('warn', bot); assert.equal(g.players[0].view.inside, true); assert.ok(gridOf(g.players[0]), 'on the isle'); isles.add(g.players[0].view.isle); assert.ok(g.players[0].client.texts().some(t => t === g.players[0].view.tip), 'the tip is on screen');
    assert.ok(g.players[0].client.sounds.includes('siren')); g.until('results', bot);
    assert.equal(g.blocked, true); const alive = g.players.filter(p => p.view.inside).length; kept += alive; total += count; if (count === 1) solo += alive;
    assert.ok([...g.entities.values()].every(e => e.data.Piece || e.data.Fire));
    const p = g.players[0]; assert.equal(p.view.title === 'YOU MADE IT', p.view.inside); p.client.frame(0.05);
    g.until('lobby', bot); assert.equal(g.entities.size, 0, 'the isle is cleared'); for (let i = 0; i < 90; i++) g.step(); assert.ok(g.players.every(q => Math.hypot(q.x, q.z) < 28 && q.hp > 0), 'everyone is back on the Lookout');
    for (const q of g.players) assert.equal(q.store.survived ?? 0, q.view.survived === '1' ? 1 : 0);
  }
  for (let s = 1; s <= 8; s++) { const g = new Game(1, { only: [id], isle: s % 3 + 1, luckSeed: s * 31 + 2, client: false }); g.until('results'); idle += g.players[0].view.inside ? 1 : 0; hurt += g.players[0].taken; }
  console.log(`${id}: careful players survive ${kept} of ${total} (alone ${solo} of 9), idle ones ${idle} of 8 (${Math.round(hurt / 8)} damage each)`);
  assert.equal(isles.size, 3, 'played on every isle');
  assert.ok(solo >= 6 && kept / total >= 0.6, `${id} can be survived by playing well`); assert.ok(idle <= 5 && hurt / 8 >= 40, `${id} punishes standing still`);
}

// One disaster with each of those after it in the list.
export function pairsOf(first) {
  const clash = [['tide', 'starfall'], ['tide', 'storm'], ['tide', 'tremor'], ['tide', 'fire'], ['tide', 'rain'], ['tide', 'twister'], ['tremor', 'rain']].map(p => p.join());
  for (const [i, a] of DISASTERS.entries()) if (a === first) for (const b of DISASTERS.slice(i + 1)) {
    const g = new Game(16, { only: [a, b], luckSeed: i * 7 + 3 }); g.until('live', careful(g)); g.step();
    const seen = DISASTERS.filter(d => g.players[0].view[d]); assert.equal(seen.length, clash.includes(`${a},${b}`) ? 1 : 2, `${a} and ${b}`);
    if (seen.length === 2) { g.until('results', careful(g)); console.log(`${a} + ${b}: ${g.players.filter(p => p.view.inside).length} of 16, peak ${g.peak} entities, ${g.players[0].client.most} effects`); }
  }
}
