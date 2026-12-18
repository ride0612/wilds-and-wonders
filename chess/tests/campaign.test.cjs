'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {act,plan} = require('./campaign-balance.cjs');
require('../src/tape.js');
const C = globalThis.Folio;
const clone = g => JSON.parse(JSON.stringify(g));
const inventory = p => p.board.concat(p.bench).filter(Boolean);
function refuse(g,...args) {
  const before = JSON.stringify(g);
  const r = C.campaignAct(g,...args);
  assert(!r.ok && r.msg,args.join(' '));
  assert.equal(JSON.stringify(g),before);
}
function verify(g) {
  assert.equal(C.validCampaign(g),true,JSON.stringify([g.round,g.phase,g.campaign]));
  assert.equal(g.players.length,1);
  assert.equal(g.opponent,'pve');
  assert.equal(C.foe(g),g.pve);
  assert.equal(!!g.campaign.scene,g.phase==='story');
  const p = g.players[0];
  assert.equal(p.rank,g.rank);
  const pool = {...g.pool};
  for (const u of inventory(p)) pool[u.id] += 3 ** (u.star-1);
  for (const id of p.shop) if (id) pool[id]++;
  if (g.phase === 'draft') for (const card of g.choices) pool[card.id]++;
  for (const id of C.ids) assert.equal(pool[id],C.poolSize(id),id);
}
function restore(g) {
  const loaded = clone(g);
  verify(loaded);
  return loaded;
}
function script(g,idx,byLine) {
  const old = C.lines(g), line = old[g.campaign.cursor];
  assert(line);
  if (line.options) {
    for (const op of [['skip'],['line'],['answer',-1],['answer',line.options.length]]) refuse(g,...op);
    const chosen = idx%line.options.length, option = line.options[chosen];
    const count = g.players[0].bag.length;
    act(g,'answer',chosen);
    assert.equal(g.campaign.choices[line.key],option.value);
    if (C.parts.includes(option.reward)) {
      assert.equal(g.players[0].bag.length,count+1);
      assert.equal(g.players[0].bag.at(-1),option.reward);
    }
  } else if (byLine) act(g,'line');
  else {
    const at = old.slice(g.campaign.cursor).find(v => v.options);
    act(g,'skip');
    if (at) assert.equal(C.lines(g)[g.campaign.cursor].key,at.key);
  }
}

test('story cursor, nested choices and conditions, gold and XP are granted once', () => {
  const intro = C.story.chapters[0].intro;
  try {
    C.story.chapters[0].intro = [
      ['n','a'],
      {key:'route',options:[{value:'left',reward:'gold',lines:[
        ['me','b'],{key:'inside',options:[{value:'north',reward:'xp',lines:[['n','c']]}]}
      ]}]},
      {when:'inside',eq:'north',lines:[['n','d']]},
      {when:'route',eq:'right',lines:[['n','wrong']]}
    ];
    let g = restore(C.newCampaign());
    act(g,'skip');
    assert.equal(g.campaign.cursor,1);
    refuse(g,'line');
    refuse(g,'skip');
    refuse(g,'answer','0');
    const gold = g.players[0].gold;
    act(g,'answer',0);
    assert.equal(g.players[0].gold,gold+6);
    refuse(g,'answer',0);
    act(g,'skip');
    g = restore(g);
    assert.equal(g.campaign.cursor,3);
    act(g,'answer',0);
    assert.equal(g.players[0].level,4);
    assert.equal(g.players[0].xp,2);
    assert.deepEqual(C.lines(g).filter(Array.isArray).map(x=>x[1]),['a','b','c','d']);
    assert.equal(g.campaign.cursor,4);
    verify(g);
    act(g,'skip');
    assert.equal(g.phase,'prepare');
    assert.deepEqual(C.lines(g),[]);
    verify(g);
  } finally { C.story.chapters[0].intro = intro; }
});

