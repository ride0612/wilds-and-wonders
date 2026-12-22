// node chess/ue5/Tools/export-cast.cjs [--detail] [--preview] [wolf moon …]
// The native solver evaluates the same continuous pose as figures.js. --preview
// writes the reference rest mesh and attack / skill / walk poses beside the tests.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const verify = require('../../tools/views.cjs');
const T = require('../../vendor/three.js');
const {fitFigure,verifyAdult,opensGrip}=require('./adult-rig.cjs');
require('../../src/figures.js');
const F = globalThis.Folio;
const content = path.resolve(__dirname, '../Content/Folio/Cast');
const scratch = path.resolve(__dirname, '../../../.build/chess/ue5/cast');
const joints = [
  'world','hips','spine','head','locks','hem','cape',
  'thighR','shinR','footR','upperArmR','forearmR','palmR',
  'thighL','shinL','footL','upperArmL','forearmL','palmL',
  'shaft','sling','beard','draw','catch','bolt','lids','brows',
  'indexR','fingersR','thumbR','indexL','fingersL','thumbL','tuft','tuftEnd'
];
const clamp = x => Math.max(0, Math.min(1, x));
const byte = x => Math.round(clamp(x) * 255);
const ue = v => [-v.z, v.x, v.y];
const slot = b => {
  const i = joints.indexOf(b.name);
  assert(i >= 0, 'Missing native joint ' + b.name);
  return i;
};

// Isolate connected surfaces before refitting them. This keeps the ear
// separate from its earring and the horsehair separate from the ferrule.
function partsOf(mesh, name) {
  const {geometry:geo,skeleton} = mesh, a = geo.attributes, index = geo.index.array;
  const joint = skeleton.bones.findIndex(b=>b.name===name);
  const groups = new Map(), parent = new Map();
  for(let i=0;i<a.position.count;i++) {
    if(a.skinIndex.getX(i)===joint && a.skinWeight.getX(i)===1) parent.set(i,i);
  }
  const find = i => {
    const j = parent.get(i);
    if(j===i) return j;
    const root = find(j);
    parent.set(i,root);
    return root;
  };
  for(let i=0;i<index.length;i+=3) {
    const x=index[i], y=index[i+1], z=index[i+2];
    if(!parent.has(x) || !parent.has(y) || !parent.has(z)) continue;
    const root=find(x);
    parent.set(find(y),root);
    parent.set(find(z),root);
  }
  for(const i of parent.keys()) {
    const key=find(i);
    if(!groups.has(key)) groups.set(key,{vertices:[],box:new T.Box3()});
    const part=groups.get(key);
    const p=new T.Vector3().fromBufferAttribute(a.position,i).applyMatrix4(skeleton.boneInverses[joint]);
    part.vertices.push({i,p});
    part.box.expandByPoint(p);
  }
  return [...groups.values()];
}

