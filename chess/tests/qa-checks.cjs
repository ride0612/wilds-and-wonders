'use strict';

const assert = require('node:assert/strict');
const C = globalThis.Folio;
const pieces = p => p.board.concat(p.bench).filter(Boolean);
const copies = u => 3 ** (u.star - 1);
const count = xs => xs.filter(Boolean).length;
const natural = n => Number.isSafeInteger(n) && n >= 0;
const cell = n => natural(n) && n < 56;
const nonnegative = n => Number.isFinite(n) && n >= 0;

// Count only live seats. A knocked-out board remains visible on the results screen.
function supply(g) {
  const result = {...g.pool};
  for (const id of C.ids) assert(natural(result[id]), 'negative stock ' + id);
  for (const p of g.players) if (p.hp > 0) {
    for (const u of pieces(p)) result[u.id] += copies(u);
    for (const id of p.shop) if (id) result[id]++;
  }
  if (g.phase === 'draft') for (const card of g.choices) result[card.id]++;
  return result;
}

function components(p) {
  return p.bag.concat(pieces(p).flatMap(u => u.items)).flatMap(id =>
    C.items[id].parts.length ? C.items[id].parts : [id]).sort();
}

function bonds(p) {
  const ids = new Set(p.board.filter(Boolean).map(u => u.id));
  const expected = {};
  for (const id of ids) for (const trait of C.heroes[id].traits) {
    expected[trait] = (expected[trait] || 0) + 1;
  }
  for (const b of C.bonds(p.board)) {
    assert.equal(b.count, expected[b.id], 'bond ' + b.id);
    assert.equal(b.tier, C.traits[b.id].tiers.filter(n => b.count >= n).length);
    delete expected[b.id];
  }
  assert.deepEqual(expected, {});
}

function table(g, stock) {
  assert.equal(g.players.length, 8);
  const seen = new Set(), ranks = new Set();
  for (const [i, p] of g.players.entries()) {
    assert.equal(p.id, i);
    assert(natural(p.gold) && natural(p.hp) && natural(p.xp));
    assert.equal(p.board.length, 28);
    assert.equal(p.bench.length, 9);
    assert.equal(p.shop.length, 5);
    assert(count(p.board) <= p.level);
    assert.equal(new Set(p.augments).size, p.augments.length);
    if (p.rank != null) {
      assert(natural(p.rank) && p.rank >= 1 && p.rank <= 8 && !ranks.has(p.rank));
      ranks.add(p.rank);
    }
    if (!p.hp) assert(p.rank != null);
    for (const u of p.board.concat(p.bench)) if (u !== null) {
      assert(C.heroes[u.id] && [1,2,3].includes(u.star));
      assert(u.uid && !seen.has(u.uid), 'duplicate uid ' + u.uid);
      seen.add(u.uid);
      assert(u.items.length <= 3 && u.items.every(id => C.items[id]));
      assert(u.items.filter(id => C.parts.includes(id)).length <= 1);
    }
    bonds(p);
  }
  assert.equal(g.rank, g.players[0].rank);
  if (g.rank === 1) assert.equal(ranks.size, 8);
  if (g.rank > 1) assert.equal(g.players[0].hp, 0);
  assert.deepEqual(supply(g), stock, 'shared pool changed');
}

