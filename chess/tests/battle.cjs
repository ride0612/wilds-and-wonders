'use strict';
// Run from any directory with node chess/tests/battle.cjs
const assert = require('node:assert/strict');
for (const file of ['roster','rules','combat']) require('../src/'+file+'.js');
const C = globalThis.Folio;
function side(tag,rows,augments=[]) {
  const board = Array(28).fill(null);
  for (const [slot,id,star=1,items=[],power=1] of rows)
    board[slot] = {uid:tag+slot,id,star,items,power};
  return {board,augments};
}
const left = (rows,a) => side('a',rows,a);
const right = (rows,a) => side('b',rows,a);
const play = (rows,foes,perks,enemyPerks) => C.fight(left(rows,perks),right(foes,enemyPerks),2);
const at = (r,type,uid) => r.events.filter(e=>e.type===type && e.uid===uid);
const caused = (r,source,type,kind) => r.events.filter(e=>e.source===source && e.type===type && e.kind===kind);
const castGear = ['spring','spring'];
const opening = id => [3,id,2,castGear];
const heroTrial = id => play([opening(id),[2,'oak'],[4,'oak']],
  [[3,'oak',2],[2,'oak',2],[10,'oak',2],[17,'oak',2]]);
const duel = (items=[],perks=[],enemyItems=[],enemyPerks=[]) =>
  play([[3,'forge',2,items]],[[3,'oak',2,enemyItems]],perks,enemyPerks);

