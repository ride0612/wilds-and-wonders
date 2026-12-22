'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { play } = require('./league-balance.cjs');
const league = require('../src/league');
require('../src/tape');
const C = globalThis.Folio;
const clone = g => JSON.parse(JSON.stringify(g));
const game = (seed = 25, difficulty = 'normal') => C.newGame({seed, difficulty});
const pass = (g, ...args) => {
  const r = C.act(g, ...args);
  assert.equal(r.ok, true, args.join(' ') + ' ' + r.msg);
  return r;
};
const fail = (g, ...args) => {
  const before = JSON.stringify(g), r = C.act(g, ...args);
  assert.equal(r.ok, false, args.join(' '));
  assert(r.msg);
  assert.equal(JSON.stringify(g), before);
  return r;
};
function verify(g) {
  assert.equal(C.validGame(clone(g)), true, [g.seed, g.difficulty, g.round, g.phase].join(' '));
  const pool = {...g.pool};
  for (const p of g.players.filter(p => p.hp)) {
    for (const u of [...p.board,...p.bench]) if (u) pool[u.id] += 3 ** (u.star - 1);
    for (const id of p.shop) if (id) pool[id]++;
  }
  if (g.phase === 'draft') for (const card of g.choices) pool[card.id]++;
  for (const id of C.ids) assert.equal(pool[id], C.poolSize(id));
}
function through(g, round) {
  while (g.round < round) {
    play(g, 'snow');
    for (const a of ['start','finish','next']) pass(g, a);
  }
  return g;
}
function insert(g, id, star = 1, items = []) {
  const p = g.players[0];
  const index = p.bench.indexOf(null);
  assert(index >= 0);
  g.pool[id] -= 3 ** (star - 1);
  assert(g.pool[id] >= 0);
  return p.bench[index] = {uid:'u' + (++g.serial), id, star, items};
}

// Reserve the shop and roster from the real eight-seat stock. Three strong
// starters keep the upgrade candidates on the bench during the first arrange.
function crowdedShop(difficulty, copies, size) {
  const g = league.makeLeague({seed:31, difficulty});
  league.dealRound(g);
  const p = g.players[7];
  for (const u of p.board) if (u) g.pool[u.id]++;
  for (const id of p.shop) if (id) g.pool[id]++;
  p.board.fill(null);
  const add = (id, star) => {
    g.pool[id] -= 3 ** (star-1);
    return {uid:'u' + (++g.serial), id, star, items:[]};
  };
  ['page','ash','shen'].forEach((id,i) => p.board[i] = add(id,2));
  const reserve = [add('halo',1),add('halo',1)];
  for (let n = 2; n < copies; n += 3) reserve.push(add('halo',2));
  for (const id of ['ember','ember','solar','solar','rime','rime','knight']) {
    if (reserve.length === size) break;
    reserve.push(add(id,1));
  }
  reserve.forEach((u,i) => p.bench[i] = u);
  p.shop = ['halo',null,null,null,null];
  g.pool.halo--;
  p.gold = 1;
  p.bag = [];
  verify(g);
  return g;
}

test('computer keeps a purchasable pair under bench pressure across all difficulties', () => {
  for (const d of ['easy','normal','hard']) {
    const g = crowdedShop(d,2,6), p = g.players[7];
    const stock = {...g.pool};
    league.botShop(g,p,league.scout(g.pve.board));
    assert.equal(C.owned(p,'halo'),3,d);
    assert.equal(p.gold,0);
    assert.equal(p.shop[0],null);
    assert.deepEqual(g.pool,stock);
    verify(g);
  }
});

test('computer with no gold locks the third copy instead of selling a matching unit to pay for it', () => {
  const g = crowdedShop('normal',2,6), p = g.players[7];
  p.gold = 0;
  const stock = {...g.pool};
  league.botShop(g,p,league.scout(g.pve.board));
  assert.equal(C.owned(p,'halo'),2);
  assert.equal(p.gold,0);
  assert.equal(p.shop[0],'halo');
  assert(p.locked);
  assert.deepEqual(g.pool,stock);
  verify(g);
});

test('computer finishes a reserve upgrade and a full-bench chain before speculating', () => {
  for (const [copies,size] of [[5,3],[8,9]]) {
    const g = crowdedShop('hard',copies,size), resumed = clone(g);
    for (const h of [g,resumed]) league.botShop(h,h.players[7],league.scout(h.pve.board));
    assert.deepEqual(g,resumed);
    const p = g.players[7];
    assert.equal(C.owned(p,'halo'),copies+1);
    assert.equal(p.bench.length,9);
    assert.equal(p.gold,0);
    assert.equal(p.board.concat(p.bench).filter(u => u?.id === 'halo').length,copies===8 ? 1 : 2);
    verify(g);
  }
});

