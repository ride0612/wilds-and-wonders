'use strict';
// Independently decode accessors and reconstruct skinning from GLB, then
// compare every deformed vertex against the runtime, including mesh scale.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const T=require('../vendor/three.js');
require('../src/roster.js');
require('../src/figures.js');
const dir=path.resolve(__dirname,'../../.build/chess/models');
const clips={
  Idle:['idle',2*Math.PI/2.64,.5],
  Walk:['walk',4*Math.PI/11.4,8/60],
  Attack:['attack',.75,.3375],
  Cast:['cast',1.3,.585],
  Victory:['win',4*Math.PI/8,.25],
  Death:['dead',.83,.83]
};
const options=(key,duration,t)=>({time:t,dt:1/60,seed:0,
  [key]:key==='walk'||key==='win'?1:t/duration});
function parse(id){
  const bytes=fs.readFileSync(path.join(dir,id+'.glb'));
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(4),2);
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  assert.equal(bytes.toString('ascii',16,20),'JSON');
  const end=20+bytes.readUInt32LE(12);
  assert.equal(end%4,0);
  const doc=JSON.parse(bytes.toString('utf8',20,end));
  assert.equal(doc.asset.version,'2.0');
  assert.equal(bytes.readUInt32LE(end+4),0x004e4942);
  assert.equal(bytes.readUInt32LE(end),bytes.length-end-8);
  assert.equal(doc.buffers[0].byteLength,bytes.length-end-8);
  const arrays=doc.accessors.map(a=>{
    const v=doc.bufferViews[a.bufferView];
    const ArrayType={5126:Float32Array,5123:Uint16Array,5125:Uint32Array}[a.componentType];
    const n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type];
    assert.equal(v.byteOffset%4,0);
    assert.equal(v.buffer,0);
    assert.equal(v.byteLength,ArrayType.BYTES_PER_ELEMENT*a.count*n);
    assert(v.byteOffset+v.byteLength<=doc.buffers[0].byteLength);
    const values=new ArrayType(bytes.buffer,bytes.byteOffset+end+8+v.byteOffset,a.count*n);
    assert(values.every(Number.isFinite));
    return values;
  });
  return {doc,arrays};
}
function run(){
  let peak=0,total=0;
  const temp=new T.Vector3(), runtime=new T.Vector3(), decoded=new T.Vector3();
  for(const id of Folio.ids){
    const {doc,arrays}=parse(id);
    const rig=Folio.figure(id,{detail:true}), m=rig.root.children[0], bones=m.skeleton.bones;
    const skin=doc.skins[0], prim=doc.meshes[0].primitives[0];
    const attrs=Object.fromEntries(Object.entries(prim.attributes).map(([k,v])=>[k,arrays[v]]));
    const raw=m.geometry.attributes;
    assert.equal(doc.nodes[0].skin,0);
    assert.equal(doc.nodes[0].mesh,0);
    assert.deepEqual(doc.scenes[doc.scene].nodes,[0,skin.skeleton]);
    assert.equal(prim.mode,4);
    assert.deepEqual(arrays[prim.indices],m.geometry.index.array);
    assert.deepEqual(attrs.JOINTS_0,raw.skinIndex.array);
    assert.deepEqual(attrs.WEIGHTS_0,raw.skinWeight.array);
    assert.deepEqual(attrs.NORMAL,raw.normal.array);
    assert.deepEqual(attrs._FOLIO_LINEAR,raw.color.array);
    assert.deepEqual(attrs._LACQUER,raw.lacquer.array);
    assert.deepEqual(attrs._SHELTER,Float32Array.from(raw.shelter.array,x=>x/255));
    assert.deepEqual(attrs.COLOR_0,raw.color.array.map(x=>Math.min(1,Math.max(0,x))));
    assert.deepEqual(attrs.POSITION,raw.position.array.map(x=>x*m.scale.x));
    assert.equal(skin.joints.length,bones.length);
    const parents=new Map();
    for(const [i,n] of doc.nodes.entries()){
      for(const kid of n.children||[]){
        assert(!parents.has(kid));parents.set(kid,i);
      }
    }
    const inv=skin.joints.map((idx,i)=>{
      assert.equal(doc.nodes[idx].name,bones[i].name);
      const p=bones.indexOf(bones[i].parent);
      assert.equal(parents.get(idx),skin.joints[p]);
      return new T.Matrix4().fromArray(arrays[skin.inverseBindMatrices],16*i);
    });
    assert.deepEqual(doc.animations.map(a=>a.name),Object.keys(clips));
    for(const clip of doc.animations){
      const [key,duration,main]=clips[clip.name];
      const tracks=clip.channels.map(({target,sampler})=>{
        const {input,output,interpolation}=clip.samplers[sampler];
        assert.equal(interpolation,'LINEAR');
        const times=arrays[input],data=arrays[output];
        assert(times[0]===0&&Math.abs(times.at(-1)-duration)<1e-6);
        const size=target.path==='rotation'?4:3;
        assert.equal(data.length,times.length*size);
        assert(skin.joints.includes(target.node));
        for(let i=0;i<times.length;i++){
          if(i)assert(times[i]>times[i-1]);
          if(size===4){
            const q=new T.Quaternion().fromArray(data,4*i);
            assert(Math.abs(q.length()-1)<1e-6);
            if(i)assert(q.dot(new T.Quaternion().fromArray(data,4*i-4))>=-1e-6);
          }
        }
        return {target,times,data,size};
      });
      assert.equal(new Set(tracks.map(t=>t.target.node+'/'+t.target.path)).size,3*bones.length);
      const probes=[0,main,duration];
      if(key==='cast'||key==='attack')probes.push(.2,.3,.4,.6);
      if(key==='dead')probes.push(.4);
      for(const t of probes){
        const nodes=doc.nodes.map(()=>({}));
        for(const {target,times,data,size} of tracks){
          const i=times.length===2?0:times.findIndex(x=>Math.abs(x-t)<1e-6);
          assert(i>=0);
          nodes[target.node][target.path]=data.subarray(size*i,size*(i+1));
        }
        const world=[];
        function visit(idx,parent){
          const n=nodes[idx];
          const local=new T.Matrix4().compose(new T.Vector3(...n.translation),
            new T.Quaternion(...n.rotation),new T.Vector3(...n.scale));
          world[idx]=parent.clone().multiply(local);
          for(const kid of doc.nodes[idx].children||[])visit(kid,world[idx]);
        }
        visit(skin.skeleton,new T.Matrix4());
        const palette=skin.joints.map((idx,i)=>world[idx].multiply(inv[i]));
        rig.pose(options(key,duration,t));
        rig.root.updateMatrixWorld(true);
        for(let i=0;i<raw.position.count;i++){
          decoded.set(0,0,0);
          for(let j=i*4;j<i*4+4;j++){
            const w=attrs.WEIGHTS_0[j];
            if(w)decoded.addScaledVector(temp.fromArray(attrs.POSITION,i*3)
              .applyMatrix4(palette[attrs.JOINTS_0[j]]),w);
          }
          m.getVertexPosition(i,runtime).applyMatrix4(m.matrixWorld);
          const error=decoded.distanceTo(runtime);
          assert(error<2e-6,id+' '+clip.name+' vertex '+i+' error '+error);
          peak=Math.max(peak,error);total++;
        }
      }
    }
    rig.dispose();
  }
  console.log('PASS',Folio.ids.length,'GLBs,',Object.keys(clips).length*Folio.ids.length,
    'clips,',total,'vertex samples, max deviation',peak);
}
if(require.main===module)run();
module.exports={clips,options};
