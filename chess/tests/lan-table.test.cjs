'use strict';
// In-process, no listener. Only the public seat API is used to drive the room.
const test = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {createTable} = require('../lan/table.cjs');
require('../src/tape.js');
const C = globalThis.Folio;
const names = n => Array.from({length:n}, (_,i) => '同学' + i);
const table = (n,seed = 25,extra = {}) => createTable({seed,names:names(n),now:1000,prepSeconds:45,...extra});
const digest = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const views = (t,n) => names(n).map((_,i) => t.view(i));
function pass(t,id,...args) {
  const old = t.revision, r = t.act(id,...args);
  assert(r.ok,[id,...args,r.msg].join(' '));
  assert(t.revision > old);
  return r;
}
function reject(t,id,...args) {
  const old = t.revision, r = t.act(id,...args);
  assert(!r.ok && r.msg, [id,...args].join(' '));
  assert.equal(t.revision,old);
}
function all(t,n,...args) {
  for (let i=0;i<n;i++) pass(t,i,...args);
}
function reachSecond(t,n) {
  for (const a of ['start','finish','next']) all(t,n,a);
  assert.equal(t.view(0).phase,'augment');
}
function reachDraft(t,n) {
  reachSecond(t,n);
  all(t,n,'pick',0);
  for (let i=0;i<2;i++) for (const a of ['start','finish','next']) all(t,n,a);
  assert.equal(t.view(0).phase,'draft');
}

test('private snapshots, invalid commands, seat mapping, locked readiness and split result timers', () => {
  assert.throws(() => table(0));
  assert.throws(() => table(9));
  const t = table(2);
  assert.equal(t.view(-1),null);
  reject(t,'0','buy',0);
  reject(t,2,'start');
  reject(t,1,'buy','0');
  reject(t,1,'start',null,null,999);
  reject(t,1,'pick',1);
  reject(t,1,'finish');
  reject(t,1,'next');
  reject(t,1,'move',3,100);
  reject(t,1,'__proto__');
  const a = t.view(0), b = t.view(1);
  for (const [id,v] of [a,b].entries()) {
    assert.equal(v.players[0].name,names(2)[id]);
    assert.equal(v.players[1].name,names(2)[1-id]);
    assert.deepEqual(v.players.map(p => p.id), [0,1,2,3,4,5,6,7]);
    assert.deepEqual(v.players[0].shop,['oak','oak','arrow','sage','frost']);
    assert(v.players.slice(1).every(p => !p.shop.some(Boolean) && !p.bag.length));
    assert.deepEqual(v.pve.board.flatMap((u,k) => u ? [k] : []),[8,12,17]);
    assert.equal(v.net.deadline,46000);
    assert.equal(v.net.total,2);
    assert.deepEqual(v.pending,[]);
    assert(!('rng' in v));
  }
  const own = b.players[0];
  const uid = own.board[3].uid;
  own.board[3].star = 99;
  b.pool.oak = 999;
  assert.equal(t.view(1).players[0].board[3].star,1);
  assert.deepEqual(t.view(1).pool,a.pool);
  assert.equal(pass(t,1,'buy',0).merged,null);
  const r = pass(t,1,'buy',1);
  assert.equal(r.merged.uid,uid);
  r.merged.items.push('fake');
  assert.deepEqual(t.view(0).players[1].board[3].items,[]);
  assert.equal(t.view(0).players[1].board[3].star,2);
  pass(t,1,'lock');
  pass(t,1,'start');
  reject(t,1,'roll');
  reject(t,1,'start');
  assert(t.view(1).net.waiting && t.view(1).net.note);
  assert.equal(t.view(0).net.ready,1);
  pass(t,0,'start');
  const combat = t.view(1);
  assert.equal(combat.net.deadline,43000);
  assert.equal(combat.result,null);
  assert(combat.pairs.every(m => m.winner === undefined && m.seed === undefined));
  assert(!combat.replay.fighters.some(u => u.uid === a.players[0].board[3].uid));
  pass(t,0,'finish',null,null,1200);
  const v = t.view(0);
  assert.equal(v.phase,'result');
  assert.equal(v.net.deadline,21200);
  assert(v.result.loot.length);
  assert.deepEqual(t.view(1).players,combat.players);
  reject(t,0,'finish');
  t.advance(21200);
  assert(t.view(0).net.waiting);
  assert.equal(t.view(1).phase,'combat');
  t.advance(43000);
  assert.equal(t.view(1).net.deadline,63000);
  assert.equal(t.view(1).phase,'result');
  pass(t,1,'next');
  assert.equal(t.view(1).phase,'augment');
  const offers = t.view(1).choices;
  pass(t,0,'reroll',2);
  reject(t,0,'reroll',2);
  assert.deepEqual(t.view(1).choices,offers);
  pass(t,0,'pick',0);
  reject(t,0,'pick',0);
  reject(t,0,'reroll',0);
  t.advance(73000);
  assert.equal(t.view(1).phase,'prepare');
  assert.equal(t.view(1).players[0].augments.length,1);
  assert.deepEqual(t.view(1).players[0].shop,[null,null,'arrow','sage','frost']);
});