test('lost battle · depleted budget, automatic deployment, retry and later recovery', () => {
  const g = C.newCampaign({seed:25,difficulty:'hard'});
  const p = g.players[0];
  act(g,'skip');
  for (const s of [3,23]) act(g,'sell',s);
  refuse(g,'sell',25);
  for (const op of ['xp','xp','roll','roll']) act(g,op);
  act(g,'move',25,28);
  assert.equal(p.gold,0);
  const getPower = () => g.pve.board.find(Boolean).power;
  const power = getPower(), bag = p.bag.slice();
  act(g,'start');
  assert.equal(p.board.filter(Boolean).length,1);
  assert.equal(p.hp,C.maxHp);
  verify(g);
  act(g,'finish');
  assert(!g.result.win);
  assert.equal(p.gold,8);
  assert.equal(g.result.xp,0);
  assert.equal(p.hp,C.maxHp-g.result.damage);
  assert.deepEqual(p.bag,bag);
  const units = clone(inventory(p));
  refuse(g,'finish');
  verify(g);
  act(g,'next');
  assert.equal(g.history.length,0);
  assert.equal(g.phase,'prepare');
  assert.equal(g.round,1);
  assert.equal(g.campaign.retries,1);
  assert(getPower()<power);
  assert.deepEqual(inventory(p),units);
  verify(g);
  for (let i=0;i<12 && g.phase==='prepare';i++) {
    plan(g);
    for (const a of ['start','finish','next']) act(g,a);
  }
  assert.equal(g.campaign.scene,'outro');
  assert.equal(g.history.length,1);
  act(g,'skip');
  assert.equal(g.round,2);
  assert.equal(g.campaign.retries,0);
  verify(g);
});

test('campaign validation rejects missing decisions, forged inventory, replay and settlement', () => {
  const g = C.newCampaign({seed:11});
  function corrupt(...mutations) {
    for (const fn of mutations) {
      const bad = clone(g);
      fn(bad);
      assert.equal(C.validCampaign(bad),false,String(fn));
    }
  }
  for (const bad of [null,{},[],C.newGame(),0,'1']) assert.equal(C.validCampaign(bad),false);
  corrupt(h=>h.round=13,h=>h.campaign.scene=null,h=>h.campaign.cursor=999,
    h=>h.campaign.choices.patch='board',h=>h.campaign.gender='x',h=>h.campaign.retries=-1,
    h=>h.players.push({}),h=>h.players[0].board[3].star++,h=>h.players[0].bag.push('bad'),
    h=>h.players[0].board[25].uid=h.players[0].board[3].uid,h=>h.pool.oak++,
    h=>h.pve.board.find(Boolean).power=0,h=>h.rank=1);
  act(g,'skip');
  act(g,'buy',0);
  act(g,'buy',1);
  act(g,'start');
  verify(g);
  corrupt(h=>h.replay.events.pop() && (h.replay.events[0].t=-1),
    h=>delete h.replay.events.find(e=>e.type==='damage').amount,
    h=>h.replay.fighters[0].cell=56,h=>h.pending.pop(),h=>h.pending[0].income++,
    h=>h.pending[0].loot[0]='bad',h=>h.pairs[0].winner=1,h=>h.opponent=1);
  act(g,'finish');
  corrupt(h=>h.history.pop(),h=>h.result.income++,h=>h.result.win=false,h=>h.replay=null);
});

