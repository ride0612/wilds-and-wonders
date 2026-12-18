'use strict';
// Public render interface, no DOM or native dependencies. --preview is optional.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
for (const file of ['roster','rules','combat','tape','effects']) require('../src/'+file+'.js');
const C = globalThis.Folio;
const {drawFX,combatText} = C.FX;
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function checkCopy(){
  const h = Object.values(C.heroes), items=Object.values(C.items), augments=Object.values(C.augments);
  assert.equal(new Set(h.map(k=>k.skill)).size,24);
  for (const hero of h) {
    assert.equal(hero.skill,hero.signature);
    assert(hero.signature && hero.desc===C.skillText({id:hero.id}));
    for(const star of [1,2,3]){
      const unit={id:hero.id,star,items:['crown']};
      const desc=C.skillText(unit);
      assert(!/\{|NaN|undefined/.test(desc));
      for(const value of C._battleRules.skillValues(hero.id,C.stats(unit)))assert(desc.includes(value));
    }
  }
  assert.equal(new Set(items.map(k=>k.name)).size,27);
  assert.equal(new Set(augments.map(k=>k.name)).size,22);
  const copy = [h.map(k=>[k.desc,k.skill]),items,augments,Object.values(C.traits)];
  assert.doesNotMatch(JSON.stringify(copy),/无人机|光束|信标|陨火|重卫|游侠|术士|祈愿|斗士|古木|破页|折页|晨祷|锚定|稿酬|书签|连载|龙翼|火羽/);
  for (const t of Object.values(C.traits))assert.equal(t.name,C.traitNames[t.id]);
}

function canvasLog(){
  const ops=[], stack=[];
  let depth=0;
  const target={globalAlpha:1};
  function check(x){if(typeof x==='number')assert(Number.isFinite(x));}
  const context = new Proxy(target,{
    get(obj,key) {
      if (key in obj) return obj[key];
      return (...args)=>{
        args.forEach(check);
        ops.push([key,...args]);
        if(key==='save'){stack.push(obj.globalAlpha);depth++;}
        if(key==='restore'){assert(depth>0);depth--;obj.globalAlpha=stack.pop();}
        if(key==='ellipse')assert(args[2]>=0 && args[3]>=0);
        if(key.startsWith('create'))return {addColorStop(offset,c){check(offset);ops.push([offset,c]);}};
      };
    },
    set(obj,key,value){
      check(value);
      if(key==='globalAlpha')assert(value>=0 && value<=1);
      ops.push([key,value]);obj[key]=value;return true;
    }
  });
  return {context,ops,finish(){assert.equal(depth,0);assert.equal(target.globalAlpha,1);}};
}
function render(tape,time,low){
  tape.seek(time);
  const g=canvasLog(), under=canvasLog();
  drawFX(under.context,g.context,tape,low);combatText(g.context,tape,true);
  g.finish();under.finish();
  return g.ops.concat(under.ops);
}
function sample(id) {
  const side=(tag,rows)=>{
    const board=Array(28).fill(null);
    for(const [cell,kind,items=[]] of rows)board[cell]={id:kind,star:2,uid:tag+cell,items};
    return {board};
  };
  const r=C.fight(side('a',[[3,id,['spring','spring']],[2,'oak'],[4,'oak']]),
    side('b',[[3,'oak'],[2,'oak'],[10,'oak'],[17,'oak']]),2);
  const cast=r.events.find(e=>e.type==='cast' && e.uid==='a3');
  const attack=r.events.find(e=>e.type==='attack' && e.uid==='a3');
  assert(cast && attack,id);
  return {id,cast,attack,r};
}
const all=C.ids.map(sample);
function exercise(){
  for(const {id,cast,attack,r} of all){
    const before=digest(r);
    const tape=new C.Tape(r);
    for(const low of [false,true]){
      const stamp=cast.t+cast.hit-.055;
      const ops=render(tape,stamp,low);
      assert(ops.some(line=>line[0]==='fillText' && line[1]===C.heroes[id].skill));
      const times=[0,.22,cast.t,cast.t+cast.hit-.001,cast.t+cast.hit,cast.t+cast.hit+.17,
        cast.t+cast.hit+.54,attack.t+attack.hit-attack.travel*.5,r.time+.12];
      for(const time of times)render(tape,time,low);
      assert.equal(digest(render(tape,stamp,low)),digest(ops),id+' after seek');
    }
    assert.equal(digest(r),before);
  }
}

function preview(){
  const path=require('node:path'),fs=require('node:fs');
  const runtime=path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node');
  const {createCanvas}=require(require.resolve('@napi-rs/canvas',{paths:[__dirname,runtime]}));
  const width=354,height=232, sheet=createCanvas(width*4,height*6),g=sheet.getContext('2d');
  for(const [i,{id,r,cast}] of all.entries()){
    const tape=new C.Tape(r), h=C.heroes[id];
    const delta={arrow:-.10,solar:.035,frost:.046,ember:-.117,forge:.02,falcon:-.06,ash:.07,
      moon:-.13,rime:-.065,swift:-.055,shen:.09,thorn:.01,tusk:.02,knight:.02,page:.016};
    tape.seek(cast.t+cast.hit+(delta[id]??.18));
    tape.fx=tape.fx.filter(k=>k.e===cast);
    const self=cast.target===cast.uid;
    const p={x:self||h.fx==='nova'?177:69,y:169,size:69};
    const points=[{x:272,y:156,size:69},{x:182,y:107,size:69},{x:221,y:201,size:69}];
    tape.at=uid=>uid===cast.uid?p:points[cast.targets.indexOf(uid)%3];
    tape.fx[0].pos=p;
    g.save();g.translate(i%4*width,Math.floor(i/4)*height);g.beginPath();g.rect(0,0,width,height);g.clip();
    g.fillStyle='#17242e';g.fillRect(1,1,width-2,height-2);
    for(const point of new Set([p,...cast.targets.map(tape.at)])){
      const color=point===p?h.color:'#b4bdbb';
      C.FX.ellipse(g,point.x,point.y,35,14,'#080f18',color,1);
      C.FX.ellipse(g,point.x,point.y-53,9,9,color);
    }
    drawFX(g,g,tape,false);combatText(g,tape,false);
    C.FX.text(g,h.name,45,210,17,h.color,600,true);
    g.restore();
  }
  const file=path.resolve(__dirname,'../../.build/chess/battle-shuihu.jpg');
  fs.writeFileSync(file,sheet.toBuffer('image/jpeg',93));
}
// Optional migration check only. Intentional balance patches can change this
// digest, so the ordinary test suite does not freeze future gameplay changes.
function verifyBalance(){
  const hash=createHash('sha256');
  hash.update(JSON.stringify([
    ...Object.values(C.items).map(({id,mods,parts,index,suit})=>[id,mods,parts,index,suit]),
    ...Object.values(C.augments).map(({name,desc,...props})=>props),
    ...Object.values(C.traits).map(({id,values,members})=>[id,values,members])
  ]));
  for(let n=0;n<96;n++){
    const team=s=>({
      augments:Array.from({length:3},(_,k)=>Object.keys(C.augments)[(n+s+k*5)%22]),
      board:Array.from({length:9},(_,i)=>({
        uid:'u'+(i+s*10),id:C.ids[(i*5+n+s*9)%24],items:[C.itemIds[(n+2*i+s)%27]],star:1+(n+s+i)%3
      }))
    });
    hash.update(JSON.stringify(C.fight(team(0),team(1),n)));
  }
  assert.equal(hash.digest('hex'),'648f75adb814e6b096cae4fa866a6bf4b3d69c5235fa5e95c08b495db79026f2');
  console.log('Pre-migration mechanics and 96 battle replays match');
}
checkCopy();exercise();
if(process.argv.includes('--verify-baseline'))verifyBalance();
if(process.argv.includes('--preview'))preview();
console.log('24 signatures, 27 items, 22 augments, 528 playback frames OK');
