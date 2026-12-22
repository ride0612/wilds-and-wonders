'use strict';
// Offline geometry, skin and animation checks. No dependencies outside the game.
const assert=require('node:assert/strict');
require('../tools/views.cjs')();
const T=require('../vendor/three.js');
require('../src/roster.js');
const draft=process.argv.includes('--draft');
const detail=process.argv.includes('--detail');
require(draft?'../../.build/chess/figures-water.js':'../src/figures.js');
const {figure,ids}=globalThis.Folio;
const scene=new T.Scene();
const totals=[], signatures=new Set();
let samples=0,worst=0;
assert.equal(ids.length,24);
for (const id of ids) {
  if(draft&&!require('node:fs').existsSync('chess/art/turns/'+id+'.webp'))continue;
  const f=figure(id,{detail}), copy=figure(id,{detail});
  assert(f.root instanceof T.Group);
  scene.add(f.root,copy.root);
  const mesh=f.root.children[0], twin=copy.root.children[0];
  assert(mesh.isSkinnedMesh);
  assert.equal(mesh.geometry,twin.geometry);
  assert.notEqual(mesh.skeleton,twin.skeleton);
  assert.notEqual(mesh.material,twin.material);
  const g=mesh.geometry,a=g.attributes;
  const triangles=g.index.count/3;
  totals.push(triangles);
  signatures.add(require('node:crypto').createHash('sha256').update(a.position.array).digest('hex'));
  if(detail){
    assert(triangles>14000&&triangles<=65000,id+' gallery triangle budget');
    const board=figure(id);
    assert.notEqual(g,board.root.children[0].geometry,id+' separate battle mesh');
    board.dispose();
    const lids=mesh.getObjectByName('lids'),brows=mesh.getObjectByName('brows');
    assert(lids&&brows,id+' eyelids and brows');
    f.pose({time:.679*2*Math.PI/2.64});
    assert(lids.scale.y<.04,id+' blink');
    f.pose({time:0});
    assert.equal(lids.scale.y,1,id+' eyes reopen');
  }else assert(triangles>=4000&&triangles<14000,id+' triangle budget');
  for(const [key,attribute] of Object.entries(a)){
    assert.equal(attribute.count,a.position.count,id+' '+key);
    assert(attribute.array.every(Number.isFinite),id+' '+key);
  }
  for(const idx of g.index.array) assert(idx<a.position.count);
  for(let i=0;i<a.position.count;i++){
    const s=a.skinWeight.array.subarray(i*4,i*4+4);
    assert(Math.abs(s.reduce((a,b)=>a+b)-1)<1e-5);
    for(let j=0;j<4;j++){
      const idx=a.skinIndex.array[i*4+j];
      assert(idx<mesh.skeleton.bones.length&&(!s[j]||idx>0),id+' detached vertex');
    }
  }
  const pt=name=>mesh.getObjectByName(name).getWorldPosition(new T.Vector3());
  const shaft=mesh.getObjectByName('shaft');
  assert.equal(!!shaft,['oak','knight','lion','wolf','warden','page'].includes(id));
  if(shaft){
    for(const action of ['cast','attack','walk','dead','win','hit']){
      for(let n=0;n<=100;n++){
        f.pose({time:n/40,seed:n*1.1,[action]:n*.01});
        f.root.updateMatrixWorld(true);
        for(const s of [-1,1]){
          if(id==='oak'&&s>0)continue; // Free left hand opposite the robe.
          const hand=pt(s<0?'palmR':'palmL');
          const grip=shaft.localToWorld(new T.Vector3(0,-s*.184,0));
          const drift=hand.distanceTo(grip);
          assert(drift<1e-5,id+' '+action+' '+n+' grip drift '+drift);
          worst=Math.max(worst,drift);
          samples++;
        }
      }
    }
  }
  if(mesh.getObjectByName('draw')){
    f.pose({attack:.284});
    assert(pt('draw').distanceTo(pt('palmL'))<1e-5,id+' draw hand');
  }
  if(id==='moon'){
    const bolt=mesh.getObjectByName('bolt'),catchPoint=mesh.getObjectByName('catch');
    assert(bolt&&catchPoint,'crossbow mechanism');
    for(const k of ['cast','attack']){
      f.pose({[k]:.38});
      const loaded=catchPoint.position.z;
      assert.equal(loaded,bolt.position.z,'bolt is seated on the string');
      assert.equal(bolt.scale.x,1);
      f.pose({[k]:.45});
      // A compact crossbow has a shorter rail. Its string should still
      // cover at least 90% of the distance from the catch to the limb tips.
      assert(loaded<0&&catchPoint.position.z>loaded+.9*Math.abs(loaded),'string released');
      assert(bolt.scale.x<.003,'no duplicate missile over the live projectile');
      for(const n of [1,0]){
        f.pose({[k]:n});
        assert.equal(catchPoint.position.z,loaded,'draw returns when rewinding');
        assert.equal(bolt.scale.x,1,'reload');
      }
    }
  }
  function sample(options){
    f.pose(options);
    f.root.updateMatrixWorld(true);
    mesh.computeBoundingBox();
    const box=mesh.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
    assert([...box.min.toArray(),...box.max.toArray()].every(Number.isFinite),id+' finite deformation');
    return {lo:box.min.y,hi:box.max.y,head:pt('head'),hand:pt('palmR'),foot:pt('footR'),
      pose:mesh.skeleton.bones.flatMap(o=>o.matrixWorld.toArray())};
  }
  const rest=sample({});
  assert(Math.abs(rest.lo)<.001&&Math.abs(rest.hi-1.65)<.001,id+' height');
  for(const action of ['attack','cast']){
    const start=sample({[action]:0});
    const anticipation=sample({[action]:.25});
    const impact=sample({[action]:.45});
    const recovered=sample({[action]:1});
    assert(start.hand.distanceTo(recovered.hand)<.001,id+' recovery');
    assert(impact.hand.distanceTo(anticipation.hand)>.15,id+' '+action+' reach');
    assert(impact.hand.distanceTo(rest.hand)>.12,id+' '+action+' displacement');
  }
  assert(rest.head.distanceTo(sample({hit:1}).head)>.1,id+' stagger');
  assert(rest.hand.distanceTo(sample({win:1}).hand)>.18,id+' celebration');
  const walking=sample({walk:1,time:.14});
  const opposite=sample({walk:1,time:.14+Math.PI/11.4});
  assert(walking.foot.distanceTo(opposite.foot)>.3,id+' stride');
  for(let n=0;n<=16;n++){
    const down=sample({dead:n/16});
    assert(down.lo>-.025,id+' floor '+n+' '+down.lo);
    if(n===16) assert(down.head.y<.56&&Math.abs(down.lo)<.01,id+' fallen');
    sample({walk:.4,time:n,dt:1/30,seed:n+21,hit:.24,cast:n/16});
  }
  assert.deepEqual(sample({}).pose,rest.pose,id+' reversible');
  assert.deepEqual(sample({time:1,seed:9,dt:1/30}).pose,sample({time:1,seed:9,dt:1/60}).pose,id+' deterministic');
  assert.equal(twin.getObjectByName('hips').rotation.y,0);
  let freed=0;
  g.addEventListener('dispose',()=>freed++);
  copy.dispose();copy.dispose();
  assert.equal(freed,0);
  f.dispose();f.dispose();
  assert.equal(freed,1);
  assert.equal(scene.children.length,0);
}
assert.equal(signatures.size,draft?totals.length:24);
console.log('PASS',totals.length,'unique meshes, rig weights, grounded poses, replay and cleanup. Triangles',Math.min(...totals),'to',Math.max(...totals),'grips',samples,'max drift',worst);
