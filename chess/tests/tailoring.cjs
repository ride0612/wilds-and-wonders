'use strict';
// Both cuts of a garment must follow the adjoining joints. A fully rigid
// attachment can pass the ordinary weight-sum and pose-recovery checks.
const assert=require('node:assert/strict');
require('../tools/views.cjs')();
const T=require('../vendor/three.js');
require('../src/roster.js');
require('../src/figures.js');
const {figure,ids}=globalThis.Folio;
let checked=0;
for(const detail of [false,true])for(const id of ids){
  const rig=figure(id,{detail}),mesh=rig.root.children[0];
  const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
  const {bones,boneInverses}=mesh.skeleton;
  const tag=id+' '+(detail?'gallery':'board');
  const seams=new Map(),q=new T.Vector3();
  let tip=0,pointWidth=0;
  for(let i=0;i<position.count;i++){
    const j=skinIndex.getX(i),name=bones[j].name,w=skinWeight.getY(i);
    if(w>.05&&w<.95){
      const seam=name+' '+bones[skinIndex.getY(i)].name;
      seams.set(seam,(seams.get(seam)||0)+1);
    }
    // Check in the bolt's bind frame. Rotating the blade around a parent
    // axis once placed the whole broadhead beside the shaft at release.
    if(name==='bolt'){
      q.fromBufferAttribute(position,i).applyMatrix4(boneInverses[j]);
      tip=Math.max(tip,q.z);
      if(q.z>.55)pointWidth=Math.max(pointWidth,Math.hypot(q.x,q.y));
    }
  }
  if(id==='moon'){
    assert(tip>.69,tag+' missing broadhead');
    assert(pointWidth>.019&&pointWidth<.045,tag+' broadhead alignment');
  }
  for(const side of ['L','R']){
    const pairs=[['upperArm'+side,'forearm'+side],['forearm'+side,'palm'+side],
      ['thigh'+side,'shin'+side],['hem','thigh'+side]];
    if(id==='wolf'||id==='moon')pairs.push(['spine','upperArm'+side]);
    for(const pair of pairs){
      const seam=pair.join(' ');
      assert(seams.get(seam)>=6,tag+' missing transition '+seam);
      checked++;
    }
  }
  // Large sleeve linings approach the floor between usual fall keyframes.
  if(['frost','solar','halo','lyra','fang'].includes(id)){
    for(let n=23;n<=64;n++){
      rig.pose({dead:n/64});
      rig.root.updateMatrixWorld(true);
      mesh.computeBoundingBox();
      const lo=mesh.boundingBox.clone().applyMatrix4(mesh.matrixWorld).min.y;
      assert(lo>-.025,tag+' sleeve floor '+n+'/64 '+lo);
    }
  }
  rig.dispose();
}
console.log('PASS',checked,'garment transitions, seated crossbow tip and wide sleeve clearance');