const ease = x => {x=clamp(x);return x*x*(3-2*x);};
function nativeFigure(id,detail) {
  verifyAdult(id);
  const rig=F.figure(id,{detail});
  const mesh=rig.root.children[0], sk=mesh.skeleton;
  function joint(parentName,name,pivot) {
    const parent=sk.bones.findIndex(b=>b.name===parentName), bone=new T.Bone();
    assert(parent>=0,name+' parent');
    bone.name=name;
    bone.position.copy(pivot);
    sk.bones[parent].add(bone);
    const i=sk.bones.length;
    sk.bones.push(bone);
    sk.boneInverses.push(new T.Matrix4().makeTranslation(-pivot.x,-pivot.y,-pivot.z)
      .multiply(sk.boneInverses[parent]));
    return i;
  }
  // The small pose palette only needs the three left-hand channels when
  // the same hand has both an open stance and a two-handed action.
  for(const hand of detail?['R','L']:opensGrip(id)?['L']:[]) {
    const s=hand==='L'?1:-1;
    joint('palm'+hand,'index'+hand,new T.Vector3(s*.044,.032,.003));
    joint('palm'+hand,'fingers'+hand,new T.Vector3(s*.043,-.018,.003));
    joint('palm'+hand,'thumb'+hand,new T.Vector3(-s*.009,.028,-.032));
  }
  if(!detail) {
    if(opensGrip(id))sk.init();
    return fitFigure(rig,id,detail);
  }
  // The browser caches the source mesh. Its original geometry and joint
  // palette must stay untouched even across repeat exports in one process.
  const geo=mesh.geometry=mesh.geometry.clone(), a=geo.attributes;
  const dispose=rig.dispose;
  rig.dispose=()=>{geo.dispose();dispose();};
  const features=[];
  for(const part of partsOf(mesh,'head')) {
    const count=part.vertices.length,{min,max}=part.box;
    const x=Math.min(Math.abs(min.x),Math.abs(max.x));
    const skin=a.shelter.getY(part.vertices[0].i);
    let type;
    if(x>.082&&min.y>-.121&&max.y<.051&&min.z>-.064&&max.z<.045&&skin>.52)
      type=({165:'ear',70:'bowl',84:'helix',40:'fold'})[count];
    if(count===108&&max.y<-.065&&max.y>-.127&&min.z>.062&&
        Math.max(Math.abs(min.x),Math.abs(max.x))>.064&&x<.012&&skin<.14)
      type='moustache';
    if(type)features.push({type,indices:part.vertices.map(v=>v.i)});
  }
  const blend=(i,k,w)=>{
    a.skinIndex.setY(i,k);
    a.skinWeight.setXY(i,1-w,w);
  };
  if(id==='wolf') {
    const plumes=partsOf(mesh,'shaft').filter(c=>c.vertices.length===24 && c.box.max.y>1 &&
        c.box.min.y>.69 && c.box.min.y<.82);
    assert.equal(plumes.length,11,'horsehair at the spear ferrule');
    const base=joint('shaft','tuft',new T.Vector3(0,1.010,0));
    const end=joint('tuft','tuftEnd',new T.Vector3(0,-.156,0));
    for(const d of plumes) for(const {i,p} of d.vertices) {
      const t=(1.010-p.y)/.299;
      if(t<.34) blend(i,base,ease(t/.34));
      else {
        a.skinIndex.setX(i,base);
        blend(i,end,ease((t-.34)/.52));
      }
    }
  }
  sk.init();
  const base=rig.pose, joints=Object.fromEntries(sk.bones.map(b=>[b.name,b]));
  rig.pose=(pose={})=>{
    base(pose);
    referenceAction(joints,id,pose);
  };
  return fitFigure(rig,id,detail,features);
}

