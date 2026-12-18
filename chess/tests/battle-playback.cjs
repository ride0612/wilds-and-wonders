'use strict';
// Integration checks using the same playback head as the client.
const assert = require('node:assert/strict');
for (const name of ['roster','rules','combat','league','tape']) require('../src/'+name+'.js');
const C = globalThis.Folio;
function check(r) {
  const tape = new C.Tape(JSON.parse(JSON.stringify(r)));
  const snapshot = () => tape.list.map(u => {
    const frame = tape.frame(u);
    const values = ['x','y','yaw','lift','size','attack','cast','dying','stun','hit','trail','walk','win']
      .map(k=>frame[k]);
    assert(values.every(Number.isFinite));
    return [u.uid,u.cell,u.hp,u.shield,u.mana,JSON.stringify(u.stats),...values];
  });
  const times = [0,.275,.55,1,r.time/2,r.time,tape.total];
  const forward = times.map(t=>{ tape.seek(t); return snapshot(); });
  assert.equal(tape.index,r.events.length);
  assert.equal(tape.overtime,r.time>=22);
  for (const u of tape.list) assert.deepEqual(u.stats,r.stats[u.uid]);
  for (let i=times.length-1;i>=0;--i) {
    tape.seek(times[i]);
    assert.deepEqual(snapshot(),forward[i]);
  }
  tape.seek(tape.total);
  assert.deepEqual(snapshot(),forward.at(-1));
}
let battles=0;
for (const difficulty of ['easy','normal','hard']) for (const seed of [0,77,4294967295]) {
  let g = C.newGame({seed,difficulty});
  function act(...args) {
    const result = C.act(g,...args);
    assert(result.ok,result.msg);
  }
  while (g.phase!=='end') {
    assert(g.round<=25);
    if (['draft','augment'].includes(g.phase)) act('pick',0);
    assert.equal(g.phase,'prepare');
    if (g.round===1) {
      act('buy',0);
      act('buy',1);
      act('combine',0,1);
      act('equip',0,23);
    }
    const p = g.players[0];
    if (p.bench.some(Boolean) && p.board.filter(Boolean).length<p.level) act('deploy');
    act('start');
    g = JSON.parse(JSON.stringify(g));
    assert(C.validGame(g));
    const pair = g.pairs.find(p=>p.a===0);
    assert.deepEqual(C.fight(g.players[0],C.foe(g),pair.seed),g.replay);
    check(g.replay);
    ++battles;
    act('finish');
    assert.equal(g.result.win,g.replay.winner===0);
    act('next');
  }
}
const team = tag => ({board:C.ids.map((id,i)=>({id,star:2,uid:tag+i,items:['spring']}))});
const r = C.fight(team('a'),team('b'),5), tape = new C.Tape(r);
const leap = r.events.find(e=>e.jump);
assert(leap);
assert(tape.seek(leap.duration/2).at(leap.uid).lift>140);
for (const e of r.events) if (e.hit) {
  const t = e.t+e.hit-e.travel;
  tape.seek(t);
  const u=tape.units.get(e.uid),frame=tape.frame(u);
  const broken=r.events.find(x=>x.uid===e.uid&&x.t>e.t&&x.t<t-1e-6&&['stun','death'].includes(x.type));
  if(broken){
    assert.equal(u.cutAt,broken.t);
    assert(frame[e.type]<.45,'a broken wind-up cannot reach its release pose');
  }else{
    assert.equal(u.cutAt,null);
    assert(Math.abs(frame[e.type]-.45)<1e-6);
  }
}
check(r);
console.log('battle playback OK, league battles:',battles);