test('seed 25 and LAN retain sell guard, deploy from bench, and reject stale rounds', () => {
  const t = table(2);
  for (const slot of [3,23]) pass(t,1,'sell',slot);
  reject(t,1,'sell',25);
  for (const a of ['xp','xp','roll','roll']) pass(t,1,a);
  pass(t,1,'move',25,28);
  pass(t,1,'start');
  const r = t.act(0,'buy',0,null,46000);
  assert(!r.ok);
  const v = t.view(1);
  assert.equal(v.phase,'combat');
  assert.equal(v.replay.fighters.filter(u => !u.side).length,1);
  assert(v.players[0].board.some(Boolean));
  assert.equal(t.act(0,'start',null,null,45000).ok,false);
});

test('three players, drops during selection, waiting, combat and terminal barriers', () => {
  const t = table(3,42);
  reachSecond(t,3);
  pass(t,1,'pick',0);
  pass(t,2,'pick',0);
  assert(t.drop(0,1100).ok);
  assert.equal(t.view(0),null);
  reject(t,0,'start');
  assert.equal(t.view(1).phase,'prepare');
  assert.equal(t.view(1).net.total,2);
  const formerHost = t.view(1).players.find(p => p.name === '同学0');
  assert(!formerHost.human && formerHost.augments.length === 1);
  pass(t,1,'start');
  assert(t.drop(2,1200).ok);
  assert.equal(t.view(1).phase,'combat');
  assert(t.drop(1,1201).ok && t.done);
  assert(!t.drop(1,1202).ok);
  const rev = t.revision;
  t.advance(1e7);
  assert.equal(t.revision,rev);
  const u = table(3);
  all(u,3,'start');
  pass(u,2,'finish');
  pass(u,2,'next');
  u.drop(0,2000);
  u.drop(1,2000);
  assert.equal(u.view(2).phase,'augment');
  u.advance(1e7);
  assert(u.done && u.view(2).rank && u.view(2).result);
});