// Independent Three.js version of the inspection motion. Only the preview
// and offline regression use this evaluator; the runtime uses native joints.
const axisX=new T.Vector3(1,0,0), axisY=new T.Vector3(0,1,0), axisZ=new T.Vector3(0,0,1);
const X=r=>new T.Quaternion().setFromAxisAngle(axisX,r);
const Y=r=>new T.Quaternion().setFromAxisAngle(axisY,r);
const Z=r=>new T.Quaternion().setFromAxisAngle(axisZ,r);
function aimSpear(j,yaw,pitch) {
  const shaft=j.shaft, p=shaft.position;
  shaft.quaternion.premultiply(Y(yaw).multiply(X(pitch)));
  const line=axisY.clone().applyQuaternion(shaft.quaternion);
  for(const side of [-1,1]) {
    const arm=side<0?j.upperArmR:j.upperArmL;
    const v=p.clone().addScaledVector(line,-side*.184).sub(arm.position);
    const limit=Math.sqrt(Math.max(0,.462**2-v.x**2-v.y**2))+side*.184*line.z;
    p.z=Math.min(p.z,limit)-Math.max(0,.004-Math.abs(p.z-limit))**2/.016;
  }
  const down=new T.Vector3(0,-1,0);
  for(const side of [-1,1]) {
    const k=side<0?'R':'L', upper=j['upperArm'+k], lower=j['forearm'+k], palm=j['palm'+k];
    const v=p.clone().addScaledVector(line,-side*.184).sub(upper.position);
    const a=-lower.position.y,b=-palm.position.y,d=v.length();
    const unit=v.clone().normalize(), dir=new T.Vector3(side*.86,-1,-.54);
    dir.addScaledVector(unit,-dir.dot(unit)).normalize();
    const run=(d*d+a*a-b*b)/(2*d);
    const elbow=unit.multiplyScalar(run).addScaledVector(dir,Math.sqrt(Math.max(0,a*a-run*run)));
    const wrist=new T.Quaternion().setFromUnitVectors(down,v.sub(elbow).normalize());
    upper.quaternion.setFromUnitVectors(down,elbow.normalize());
    lower.quaternion.copy(upper.quaternion).invert().multiply(wrist);
    palm.quaternion.copy(wrist).invert().multiply(shaft.quaternion);
  }
}
function referenceAction(j,id,{time=0,attack=-1,cast=-1,actionWeight=1,dead=-1,
                               seed=0,walk=0,stridePhase=0,win=0}) {
  const special=cast>=0, u=special?cast:attack;
  const settle=(a,b)=>{const t=clamp((dead-a)/(b-a));return t**3*(10-15*t+6*t*t);};
  const alive=1-ease((dead-.092)/.786), active=alive*clamp(actionWeight)*settle(.484,.042);
  const pulse=(a,b,c)=>ease((u-a)/(b-a))*ease((c-u)/(c-b))*active;
  if(id==='wolf') {
    const chamber=pulse(.012,.219,.383), thrust=pulse(.274,.477,.682), back=pulse(.586,.779,.986);
    const front=.097*chamber-.046*thrust+.073*back, rear=-.054*chamber+.094*thrust+.041*back;
    j.indexR.quaternion.copy(Y(-front));
    j.fingersR.quaternion.copy(Y(-front*.74));
    j.thumbR.quaternion.copy(Y(.69*front));
    j.indexL.quaternion.copy(Y(rear));
    j.fingersL.quaternion.copy(Y(.82*rear));
    j.thumbL.quaternion.copy(Y(-.61*rear));
    const yaw=-.075*chamber+(special?.237:.184)*thrust-.059*back;
    if(yaw || thrust) aimSpear(j,yaw,-.052*thrust);
    const offset=seed*6.28+F.heroes[id].index*.831;
    const mix=(a,b,t)=>a+(b-a)*t;
    const wave=mix(mix(Math.sin(time*2.64+offset*3.14),Math.sin(stridePhase-.82),clamp(walk)*settle(.35,.009)),
        Math.sin((time+offset)*8+.82),clamp(win)*alive)*alive;
    const root=-.24*pulse(.071,.263,.393)+.46*pulse(.249,.416,.571)-
                .32*pulse(.458,.618,.795)+.15*pulse(.682,.831,.986);
    const tip=-.19*pulse(.103,.302,.426)+.38*pulse(.287,.459,.615)-
               .28*pulse(.517,.674,.841)+.125*pulse(.739,.874,1);
    j.tuft.quaternion.copy(Z(root+.036*wave)).multiply(X(-.17*thrust+.08*chamber));
    j.tuftEnd.quaternion.copy(Z(tip+.045*wave)).multiply(X(-.14*pulse(.349,.541,.774)));
    j.brows.position.y-=.0018*chamber;
    j.brows.scale.x-=.012*thrust;
  } else if(id==='moon') {
    const wait=pulse(.025,.284,.427), press=pulse(.345,.45,.549), kick=pulse(.45,.528,.663);
    const quiet=pulse(.591,.732,.947), load=pulse(.659,.817,.997);
    j.indexR.quaternion.copy(Y(-.276*wait+.066*press-.156*load)).multiply(Z(.068*wait));
    j.fingersR.quaternion.copy(Y(.033*press-.047*load));
    j.thumbR.quaternion.copy(Y(.093*wait-.051*press));
    j.indexL.quaternion.copy(Y(.186*wait-.117*kick+.125*load));
    j.fingersL.quaternion.copy(Y(.129*wait-.18*kick+.156*load));
    j.thumbL.quaternion.copy(Y(-.067*wait+.096*kick-.081*load));
    j.catch.position.z+=.019*pulse(.45,.48,.521)-.009*pulse(.499,.542,.609);
    j.palmR.quaternion.multiply(X((special?-.084:-.056)*kick+.041*quiet));
    j.forearmR.quaternion.multiply(X(-.057*pulse(.478,.584,.742)+.026*quiet));
    j.forearmL.quaternion.multiply(X(.067*wait-.139*load));
    j.brows.quaternion.copy(Z(.024*wait-.022*quiet));
    j.brows.position.y+=.0021*quiet;
  } else {
    const raise=pulse(.055,.22,.372), press=pulse(.205,.45,.62), loose=pulse(.491,.65,.954);
    const curl=.049*raise-.089*press+.037*loose;
    const off=j.draw?.32*pulse(.391,.459,.65)-.067*raise:.086*press-.045*loose;
    j.indexR.quaternion.copy(Y(-curl));
    j.fingersR.quaternion.copy(Y(-.74*curl));
    j.thumbR.quaternion.copy(Y(.52*curl));
    j.indexL.quaternion.copy(Y(off));
    j.fingersL.quaternion.copy(Y(.71*off));
    j.thumbL.quaternion.copy(Y(-.62*off));
    j.brows.position.y-=.0015*press;
    j.brows.quaternion.copy(Z(.015*raise-.013*loose));
  }
}

