'use strict';
// Exercise production battle records and both drawing layers in plain Node.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
for(const file of ['roster','rules','combat','league','story','campaign','tape','effects'])require('../src/'+file+'.js');
const C=globalThis.Folio;
function battle(fixture){
  C.app={enter(){},hud:{clearTip(){}}};
  global.document={getElementById(){return {replaceChildren(){}}}};
  try{
    const {g,seed}=fixture.setup();
    return C.fight(g.players[0],g.pve,seed,true);
  }finally{
    delete global.document;
    delete C.app;
  }
}
const small=battle(require('./three-v-three.cjs'));
const crowd=battle(require('./crowd-fixture.cjs'));
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const source=digest([small,crowd]);
// A lightning stun at 2.35 prevents the 2.50 double slash. Death at
// 5.60 stops a stone leaving the hand at 5.70. A bolt already in the air
// at 11.75 must survive the caster's stun at 11.85.
const cutTape=new C.Tape(crowd);
cutTape.seek(2.355);
assert.equal(cutTape.units.get('B12').cutAt,2.35);
const broken=cutTape.frame(cutTape.units.get('B12')).cast;
assert(broken>0&&broken<.45);
cutTape.seek(2.52);
assert.equal(cutTape.frame(cutTape.units.get('B12')).cast,-1);
assert.equal(cutTape.fx.find(m=>m.e.uid==='B12'&&m.e.type==='cast').cutAt,2.35);
cutTape.seek(2.24);assert.equal(cutTape.units.get('B12').cutAt,null);
cutTape.seek(11.90);assert.equal(cutTape.units.get('B16').cutAt,null);
const bolt=cutTape.fx.find(m=>m.e.uid==='B16'&&m.e.t===11.55&&m.e.type==='attack');
assert(bolt&&bolt.cutAt==null);
require('../src/audio.js');
function cues(record,hz){
  const tape=new C.Tape(record),played=[];
  const hear=(event,u,pos)=>C.combatCue({sfx(key,pan){
    assert(Number.isFinite(pan)&&Math.abs(pan)<=.921);
    played.push([Number(event.t.toFixed(4)),event.uid,key,event.type]);
  }},event,u,pos,{x:610,zoom:2.75});
  for(let i=0;i<=Math.ceil(tape.total*hz);i++)tape.seek(i/hz,hear);
  const end=played.length;
  tape.seek(tape.total,hear);tape.seek(2.12,hear);
  assert.equal(played.length,end,'a pause or scrub must not resound old blows');
  return played.sort();
}
const heard=cues(crowd,60);
for(const hz of [15,30,90,120])assert.deepEqual(cues(crowd,hz),heard);
assert(!heard.some(([t,uid,k,phase])=>uid==='B26'&&t===5.70&&phase==='release'));
assert(heard.some(([t,uid,k,phase])=>uid==='B16'&&t===11.75&&phase==='release'));
assert(heard.some(([t,uid,k])=>uid==='A15'&&t===2.35&&k==='thunder'));
assert(heard.some(([t,uid,k])=>uid==='B18'&&t===2.55&&k==='cannon'));
assert(cues(small,60).some(([t,uid,k])=>uid==='A24'&&t===7.40&&k==='arrow'));
const eligible=e=>e.type==='cast'||e.amount&&(
  e.type==='damage'||e.type==='shield'||e.type==='heal'&&e.amount>=18);
const layout=r=>C.FX.captionLayout(r,()=>{});
const smallMap=layout(small),crowdMap=layout(crowd);
assert.equal(smallMap.size,small.events.filter(eligible).length);
assert(crowdMap.size<crowd.events.filter(eligible).length);
assert.deepEqual([...crowdMap],[...layout(crowd)]);
const peak={casts:0,figures:0};
for(const e of crowdMap.keys()){
  const visible=[...crowdMap].filter(([event,box])=>event.t<=e.t&&box.end>e.t);
  const casts=visible.filter(([event])=>event.type==='cast').length;
  peak.casts=Math.max(peak.casts,casts);
  peak.figures=Math.max(peak.figures,visible.length-casts);
}
assert(peak.casts<=4&&peak.figures<=13);
const fall=crowd.events.find(e=>e.type==='death');
const kill=crowd.events.find(e=>e.type==='damage'&&e.t===fall.t&&e.uid===fall.uid);
assert(kill&&crowdMap.has(kill),'show the finishing blow even in a crowd');

