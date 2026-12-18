'use strict';
// No DOM, GPU or browser dependencies. Check presentation against the actual
// game rules, including a full bench swap and a combine in a full loadout.
const assert = require('node:assert/strict');
for (const file of ['roster','rules','combat','league','tape','effects']) require('../src/'+file+'.js');
const C = globalThis.Folio;
const fills = [], captions = [];
const context = (canvas,stage=false)=>new Proxy({canvas,globalAlpha:1},{
  get(obj,k){
    if(k in obj)return obj[k];
    return (...args)=>{
      for(const v of args)if(typeof v==='number')assert(Number.isFinite(v),k);
      if(stage&&k==='clearRect')fills.push(k);
      if(k==='fillText')captions.push(args);
      if(k==='createLinearGradient'||k==='createRadialGradient')return {addColorStop(){}};
    };
  }
});
const ink=context({},true);
globalThis.document={createElement(name){
  assert.equal(name,'canvas');
  const canvas={};const ctx=context(canvas);
  canvas.getContext=kind=>{assert.equal(kind,'2d');return ctx;};
  return canvas;
}};
const nodes={ground:{getContext:()=>ink},magic:{getContext:()=>ink},world:{},targets:{}};
C.V={$:id=>nodes[id],asset:id=>id,itemSrc:id=>id};
Object.assign(globalThis,{innerWidth:1280,innerHeight:720,devicePixelRatio:1,Image:class {naturalWidth=24;}});
require('../src/battle-light.js');
require('../src/stone.js');require('../src/patina.js');
require('../src/ground.js');
require('../src/board.js');
const b=new C.Board({grid:true,quality:'lite',items:true,numbers:true,motion:false});
const unit=(id,...items)=>({id,uid:id,star:2,items});
const p={board:Array(28).fill(null),bench:Array(9).fill(null),level:3,bag:['ink','heart','ink']};
p.board[3]=unit('oak','heart','citadel','plate');
p.board[23]=unit('arrow','heart','wings','book');
p.board[24]=unit('frost','prism');
p.bench[0]=unit('moon');
const foe={board:Array(28).fill(null)};
foe.board[3]=unit('forge');
foe.board[21]=unit('solar','clock');
foe.board[23]=unit('ember','clock');
const before=JSON.stringify([p,foe]);
b.plan(p,foe,true);
b.selected=28;b.over=7;
assert.equal(b.forecast().action,'deny');
b.over=3;
assert.equal(b.forecast().action,'swap');
assert.equal(b.forecast().origin,3);
assert.equal(b.forecast().range,C.heroes.moon.range);
p.level=4;b.over=7;
assert.equal(b.forecast().action,'move');
assert.equal(b.forecast().origin,7);
p.level=3;b.selected=-1;
for(let i=0;i<p.bag.length;i++){
  b.preview=p.bag[i];
  for(let slot=0;slot<37;slot++){
    b.over=slot;
    const view=b.forecast(),u=C.unitAt(p,slot),q=C.equipPreview(p,i,slot);
    assert.equal(view.action,!q.ok?'deny':q.combined?'combine':'equip');
    if(u)assert.equal(view.offers[slot].preferred,q.ok&&C.fitItem(q.item,u.id)>=8/9);
  }
}
b.preview='ink';b.over=23;
assert.equal(b.forecast().offers[23].preferred,false);
assert.equal(b.forecast().offers[3].combined,true);
assert.equal(b.forecast().offers[24].item,'eclipse');
assert.equal(b.forecast().offers[24].preferred,true);
b.drag=28;
assert.equal(b.forecast().action,'swap');
b.draw(1);const first=fills.length;
assert.equal(first,2);
for (let i=0;i<120;i++)b.draw(1+i/60);
assert.equal(fills.length,first,'settled lite frames should not repaint');
Object.values(b.sprites)[0].onload();
b.draw(3);assert.equal(fills.length,first+2,'a late sprite must repaint');
b.drag=-1;b.over=3;b.draw(3.25);
b.settings.grid=false;b.draw(3.5);
b.rescale();b.draw(3.75);
assert.equal(fills.length,first+8);
assert.equal(JSON.stringify([p,foe]),before);

const replay=C.fight(p,foe,187),raw=JSON.stringify(replay);
const tape=new C.Tape(replay);
b.combat(tape);b.draw(4);
const map=b.captions.positions;
assert(map.size>20);
for(const [e,box] of map){
  assert(box.x-box.rx>=244 && box.x+box.rx<=1367);
  assert(box.y-box.ry>=66 && box.y+box.ry<=605);
  assert(box.end>e.t);
}
const shot=t=>{
  captions.length=0;tape.seek(t);b.draw(4+t);
  return captions.slice();
};
const cast=replay.events.find(e=>e.type==='cast');
const stamp=cast.t+.17;
const snap=shot(stamp);
assert(snap.some(([s])=>s===C.heroes[tape.units.get(cast.uid).id].skill));
shot(tape.total);
assert.deepEqual(shot(stamp),snap);
captions.length=0;b.rescale();
assert.deepEqual(captions,snap,'resize preserves a paused frame');
assert.equal(b.captions.positions,map);
b.settings.items=false;shot(stamp);
assert.notEqual(b.captions.positions,map);
b.settings.items=true;
assert.deepEqual(shot(stamp),snap,'regenerating layout is deterministic');
assert.equal(JSON.stringify(replay),raw);
console.log('Stage OK. 111 equipment targets, 120 idle frames, '+map.size+' replay captions.');