test('sequential shared draft, no double claim, timeout and instant computer takeover', () => {
  const t = table(8);
  reachDraft(t,8);
  const initial = t.view(0);
  const order = initial.draftOrder;
  assert.equal(initial.choices.length,9);
  const hp = order.map(i => initial.players[i].hp);
  assert.deepEqual(hp,hp.slice().sort((a,b) => a-b));
  for (const i of order) {
    const v = t.view(i);
    assert.equal(v.players[v.draftOrder[0]].name,initial.players[order[0]].name);
    assert.equal(v.net.waiting,i !== order[0]);
    if (i !== order[0]) reject(t,i,'pick',0);
  }
  const first = initial.choices[0];
  const result = pass(t,order[0],'pick',0);
  assert.equal(result.id,first.id);
  assert('merged' in result);
  reject(t,order[0],'pick',0);
  const second = t.view(order[1]);
  assert(!second.net.waiting && second.choices.every(c => c.id !== first.id));
  assert.equal(second.players[second.draftTaken[0].player].name,initial.players[order[0]].name);
  t.advance(second.net.deadline);
  assert.equal(t.view(order[2]).draftTaken.length,2);
  t.drop(order[2]);
  assert(!t.view(order[3]).net.waiting);
  for (const id of order.slice(3)) pass(t,id,'pick',0);
  const final = t.view(order[0]);
  assert.equal(final.phase,'prepare');
  assert.equal(final.net.total,7);
  assert.equal(final.draftTaken.length,8);
  assert.equal(new Set(final.draftTaken.map(c => c.id)).size,8);
  assert.deepEqual(final.draftTaken.map(c => c.player),final.draftOrder);
  assert.equal(final.draftTaken[0].player,0);
  assert.deepEqual(final.choices,[]);
  t.advance(1e7);
  assert(t.done);
});

// Hash at a common simulation time, after undoing the recipient's rotation.
// The hash covers actor identity, bars, movement cells, deaths and combat logs.
function checkpoint(tape, time, rotate) {
  tape.seek(time);
  return digest(tape.list.map(u => ({
    uid:u.uid,side:rotate ? 1-u.side : u.side,cell:rotate ? 55-u.cell : u.cell,
    hp:u.hp,shield:u.shield,mana:u.mana,stunUntil:u.stunUntil,deathAt:u.deathAt,stats:u.stats
  })));
}
function verifyMirror(left,right) {
  const a = left.replay, b = right.replay;
  assert.equal(a.winner,b.winner === -1 ? -1 : 1-b.winner);
  assert.equal(a.time,b.time);
  assert.deepEqual(a.survivors,b.survivors.slice().reverse());
  assert.deepEqual(a.stats,b.stats);
  assert.deepEqual(a.fighters,b.fighters.map(u => ({...u,side:1-u.side,cell:55-u.cell})));
  assert.deepEqual(a.events,b.events.map(e => e.type === 'move'
    ? {...e,from:55-e.from,to:55-e.to} : e));
  const first = new C.Tape(a), second = new C.Tape(b);
  for (const time of [0,a.time*.4,a.time+.9,a.time*.25,a.time+.9])
    assert.equal(checkpoint(first,time,false),checkpoint(second,time,true));
}
function verifySupply(list) {
  const base = list[0], stock = {...base.pool};
  assert(C.ids.every(id => Number.isInteger(stock[id]) && stock[id] >= 0));
  for (const v of list) {
    assert.deepEqual(v.pool,base.pool);
    const p = v.players[0];
    assert(p.hp > 0);
    for (const id of p.shop) if (id) stock[id]++;
    for (const u of p.board.concat(p.bench)) if (u) stock[u.id] += 3 ** (u.star-1);
  }
  if (base.phase === 'draft') for (const c of base.choices) stock[c.id]++;
  for (const id of C.ids) assert.equal(stock[id],C.poolSize(id),id);
}