// Patina.carve has already baked the broad shadow of the hat and clothing.
// Preserve that paint in linear space. UV0 carries PBR, UV1 emission and cover.
function surface(a, i) {
  const polish = a.lacquer.getX(i), fire = a.lacquer.getY(i);
  const skin = a.shelter.getY(i), cover = a.shelter.getX(i);
  const t = clamp((polish - .18) / .67), metal = t*t*(3-2*t);
  const height = clamp((a.position.getY(i) - .04) / 1.52);
  const wash = (.87 + .15 * height) * (1 + .08 * skin);
  const rgb = a.color.array.subarray(i*3, i*3+3);
  const paint=[
    ...Array.from(rgb, c => Math.max(1, byte(c * wash))),
    byte(.64 * metal), byte(.77 - .43 * metal - .08 * polish - .13 * skin),
    byte(.8 * fire), byte(1 - .22 * cover)
  ];
  if(a.surfaceClass)paint.push(byte(a.surfaceClass.getX(i)));
  return paint;
}

function exportCast(id, {preview = false, check = false, detail = false} = {}) {
  verify([id]);
  const rig = nativeFigure(id,detail);
  try {
    const mesh = rig.root.children[0], geo = mesh.geometry;
    const { bones, boneInverses } = mesh.skeleton;
    const a = geo.attributes, count = a.position.count;
    const edges = rig.edges || [], names = bones.map(slot);
    const hero = F.heroes[id], flags = hero.role === 'guard' ? 1 :
      ['mage','healer'].includes(hero.role) ? 2 : 0;
    assert(mesh.isSkinnedMesh && geo.userData.carved && count <= (detail ? 262144 : 65535));
    assert.equal(mesh.skeleton.bones.some(b => b.name==='lids'),detail,id+' eyelids');
    assert.equal(mesh.skeleton.bones.some(b => b.name==='brows'),detail,id+' eyebrows');
    assert(geo.index.count <= (detail ? 1572864 : 210000));
    assert.equal(new Set(names).size, names.length);
    assert(edges.length >= 1 && edges.length <= 2);
    assert(id.length < 8 && /^[a-z]+$/.test(id));

    // FL05/06 carry both the authored and fitted bind poses and the
    // material layer. FL05 uses 16-bit indices and FL06 uses 32-bit indices.
    // Keep triangle order as (-z, x, y) reverses handedness.
    const indexSize = detail ? 4 : 2;
    const adult=!!rig.adult;
    const out = Buffer.alloc(28 + bones.length*(adult?26:14) + edges.length*25 + count*(adult?38:37) + geo.index.count*indexSize);
    let p = 12;
    const u8 = x => { p = out.writeUInt8(x,p); };
    const u16 = x => { p = out.writeUInt16LE(x,p); };
    const f32 = x => { assert(Number.isFinite(x)); p = out.writeFloatLE(x,p); };
    const vec = v => v.toArray().forEach(f32);
    out.write((adult?(detail?'FL06':'FL05'):(detail?'FL04':'FL03'))+id, 0, 'ascii');
    [hero.index, flags, bones.length, edges.length].forEach(u8);
    p = out.writeUInt32LE(count,p);
    p = out.writeUInt32LE(geo.index.count,p);
    f32(mesh.scale.x);
    const bind = boneInverses.map(inv => new T.Vector3().setFromMatrixPosition(inv.clone().invert()));
    for(const [i,b] of bones.entries()) {
      const parent = bones.indexOf(b.parent);
      assert(parent < i && (parent >= 0 || i === 0));
      u8(names[i]);
      u8(parent < 0 ? 255 : names[parent]);
      vec(parent < 0 ? bind[i] : bind[i].clone().sub(bind[parent]));
      if(adult)vec(rig.sourceBind[i]);
    }
    for(const e of edges) { u8(slot(e.hand)); vec(e.guard); vec(e.tip); }

    const materials = [];
    for(let i=0; i<count; i++) {
      vec(new T.Vector3().fromBufferAttribute(a.position,i));
      for(let j=0; j<3; j++) {
        const n = a.normal.array[3*i+j];
        assert(Number.isFinite(n));
        p = out.writeInt16LE(Math.round(n*32767),p);
      }
      const paint = surface(a,i);
      paint.forEach(u8);
      if(preview) materials.push(paint.map(v => v/255));
      const links = [];
      for(let j=4*i; j<4*i+4; j++) {
        const w = a.skinWeight.array[j];
        if(w) links.push([names[a.skinIndex.array[j]],w]);
      }
      assert(Math.abs(links.reduce((n,l) => n+l[1],0)-1)<1e-5);
      links.sort((a,b) => b[1]-a[1]);
      while(links.length<4) links.push([0,0]);
      for(const [joint] of links) u8(joint);
      const weights = links.map(([,w]) => Math.round(w*65535));
      weights[0] += 65535 - weights.reduce((a,b) => a+b);
      weights.forEach(u16);
    }
    for(const i of geo.index.array) {
      assert(i<count);
      if(detail) p = out.writeUInt32LE(i,p);
      else u16(i);
    }
    assert.equal(p, out.length);
    const folder = detail?path.join(content,'Detail'):content;
    const file = path.join(folder,id+'.cast');
    if(check) {
      assert(fs.readFileSync(file).equals(out),id+' asset differs from its source rig. Run export-cast.cjs');
    } else {
      fs.mkdirSync(folder,{recursive:true});
      fs.writeFileSync(file,out);
    }
    if(preview) {
      fs.mkdirSync(scratch,{recursive:true});
      const sample = snapshot(rig, {});
      const positions = [], normals = [], colors = [], uv0 = [], uv1 = [], uv2 = [], uv3 = [];
      for(let i=0; i<count; i++) {
        const [r,g,b,m,rough,fire,ao,kind=.5] = materials[i];
        const [pos,n] = vertex(mesh,sample.skin,i);
        positions.push(...ue(pos));
        normals.push(...ue(n));
        colors.push(r,g,b,kind);
        uv0.push(m,rough);
        uv1.push(fire,ao);
        const x = a.position.getX(i), y = a.position.getY(i), z = a.position.getZ(i);
        uv2.push(x+.47*z,y+.22*z);
        uv3.push(z-.47*x,y+.22*x);
      }
      const indices = Array.from(geo.index.array);
      const base = id+(detail?'-detail':'');
      const save = (suffix,data) => fs.writeFileSync(path.join(scratch,base+suffix+'.json'),JSON.stringify(data));
      save('',{id,positions,normals,colors,uv0,uv1,uv2,uv3,indices});
      const keys = Array.from({length:101},(_,i) => i/100);
      const clips = {};
      for(const key of ['attack','cast','walk','dead']) {
        clips[key] = keys.map(t => snapshot(rig,key==='walk' ? {walk:1,stridePhase:t*2*Math.PI} : {[key]:t}).bones);
      }
      save('-motions',{joints,clips});
    }
    return {id, detail, vertices:count, triangles:geo.index.count/3, bones:bones.length, edges:edges.length, bytes:p};
  } finally {
    rig.dispose();
  }
}

