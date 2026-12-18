'use strict';
// Inspect actual skinned vertices, including turns that close the eyes or roll
// the head against the shoulder. Run with node chess/tests/portrait-form.cjs.
const assert=require('node:assert/strict');
const T=require('../vendor/three.js');
require('../src/roster.js');
require('../src/figures.js');
const {ids,figure}=globalThis.Folio;
const TAU=Math.PI*2;
let poses=0,loops=0,eyes=0;

for(const detail of [false,true])for(const id of ids){
  const actor=figure(id,{detail}),mesh=actor.root.children[0];
  const {skinIndex,skinWeight,position}=mesh.geometry.attributes;
  const bones=mesh.skeleton.bones,idx=name=>bones.findIndex(x=>x.name===name);
  const neck=idx('spine'),head=idx('head'),lid=idx('lids');
  const label=id+(detail?' exhibit':' board');
  const bands=new Map(),sockets=[[],[]];
  for(let i=0;i<position.count;i++){
    if(skinIndex.getX(i)===neck&&skinIndex.getY(i)===head){
      const weight=skinWeight.getY(i);
      if(!bands.has(weight))bands.set(weight,[]);
      bands.get(weight).push(i);
    }
    if(detail&&skinIndex.getX(i)===lid)sockets[Number(position.getX(i)>0)].push(i);
  }
  const weights=[...bands.keys()].sort((a,b)=>a-b);
  assert(weights.length>=3&&weights[0]<.3&&weights.at(-1)>.8,label+' neck transition');
  const rings=weights.map(w=>bands.get(w));
  for(const ring of rings)assert(ring.length>=8&&ring.length%4===0,label+' neck section');
  const inverse=new T.Matrix4();
  function pose(state){
    actor.pose(state);actor.root.updateMatrixWorld(true);
    inverse.copy(bones[head].matrixWorld).invert();poses++;
  }
  const vertex=i=>mesh.applyBoneTransform(i,new T.Vector3().fromBufferAttribute(position,i))
    .applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);
  pose({});
  const centers=rings.map(ring=>new T.Box3().setFromPoints(ring.map(vertex)).getCenter(new T.Vector3()));
  for(let i=1;i<centers.length;i++)assert(centers[i].y>centers[i-1].y,label+' weights progress towards skull');

  // A ring must retain two independent diameters through a stagger or fall.
  const orientation=(ring)=>{
    const n=ring.length/4;
    const a=vertex(ring[0]).sub(vertex(ring[2*n]));
    const b=vertex(ring[n]).sub(vertex(ring[3*n]));
    return a.cross(b);
  };
  const rest=rings.map(orientation);
  for(const axis of rest)assert(axis.length()>.011,label+' neck diameter');
  for(let i=0;i<=16;i++){
    const f=i/16;
    for(const state of [{walk:1,time:TAU*f/11.4},{cast:f},{attack:f,hit:f},
      {dead:f,cast:f,hit:1},{win:1,time:TAU*f/8}]){
      pose(state);
      rings.forEach((ring,j)=>{
        const axis=orientation(ring);
        assert(axis.length()>.56*rest[j].length(),label+' collapsed neck ring');
        assert(axis.dot(rest[j])>0,label+' inverted neck ring');
        loops++;
      });
    }
  }

  if(detail){
    const blink=t=>{
      pose({time:t});
      return sockets.map(v=>new T.Box3().setFromPoints(v.map(vertex)));
    };
    const open=blink(0),shut=blink(.679*TAU/2.64);
    const hinge=bones[lid].position.y;
    for(const [side,box] of open.entries()){
      const closed=shut[side],width=box.max.x-box.min.x;
      const height=box.max.y-box.min.y;
      assert(width>.035&&height>.018,label+' missing eyelid');
      assert(box.min.y<hinge&&box.max.y>hinge,label+' lid origin');
      assert(Math.max(Math.abs(closed.max.y-hinge),Math.abs(closed.min.y-hinge))<.04*height,label+' lid closure');
      assert(Math.abs(closed.max.x-closed.min.x-width)<1e-6,label+' blink width');
      eyes++;
    }
    assert(open[0].max.x<0&&open[1].min.x>0,label+' separated eyes');
    assert.deepEqual(blink(0),open,label+' eyelid rewind');
  }
  actor.dispose();
}
console.log('PASS',ids.length,'heroes at two qualities,',poses,'poses,',loops,'neck sections,',eyes,'eyelid checks');
