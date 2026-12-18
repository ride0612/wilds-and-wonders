// Project the bind mesh from a Fibonacci sphere. Store local occlusion and
// the part of the upper hemisphere visible through hats, cuffs and folds.
// Detachable parts use separate depth buffers: a sword in an unposed hand
// must not leave a permanent blade-shaped stain on the wearer's chest.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const assert=require('node:assert/strict');
require('./views.cjs')();
require('../vendor/three.js');
require('../src/roster.js');
const C=globalThis.Folio;
const verify=process.argv.includes('--check');
const ids=process.argv.slice(2).filter(n=>!n.startsWith('--'));
const dest=path.join(__dirname,'../src/relief.js');
if(verify)require(dest);
C.baking=true;
require('../src/figures.js');
const hash=g=>{
  const h=crypto.createHash('sha256');
  for(const attr of [g.attributes.position,g.attributes.skinIndex,g.index])h.update(attr.array);
  return h.digest('hex').slice(0,24);
};
function part(name){
  if(/^(head|locks|lids|brows|beard)$/.test(name))return 1;
  if(/(Arm|forearm|palm)[LR]$/.test(name))return name.endsWith('L')?2:3;
  if(/^(shaft|draw|sling|catch|bolt)$/.test(name))return 4;
  return 0;
}
function bake(mesh){
  const g=mesh.geometry,a=g.attributes,P=a.position.array,N=a.normal.array,index=g.index.array;
  const count=a.position.count;
  const n=384,area=n*n,depth=new Float32Array(area*5);
  const groups=mesh.skeleton.bones.map(b=>part(b.name));
  const layer=Uint32Array.from({length:count},(_,i)=>area*groups[a.skinIndex.getX(i)]);
  const u=new Float32Array(count),v=new Float32Array(count),z=new Float32Array(count);
  const ao=new Float32Array(count),aw=new Float32Array(count);
  const roof=new Float32Array(count),rw=new Float32Array(count);
  const samples=64;
  for(let k=0;k<samples;k++){
    const y=(k+.5)*2/samples-1,rad=Math.sqrt(1-y*y);
    const c=Math.cos(k*2.39996323),s=Math.sin(k*2.39996323),x=c*rad,t=s*rad;
    const extent=2.94,h=(n-1)/extent;
    depth.fill(-10);
    for(let i=0;i<count;i++){
      const X=P[3*i],Y=P[3*i+1]-1,Z=P[3*i+2];
      u[i]=n*.5+(X*s-Z*c)*h;
      v[i]=n*.5+(Y*rad-(X*c+Z*s)*y)*h;
      z[i]=X*x+Y*y+Z*t;
    }
    for(let m=0;m<index.length;m+=3){
      const A=index[m],B=index[m+1],D=index[m+2];
      const x0=u[A],y0=v[A],bx=u[B]-x0,by=v[B]-y0,dx=u[D]-x0,dy=v[D]-y0;
      const det=bx*dy-dx*by;
      if(Math.abs(det)<.0001)continue;
      const i0=Math.max(0,Math.ceil(Math.min(x0,u[B],u[D]))),i1=Math.min(n-1,Math.floor(Math.max(x0,u[B],u[D])));
      const j0=Math.max(0,Math.ceil(Math.min(y0,v[B],v[D]))),j1=Math.min(n-1,Math.floor(Math.max(y0,v[B],v[D])));
      const origin=layer[A]+i0;
      const stepA=dy/det,stepB=-by/det,dz=z[D]-z[A],bz=z[B]-z[A];
      for(let j=j0;j<=j1;j++){
        let a=((i0-x0)*dy-(j-y0)*dx)/det,b=(bx*(j-y0)-by*(i0-x0))/det;
        for(let i=i0,off=origin+n*j;i<=i1;i++,off++,a+=stepA,b+=stepB){
          if(a<0||b<0||a+b>1)continue;
          const zz=z[A]+a*bz+b*dz;
          if(zz>depth[off])depth[off]=zz;
        }
      }
    }
    for(let i=0;i<count;i++){
      const X=Math.round(u[i]),Y=Math.round(v[i]);
      if(X<0||Y<0||X>=n||Y>=n)continue;
      const dot=x*N[3*i]+y*N[3*i+1]+t*N[3*i+2];
      if(dot<=0)continue;
      const gap=depth[layer[i]+Y*n+X]-z[i];
      const shadow=Math.max(0,Math.min(1,(gap-.004-.009*(1-dot))/.011));
      const local=shadow*Math.max(.1,1-gap*2.2);
      ao[i]+=dot*local;aw[i]+=dot;
      if(y>.40){
        const w=(y-.40)*dot;
        roof[i]+=shadow*w;rw[i]+=w;
      }
    }
  }
  // Smooth within connected surfaces, never across separate pieces.
  const adj=Array.from({length:count},()=>[]);
  for(let k=0;k<index.length;k+=3){
    const a=index[k],b=index[k+1],c=index[k+2];
    adj[a].push(b,c);adj[b].push(a,c);adj[c].push(a,b);
  }
  for(let i=0;i<count;i++){
    ao[i]/=aw[i]||1;
    roof[i]=rw[i]>.18?roof[i]/rw[i]:ao[i];
  }
  for(const field of [ao,roof]){
    const temp=field.slice();
    for(let i=0;i<count;i++){
      const list=adj[i];if(!list.length)continue;
      let sum=0;for(const j of list)sum+=temp[j];
      field[i]=temp[i]*.58+.42*sum/list.length;
    }
  }
  const buf=Buffer.alloc(count);
  for(let i=0;i<count;i++)buf[i]=Math.round(ao[i]*31)+32*Math.round(roof[i]*7);
  return buf;
}
const data={};
for(const id of ids.length?ids:C.ids){
  for(const detail of [false,true]){
    const key=detail?id+'/exhibit':id;
    const rig=C.figure(id,{detail}),mesh=rig.root.children[0],g=mesh.geometry;
    const signature=hash(g);
    if(verify){
      const [expected,encoded]=C.relief[key];
      assert.equal(signature,expected,'Run node chess/tools/relief.cjs after editing '+key);
      assert.equal(Buffer.from(encoded,'base64').length,g.attributes.position.count);
    }else{
      const baked=bake(mesh);
      data[key]=[signature,baked.toString('base64')];
      console.log(key,baked.length,signature);
    }
    rig.dispose();
  }
}
if(!verify){
  assert(ids.length===0||process.argv.includes('--pilot'),'Partial bakes are for isolated pilot checkouts only');
  const content=Object.entries(data).map(([k,[h,bytes]])=>'  '+JSON.stringify(k)+':["'+h+'",\n    "'+
    bytes.match(/.{1,144}/g).join('"+\n    "')+'"]').join(',\n');
  fs.writeFileSync(dest,'// Generated by tools/relief.cjs. One byte per vertex, 5 bits cavity and 3 bits overhead cover.\n'
      +'globalThis.Folio.relief={\n'+content+'\n};\n');
}
console.log('Local occlusion '+(verify?'checked':'baked')+' for '+(ids.length||C.ids.length)+' heroes, both meshes.');
