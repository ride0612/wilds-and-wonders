'use strict';
// Run from the project root with node chess/tests/martial-motion.cjs [--detail].
// Test the actual skinned actors. Timing is in combat phase, where .45 is
// release regardless of projectile flight time or replay speed.
const assert=require('node:assert/strict');
const T=require('../vendor/three.js');
require('../src/roster.js');
require('../src/figures.js');

const detail=process.argv.includes('--detail');
const {ids,figure}=globalThis.Folio;
const eps=1e-6,tau=Math.PI*2;
const world=(bone,p=new T.Vector3())=>p.clone().applyMatrix4(bone.matrixWorld);
const point=(edge,key='tip')=>world(edge.hand,edge[key]);
const forward=edge=>point(edge).sub(point(edge,'guard')).normalize();
const diff=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
let sockets=0,frames=0,maxSlide=0,peakRate=0;
for(const id of ids){
  const actor=figure(id,{detail}),mesh=actor.root.children[0];
  const bones=mesh.skeleton.bones,j=Object.fromEntries(bones.map(b=>[b.name,b]));
  const edges=actor.edges;
  assert.equal(edges.length,['thorn','ash','swift','forge','tusk'].includes(id)?2:1,id+' sockets');
  for(const edge of edges){
    assert(bones.includes(edge.hand));
    assert(edge.guard.distanceTo(edge.tip)>.09,id+' edge length');
    sockets++;
  }
  const pose=state=>{
    actor.pose(state);
    actor.root.updateMatrixWorld(true);
    frames++;
  };
  const snapshot=state=>{
    pose(state);
    return bones.flatMap(b=>b.matrixWorld.elements);
  };
  const close=(a,b,label)=>assert(diff(snapshot(a),snapshot(b))<eps,id+' '+label);
  const base={seed:8.17,time:3.917};
  for(const [action,rate] of [['idle',2.64],['walk',11.4],['win',8]]){
    const a={...base,[action]:1};
    close(a,{...a,time:a.time+tau/rate},action+' loop');
  }
  // At full stride, progress along the path alone selects the gait.
  const gait={...base,walk:1,stridePhase:.21};
  close(gait,{...gait,time:18,stridePhase:gait.stridePhase+tau},'stride phase');
  pose({...gait,stridePhase:0});
  assert(world(j.footL).y>world(j.footR).y+.1,id+' left swing');
  pose({...gait,stridePhase:Math.PI});
  assert(world(j.footR).y>world(j.footL).y+.1,id+' right swing');
  const mixed={...base,cast:.338,walk:.28,stridePhase:.34,hit:.48};
  const sampled=snapshot(mixed);
  pose({dead:.9});
  pose({win:1});
  pose({attack:.2});
  assert.deepEqual(snapshot(mixed),sampled,id+' random access');
  pose(base);
  const standing=world(j.hips),rear=world(j.footR),front=world(j.footL);
  pose({...base,dead:.285});
  assert(world(j.hips).y<standing.y-.045,id+' knees yield');
  // Stress interrupted animations independently of the campaign timeline.
  pose({...base,dead:.59,cast:.6,hit:1});
  mesh.computeBoundingBox();
  assert(mesh.boundingBox.min.y*mesh.scale.y>-.025,id+' interrupted cast floor');
  const moving={...base,walk:.526,stridePhase:.77,hit:.271};
  for(const [action,duration] of [['attack',.35],['cast',.6]]){
    close(base,{...base,[action]:0},action+' entry');
    close(base,{...base,[action]:1},action+' exit');
    for(const u of [0,1])close(moving,{...moving,[action]:u},action+' moving boundary '+u);
    const previous=bones.map(b=>b.quaternion.clone());
    const n=120,at=u=>pose({time:base.time+duration*u,seed:base.seed,[action]:u});
    for(let i=0;i<=n;i++){
      const u=i/n;
      at(u);
      const slide=rear.distanceTo(world(j.footR));
      assert(slide<eps,id+' rear boot '+u+' slide '+slide);
      maxSlide=Math.max(maxSlide,slide);
      if(u===.45){
        assert(Math.abs(world(j.footL).y-front.y)<eps,id+' plant before release');
        if(j.shaft)assert(point(edges[0]).z>1.15,id+' reaches forward');
        if(['arrow','rime','moon','ember'].includes(id)){
          assert(forward(edges[0]).z>.99,id+' projectile heading');
        }
        if(id==='thorn'&&action==='cast'){
          const upper=point(edges[0]),lower=point(edges[1]);
          assert(upper.x>lower.x&&upper.y>lower.y+.2,'separate crossing cuts');
        }
      }
      if(j.draw&&u>=.284&&u<=.391)
        assert(world(j.draw).distanceTo(world(j.palmL))<eps,id+' drawing hand');
      if(id==='moon'||id==='ember'){
        const stock=id==='moon'?new T.Vector3(0,.162,-.256):new T.Vector3(0,.165,-.533);
        const barrel=new T.Line3(world(j.palmR,stock),point(edges[0]));
        const head=world(j.head);
        const gap=barrel.closestPointToPoint(head,true,new T.Vector3()).distanceTo(head);
        assert(gap>(id==='moon'?.225:.32),id+' stock clearance '+gap);
      }
      for(let k=0;k<bones.length;k++){
        const q=bones[k].quaternion,rate=i?q.angleTo(previous[k])*n:0;
        assert(rate<30,id+' '+action+' '+bones[k].name+' turn rate '+rate+' at '+u);
        peakRate=Math.max(peakRate,rate);
        previous[k].copy(q);
      }
    }
    if(id==='ember'||id==='moon'){
      at(.45);
      const muzzle=point(edges[0]);
      at(.537);
      assert(point(edges[0]).z<muzzle.z-.045,id+' recoil');
    }
  }
  actor.dispose();
}
console.log('PASS',ids.length,detail?'gallery':'board','rigs,',sockets,'weapon sockets,',frames,
  'poses. Rear boot drift',maxSlide.toExponential(2),'peak joint rate',peakRate.toFixed(2),'rad/phase');
