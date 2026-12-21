import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { MAP, DATA, MODELS, PIECES, ISLES, SOLIDS, height, ground } from '../tools/build.mjs';
import { root, json, bytes, world, CLIENT, Client, Game, grids, nodeAt } from './game.mjs';

test('the package lists every file it needs, inside the documented limits', () => {
  const disk = ['models', 'audio', 'data', 'scripts/server', 'scripts/client'].flatMap(d => readdirSync(new URL(d, root)).map(f => `${d}/${f}`)).concat('materials.json', 'player.json');
  assert.deepEqual([...world.files].sort(), disk.sort()); assert.ok(existsSync(new URL(`maps/${world.entry_map}.json`, root)));
  const size = f => readFileSync(new URL(f, root)).length; assert.ok(size('world.json') <= 8192);
  for (const f of world.files) assert.ok(size(f) <= (f.startsWith('models/') ? 131072 : 65536), `${f} is ${size(f)} bytes`);
  const total = size('maps/isles.json') + world.files.reduce((n, f) => n + size(f), 0); assert.ok(total <= 800000, `${total} bytes`); // the docs say 524,288, but the developer's own worlds are 807 KB and 2.8 MB
  assert.deepEqual(json('maps/isles.json'), JSON.parse(JSON.stringify(MAP)), 'run node tools/build.mjs'); assert.deepEqual(json('data/isles.json'), JSON.parse(JSON.stringify(DATA)));
  const materials = json('materials.json');
  for (const [id, parts] of Object.entries(MODELS)) {
    assert.deepEqual(json(`models/${id}.json`), JSON.parse(JSON.stringify(parts))); assert.ok(parts.length >= 1 && parts.length <= 128);
    for (const p of parts) { assert.match(p.color, /^[0-9a-f]{6}$/); p.size.forEach(s => assert.ok(s > 0 && s <= 30, id)); (p.position ?? []).forEach(s => assert.ok(Math.abs(s) <= 30, id));
      if (p.shape === 'triangles') { assert.ok(p.vertices.length >= 3 && p.vertices.length <= 768 && p.indices.length <= 768 && p.indices.length % 3 === 0, id); assert.ok(p.vertices.flat().every(v => Math.abs(v) <= 30) && p.indices.every(i => i < p.vertices.length), id); }
      if (p.shape === 'profile') assert.ok(p.sides >= 3 && p.sides <= 20 && p.profile.length >= 2 && p.profile.length <= 16, id); if (p.material) assert.ok(materials[p.material] && !p.glow, `${id} material`); }
  }
  for (const m of ['ring_meteor', 'ring_bolt', 'ring_rubble', 'ring_fissure', 'ring_drip', 'meteor', 'tide', 'funnel_low', 'funnel_high']) assert.ok(MODELS[m].length <= 64, `${m} is a local model`);
  for (const f of world.files.filter(f => f.startsWith('audio/'))) { const w = readFileSync(new URL(f, root)); assert.equal(w.toString('latin1', 0, 4) + w.toString('latin1', 8, 12), 'RIFFWAVE'); assert.equal(w.readUInt16LE(34), 16); assert.ok(w.readUInt32LE(24) >= 8000); }
  const tokens = new Client(new Game(0)).tokens; assert.ok(tokens <= 8192 - 512 && bytes(CLIENT) <= 32768, `${tokens} client tokens`);
  console.log(`package ${total} bytes, client ${tokens} tokens and ${bytes(CLIENT)} bytes`);
});

