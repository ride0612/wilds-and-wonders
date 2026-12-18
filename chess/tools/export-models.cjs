'use strict';
// Offline glTF 2.0 binary writer for the game's single-mesh Folio figures.
// Run "node chess/tools/export-models.cjs" anywhere in this checkout.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
require('./views.cjs')();
const T = require('../vendor/three.js');
require('../src/roster.js');
require('../src/figures.js');
const C = globalThis.Folio;
const output = path.resolve(__dirname, '../../.build/chess/models');
const clips = [
  ['Idle', 2*Math.PI/2.64, 'idle'],
  ['Walk', 4*Math.PI/11.4, 'walk'],
  ['Attack', .75, 'attack'],
  ['Cast', 1.3, 'cast'],
  ['Victory', 4*Math.PI/8, 'win'],
  ['Death', .83, 'dead']
];
const align = n => (n+3)&~3;
const float = values => Float32Array.from(values);
const fields = {translation:'position', rotation:'quaternion', scale:'scale'};

function encode(id, mesh, pose) {
  const hero=C.heroes[id], {geometry, skeleton, bindMatrix}=mesh;
  const {bones, boneInverses}=skeleton, a=geometry.attributes;
  const s=mesh.scale.x;
  // In attached skinning the rendered point is sum(w * jointWorld *
  // inverseBind * bindMatrix * p). Fold the uniform mesh scale S into
  // positions and local translations. For p'=S*p and J'=S*J*S^-1
  // the exported IBM is S*inverseBind*bindMatrix*S^-1.
  assert(mesh.isSkinnedMesh && mesh.bindMode===T.AttachedBindMode);
  assert(geometry.userData.carved,'Rebake the vertex paint with node chess/tools/relief.cjs for '+id);
  assert(s>0 && mesh.scale.y===s && mesh.scale.z===s);
  assert(mesh.position.lengthSq()===0 && mesh.quaternion.w===1);
  const S=new T.Matrix4().makeScale(s,s,s);
  const invS=S.clone().invert();
  const ibms=boneInverses.flatMap(m=>S.clone().multiply(m).multiply(bindMatrix).multiply(invS).toArray());
  const jointNodes=bones.map((_,i)=>i+1);
  const doc={
    asset:{version:'2.0',generator:'Folio / Liangshan offline mesh exporter'},
    scene:0, scenes:[{name:hero.name,nodes:[0]}],
    nodes:[{name:id,mesh:0,skin:0,extras:{name:hero.name,title:hero.title,seat:hero.seat}}],
    meshes:[], skins:[], materials:[], animations:[], accessors:[], bufferViews:[], buffers:[]
  };
  const parts=[];
  let offset=0;
  function accessor(array,type,target,bounds=false){
    const size={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[type];
    const componentType=array instanceof Float32Array?5126:array instanceof Uint16Array?5123:array instanceof Uint32Array?5125:null;
    assert(componentType && array.length%size===0 && array.length && array.every(Number.isFinite));
    const buf=Buffer.from(array.buffer,array.byteOffset,array.byteLength);
    const pad=align(buf.length)-buf.length;
    const view={buffer:0,byteOffset:offset,byteLength:buf.length};
    if(target)view.target=target;
    const entry={bufferView:doc.bufferViews.push(view)-1,componentType,count:array.length/size,type};
    if(bounds){
      entry.min=Array(size).fill(Infinity);
      entry.max=Array(size).fill(-Infinity);
      for(let i=0;i<array.length;i++){
        const j=i%size;
        entry.min[j]=Math.min(entry.min[j],array[i]);
        entry.max[j]=Math.max(entry.max[j],array[i]);
      }
    }
    parts.push(buf,Buffer.alloc(pad));
    offset+=buf.length+pad;
    return doc.accessors.push(entry)-1;
  }
  const read=(b,key)=>{
    const v=b[fields[key]].toArray();
    return key==='translation'?v.map(n=>n*s):v;
  };
  for(const b of bones){
    const node={name:b.name,translation:read(b,'translation'),rotation:read(b,'rotation'),scale:read(b,'scale')};
    const children=b.children.filter(x=>x.isBone).map(x=>jointNodes[bones.indexOf(x)]);
    if(children.length)node.children=children;
    doc.nodes.push(node);
  }
  const roots=bones.filter(b=>b.parent===mesh);
  assert.equal(roots.length,1);
  const root=jointNodes[bones.indexOf(roots[0])];
  doc.scenes[0].nodes.push(root);
  doc.skins.push({name:id+'_Rig',skeleton:root,joints:jointNodes,inverseBindMatrices:accessor(float(ibms),'MAT4')});
  // Three.Color already stores linear light. Standard COLOR_0 has unit range,
  // so retain the unclipped highlights and game lacquer separately for artists.
  const attributes={
    POSITION:accessor(a.position.array.map(x=>x*s),'VEC3',34962,true),
    NORMAL:accessor(a.normal.array,'VEC3',34962),
    COLOR_0:accessor(a.color.array.map(x=>Math.min(1,Math.max(0,x))),'VEC3',34962),
    JOINTS_0:accessor(a.skinIndex.array,'VEC4',34962),
    WEIGHTS_0:accessor(a.skinWeight.array,'VEC4',34962),
    _FOLIO_LINEAR:accessor(a.color.array,'VEC3',34962),
    _LACQUER:accessor(a.lacquer.array,'VEC2',34962),
    _SHELTER:accessor(Float32Array.from(a.shelter.array,x=>x/255),'VEC2',34962)
  };
  doc.materials.push({name:id+'_Paint',pbrMetallicRoughness:{
    baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:.66
  }});
  doc.meshes.push({name:hero.name,primitives:[{attributes,mode:4,material:0,
    indices:accessor(geometry.index.array,'SCALAR',34963)}]});

  for(const [name,duration,key] of clips){
    // Include the exact impact key and both ends, even off the 60 Hz grid.
    const times=[0,duration];
    for(let i=1;i/60<duration-1e-6;i++)times.push(i/60);
    if(key==='attack'||key==='cast')times.push(duration*.45);
    times.sort((a,b)=>a-b);
    const clip={name,samplers:[],channels:[],extras:{key,duration}};
    const input=accessor(float(times),'SCALAR',null,true);
    const ends=accessor(float([0,duration]),'SCALAR',null,true);
    const tracks=bones.flatMap((b,i)=>Object.keys(fields).map(field=>({b,i,field,values:[]})));
    for(const t of times){
      const state={time:t,dt:1/60,seed:0};
      if(key!=='idle')state[key]=key==='walk'||key==='win'?1:t/duration;
      pose(state);
      for(const track of tracks){
        const {b,field,values}=track;
        const v=read(b,field);
        // Equivalent quaternions q and -q must stay in the same hemisphere.
        if(field==='rotation' && values.length &&
            v.reduce((sum,x,i)=>sum+x*values[values.length-4+i],0)<0){
          for(let i=0;i<4;i++)v[i]=-v[i];
        }
        values.push(...v);
      }
    }
    for(const {i,field,values} of tracks){
      const n=field==='rotation'?4:3;
      const constant=values.every((v,i)=>v===values[i%n]);
      const data=constant?values.slice(0,2*n):values;
      const index=clip.samplers.push({input:constant?ends:input,
        output:accessor(float(data),'VEC'+n),interpolation:'LINEAR'})-1;
      clip.channels.push({sampler:index,target:{node:jointNodes[i],path:field}});
    }
    doc.animations.push(clip);
  }
  doc.buffers.push({byteLength:offset});
  const json=Buffer.from(JSON.stringify(doc),'utf8');
  const bytes=Buffer.alloc(28+align(json.length)+offset);
  bytes.write('glTF');
  bytes.writeUInt32LE(2,4);
  bytes.writeUInt32LE(bytes.length,8);
  bytes.writeUInt32LE(align(json.length),12);
  bytes.write('JSON',16);
  json.copy(bytes,20);
  const bin=20+align(json.length);
  bytes.fill(32,20+json.length,bin);
  bytes.writeUInt32LE(offset,bin);
  bytes.write('BIN\0',bin+4);
  Buffer.concat(parts).copy(bytes,bin+8);
  return bytes;
}

function exportModel(id){
  assert(C.ids.includes(id));
  const rig=C.figure(id,{detail:true});
  try{
    const mesh=rig.root.children[0];
    assert.equal(rig.root.children.length,1);
    return encode(id,mesh,rig.pose);
  }finally{rig.dispose();}
}
if(require.main===module){
  fs.mkdirSync(output,{recursive:true});
  let size=0;
  for(const id of C.ids){
    const bytes=exportModel(id);
    fs.writeFileSync(path.join(output,id+'.glb'),bytes);
    size+=bytes.length;
  }
  console.log('GLB',C.ids.length,'figures,',clips.length,'clips each,',size,'bytes');
}
module.exports={exportModel};
