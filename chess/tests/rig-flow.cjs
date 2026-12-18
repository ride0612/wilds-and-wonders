'use strict';
// node chess/tests/rig-flow.cjs [--detail]
// Exercise the actor in joint space. The replay and camera checks live in
// motion-continuity.cjs, including turns and interruptions in actual fights.
const assert=require('node:assert/strict');
const T=require('../vendor/three.js');
require('../src/roster.js');
require('../src/figures.js');
const {figure,ids}=globalThis.Folio;
const detail=process.argv.includes('--detail'),eps=1e-6;
const origin=bone=>new T.Vector3().setFromMatrixPosition(bone.matrixWorld);
const position=(bone,point)=>point.clone().applyMatrix4(bone.matrixWorld);
const sole=new T.Vector3(0,-.09,-.046);
let frames=0,matched=0,maxDrift=0,clearance=0;
for(const id of ids){
  const actor=figure(id,{detail}),mesh=actor.root.children[0];
  const bones=mesh.skeleton.bones,j=Object.fromEntries(bones.map(b=>[b.name,b]));
  const shadow=actor.sampler();
  assert.equal(actor.sampler(),shadow);
  assert.equal(shadow.root.parent,null);
  shadow.root.traverse(o=>assert(!o.isMesh&&!o.material&&!o.skeleton,id+' sample allocated a drawable'));
  assert.equal(shadow.edges.length,actor.edges.length);
  const snapshot=()=>bones.flatMap(b=>b.matrixWorld.elements);
  const pose=(state,rig=actor)=>{
    rig.pose(state);rig.root.updateMatrixWorld(true);frames++;
  };
  function same(a,b,label){
    pose(a);const before=snapshot();
    pose(b);const after=snapshot();
    assert(before.every((x,i)=>Math.abs(x-after[i])<eps),id+' '+label);
  }
  const rest={time:2.761,seed:5.42};
  const mixed={...rest,walk:.38,stridePhase:1.72,hit:.41,hitLag:.19,hitSide:-.8,hitBack:.6,turn:.47};
  // Switching between a normal blow and a skill preserves the guard. Every
  // active channel, including the string, must release on cancellation.
  const link={...mixed,chain:1,exchange:0};
  same({...link,attack:1},{...link,cast:0},'attack to cast');
  same({...link,cast:1},{...link,attack:0},'cast to attack');
  for(const key of ['attack','cast'])for(const u of [.07,.218,.344,.438]){
    same(mixed,{...mixed,[key]:u,cutPhase:u,actionWeight:0},key+' cancelled at '+u);
    const state={...mixed,[key]:u,actionWeight:.43,cutPhase:u-.04,chain:.28,exchange:.21};
    pose(state);
    if(j.shaft)for(const sign of [-1,1]){
      if(id==='oak'&&sign>0)continue;
      const point=position(j.shaft,new T.Vector3(0,-sign*.184,0));
      const drift=point.distanceTo(origin(sign<0?j.palmR:j.palmL));
      maxDrift=Math.max(maxDrift,drift);
      assert(drift<eps,id+' grip during a blend');
    }
  }
  // Check the visible joints stay untouched when sampling the past.
  for(const rig of [actor,shadow]){
    rig.root.position.set(118,0,-81);rig.root.rotation.y=.72;rig.root.scale.setScalar(83);
  }
  for(const state of [mixed,{...mixed,cast:.416},{...mixed,land:.83},{...rest,dead:.52}]){
    pose(state);pose(state,shadow);
    for(const [i,e] of actor.edges.entries()){
      const other=shadow.edges[i];
      assert.notEqual(e.hand,other.hand);
      for(const k of ['guard','tip']){
        assert(position(e.hand,e[k]).distanceTo(position(other.hand,other[k]))<eps,id+' historical '+k);
        matched++;
      }
    }
    const before=snapshot();
    pose({dead:.87},shadow);actor.root.updateMatrixWorld(true);
    assert.deepEqual(snapshot(),before,id+' history modified the live actor');
  }
  actor.root.position.setScalar(0);actor.root.rotation.y=0;actor.root.scale.setScalar(1);
  pose(rest);
  const y=origin(j.hips).y,heels=()=>[j.footL,j.footR].map(b=>position(b,sole).y);
  const neck=j.head.quaternion.clone(),cloth=j.cape.quaternion.clone();
  pose({...rest,air:1,walk:.46});
  assert(Math.min(...heels())>.03,id+' leap');
  pose({...rest,land:1});
  assert(origin(j.hips).y<y-.062&&heels().every(h=>Math.abs(h)<eps),id+' landing');
  pose({...rest,hit:.86,hitLag:0,hitBack:0,hitSide:-1});
  const left=origin(j.hips).x;
  pose({...rest,hit:.86,hitLag:0,hitBack:0,hitSide:1});
  assert(origin(j.hips).x>left+.06,id+' directional weight shift');
  pose({...rest,hit:0,hitLag:.85});
  assert(Math.abs(origin(j.hips).y-y)<eps,id+' pelvis not settled');
  assert(neck.angleTo(j.head.quaternion)>.05&&cloth.angleTo(j.cape.quaternion)>.05,id+' follow-through');
  for(const walk of [.55,.8,1])for(let k=0;k<48;k++){
    pose({...rest,walk,stridePhase:k*Math.PI/24});
    const low=Math.min(...heels());
    clearance=Math.max(clearance,low);
    assert(low>-.01&&low<.03,id+' gait clearance '+low);
  }
  if(['oak','halo','solar','lyra','frost','rime','shen','fang'].includes(id)){
    // A side hit can push Lu Zhishen's staff down. A landing combined
    // with a first step used to force the long robe fronts through stone.
    for(const state of [
      {hit:1,hitLag:.89,hitSide:-.97,hitBack:-.24},
      {land:.83,turn:-.85,cast:.17},
      {land:.83,turn:-.85,cast:.46}
    ]){
      pose({...rest,...state});
      mesh.computeBoundingBox();
      const floor=mesh.boundingBox.min.y*mesh.scale.y;
      assert(floor>-.025,id+' mixed pose floor '+floor);
    }
  }
  if(id==='forge'){
    // A late interruption leaves less than half a turn ahead. As the arms
    // lose their drive the axes must not whip back the way they came.
    let last,travel=0;
    for(let i=0;i<=12;i++){
      const t=i/12,cutPhase=.322;
      pose({...rest,cast:cutPhase+.057*(1-Math.exp(-3.6*t)),cutPhase,actionWeight:1-t*t*(3-2*t)});
      const yaw=j.hips.rotation.y;
      if(i){
        const d=Math.atan2(Math.sin(yaw-last),Math.cos(yaw-last));
        assert(d>=-eps&&d<.5,'axe reversal after late interruption');
        travel+=d;
      }
      last=yaw;
    }
    assert(travel>1&&travel<Math.PI,'complete the shorter arc');
  }
  actor.dispose();
}
console.log('PASS',ids.length,detail?'gallery':'board','actors,',frames,'poses,',matched,
  'historical socket checks. Grip drift',maxDrift.toExponential(2),'heel clearance',clearance.toFixed(4));