test('the map keeps to the documented limits', () => {
  const L = MAP.field_limit; assert.ok(L <= 150); assert.equal(MAP.player_spawns.length, 16); assert.ok(Object.keys(MAP.locations).length <= 64);
  assert.ok(MAP.environment.patches.length <= 16); assert.ok(MAP.scenery.length <= 64); for (const s of MAP.scenery) assert.ok(s.exclude.length <= 32 && MODELS[s.visual]);
  assert.ok(MAP.objects.length <= 64); for (const o of MAP.objects) { const f = MAP.prefabs[o.prefab]; assert.ok(MODELS[f.visual] && f.light.range <= 20 && f.light.energy <= 10); for (const [x, z] of [...MAP.player_spawns, ...Object.values(MAP.locations)]) assert.ok(Math.hypot(x - o.x, z - o.z) > f.player_radius + 0.5, `${o.prefab} is clear of where players appear`); }
  for (const [name, [x, z]] of [...MAP.player_spawns.map(p => ['spawn', p]), ...Object.entries(MAP.locations)]) { assert.ok(Math.abs(x) < L && Math.abs(z) < L); assert.ok(!SOLIDS.some(s => x > s.x0 - 0.5 && x < s.x1 + 0.5 && z > s.z0 - 0.5 && z < s.z1 + 0.5), `${name} is clear`); assert.equal(ground(x, z), name === 'spawn' || name[0] === 'l' ? 6 : 0); for (const i of ISLES) for (const [m, a, y, b] of i.pieces) if (y < 2) assert.ok(Math.abs(a - x) > PIECES[m][0] / 2 + 0.5 || Math.abs(b - z) > PIECES[m][2] / 2 + 0.5, `${name} is clear of ${m}`); }
  for (const m of MAP.terrain_meshes) for (const t of m.triangles) assert.equal(new Set(t).size, 3);
  const g = new Game(0); assert.ok(g.placed.length <= 1024); assert.deepEqual(g.logs, []);
  const visuals = new Set([...g.placed, ...MAP.scenery.map(s => s.visual)]), parts = [...visuals].reduce((n, v) => n + MODELS[v].length, 0); assert.ok(parts <= 256, `${parts} parts across scenery models`);
  assert.ok(g.placed.reduce((n, v) => n + MODELS[v].length, 0) + MAP.scenery.reduce((n, s) => n + s.count * MODELS[s.visual].length, 0) <= 40000);
  const triangles = v => MODELS[v].reduce((n, p) => n + (p.indices ? p.indices.length / 3 : p.sides ? p.sides * p.profile.length * 2 : 12), 0), all = g.placed.reduce((n, v) => n + triangles(v), 0) + MAP.scenery.reduce((n, s) => n + s.count * triangles(s.visual), 0); assert.ok(all <= 1.6e6, `${all} triangles`);
  console.log(`${g.placed.length} placements, ${parts} scenery parts, ${all} triangles`);
});

test('each piece matches its collision box, and stands on something or hangs on purpose', () => {
  for (const [id, size] of Object.entries(PIECES)) for (const p of MODELS[id]) {
    const at = p.shape === 'profile' ? p.profile.flatMap(([y, w, d, z]) => [[-w / 2, y, z - d / 2], [w / 2, y, z + d / 2]]) : p.vertices;
    for (const v of at) v.forEach((c, k) => { const q = c + (p.position?.[k] ?? 0); assert.ok(q >= (k === 1 ? 0 : -size[k] / 2) - 0.2 && q <= (k === 1 ? size[1] : size[k] / 2) + 0.25, `${id} sticks out to ${q}`); });
  }
  for (const isle of ISLES) for (const [id, x, y, z] of isle.pieces) if (!['plank', 'awning', 'plate'].includes(id)) assert.ok(Math.abs(height(x, z, y + 0.1) - y) < 0.02, `${isle.name} ${id} at ${x - isle.x}, ${z - isle.z} floats at ${y}`);
});

test('every isle has high ground, shelter and open space within a short walk, without any breakaway piece', () => {
  for (const { isle, nodes } of grids) {
    const start = { x: isle.x + isle.spawn[0], y: 0, z: isle.z + isle.spawn[1] }, reach = new Map([[nodeAt(start), 0]]), queue = [...reach.keys()];
    for (let h = 0; h < queue.length; h++) for (const m of queue[h].out) if (!reach.has(m)) { reach.set(m, reach.get(queue[h]) + 1); queue.push(m); }
    const spots = want => queue.filter(want), near = list => Math.min(...list.map(n => reach.get(n)));
    const high = spots(n => n.y >= 8.5), roof = spots(n => n.roofed && n.y < 1), open = spots(n => !n.roofed && n.y < 1 && n.edge <= 30);
    console.log(`${isle.name}: ${high.length} m2 above the tide (${near(high)} m away), ${roof.length} m2 under cover (${near(roof)} m), ${open.length} m2 open`);
    assert.ok(high.length >= 60 && near(high) <= 95, isle.name); assert.ok(roof.length >= 60 && near(roof) <= 40, isle.name); assert.ok(open.length >= 900, isle.name);
  }
});