test('eight humans · one simulation per duel, mirrored timelines, unique payouts and standings', () => {
  const t = table(8,42,{difficulty:'hard',prepSeconds:60});
  const seats = Array.from({length:8}, (_,i) => i);
  let active = seats.slice(), echoes = 0, duelCount = 0, rounds = 0;
  const original = C.fight;
  let count = 0;
  C.fight = (...args) => {count++;return original(...args);};
  try {
    while (!t.done) {
      assert(++rounds <= 25);
      let first = t.view(active[0]);
      assert.equal(first.round,rounds);
      if (first.phase === 'augment') {
        for (const id of active) {
          pass(t,id,'reroll',0);
          pass(t,id,'pick',id%3);
        }
      }
      if (first.phase === 'draft') {
        const order = first.draftOrder.map(i => Number(first.players[i].name.slice(2)));
        for (const id of order) {
          verifySupply(active.map(j => t.view(j)));
          pass(t,id,'pick',0);
        }
      }
      const before = active.map(id => t.view(id));
      assert(before.every(v => v.phase === 'prepare'));
      verifySupply(before);
      const startCount = count;
      t.advance(before[0].net.deadline);
      const battles = new Map(active.map(id => [id,t.view(id)]));
      assert.equal(count - startCount,before[0].pairs.length);
      verifySupply([...battles.values()]);
      for (const [id,v] of battles) {
        assert.equal(v.phase,'combat');
        assert.equal(v.players[0].name,names(8)[id]);
        assert.equal(v.rank,null);
        assert.equal(v.result,null);
        assert.equal(v.history.length,rounds-1);
        const pair = v.pairs.find(m => m.a === 0);
        assert.equal(pair.b,v.opponent);
        for (const u of v.replay.fighters) {
          const unit = u.side === 0 ? v.players[0].board[u.cell-28] : C.foe(v).board[27-u.cell];
          assert.equal(u.uid,unit.uid);
          assert.equal(u.id,unit.id);
        }
        if (pair.ghost) { echoes++; continue; }
        if (v.pve) continue;
        const j = Number(C.foe(v).name.slice(2));
        if (id < j) {
          const opposite = battles.get(j);
          assert.equal(C.foe(opposite).name,v.players[0].name);
          verifyMirror(v,opposite);
          duelCount++;
        }
      }
      for (const id of active) pass(t,id,'finish');
      const results = active.map(id => t.view(id));
      const standings = v => v.players.map(p => [p.name,p.hp,p.rank,p.wins,p.losses]).sort();
      const next = [];
      for (const id of active) {
        const v = t.view(id), old = battles.get(id), p = v.players[0], r = v.result;
        assert.deepEqual(standings(v),standings(results[0]));
        assert.equal(v.rank,p.rank);
        assert.equal(v.phase,p.rank ? 'end' : 'result');
        assert.equal(v.history.length,rounds);
        assert.equal(r.player,0);
        assert.equal(r.enemy,v.opponent);
        assert.equal(r.opponent,C.foe(v).name);
        assert.equal(r.win,v.replay.winner === 0);
        assert.equal(r.draw,v.replay.winner === -1);
        assert.equal(p.gold,old.players[0].gold+r.income);
        assert.equal(p.hp,Math.max(0,old.players[0].hp-r.damage));
        assert.equal(p.wins,old.players[0].wins+Number(r.win));
        assert.equal(r.knockedOut.includes(0),p.hp === 0);
        const duel = v.history.at(-1).pairs.find(m => m.a === 0);
        assert.equal(duel.winner,v.replay.winner);
        assert.equal(duel.damage,r.damage);
        assert.equal(duel.dealt,r.dealt);
        if (!v.pve && !duel.ghost) {
          const other = t.view(Number(C.foe(v).name.slice(2)));
          assert.equal(other.result.damage,r.dealt);
          assert.equal(other.result.dealt,r.damage);
        }
        if (!p.rank) next.push(id);
      }
      active = next;
      if (active.length) verifySupply(active.map(id => t.view(id)));
      for (const id of active) pass(t,id,'next');
    }
    assert(echoes && duelCount > 20);
    const final = views(t,8);
    assert.deepEqual(final.map(v => v.rank).sort(),[1,2,3,4,5,6,7,8]);
    for (const v of final) {
      assert(v.result && v.replay && v.phase === 'end');
      assert.equal(v.net.deadline,-1);
      assert.equal(v.rank,v.players[0].rank);
      for (const p of v.players) assert.equal(p.rank,final[Number(p.name.slice(2))].rank);
    }
  } finally { C.fight = original; }
});