for (const [branch,companion] of ['wolf','oak','moon'].entries()) {
  test('twelve encounters · '+companion+' ending, save/load every phase', () => {
    const gender = branch===1 ? 'female' : 'male';
    let g = C.newCampaign({seed:branch*11+3,difficulty:['easy','normal','hard'][branch],gender});
    const phases = new Set(), scenes = new Set(), fights = new Set();
    let visits = 0, prepared;
    while (g.phase !== 'end') {
      assert(++visits < 550);
      g = restore(g);
      phases.add(g.phase);
      assert.equal(g.campaign.gender,gender);
      const p = g.players[0], part = C.story.chapters[g.round-1];
      assert.deepEqual(g.pve.board.filter(Boolean).map(u=>u.id).sort(),part.foes.slice().sort());
      const bosses = g.pve.board.filter(u=>u?.boss);
      assert.equal(bosses.length,Number(g.round%3===0));
      if (bosses.length) assert.equal(bosses[0].id,part.foes[0]);
      if (g.phase === 'story') {
        scenes.add(g.campaign.scene);
        refuse(g,'buy',0);
        if (g.campaign.scene === 'intro' && g.round>1)
          assert.deepEqual(inventory(p),prepared);
        if (g.campaign.scene === 'ending') {
          assert.equal(g.campaign.choices.companion,companion);
          assert.equal(C.lines(g)[0][1],C.story.endings[companion][0][1]);
        }
        const selected = C.lines(g);
        for (const cond of part[g.campaign.scene] || []) if (cond.when) {
          const shown = selected.includes(cond.lines[0]);
          assert.equal(shown,g.campaign.choices[cond.when]===cond.eq);
        }
        script(g,branch,branch===1);
      } else if (g.phase === 'augment') {
        const old = g.choices[1];
        act(g,'reroll',1);
        refuse(g,'reroll',1);
        assert.notEqual(g.choices[1],old);
        g = restore(g);
        act(g,'pick',branch);
        refuse(g,'pick',branch);
      } else if (g.phase === 'draft') {
        assert.equal(g.choices.length,9);
        const card = g.choices[branch];
        const picked = act(g,'pick',branch);
        assert.equal(picked.item,card.item);
        assert('merged' in picked);
        assert.equal(g.draftTaken.length,1);
      } else if (g.phase === 'prepare') {
        if (g.round===1 && !g.campaign.retries) {
          act(g,'buy',0);
          assert.equal(act(g,'buy',1).merged.star,2);
          act(g,'combine',1,0);
          act(g,'equip',0,23);
          act(g,'lock');
        }
        plan(g);
        const replayed = clone(g), old = clone(g.players);
        act(g,'start');
        act(replayed,'start');
        assert.equal(JSON.stringify(replayed),JSON.stringify(g));
        assert.deepEqual(g.players,old);
      } else if (g.phase === 'combat') {
        const tape = new C.Tape(g.replay);
        tape.seek(tape.total);
        for (const actor of tape.list) assert.equal(actor.stats.damage,g.replay.stats[actor.uid].damage);
        const gold = p.gold, hp = p.hp;
        refuse(g,'next');
        refuse(g,'start');
        act(g,'finish');
        assert.equal(p.gold,gold+g.result.income);
        assert.equal(p.hp,hp-g.result.damage);
        assert.equal(g.result.win,g.replay.winner===0);
        refuse(g,'finish');
      } else if (g.phase === 'result') {
        const win = g.result.win;
        prepared = clone(inventory(p));
        if (win) fights.add(g.round);
        act(g,'next');
        assert.equal(g.campaign.scene,win?'outro':null);
      }
    }
    verify(g);
    refuse(g,'next');
    assert.equal(g.rank,1);
    assert.equal(g.players[0].wins,12);
    assert.equal(g.round,12);
    assert.equal(g.history.length,12);
    assert.equal(fights.size,12);
    assert.equal(scenes.size,3);
    assert.equal(phases.size,6);
    assert.equal(g.players[0].augments.length,3);
    assert.equal(g.campaign.choices.companion,companion);
    for (const k of Object.keys(g.campaign.choices)) {
      const bad = clone(g);
      delete bad.campaign.choices[k];
      assert(!C.validCampaign(bad));
    }
  });
}

test('every decision path survives a JSON round-trip before and after each choice', () => {
  const paths = new Set();
  const keys = ['patch','voice','tow','companion'];
  for (const gender of ['female','male']) for (let path=0;path<24;path++) {
    let g = C.newCampaign({seed:path,difficulty:'normal',gender});
    const seen = [], branches = new Set();
    let steps = 0;
    while (g.phase !== 'end') {
      assert(++steps<180);
      if (g.phase === 'story') {
        const c = g.campaign;
        const script = C.lines(g);
        const node = script[c.cursor];
        for (const block of C.story.chapters[g.round-1][c.scene] || []) if (block.when) {
          const visible = c.choices[block.when] === block.eq;
          assert.equal(script.includes(block.lines[0]),visible);
          if (visible) branches.add(block.when);
        }
        if (node.options) {
          assert.equal(node.key,keys[seen.length]);
          const index = node.key==='companion' ? Math.floor(path/8) : (path >> seen.length)&1;
          g = restore(g);
          const after = clone(g);
          const r = act(g,'answer',index);
          act(after,'answer',index);
          assert.deepEqual(g,after);
          assert.equal(r.reward,node.options[index].reward);
          seen.push(node.key);
          g = restore(g);
          assert.equal(g.campaign.choices[node.key],node.options[index].value);
          refuse(g,'answer',index);
        } else act(g,'skip');
      } else if (g.phase==='prepare') {
        plan(g);
        act(g,'start');
        act(g,'finish');
        act(g,'next');
      } else act(g,'pick',0);
    }
    verify(g);
    assert.equal(g.campaign.gender,gender);
    assert.deepEqual(seen,keys);
    assert.deepEqual([...branches],keys.slice(0,3));
    paths.add(JSON.stringify([gender,g.campaign.choices]));
  }
  assert.equal(paths.size,48);
});
