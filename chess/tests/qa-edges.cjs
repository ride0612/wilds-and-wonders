'use strict';
const assert = require('node:assert/strict');
const C = globalThis.Folio;
const qa = require('./qa-checks.cjs');
const clone = g => JSON.parse(JSON.stringify(g));
const slots = p => p.board.concat(p.bench);
const xpTotal = p => Array.from({length: p.level - 3}, (_,i) => C.levelXp(3+i))
  .reduce((sum,x) => sum+x, p.xp);

function edges() {
  const log = {accepted: {}, rejected: {}, failures: [], fuzzGames: 0};
  function tryAction(g, expected, ...args) {
    const [action, index] = args;
    const before = JSON.stringify(g);
    const result = C.act(g, ...args);
    assert.equal(typeof result.ok, 'boolean');
    assert.equal(typeof result.msg, 'string');
    if (expected != null) assert.equal(result.ok, expected, args.join(' ') + ' ' + result.msg);
    const hits = result.ok ? log.accepted : log.rejected;
    hits[action] = (hits[action] || 0) + 1;
    if (!result.ok) {
      assert(result.msg && before === JSON.stringify(g), 'rejection changed state ' + args);
    } else if (g.phase === 'prepare' && !['pick','next'].includes(action)) {
      const old = JSON.parse(before).players[0], p = g.players[0];
      let delta = 0;
      if (action === 'roll') delta = -2;
      if (action === 'xp') delta = -4;
      if (action === 'sell') delta = C.price(slots(old)[index]);
      if (action === 'buy') {
        const id = old.shop[index];
        delta = -C.heroes[id].cost;
        assert.equal(C.owned(p, id), C.owned(old, id) + 1);
        assert.equal(p.shop[index], null);
      }
      assert.equal(p.gold, old.gold + delta, 'gold ' + args);
      const xp = action === 'xp' ? Math.min(4, xpTotal({level:C.levelCap,xp:0}) - xpTotal(old)) : 0;
      assert.equal(xpTotal(p), xpTotal(old) + xp);
      assert.deepEqual(qa.components(p), qa.components(old), 'lost component ' + args);
      qa.bonds(p);
      assert(C.validGame(clone(g)), 'invalid save after ' + args);
    }
    return result;
  }
  const yes = (g, ...args) => tryAction(g, true, ...args);
  const no = (g, ...args) => tryAction(g, false, ...args);

  // Human opening: try an equipped duplicate on the field, merge, sell,
  // craft the same pair two ways, then lock across the first reward screen.
  {
    let g = C.newGame({seed: 0, difficulty: 'normal'});
    const p = g.players[0], stock = qa.supply(g);
    assert.equal(g.opponent, 'pve');
    assert.equal(p.board.filter(Boolean).length, 3);
    assert(C.bonds(p.board).some(b => b.tier));
    const s = p.board.findIndex(u => u && p.shop.filter(id => id === u.id).length >= 2);
    assert(s >= 0);
    const {uid, id} = p.board[s];
    const recipe = C.combine(...p.bag);
    assert(recipe);
    const manual = clone(g);
    no(manual, 'combine', 0, 0);
    yes(manual, 'combine', 1, 0);
    yes(manual, 'equip', 0, s);
    assert.deepEqual(manual.players[0].board[s].items, [recipe]);
    yes(g, 'equip', 0, s);
    const index = p.shop.indexOf(id);
    yes(g, 'buy', index);
    no(g, 'buy', index);
    const bench = 28 + p.bench.findIndex(u => u?.id === id);
    no(g, 'move', bench, p.board.indexOf(null));
    yes(g, 'xp');
    yes(g, 'move', bench, p.board.indexOf(null));
    yes(g, 'buy', p.shop.indexOf(id));
    assert.equal(p.board[s].uid, uid);
    assert.equal(p.board[s].star, 2);
    yes(g, 'equip', 0, s);
    assert.deepEqual(p.board[s].items, [recipe]);
    const sale = clone(g);
    yes(sale, 'sell', s);
    assert.deepEqual(sale.players[0].bag, [recipe]);
    qa.table(sale, stock);
    yes(g, 'lock');
    const offers = p.shop.slice();
    g = clone(g);
    yes(g, 'start');
    g = clone(g);
    assert(C.validGame(g));
    const bad = clone(g);
    bad.replay.events[0].t = -1;
    assert(!C.validGame(bad));
    const torn = clone(g);
    delete torn.replay.events.find(e => e.type === 'damage').amount;
    assert(!C.validGame(torn), 'damage.amount missing, NaN on playback');
    no(g, 'start');
    no(g, 'buy', 2);
    no(g, 'next');
    yes(g, 'finish');
    no(g, 'finish');
    yes(g, 'next');
    assert.equal(g.phase, 'augment');
    for (let i = 0; i < 3; i++) {
      yes(g, 'reroll', i);
      g = clone(g);
      assert(C.validGame(g));
      no(g, 'reroll', i);
    }
    yes(g, 'pick', 1);
    no(g, 'pick', 1);
    assert.deepEqual(g.players[0].shop, offers);
    assert(!g.players[0].locked);
    yes(g, 'lock');
    yes(g, 'roll');
    assert(!g.players[0].locked);
    qa.table(g, stock);
  }

  // Former soft lock: sell all three units, buy XP twice, roll twice.
  const trap = C.newGame({seed: 25, difficulty: 'normal'});
  for (const args of [['sell',3],['sell',23],['sell',25],['xp'],['xp'],['roll'],['roll']]) {
    tryAction(trap, null, ...args);
  }
  const stranded = trap.players[0];
  if (!slots(stranded).some(Boolean) && stranded.gold < 2 &&
      !stranded.shop.some(id => id && C.heroes[id].cost <= stranded.gold) && !C.act(trap,'start').ok) {
    log.failures.push('seed 25 normal: no units, cannot buy, roll or start');
  } else if (slots(stranded).some(Boolean)) yes(trap, 'start');

  // Exercise valid and invalid input on changing, naturally acquired states.
  // Fuzz RNG is independent of the engine and the balance sample.
  for (const seed of [0, 19, 311, 0xffffffff]) {
    let state = seed;
    function random(n) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return Math.floor((state / 2**32) * n);
    }
    const pick = xs => xs[random(xs.length)];
    let g = C.newGame({seed, difficulty:'hard'});
    const stock = qa.supply(g);
    while (g.phase !== 'end') {
      assert(g.round <= 25);
      const p = g.players[0];
      if (g.phase !== 'prepare') {
        no(g, 'xp');
        no(g, 'pick', g.choices.length);
        yes(g, 'pick', random(g.choices.length));
      }
      for (let i = 0; i < 36; i++) {
        const action = pick(['buy','buy','xp','roll','sell','move','equip','combine','deploy','lock']);
        const occupied = slots(p).flatMap((u, s) => u ? [s] : []);
        const bad = pick([null, -1, '0', 0.5, 37, 100]);
        const arg = {buy:random(5), sell:pick(occupied), move:pick(occupied),
          equip:random(p.bag.length || 1), combine:random(p.bag.length || 1)}[action];
        const to = action === 'move' ? random(37) : action === 'equip' ? pick(occupied) : random(3);
        tryAction(g, null, action, random(4) ? arg : bad, random(4) ? to : bad);
      }
      qa.table(g, stock);
      yes(g, 'start');
      assert(p.board.some(Boolean), 'auto-deploy failed');
      g = clone(g);
      assert(C.validGame(g));
      qa.replay(g);
      qa.settle(g, (...args) => yes(g, ...args));
      qa.table(g, stock);
      yes(g, 'next');
      g = clone(g);
      assert(C.validGame(g));
    }
    assert(g.rank > 1 && !g.players[0].hp, 'expected elimination in weak play control');
    no(g, 'next');
    no(g, 'roll');
    no(g, 'start');
    log.fuzzGames++;
  }
  return log;
}
module.exports = edges;