test('seed 25 · protect the last piece and automatically deploy from an empty board', () => {
  const g = game(25), p = g.players[0];
  pass(g,'sell',3);
  pass(g,'sell',23);
  assert.match(fail(g,'sell',25).msg, /至少保留/);
  for (const a of ['xp','xp','roll','roll']) pass(g,a);
  assert.equal(p.gold, 0);
  pass(g,'move',25,28);
  fail(g,'sell',28);
  verify(g);
  pass(g,'start');
  assert.equal(p.board.filter(Boolean).length, 1);
  assert.equal(g.replay.fighters.find(u => !u.side).id, 'frost');
  verify(g);
  pass(g,'finish');
  assert(p.gold >= 5);
  pass(g,'next');
  verify(g);
  const next = game();
  for (const [from,to] of [[3,28],[23,29],[25,30]]) pass(next,'move',from,to);
  pass(next,'start');
  assert.equal(next.players[0].board.filter(Boolean).length, 3);
  verify(next);
});

test('initial shop, full board, swap, deploy, odds, income and level cap', () => {
  const g = game(0), p = g.players[0];
  verify(g);
  assert.deepEqual(g, game(0));
  assert.equal(C.foe(g).id,'pve');
  assert.deepEqual(p.board.filter(Boolean).map(u => u.id), ['oak','arrow','frost']);
  assert.equal(p.bag.length, 2);
  assert.equal(p.shop.filter(id => id === 'oak').length, 2);
  assert.equal(C.bonds(p.board)[0].tier, 1);
  assert.equal(p.hp,C.maxHp);
  for (let l = 3; l <= C.levelCap; l++) {
    assert.equal(C.odds(l).reduce((a,b) => a+b), 100);
    assert.equal(C.levelXp(l) > 0, l < C.levelCap);
  }
  assert.equal(pass(g,'buy',0).merged, null);
  fail(g,'move',28,0);
  pass(g,'move',28,25);
  assert.equal(C.unitAt(p,28).id,'frost');
  const uid = p.board[3].uid;
  assert.equal(pass(g,'buy',1).merged.uid,uid);
  assert.equal(C.owned(p,'oak'),3);
  pass(g,'deploy');
  assert.equal(p.board[3].star,2);
  assert.equal(C.price(p.board[3]),3);
  assert.equal(C.price({id:'tusk',star:2}),5);
  fail(g,'deploy');
  p.gold = 200;
  while (p.level < C.levelCap) pass(g,'xp');
  fail(g,'xp');
  assert.equal(p.xp,0);
  assert.deepEqual(C.incomeInfo({...p, streak:-8, augments:['salary']}),
    {base:5,interest:5,streak:3,bonus:2,total:15});
  verify(g);
});

test('full bench chain promotion, surplus items, stock return and shop suppression', () => {
  const g = game(3), p = g.players[0];
  const original = p.board[3];
  original.items.push('leaf');
  insert(g,'oak',1,['plate']);
  insert(g,'oak',2,['jade','heart','ink']);
  insert(g,'oak',2,['spring']);
  for (const id of ['sage','solar','tusk','knight','ember','wolf']) insert(g,id);
  verify(g);
  assert(C.canFit(p,'oak'));
  assert(!C.canFit(p,'arrow'));
  fail(g,'buy',2);
  const before = p.bag.length;
  const {merged} = pass(g,'buy',0);
  assert.equal(merged.star,3);
  assert.equal(p.bench.length,9);
  assert.equal(C.owned(p,'oak'),9);
  assert.equal(merged.items.length + p.bag.length - before,6);
  assert(!C.canFit(p,'oak'));
  assert(!p.shop.includes('oak'));
  verify(g);
  const pool = g.pool.oak;
  pass(g,'sell',p.board.indexOf(merged));
  assert.equal(p.bag.length, before + 6);
  assert.equal(g.pool.oak,pool+9);
  verify(g);
});

test('all 21 recipes, manual and automatic, including a full equipment row', () => {
  const all = new Set();
  for (const a of C.parts) for (const b of C.parts) {
    const g = game(7), p = g.players[0], id = C.combine(a,b);
    all.add(id);
    p.bag = [a,b,a,b];
    pass(g,'combine',1,0);
    assert.equal(p.bag[0],id);
    fail(g,'combine',0,1);
    pass(g,'equip',0,3);
    p.board[3].items.push(id);
    pass(g,'equip',0,3);
    const prev = JSON.stringify(p);
    const preview = C.equipPreview(p,0,3);
    assert.equal(JSON.stringify(p),prev);
    assert(preview.ok && preview.combined && preview.item === id);
    assert.deepEqual(pass(g,'equip',0,3),preview);
    assert.deepEqual(p.board[3].items,[id,id,id]);
    p.bag.push(a);
    fail(g,'equip',0,3);
    verify(g);
  }
  assert.equal(all.size,21);
});

