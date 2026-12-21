import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HZ, Game, careful, gridOf } from './game.mjs';

test('rounds loop, records save, a death waits on the Lookout, and an empty world resets', () => {
  const g = new Game(2, { luckSeed: 42 }), isles = [], [a, b] = g.players;
  for (let r = 0; r < 8; r++) { g.until('scout'); isles.push(a.view.isle); if (r === 0) { g.until('live'); b.hp = 0; g.hooks.fire('Death', g.api(b), ''); for (let i = 0; i < 3 * HZ; i++) g.step(); assert.ok(Math.hypot(b.x, b.z) < 28 && b.hp === 100); assert.equal(b.view.inside, false); assert.equal(b.store.streak ?? 0, 0); if (b.view.phase === 'live') { b.client.frame(0.05); assert.ok(b.client.texts().some(t => /Watch from the Lookout/.test(t))); } } g.until('lobby'); }
  for (let i = 1; i < isles.length; i++) assert.notEqual(isles[i], isles[i - 1], 'a new isle each time'); assert.equal(new Set(isles).size, 3);
  const late = g.join('Late', true, { survived: 4, streak: 2, best: 3 }); g.until('live'); assert.equal(late.view.survived, '4'); assert.equal(late.view.best, '3');
  const last = g.join('Later'); for (let i = 0; i < 30; i++) g.step(); assert.equal(last.view.inside, false, 'joining mid-round waits');
  for (const p of g.players) g.hooks.fire('Leave', p.id, p.name); g.players = []; g.step(); assert.equal(g.entities.size, 0);
  const next = g.join('New'); next.id = 9; g.hooks.fire('Join', g.api(next), ''); g.until('scout'); assert.equal(next.view.round, 1);
});

test('the sea hurts swimmers in a round, and a survivor\'s streak grows', () => {
  const g = new Game(1, { only: ['starfall'] }); g.until('live'); const p = g.players[0], isle = gridOf(p).isle; p.x = isle.x; p.z = isle.z - 40; p.y = -3; const hp = p.hp; for (let i = 0; i < HZ; i++) g.step(); assert.ok(p.hp < hp - 10 && p.hp > 50, `${p.hp}`);
  g.until('lobby'); const q = new Game(1, { only: ['rain'], luckSeed: 3 }), bot = careful(q); let streak = 0;
  for (let r = 0; r < 3; r++) { q.until('results', bot); streak = q.players[0].view.inside ? streak + 1 : 0; q.until('lobby', bot); for (let i = 0; i < 20; i++) q.step(); assert.equal(q.players[0].store.streak ?? 0, streak); }
});