function rules() {
  assert.equal(C.ids.length,24);
  for (let a=0;a<56;a++) for (let b=0;b<56;b++) {
    const d = C.distance(a,b);
    assert(Number.isInteger(d) && d>=0);
    assert.equal(d===0,a===b);
    assert.equal(d,C.distance(b,a));
    assert.equal(d,C.distance(55-a,55-b));
    for (let c=0;c<56;c++) assert(d<=C.distance(a,c)+C.distance(c,b));
  }
  assert.equal(C.distance(24,32),1);
  assert.equal(C.distance(24,30),2);
  assert.equal(C.parts.length,6);
  const recipes = new Set();
  for (const x of C.parts) for (const y of C.parts) {
    const id = C.combine(x,y);
    assert(id && id===C.combine(y,x));
    assert.deepEqual(C.items[id].parts.slice().sort(),[x,y].sort());
    assert.equal(C.combine(x,id),null);
    recipes.add(id);
  }
  assert.equal(recipes.size,21);
  assert.equal(C.itemIds.length,27);
  for (const id of C.ids) {
    const h = C.heroes[id], unit = {id,star:1};
    assert(h.skill && h.fx && h.desc===C.skillText(unit));
    assert.doesNotMatch(h.desc,/undefined|NaN|\{/);
    assert.notEqual(h.desc,C.skillText({id,star:2}));
    for (const item of C.itemIds) {
      const fit = C.fitItem(item,id);
      assert(fit>=0 && fit<=1);
      const s = C.stats({...unit,items:[item]});
      assert.deepEqual(s.counts,{[item]:1});
      for (const mod of Object.keys(C.items[item].mods)) {
        const key = mod==='mp'?'startMana':mod;
        assert(s[key]>C.stats(unit)[key],id+' '+item+' '+key);
      }
    }
  }
  assert.equal(Object.keys(C.traits).length,12);
  for (const t of Object.values(C.traits)) {
    assert.equal(t.members.length,4);
    for (let n=1;n<=4;n++) {
      const p = left(t.members.slice(0,n).map((id,i)=>[i,id]).concat([[5,t.members[0],3]]));
      const bond = C.bonds(p.board).find(b=>b.id===t.id);
      assert.deepEqual(bond,{id:t.id,count:n,tier:n-1});
      const s = C.stats(p.board[0],p), h = C.heroes[t.members[0]], value = t.values[n-1];
      switch (t.id) {
        case 'grove': assert.equal(s.regen,value); break;
        case 'sun': assert.equal(s.shield,Math.round(s.hp*value/100)); break;
        case 'luna': assert.equal(s.crit,20+value); assert.equal(s.canCrit,n>1); break;
        case 'fold': assert.equal(s.startMana,Math.min(h.mana,h.startMana+value)); break;
        case 'guard': assert.equal(s.armor,h.armor+2*value); break;
        case 'ranger': assert(Math.abs(s.speed-h.speed*(1+2*value/100))<.001); break;
        case 'mage': assert.equal(s.spell,100+2*value); break;
        case 'duelist': assert.equal(s.hp,Math.round(h.hp*(1+2*value/100))); break;
        case 'rogue': assert.equal(s.vamp,2*value); break;
      }
    }
  }
  const p = left([[3,'oak'],[21,'arrow'],[22,'sage']],
    ['front','back','center','margin','solo','blank','proof','oracle','chorus','leech','cipher','rush','inkwell']);
  const a = C.stats(p.board[3],p), b = C.stats(p.board[21],p);
  assert.equal(a.hp,Math.round(925*1.38));
  assert.equal(a.armor,75);
  assert.equal(a.shield,Math.round(a.hp*.25));
  assert.equal(a.vamp,12);
  assert.equal(a.damageBoost,3);
  assert.equal(a.pierce,16);
  assert.equal(a.mpRegen,2);
  assert.equal(b.crit,66);
  assert.equal(b.spell,118);
  assert.equal(b.speed,1.45);
  assert.equal(b.atk,85);
  assert.equal(b.shield,0);
  assert.equal(C.stats({id:'oak',uid:'bench'},p).armor,40);
  assert.equal(C.stats({id:'oak',power:2}).hp,1850);
  assert.equal(C.stats({id:'oak',power:2}).atk,96);
  assert.match(C.skillText({id:'oak',power:2}),/400/);
}

function skills() {
  for (const id of C.ids) {
    const r = heroTrial(id), c = at(r,'cast','a3')[0];
    assert(c && c.fx===C.heroes[id].fx,id);
    const effects = r.events.filter(e=>e.source==='a3' && e.kind==='skill' &&
      Math.abs(e.t-c.t-c.hit)<1e-6);
    assert(effects.length,id+' impact missing');
    if (['frost','lion','shen','tusk'].includes(id))
      assert.equal(at(r,'stun',c.target)[0].duration,['frost','lion'].includes(id)?1.2:1.5);
    if (['oak','warden','fang','halo','tusk','lion','page'].includes(id))
      assert(effects.some(e=>e.type==='shield'),id);
    if (['sage','lyra','halo','thorn'].includes(id)) assert(effects.some(e=>e.type==='heal'),id);
    if (C.heroes[id].role==='rogue') {
      const jump = at(r,'move','a3')[0];
      assert(jump.jump && jump.t===0);
      assert.equal(C.distance(jump.to,27-17),1);
      assert.equal(c.target,'b17');
    }
    const expected = {oak:3,solar:3,knight:3,rime:3,lyra:3,warden:2,fang:2,falcon:3,
      frost:3,lion:3,ember:3,swift:2,shen:4,page:2,moon:1};
    if (expected[id]) assert.equal(c.targets.length,expected[id],id);
    if (id==='falcon') assert.deepEqual(effects.map(e=>e.amount),[300,228,174]);
  }
  const pierce = play([opening('arrow')],[[3,'oak'],[9,'oak']]);
  assert.deepEqual(at(pierce,'cast','a3')[0].targets,['b3','b9']);
  const page = play([opening('page')],[[3,'oak'],[17,'arrow'],[25,'falcon']]);
  assert.equal(at(page,'cast','a3')[0].targets[1],'b25');
  const immune = (gear,perks) => at(play([opening('tusk')],[[3,'oak',3,gear]],[],perks),'stun','b3');
  assert(immune(['boots']).every(e=>e.t>=8));
  assert(immune([],['proof']).every(e=>e.t>=8));
  assert.equal(immune(['citadel'])[0].duration,.9);
  assert.equal(immune(['citadel','citadel','citadel']).length,0);
  const moon = play([opening('moon')],[[3,'oak',1,[],.2],[20,'oak']]);
  const kill = at(moon,'death','b3')[0];
  const bars = at(moon,'state','a3');
  assert.equal(bars.find(e=>e.t===kill.t).mana-bars.filter(e=>e.t<kill.t).at(-1).mana,30);
  const wolf = play([[3,'wolf',2]],[[3,'oak',2],[4,'oak',2]]);
  assert(caused(wolf,'a3','heal','skill').length);
  const veil = caused(heroTrial('veil'),'a3','damage','skill');
  assert(veil.some(e=>e.amount===372));
}

// Recompute visible bars and the entire results table from public events.
function audit(r) {
  const units = Object.fromEntries(r.fighters.map(f=>[f.uid,{...f,until:0}]));
  const stats = Object.fromEntries(r.fighters.map(f=>[f.uid,
    {damage:0,taken:0,kills:0,heal:0,shield:f.shield,casts:0}]));
  const occupied = new Set(r.fighters.map(f=>f.cell));
  const dirty = new Set(), projectiles = new Set();
  const impact = (uid,target,t,kind) => [uid,target,Math.round(t*20),kind].join('/');
  let last = -1, states = false, overtime = 0;
  for (const e of r.events) {
    assert(e.t>=last && e.t<=r.time);
    if (last!==e.t) {
      assert.equal(dirty.size,0);
      states = false;
      last = e.t;
    }
    const u = units[e.uid], source = units[e.source];
    if (states) assert.equal(e.type,'state');
    switch (e.type) {
      case 'overtime':
        assert.deepEqual(e,{type:'overtime',t:22});
        ++overtime;
        break;
      case 'move':
        assert(u.hp>0 && u.until<=e.t && e.duration>0);
        assert.equal(e.from,u.cell);
        assert(!occupied.has(e.to) && e.to>=0 && e.to<56);
        if (e.jump) assert.equal(C.heroes[u.id].role,'rogue');
        else assert.equal(C.distance(e.from,e.to),1);
        occupied.delete(e.from);
        occupied.add(e.to);
        u.cell = e.to;
        break;
      case 'attack': case 'cast': {
        assert(u.hp>0 && u.until<=e.t && e.duration>0);
        assert(e.hit>0 && e.travel>=0 && e.travel<=e.hit);
        assert.equal(e.target,e.targets[0]);
        assert.equal(new Set(e.targets).size,e.targets.length);
        const cast = e.type==='cast';
        if (cast) {
          assert.equal(e.fx,C.heroes[u.id].fx);
          stats[u.uid].casts++;
        } else {
          assert(['arrow','bolt','slash'].includes(e.fx));
          assert.equal(e.travel===0,e.fx==='slash');
          assert(C.distance(u.cell,units[e.target].cell)<=C.heroes[u.id].range);
        }
        for (const id of e.targets) {
          assert(units[id].hp>0);
          projectiles.add(impact(e.uid,id,e.t+e.hit,cast?'skill':'attack'));
        }
        break;
      }
      case 'damage':
        assert(['skill','attack','item','trait','augment'].includes(e.kind));
        assert(u.hp>0 && u.side!==source.side && Number.isInteger(e.amount) && e.amount>0);
        if (['attack','skill'].includes(e.kind))
          assert(projectiles.delete(impact(e.source,e.uid,e.t,e.kind)));
        assert.equal(e.blocked,Math.min(u.shield,e.amount));
        u.hp -= e.amount-e.blocked;
        u.shield -= e.blocked;
        assert(u.hp>=0);
        stats[e.source].damage += e.amount;
        stats[e.uid].taken += e.amount;
        if (!u.hp) ++stats[e.source].kills;
        dirty.add(e.uid);
        break;
      case 'heal': case 'shield':
        assert(u.hp>0 && u.side===source.side && e.amount>0);
        u[e.type==='heal'?'hp':'shield'] += e.amount;
        assert(u.hp<=u.maxHp);
        stats[e.source][e.type] += e.amount;
        dirty.add(e.uid);
        break;
      case 'stun':
        assert(u.hp>0 && e.duration>0 && source.side!==u.side);
        u.until = Math.round((e.t+e.duration)*20)/20;
        dirty.add(e.uid);
        break;
      case 'death':
        assert.equal(u.hp,0);
        assert(occupied.delete(u.cell));
        u.until = 0;
        break;
      case 'state':
        states = true;
        assert.equal(e.hp,u.hp);
        assert.equal(e.shield,u.shield);
        assert(e.mana>=0 && e.mana<=u.maxMana);
        assert(Math.abs(e.stun-Math.max(0,u.until-e.t))<1e-6);
        dirty.delete(e.uid);
        break;
      default: assert.fail('Unknown event '+e.type);
    }
  }
  assert.equal(dirty.size,0);
  assert.equal(overtime,Number(r.time>=22));
  assert(r.time<=35 && r.time>=0);
  assert.deepEqual(r.stats,stats);
  const alive = [0,1].map(i=>Object.values(units).filter(u=>u.side===i && u.hp>0).length);
  assert.deepEqual(r.survivors,alive);
  assert.equal(r.winner,alive[0] && !alive[1]?0:alive[1] && !alive[0]?1:-1);
}

function effects() {
  const shots = r => caused(r,'a3','damage','attack');
  const attacks = r => at(r,'attack','a3');
  const firstMana = r => at(r,'state','a3')[0].mana;
  const base = duel();
  const gear = id => duel([id]);
  const perk = id => duel([],[id]);
  for (const [id,amount] of [['firepen',62],['arc',110]]) {
    const r = gear(id), procs = caused(r,'a3','damage','item');
    assert.equal(procs[0].t,shots(r)[2].t);
    assert.equal(procs[0].amount,amount);
  }
  const fruit = play([[3,'forge',2,['fruit']]],[[3,'knight',2]]);
  assert(shots(fruit).some(e=>e.amount===109 && !e.crit));
  assert.equal(gear('crest').stats.a3.shield,357);
  assert.equal(firstMana(gear('seal'))-firstMana(base),19);
  assert(attacks(gear('wings'))[2].t<attacks(base)[2].t);
  assert.equal(shots(gear('fan'))[1].amount,79);
  const clock = gear('clock');
  assert.equal(at(clock,'state','a3').find(e=>e.t===at(clock,'cast','a3')[0].t).mana,12);
  assert.equal(caused(gear('staff'),'a3','heal','item')[0].t,4);
  assert.equal(caused(gear('heart'),'a3','heal','item')[0].t,1);
  const lamp = gear('lantern');
  assert.equal(caused(lamp,'a3','damage','item')[0].t,caused(lamp,'b3','damage','attack')[4].t);
  assert.deepEqual(caused(gear('book'),'a3','damage','skill').map(e=>e.amount).slice(0,3),[276,312,348]);
  assert.equal(caused(gear('chalice'),'a3','shield','item').length,1);
  assert.equal(firstMana(gear('bell'))-firstMana(base),18);
  assert(at(gear('bell'),'attack','b3')[1].t>at(base,'attack','b3')[1].t);
  assert.equal(at(gear('spring'),'cast','a3')[0].t,1);
  assert(gear('eclipse').stats.a3.heal>0);
  assert(shots(duel([],[],['jade']))[0].amount<shots(duel([],[],['plate']))[0].amount);
  assert.equal(perk('bookmark').stats.a3.shield,286);
  assert(perk('leech').stats.a3.heal>0);
  assert(perk('last').stats.a3.heal>0 && shots(perk('last'))[0].amount>shots(base)[0].amount);
  assert(shots(perk('finish')).some(e=>e.amount===93));
  assert(attacks(perk('fury'))[6].t<attacks(base)[6].t);
  assert(attacks(perk('rush'))[1].t<attacks(base)[1].t);
  const memory = play([[3,'forge',2],[4,'forge',1,[],.14]],[[3,'knight',2],[4,'forge',2]],['memory']);
  assert.equal(caused(memory,'a4','heal','augment')[0].amount,71);
  const choir = play([opening('halo'),[22,'sage']],[[3,'oak']]);
  assert.equal(at(choir,'state','a22')[0].mana,29);
  const fire = play([[3,'forge',2],[22,'ember']],[[3,'oak',2]]);
  assert.equal(caused(fire,'a3','damage','trait')[0].t,shots(fire)[2].t);
  const cold = play([[3,'rime'],[22,'frost']],[[3,'oak',2]]);
  assert(at(cold,'attack','b3')[1].t>at(base,'attack','b3')[1].t);
  const critical = play([[0,'forge',2,['twin','twin','twin']]],[[6,'oak',2]],['margin']);
  assert(caused(critical,'a0','damage','skill').some(e=>e.crit));
  const exhausted = play([[3,'sage',1,castGear]],[[3,'oak']]);
  assert(at(exhausted,'cast','a3')[0].t>at(exhausted,'damage','a3')[0].t);
}

function stress() {
  const empty = left([]);
  assert.equal(C.fight(empty,empty,1).winner,-1);
  assert.equal(C.fight(empty,right([[0,'oak']]),0).winner,1);
  const wall = [[3,'oak',3,['citadel','citadel','heart']]];
  const timeout = play(wall,wall);
  assert.equal(timeout.time,35);
  assert.equal(timeout.winner,-1);
  audit(timeout);
  const ids = C.ids.map((id,i)=>[i,id]);
  audit(play(ids,ids));
  let seed = 472649;
  const pick = n => (seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n;
  const draw = list => list.splice(pick(list.length),1)[0];
  function make(tag,n) {
    const free = Array.from({length:28},(_,i)=>i), perks = Object.keys(C.augments);
    const rows = Array.from({length:n},()=>[draw(free),C.ids[pick(24)],1+pick(3),
      Array.from({length:pick(4)},()=>C.itemIds[6+pick(21)])]);
    return side(tag,rows,[draw(perks),draw(perks),draw(perks)]);
  }
  for (let i=1;i<=200;i++) {
    const a = make('a',1+pick(9)), b = make('b',1+pick(9));
    const before = JSON.stringify([a,b]), r = C.fight(a,b,i);
    assert.deepEqual(C.fight(a,b,i,false),{...r,events:[]});
    assert.deepEqual(C.fight(a,b,i),JSON.parse(JSON.stringify(r)));
    assert.equal(JSON.stringify([a,b]),before);
    audit(r);
  }
}

rules();
skills();
effects();
stress();
console.log('battle OK');