test('locked shop survives to next planning, each augment can refresh once', () => {
  const g = game(15), p = g.players[0], offers = p.shop.slice();
  pass(g,'lock');
  for (const a of ['start','finish','next']) pass(g,a);
  assert.equal(g.phase,'augment');
  const seen = new Set(g.choices);
  for (let i = 0; i < 3; i++) {
    pass(g,'reroll',i);
    assert(!seen.has(g.choices[i]));
    seen.add(g.choices[i]);
    fail(g,'reroll',i);
    verify(g);
  }
  fail(g,'pick',3);
  pass(g,'pick',1);
  assert.deepEqual(p.shop,offers);
  assert(!p.locked);
  pass(g,'lock');
  pass(g,'roll');
  assert(!p.locked);
  verify(g);
});

test('shared draft priority, forced sale on full bench and a draft upgrade', () => {
  const g = through(game(1),4);
  assert.equal(g.phase,'draft');
  verify(g);
  assert.equal(g.draftTaken.length + g.choices.length,9);
  assert.equal(g.draftOrder[g.draftTaken.length],0);
  const p = g.players[0], index = g.choices.findIndex(c => !C.owned(p,c.id) && g.pool[c.id] >= 2);
  assert(index >= 0);
  const {id,item} = g.choices[index];
  const full = clone(g);
  for (const hero of C.ids) {
    const f = full.players[0];
    if (!f.bench.includes(null)) break;
    if (!C.owned(f, hero) && hero !== id && full.pool[hero]) insert(full, hero);
  }
  assert(!C.canFit(full.players[0],id));
  const gold = full.players[0].gold;
  assert.equal(pass(full,'pick',index).merged,null);
  assert.equal(full.players[0].gold,gold+C.heroes[id].cost);
  assert(full.players[0].bag.includes(item));
  verify(full);
  while (p.bench.filter(Boolean).length > 7) {
    const u = p.bench.find(Boolean);
    g.pool[u.id] += 3 ** (u.star-1);
    p.bench[p.bench.indexOf(u)] = null;
  }
  insert(g,id);
  insert(g,id);
  assert.equal(pass(g,'pick',index).merged.star,2);
  assert.deepEqual(g.draftTaken.map(card => card.player), g.draftOrder);
  assert.equal(new Set(g.draftTaken.map(card => card.id)).size,g.draftTaken.length);
  verify(g);
});

test('corrupt saves and invalid commands fail without changing game state', () => {
  const g = game();
  for (const bad of [null, {}, undefined, [], 'none']) assert.equal(C.validGame(bad),false);
  for (const i of [-1,3.5,NaN,Infinity,'0',{},37]) {
    for (const a of ['buy','move','equip','sell','combine','pick','reroll']) fail(g,a,i,3);
  }
  for (const a of ['finish','next','unknown']) fail(g,a);
  pass(g,'start');
  const event = (h,t) => h.replay.events.find(e => e.type === t);
  for (const damage of [
    h => h.rng = -1, h => h.pool.oak++, h => h.version++, h => h.phase = 'end',
    h => h.players[1].board.pop(), h => h.players[0].bag.push('__proto__'),
    h => h.players[0].board[3].uid = h.players[0].board[25].uid,
    h => h.players[0].board[3].power = 5, h => h.pending.pop(),
    h => h.pending[0].income = 999, h => h.pairs.pop(),
    h => h.replay.events[0].t = -1, h => h.replay.fighters[0].cell = 100,
    h => delete event(h,'damage').amount, h => event(h,'attack').target = 'missing',
    h => event(h,'state').hp = null, h => event(h,'move').duration = 0,
    h => h.replay.stats = {}
  ]) {
    const bad = clone(g);
    damage(bad);
    assert.equal(C.validGame(bad),false,String(damage));
  }
  verify(g);
});