function snapshot(rig, pose) {
  rig.pose(pose);
  rig.root.updateMatrixWorld(true);
  const mesh = rig.root.children[0], bones = {}, skin = [];
  mesh.skeleton.bones.forEach((b,i) => {
    bones[b.name] = [...b.position.toArray(), ...b.quaternion.toArray(), ...b.scale.toArray()];
    skin.push(b.matrixWorld.clone().multiply(mesh.skeleton.boneInverses[i]));
  });
  return {bones,skin};
}

function vertex(mesh, skin, i) {
  const a = mesh.geometry.attributes;
  const v = new T.Vector3().fromBufferAttribute(a.position,i);
  const n = new T.Vector3().fromBufferAttribute(a.normal,i);
  const position = new T.Vector3(), normal = new T.Vector3();
  for(let j=i*4; j<i*4+4; j++) {
    const w = a.skinWeight.array[j];
    if(!w) continue;
    const m = skin[a.skinIndex.array[j]];
    position.addScaledVector(v.clone().applyMatrix4(m),w);
    normal.addScaledVector(n.clone().applyMatrix3(new T.Matrix3().getNormalMatrix(m)),w);
  }
  return [position,normal.normalize()];
}

module.exports = { exportCast, nativeFigure, snapshot, vertex, joints, content, scratch, ue };
if(require.main === module) {
  const ids = process.argv.slice(2).filter(s => s !== '--preview' && s !== '--detail');
  verify(ids.length ? ids : F.ids);
  const detail = process.argv.includes('--detail');
  for(const id of ids.length ? ids : F.ids) console.log(exportCast(id,{detail,preview:process.argv.includes('--preview')}));
}