// Consume the recorded timeline as an independent UI client, after loading
// JSON. Tie it to the actual opponent and both board orientations.
function replay(g) {
  const r = g.replay, sides = [g.players[0], C.foe(g)];
  assert.equal(sides[1].id, g.opponent);
  assert(nonnegative(r.time) && r.time > 0 && r.time <= 60);
  const live = sides.map(p => count(p.board));
  const actors = new Map();
  assert.equal(r.fighters.length, live[0] + live[1]);
  for (const f of r.fighters) {
    assert(cell(f.cell) && !actors.has(f.uid));
    const u = sides[f.side].board[f.side ? 27 - f.cell : f.cell - 28];
    assert.equal(u.uid, f.uid);
    assert.equal(u.id, f.id);
    assert.equal(u.star, f.star);
    assert.deepEqual(u.items, f.items);
    assert.equal(f.maxHp, C.stats(u, sides[f.side]).hp);
    assert.equal(f.hp, f.maxHp);
    assert([f.mana, f.maxMana, f.shield].every(nonnegative));
    actors.set(f.uid, {...f, damage: 0, taken: 0, dead: false});
  }
  let last = 0, states = 0;
  for (const e of r.events) {
    assert(e.t >= last && e.t <= r.time && nonnegative(e.t), 'event timestamp');
    last = e.t;
    if (e.type === 'overtime') continue;
    const f = actors.get(e.uid);
    assert(f, 'unknown event actor ' + e.uid);
    if (e.type === 'move') {
      assert.equal(e.from, f.cell);
      assert(cell(e.to) && nonnegative(e.duration));
      f.cell = e.to;
    } else if (e.type === 'attack' || e.type === 'cast') {
      assert(actors.has(e.target) && nonnegative(e.duration));
      if (e.targets) assert(e.targets.every(uid => actors.has(uid)));
    } else if (['damage', 'heal', 'shield'].includes(e.type)) {
      assert(actors.has(e.source) && nonnegative(e.amount));
      if (e.type === 'damage') {
        actors.get(e.source).damage += e.amount;
        f.taken += e.amount;
      }
    } else if (e.type === 'death') {
      assert(!f.dead, 'double death');
      f.dead = true;
      live[f.side]--;
    } else if (e.type === 'state') {
      states++;
      assert([e.hp, e.mana, e.shield, e.stun].every(nonnegative));
      assert(e.hp <= f.maxHp && e.mana <= f.maxMana);
      f.hp = e.hp;
    }
  }
  assert(states > 0, 'no replay bars');
  assert.deepEqual(r.survivors, live);
  assert.equal(r.winner, !live[1] && live[0] ? 0 : !live[0] && live[1] ? 1 : -1);
  for (const f of actors.values()) {
    const s = r.stats[f.uid];
    assert.equal(f.hp === 0, f.dead, 'last replay HP');
    assert.equal(s.damage, f.damage);
    assert.equal(s.taken, f.taken);
    assert(nonnegative(s.heal) && natural(s.kills));
  }
}

// A ghost may fight twice, but nobody should be paid or injured twice.
function settle(g, act) {
  const pending = new Map(g.pending.map(row => [row.player, row]));
  const alive = g.players.filter(p => p.hp > 0);
  assert.equal(pending.size, alive.length);
  assert.equal(pending.size, g.pending.length);
  const before = JSON.parse(JSON.stringify(g.players));
  const saved = JSON.stringify(g.replay);
  act('finish');
  assert.equal(g.phase, 'result');
  assert.equal(g.result.win, g.replay.winner === 0);
  assert.equal(g.result.draw, g.replay.winner === -1);
  assert.equal(g.result.opponent, C.foe(g).name);
  assert.equal(g.history.length, g.round);
  assert(JSON.stringify(g.replay) === saved, 'finish mutated replay');
  for (const p of g.players) {
    const old = before[p.id], row = pending.get(p.id);
    if (!old.hp) {
      assert.deepEqual(p, old, 'eliminated seat changed');
      continue;
    }
    assert(row && natural(row.damage) && natural(row.income));
    assert.equal(p.hp, Math.max(0, old.hp - row.damage));
    assert.equal(p.gold, old.gold + row.income);
    assert.equal(row.income, C.income({...old, streak: p.streak}));
    assert.deepEqual(p.bag, old.bag.concat(row.loot));
    assert.equal(g.result.knockedOut.includes(p.id), !p.hp);
  }
}

// Stop watching halfway, settle, reload the results page and finish watching.
// The cursor is UI-only. Reopening the replay must not award another payout.
function pause(g) {
  const tape = new C.Tape(g.replay).seek(g.replay.time * .47);
  const state = t => t.list.map(u => [u.uid, u.cell, u.hp, u.mana, u.shield, {...u.stats}]);
  const paused = state(tape);
  return result => {
    const saved = JSON.stringify(result);
    const resumed = new C.Tape(result.replay).seek(tape.time);
    assert.deepEqual(state(resumed), paused);
    resumed.seek(resumed.total);
    for (const u of resumed.list) assert.deepEqual(u.stats, result.replay.stats[u.uid]);
    assert(saved === JSON.stringify(result), 'replay changed settled game');
  };
}

module.exports = {supply, components, bonds, table, replay, settle, pause};