test('combat checkpoints are immutable, resumable and identical with or without playback', () => {
  let echoes = 0, outs = 0, wins = 0, losses = 0;
  const phases = new Set();
  for (const [seed, difficulty, plan] of [[0,'easy','grove'],[1,'normal','snow'],[2,'hard','fill'],[3,'easy','snow']]) {
    let g = game(seed,difficulty);
    while (g.phase !== 'end') {
      assert(g.round <= 25);
      verify(g);
      phases.add(g.phase);
      const resume = clone(g);
      play(g,plan);
      play(resume,plan);
      assert.equal(JSON.stringify(g),JSON.stringify(resume));
      const before = clone(g.players);
      pass(g,'start');
      phases.add(g.phase);
      assert.deepEqual(g.players,before);
      assert.equal(g.result,null);
      assert.equal(g.rank,null);
      fail(g,'start');
      fail(g,'next');
      fail(g,'sell',3);
      verify(g);
      const saved = clone(g);
      const human = g.pairs.find(pair => !pair.a);
      const silent = C.fight(before[0],C.foe(g),human.seed,false);
      assert.equal(silent.winner,g.replay.winner);
      assert.deepEqual(silent.survivors,g.replay.survivors);
      const tape = new C.Tape(saved.replay);
      tape.seek(tape.total).seek(0).seek(tape.total);
      for (const u of tape.list) {
        const {damage, taken, heal, casts} = u.stats;
        assert([damage,taken,heal,casts].every(Number.isFinite));
        assert.equal(damage,g.replay.stats[u.uid].damage);
        assert(Number.isFinite(tape.frame(u).x));
      }
      const active = before.filter(p => p.hp);
      const rows = clone(g.pending);
      assert.equal(new Set(rows.map(r => r.player)).size,active.length);
      assert.equal(rows.length,active.length);
      echoes += g.pairs.filter(pair => pair.ghost).length;
      pass(g,'finish');
      pass(saved,'finish');
      phases.add(g.phase);
      assert.equal(JSON.stringify(saved),JSON.stringify(g));
      fail(g,'finish');
      verify(g);
      for (const p of active) {
        const row = rows.find(r => r.player === p.id);
        const after = g.players[p.id];
        assert.equal(after.hp,Math.max(0,p.hp-row.damage));
        assert.equal(after.gold,p.gold+row.income);
        assert.equal(row.income,C.income({...p,streak:row.streak}));
        assert.deepEqual(after.bag,p.bag.concat(row.loot));
        assert.equal(after.wins,p.wins+Number(row.win));
        assert.equal(after.losses,p.losses+Number(!row.win && !row.draw));
        assert.equal(g.result.knockedOut.includes(p.id),!after.hp);
      }
      assert.equal(g.history.length,g.round);
      assert.equal(g.result.opponent,C.foe(g).name);
      assert.equal(g.result.draw,g.replay.winner === -1);
      assert.equal(g.result.win,g.replay.winner === 0);
      if (g.result.knockedOut.length) outs++;
      const rank = g.rank;
      pass(saved,'next');
      assert.equal(saved.phase === 'end',rank !== null);
      assert.equal(saved.rank,rank);
      g = saved;
    }
    verify(g);
    phases.add(g.phase);
    fail(g,'next');
    fail(g,'start');
    if (g.rank === 1) wins++;
    else losses++;
  }
  assert(echoes && outs && wins && losses, JSON.stringify({echoes,outs,wins,losses}));
  assert.equal(phases.size,6);
});

test('immediate economy rewards and passive income apply exactly once', () => {
  const g = through(game(0),2);
  for (const id of ['cash','wisdom','salary','cache']) {
    const h = clone(g), p = h.players[0], old = clone(p);
    h.choices = [id,'front','back'];
    h.seen = h.choices.slice();
    verify(h);
    pass(h,'pick',0);
    fail(h,'pick',0);
    assert.equal(p.gold-old.gold,C.augments[id].gold || 0);
    const total = p => Array.from({length:p.level-3}, (_,i) => C.levelXp(i+3)).reduce((s,n) => s+n,p.xp);
    assert.equal(total(p)-total(old),C.augments[id].xp || 0);
    assert.equal(p.bag.length-old.bag.length,C.augments[id].components || 0);
    assert.equal(C.incomeInfo(p).bonus,C.augments[id].income || 0);
    verify(h);
  }
});

test('simultaneous eliminations return every reserved copy and settle rank before next', () => {
  const g = through(game(5),2);
  pass(g,'pick',0);
  for (const p of g.players) p.hp = 1;
  pass(g,'start');
  verify(g);
  const n = g.pending.filter(row => row.damage).length;
  assert(n >= 4);
  pass(g,'finish');
  assert.equal(g.result.knockedOut.length,n);
  const ranks = g.result.knockedOut.map(id => g.players[id].rank);
  assert.deepEqual(ranks,Array.from({length:n}, (_,i) => 8-i));
  verify(g);
  const rank = g.rank;
  pass(g,'next');
  assert.equal(g.phase === 'end',rank !== null);
  verify(g);
});