// Record the complete drawing commands, including styles. Check the state
// passed back to the caller with a non-default inherited opacity.
function recorder(){
  const ops=[],stack=[];
  function check(v){
    if(typeof v==='number')assert(Number.isFinite(v));
    if(typeof v==='string'&&v.startsWith('#'))assert(/^#[a-f\d]{6}([a-f\d]{2})?$/i.test(v),v);
  }
  const context=new Proxy({globalAlpha:.73},{
    get(o,k){
      if(k in o)return o[k];
      return (...args)=>{
        ops.push([k,...args]);args.forEach(check);
        if(k==='save')stack.push(o.globalAlpha);
        if(k==='restore'){assert(stack.length);o.globalAlpha=stack.pop();}
        if(k==='arc')assert(args[2]>=0,'invalid arc radius');
        if(k==='createRadialGradient')return {addColorStop(t,c){
          assert(t>=0&&t<=1);check(c);ops.push(['stop',t,c]);
        }};
      };
    },
    set(o,k,v){
      check(v);
      if(k==='globalAlpha')assert(v>=0&&v<=1);
      o[k]=v;ops.push([k,v]);return true;
    }
  });
  return {context,finish(){
    assert.equal(stack.length,0);assert.equal(context.globalAlpha,.73);
    return ops;
  }};
}
const glow=recorder();
C.FX.bubble(glow.context,32,32,24,'#80dfff');
C.FX.aura(glow.context,0,0,30,'#ffaa77',.85,.47);
glow.finish();
function capture(tape,t,{low=false,motion=true,shift='',amounts=true}={}){
  const under=recorder(),over=recorder(),words=recorder();
  tape.seek(t);
  const project=uid=>{
    const p=tape.at(uid),dx=uid===shift?19:0;
    return [1,-1].map(s=>[{x:p.x+12*s,y:p.y-52},{x:p.x+39*s+dx,y:p.y-68}]);
  };
  C.FX.drawFX(under.context,over.context,tape,low,project,motion);
  const labels=tape.data===small?smallMap:crowdMap;
  C.FX.combatText(words.context,tape,amounts,labels);
  const back=under.finish(),front=over.finish(),captions=words.finish();
  return {hash:digest([back,front,captions]),ops:back.length+front.length,
    words:captions.filter(k=>k[0]==='fillText').map(k=>k[1])};
}
function replay(r,stamps){
  for(const opts of [{},{low:true},{motion:false}]){
    const fresh=stamps.map(t=>capture(new C.Tape(r),t,opts).hash);
    const tape=new C.Tape(r);
    for(const rate of [30,120]){
      for(const [i,t] of stamps.entries()){
        for(let cursor=tape.time;cursor<t;cursor+=1/rate)tape.seek(cursor);
        assert.equal(capture(tape,t,opts).hash,fresh[i],rate+' Hz seek to '+t);
      }
    }
    for(let i=stamps.length-1;i>=0;i--){
      assert.equal(capture(tape,stamps[i],opts).hash,fresh[i],'rewind to '+stamps[i]);
    }
  }
}
replay(small,[.11,.47,3.33,4.84,4.85,5.11,7.41,7.55,7.79]);
replay(crowd,[.24,.62,1.09,2.15,2.43,2.6,2.76]);
for(const [shift,t] of [['A9',4.835],['B8',7.46],['A24',7.415]]){
  const tape=new C.Tape(small);
  assert.notEqual(capture(tape,t).hash,capture(tape,t,{shift}).hash,'projected weapon '+shift);
  const quiet=capture(tape,t,{motion:false});
  assert.equal(quiet.hash,capture(tape,t,{motion:false,shift}).hash);
  const lite=capture(tape,t,{low:true}),full=capture(tape,t);
  assert(quiet.ops<lite.ops&&lite.ops<full.ops);
}
// The same launch, contact and recovery must work with one or two actual
// weapon segments. A foreshortened segment can project to a single point.
const pairs=new Set(['thorn','forge','tusk','ash','swift']);
const squad=(tag,rows)=>{
  const board=Array(28).fill(null);
  for(const [i,id,items=[]] of rows)board[i]={uid:tag+i,id,items,star:2};
  return {board};
};
for(const id of C.ids){
  const r=C.fight(squad('a',[[3,id,['spring','spring']],[2,'oak'],[4,'oak']]),
    squad('b',[[3,'oak'],[2,'oak'],[10,'oak'],[17,'oak']]),2);
  const e=r.events.find(e=>e.uid==='a3'&&e.type==='cast');
  assert(e,id+' must cast');
  const tape=new C.Tape(r);
  for(const t of [e.t+.17,e.t+e.hit-e.travel,e.t+e.hit,e.t+e.hit+.14]){
    tape.seek(t);
    for(const collapsed of [false,true]){
      const under=recorder(),over=recorder();
      const project=uid=>{
        const p=tape.at(uid),x=p.x,y=p.y-p.size*.76;
        const guard={x,y},hands=pairs.has(tape.units.get(uid).id)?[-1,1]:[1];
        return hands.map(s=>[guard,collapsed?guard:{x:x+63*s,y:y-17}]);
      };
      C.FX.drawFX(under.context,over.context,tape,false,project,true);
      under.finish();over.finish();
    }
  }
}
const labels=capture(new C.Tape(small),7.55,{amounts:false}).words;
assert(labels.includes(C.heroes.thorn.skill)&&labels.includes(C.heroes.moon.skill));
assert(!labels.some(s=>/\d/.test(s)));
assert.equal(digest([small,crowd]),source,'presentation must leave all combat events unchanged');
console.log('Ink FX seek, projected weapons, opacity and motion profiles OK. Crowd peaks',peak);