test('deterministic deadline catch-up · snapshot hashes do not depend on polling cadence', () => {
  for (const n of [1,2,3,8]) {
    const make = () => table(n,123+n,{prepSeconds:90,difficulty:'hard'});
    const sparse = make(), dense = make();
    const end = 5e6;
    sparse.advance(end);
    for (let ms=1000;ms<end && !dense.done;ms+=733) dense.advance(ms);
    assert(sparse.done && dense.done);
    assert.equal(sparse.revision,dense.revision);
    for (let i=0;i<n;i++) {
      const a = sparse.view(i), b = dense.view(i);
      assert.equal(a.phase,'end');
      assert(a.rank && a.result && a.history.length === a.round);
      assert.equal(digest(a),digest(b));
      reject(sparse,i,'next');
    }
  }
});

test('single-player still loads legacy opening locations and keeps independent replay state', () => {
  const newGame = () => C.newGame({seed:25,difficulty:'normal'});
  const old = newGame();
  for (const [from,to] of [[8,2],[12,4],[17,18]]) {
    old.pve.board[to] = old.pve.board[from];
    old.pve.board[from] = null;
  }
  assert(C.validGame(old));
  assert(C.act(old,'start').ok);
  assert(C.validGame(JSON.parse(JSON.stringify(old))));
  assert(C.act(old,'finish').ok && C.validGame(old));
  const g = newGame(), before = digest(g);
  table(8).advance(1e7);
  assert.equal(digest(newGame()),before);
  assert(!('net' in g));
  assert.equal(C.act(g,'sell',3).ok,true);
  assert.equal(C.act(g,'sell',23).ok,true);
  assert.equal(C.act(g,'sell',25).ok,false);
  assert(C.act(g,'start').ok && C.validGame(g));
  assert.equal(g.players[0].hp,C.maxHp);
  assert.equal(g.result,null);
  assert(C.act(g,'finish').ok && g.result && C.validGame(g));
});

test('a peer timing out while I finish does not discard my valid command', () => {
  const t = table(2,15);
  all(t,2,'start');
  pass(t,0,'finish',null,null,1100);
  pass(t,1,'finish',null,null,21500);
  assert(t.view(0).net.waiting);
  assert.equal(t.view(1).net.deadline,41500);
  pass(t,1,'next',null,null,21600);
  assert.equal(t.view(1).phase,'augment');
});

test('mixed attendance · staggered skips, commands, timeouts and dropped seats', () => {
  for (let seed=0;seed<12;seed++) {
    const n = [2,3,8][seed%3];
    const t = table(n,seed,{difficulty:['normal','hard','easy'][seed%3]});
    let time = 1000, steps = 0;
    const residents = names(n).map((_,i) => i);
    while (!t.done) {
      assert(++steps < 300);
      time += [3800,12000,7000,27000,60000][(steps+seed)%5];
      t.advance(time);
      for (const id of residents.slice()) {
        const v = t.view(id);
        assert.equal(v.players[0].name,'同学'+id);
        if (v.phase === 'end') {
          assert(v.rank && v.result);
          continue;
        }
        assert.equal(v.rank,null);
        assert(v.net.deadline > time);
        if (residents.length > 1 && v.round >= 3+seed%8 && id === seed%n) {
          assert(t.drop(id,time).ok);
          residents.splice(residents.indexOf(id),1);
          continue;
        }
        if (v.net.waiting || (steps+id)%3 === 0) continue;
        if (v.phase === 'prepare') {
          if (v.round === 1) for (const i of [0,1]) pass(t,id,'buy',i);
          pass(t,id,'start');
        } else if (v.phase === 'combat') pass(t,id,'finish');
        else if (v.phase === 'result') pass(t,id,'next');
        else pass(t,id,'pick',0);
      }
    }
    const ranks = residents.map(i => t.view(i).rank);
    assert(ranks.every(r => r >= 1 && r <= 8));
    assert.equal(new Set(ranks).size,ranks.length);
  }
});
