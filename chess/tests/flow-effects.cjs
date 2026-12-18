'use strict';
// Run from the project root with node chess/tests/flow-effects.cjs.
// Exercise the projection and the complete drawing commands in Node. These
// samples test continuity and seek behavior, not GPU time or display FPS.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
require('../vendor/three.js');
for(const file of ['roster','rules','combat','league','story','campaign','tape','figures','effects'])
  require('../src/'+file+'.js');
const C=globalThis.Folio;
C.V={};
require('../src/board.js');
C.CourtLight.dress=()=>{};
const hash=a=>createHash('sha256').update(JSON.stringify(a)).digest('hex');
function battle(fixture){
  C.app={enter(){},hud:{clearTip(){}}};
  global.document={getElementById:()=>({replaceChildren(){}})};
  try{
    const {g,seed}=fixture.setup();
    return C.fight(g.players[0],g.pve,seed,true);
  }finally{delete global.document;delete C.app;}
}
const small=battle(require('./three-v-three.cjs')),large=battle(require('./crowd-fixture.cjs'));
const original=hash([small,large]);
function board(replay){
  const b=Object.create(C.Board.prototype),tape=new C.Tape(replay),actors=new Map();
  for(const f of tape.list){
    const a=C.figure(f.id);
    a.mat=a.root.children[0].material;
    actors.set(f.uid,a);
  }
  // Let Board.models pose and project the real skeleton. Only GPU submission
  // and the lighting uniforms have no role in this test.
  Object.assign(b,{tape,actors,active3D:()=>true,radiance:{illuminate(){}},renderer:{
    render(){for(const a of actors.values())if(a.root.visible)a.root.updateMatrixWorld(true);}
  }});
  return b;
}
function canvas(){
  const output=[],stack=[];
  let ops=0;
  const note=(name,...args)=>{
    ops++;
    for(const x of args)if(typeof x==='number')assert(Number.isFinite(x),name+' non-finite');
    output.push([name,...args]);
  };
  const gradient={addColorStop:(...p)=>note('stop',...p)};
  const context=new Proxy({globalAlpha:.84},{
    get(o,k){
      if(k in o)return o[k];
      return o[k]=(...args)=>{
        note(k,...args);
        if(k==='save')stack.push(o.globalAlpha);
        if(k==='restore'){assert(stack.length);o.globalAlpha=stack.pop();}
        if(k==='createRadialGradient')return gradient;
      };
    },
    set(o,k,v){
      if(k==='globalAlpha')assert(v>=0&&v<=1,'invalid alpha');
      note(k,v);
      o[k]=v;return true;
    }
  });
  return {context,output,end(){assert.equal(stack.length,0);assert.equal(context.globalAlpha,.84);return ops;}};
}
let samples=0,aligned=0,peakKnots=0,tipTests=0,maxError=0;
function capture(b,time,{only,shift=0,past=0,lite=false,quiet=false}={}){
  const t=b.tape.seek(time),over=canvas(),under=canvas(),history=[];
  b.models(t.list.map(u=>t.frame(u)),time,0,-1);
  const tip=uid=>b.bladeEdges(uid);
  const readonly=Object.create(t);
  if(only){
    readonly.fx=t.fx.filter(({e})=>e===only);
    assert.equal(readonly.fx.length,1);
    if(!lite&&tip(only.uid)){
      assert.deepEqual(tip(only.uid),b.bladeEdges(only.uid,time),'visible vs sampled edge');
      ++aligned;
    }
  }
  const before=only&&tip(only.uid);
  function project(uid,s){
    if(lite)return null;
    if(s!=null){
      assert(s<=time+.000001,'future projection');
      history.push(s);
    }
    const edges=b.bladeEdges(uid,s),dx=s==null?shift:past;
    return !dx||!edges?edges:edges.map(([guard,p])=>[guard,{x:p.x+dx,y:p.y}]);
  }
  C.FX.drawFX(under.context,over.context,readonly,lite,project,!quiet);
  if(only)assert.deepEqual(tip(only.uid),before,'sampling changed the visible pose');
  const commands=under.end()+over.end();
  ++samples;
  return {commands,history,front:over.output,digest:hash([under.output,over.output])};
}
const action=(r,uid,type,t)=>r.events.find(e=>e.uid===uid&&e.type===type&&e.t===t);
const spear=action(small,'A9','attack',.85),dual=action(small,'B8','cast',7.2);
const crossbow=action(small,'A24','cast',7.05);
const impact=e=>e.t+e.hit;
function sweep(b,e,span,count){
  const T=impact(e),only=e;
  const at=(t,opts)=>capture(b,T+t,{only,...opts});
  for(const q of [.41,.57,.73,.94,1]){
    const {front}=at((q-1)*span);
    const heads=[];
    for(let i=0;i<front.length;i++){
      if(front[i][0]!=='moveTo')continue;
      let n=0;
      while(front[i+1+n]?.[0]==='lineTo')++n;
      if(n>=22)heads.push(front[i+Math.floor(n/2)]);
    }
    for(const [,tip] of b.bladeEdges(e.uid)){
      const error=Math.min(...heads.map(([,x,y])=>Math.hypot(tip.x-x,tip.y-y)));
      assert(error<.001,'leading edge missed the sampled tip by '+error);
      ++tipTests;maxError=Math.max(maxError,error);
    }
  }
  const live=at(-.034);
  assert.notEqual(live.digest,at(-.034,{shift:17}).digest,'weapon tip must lead');
  assert.notEqual(live.digest,at(-.034,{past:21}).digest,'stroke must follow historical path');
  const released=at(.101);
  assert.equal(released.digest,at(.101,{shift:39}).digest,'recovery pulled the previous cut back');
  assert.notEqual(released.digest,at(.101,{past:11}).digest,'lost recorded contact');
  assert.equal(at(-.034,{lite:true}).history.length,0);
  assert.equal(at(-.034,{quiet:true}).history.length,0);
  const knots=new Set();
  for(let i=0;i<=60;i++){
    const t=-span+(span+.27)*i/60;
    const event=at(t);
    for(const x of event.history)knots.add(x);
  }
  peakKnots=Math.max(peakKnots,knots.size);
  assert.equal(knots.size,count+1,'time cache must only use fixed knots');
  // Inspect both sides of an interior sampling boundary. A knot appearing
  // during the swing must not re-fit or move the trail by a visible amount.
  for(let i=1;i<count;i++){
    const x=(i/count-1)*span;
    const points=d=>at(d).front.filter(([op])=>op==='moveTo'||op==='lineTo');
    const a=points(x-.0000002),z=points(x+.0000002);
    assert(a.length>12&&a.length===z.length,'sampling knot changed the contour');
    for(let j=0;j<a.length;j++)assert(Math.hypot(a[j][1]-z[j][1],a[j][2]-z[j][2])<.12,'knot jump');
  }
}
function ballistic(b,e,id){
  const launch=impact(e)-C.space.flightTime(e,id),at=(d,opts)=>capture(b,launch+d,{only:e,...opts});
  const before=at(-.045),after=at(.049);
  if(e.type==='cast')assert.notEqual(before.digest,at(-.045,{shift:18}).digest,'wind-up lost the hand');
  assert.deepEqual(after.history,[launch]);
  assert.equal(after.digest,at(.049,{shift:22}).digest,'projectile retraced recoil');
  assert.notEqual(after.digest,at(.049,{past:14}).digest,'shot does not use release position');
}
function checkReplay(b,times){
  const expected=times.map(time=>capture(b,time).digest);
  for(const hz of [15,60,144]){
    b.tape=new C.Tape(b.tape.data);
    for(const [i,time] of times.entries()){
      for(let t=b.tape.time;t<time;t+=1/hz)b.tape.seek(t);
      assert.equal(capture(b,time).digest,expected[i],hz+' Hz');
    }
  }
  for(let i=times.length-1;i>=0;i--)assert.equal(capture(b,times[i]).digest,expected[i],'rewind '+times[i]);
}
function dispose(b){for(const a of b.actors.values())a.dispose();}
const trio=board(small);
sweep(trio,spear,.112,4);
sweep(trio,dual,.184,5);
ballistic(trio,crossbow,'moon');
checkReplay(trio,[.73,1.013,1.05,1.129,3.331,4.84,4.91,7.398,7.463,7.55,7.737]);
dispose(trio);
const crowd=board(large);
checkReplay(crowd,[.36,.644,.75,.82,2.22,2.342,2.38,2.48,2.508,2.55,2.62,4.25,4.292,11.855]);
ballistic(crowd,action(large,'B18','cast',2.2),'ember');
const launched=action(large,'B16','attack',11.55);
ballistic(crowd,launched,'solar');
assert.equal(capture(crowd,11.90,{only:launched}).history.length,1,'stun cannot recall a launched bolt');
dispose(crowd);
// A visual projectile in a zero-travel skill must never get ahead of a
// cancelled attack. Interrupt after its nominal visual release but before
// the combat tick. Keep the charge and suppress the shell and the arrow.
for(const [id,fx] of [['ember','burst'],['arrow','ray']]){
  const owner='A24',e={...crossbow,fx,hit:.35,travel:0};
  const fighters=small.fighters.map(f=>f.uid===owner?{...f,id}:f);
  const replay={...small,fighters,events:[e]};
  const b=board(replay);
  ballistic(b,e,id);
  const stun={uid:owner,type:'stun',t:e.t+.28,duration:.5};
  b.tape=new C.Tape({...replay,events:[e,stun]});
  const warm=capture(b,e.t+.26,{only:e});
  assert(warm.commands>20&&warm.history.length===0);
  assert.equal(b.tape.fx.find(item=>item.e===e).aborted,true);
  assert.deepEqual(capture(b,e.t+.301,{only:e}).history,[stun.t]);
  assert.equal(capture(b,e.t+.412,{only:e}).history.length,0);
  dispose(b);
}
assert.equal(hash([small,large]),original);
console.log('Projected cuts, contact, launch, interruption, seek and 2D fallback passed.',{samples,aligned,peakKnots,tipTests,maxError});
