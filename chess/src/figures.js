/* 水浒卷 • 梁山群像
 * Built for the local Three r180 classic script. Reuses the hips > spine > limbs
 * structure of character-models.js. All dimensions are in board units, +Z forward.
 * Every outfit is assembled in bind space, vertex-painted and skinned in one batch.
 */
(function (G) {
  'use strict';
  const F = G.Folio = G.Folio || {};
  const T = G.THREE;
  if (!T) return;  // the board can still use its pre-rendered sprites
  const PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos;
  const sides = [-1, 1];
  const clamp = n => Math.max(0, Math.min(n, 1));
  const lerp = (x,y,t) => x+(y-x)*t;
  const smooth = x => { x = clamp(x); return x*x*(3-2*x); };
  const V = (x=0,y=0,z=0) => new T.Vector3(x,y,z);

  const IVORY=0xffebbc, RED=0xd52219, soot=0x14141d;
  // Complexion, tunic, lining, sash, edging, frame width, chin width, whiskers.
  const palettes={
    oak: [0xd47b46,0xca701e,0x412e28,0xa62513,0xffc144,1.36,1.17,'full'],
    arrow:[0xd9915a,0x305749,0x1f3431,0xac1625,0xeeb152,1.06,1,'point'],
    sage:[0xffb47a,0xbc2022,0x164435,0x962325,0xffc468,1.02,1,''],
    thorn:[0xc78251,0x382c31,0x503735,0xb12020,0xeee2bc,1.19,1.06,''],
    knight:[0xb94f30,0x08734e,0x0d392a,0xb52819,0xffbb47,1.25,1.1,'cascade'],
    solar:[0xe9ae7c,0xe1e3cd,0x165c73,0x183256,0xc89347,.86,.86,'fork'],
    lion:[0xf5aa72,0xede6cc,0x1a3962,0x153e69,0xf8b649,1.18,1.05,'point'],
    halo:[0xa95c39,0x30232c,0x895422,0x69211b,0xf6ac38,1.17,1.27,'square'],
    frost:[0xe1a876,0x36648b,0x193564,0xeeeece,0xbbe4e0,.87,.85,'cascade'],
    tusk:[0xc68557,0x244383,0x161e31,0xac2a1c,0xc49754,1.27,1.09,'fork'],
    rime:[0xffc691,0xeef5e6,0x76849c,0xdd2717,0xdde5e9,.98,.85,''],
    wolf:[0xd9925c,0x445b7e,0x243047,0xe31e16,0xdab677,1.12,1.06,'tiger'],
    ember:[0x995632,0x87331d,0x5e2619,0x603744,0xeeb352,1.18,1.03,'moustache'],
    forge:[0x854323,0x241e27,0x453236,0xd51e14,0xcc8043,1.43,1.24,'wild'],
    falcon:[0xf8b77e,0xcc2822,0x8b1e13,0x333349,0xffbc3f,1.02,.91,''],
    ash:[0xffbc8b,0x225665,0xbe171d,0xf13020,0xf4b52b,.94,.84,''],
    moon:[0xffc496,0x523b8d,0x232745,0xb59bcb,0xe2c276,.94,.85,''],
    warden:[0xb66440,0x20447e,0x105e70,0xc92417,0xd19b54,1.27,1.13,'tiger'],
    veil:[0xffcda0,0x358994,0xeae5ce,0xd8241b,0xffc568,.91,.86,''],
    lyra:[0xe1a16e,0x40775f,0x0e3e37,0x673826,0xe6b25c,.94,.98,'fork'],
    fang:[0xe69662,0xe0741c,0x1b284b,0xab2514,0xffbd43,1.22,1.17,''],
    shen:[0xc77a47,0xd89228,0x292333,0xd92618,0xf9c24c,.89,.88,'moustache'],
    swift:[0xcf8258,0x533152,0x21172a,0x842846,0xcd9150,.82,.79,''],
    page:[0xe79a56,0xffe7c5,0x343b65,0xd62516,0xf3ad41,1.18,1,'']
  };
  const poleIds=['oak','knight','lion','wolf','warden','page'];
  const bowIds=['arrow','rime'];
  const bank = new Map();

  // Each board owns a small LRU of *idle* mesh data. A scout changing
  // opponents can reuse the triangles, never the skeleton, material or pose.
  // The limit counts vertex and index arrays. Exhibits and exports bypass it.
  F.BoardMeshes=class BoardMeshes {
    constructor(limit=6*1024*1024){
      this.live=new Map();this.idle=new Map();this.limit=limit;this.bytes=0;
    }
    take(key){
      const entry=this.idle.get(key);
      if(entry){this.idle.delete(key);this.bytes-=entry.bytes;}
      return entry;
    }
    keep(key,entry){
      const g=entry.g;
      entry.bytes??=Object.values(g.attributes).reduce((sum,a)=>sum+a.array.byteLength,g.index.array.byteLength);
      this.idle.set(key,entry);this.bytes+=entry.bytes;
      while(this.bytes>this.limit)this.take(this.idle.keys().next().value).g.dispose();
    }
    clear(){
      for(const entry of this.idle.values())entry.g.dispose();
      this.idle.clear();this.bytes=0;
    }
  };

  // Metallic highlights and emissive inlays share a single vertex channel.
  function pigment(rgb, gloss=0, light=0) {
    const c = typeof rgb==='number' || typeof rgb==='string' ? new T.Color(rgb) : rgb;
    return {r:c.r,g:c.g,b:c.b,gloss,light};
  }
  const color = c => typeof c === 'object' ? c : pigment(c);
  const mix = (a,b,t) => {
    a = color(a); b = color(b);
    return {r:lerp(a.r,b.r,t),g:lerp(a.g,b.g,t),b:lerp(a.b,b.b,t),gloss:lerp(a.gloss,b.gloss,t),light:lerp(a.light,b.light,t)};
  };
  const mul = (c,t) => {
    c = color(c);
    return {r:c.r*t,g:c.g*t,b:c.b*t,gloss:c.gloss,light:c.light};
  };
  const metal = rgb => pigment(rgb, .85);
  const shine = (rgb,w=.72) => pigment(rgb,.4,w);
  const gold = metal(0xe6a647), steel=metal(0xc5e2ff), white=shine(0xfff9e8,.62);

  // Geometry helpers. A frame keeps the modeling transform separate from joint
  // pivots. The latter stay unrotated until the skeleton has been bound.
  function frame(p,x=0,y=0,z=0,rx=0,ry=0,rz=0) {
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ'));
    m.setPosition(x,y,z);
    return {mesh:p.mesh, bone:p.bone, m:p.m.clone().multiply(m)};
  }
  class Clay {
    constructor() {
      this.pos=[]; this.rgb=[]; this.enamel=[]; this.joints=[];
      this.weights=[]; this.index=[]; this.bones=[];
    }
    joint(parent,name,x=0,y=0,z=0) {
      const i = this.bones.push({name,parent:parent?parent.bone:-1,x,y,z})-1;
      const p = parent?frame(parent,x,y,z):{mesh:this,m:new T.Matrix4()};
      p.bone=i;
      return p;
    }
    point(p,c,x,y,z,shade=1) {
      const a=p.m.elements;
      const i=this.pos.length/3;
      this.pos.push(a[0]*x+a[4]*y+a[8]*z+a[12], a[1]*x+a[5]*y+a[9]*z+a[13], a[2]*x+a[6]*y+a[10]*z+a[14]);
      this.rgb.push(c.r*shade,c.g*shade,c.b*shade);
      this.enamel.push(c.gloss,c.light);
      this.joints.push(p.bone,p.other||0,0,0);
      this.weights.push(1-(p.weight||0),p.weight||0,0,0);
      return i;
    }
    strip(first, n) {
      for(let i=0;i<n;i++) {
        const a=first+i, b=first+(i+1)%n;
        this.index.push(a,b,b+n,a,b+n,a+n);
      }
    }
    close(first,n,reverse) {
      for(let i=1;i<n-1;i++) {
        if(reverse) this.index.push(first,first+i+1,first+i);
        else this.index.push(first,first+i,first+i+1);
      }
    }
    bake() {
      const g = new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
      g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
      g.setAttribute('lacquer',new T.Float32BufferAttribute(this.enamel,2));
      g.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.joints,4));
      g.setAttribute('skinWeight',new T.Float32BufferAttribute(this.weights,4));
      g.setIndex(this.index);
      g.computeVertexNormals();
      g.computeBoundingBox();
      g.boundingSphere = new T.Sphere(V(0,.9,0),2.4);
      return {g,bones:this.bones,users:0};
    }
  }
  // Each cross-section is [height, half-width, half-depth, x, z, dye, blend].
  function loft(p,c,sections,n=10,warp) {
    const b=p.mesh; c=color(c);
    const base=b.pos.length/3;
    for(let j=0;j<sections.length;j++) {
      const [y,rx,rz=rx,cx=0,cz=0,d=c,blend] = sections[j], paint=color(d);
      const part=blend?{...p,other:blend[0].bone,weight:blend[1]}:p;
      for(let i=0;i<n;i++) {
        const a = TAU*i/n;
        const x = cx+sin(a)*rx, z = cz+cos(a)*rz;
        if(warp) {
          const q=warp(x,y,z,a,j);
          b.point(part,paint,q[0],q[1],q[2],q[3]??1);
        } else b.point(part,paint,x,y,z);
      }
      if(j) b.strip(base+(j-1)*n,n);
    }
    b.close(base,n,true);
    b.close(base+(sections.length-1)*n,n,false);
  }
  function egg(p,c,x,y,z,rx,ry=rx,rz=rx,n=9,rings=5) {
    const sections=[];
    for(let k=0;k<=rings;k++){
      const a=PI*(k/rings-.5), s=Math.max(.032,cos(a));
      sections.push([y+ry*sin(a),rx*s,rz*s,x,z,mul(c,.92+.14*sin(a))]);
    }
    loft(p,c,sections,n);
  }
  // Tapered free-form extrusion for braids, roots, horns and garment piping.
  // Nodes are [x,y,z,radius,optional radial depth,optional vertex color].
  function plume(p,c,path,n=7,wide=null) {
    const b=p.mesh, base=b.pos.length/3, tangent=V(), side=V(), normal=V();
    c=color(c);
    for(let j=0;j<path.length;j++) {
      const [x,y,z,w,d=w,paint=c]=path[j], col=color(paint);
      const a=path[Math.max(j-1,0)], l=path[Math.min(j+1,path.length-1)];
      tangent.set(l[0]-a[0],l[1]-a[1],l[2]-a[2]).normalize();
      if(!j) {
        if(wide) side.set(...wide);
        else if(Math.abs(tangent.x)<.90) side.set(1,0,0);
        else side.set(0,1,0);
      }
      normal.crossVectors(side,tangent);
      if(normal.lengthSq()<1e-6) {
        side.set(0,0,1);
        normal.crossVectors(side,tangent);
      }
      normal.normalize(); side.crossVectors(tangent,normal).normalize();
      for(let i=0;i<n;i++){
        const r=TAU*i/n;
        const u=sin(r)*w,v=cos(r)*d;
        b.point(p,col,x+u*side.x+v*normal.x,y+u*side.y+v*normal.y,z+u*side.z+v*normal.z);
      }
      if(j) b.strip(base+(j-1)*n,n);
    }
    b.close(base,n,true); b.close(base+(path.length-1)*n,n,false);
  }
  function rod(p,c,a,b,r,r2=r,n=6,anchorA=p,anchorB=p) {
    const start=p.mesh.joints.length;
    plume(p,c,[[...a,r],[...b,r2]],n);
    if(anchorA!==p||anchorB!==p){
      for(let i=0;i<n;i++){
        p.mesh.joints[start+i*4]=anchorA.bone;
        p.mesh.joints[start+(i+n)*4]=anchorB.bone;
      }
    }
  }
  function hoop(p,c,x,y,z,rx,ry,r,n=20) {
    const path=[];
    for(let i=0;i<=n;i++) path.push([x+rx*cos(i*TAU/n),y+ry*sin(i*TAU/n),z,r]);
    plume(p,c,path,4,[1,0,0]);
  }
  // Beveled enamel plate with an optional raised ridge. Point order is corrected
  // for mirrored silhouettes, the same detail is legible from behind.
  function plate(p,c,pts,z=0,d=.025,ridge=.01) {
    const b=p.mesh, base=b.pos.length/3, n=pts.length;
    c=color(c);
    let cx=0,cy=0,area=0;
    for(let i=0;i<n;i++){
      const [x,y]=pts[i], [u,v]=pts[(i+1)%n];
      cx+=x/n;cy+=y/n;area+=x*v-y*u;
    }
    if(area<0) pts=pts.slice().reverse();
    for(const [s,dz,f] of [[.83,-d,.7],[1,0,.57],[.86,d,1.05]]) {
      for(const [x,y] of pts) b.point(p,c,lerp(cx,x,s),lerp(cy,y,s),z+dz,f);
    }
    b.strip(base,n); b.strip(base+n,n);
    const a=b.point(p,c,cx,cy,z-d-ridge*.7,.82), h=b.point(p,c,cx,cy,z+d+ridge,1.24);
    for(let i=0;i<n;i++){
      const q=base+i,w=base+(i+1)%n;
      b.index.push(a,w,q,h,q+2*n,w+2*n);
    }
  }
  function lozenge(p,c,x,y,z,w,h,d=.012) {
    plate(p,c,[[x,y-h],[x+w,y],[x,y+h],[x-w,y]],z,d,d*1.6);
  }

  const iron=metal(0x354158), bronze=metal(0xad6323), wood=0x612c17, paper=0xffce49;
  function panel(p,c,w,h,z=0,d=.012) {
    plate(p,c,[[-w,-h],[w,-h],[w,h],[-w,h]],z,d,.002);
  }
  function cord(p,c,r,points,n=5){
    plume(p,c,points.map(v=>[...v,r]),n);
  }
  function blossom(p,c,r){
    for(let i=0;i<6;i++){
      const a=i*PI/3;
      egg(p,c,r*.58*cos(a),r*.58*sin(a),0,r*.47,r*.47,r*.31,6,3);
    }
    egg(p,gold,0,0,r*.3,r*.34,r*.34,r*.24,6,3);
  }
  function scroll(p,c,x,y,z,r,s){
    const path=[];
    for(let i=0;i<=13;i++){
      const a=i*.59,d=r*(1-i*.067);
      path.push([x+s*cos(a)*d,y+sin(a)*d,z,r*(.165-.008*i)]);
    }
    plume(p,c,path,5);
  }
  function tassel(p,c,len,w){
    rod(p,gold,[0,0,0],[0,-.036,0],w*.56,w*.6);
    loft(p,c,[[-len,w, w,0,0,mul(c,.53)],[-len*.78,w,w],[-.028,w*.39,w*.39]],9);
  }
  function pennant(p,c,len,w){
    rod(p,wood,[0,-.15,0],[0,len,0],.019);
    rod(p,gold,[0,len,0],[0,len+.097,0],.036,.001);
    const q=frame(p,0,len-.025,0);
    plate(q,c,[[0,0],[-w*.65,.041],[-w,-.027],[-w*.64,-.226],[0,-.313]],0,.012);
    for(const s of sides){
      cord(q,RED,.012,[[0,-.035,.019*s],[-w*.62,.002,.019*s],[-w*.91,-.04,.019*s]]);
      const seal=frame(q,-w*.39,-.139,.025*s,0,0,.785);
      panel(seal,RED,.085,.085,0,.006);
      for(let i=-1;i<=1;i++) rod(seal,IVORY,[i*.033,-.045,.016*s],[i*.033,.045,.016*s],.007);
    }
  }
  // Curved clumps with a broad satin highlight. Each ridge is part of the
  // moving lock rather than a card pointing at the camera.
  function tress(p,c,points,detail,wide=[1,0,0]) {
    const b=p.mesh,start=b.rgb.length;
    const path=detail?flow(points):points,n=detail?12:6;
    const strands=path.map(([x,y,z,r,d],i)=>{
      const t=i/(path.length-1);
      return [x,y,z,r,d,mul(c,.76+.71*sin(t*PI)+.39*cos(13*t))];
    });
    plume(p,c,strands,n,wide);
    if(detail)for(let j=start;j<b.rgb.length;j+=3){
      const a=TAU*((j-start)/3%n)/n,light=.86+.28*cos(4*a+.6)+.35*cos(a-.44);
      for(let k=0;k<3;k++)b.rgb[j+k]*=light;
    }
  }
  function coiffure(head,locks,id,w,detail) {
    const is=(...ids)=>ids.includes(id);
    const c=portraits[id][7],silk=mix(c,0x977487,.043);
    const lady=is('sage','fang'),free=is('forge','warden'),pony=is('veil','page','rime');
    const youth=is('moon','swift','page','thorn','veil');
    const wave=is('wolf','moon','thorn','ash','frost','knight','lion','solar','ember','falcon','lyra');
    loft(head,c,[[-.125,w*.9,.154,0,-.024],[.003,w+.017,.195,0,-.009],[.127,w*.923,.174,0,-.016],
      [.178,.115,.125,0,-.017],[.202,.061,.073]],detail?32:14,
      (x,y,z,a,i)=>[x,y+[.195,.091,.006,0,0][i]*smooth((cos(a)+.15)*1.54),z,.85+.28*cos(a*8)]);
    for(const s of sides){
      const limit=lady?-.103:youth?-.085:-.053;
      const t=w*s;
      tress(head,c,[[.61*t,.106,.09,.036,.027],[t*.756,.077,.08,.039,.024],
        [t*.943,-.005,.072,.035,.026],[t*.83,limit,.106,.004,.003]],detail,[0,0,1]);
      if(lady||youth||is('frost','wolf','lion')){
        const curl=!!(lady||id==='moon'||id==='thorn'||id==='page');
        tress(head,silk,[[t*.19,.117,.136,.038,.026],[t*.51,.098,.157,.035,.028],
          [t*.76,.064,.105,.027,.022],[t*1.015,.026,.089,.021,.019],
          [t*(curl?1.23:1.07),curl?.029:-.06,.082,.002,.0015]],detail);
        if(detail){
          const fall=limit-.027;
          tress(head,c,[[t*.716,.076,.101,.014,.015],[t*.93,.03,.082,.022,.014],
            [t*.894,-.02,.103,.019,.012],[t*1.11,fall+.009,.102,.009,.008],
            [t*.93,fall,.107,.001,.001]],true,[0,0,1]);
          if(lady||id==='moon'){
            tress(head,silk,[[t*.13,.122,.146,.031,.024],[t*.28,.094,.167,.037,.027],
              [t*.62,.069,.159,.027,.018],[t*.86,.058,.131,.019,.012],[t,.016,.138,.002,.002]],true);
          }
        }
      }
      if(lady){
        for(let i=0;i<(detail?4:2);i++){
          const x=.045*i;
          tress(head,i%2?c:silk,[[s*.028,.137,-.022,.061,.04],[s*(.08+x),.157,-.083+.038*i,.071,.04],
            [s*(.097+x),.097,-.176+.038*i,.061,.052],[s*(.076+x),.028,-.161+.038*i,.052,.031],
            [s*(.051+x),-.078,-.14+.027*i,.006,.004]],detail);
        }
      }
    }
    if(free){
      // Li Kui's short, unruly crown and Ruan Xiaoqi's pulled-back knot.
      for(let i=0;i<(detail?23:14);i++){
        const a=i*2.399,x=sin(a),z=cos(a);
        const h=.117+.073*sin(3*i),wind=.084*cos(7*i);
        tress(head,mul(silk,.81+.29*cos(2*i)),[[x*.075,h*.71,z*.102,.044,.048],
          [x*.157,h+.049,z*.139,.059,.056],[x*.213+.023,h+.03,z*.16-.065,.056,.046],
          [x*.248+wind,h-.018,z*.171-.127,.026,.018],
          [x*.272+wind,h+.06*cos(5*i),z*.18-.147,.002,.002]],detail);
      }
    }
    if(pony||wave){
      const short=is('moon','falcon','lyra'),count=detail?6:4;
      const len=id==='ash'?.55:id==='thorn'?.464:short?.313:.403;
      for(let i=-count;i<=count;i++){
        const t=i/count,x=sin(t*1.53),z=-cos(t*1.53);
        const dx=.049*sin(9*i+1.3),h=.053*cos(i*2.3);
        const path=pony?[
          [x*.033,.092,.029,.043,.038],[x*.061,.203,-.067,.055,.037],
          [x*.086,.144,-.193,.061,.046],[x*.113-.041,.013,-.24,.069,.044],
          [x*.109+.017,-.139+h,-.283,.047,.038],[x*.121+.087+dx,-.231+h,-.349,.017,.016],
          [x*.129+.095+dx,-.187+h,-.382,.003,.003]
        ]:[
          [x*.108,.066,.109+z*.124,.041,.038],[x*.155,-.052,.116+z*.163,.063,.045],
          [x*.179+dx*.23,-.125,.106+z*.221,.067,.055],
          [x*.191-.039,-.192,.074+z*.27,.066,.048],
          [x*.216+dx*.34,-len*.71+h*.5,.042+z*.324,.057,.041],
          [x*.249+dx,-len+.066*t*t+h,.008+z*.364,.018,.014],
          [x*.26+dx,-len+.084*t*t+h*.81,.012+z*.398,.002,.002]
        ];
        if(!detail){path.splice(4,1);path.splice(2,1);}
        const pitch=pony?0:1.1*t;
        tress(locks,mul(i%2===0?c:silk,1+.33*sin(i*2.68)),path,detail,[cos(pitch),0,sin(pitch)]);
      }
    }
    if(detail&&id!=='moon'&&(lady||youth||is('lion','arrow','frost','knight','shen'))){
      // Spiral around the actual topknot instead of adding a faceted sphere.
      for(let i=0;i<9;i++){
        const a=i*TAU/9,r=lady?.132:.094;
        const node=(d,y,phase,rad)=>[d*sin(a+phase)*r,y+.204,-.05+cos(a+phase)*.097*d,rad,rad*.7];
        tress(head,i%2?c:silk,[node(.58,0,0,.028),node(1,.024,.2,.037),
          node(.92,lady?.097:.078,.69,.043),node(.46,lady?.141:.107,1.23,.028),
          node(.21,lady?.111:.085,1.34,.006)],true,[cos(a),0,-sin(a)]);
      }
    }
  }

  function handSculpt(palm,skin,s,bulk,id,detail){
    // A palm under the metacarpals, four fingers wrapping the shaft, and a
    // thumb opposing the index. This local frame is common to both IK hands.
    const palmShade=mix(skin,0x813728,.24),nail=mix(skin,0xffcfab,.42);
    const soft=s>0&&['oak','halo','shen','ember'].includes(id);
    const scale=Math.min(1.14,.83+.19*bulk);
    if(!detail){
      // Keep the small silhouette legible at board distance.
      egg(palm,skin,.011*s,-.006,-.008,.057*bulk,.067,.057*bulk,8,4);
      for(let i=0;i<4;i++)egg(palm,mul(skin,.83+.056*i),.012*s,i*.027-.047,.045,.048,.017,.027,6,3);
      egg(frame(palm,-.037*s,.026,.039,0,0,-s*.68),skin,0,0,0,.027,.049,.03,6,3);
      return;
    }
    const p=soft?frame(palm,0,0,0,-.34,s*.15):palm;
    const knuckle=(x,y,z,w,d)=>[s*x*scale,y*scale,z*scale,w*scale,d*scale];
    egg(p,palmShade,.017*s*scale,-.006,-.012,.047*scale,.068*scale,.047*scale,12,8);
    egg(p,skin,.032*s*scale,-.004,-.003,.039*scale,.055*scale,.052*scale,12,8);
    for(let i=0;i<4;i++){
      const r=[.0136,.0155,.016,.0158][i],y=[-.047,-.020,.008,.036][i];
      const v=i-1.55,edge=Math.abs(v),length=.045-.004*edge;
      const path=[
        knuckle(.031,y*.79,-.031,r*1.14,.021),
        knuckle(.053,y*.97,-.007,r*1.11,.022),
        knuckle(.058-.004*edge,y,.035,r*1.17,.02),
        knuckle(.042,y,.053,r,.018),
        knuckle(.013,y,.061,r*1.05,.016),
        knuckle(soft?-.018:-.021,y+.003,.057,r*.99,.015),
        knuckle(soft?-length*1.4:-length,y+.005,soft?.049:.033,r*.83,.013),
        knuckle(soft?-length*1.52:-length,y+.004,soft?.039:.026,.005,.005)
      ];
      const smoothPath=flow(path).map(([x,h,z,w,d],j,arr)=>{
        const t=j/arr.length;
        return [x,h,z,w,d,mix(palmShade,skin,.46+.39*sin(PI*t)+.12*cos(t*19))];
      });
      plume(p,skin,smoothPath,9,[0,1,0]);
      if(i<2){
        const q=frame(p,s*(soft?-.054:-.046),y*scale+.005,.048,0,-s*.8);
        egg(q,nail,0,0,0,.012,.009,.003,8,4);
      }
    }
    const thumb=flow([knuckle(-.004,.021,-.047,.023,.026),knuckle(-.034,.047,-.032,.032,.029),
      knuckle(-.054,.052,.005,.026,.022),knuckle(-.063,.037,.043,.022,.019),
      knuckle(-.051,.024,.066,.02,.016),knuckle(-.03,.014,.072,.018,.016),
      knuckle(-.021,.01,.068,.008,.007)]);
    plume(p,skin,thumb,10,[1,0,0]);
    const nailFrame=frame(p,-s*.038*scale,.016*scale,.086*scale,.22,-.17*s,-.4*s);
    egg(nailFrame,nail,0,0,0,.013,.011,.0038,10,5);
  }

  // Row strips are kept in the bind pose until Clay.bake triangulates them.
  // Mirrored pieces must keep the same outward normal as their counterparts.
  function patch(p,n,m,flip,point) {
    const b=p.mesh,base=b.pos.length/3;
    for(let j=0;j<=m;j++) for(let i=0;i<=n;i++){
      const [x,y,z,c,light=1]=point(i/n,j/m,i,j);
      b.point(p,color(c),x,y,z,light);
      if(i&&j){
        const a=base+(j-1)*(n+1)+i-1,h=a+n+1;
        if(flip)b.index.push(a,h,h+1,a,h+1,a+1);
        else b.index.push(a,a+1,h+1,a,h+1,h);
      }
    }
  }
  // Corner cutting gives a fine, bent sweep without overshooting the
  // silhouette at the crown. All entries must contain the same channels.
  function flow(path) {
    const result=[path[0]];
    for(let i=1;i<path.length;i++){
      for(const t of [.25,.75])result.push(path[i-1].map((v,j)=>lerp(v,path[i][j],t)));
    }
    result.push(path[path.length-1]);
    return result;
  }
  // A profile controls the planes of the face as well as the expression.
  // cheek width, chin ratio, length, eye height, canthus rise, brow mass,
  // mouth corner lift, hair colour. Eyes use local face dimensions in mm.
  const portraits={
    oak:    [191,.66,1.01,21,  9,19,-6,0x2f1b1a],
    arrow:  [167,.53,1.05,16,  9,14,-5,0x221c24],
    sage:   [161,.45, .98,18, 11,12, 8,0x251922],
    thorn:  [175,.59,1.05,14, 10,17,-6,0x201c26],
    knight: [180,.58,1.05,12, 13,17,-3,0x221920],
    solar:  [155,.47,1.08,14,  8,13,-1,0x29212a],
    lion:   [179,.61,1.02,15,  8,16,-2,0x261d21],
    halo:   [193,.67, .95,14,  4,16, 7,0x201923],
    frost:  [159,.45,1.05,14,  9,15,-4,0x231e2b],
    tusk:   [180,.59,1.06,16,  7,18,-7,0x373039],
    rime:   [160,.45,1.01,16, 10,13,-1,0x2e2029],
    wolf:   [177,.56,1.04,17,  9,18,-7,0x251c21],
    ember:  [184,.64,1.01,17,  6,17,-5,0x281b1b],
    forge:  [196,.70,1.02,22, 10,22,-9,0x241b20],
    falcon: [163,.49,1.01,15, 10,14, 2,0x2a1e26],
    ash:    [153,.42,1.01,18, 11,12, 0,0x251a22],
    moon:   [159,.45,1.01,15, 10,13, 8,0x282334],
    warden: [184,.59, .99,23,  8,18,-7,0x271c20],
    veil:   [165,.50,1.02,16,  8,15, 6,0x251d23],
    lyra:   [158,.48,1.09,14,  5,12, 2,0x31252a],
    fang:   [194,.63, .93,15,  7,14, 9,0x2b1c20],
    shen:   [159,.43,1.11,14,  9,14,-6,0x241c24],
    swift:  [154,.40,1.05,12, 13,10,12,0x241c26],
    page:   [171,.54,1.03,16,  8,16, 3,0x25202a]
  };
  function portrait(head,id,skin,trim,beard,detail) {
    const b=head.mesh,is=(...group)=>group.includes(id);
    const [width,chin,L,eye,rise,brow,lift,hair]=portraits[id],w=width/1000;
    const lady=is('ash','sage','fang'),youth=is('moon','veil','page','rime','falcon','ash','swift','sage');
    const round=is('oak','forge','wolf','warden'),elder=is('tusk','lyra','halo','solar','frost','ember');
    const long=is('knight','solar','lyra','frost','tusk');
    const faceShade=mix(skin,0x802725,.21),rouge=mix(skin,0xe03f35,lady?.37:.24);
    const jaw=((.626+chin*.57))*w,temple=w*.978;
    const earTop=.009,eyeY=-.027,eyeX=w*(lady?.422:.415),eyeW=w*(lady?.294:round?.262:.273);
    const noseW=(lady?.019:youth?.021:round?.029:.0245);
    const noseH=elder?.044:lady?.027:round?.041:.036;
    // y, half breadth, front plane, occipital plane. Increasing the sampling
    // density near the sockets keeps their visible borders flush at all LODs.
    const sections=[
      [-.191,.195*w,.121,.076],[-.183,(.16+.39*chin)*w,.148,.031],
      [-.169,(.23+.56*chin)*w,.161,-.048],[-.147,w*(.235+.803*chin),.166,-.103],
      [-.127,jaw*.877,.17,-.128],[-.095,jaw,.172,-.149],
      [-.069,w*.975,.172,-.161],[-.04,w,.169,-.173],
      [-.014,temple,.171,-.18],[.014,temple,.178,-.184],
      [.046,w*.99,.177,-.184],[.084,w*.976,.164,-.177],
      [.123,w*.89,.138,-.157],[.157,w*.70,.099,-.131],
      [.179,w*.5,.064,-.093],[.193,w*.301,.037,-.071],[.199,w*.117,.004,-.04]
    ];
    for(const r of sections)if(r[0]<eyeY)r[0]=eyeY+(r[0]-eyeY)*L;
    // C1 cubic interpolation across the zygoma and jaw. The lips and lids
    // sample exactly the same function as the skull, including in profile.
    function planes(y){
      let n=1;
      while(n<sections.length-1&&y>sections[n][0])n++;
      const a=sections[n-1],h=sections[n],f=clamp((y-a[0])/(h[0]-a[0]));
      const prev=sections[Math.max(0,n-2)],next=sections[Math.min(n+1,sections.length-1)];
      const stride=h[0]-a[0],k=f*(1-f);
      function curve(i){
        const m1=(h[i]-prev[i])*stride/(h[0]-prev[0]),m2=(next[i]-a[i])*stride/(next[0]-a[0]);
        return lerp(a[i],h[i],smooth(f))+k*((1-f)*m1-f*m2);
      }
      return [curve(1),curve(2),curve(3)];
    }
    const bell=(v,r)=>Math.exp(-v*v/(r*r));
    const yn=y=>eyeY+(y-eyeY)/L;
    function mask(x,y){
      const l=Math.abs(x);
      return clamp((.057-y)/.027)*clamp((y+.135)/.034)*clamp((-x-.006+.009*sin(83*y))/.016)*
        clamp((.145-l+.01*sin(137*y))/.015);
    }
    function shape(x,y,cosA){
      const ab=Math.abs(x),a=yn(y);
      const cheek=bell(ab-.088,.044)*bell(a+.065,.027);
      const socket=bell(ab-eyeX,.042)*bell(a+.026,.021);
      const chin=bell(x,.06)*bell(a+.156,.019);
      const muzzle=bell(x,.066)*bell(a+.106,.022);
      const ridge=bell(ab-.066,.065)*bell(a-.009,.023);
      const nostril=bell(ab-noseW*.87,noseW*.60)*bell(a+.080,.010);
      const tip=bell(x,noseW)*bell(a+.073,.016);
      const bridge=bell(x,noseW*.68)*bell(a+.04,.053);
      const offset=.007*cheek-.009*socket+.005*chin+.005*muzzle+
        (lady?.004:.009)*ridge+noseH*(.72*tip+.60*bridge+.49*nostril);
      return offset*clamp(cosA*3);
    }
    function surface(x,y) {
      const [r,f,z]=planes(y),q=Math.sqrt(Math.max(0,1-(x/r)**2));
      return (f+z)*.5+(f-z)*.5*q+shape(x,y,q);
    }
    function stain(x,y){
      const l=Math.abs(x),a=yn(y);
      let c=mix(skin,rouge,clamp(bell(l-.096,.039)*bell(a+.063,.024)+.79*bell(x,.027)*bell(a+.081,.016)));
      c=mix(c,faceShade,clamp(bell(l-eyeX,.058)*bell(a+.018,.026)+.55*bell(a+.093,.008)*bell(x,.031)));
      c=mul(c,1+.13*bell(x,noseW*.55)*bell(a+.05,.039)-
        .09*bell(l-noseW*.91,noseW*.41)*bell(a+.055,.031)-.13*bell(x,noseW*1.45)*bell(a+.089,.009));
      if(id==='arrow')c=mix(c,0x1d6265,.91*mask(x,y));
      return c;
    }
    const ring=[];
    for(let i=0;i<sections.length;i++){
      const [y,rx,f,z]=sections[i];
      if(i&&detail){
        const count=i>=5&&i<=7?5:i>=12?2:3;
        for(let j=1;j<count;j++){
          const h=lerp(sections[i-1][0],y,j/count),[r,a,d]=planes(h);
          ring.push([h,r,(a-d)*.5,0,(a+d)*.5]);
        }
      }
      ring.push([y,rx,(f-z)*.5,0,(f+z)*.5]);
    }
    const n=detail?76:21,base=b.pos.length/3;
    // Cosine redistributes front loops towards the lips and nose. Back
    // loops remain broad under the hair. Paint recesses and cheek warmth.
    for(let j=0;j<ring.length;j++){
      const [y,rx,rz,,cz]=ring[j];
      for(let i=0;i<n;i++){
        const a=i*TAU/n,theta=a-(detail?.81:.61)*sin(a),q=cos(theta),x=sin(theta)*rx;
        const z=cz+q*rz+(q>0?shape(x,y,q):0);
        const socket=bell(Math.abs(x)-eyeX,.044)*bell(y-eyeY,.026);
        const shade=q<=0?.81:.85+.16*q-.163*socket-.11*bell(y+.09,.01)*bell(x,.032)-.17*bell(y+.182,.032)-.055*bell(y-.06,.029);
        b.point(head,q>0?stain(x,y):color(skin),x,y,z,shade);
      }
      if(j)b.strip(base+(j-1)*n,n);
    }
    b.close(base,n,true);b.close(base+(ring.length-1)*n,n,false);
    const lids=detail?frame(b.joint(head,'lids',0,eyeY,0),0,-eyeY,0):head;
    const brows=detail?b.joint(head,'brows'):head;
    const browColor=elder&&id==='tusk'?0x3f3640:hair;
    for(const s of sides){
      const X=t=>s*(eyeX+t*eyeW),Y=t=>eyeY+.001*rise*t;
      const h=eye*.001;
      const aperture=t=>Math.max(.001,1-t*t);
      const top=t=>Y(t)+h*(.96-.12*t)*aperture(t);
      const bottom=t=>Y(t)-h*(.95+.11*t)*aperture(t);
      // Curved cornea tucked under a double upper lid. The iris and the
      // reflections share this curved surface even in three-quarter view.
      const lens=(x,y)=>{
        const t=(Math.abs(x)-eyeX)/eyeW,f=(y-Y(t))/h;
        return surface(x,y)+.0028+Math.max(0,.013*(1-t*t)-.004*f*f);
      };
      const side=s<0,lidW=detail?22:8;
      patch(lids,lidW,detail?6:3,side,(u,v)=>{
        const t=u*2-1,x=X(t),y=lerp(bottom(t),top(t),v);
        return [x,y,lens(x,y),mix(0xfff4dc,0xc28a72,.68*t*t),.98-.34*v**4];
      });
      const irisX=eyeX-eyeW*(id==='swift'?.15:.105),irisY=eyeY+(round?.001:.0026);
      const rad=round?.0191:lady?.0202:youth?.0179:.0169;
      const irisColor=id==='ash'?0xbd592a:id==='moon'?0xad7357:id==='wolf'?0x9a6032:0xa75c23;
      const sight=(u,v)=>[s*(irisX+u*rad),irisY+v*rad];
      const ringSize=detail?28:10;
      const rim=detail?[[.036,0x100e17],[.49,0x18121a],[.55,0x38222a],[.68,irisColor],[.86,0x603223],[.91,0x291c23],[1,0x21161f]]:
        [[.04,0x120f16],[.55,0x18131b],[.73,irisColor],[1,0x251622]];
      patch(lids,ringSize,rim.length-1,s>0,(u,v,i,k)=>{
        const [r,tint]=rim[k],a=u*TAU;
        const [x,raw]=sight(cos(a)*r,sin(a)*r),t=(Math.abs(x)-eyeX)/eyeW;
        const y=Math.max(bottom(t),Math.min(top(t),raw));
        const lum=.66-.39*sin(a)+(detail?.113*sin(9*a):0);
        return [x,y,lens(x,y)+.0015+.0008*(1-r),tint,lum];
      });
      for(const [dx,dy,r] of detail?[[-.31,.24,.0046],[.35,-.38,.0019]]:[[-.29,.18,.0048]]){
        const x=s*irisX+rad*dx,y=irisY+rad*dy;
        egg(lids,white,x,y,lens(x,y)+.0026,r,r,.0019,detail?8:5,3);
      }
      for(const upper of [true,false]){
        const dir=upper?1:-1;
        const outline=t=>upper?top(t):bottom(t);
        const rimWidth=t=>(upper?(lady?.0073:elder?.0036:.0047):.0019)*(.24+.85*(1-t*t)+.27*(1+t));
        // The ink edge tapers where the two lids meet.
        patch(lids,lidW,1,side===upper,(u,v)=>{
          const t=2*u-1,x=X(t),a=outline(t),y=a+dir*rimWidth(t)*(v-.23);
          return [x,y,lens(x,a)+.0037-v*.0003,upper?hair:mix(hair,skin,.22)];
        });
        if(detail){
          patch(lids,lidW,4,side===upper,(u,v)=>{
            const t=2*u-1,x=X(t),a=outline(t),width=(upper?.016:.012)*(.23+.77*aperture(t)),y=a+dir*(rimWidth(t)*.68+v*width);
            const c=stain(x,y),ink=upper?mix(c,0x64322b,.45):mix(c,0x9e503d,.19);
            return [x,y,lerp(lens(x,a)+.0028,surface(x,y)-.001,v)+.003*sin(PI*v),mix(c,ink,upper?.56*bell(v-.74,.19):.39*(1-v)),.94+.11*sin(v*PI)];
          });
        }
      }
      if(lady||is('moon','swift','knight','rime')){
        const ticks=lady&&detail?2:1;
        for(let i=0;i<ticks;i++) {
          const t=.66+i*.12;
          const x=X(t),y=top(t);
          plume(lids,hair,[[x,y+.002,lens(x,y)+.003,.005-i*.001],
            [x+s*.014,y+.005,lens(x,y)-.004,.003],[X(1.17+.11*i),Y(1)+.019-.008*i,surface(X(1.09),Y(1))+.007,.0005]],4,[0,1,0]);
        }
      }
      // Brow brush strokes and individual tail hairs.
      const mild=is('halo','fang','lyra','veil','moon','rime','solar');
      const t0=round?-.951:id==='swift'?-1.13:-1.04,th=brow*.00089;
      const tail=round||is('knight','thorn','tusk')?.016:elder?.033:.026;
      const arch=elder?.009:lady?.011:mild?.009:.004;
      const line=t=>eyeY+h+(round?.024:.023)+(mild?.010:lady?.015:id==='knight'?.026:round?.022:.019)*t
         +arch*Math.sin(Math.PI*(t+.79)*.66)+(is('swift','moon','sage')?.004*s:0)-tail*smooth((t-.39)/1.16);
      const browQ=(t,v)=>{
        const x=X(t),height=th*(.58+.46*(1-t*t*.45))*Math.max(.025,1-smooth((t-.24)/1.23))*(.77+.23*smooth((t+.98)/.33));
        const y=line(t)+height*v;
        return [x,y,surface(x,y)+.005+height*(1-v*v)*.48+.001*(1-t*t)];
      };
      patch(brows,detail?19:8,detail?6:2,side,(u,v)=>{
        const t=lerp(t0,1.46,u),a=browQ(t,v*2-1);
        return [...a,browColor,.74+.76*bell(v-.73,.17)];
      });
      if(detail){
        for(let i=0;i<5;i++){
          const t=t0+.21*i,v=.22+.11*i,q=browQ(t,v);
          const hairpin=[...q,.0013];
          const [x,y,z]=browQ(t+.375,.89);
          plume(brows,mul(browColor,1.55),[hairpin,[x,y+.003,z+.001,.0004]],4);
        }
      }
      // Shell, lobe, ear bowl and antihelix.
      const ep=frame(head,(w-.006)*s,earTop-.052,-.008,0,s*.49,s*.255);
      const el=id==='swift'?1.28:1;
      egg(ep,mul(rouge,.92),s*.014,0,0,.034*el,.057,.029,detail?15:7,detail?10:4);
      if(detail){
        egg(ep,mul(faceShade,.58),s*.014,.004,.024,.018*el,.035,.007,10,6);
        plume(ep,skin,[[s*.004,.033,.018,.008],[s*.012,.049,.018,.008],[s*.031*el,.048,.017,.008],
          [s*.046*el,.028,.01,.007],[s*.041*el,-.012,.019,.006],[s*.026,-.042,.02,.007],[s*.009,-.046,.017,.009]],7);
        plume(ep,rouge,[[s*.019,-.024,.028,.005],[s*.031,.003,.023,.006],[s*.022,.025,.031,.004],[s*.01,.019,.03,.002]],6);
      }
      if(lady){
        hoop(head,trim,s*(w+.014),-.122,.015,.021,.032,.0065,detail?22:10);
        egg(head,trim,s*(w+.014),-.094,.015,.01,.011,.009,7,4);
        if(id!=='fang')egg(head,RED,s*(w+.014),-.155,.017,.012,.019,.013,7,4);
      }
      if(detail&&elder){
        for(let k=0;k<2;k++){
          const dots=[.35,.62,.94,1.16].map((t,i)=>{
            const x=X(t),y=bottom(t)-.014-k*.005+(i===3?-.005*k:0);
            return [x,y,surface(x,y)+.001,i===1?.0017:.0005];
          });
          plume(head,mul(faceShade,.77),dots,4);
        }
      }
      const nx=s*noseW*.85,ny=eyeY-.056*L;
      if(detail){
        const wing=frame(head,nx,ny,surface(nx,ny)+.0005,.43,s*.32,-.16*s);
        egg(wing,mul(faceShade,.28),0,0,.001,noseW*.338,.0028,.0035,9,4);
      }
    }
    // A vermilion bow, corners and a shallow chin crease. Upper and lower
    // lips use separate sweeps to keep the dark parting line narrow.
    const mw=is('swift','halo','fang','forge')?.057:lady?.046:round?.051:.046;
    const lips=(t)=>{
      const corner=.001*lift*(t*t)*(id==='swift'||id==='moon'?1+.54*t:1);
      return eyeY-.091*L+corner-.0012*bell(t,.19)+.0005*sin(t*3);
    };
    for(const lower of [true,false]){
      const c=lady?0xb92830:mix(skin,0x8c3025,beard?.47:.42);
      patch(head,detail?22:10,detail?5:2,lower,(u,v)=>{
        const t=u*2-1,f=Math.max(.001,1-t*t),x=t*mw,mid=lips(t);
        const y=mid+(lower?-1:1)*v*(lower?.008*L:.005+.002*bell(Math.abs(t)-.32,.19))*f;
        const z=surface(x,y)+(.003+.005*Math.sin((v+.07)*PI))*f+.0015*(1-v);
        return [x,y,z,mix(c,stain(x,y),smooth((v-.59)*2.42)*.83),lower?.76+.28*bell(v-.54,.24):.67];
      });
    }
    const pts=Array.from({length:detail?15:7},(_,i)=>{
      const t=i/(detail?7:3)-1,x=t*mw,y=lips(t);
      return [x,y,surface(x,y)+.005*(1-t*t)+.0015,.0011+.0011*(1-t*t)];
    });
    plume(head,0x4a1719,pts,detail?6:4);
    if(detail&&!beard){
      const x0=mw*.48,y=eyeY-.112*L;
      plume(head,mul(faceShade,.8),[[-x0,y,surface(-x0,y),.0006],[0,y-.002,surface(0,y)+.0005,.0018],[x0,y,surface(x0,y),.0005]],4);
    }
    if(!beard)return;
    const wild=is('forge','oak'),wide=wild||is('wolf','warden','halo','tusk');
    const j=long?b.joint(head,'beard',0,-.151,.157):null;
    const tuft=j?frame(j,0,.151,-.157):head;
    const length=({cascade:.458,fork:.323,wild:.192,full:.143,tiger:.089,square:.076,point:.071})[beard];
    // A lower mass at the jaw, then overlapping curved locks. The parting
    // and the curl of the tips distinguish a river fighter from a scholar.
    const number=detail?8:4,grey=id==='tusk';
    if(length){
      const reach=wide?w*.938:id==='lion'?.116:id==='arrow'?.064:.085;
      for(let i=-number;i<=number;i++){
        const t=i/number,d=Math.abs(t),a=Math.sign(i);
        const wisp=cos(i*8.351),kink=sin(i*1.75),curl=sin(i*4.93);
        const base=reach*t;
        const start=eyeY+L*(-.119+(wide?.113*d**2:.008*d));
        const rz=surface(base,start);
        const r=(wild?.041:wide?.031:long?.03:.022)*(detail?.75:1)*(.95+.16*wisp);
        const split=beard==='fork'?a*.047*smooth(d*2.7):0;
        const end=-.159*L-length*(1-(long?.4:.78)*d**2)+(wild?.021:long?.027:.013)*wisp;
        const z=.191-(wide?.072:.041)*d*d;
        const fx=long?.032*cos(t*3.6):wild?.013*kink:.005*curl;
        const targetX=base*(beard==='square'?.93:long?.61:wild?.89:.74)+split+.010*kink;
        const k=grey&&(i%4===0||Math.abs(i)===number)?0x665c61:mul(hair,.76+.39*(1+sin(i*3.71)));
        let path=[[base,start+.007+.004*curl,rz-.017,r*.53],
          [base+.004*kink,start-.013,rz+.0007,r*.93],
          [base*.89+fx*.37,lerp(start,end,.39),z,r*1.17],
          [targetX+fx,lerp(start,end,.71),z+.014+(long?.038:0),r*.68],
          [targetX+.006*curl,end,.199+(long?.072:0)-.073*d+.007*wisp,.0012]];
        if(detail){
          path.splice(2,0,[base*.93+.006*curl,lerp(start,end,.25),lerp(rz,z,.69),r*1.07]);
          path.splice(4,0,[base*.73+split*.63+fx,lerp(start,end,.53),z+.013+(long?.021:0),r]);
          path.splice(6,0,[targetX+fx*.46,lerp(start,end,.89),z+.018+(long?.065:0),r*.41]);
          path=flow(path);
        }else path.splice(1,1);
        plume(tuft,k,path,detail?8:5);
        if(detail){
          for(const lane of [.21]){
            const filament=path.map(([x,y,z,r],i)=>[x+r*lane,y,z+r*(1-.56*lane*lane)-.001,.00017+r*.05]);
            plume(tuft,mix(k,0xb58460,lane>0?.059:.10),filament,4);
          }
        }
      }
      if(wide)for(const s of sides){
        for(let i=0;i<(detail?4:2);i++){
          const u=i/(detail?4:2),x=(w*.958-u*.044)*s,y=-.029-.060*u;
          const z=surface(x,y);
          plume(head,mul(hair,1+u*.41),[[x,y+.023,z-.016,.017],[x+s*.008,y-.018,z-.002,.027],
            [x+s*.01,y-.049,z+.014,.021],[x+s*(wild?.041:.008),y-.064,z+.017,.002]],detail?7:5);
        }
      }
    }
    for(const s of sides){
      const up=is('ember','halo','warden'),curl=id==='ember';
      const path=[[s*.0015,-.098*L,.177,.004],[s*.022,-.097*L,.18,.009],
        [s*.048,-.099*L,.174,up?.014:.011],[s*.072,(up?-.103:-.111)*L,.162,.010],
        [s*.089,(up?-.101:long?-.143:-.132)*L,.158,.007],
        [s*(curl?.158:long?.122:.107),up?-.087:long?-.207:-.149,.149,.0016]];
      const hairs=detail?flow(path):path;
      plume(head,hair,hairs,detail?9:5,[0,1,0]);
      if(detail){
        plume(head,mul(hair,1.29),hairs.map(([x,y,z,r])=>[x,y+r*.39,z+r*.37,r*.63]),7,[0,1,0]);
        plume(head,mix(hair,0x986954,.17),hairs.map(([x,y,z,r])=>[x,y+r*.32,z+r*1.03,r*.116]),4);
      }
    }
  }


  function sculpt(id,detail=false){
    const [skin,dye,under,belt,border,w,chin,beard]=palettes[id];
    const is=(...names)=>names.includes(id);
    const lady=is('sage','ash','fang'), scholar=is('solar','halo','lyra','frost');
    const armor=is('arrow','knight','lion','tusk','rime','ember','falcon','ash');
    const bare=is('page','oak','forge','veil'), heavy=w>1.15;
    const wide=is('halo','fang','forge'), open=is('forge','page','oak');
    const helmet=is('tusk','rime','ember','falcon','ash','lion');
    const bows=bowIds.includes(id), pole=poleIds.includes(id);
    const hair=portraits[id][7], cloth=pigment(dye,.06), trim=metal(border);
    const scale=is('lion','rime')?metal(0xc5d0d6):is('tusk','shen')?iron:id==='ember'?pigment(0x803c29,.3):id==='falcon'?gold:metal(dye);
    const shoe=0x34252a, tattoo=id==='page'?0x2a476e:0x203e55;
    const b=new Clay(), root=b.joint(null,'world'), hips=b.joint(root,'hips',0,.785,0);
    const body=b.joint(hips,'spine',0,.075,0), head=b.joint(body,'head',0,.565,.018);
    const locks=b.joint(head,'locks',0,.047,-.133), hem=b.joint(hips,'hem',0,.058,-.012);
    const cape=b.joint(body,'cape',0,.328,-.117);
    const shoulder=.222*w, chest=.209*w, girth=(wide?.195:.159)*w, depth=heavy?.173:.145;
    const arms={};

    // The board and the close view use the same silhouettes and joint anchors.
    // Only fine chased work, embroidery, laces and the finer folds need extra cuts.
    const leggings={};
    const silk=id==='moon'?0x963740:belt, binding=is('oak','thorn','forge')?0xa67346:trim;
    const brass=metal(0xd89b50), pewter=metal(0x8795a0), edgeSteel=metal(0xe6f2ff);
    const ring=(p,c,y,r,h=.012,n=10)=>rod(p,c,[0,y-h,0],[0,y+h,0],r,r,n);
    function gem(p,c,x,y,z,r){
      egg(p,c,x,y,z,r,r,r*.7,6,3);
    }
    function rosette(p,c,r,n=6){
      for(let k=0;k<n;k++){
        const leaf=frame(p,0,0,0,0,0,TAU*k/n);
        plate(leaf,k%2?c:mul(c,.86),[[0,r*.106],[r*.37,r*.68],[r*.19,r],[0,r*.938],[-r*.21,r],[-r*.37,r*.68]],0,r*.04,r*.026);
      }
      gem(p,brass,0,0,r*.045,r*.232);
    }
    function faceplate(p,r,c){
      const q=frame(p); q.m.scale(V(r,r,r));
      plate(q,c,[[-1,.34],[-.53,.69],[0,.62],[.53,.69],[1,.34],[.7,-.34],[.24,-.83],[-.24,-.83],[-.7,-.34]],0,.14,.19);
      for(const d of sides){
        lozenge(q,soot,.445*d,.06,.31,.213,.102,.078);
        plume(q,c,[[d*.105,.15,.38,.09],[d*.52,.45,.36,.16],[d*.87,.463,.131,.044]],5);
        rod(q,IVORY,[d*.349,-.277,.3],[d*.249,-.627,.35],.085,.01);
      }
      egg(q,mul(c,.58),0,-.15,.382,.337,.229,.18,7,4);
    }
    function wrap(p,y0,y1,r,n=7){
      for(let i=0;i<n;i++){
        const t=i/n;
        const band=frame(p,0,lerp(y0,y1,t),0,.12,0,i%2?.149:-.178);
        ring(band,i%2?0x692f1c:0x8b5030,0,r,(y1-y0)/n*.436,7);
      }
    }
    // Forged section from spine to sharpened bevel. Every station is [height,
    // spine, edge, half thickness]. Reverse faces share edges along the cutting line.
    function bladeStrip(p,stations,core=pewter,edge=edgeSteel){
      const begin=b.pos.length/3;
      const profile=[[.26,1,core],[.725,.767,core],[.774,.695,edge],[1,0,edge],
        [.774,-.695,edge],[.725,-.767,core],[.26,-1,core],[0,0,mul(core,.64)]];
      const n=profile.length;
      stations.forEach(([y,a,d,h],k)=>{
        for(const [v,z,c] of profile)b.point(p,c,lerp(a,d,v),y,z*h);
        if(k)b.strip(begin+(k-1)*n,n);
      });
      b.close(begin,n,true);
      b.close(begin+(stations.length-1)*n,n,false);
    }
    // An embroidered ruyi cloud can follow a curved hem or a mantle. The painter
    // maps the path into the local surface so the thread cannot float off a fold.
    function cloud(p,c,at,r=.008){
      const path=[[-1,0],[-.792,.09],[-.756,.337],[-.649,.54],[-.477,.613],[-.281,.553],[-.159,.795],[.038,.908],[.249,.861],[.38,.703],[.399,.512],[.564,.587],[.757,.472],[.819,.231],[1,.051],[.517,.103],[.327,.051],[.128,.016],[-.148,.031],[-.327,.103],[-.538,.016]];
      plume(p,c,path.map(([x,y],i)=>[...at(x,y),r*(i===0||i===path.length-1?.22:i<14?1.32:.91)]),4);
      cord(p,c,r*.8,[[-.516,.342],[-.344,.219],[-.169,.296],[-.101,.472],[0,.602],[.153,.571],[.193,.437],[.109,.367]].map(([x,y])=>at(x,y)),4);
    }
    for(const s of sides){
      const k=s<0?'R':'L';
      const leg=b.joint(hips,'thigh'+k,s*.102*w,-.013,0), knee=b.joint(leg,'shin'+k,0,-.348,.009);
      leggings[s]=leg;
      const shoeBone=b.joint(knee,'foot'+k,0,-.326,-.009);
      const arm=b.joint(body,'upperArm'+k,s*shoulder,.308,0);
      const elbow=b.joint(arm,'forearm'+k,0,-.241,0);
      const palm=b.joint(elbow,'palm'+k,0,-.224,0);
      arms[s]={arm,elbow,palm};
      const r=.084*Math.sqrt(w), wrap=id==='page'?0xbc2820:id==='veil'?IVORY:0x4a3330;
      const trousers=id==='veil'?0xe7dcba:is('thorn','oak','arrow','knight','forge','ash','frost')?0x372937:mul(under,.65);
      loft(leg,trousers,[[-.378,r*.91,r],[-.312,r*1.255,.112],[-.276,r*1.427,.137],[-.192,r*1.367,.131],[-.016,r*1.19,.116]],detail?16:10,
        (x,y,z,a,j)=>{const inset=id==='wolf'?1-.318*smooth((y+.36)/.145):1;return [x*inset,y+(j===0?0:.01*cos(3*a+j)),z*inset,.8+.17*cos(6*a+j*.78)];});
      loft(knee,wrap,[[-.352,r*.8,.074],[-.21,r*.92,.086],[-.136,r*1.07,.092],[-.06,r*1.17,.091],[.027,r,.081,0,0,trousers]],10);
      for(let i=0;i<4;i++){
        const y=-.099-i*.055;
        const corded=is('veil','page','shen','swift');
        const band=corded?mix(wrap,IVORY,.23):i===0?binding:mul(wrap,1.23);
        loft(knee,band,[[y,r*(1.16-i*.063),.104-i*.005],[y+.02,r*(1.16-i*.063),.104-i*.005]],detail?12:7,
          (x,h,z)=>[x,h+(corded?.284:.08)*x*s*(i%2?1:-1),z]);
      }
      if(id==='shen'){
        const charm=frame(knee,0,-.175,.103,0,0,s*.06);
        panel(charm,paper,.048,.119);
        for(let i=0;i<4;i++) rod(charm,RED,[-.031,.063-i*.04,.017],[.027,.042-i*.04,.017],.009);
      }
      loft(shoeBone,shoe,[[-.09,r*1.13,.149,0,.047,soot],[-.062,r*1.16,.154,0,.049,IVORY],[-.041,r*1.14,.15,0,.046],[.017,r*1.01,.134,0,.039],[.071,r*.84,.081]],11);
      if(!is('page','veil','shen','swift')){
        const boot=frame(knee,0,-.183,.098);
        const leather=is('tusk','rime')?iron:shoe;
        plate(boot,leather,[[-.072,.101],[0,.136],[.072,.101],[.045,-.137],[0,-.148],[-.044,-.134]],0,.014);
        if(detail){
          const cap=frame(shoeBone,0,-.009,.059);
          loft(cap,shoe,[[-.038,r*1.182,.151],[-.023,r*1.176,.151,0,0,bronze],[.009,r*1.045,.148,0,0,leather],[.031,r*.856,.107]],14);
          for(const d of sides)cord(boot,binding,.006,[[0,.126,.012],[d*.068,.098,.011],[d*.049,.018,.012],[d*.039,-.085,.012],[0,-.109,.018]],4);
          scroll(boot,binding,0,.054,.021,.043,s);
          lozenge(boot,binding,0,-.052,.019,.017,.029,.005);
        }else lozenge(boot,binding,0,.064,.02,.031,.051,.007);
      }
      const bulk=Math.sqrt(w)*(open?1.099:1);
      const rr=.093*bulk;
      const short=id==='sage'||id==='moon', upper=bare?skin:cloth;
      // One continuous deltoid and one continuous forearm section. Leather, skin
      // and piping meet at a shared ring so no trim can punch through the wrist.
      loft(arm,upper,[[-.252,rr*.747,rr*.731,0,0,short?skin:upper],[-.189,rr*.982,rr,0,0,short?IVORY:upper],[-.128,rr*1.068,rr*1.047],
        [-.061,rr*1.128,rr*1.116],[-.009,rr*1.087,rr*1.072],[.052,rr*.858,rr*.861],
        [.077,rr*.513,rr*.507],[.082,rr*.231,rr*.214]],detail?16:10);
      const bareElbow=bare||short, elbowHue=bareElbow?skin:cloth;
      egg(elbow,elbowHue,0,0,0,rr*.81,rr*.833,rr*.819,detail?12:8,5);
      const sleeve=scholar||id==='fang';
      const cuff=id==='moon'?0x583766:id==='rime'||id==='lion'?steel:is('thorn','oak','forge','veil','page','ember','arrow')?metal(0x543730):shoe;
      if(sleeve){
        loft(elbow,cloth,[[-.228,.059,.064,0,0,skin],[-.192,.067,.062,0,0,skin],[-.183,.127,.116,0,0,under],[-.173,.146,.141,0,0,IVORY],
          [-.149,.147,.144,0,0,binding],[-.143,.144,.144,0,0,under],[-.12,.14,.138],[-.061,.124,.126],[-.025,rr,rr]],detail?16:11,
          (x,y,z,a,k)=>[x,y,z-Math.max(0,-cos(a))*.123*smooth((k-1)/2)*(1-Math.max(0,k-4)/4),.85+.123*cos(a*5+k*.38)]);
      }else if(id==='sage'){
        loft(elbow,skin,[[-.236,.053,.052],[-.205,.054,.055],[-.147,.065,.066],[-.083,.081,.082],[-.037,.079,.079],[0,.066,.068]],detail?16:10);
      }else{
        const lip=id==='moon'?-.098:-.045;
        loft(elbow,cuff,[[-.232,.054,.053,0,0,skin],[-.215,.061,.062,0,0,skin],
          [-.21,.071,.071,0,0,binding],[-.192,.078,.078,0,0,binding],[-.187,.081,.081,0,0,mul(cuff,.635)],
          [lip-.032,rr*1.073,rr*1.068],[lip-.026,rr*1.09,rr*1.091,0,0,binding],
          [lip-.008,rr*1.088,rr*1.089,0,0,binding],[lip,rr*.894,rr*.902,0,0,elbowHue],
          [lip+.008,rr*.866,rr*.872,0,0,elbowHue],[-.002,rr*.765,rr*.772,0,0,elbowHue]],detail?16:10);
      }
      if(armor||id==='shen'){
        const pad=frame(arm,0,0,0,0,0,-s*.166);
        const R=heavy?.157:.133;
        for(let i=0;i<3;i++){
          const y=-.161+i*.068, r=R*(.85+i*.09);
          const padHue=is('knight','falcon')?gold:id==='ember'?0x722d22:scale;
          loft(pad,padHue,[[y,r,r,0,0,mul(binding,.68)],[y+.014,r*1.02,r*1.02,0,0,binding],[y+.027,r,r],[y+.055,r*.957,r*.96],[y+(i===2?.128:.094),r*(i===2?.5:.86),r*.74]],detail?16:9,
            (x,h,z,a)=>[x,h-Math.abs(sin(a))*.018,z,.86+.14*cos(8*a)]);
          if(detail)for(let j=-2;j<=2;j++){
            const a=s*(PI*.5+j*.5), q=frame(pad,sin(a)*r,y+.021,cos(a)*r,0,a);
            if(i<2)plate(q,padHue,[[-r*.229,.039],[r*.229,.039],[r*.206,-.019],[0,-.036],[-r*.206,-.019]],0,.006,.004);
            gem(q,binding,0,0,.012,.009);
          }
        }
        const seal=frame(pad,R*s,.004,.013,0,s*1.28,-.05*s);
        if(detail&&is('knight','tusk','lion','ash','arrow')){
          faceplate(seal,.083,is('tusk','arrow')?brass:gold);
        }else{
          lozenge(seal,trim,0,0,.005,.056,.059,.014);
          if(detail)scroll(seal,bronze,0,0,.033,.041,s);
        }
      }
      if(is('thorn','oak','sage','arrow','ember','forge','veil','moon')){
        if(id!=='forge'&&id!=='veil'&&(id!=='oak'||s>0)){
          const fold=id==='moon'?0x794584:IVORY;
          loft(arm,cloth,[[-.242,rr*1.17,rr*1.15,0,0,fold],[-.187,rr*1.31,rr*1.28,0,0,fold],[-.154,rr*1.21,rr*1.21],[-.109,rr*1.32,rr*1.41],[-.025,rr*1.09,rr*1.08]],detail?18:12,
            (x,y,z,a)=>[x,y+.013*cos(a*3),z,.84+.15*cos(5*a)]);
        }
      }
      if(is('forge','thorn','swift')){
        const shawl=id==='swift'?0x302439:id==='thorn'?0x49353a:cloth;
        loft(arm,shawl,[[-.143,rr*1.38,rr*1.39,0,0,id==='swift'?shawl:mul(IVORY,.527)],[-.121,rr*1.47,rr*1.45],[-.062,rr*1.36,rr*1.35],[.051,rr*1.08,rr*1.08],[.087,rr*.59,rr*.59]],detail?24:12,
          (x,y,z,a,j)=>[x,y+(j<2?(id==='swift'?-.044*sin(a)*s:.024*cos(6*a)):.01*cos(a)),z,.81+.14*cos(6*a)]);
      }
      if(detail&&!sleeve&&id!=='sage'){
        const high=id==='moon';
        const boss=frame(elbow,s*.044,high?-.162:-.129,rr*.889,0,s*.489,-s*.036);
        if(high)rosette(boss,brass,.03,5);
        else if(is('oak','forge','page','thorn','veil','swift','wolf','warden')){
          scroll(boss,binding,0,.013,.013,.034,s);
          for(const d of sides)gem(boss,brass,d*.034,-.028,.003,.008);
          cord(boss,binding,.005,[[-s*.039,-.018,.004],[.001,-.037,.005],[s*.038,-.017,.004]],4);
        }else{
          lozenge(boss,brass,0,0,.012,.035,.052,.006);
          lozenge(boss,cuff,0,0,.024,.018,.03,.004);
          for(const d of sides)gem(boss,binding,d*.044,0,0,.009);
        }
      }
      // Grip axes run through the fist. Leave the handle visible on either
      // side and place the thumb over the top of the curled fingers.
      handSculpt(palm,skin,s,bulk,id,detail);
      if(is('page','oak')&&(id==='page'||s<0)){
        // The ink wraps around the deltoid instead of lying on a floating disk.
        const ink=(u,v)=>{
          const h=-.034-v*.178, radius=rr*(1.15-.201*v);
          return [s*radius*sin(u),h,radius*cos(u)];
        };
        const flower=id==='oak';
        if(flower){
          const petals=detail?9:5;
          for(let i=0;i<petals;i++){
            const a=i*TAU/petals;
            const stroke=[[-.077,.07],[-.242,.41],[-.132,.77],[0,.93],[.127,.653],[.164,.37],[.04,.041]];
            const at=stroke.map(([u,v])=>ink(.997+u*cos(a)+v*sin(a),.431+.54*(-u*sin(a)+v*cos(a))));
            cord(arm,tattoo,detail?.007:.01,at,4);
          }
        }else{
          const path=Array.from({length:detail?33:12},(_,i)=>{
            const v=i/(detail?32:11);
            return [...ink(.98+1.46*sin(v*TAU*1.25),v),.027*(1-v*.7)];
          });
          plume(arm,tattoo,path,6);
          if(detail)for(let i=0;i<18;i++){
            const v=i/18, u=.98+1.46*sin(v*TAU*1.25);
            const a=ink(u,v),d=ink(u+.229,v-.081);
            rod(arm,tattoo,a,d,.009,.001,4);
          }
        }
        if(detail){
          const q=frame(arm,s*.079,-.061,.087,0,s*.754);
          scroll(q,tattoo,0,0,.006,.063,s);
        }
      }
    }
    const main=arms[-1].palm,off=arms[1].palm;
    // Bone-local sockets for deterministic weapon trails and missile origins.
    // They only describe the existing mesh. They never move an attack target.
    function edge(p,tip,guard=V(0,.079,0)){
      (b.edges??=[]).push({index:p.bone,guard,tip});
    }
    // Interlocking robe fronts. The raised bound edge crosses the chest and
    // disappears behind the sash. Skirts have independent, weighted folds.
    loft(body,bare?skin:cloth,[[-.131,girth,.13,0,0,under,[hips,.95]],[.006,girth,.126,0,0,cloth,[hips,.88]],
      [.094,girth*1.046,depth*.86,0,0,undefined,[hips,.27]],[.212,chest,depth],[.294,chest*1.04,depth],
      [.349,chest*.78,depth*.85],[.386,.089,.088]],16);
    loft(body,skin,[[.31,.097,.092],[.457,.079,.081]],10);
    const robeStart=b.pos.length/3;
    const gown=scholar||id==='rime', frayed=is('thorn','forge');
    const long=gown||is('page','moon','thorn','arrow','knight','tusk','lion','wolf','ash','sage','fang','oak','falcon');
    const len=scholar?.642:id==='rime'?.589:is('sage','fang')?.547:long?.465:id==='swift'?.294:.343;
    const skirt=girth+(gown?.193:long?.183:.144), pleats=frayed?12:8;
    const band=is('oak','rime','halo')?0xa42b23:is('lyra','solar')?under:frayed?0x423134:id==='wolf'?0x576481:id==='moon'?0xcf986d:trim;
    const inside=is('oak','page','solar','rime','lyra','halo','wolf','lion','veil')?0xf0d7b2:frayed?0x261f26:under;
    // A shaped overlap lifts clear of the knees. The inset, rolled binding and
    // uncut outer cloth share their gathers and asymmetric stride allowance.
    function drape(a,t,offset=0){
      const front=Math.max(0,cos(a)), lift=smooth((front-.36)*1.68);
      const wave=cos(pleats*a+.59*t), fold=1+.082*wave*t;
      const cut=frayed?.035*cos(12*a):id==='moon'?.079*sin(a+.461):.017*cos(5*a);
      const y=.013-t*(len+.013)+t*(cut+len*(gown?.044:frayed?.18:.204)*lift);
      const flare=gown?.126:long?.097:.093;
      const rz=lerp(id==='wolf'?.154:.131,.23,t)+.025*sin(t*PI)+flare*t*front+.032*front*sin(t*PI);
      const rx=lerp(girth+(id==='wolf'?.025:0),skirt,t)+.051*sin(t*PI)+.018*t*front;
      return [(rx*fold+offset)*sin(a),y,(rz*fold+offset)*cos(a)-.039*t,.804+.166*wave];
    }
    const gathers=detail?[1,.962,.951,.932,.879,.859,.677,.482,.264,0]:[1,.94,.879,.801,.453,0];
    const borderPaint=detail?[mul(inside,.77),inside,mul(band,.58),band,band,cloth]:[inside,band,band,cloth];
    loft(hem,cloth,gathers.map((t,k)=>[-t,1,1,0,0,borderPaint[k]||cloth,t===0?[hips,.9]:undefined]),detail?48:24,
      (x,y,z,a,j)=>drape(a,gathers[j],j===0?-.016:0));
    if(detail){
      const piping=id==='solar'?under:is('lyra','frost','veil')?0xe0e7c7:id==='oak'?0x243f68:id==='page'?under:mul(brass,.923);
      if(!frayed&&!is('ember','swift','shen','sage','fang','halo','wolf')){
        for(const s of sides){
          const at=(u,v)=>drape(s*(.834+u*.326),.838-v*.182,.01).slice(0,3);
          cloud(hem,piping,at,.006);
          if(!armor)cloud(hem,piping,(u,v)=>drape(s*(2.496+u*.309),.841-v*.206,.01).slice(0,3),.006);
        }
      }
      if(frayed){
        loft(hem,mul(cloth,1.23),[[0,1],[1,1],[2,1],[3,1]],48,(x,h,z,a,k)=>{
          const q=drape(a,[.781,.728,.375,.044][k],k===3?.004:.016);
          q[1]+=.041*cos(9*a)*(1-k/3);
          return q;
        });
      }
    }
    for(const s of sides){
      const front=frame(body,0,0,id==='wolf'?-.041:s>0?.012:0);
      const path=open?[[s*.091,.372,.083,.048],[chest*s*.675,.294,.118,.059],
        [s*.127,.206,depth-.003,.057],[s*.092,.069,depth*.827,.042]]:
        [[s*.091,.372,.083,.049,.031],[s*.089,.308,depth-.01,.057,.03],[s*.042,.245,depth+.019,.059,.026],
          [-s*.016,.181,depth+.01,.056,.025],[-s*.118,.076,depth*.781,.047,.024]];
      if(!open&&s<0){path.length=3;path.push([-.002,.203,depth+.009,.024,.016]);}
      if(id==='moon'){
        // Tuck both lapels beneath the raised collar, including the trim.
        for(const k of [0,1,2])path[k][2]-=[.079,.064,.032][k];
      }
      if(id!=='oak'||s===1){
        const facing=frayed?mul(IVORY,.674):is('ash','sage','fang','frost','lyra','solar','rime','veil','warden','page','shen','swift')?0xe4caa2:under;
        plume(front,cloth,path,detail?12:7,[1,0,0]);
        const edge=path.map(([x,y,z])=>[x-s*.023,y,z+(open?.039:.027)]);
        cord(front,under,.023,edge);
        cord(front,facing,.012,edge.map(([x,y,z])=>[x-s*.019,y,z+.011]));
        if(detail)cord(front,binding,.005,edge.map(([x,y,z])=>[x+s*.013,y,z+.019]),4);
      }
      if(open){
        egg(body,skin,chest*.405*s,.243,depth*.82,chest*.464,.081,.056);
        if(id==='page'||id==='oak'&&s<0)scroll(body,tattoo,chest*.376*s,.249,depth*.82+.057,.059,s);
      }
    }
    const hasKnot=is('oak','thorn','sage','arrow','forge','veil','rime','page','swift','shen','moon','ember','warden','fang','solar');
    if(hasKnot){
      const knot=frame(hips,id==='moon'?-.081:0,.039,gown?.213:.199);
      const sash=id==='solar'?under:id==='sage'?0x28372c:silk;
      const sy=id==='sage'||id==='fang'?.64:id==='solar'?1.4:1;
      egg(knot,sash,0,0,.019,.069,.055,.059,detail?12:8,detail?6:4);
      for(const s of sides){
        const fall=s<0?.361:.262;
        const fold=frame(knot,s*.026,-.021,.031,0,0,s*.183);
        const l=fall*sy;
        plume(fold,sash,[[0,.029,.021,.037,.019],[s*.021,-l*.213,.076,.065,.027],
          [s*.006,-l*.619,.121,.061,.026],[s*.016,-l,.153,.062,.013]],detail?10:6,[1,0,0]);
        cord(knot,mul(sash,1.032),.019,[[0,0,0],[s*girth*.673,.029,-.035],[s*girth,.044,-.101]],5);
        if(detail){
          plume(fold,mul(sash,.614),[[0,.004,.041,.003],[s*.013,-l*.22,.099,.011],[s*.007,-l*.68,.145,.006],[-s*.013,-l,.168,.002]],5);
          cord(knot,mul(sash,1.42),.007,[[s*.034,.043,.025],[s*.009,.025,.07],[-s*.009,-.033,.065]],4);
        }
      }
    }
    if(id==='oak'){
      if(detail){
        rosette(frame(body,-.119,.251,.201,0,-.349),tattoo,.081,7);
        cloud(body,tattoo,(x,y)=>[-.149+.129*x,.272+y*.049,.172-.029*x*x],.008);
      }else scroll(body,tattoo,-.139,.267,.197,.06,-1);
      for(const x of [-.037,.037])for(const z of [.029,.087]) egg(head,wood,x,.195-z*.29,z,.011,.009,.011,6,3);
      plume(body,cloth,[[.171,.342,.085,.112,.074],[.156,.256,.188,.128,.064],[.042,.137,.179,.119,.06],[-.149,.031,.118,.086,.049]],detail?12:8,[1,.42,0]);
      cord(body,band,.021,[[.116,.362,.101],[.088,.254,.203],[-.047,.133,.196],[-.155,.041,.128]]);
      if(detail)cord(body,IVORY,.008,[[.096,.368,.111],[.068,.259,.206],[-.067,.133,.201],[-.165,.041,.129]]);
    }
    if(armor){
      // Each tier sits one stitch behind the next. Separate cap highlights make
      // the scales readable without bright horizontal stripes at board distance.
      const tiers=detail?14:10, plated=is('knight','lion','rime','falcon','tusk','ash');
      for(let i=0;i<5;i++){
        const low=i<3, y=low?-.217+i*.091:.126+(i-3)*.079;
        const p=low?hem:body, rw=low?girth+.155-.033*i:chest*1.043;
        const rz=low?.288-.038*i:depth+.019, rw2=rw*3.38/tiers;
        for(let j=0;j<tiers;j++){
          const a=(j+.5*(i%2))*TAU/tiers;
          if(low&&cos(a)>.813)continue;
          const lam=frame(p,sin(a)*rw,y,cos(a)*rz,low?-.098:0,a);
          const c=id==='knight'&&low?trim:id==='falcon'&&!low?metal(0x952220):scale;
          const hue=(j+i)%3===1?mix(c,trim,.089):mul(c,.843+.104*sin(a));
          if(detail){
            const tip=plated?-.077:-.057;
            plate(lam,hue,[[-rw2,.055],[rw2,.055],[rw2,-.045],[rw2*.58,-.062],[0,tip],[-rw2*.58,-.062],[-rw2,-.045]],0,.008,.006);
            if(plated)cord(lam,binding,.004,[[-rw2*.964,-.039,.008],[-rw2*.541,-.053,.01],[0,tip+.007,.01],[rw2*.541,-.053,.01],[rw2*.964,-.039,.008]],4);
            else rod(lam,binding,[-rw2,-.045,.011],[rw2,-.045,.011],.005,.005,4);
            lozenge(lam,binding,0,.014,.016,.009,.012,.004);
          }else{
            panel(lam,hue,rw2,.057,.001,.012);
            if(i<3)rod(lam,binding,[-rw2*.925,-.044,.012],[rw2*.925,-.044,.012],.006,.006,4);
            if(i===4||i===0)lozenge(lam,binding,0,.012,.019,.012,.013,.005);
          }
        }
      }
      const emblem=frame(body,0,.196,depth+.048);
      if(id==='lion'||id==='tusk'){
        egg(emblem,trim,0,0,0,.094,.091,.023,12);
        if(detail)faceplate(frame(emblem,0,.008,.024),.096,brass);
        else scroll(emblem,bronze,0,0,.028,.061,1);
      }
      if(detail&&is('rime','arrow','ember','ash','falcon')){
        for(const s of sides){
          const q=frame(body,s*.13,.159,.161,0,s*.422);
          cord(q,shoe,.017,[[0,-.083,.002],[.016*s,.039,.006],[.023*s,.139,-.014],[.037*s,.2,-.108]]);
          panel(frame(q,s*.016,.031,.025),brass,.031,.022,0,.005);
        }
      }
    }
    if(is('sage','fang')){
      const apron=frame(hem,0,0,.195,-.38);
      plate(apron,under,[[-.163,0],[.163,0],[.221,-.426],[.121,-.493],[-.213,-.464]],0,.014);
      const gilt=id==='sage'?0xdda46d:0xe3b278;
      cord(apron,gilt,.009,[[-.137,-.02,.015],[-.188,-.431,.016],[.11,-.46,.021],[.197,-.401,.014],[.145,-.017,.016]],4);
      if(detail){
        for(const d of sides){
          const q=frame(apron,d*.131,-.392,.021);
          cord(q,gilt,.006,[[-.023*d,-.032,0],[-.023*d,.025,0],[.031*d,.025,0],[.031*d,-.009,0],[0,-.009,0]],4);
        }
        rosette(frame(apron,id==='sage'?.068:0,-.319,.036),gilt,.084,8);
        plume(apron,gilt,[[-.123,-.401,.029,.004],[-.099,-.334,.035,.029],[-.044,-.321,.03,.005]],5);
        plume(apron,gilt,[[-.044,-.379,.027,.006],[-.006,-.37,.03,.021],[.056,-.36,.031,.003]],5);
      }else blossom(frame(apron,.05,-.309,.035),gilt,.064);
    }
    const waist=hasKnot?silk:shoe;
    loft(hips,waist,[[.008,girth+.036,.169,0,0,shoe],[.026,girth+.043,.178],[.063,girth+.047,.181],[.101,girth+.038,.168,0,0,hasKnot?mul(waist,.72):binding]],detail?22:14);
    if(detail&&hasKnot)for(const d of sides){
      const y=d===1?.057:.031;
      loft(hips,mul(waist,d===1?1.035:.761),[[y,girth+.044,.178],[y+.014,girth+.049,.185],[y+.032,girth+.045,.173]],20,
        (x,h,z,a)=>[x,h+sin(a*2)*d*.019,z]);
    }
    const buckle=frame(hips,0,.057,armor?.197:.181);
    if(!hasKnot||id==='moon'||id==='page'){
      panel(buckle,binding,.076,.049);
      panel(buckle,shoe,.058,.036,.014);
      if(detail&&is('tusk','lion','ash','knight','falcon','page'))faceplate(frame(buckle,0,0,.021),.086,gold);
      else if(id==='frost'){
        egg(buckle,soot,0,0,.019,.071,.071,.026);
        egg(buckle,IVORY,0,.026,.047,.032,.032,.011);
        gem(buckle,soot,0,.028,.056,.008);
        gem(buckle,IVORY,0,-.029,.046,.008);
      }else scroll(buckle,gold,0,0,.036,.027,1);
      if(detail)for(const d of sides)for(let j=1;j<=3;j++){
        const a=d*1.56*j/3, q=frame(hips,sin(a)*(girth+.05),.059,cos(a)*.188,0,a);
        panel(q,binding,.029,.032,0,.005);
        lozenge(q,bronze,0,0,.012,.02,.021,.004);
      }
    }

    // Broad brocade panels retain their contrast at bench scale.
    if(is('frost','tusk','knight','lion','wolf','ash','halo','lyra')){
      const n=frame(hem,0,-.003,gown?.204:.204,gown?-.348:-.393), l=len*(gown?.938:.85);
      const hue=id==='wolf'?0x54413a:scholar?cloth:armor?under:cloth;
      plate(n,trim,[[-.1,.019],[.1,.019],[.118,-l],[0,-l-.039],[-.121,-l]],0,.013);
      plate(n,hue,[[-.085,.01],[.085,.01],[.095,-l+.017],[0,-l-.012],[-.097,-l+.017]],.016,.011);
      if(id==='wolf'){
        for(let i=0;i<4;i++)for(const d of sides){
          const q=frame(n,.042*d,-.044-.089*i,.032);
          panel(q,metal(0x513c3b),.042,.04,0,.006);
          if(detail)for(const j of sides)gem(q,brass,j*.024,-.016,.009,.006);
        }
      }else{
        if(detail){
          cloud(n,trim,(x,y)=>[x*.081,-l+.051+y*.095,.033],.006);
          cord(n,binding,.004,[[-.076,-.093,.029],[-.076,-l+.036,.03],[0,-l+.013,.03],[.076,-l+.036,.03],[.076,-.097,.029]],4);
        }else scroll(n,trim,0,-l+.089,.037,.057,1);
        if(id!=='halo')for(const s of sides){
          rod(n,belt,[.023*s,-.01,.056],[.034*s,-.112,.057],.01);
          tassel(frame(n,.034*s,-.094,.057),id==='lion'?gold:belt,.146,.027);
        }
      }
    }
    if(is('page','moon','swift','sage','fang','veil','shen')){
      const back=frame(hem,0,-.007,-.16,0,PI);
      const sash=id==='sage'?under:silk;
      egg(back,sash,0,0,0,.054,.045,.044);
      for(const s of sides){
        plume(back,sash,[[0,0,.016,.022],[s*.103,.012,.026,.04,.016],[s*.047,-.081,.045,.038,.021],[s*.101,-.265,.118,.034,.012]],7);
      }
    }
    // Let the overlapping front panels rise with the leading thigh. Keep the
    // cloth near the belt on the hips, and the back of the skirt on its own joint.
    for(let i=robeStart;i<b.pos.length/3;i++){
      if(b.joints[i*4]!==hem.bone)continue;
      const x=b.pos[i*3],z=b.pos[i*3+2],drop=.843-b.pos[i*3+1];
      const weight=id==='wolf'?smooth((drop-.02)/.16)*smooth((z+.012)/.142):smooth((drop-.028)/.22)*smooth((z-.049)/.17);
      if(!weight)continue;
      const leg=smooth((Math.abs(x)-.034)/.076);
      const t=weight*(id==='wolf'?.538:gown?.292:.367), other=t*(1-leg)*.5;
      b.joints[4*i+1]=leggings[x<0?-1:1].bone;
      b.joints[4*i+2]=leggings[x<0?1:-1].bone;
      b.weights[4*i]=1-t;
      b.weights[4*i+1]=t-other;
      b.weights[4*i+2]=other;
    }
    const fw=portraits[id][0]/1000;
    portrait(head,id,skin,trim,beard,detail);
    // Natural hairlines, topknots and wrapped scarves. No hair under the monk's beads.
    if(id!=='oak'){
      coiffure(head,locks,id,fw,detail);
      if(is('sage','fang','thorn','frost','shen','forge','knight','page','arrow','veil','wolf')){
        const bun=frame(head,0,.198,-.047);
        egg(bun,hair,0,.03,0,lady?.133:.092,lady?.105:.083,.103,12,6);
        rod(bun,trim,[0,-.027,0],[0,.003,0],.096,.108,11);
        if(is('sage','fang','frost')){
          rod(bun,trim,[-.204,.091,0],[.186,.012,0],.009,.015);
          egg(bun,trim,-.193,.089,0,.036);
          if(lady) tassel(frame(bun,-.187,.084,0),trim,.118,.021);
        }
      }
      if(is('arrow','thorn','knight','moon','forge','warden','veil','shen','swift','page')){
        const fabric=id==='thorn'?steel:is('moon','arrow','swift')?soot:id==='knight'?cloth:id==='veil'?IVORY:RED;
        loft(head,fabric,[[.046,fw+.026,.208],[.076,fw+.035,.217],[.129,fw+.025,.199],[.157,fw+.012,.184]],16,
          (x,y,z,a,i)=>[x,y+.029*sin(a+.47*i),z,.82+.12*i]);
        if(id==='thorn'||id==='moon'&&!detail) {
          hoop(head,trim,0,.093,.213,.046,.032,.009,12);
          egg(head,metal(0x405063),0,.093,.215,.024,.026,.013,8);
        }
        if(is('knight','warden','shen','swift')){
          egg(head,fabric,0,.138,-.049,fw+.024,.119,.183,14);
          egg(head,fabric,0,.128,-.219,.09,.073,.083);
        }
        if(!is('thorn','moon'))for(const s of sides) plume(locks,fabric,[[0,.052,-.033,.028],
          [.096*s,.039,-.118,.042,.019],[s*.165,-.073,-.2,.045,.014],
          [s*(id==='page'?.384:.247),id==='page'?-.329:-.173,-.363,.019,.008]],6);
      }
      if(id==='moon'){
        // A wrapped gauze cap with two loose tails. Both ribbons ride the
        // hair joint so that their knot stays attached during a turn.
        const band=0x4c364e,cap=0x383043;
        loft(head,cap,[[.121,.157,.176,0,-.018],[.184,.149,.149,0,-.039],
          [.245,.123,.121,0,-.048],[.312,.139,.119,.012,-.044],[.348,.124,.103,.006,-.044],[.367,.052,.047,.017,-.042]],detail?28:12,
          (x,y,z,a,j)=>[x,y*.91+.013*cos(a*3+.4*j),z,.85+.29*cos(a*8+.71*j)+.15*sin(a*4)]);
        const wrap=[[.052,.187,.211],[.078,.199,.218],[.112,.197,.214],[.155,.186,.202],[.164,.178,.184]];
        loft(head,band,wrap,detail?36:14,(x,y,z,a,j)=>[x,y+.026*sin(a+.47*j),z,.88+.19*cos(j*2+a)]);
        if(detail){
          for(let i=0;i<3;i++){
            const seam=Array.from({length:37},(_,j)=>{
              const a=j*TAU/36;
              return [.199*sin(a),.071+i*.031+.026*sin(a+.73*i),.218*cos(a),i===2?.006:.004];
            });
            plume(head,i===0?0x2d1f32:0x674460,seam,6,[0,1,0]);
          }
          rosette(frame(head,-.004,.105,.221,0,0,-.14),metal(0xd1a166),.046,7);
          gem(head,metal(0x992e28),-.004,.105,.233,.01);
        }
        for(const s of sides){
          const tail=frame(locks,0,.055,-.079,0,-.082*s,-.06*s);
          const curve=[[0,0,0,.028,.016],[.109,.022*s,-.043,.042,.012],
            [.208,.044*s-.017,-.091,.041,.009],[.306,.066*s-.073,-.116,.039,.011],
            [.38-.024*s,.074*s-.174,-.179,.035,.009],[.426+.021*s,.06*s-.19,-.218,.027,.007]];
          plume(tail,s>0?0x785276:0x593e61,detail?flow(curve):curve,detail?10:5,[0,1,0]);
        }
        if(detail)egg(locks,band,0,.063,-.082,.071,.055,.044,10,6);
        const spray=frame(head,.154,.136,.145,0,.67,-.18);
        for(const e of [-.935,.674,1.916]){
          const q=frame(spray,0,0,-.015,0,0,e);
          plume(q,0x608043,[[0,.021,0,.009,.008],[0,.061,.003,.027,.013],[0,.103,.01,.003,.002]],detail?9:5);
          if(detail)rod(q,0xa8b861,[0,.021,.009],[0,.097,.016],.004,.001,5);
        }
        for(let k=0;k<5;k++){
          const petal=frame(spray,0,0,0,.025,.013,TAU*k/5);
          plume(petal,0xfffcf5,[[0,.003,.006,.009,.006,0xefab81],[0,.024,.012,.023,.01,0xffeadb],
            [0,.049,.019,.027,.011],[0,.065,.023,.02,.008],[0,.072,.023,.007,.003]],detail?10:5);
        }
        egg(spray,0xe59942,0,0,.018,.023,.023,.012,detail?12:6,5);
        if(detail)for(let j=0;j<9;j++){
          const e=j*TAU/9;
          egg(spray,0xffcf55,.016*cos(e),.016*sin(e),.031,.005,.005,.005,6,4);
        }
        // Two escaped locks curl above the eyebrows and the ears.
        for(const s of sides)tress(head,0x211e2e,[[.055*s,.092,.175,.021,.014],
          [.108*s,.071,.166,.029,.024],[.151*s,.052,.137,.022,.017],
          [.182*s,.015,.107,.012,.012],[.218*s,.031,.105,.002,.002]],detail);
      }
      if(is('sage','fang')){
        blossom(frame(head,id==='fang'?-.152:.147,.151,.143,0,id==='fang'?-.46:.46),id==='sage'?RED:gold,id==='sage'?.101:.069);
      }
      if(is('halo','solar','lyra')){
        const hat=id==='lyra'?under:soot;
        if(id==='solar'||id==='halo'){
          panel(frame(head,0,.242,-.041),hat,.211,.056,0,.143);
          for(const s of sides)plume(locks,hair,[[0,.067,-.029,.026],[.187*s,.046,-.128,.032],[.248*s,-.118,-.172,.016]],6);
        }
        loft(head,hat,[[.037,.219,.205],[.074,.222,.209,0,0,under],[.159,.221,.194],
          [.239,.194,.187,0,-.037],[.283,id==='solar'?.191:.106,.141,0,-.053]],id==='solar'?8:14);
        if(id==='halo')for(const s of sides){
          plume(head,hat,[[.112*s,.138,-.093,.03],[.266*s,.129,-.112,.046,.022],[.409*s,.17,-.177,.034,.019],[.462*s,.188,-.211,.009]],7,[0,1,0]);
        }
        panel(frame(head,0,.107,.209),trim,.039,.031);
        egg(head,0x197669,0,.108,.22,.024,.023,.013);
      }
      if(helmet&&id!=='lion'){
        const shell=is('ash','ember','falcon')?trim:scale;
        loft(head,shell,[[.017,.218,.219],[.056,.228,.232,0,0,trim],[.138,.206,.203],[.213,.128,.146],[.237,.062,.078]],16);
        for(const s of sides){
          const p=frame(head,s*.184,-.02,0,0,s*1.33,-s*.062);
          for(let i=0;i<3;i++){
            const fl=frame(p,0,-.061*i,.018*i);
            panel(fl,trim,.117,.053);
            panel(fl,shell,.099,.039,.016);
          }
          cord(head,trim,.012,[[.19*s,.049,.093],[.136*s,.166,.117],[.047*s,.231,.049]]);
          if(id==='ash') for(let i=0;i<4;i++){
            plume(p,gold,[[.013,0,.031,.02],[.072,.059,.086,.038,.011],[.181,.173-i*.056,.145,.003]],6,[0,1,0]);
          }
        }
        const badge=frame(head,0,.079,.224);
        hoop(badge,trim,0,0,0,.063,.056,.012,12);
        egg(badge,id==='lion'?0x199688:RED,0,0,.012,.036,.036,.024);
        if(id==='tusk') for(const s of sides){
          egg(badge,bronze,s*.049,.041,0,.037,.034,.031);
          egg(badge,gold,s*.026,.019,.031,.013);
          scroll(badge,bronze,.081*s,.019,.011,.046,s);
          rod(badge,IVORY,[s*.04,-.028,.037],[s*.036,-.064,.033],.013,.002);
        }
        rod(head,trim,[0,.21,0],[0,.278,0],.069,.039);
        if(is('tusk','falcon','ember')){
          for(let i=-3;i<=3;i++)plume(locks,id==='lion'?IVORY:RED,[[0,.191,.133,.034],[i*.019,.258,.092,.039],
            [i*.027,.263,-.017,.048],[i*.031,.188,-.151,.042],[i*.024,.012+.013*i,-.257,.004]],7);
        }
        if(is('rime','ash'))for(const s of sides){
          const feather=frame(locks,s*.121,.139,.152,0,0,-s*.283);
          const l=id==='ash'?.904:.477;
          const path=[];
          for(let i=0;i<=14;i++){
            const t=i/14;
            path.push([s*l*t*.364,l*(.5*sin(t*PI*.97)-.171*t),-l*.831*t,.033*(1-t**5)+.003,.012,i%3===0?IVORY:id==='ash'?0x57221a:steel]);
          }
          plume(feather,trim,path,6,[1,0,0]);
        }
      }
      if(id==='lion'){
        egg(head,hair,0,.192,-.047,.113,.083,.103);
        rod(head,gold,[0,.156,-.013],[0,.241,-.013],.129,.089,10);
        lozenge(head,trim,0,.206,.116,.093,.108);
        lozenge(head,metal(0x2bada4),0,.206,.148,.066,.078);
        for(let i=-2;i<=2;i++)plume(locks,IVORY,[[0,.154,.095,.036],[i*.023,.221,-.033,.04],[i*.036,.139,-.22,.042],[i*.032,.052+.019*i,-.399,.003]],6);
      }
      if(id==='wolf'){
        // Lin Chong's split-bamboo rain hat. The snow line follows the
        // conical slope, with the lee side bare and thin snow at the rim.
        const hat=frame(head,0,.101,0,-.231,.02,-.041);
        const N=detail?88:32;
        const reed=0xae6c36,rattan=0x6d3a20;
        const slope=r=>.229-r*.516;
        const at=(a,r,h=0)=>[sin(a)*r,slope(r)+h,cos(a)*r];
        loft(hat,reed,[[-.026,.439,.439,0,0,rattan],[-.01,.454,.454,0,0,0x633721],
          [.0005,.453,.453,0,0,0xe4a05c],[.011,.426,.426],[.145,.161,.161],[.207,.045,.045]],N,
          (x,y,z,a,k)=>[x,y+.0042*sin(a*3),z,k<2?.74:.87+.135*cos(a*N/2)]);
        const rim=(r,y,c,w,n=N)=>{
          const path=Array.from({length:n+1},(_,i)=>[...at(i*TAU/n,r,y+.0042*sin(i*TAU*3/n)),w]);
          plume(hat,c,path,detail?6:4,[0,1,0]);
        };
        rim(.449,.003,rattan,detail?.008:.009);
        if(detail){
          rim(.447,.009,0xe9af69,.0034);rim(.421,.006,0x784221,.0042);
          rim(.389,.006,0xce9054,.003);rim(.254,.006,0x603e28,.006);
        }
        const spokes=detail?32:16;
        for(let i=0;i<spokes;i++){
          const a=i*TAU/spokes;
          rod(hat,i%2?rattan:0xd3944f,at(a,.439,.004),at(a,.056,.007),.0045,.0033,detail?6:4);
          if(detail){
            const stitch=[at(a-.014,.435,.006),at(a-.011,.455,.006),at(a+.011,.455,-.014),at(a+.02,.436,-.023)];
            cord(hat,0xe1b368,.0034,stitch,4);
          }
        }
        const drift=a=>.298+.058*cos(3*a+.85)+.034*sin(7*a)+.02*sin(13*a+.23);
        const edge=[.002,.02,.027,.028,.025,.014],sheen=[0xa0bdd7,0xdcedf4,0xfbfdff,0xe4f2ff,0xf8fdff,0xd3e5f7];
        const snow=Array.from({length:6},(_,i)=>[i*.034,.06,.06,0,0,sheen[i]]);
        loft(hat,IVORY,snow,N,(x,y,z,a,i)=>{
          const r=lerp(drift(a),.049,[0,.01,.072,.33,.83,1][i]);
          const h=edge[i]+.007*cos(4*a+i*.38)+.006*sin(9*a);
          return [...at(a,r,h),.87+.07*cos(a*8+i*.22)];
        });
        if(detail){
          for(let i=0;i<57;i++){
            const a=i*2.39996,r=.347+.073*sin(19*i),q=.005+.013*((sin(i*9)+1)/2)**2;
            const v=frame(hat,...at(a,r,.006),.471,a,0);
            egg(v,0xe6f4ff,0,0,0,q*1.5,q*.53,q,7,4);
          }
        }
        loft(hat,bronze,[[.201,.059,.059],[.219,.063,.063,0,0,gold],[.251,.042,.042],[.267,.051,.051,0,0,gold]],detail?18:9);
        const count=detail?5:2;
        for(let i=-count;i<=count;i++){
          const t=i/count,u=Math.sin(3.15*i);
          const points=[[.023*t,.244,.002,.021,.018],[.052*t+.009,.336,-.037,.03,.026],
            [.061*t+.054,.373-.03*t*t,-.124,.035,.029],[.069*t+.126,.342-.031*t*t,-.232,.041,.023],
            [.068*t+.169,.276+.041*u,-.32-.039*u,.027,.016],
            [.072*t+.245,.298+.061*u,-.39-.054*t,.002,.001]];
          tress(hat,i%2?0xbe1a14:0xe83724,points,detail);
        }
      }
    }

    if(is('oak','thorn')){
      const oak=id==='oak', count=oak?17:18;
      const beads=[];
      for(let i=0;i<count;i++){
        const a=i*TAU/count, z=cos(a), r=(oak?.047:.041)*w;
        const stone=oak?pigment(0x5d2a1e,.336):pigment(0xefd5af,.271);
        beads.push([.165*w*sin(a),.397-.224*Math.max(z,0)**2,(oak?.309:.253)*z+.008]);
        const q=frame(body,...beads[i]);
        egg(q,mul(stone,.945+.201*sin(i)),0,0,0,r,r*1.02,r,detail?11:7,detail?7:4);
        if(detail&&i%4===0)gem(q,oak?brass:bronze,0,.006,r-.003,.011);
      }
      cord(body,oak?wood:0xb0905b,.014,[...beads,beads[0]],4);
    }
    if(id==='page'){
      const ink=frame(body,0,.223,-depth-.008,0,PI);
      // A coiled dragon on Shi Jin's back, with a swept crest and tapering tail.
      plume(ink,tattoo,[[-.148,.068,-.026,.022,.012],[-.085,.051,.001,.031,.012],[-.002,.03,.011,.031,.011],
        [.089,.073,.002,.028,.015],[.127,.025,-.009,.026,.012],[.111,-.017,.002,.023,.013],[.044,-.039,.012,.024,.012],
        [-.074,-.069,-.004,.018,.013],[-.105,-.042,-.006,.009,.009],[-.086,-.023,0,.002]],7);
      for(const s of sides){
        rod(ink,tattoo,[-.098,.073,-.007],[-.107+s*.047,.129,-.02],.011,.002);
        cord(ink,IVORY,.022,[[s*.155,.127,-.047],[s*.182,-.039,-.047],[s*.114,-.151,-.025]]);
      }
      if(detail){
        egg(ink,tattoo,-.116,.078,-.011,.047,.027,.024,9,4);
        gem(ink,IVORY,-.121,.084,.011,.008);
        cord(ink,tattoo,.006,[[-.139,.073,.002],[-.181,.092,-.041],[-.16,.062,-.032],[-.143,.04,-.027]],4);
        for(let j=0;j<12;j++){
          const a=PI*j/12; const x=.021+sin(a)*.097;
          rod(ink,tattoo,[x,cos(a)*.053+.012,.009],[x+.024,cos(a)*.077+.019,.003],.008,.001,4);
        }
      }
      lozenge(head,trim,0,.157,.184,.071,.074);
      egg(hips,bronze,girth+.044,-.069,.104,.068,.079,.067);
    }
    if(id==='swift'){
      plume(head,hair,[[-.02,-.15,.142,.024],[0,-.161,.167,.022],[.006,-.213,.162,.003]],6);
      for(const s of sides)plume(head,hair,[[s*.126,-.018,.034,.031],[s*.167,-.076,.021,.029],[s*.226,-.053,.017,.003]],6);
    }
    if(id==='veil'){
      for(const y of [.141,.234])rod(body,IVORY,[-.086,y,.193],[.071,y,.201],.011);
      lozenge(body,IVORY,0,.298,.209,.031,.049);
      for(const s of sides)scroll(frame(hem,s*.141,-.168,.131,0,s*.686),IVORY,0,0,.005,.053,s);
    }
    if(id==='moon'){
      // Crossed plum-brocade scarf. The shoulders keep the short sleeves
      // from the drawing while the flower tattoos show just below the roll.
      const collar=0x58325f, goldThread=0xe4b47d;
      loft(body,collar,[[.215,.268,.21,0,0,goldThread],[.231,.274,.215],[.333,.268,.211],[.368,.202,.179,0,0,goldThread]],detail?32:16,
        (x,y,z,a)=>[x,y-.089*Math.abs(cos(a)),z,.839+.134*cos(a*5)]);
      for(const s of sides){
        for(const d of sides){
          const q=frame(body,s*.164,.229,d*.172,0,(d>0?0:PI)+s*d*.521,s*d*.364);
          if(detail){
            rosette(q,goldThread,.046,6);
            for(const u of sides)lozenge(q,goldThread,u*.059,-.01,0,.024,.011,.004);
          }else lozenge(q,goldThread,0,0,0,.041,.034,.008);
        }
        const sleeve=frame(arms[s].elbow,0,-.047,.074);
        scroll(sleeve,tattoo,0,.001,0,.034,s);
      }
      // Wide folds under the jaw close the gap between the undershirt
      // and the shoulder wrap when the aiming arm lifts.
      loft(body,collar,[[.317,.264,.212],[.327,.259,.213,0,0,goldThread],[.338,.258,.205],
        [.366,.23,.202,0,0,0x72427c],[.383,.213,.191],[.399,.167,.175,0,0,0x73406f],[.409,.146,.127]],detail?36:16,
        (x,y,z,a,k)=>[x,y-.074*Math.abs(cos(a))+.018*sin(a+.45*k),z,.95+.11*cos(a*4)]);
      if(detail){
        for(let i=-1;i<=1;i++){
          const q=frame(body,.087*i,.253+.044*Math.abs(i),.211-.011*Math.abs(i),0,.26*i,.24*i);
          rosette(q,metal(0xe3aa83),.034-.006*Math.abs(i),5);
          for(const s of sides)lozenge(q,goldThread,s*.036,-.006,0,.009,.005,.002);
        }
      }
      const pouch=frame(hips,.214,-.068,-.04,0,1.559,-.113);
      panel(frame(pouch,0,.094,-.011),shoe,.043,.043,0,.017);
      panel(pouch,shoe,.078,.084,0,.039);
      panel(frame(pouch,0,.031,.042),wood,.077,.049,0,.014);
      lozenge(pouch,gold,0,-.006,.066,.026,.029,.006);
      tassel(frame(hips,.145,.043,.157),silk,.203,.027);
    }
    if(id==='warden'){
      for(const s of sides)for(let i=0;i<9;i++){
        const t=i/8, q=frame(body,.121*s,.358,.143-t*.297);
        plume(q,mul(0xc88c46,.72+.43*cos(4*i)),[[0,0,0,.032],[s*.143,.023,0,.041],[s*.26,-.047,0,.034],[s*.352,-.139-.032*cos(i),0,.004]],5,[0,0,1]);
        if(detail){
          plume(q,mul(0xffca79,.68+.39*sin(4*i)),[[0,.001,0,.02],[s*.153,.046,0,.021],[s*.26,-.017,0,.03],[s*.318,-.077-.031*cos(i),0,.003]],5,[0,0,1]);
          rod(q,0x734327,[s*.164,.061,.014],[s*.254,-.006,0],.007,.001,4);
        }
      }
      for(const s of sides)cord(body,0xc69246,.017,[[.164*s,.381,.114],[.095*s,.299,.174],[0,.268,.203],[.059*s,.184,.211]]);
      gem(body,0xe0ab58,0,.269,.207,.036);
      const net=frame(hips,-girth-.037,-.098,.136,0,-.358);
      for(const s of sides)egg(net,wood,.037*s,-.056,.026,.067,.089,.072,7,4);
      for(const d of sides)for(let i=-1;i<=1;i++){
        const y=.071*i-.036;
        cord(net,0xb18450,.01,[[-.098,y+.04*d,.037],[0,y,.109],[.097,y-.04*d,.03]],4);
      }
    }
    if(id==='frost'||id==='warden'){
      const flask=frame(hips,girth+.059,-.017,.071);
      egg(flask,0xa95a24,0,-.086,0,.079,.096,.082);
      egg(flask,0xc68329,0,.015,0,.048,.06,.049);
      rod(flask,wood,[0,.03,0],[0,.113,0],.021);
    }
    if(id==='frost'){
      const tai=frame(head,0,.233,.081);
      hoop(tai,trim,0,0,.008,.069,.069,.009,14);
      egg(tai,soot,0,0,.01,.063,.063,.022);
      egg(tai,IVORY,0,.029,.029,.032,.032,.013);
      for(const s of sides)scroll(frame(hem,s*.173,-.379,.148,0,s*.481),IVORY,0,0,0,.087,s);
    }
    if(id==='warden'){
      const layers=detail?3:1;
      for(let j=0;j<layers;j++)for(let i=0;i<19;i++){
        const u=(i-9)/9;
        const t=.391-j*.108+.023*cos(i*4+j), z=-.241+.124*u*u-.026*j;
        const hue=mul(0xeab363,.631+.152*cos(4*i)+j*.109);
        plume(cape,hue,[[.21*u,.012,-.075+.061*u*u,.039,.028],[.301*u,-t*.341,z*.771,.041,.038],
          [.356*u,-t*.772,z,.046,.021],[.391*u,-t+.067*u*u,z-.048,.006,.009]],5,[1,0,0]);
      }
    }
    if(is('wolf','ash','lion','knight','frost','tusk')){
      const snow=id==='wolf', short=id==='tusk';
      const dye=snow?0x455877:id==='knight'?0x105343:short?0x263454:under;
      const edging=snow?0x94a1af:id==='frost'?0xa0d1dc:trim;
      const length=short?.448:snow?.967:id==='ash'?.99:.913;
      // A continuous, lined mantle. Low and high resolution sample the same
      // tailored surface. Width u runs from -1 to 1 and drop v from 0 to 1.
      function mantle(u,v,offset=0){
        const fold=cos(4*PI*u+.87*v)*(.012+.024*v);
        const width=.219+.108*sin(v*1.91)+v*(short?.024:.121);
        const x=u*width+.024*v*v*sin(PI*u);
        const y=.022-length*v+u*u*(.207*sin(PI*v)+.087*v)+(snow?.031*cos(11*u)*v:0);
        const z=-.082-.213*sin(v*1.312)+u*u*(.074+.093*v)+fold-offset;
        return [x,y,z];
      }
      const cols=detail?32:14, stride=cols+1, grid=b.pos.length/3;
      const rows=detail?[0,.08,.15,.25,.36,.46,.56,.66,.72,.78,.84,.9,.944,.963,.987,1]:[0,.15,.37,.59,.764,.925,.966,1];
      const layer=rows.length*stride;
      for(let side=0;side<2;side++){
        for(let j=0;j<rows.length;j++)for(let i=0;i<=cols;i++){
          const u=i/cols*2-1, v=rows[j], rim=v>.946&&v<.991;
          const c=color(rim?edging:side?mul(dye,.59):dye);
          const pos=mantle(u,v,side?-.022:0);
          b.point(cape,c,pos[0],pos[1],pos[2],.842-.163*cos(4*PI*u+.87*v));
          if(i===cols||j===rows.length-1)continue;
          const a=grid+side*layer+j*stride+i;
          if(!side)b.index.push(a,a+1,a+stride+1,a,a+stride+1,a+stride);
          else b.index.push(a,a+stride+1,a+1,a,a+stride,a+stride+1);
        }
      }
      function seam(i,j){
        const a=grid+i,d=grid+j;
        b.index.push(a,a+layer,d+layer,a,d+layer,d);
      }
      for(let j=0;j<rows.length-1;j++){
        const i=j*stride;
        seam(i+stride,i);
        seam(i+cols,i+cols+stride);
      }
      for(let i=0;i<cols;i++){
        seam(i,i+1);
        seam(layer-stride+i+1,layer-stride+i);
      }
      if(snow){
        const frost=0xe7f2fa;
        for(const s of sides){
          const q=frame(arms[s].arm,0,.021,0);
          loft(q,dye,[[-.184,.159,.166],[-.131,.173,.169],[.028,.142,.141],[.093,.088,.087]],detail?19:10,
            (x,y,z,a,j)=>[x,y-(j<2?s*.038*sin(a):0),z,.84+.141*cos(5*a)]);
          plume(q,frost,[[s*.037,.093,.014,.031],[s*.111,.066,.038,.021],[s*.162,.019,.049,.017],[s*.182,-.008,.044,.004]],6);
          for(let i=0;i<(detail?7:3);i++){
            const v=.109+i*.107;
            const points=[[-.11,.009],[-.059,.002],[-.017,-.011],[.021,-.026],[.079,-.022],[.151,-.061]];
            plume(cape,frost,points.map(([u,d],k)=>[...mantle(s*(.674+u+.108*cos(i*2)),v+d,.013),[.003,.018,.031,.022,.011,.002][k]]),5);
          }
          if(detail)for(let j=0;j<24;j++){
            const u=.391+.494*sin(j*6.79+s), v=.165+(j*.447)%.742;
            const [x,y,z]=mantle(s*u,v,.009);
            gem(cape,frost,x,y,z,.003+.004*(j%3));
          }
        }
        const scarlet=0xba201b;
        loft(body,scarlet,[[.209,.21,.192,0,0,0x681519],[.236,.24,.217],[.262,.26,.223,0,0,0xe63321],
          [.276,.25,.216,0,0,0x831c1b],[.302,.251,.222],[.339,.229,.206,0,0,0xdc2d1f],[.367,.201,.187],[.378,.162,.154,0,0,0x791519]],detail?32:16,
          (x,y,z,a,k)=>[x,y+x*.091-.012*cos(2*a+.488*k),z,.835+.124*cos(4*a+.79*k)]);
        const knot=frame(body,-.059,.25,.219,0,0,-.221);
        loft(knot,scarlet,[[-.057,.037,.039],[-.041,.062,.046],[.012,.066,.055],[.057,.047,.043]],detail?13:8,
          (x,y,z,a)=>[x,y+.009*cos(3*a),z,.81+.128*cos(a*4)]);
        plume(body,RED,[[-.061,.253,.231,.038],[-.092,.218,.226,.049,.034],[-.123,.162,.221,.059,.022],[-.173,.065,.173,.083,.013]],detail?11:6,[1,0,0]);
        if(detail){
          cord(body,0x961b17,.008,[[-.046,.277,.266],[-.109,.212,.255],[-.138,.154,.242],[-.178,.08,.185]],5);
          cord(body,0xde4021,.006,[[-.106,.278,.245],[-.061,.293,.268],[-.021,.286,.251]],5);
        }
        plume(cape,RED,[[-.048,.038,-.027,.045],[.041,-.093,-.19,.086,.032],[.093,-.267,-.276,.091,.023],[.118,-.434,-.331,.066,.014]],7,[1,0,0]);
        plume(cape,0xaf1b1b,[[.089,.048,.012,.053],[.263,.033,-.173,.067,.025],[.411,-.121,-.294,.068,.021],[.478,-.293,-.379,.027,.013]],7,[1,0,0]);
      }else{
        const stitch=(u,v)=>mantle(u,v,.013);
        if(detail||id!=='knight')for(const s of sides){
          cloud(cape,edging,(x,y)=>stitch(s*(.562+x*.332),.884-y*(short?.246:.144)),detail?.01:.009);
        }
        if(id==='knight'){
          const path=[[.16,.251],[.028,.313],[-.17,.359],[-.239,.432],[-.151,.499],[.072,.511],[.25,.558],
            [.282,.643],[.122,.716],[-.104,.741],[-.201,.797],[-.136,.849],[.009,.822]];
          plume(cape,gold,path.map(([u,v],k)=>[...stitch(u,v),.037*(1-k/path.length)+.003]),6);
          for(const s of sides)cord(cape,trim,.009,[stitch(.103,.263),stitch(.046+s*.118,.234),stitch(.061+s*.139,.186)],4);
          if(detail){
            for(let i=1;i<10;i++){
              const [u,v]=path[i];
              rod(cape,gold,stitch(u,v),stitch(u+.138*cos(i*.69),v-.048),.017,.001,5);
            }
            gem(cape,IVORY,...mantle(.151,.249,.051),.012);
          }
        }
        if(short||id==='frost'){
          for(const s of sides)cloud(cape,edging,(x,y)=>stitch(s*(.327+x*.279),.589-y*.188),.009);
        }
      }
    }
    if(is('forge','oak','moon','page','veil')){
      const vest=frame(body,0,.191,-depth*.98,0,PI);
      if(id!=='page'&&id!=='moon'){
        const sym=id==='oak';
        if(sym){
          plume(vest,cloth,[[-.237,.163,-.083,.094],[-.137,.089,.015,.108],[.12,-.084,.005,.081],[.228,-.151,-.067,.073]],8,[1,-1,0]);
          cord(vest,belt,.022,[[-.23,.184,-.024],[-.146,.126,.096],[.066,-.016,.095],[.235,-.146,.008]]);
        }else{
          loft(body,cloth,[[.048,girth*1.04,depth*.904],[.236,chest*1.062,depth*1.075],[.302,chest*1.052,depth*1.063],[.366,chest*.79,depth*.79]],18,
            (x,y,z,a,i)=>[x,y-Math.max(0,cos(a))**8*[0,.122,.23,.28][i],z,.81+.17*cos(a*9)]);
        }
      }
    }
    if(id==='oak'){
      const q=frame(body,-.116,.255,-.164,0,PI+.336);
      if(detail)rosette(q,tattoo,.083,7);
      else scroll(q,tattoo,0,0,0,.082,1);
    }
    if(is('swift','ash','solar')){
      const red=id==='ash', rope=red?0xbf151d:id==='solar'?brass:0xba8a53;
      const loop=frame(hips,(red?-1:1)*(girth+.088),-.025,.218,0,red?-.56:.64,red?-.137:.106);
      hoop(loop,brass,0,.061,.006,.049,.047,.013,12);
      const coils=detail?4:3;
      for(let i=0;i<coils;i++){
        const h=.167-i*.019, r=.103-i*.009, z=.022*i;
        const cordPath=(turn=0)=>Array.from({length:detail?45:14},(_,j)=>{
          const a=TAU*j/(detail?44:13), braid=.011*sin(a*9+turn);
          return [(r+(turn?braid:0))*sin(a),h*(cos(a)-1)+.025,z+(turn?.011*cos(a*9+turn):0)];
        });
        cord(loop,mul(rope,1-i*.061),detail?.016:.014,cordPath(),detail?6:4);
        if(detail&&i===coils-1)cord(loop,mul(rope,1.42),.005,cordPath(1),4);
      }
      if(red)tassel(frame(loop,-.013,-.282,.025),RED,.131,.031);
    }
    if(is('swift','ember','shen','fang')){
      const pouch=frame(hips,-girth-.071,-.059,.168,0,-.616,-.115);
      panel(pouch,shoe,.093,.094,0,.052);
      panel(frame(pouch,0,.041,.047),wood,.099,.059,0,.016);
      lozenge(pouch,brass,0,-.017,.072,.028,.035,.009);
      if(detail){
        cord(pouch,bronze,.005,[[-.083,.076,.061],[-.082,-.001,.061],[0,-.017,.071],[.082,-.001,.061],[.082,.076,.061]],4);
        gem(pouch,gold,0,-.018,.089,.013);
      }
    }
    if(id==='lyra'){
      const pack=frame(cape,0,-.147,-.141,0,PI);
      panel(pack,wood,.24,.201,0,.109);
      if(detail){
        panel(frame(pack,0,0,.096),0x734729,.211,.156,0,.009);
        // Woven splints are clipped to the basket rectangle. Opposite directions
        // alternate above and below at each crossing.
        for(const s of sides)for(let i=-7;i<=7;i++){
          const y=i*.044;
          const lo=Math.max(-.213,-.158-y),hi=Math.min(.213,.158-y);
          if(hi<=lo)continue;
          const path=[];
          for(let j=0;j<=12;j++){
            const x=lerp(lo,hi,j/12), z=.119+.006*s*cos(PI*x/.044);
            path.push([x,s*(x+y),z,.018,.006]);
          }
          plume(pack,s===1?0xd3a869:0xc48e4b,path,4,[1,-s,0]);
        }
        for(const d of sides){
          panel(frame(pack,d*.208,0,.133),0xba7d36,.02,.176,0,.013);
          for(const y of [-.102,.136])ring(frame(pack,d*.208,0,.134),bronze,y,.028,.012,7);
          rod(pack,wood,[d*.067,.224,-.012],[d*.067,.224,.089],.062,.062,10);
          cord(pack,0xe3bd86,.012,[[d*.069,.241,.068],[d*.076,.108,.161],[d*.093,.058,.158]],5);
        }
      }else for(let i=-4;i<=4;i++)panel(frame(pack,i*.047,0,.115),0xd8a656,.019,.178);
      for(const y of [-.153,.115,.187])panel(frame(pack,0,y,.026),y>.17?0xd69039:wood,.247,.018,0,.137);
      egg(pack,IVORY,0,-.041,.19,.059,.079,.044);
      rod(pack,RED,[0,.014,.191],[0,.036,.191],.027);
      rod(pack,0xd9b076,[-.268,.228,.043],[.268,.228,.043],.048);
      for(let i=-2;i<=2;i++){
        const leaf=frame(pack,.153,.164,.097,0,0,.437*i);
        lozenge(leaf,i%2?0x568247:0x6b973d,0,.09,0,.04,.108);
        if(detail)rod(leaf,0xabc166,[0,.027,.018],[0,.162,.019],.005,.001,4);
      }
      for(const s of sides)cord(body,0xbd8841,.022,[[s*.158,.023,.042],[s*.174,.223,.139],[s*.141,.36,.072],[s*.157,.317,-.181]]);
    }
    function standard(p,hue,l,w){
      const goldCloth=hue===RED?0xf4be65:0xb14722;
      rod(p,wood,[0,-.15,0],[0,l,0],.021);
      rod(p,brass,[0,l,0],[0,l+.091,0],.041,.002);
      for(const y of [l-.286,l-.062,l])ring(p,brass,y,.029,.018,8);
      const q=frame(p,0,l-.047,0);
      const points=[[0,0],[-w*.379,.052],[-w*.61,.022],[-w,.058],[-w*.839,-.042],[-w*.995,-.118],[-w*.773,-.137],[-w*.623,-.263],[-w*.357,-.242],[0,-.333]];
      plate(q,hue,points,0,.009,.008);
      for(const s of sides){
        const a=frame(q,-w*.391,-.106,.017*s,0,s<0?PI:0);
        if(id==='halo'){
          if(detail)rosette(a,goldCloth,.106,8);
          else lozenge(a,goldCloth,0,0,.001,.069,.078,.006);
        }else cloud(a,goldCloth,(x,y)=>[x*w*.319,-.056+.115*y,.004],.009);
      }
      if(detail){
        tassel(frame(q,-.059,.035,.016),silk,.122,.024);
        cord(q,goldCloth,.008,[[0,-.031,.017],[-w*.384,.015,.019],[-w*.605,-.016,.016],[-w*.923,.029,.011]],4);
      }
    }
    if(id==='fang'){
      standard(frame(off,0,0,0,0,PI),RED,.633,.389);
      rod(off,wood,[0,0,0],[0,-.606,0],.021);
      sabre(frame(hips,girth+.029,0,.009,-2.87),.27,'dagger');
      rod(head,trim,[-.216,.21,-.034],[.155,.185,-.049],.014);
      blossom(frame(head,0,.185,.143),trim,.051);
    }
    if(is('falcon','ember','ash','lion')){
      const mantle=id==='lion'?under:0xb2231b;
      loft(body,mantle,[[.193,.273,.245,0,0,mul(mantle,.55)],[.228,.301,.253],[.287,.314,.249],[.364,.227,.194]],detail?23:14,
        (x,y,z,a,i)=>[x,y-(i<2?.084:.016)*Math.pow(Math.abs(cos(a)),6),z,.837+.117*cos(7*a)]);
      const clasp=frame(body,0,.238,.248);
      if(id==='ash'||id==='lion'){
        egg(clasp,brass,0,0,0,.071,.071,.023,9,5);
        if(detail)rosette(frame(clasp,0,0,.026),gold,.055,8);
      }else{
        egg(clasp,0x9b1717,0,0,0,.066,.067,.046);
        for(const d of sides)plume(clasp,mantle,[[0,0,0,.038],[d*.052,-.049,.009,.048,.023],[d*.069,-.163,-.058,.018,.009]],6);
      }
    }
    if(id==='falcon'){
      loft(off,0xac261b,[[-.256,.032],[-.237,.079],[-.171,.108],[-.116,.087],[-.061,.032],[-.023,.061]],detail?14:9);
      ring(off,brass,-.066,.048,.013,7);
      hoop(off,gold,0,-.058,0,.041,.059,.009);
      tassel(frame(off,.058,-.161,.049),gold,.11,.021);
      if(detail){
        for(const d of sides)rosette(frame(off,0,-.166,.103*d,0,d<0?PI:0),brass,.059,6);
        cloud(off,brass,(x,y)=>[x*.076,-.219+y*.067,.079],.005);
      }
      const p=frame(cape,0,-.238,-.163,0,0,-.806);
      rod(p,wood,[0,-.882,0],[0,.772,0],.023);
      for(const y of [-.876,-.827,.194,.236,.606,.733,.767])ring(p,brass,y,.033,.017,7);
      tassel(frame(p,0,.78,0),RED,.18,.066);
      bladeStrip(p,[[.736,-.021,.021,.019],[.855,-.067,.067,.024],[1.037,-.003,.003,.002]]);
    }
    function sabre(p,L,variant,side=-1){
      const small=variant==='dagger', twin=variant==='sun', snow=variant==='snow';
      const hilt=twin?gold:snow?pewter:brass;
      const core=twin?metal(0x637585):snow?metal(0x606271):pewter;
      const w=small?.049:.071, tip=twin?.117:small?.043:.115;
      rod(p,wood,[0,-.146,0],[0,.121,0],.026);
      if(detail)wrap(p,-.126,.079,.03,10);
      loft(p,hilt,[[.065,.047],[.08,.091],[.096,.091],[.106,.059],[.125,.053]],detail?15:9);
      ring(p,bronze,-.112,.033);
      egg(p,hilt,0,-.14,0,.037,.036,.037,7,4);
      const guard=.116,q=frame(p,0,guard,0,0,side===-1?PI:0);
      // These are exactly the guard and cutting point in palm space.
      // Keeping them with the mesh makes a rewind independent of history.
      if(p===main||p===off)edge(p,V(side*tip,guard+L,0),V(0,guard,0));
      bladeStrip(q,[[0,-.644*w,.631*w,.02],[L*.24,-.778*w,.794*w,.021],[L*.464,-.761*w,.961*w,.021],
        [L*.627,-.646*w,1.132*w,.019],[L*.736,-.448*w,w*1.32,.018],[L*.856,.003,w*(small?.934:1.571),.016],
        [L*.945,tip*.628,tip*.925,.009],[L,tip*.962,tip,.002]],core);
      for(const d of sides){
        if(detail){
          const rear=d<0;
          const engrave=frame(q,-.002,L*.335,d*.025,0,rear?PI:0);
          if(snow){
            for(let i=0;i<6;i++){
              const ice=frame(engrave,0,0,0,0,0,i*PI/3);
              rod(ice,edgeSteel,[0,0,0],[0,.039,0],.004,.004,4);
              for(const t of sides)rod(ice,edgeSteel,[0,.019,0],[t*.011,.034,0],.0035,.002,4);
            }
            lozenge(engrave,edgeSteel,.003,.061,0,.008,.012,.003);
            lozenge(engrave,edgeSteel,.003,-.06,0,.008,.011,.003);
            cord(q,edgeSteel,.004,[[-.021,L*.098,.021*d],[-.015,L*.167,.023*d],[0,L*.196,.023*d]],4);
          }else if(twin){
            if(side<0){
              gem(engrave,gold,0,0,0,.017);
              for(let k=0;k<8;k++){
                const a=TAU*k/8;
                rod(engrave,gold,[.022*cos(a),.022*sin(a),0],[.037*cos(a),.037*sin(a),0],.004,.002,4);
              }
            }else{
              const arc=[[.013,.036],[-.015,.026],[-.029,.001],[-.014,-.026],[.018,-.034],[-.003,-.017],[-.008,.002],[-.003,.02]];
              plate(engrave,gold,arc,0,.003,.002);
            }
            cord(engrave,gold,.004,[[0,.047,0],[.023,.078,0],[.01,.104,0],[-.009,.098,0],[-.007,.081,0]],4);
          }else lozenge(engrave,hilt,0,-.023,0,.017,.041,.004);
        }else if(twin||snow)lozenge(q,twin?gold:edgeSteel,0,L*.266,d*.021,.024,.042,.004);
      }
      if(detail&&!small){
        hoop(p,brass,0,-.164,0,.022,.024,.005,10);
        const loop=frame(p,0,-.184,0,0,0,2.166);
        tassel(loop,twin?0xb52727:0x8d2428,.135,.024);
      }
    }
    if(id==='arrow'||id==='sage')for(const s of sides){
      if(s<0&&id==='arrow')continue;
      const p=frame(hips,s*(girth+.112),-.028,.104,-2.762,0,-s*.154);
      const length=id==='arrow'?.437:.334;
      loft(p,wood,[[-.176,.033],[-.048,.036],[.017,.052],[length-.059,.047],[length,.022]],detail?12:8);
      for(const y of [-.154,.015,length-.093])ring(p,binding,y,y===.015?.078:.048,.017,9);
      if(detail){
        wrap(p,-.126,-.012,.038,6);
        loft(p,brass,[[length-.085,.048],[length-.038,.044],[length+.033,.009]],10);
        scroll(frame(p,0,.091,-.05,0,PI),brass,0,0,0,.031,s);
      }
    }
    if(pole){
      // The entire shaft is rigid. All gripping wrists target this bone.
      const p=b.joint(body,'shaft',0,.181,.315);
      const base=id==='wolf'?1.01:id==='lion'?1.024:id==='oak'?.683:.849;
      const heel=id==='oak'?-.676:-.838;
      const tip=id==='oak'?V(-.263,base+.317):id==='knight'?V(-.184,base+.348):
        id==='lion'?V(0,base+.036):V(id==='wolf'?.01056*sin(TAU*1.538):0,base+.352);
      edge(p,tip,V(0,.184,0));
      rod(p,id==='lion'?0x79361e:wood,[0,heel,0],[0,base,0],.027,id==='oak'?.034:.028,detail?14:8);
      for(const y of [heel,heel+.078,-.31,.272,base-.113,base-.048])ring(p,trim,y,.036,.015,detail?10:7);
      loft(p,bronze,[[heel-.039,.028],[heel-.02,.045],[heel+.036,.043],[heel+.062,.032]],detail?12:7);
      if(detail){
        for(const s of sides){
          if(id!=='wolf'){wrap(p,.186*s-.103,.186*s+.103,.031,9);continue;}
          const grip=frame(p,0,s*.184,0);
          loft(grip,wood,Array.from({length:17},(_,k)=>[(k-8)*.0115,k%2?.032:.029,k%2?.032:.029,0,0,k%2?0x87452c:0x4c231a]),12,
            (x,y,z,a)=>[x,y+.006*sin(a),z]);
        }
        for(const y of [heel+.057,base-.072,base-.138])ring(p,gold,y,.038,.007,12);
      }
      const q=frame(p,0,base,0);
      function horsehair(at,c,len,r){
        const n=detail?11:6;
        for(let j=0;j<n;j++){
          const a=TAU*j/n, x=r*cos(a),z=r*sin(a);
          plume(at,mul(c,.864+.218*sin(j*4)),[[0,0,0,r*.288],[x*.696,-len*.24,z*.693,r*.354],
            [x,-len*.617,z,r*.239],[x*.749-.033,-len*(.835+.177*sin(j*2)),z*.702,.002]],detail?6:4);
        }
        ring(at,brass,0,.053,.027);
      }
      if(id==='oak'){
        // A continuous crescent spine, with a cold silver edge on dark steel.
        const crescent=frame(q,0,.034,0,0,0,-PI/2);
        const stations=[[0,-.083,.038,.032],[.081,-.096,.026,.032],[.153,-.127,-.005,.029],
          [.201,-.169,-.058,.024],[.237,-.219,-.137,.017],[.263,-.287,-.278,.003]];
        bladeStrip(crescent,[...stations.slice(1).reverse().map(([h,x,z,r])=>[-h,x,z,r]),...stations],metal(0x4f5262));
        loft(q,bronze,[[-.12,.042],[-.091,.065],[-.065,.055],[.017,.076],[.041,.091]],12);
        for(const y of [-.109,-.041,.008])ring(q,brass,y,y<-.064?.059:.077,.009);
        for(const d of sides){
          const hinge=frame(q,0,.01,0,0,d<0?PI:0);
          if(detail){
            for(const s of sides){
              scroll(hinge,brass,.062*s,.024,.054,.041,s);
              cord(hinge,bronze,.009,[[.019*s,.044,.042],[.116*s,.068,.036],[.158*s,.099,.027]],5);
            }
            lozenge(hinge,brass,0,.029,.069,.03,.048,.008);
          }else lozenge(hinge,brass,0,.021,.068,.049,.041,.009);
        }
      }
      if(id==='knight'){
        const blade=frame(q,0,-.212,0);
        bladeStrip(blade,[[0,-.053,.044,.027],[.084,-.084,.12,.041],[.173,-.171,.17,.047],[.217,-.05,.178,.043],
          [.288,-.054,.142,.037],[.373,-.089,.068,.031],[.468,-.123,-.038,.021],[.56,-.188,-.179,.003]],metal(0x325845));
        for(const d of sides){
          const dragon=[[.041,.074,.043],[.008,.114,.051],[.071,.182,.048],[-.011,.229,.046],
            [.013,.287,.041],[-.021,.352,.037],[-.057,.373,.03]];
          plume(blade,gold,dragon.map(([x,y,z],i)=>[x,y,z*d,.016-.0016*i]),6);
          if(detail){
            for(let i=1;i<dragon.length-1;i++){
              const [x,y,z]=dragon[i];
              rod(blade,brass,[x,y,z*d],[x+.031,y-.039,z*d],.011,.001,4);
            }
            for(const s of sides)rod(blade,brass,[-.036,.36,.034*d],[-.062+.028*s,.412,.025*d],.009,.002,5);
            gem(blade,IVORY,-.055,.373,.037*d,.007);
          }
        }
        loft(blade,gold,[[-.086,.041],[-.056,.061],[-.012,.079],[.046,.088],[.071,.062]],10);
        if(detail)faceplate(frame(blade,0,.018,.058),.074,brass);
        tassel(frame(blade,-.074,.041,0),RED,.231,.042);
      }
      if(id==='wolf'){
        horsehair(q,0xc31813,.299,.082);
        loft(q,bronze,[[-.036,.041],[-.016,.058],[.037,.059],[.077,.039]],detail?16:10);
        for(const y of [.003,.046])ring(q,brass,y,.063,.009);
        // Both cutting edges follow the continuous wave of the snake spear.
        const n=detail?33:14;
        const stations=Array.from({length:n+1},(_,i)=>{
          const t=i/n, wave=.0224*sin(TAU*(t*1.714-.176))*(1-.52*t);
          const w=.042*(1-.268*t)*(1-.97*smooth((t-.663)/.337));
          return [.054+.298*t,wave-w,wave+w,.021*(1-.898*t*t)];
        });
        bladeStrip(q,stations,metal(0x8694a2));
        if(detail){
          for(const d of sides)plume(q,edgeSteel,stations.map(([y,left,right,r],i)=>[
            lerp(left,right,.319),y,r*.984*d,.0039*(1-.82*i/n)]),5);
          for(let i=0;i<8;i++)gem(q,brass,.057*cos(i*PI/4),.024,.057*sin(i*PI/4),.009);
        }
      }
      if(id==='lion')for(const y of [base,heel]){
        const end=frame(p,0,y,0,0,0,y<0?PI:0);
        loft(end,brass,[[-.208,.037],[-.172,.045],[-.148,.043],[-.043,.049],[-.014,.059],[.016,.051],[.036,.024]],detail?12:8);
        ring(end,gold,-.164,.048);
        if(detail)for(let j=0;j<4;j++){
          const inset=frame(end,0,-.085,0,0,j*PI/2);
          lozenge(inset,bronze,0,0,.042,.031,.063,.009);
          gem(inset,gold,0,0,.054,.013);
        }
      }
      if(id==='page'||id==='warden'){
        const halberd=id==='page';
        for(const s of sides){
          const wing=frame(q,0,0,0,0,s===1?0:PI);
          if(halberd){
            bladeStrip(wing,[[-.084,.173,.177,.003],[-.043,.117,.151,.014],[.039,.072,.14,.026],[.104,.089,.141,.021],
              [.174,.121,.157,.014],[.237,.179,.183,.003]],pewter);
            rod(wing,brass,[0,.047,0],[.116,.064,0],.029,.033,7);
            if(detail)for(const d of sides)scroll(wing,brass,.066,.049,.032*d,.032,s);
          }else{
            plume(wing,pewter,[[0,-.048,0,.024],[.111,-.014,0,.024],[.152,.033,0,.026],[.16,.116,0,.021],
              [.144,.216,0,.013],[.121,.269,0,.002]],6);
            rod(wing,edgeSteel,[.138,.208,0],[.103,.152,0],.014,.002,5);
          }
        }
        const r=halberd?.072:.038;
        bladeStrip(q,[[-.037,-.031,.031,.022],[.106,-r*.688,r*.688,.026],[.156,-r,r,.026],[.237,-r*.643,r*.643,.019],[.352,-.003,.003,.002]]);
        ring(q,brass,-.03,.049,.031);
        if(halberd)tassel(frame(q,-.056,-.041,0),RED,.143,.038);
      }
    }
    if(bows||id==='moon'){
      const cross=id==='moon';
      const rest=cross?[.059,0,-.301]:[.048,.103,-.205];
      const p=frame(main,0,cross?.103:0,cross?.131:0,0,0,cross?PI/2:0);
      const nock=cross?b.joint(main,'catch',0,.162,-.170):b.joint(main,'draw',...rest);
      const r=cross?.349:.612;
      for(const s of sides){
        const limb=frame(p,0,0,0,0,0,s<0?PI:0);
        const arc=id==='rime'?pewter:wood;
        plume(limb,arc,[[0,0,0,.026],[0,.253*r,.028,.035,.043],[0,.452*r,.026,.033,.039],[0,.635*r,-.018,.03,.036],
          [0,.777*r,-.107,.026,.029],[0,.887*r,-.159,.024,.024],[0,r,-.133,.014,.015,trim]],detail?10:6);
        rod(limb,trim,[0,.267*r,.021],[0,.382*r,.028],.039);
        rod(limb,IVORY,[0,r,-.133],[s*rest[0],s*rest[1],rest[2]],.005,.005,6,limb,nock);
        if(detail){
          const boss=frame(limb,0,.466*r,.046,.124);
          lozenge(boss,binding,0,0,.019,.024,.119*r,.006);
          for(const d of sides)scroll(frame(limb,.031*d,.35*r,.027,0,d*PI/2),binding,0,0,0,.026,d);
          rod(limb,brass,[0,.91*r,-.153],[0,.967*r,-.14],.026,.022,8);
          cord(limb,bronze,.006,[[0,.372*r,.064],[0,.603*r,.023],[0,.781*r,-.076],[0,.872*r,-.134]],4);
        }
      }
      if(cross){
        const deck=frame(main,0,.103,0), stock=frame(deck,0,0,0,PI/2);
        rod(main,wood,[0,-.107,0],[0,.083,0],.031,.036,9);
        ring(main,brass,-.093,.041,.013,8);
        ring(main,brass,.081,.047,.016,8);
        loft(stock,wood,[[-.257,.063,.063],[-.179,.052,.058],[.049,.049,.055],[.182,.067,.051],[.348,.041,.042]],9);
        for(const y of [-.218,.052,.162,.314])ring(stock,brass,y,y===.162?.067:.06,.012,8);
        rod(deck,iron,[0,.036,-.104],[0,.036,.292],.019);
        if(detail){
          for(const d of sides){
            const side=frame(deck,d*.052,-.008,.042,0,d*PI/2);
            panel(side,bronze,.065,.027,0,.005);
            gem(side,gold,.022,0,.012,.012);
            cord(deck,brass,.009,[[d*.187,.064,.132],[d*.111,-.043,.091],[d*.044,-.048,.03]],5);
          }
          hoop(frame(deck,0,-.059,-.095,0,PI/2),bronze,0,0,0,.053,.047,.008,12);
        }
      }
      if(cross){
        const bolt=b.joint(main,'bolt',0,.162,-.170);
        edge(main,V(0,.162,.348),V(0,.162,-.170));
        rod(bolt,IVORY,[0,0,0],[0,0,.622],.009,.009,6);
        rod(bolt,steel,[0,0,.593],[0,0,.722],.037,.001,5);
        if(detail)for(const s of sides){
          const vane=frame(bolt,0,0,.02,0,s*PI/2,-.26*s);
          plate(vane,0xe6cda8,[[0,0],[-.047,.018],[-.112,.011],[-.143,0]],0,.003,.002);
        }
      }else{
        edge(main,V(rest[0],rest[1],.421),V(...rest));
        rod(p,IVORY,rest,[rest[0],rest[1],.321],.009,.009,6,nock,p);
        rod(p,steel,[rest[0],rest[1],.292],[rest[0],rest[1],.421],.037,.001,5);
      }
      if(bows){
        const bag=b.joint(body,'sling',.178,.138,-.248), quiver=frame(bag,0,0,0,.146,0,-.438);
        loft(quiver,wood,[[-.24,.071,.062,0,0,trim],[-.194,.079,.078],[.152,.097,.091],[.196,.099,.099,0,0,trim]],detail?14:10);
        for(const y of [-.21,.161])ring(quiver,id==='rime'?steel:brass,y,y<0?.082:.104,.017);
        if(detail){
          const q=frame(quiver,0,.019,-.094,0,PI);
          for(const d of sides){
            cord(q,brass,.006,[[.041*d,-.18,-.024],[.051*d,.104,-.014],[.043*d,.131,-.005]],4);
            scroll(q,binding,.024*d,-.019,.01,.029,d);
          }
          lozenge(q,binding,0,.034,.013,.022,.034,.006);
          for(const s of sides)rod(quiver,shoe,[s*.059,-.144,-.038],[s*.039,.13,-.078],.009);
        }
        for(let i=-2;i<=2;i++){
          const dart=frame(quiver,.032*i,.176,-.012,0,0,-.114*i);
          rod(dart,wood,[0,0,0],[0,.24,0],.008);
          for(const s of sides)plate(dart,id==='rime'?IVORY:i%2?IVORY:belt,[[0,.116],[s*.026,.144],[s*.028,.228],[0,.21]],0,.005,.004);
        }
      }
    }
    if(is('thorn','ash','fang','veil','forge','tusk','swift'))for(const s of sides){
      if(is('veil','fang')&&s>0)continue;
      const p=arms[s].palm;
      if(id==='forge'){
        edge(p,V(.31*s,.381,0));
        rod(p,wood,[0,-.203,0],[0,.469,0],.037);
        const q=frame(p,0,.338,0);
        plate(q,iron,[[-.078*s,-.074],[.109*s,-.096],[.246*s,-.216],[.31*s,-.019],[.264*s,.187],[.093*s,.107],[-.078*s,.091]],0,.053);
        plume(q,steel,[[.251*s,-.212,0,.014],[.301*s,-.084,0,.037,.031],[.31*s,.043,0,.042,.025],[.261*s,.188,0,.01]],6);
        rod(q,bronze,[0,-.113,0],[0,.113,0],.069);
        scroll(q,bronze,.139*s,.003,.059,.075,s);
      } else if(id==='tusk'){
        edge(p,V(0,.728,0));
        rod(p,iron,[0,-.17,0],[0,.728,0],.041,.018);
        for(let i=0;i<9;i++){
          const r=.065-.004*i,y=.094+.069*i;
          rod(p,i%3?steel:trim,[0,y,0],[0,y+.046,0],r,r*.75,6);
        }
        tassel(frame(p,0,-.154,0),RED,.143,.033);
      } else if(id==='swift'){
        edge(p,V(.087*s,.319,0));
        hoop(p,0xb0824c,0,.013,0,.094,.142,.014);
        rod(p,iron,[0,.062,0],[0,.285,0],.021);
        for(const d of sides)plume(p,steel,[[0,.241,0,.017],[.087*d,.319,0,.029],[.144*d,.253,0,.015],[.123*d,.195,0,.002]],6);
      } else sabre(p,id==='veil'?.334:id==='fang'?.431:.565,id==='ash'?'sun':is('veil','fang')?'dagger':'snow',s);
    }
    if(id==='sage'||id==='lyra'){
      const wine=id==='sage';
      if(wine)sabre(main,.352,'dagger');
      const q=frame(off,0,wine?-.169:-.064,0);
      if(wine){
        loft(q,pigment(0x44ab90,.59),[[-.298,.108,.108],[-.247,.155,.155],[-.121,.191,.191],[-.043,.166,.166],[.018,.079,.079],[.057,.081,.081,0,0,RED]],15);
        panel(frame(q,0,-.158,.181,0,0,.785),RED,.071,.071);
        scroll(q,gold,0,-.151,.211,.041,1);
        egg(q,RED,0,.072,0,.103,.053,.106);
        hoop(q,wood,0,.137,0,.061,.087,.013,12);
      }else{
        edge(main,V(0,.284,0));
        egg(q,0xd98d24,0,-.159,0,.135,.139,.135,12,7);
        egg(q,0xefad36,0,.008,0,.089,.112,.089);
        rod(q,wood,[0,.077,0],[0,.157,0],.031);
        tassel(frame(q,-.087,-.024,.031),RED,.21,.036);
        for(let i=-1;i<=1;i++)rod(main,steel,[.01*i,0,0],[.087*i,.284,0],.007,.003);
      }
    }
    if(id==='solar'){
      edge(main,V(0,.453,.013));
      for(let i=0;i<12;i++){
        const a=(i-6)*.182;
        const p=frame(main,0,0,0,0,0,a);
        panel(frame(p,0,.314,0),i%2?0xffedbb:0xd7ba88,.038,.142,0,.009);
        rod(p,wood,[0,0,.013],[0,.453,.013],.008,.006);
        rod(p,under,[-.037,.394,.015],[.037,.394,.015],.009);
      }
      tassel(frame(main,0,-.059,0),under,.156,.026);
    }
    if(id==='solar'){
      for(let i=0;i<15;i++){
        const a=i*TAU/15;
        hoop(frame(off,.079*sin(a),-.156+.187*cos(a),0,0,i%2?.862:0),gold,0,0,0,.021,.044,.009,8);
      }
      for(const s of sides){
        const end=frame(hem,s*.193,-.401,.139,0,s*.418,s*.268);
        scroll(end,under,0,0,0,.066,s);
        scroll(end,under,.066*s,-.076,.006,.046,-s);
      }
    }
    if(id==='halo'){
      edge(main,V(0,.741,0));
      pennant(main,paper,.644,.431);
      rod(main,wood,[0,-.294,0],[0,0,0],.022);
      for(const side of [0,PI]){
        const boss=frame(body,0,.194,0,0,side);
        blossom(frame(boss,0,0,depth+.046),trim,.111);
        for(const s of sides)blossom(frame(hem,s*.206,-.454,side===0?.291:-.228,0,side+s*.53),trim,.081);
      }
      for(const s of sides)blossom(frame(arms[s].arm,s*.109,-.059,0,0,s*1.37),trim,.061);
      blossom(frame(head,0,.121,.207),trim,.055);
    }
    if(id==='frost'){
      edge(main,V(0,.839,0),V(0,.103,0));
      rod(main,wood,[0,-.176,0],[0,.117,0],.027);
      rod(main,trim,[-.126,.103,0],[.126,.103,0],.025);
      plate(main,steel,[[-.054,.11],[.054,.11],[.049,.726],[0,.839],[-.051,.726]],0,.018);
      for(let i=0;i<7;i++)lozenge(main,bronze,0,.19+.068*i,.029,.014,.027,.004);
    }
    if(id==='shen'){
      edge(main,V(0,.197,0),V(0,-.197,0));
      rod(main,IVORY,[0,-.197,0],[0,.197,0],.057,.057,11);
      rod(main,RED,[0,-.091,0],[0,-.067,0],.063,.063,11);
      tassel(frame(main,0,-.098,.037),RED,.159,.029);
      for(const s of sides){
        const silk=frame(hips,.177*s,0,.041);
        plume(silk,RED,[[0,0,0,.033],[.097*s,-.231,.091,.053,.014],[.239*s,-.356,-.039,.046,.017],[.326*s,-.523,-.003,.032,.012],[.312*s,-.593,.013,.004]],6);
      }
    }
    if(id==='frost'){
      const q=off;
      panel(frame(q,0,.108,0),paper,.052,.143);
      for(let i=0;i<5;i++)rod(q,RED,[-.033,.032+i*.039,.021],[.032,.059+i*.039,.021],.008);

    }
    if(id==='falcon'){
      edge(main,V(0,.069,.025),V(0,-.06,0));
      egg(main,metal(0x58616c),0,.069,.025,.081);
    }
    if(id==='ember'){
      edge(main,V(0,.165,.452),V(0,.165,-.287));
      const gun=frame(main,0,.165,-.066,PI/2);
      rod(main,wood,[0,-.081,0],[0,.141,0],.037);
      loft(gun,bronze,[[-.467,.069,.069],[-.386,.126,.126],[-.221,.144,.144],[.397,.118,.118],[.469,.151,.151],[.509,.15,.15]],16);
      rod(gun,soot,[0,.504,0],[0,.518,0],.101,.109,16);
      for(const y of [-.31,-.174,.279,.422])rod(gun,trim,[0,y,0],[0,y+.041,0],.151,.15,14);
      for(let i=0;i<7;i++)lozenge(main,shine(0xff8821),.073*cos(i*2),.316+.056*sin(i*2),-.426+.024*i,.013,.027);
    }
    const built=b.bake();
    if(b.edges)built.edges=b.edges;
    return built;
  }
  function enamelMaterial() {
    const mat=new T.MeshPhongMaterial({vertexColors:true,specular:0xaaaaaa,shininess:29});
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='attribute vec2 lacquer; varying vec2 vLacquer;\n'+
        shader.vertexShader.replace('#include <color_vertex>','#include <color_vertex>\nvLacquer=lacquer;');
      shader.fragmentShader='varying vec2 vLacquer;\n'+shader.fragmentShader
        .replace('#include <lights_phong_fragment>',`#include <lights_phong_fragment>
          material.specularStrength *= .045 + .91*vLacquer.x;
          totalEmissiveRadiance += diffuseColor.rgb * vLacquer.y;`)
        .replace('#include <opaque_fragment>',`
          float edge = 1.0 - max(0.0,dot(normal,normalize(vViewPosition)));
          outgoingLight *= 1.0 - .43*pow(edge,3.0);
          outgoingLight += (.022+diffuseColor.rgb*.077)*edge*edge;
          #include <opaque_fragment>`);
    };
    return mat;
  }

  function animator(id,j,detail) {
    const {role,index}=F.heroes[id];

    const bow=bowIds.includes(id), pole=!!j.shaft, magic=role==='healer'||role==='mage';
    const spear=id==='wolf', thrust=spear||id==='warden'||id==='lion';
    const crossbow=id==='moon', cannon=id==='ember', shooter=bow||crossbow||cannon;
    const robe=['halo','solar','lyra','frost','rime'].includes(id);
    const dual=['thorn','tusk','forge','fang','ash','swift','veil'].includes(id);
    const blade=id==='frost'||id==='sage'||dual;
    const twin=id==='thorn'||id==='ash'||id==='swift', heavy=id==='tusk'||id==='forge';
    // Solve in thorax space. Shoulder, pole direction and the two link lengths
    // determine the elbow circle. Select its outward/downward point on each side.
    const axisDown=V(0,-1,0), line=V(), upper=V(), lower=V(), offset=V(), direction=V();
    const grip=V(),upperAim=new T.Quaternion(),lowerAim=new T.Quaternion();
    const fromUpper=V(),fromLower=V();
    function solveGrip(k,s,target,rotation,mix=1){
      const a=j['upperArm'+k], e=j['forearm'+k], hand=j['palm'+k];
      const L=-e.position.y, M=-hand.position.y;
      line.copy(target).sub(a.position);
      if(bow){
        // Blend wrist and elbow targets before solving. Interpolating three
        // independent rotations can make a folded elbow take the long way.
        fromUpper.copy(e.position).applyQuaternion(a.quaternion);
        fromLower.copy(hand.position).applyQuaternion(e.quaternion).applyQuaternion(a.quaternion);
        line.lerp(upper.copy(fromUpper).add(fromLower),1-mix);
        offset.set(.119,-.103,.17).lerp(fromUpper,1-mix);
      }else offset.set(s*.86,-1,-.54);
      const d=bow?limitReach(line.length(),.446,.051):line.length();
      line.normalize();
      const run=(d*d+L*L-M*M)/(2*d);
      offset.addScaledVector(line,-offset.dot(line)).normalize();
      upper.copy(line).multiplyScalar(run).addScaledVector(offset,Math.sqrt(Math.max(0,L*L-run*run)));
      lower.copy(line).multiplyScalar(d).sub(upper).normalize();
      if(bow){
        upperAim.setFromUnitVectors(fromUpper.normalize(),upper.normalize()).multiply(a.quaternion);
        lowerAim.setFromUnitVectors(fromLower.normalize(),lower).multiply(a.quaternion).multiply(e.quaternion);
      }else{
        upperAim.setFromUnitVectors(axisDown,upper.normalize());
        lowerAim.setFromUnitVectors(axisDown,lower);
      }
      hand.quaternion.copy(lowerAim).invert().multiply(rotation);
      a.quaternion.copy(upperAim);
      e.quaternion.copy(upperAim).invert().multiply(lowerAim);
    }
    // The roll ends on the boot heels. The monk's string of prayer
    // beads is deeper than the heels and takes the weight of his back.
    const floorHeight=id==='oak'?.242:.230;
    const stride=role==='guard'?.302:magic?.298:.322;
    const inverse=new T.Quaternion();
    const sightLine=new T.Quaternion(),releaseAim=new T.Quaternion();
    const armEuler=new T.Euler(0,0,0,'YXZ');
    const angle=new T.Quaternion(), axis=V(1,0,0);
    const held=V(), free=V(), rest=j.draw?j.draw.position.clone():null;
    const ankles=[V(),V()],socket=V(), stance=new T.Quaternion(),unwind=new T.Quaternion();
    const hipEuler=new T.Euler(0,0,0,'YXZ');
    const upperLen=Math.hypot(.348,.009),lowerLen=Math.hypot(.326,.009);
    const kneeBias=Math.atan2(.009,.348),ankleBias=Math.atan2(.009,.326);
    function hand(target,k){
      const upper=j['upperArm'+k], lower=j['forearm'+k];
      return target.copy(j['palm'+k].position).applyQuaternion(lower.quaternion)
        .add(lower.position).applyQuaternion(upper.quaternion).add(upper.position);
    }
    const weight=(u,rise,top,fall)=>smooth((u-rise)/(top-rise))*smooth((fall-u)/(fall-top));
    // A bounded fifth-order ramp ends at rest with zero acceleration. Use
    // separate intervals for load, transfer and release, not one global ease.
    function settle(u,from,to){
      const x=clamp((u-from)/(to-from));
      return x*x*x*(10+x*(6*x-15));
    }
    function hold(u,start,ready,leave,end){
      return settle(u,start,ready)*settle(u,end,leave);
    }
    function limitReach(p,max,soft){
      // Ease into full extension before either link straightens. A hard
      // minimum here used to produce a visible snap at the wrist and knee.
      const r=Math.max(0,soft-Math.abs(p-max));
      return Math.min(p,max)-r*r/(4*soft);
    }
    // Analytic damped recoil from a strike. Its initial slope and endpoint
    // both vanish, so any pose can be sampled without a stored previous frame.
    function recoil(u){
      if(u<=.405||u>=.987)return 0;
      const t=(u-.405)*20;
      return t*Math.exp(-.58*t)*sin(t)*settle(u,.987,.827);
    }
    return function pose({time=0,walk=0,stridePhase,attack=-1,cast=-1,hit=0,dead=-1,seed=0,win=0}={}) {
      // Absolute-time sampling supports pauses, seeking and replay speed changes.
      // The chest takes the blow, the knees yield, then the weight rolls
      // onto the back. The head and loose cloth settle after contact.
      const reel=weight(dead,0,.135,.36);
      const buckle=weight(dead,.022,.291,.636);
      const fall=smooth((dead-.092)/.786), alive=1-fall;
      const footing=settle(dead,.35,.009);
      const roll=weight(dead,.365,.622,.85);
      const land=weight(dead,.799,.906,1);
      const offset=seed*6.28+index*.831,t=time+offset;
      const phase=stridePhase??(time*11.4+seed*3.19);
      const beat=sin(phase),stepRate=cos(phase);
      walk=clamp(walk)*footing; hit=clamp(hit)*alive; win=clamp(win)*alive;
      // Keep idle, walking and victory cyclic at their own authored periods.
      const breath=lerp(lerp(sin(t*2.64),sin(phase+.53),walk),sin(t*8),win)*alive;
      const wave=lerp(lerp(sin(time*2.64+offset*3.14),sin(phase-.82),walk),sin(t*8+.82),win)*alive;
      const u=cast>=0?cast:attack;
      const special=cast>=0;
      // A blow may interrupt a cast. Let the arms finish their momentum
      // after the knees give way, then stop driving the cape into the floor.
      const releaseArm=dead>0?settle(dead,.484,.042):1;
      const active=alive*releaseArm;
      const sight=shooter?hold(u,.151,.404,.485,.911)*active:0;
      const cock=shooter?weight(u,0,.169,.342)*active:0;
      const kick=shooter?weight(u,.45,.537,.718)*active:0;
      const prep=weight(u,0,.211,.427)*active;
      const strike=weight(u,.19,.462,.957)*active;
      const follow=weight(u,.419,.624,1)*active;
      const spell=cast>=0?strike:0;
      const invoke=magic&&special?weight(u,.039,.322,.606)*active:0;
      const release=magic&&special?hold(u,.257,.466,.527,.875)*active:0;
      const finish=magic&&special?weight(u,.438,.677,.968)*active:0;
      const cheer=win*(.87+.13*sin(t*8));
      const leap=win*Math.max(0,sin(t*8))**2*.14;
      const ward=(role==='guard')?spell:0;
      const spin=id==='forge'&&special?TAU*smooth((u-.014)/.501):0;
      const reach=magic||shooter?.076:dual?.242:spear&&special?.299:.226;
      const sweep=spear?-(special?.389:.206)*prep+.761*strike+.111*follow:
        thrust?-.315*prep+.774*strike+.146*follow:
        id==='knight'?-.671*prep+1.023*strike+.686*follow:
        id==='page'?-.434*prep+.736*strike+.292*follow:
        id==='oak'?-.453*prep+1.052*strike+.216*follow:
        crossbow?-.305*cock+.284*sight-.116*kick+.161*follow:
        cannon?-.248*cock+.351*sight-.244*kick+.066*follow:
        id==='falcon'?-.754*prep+.523*strike+.487*follow:
        twin?-(special?.456:.287)*prep+.348*strike-.315*follow:
        heavy?-(id==='forge'&&special?.192:.47)*prep+.345*strike-.122*follow:
        (bow?.586:dual?-.69:-.45)*prep+(bow?.48:.39)*strike+.24*follow;
      // The hip commits before the hand. The front boot plants while the
      // arm is accelerating; the back boot bears the initial weight transfer.
      const load=weight(u,0,.192,.40)*footing;
      const transfer=weight(u,.178,.427,.942)*footing;
      const stepIn=hold(u,.115,.417,.582,.94)*footing;
      const plant=weight(u,.355,.486,.676)*footing;
      const impact=recoil(u)*active;
      // A braced or kneeling fighter can still flinch in the face and hands
      // without taking the full standing knockback a second time.
      const stagger=hit*(1-.681*hold(u,.021,.192,.57,.825))*(1-.731*buckle);
      const brace=.051*stagger+.067*buckle;
      const drive=(shooter?(.068*sight-(cannon?.099:.043)*kick)*footing-.047*load:
        reach*transfer-.084*load-.025*impact*footing)-brace;
      const spread=role==='guard'||dual?.121:.079;
      const pressure=shooter?(special?.563:.272):special?1:.72;
      const tilt=.079*stagger+.029*stepRate*walk-.043*load+.026*plant;
      const sway=.011*breath-.035*stepRate*walk-.045*load+.036*transfer;
      let depth=.729-(dual?.04:0)-.082*load-.037*stagger-.067*plant*pressure-.119*buckle
        +.018*walk*(stepRate*stepRate-1.12);
      const hipYaw=.37*sweep*footing+.077*walk*beat;
      stance.setFromEuler(hipEuler.set(0,hipYaw,tilt));
      unwind.copy(stance).invert();
      for(const s of sides){
        const front=s>0,leg=front?j.thighL:j.thighR;
        const swing=Math.max(0,s*stepRate);
        const strideZ=s*stride*beat*(1-.142*stepRate*stepRate);
        const lunge=front?reach*1.165*stepIn-.053*load:0;
        const rise=front?((magic||shooter?.064:.101)*weight(u,.042,.228,.397)+.041*weight(u,.61,.771,.942))*footing:0;
        const ankle=ankles[Number(front)];
        // Plan the sole on the ground plane before undoing pelvis rotation.
        // The stance leg is independent of the swing of the upper body.
        ankle.set(leg.position.x+s*spread-sway,
          .09+.144*walk*swing*swing+rise*(1-walk),
          lerp(s*.074+lunge,strideZ,walk)-drive);
        ankle.sub(socket.copy(leg.position).applyQuaternion(stance));
        depth=limitReach(depth,ankle.y+Math.sqrt(Math.max(.01,.672**2-ankle.x**2-ankle.z**2)),.029);
      }
      j.hips.position.set(sway,(depth+leap)*cos(fall*PI*.5)+floorHeight*fall+
        (.043+.035*buckle+(dual?.022:0))*sin(fall*PI)-.041*roll+.009*land,drive-.165*fall);
      if(spin){
        // Pivot Li Kui's weight on the right boot during his full turn.
        const x=j.thighR.position.x-spread,z=-.074,c=cos(spin),s=sin(spin);
        j.hips.position.x=x+(sway-x)*c+(drive-z)*s;
        j.hips.position.z=z+(drive-z)*c-(sway-x)*s-.165*fall;
      }
      j.hips.rotation.set(-1.51*fall,spin+hipYaw,tilt+.11*fall,'YXZ');
      j.spine.rotation.set(
        (.037+(dual?.135:0))*alive+.126*walk+.019*breath-.224*prep+
        (magic||shooter?.055:.23)*strike-(cannon?.187:.092)*kick-.292*stagger-.235*cheer-.24*ward+
        .192*fall-.163*reel+.092*buckle+.027*land,
        .63*sweep-(dual?.156:bow?.036:.093)*alive-.175*walk*beat,
        -.066*prep+.086*strike-.087*stagger+.054*win*wave,'YXZ');
      // The board camera looks down from above. In the exhibition the
      // player's eye level is much lower, so let the chin settle naturally.
      j.head.rotation.set(-.356+(detail?.278*alive:0)-.092*walk-(dual?.104:0)-.019*breath+
        -.073*strike-.053*prep-.172*cheer-.139*hit+(id==='wolf'?.768:.37)*fall-.147*reel+.113*buckle+.068*land,
        -.75*sweep+.062*wave+.09*walk*beat,
        .036*breath+.156*hit+.22*fall+.118*reel,'YXZ');
      if(j.beard)j.beard.rotation.x=.18*alive+.062*wave-.134*strike;
      if(j.lids){
        // Sample from simulation time, including when scrubbing backwards.
        const phase=(time*2.64/TAU+.16*seed)%1;
        const blink=weight(phase,.647,.679,.726)*(1-strike)*(1-walk)*(1-win);
        j.lids.scale.y=1-.973*Math.max(fall,hit,blink,.19*prep,.18*cheer);
        j.brows.position.y=.006*cheer-.006*strike-.003*prep+.002*breath;
        j.brows.scale.x=1-.045*strike+.017*cheer;
      }
      // Flatten soft layers against the back as the torso rolls onto the board.
      j.locks.scale.z=1-.76*fall;
      j.hem.scale.z=1-.49*fall;
      j.cape.scale.z=1-.63*fall;
      j.hem.scale.y=1-.045*buckle-.031*stagger;
      j.cape.scale.y=1-.049*buckle-.056*stagger;
      const catchUp=weight(u,.329,.579,.911)*active;
      const drift=weight(u,.579,.79,1)*active;
      const lag=catchUp-.40*drift-.56*strike;
      j.locks.rotation.set(.042*wave+.24*walk+.21*strike-.131*prep-.28*fall+.14*lag+.127*hit-.109*land,
        .087*wave+.116*impact,.09*breath-.32*sweep-.17*lag-.128*reel);
      j.hem.rotation.set(robe?-.044-.194*walk-.205*prep-.113*strike-.05*fall:
        .053+.119*walk+.128*strike-.148*fall,-.247*sweep+.113*lag,.056*beat*walk-.056*impact);
      j.cape.rotation.set(.128+.062*wave+(.454-.05*stepRate)*walk+.24*strike-.115*prep-.454*fall+.245*lag+
        .129*hit+.17*reel-.085*land,.143*breath-.427*sweep+.26*lag,.072*wave+.14*walk*beat-.096*impact+.096*catchUp);

      if(pole){
        const shaft=j.shaft;
        let rx=.018+.022*wave+.024*cheer-.074*hit,rz;
        let high=.181+.011*breath+.227*cheer+.041*reel-.056*buckle;
        if(thrust){
          // A spear is chambered under the arm, a fork plunges and the
          // long staff strikes slightly higher, at the shoulder.
          rx+=(spear?(special?.217:.364):.171)*prep+(spear&&special?.766:.73)*strike+.036*follow-.054*impact;
          const rest=id==='lion'?1.258:1.018;
          const finish=spear?1.143:id==='lion'?1.439:1.602;
          rz=rest+(spear&&special?.591:.197)*prep+(finish-rest)*strike+.133*follow+.027*impact+.034*cheer;
          high+=(spear?-.026:.111)*prep+.093*strike+.033*follow;
        }else if(id==='knight'){
          // Carry the crescent across the target and out past the left shoulder.
          rx+=-.188*prep+.574*strike+.164*follow;
          rz=1.018-.084*prep+.196*strike+.265*follow+.112*cheer;
          high+=.099*prep+.134*strike+.081*follow;
        }else if(id==='page'){
          // Shi Jin draws low, then lets the blade rise through the stroke.
          rx+=.189*prep+.619*strike+.183*follow;
          rz=1.018+.822*prep+.307*strike-.392*follow+.112*cheer;
          high+=-.041*prep+.117*strike+.105*follow;
        }else{
          rx+=-.239*prep+.153*strike+.117*follow;
          rz=.124+.182*prep+1.121*strike+.346*follow+.25*spell+.398*cheer;
        }
        shaft.rotation.set(rx*alive,0,lerp(rz,1.564,fall),'ZXY');
        direction.set(0,1,0).applyQuaternion(shaft.quaternion);
        shaft.position.set(-.044*prep+(thrust?.103:.083)*strike,high,.331-.016*prep+.029*strike+.013*follow);
        if(id==='oak'){
          shaft.position.set(-.493+.228*strike+.082*cheer,.141+.265*prep+.124*strike+.289*cheer+.025*walk,
            .18+.238*strike+.112*follow+.054*prep);
          shaft.position.addScaledVector(direction,-.184);
        }
        for(const s of sides){
          if(id==='oak'&&s>0)continue;
          const a=j[s<0?'upperArmR':'upperArmL'];
          grip.copy(shaft.position).addScaledVector(direction,-s*.184).sub(a.position);
          const reach=Math.sqrt(Math.max(0,.462**2-grip.x**2-grip.y**2));
          shaft.position.z=limitReach(shaft.position.z,reach+s*.184*direction.z,.026);
        }
        solveGrip('R',-1,grip.copy(shaft.position).addScaledVector(direction,.184),shaft.quaternion);
        if(id!=='oak')solveGrip('L',1,grip.copy(shaft.position).addScaledVector(direction,-.184),shaft.quaternion);
      }
      if(j.sling) j.sling.position.z=-.248+.137*fall;
      for(const s of sides) {
        const k=s<0?'R':'L', right=s<0;
        const leg=j['thigh'+k], shin=j['shin'+k], foot=j['foot'+k];
        // Two-link leg solve with stance and swing phases. The ankle offsets
        // in bind space are factored out before leveling the sole.
        const swing=Math.max(0,s*stepRate);
        const target=ankles[Number(s>0)];
        target.y-=depth;
        target.applyQuaternion(unwind);
        const lateral=Math.hypot(target.x,target.y);
        const bend=Math.acos(Math.max(-1,Math.min(1,(target.lengthSq()-upperLen**2-lowerLen**2)/(2*upperLen*lowerLen))));
        const pitch=-Math.atan2(target.z,lateral)-Math.atan2(lowerLen*sin(bend),upperLen+lowerLen*cos(bend));
        leg.rotation.set(lerp(pitch+kneeBias,.058*s,fall),0,alive*Math.atan2(target.x,-target.y),'ZXY');
        shin.rotation.x=lerp(bend-kneeBias-ankleBias,.164,fall);
        foot.quaternion.copy(stance).multiply(leg.quaternion).multiply(shin.quaternion).invert();
        foot.quaternion.multiply(angle.setFromAxisAngle(axis,(.236-.394*s*beat)*walk*swing*swing-.43*fall));

        if(pole&&(id!=='oak'||right))continue;
        const arm=j['upperArm'+k], elbow=j['forearm'+k], palm=j['palm'+k];
        const carryPitch=.067+s*.47*beat*walk;
        let x=carryPitch, flex=.635, out=.32, twist=0;
        let rx=.021,ry=-.29,rz=-s*.215;
        if(bow){
          const aim=hold(u,.04,.385,.461,.955)*releaseArm;
          if(right){
            x=-.39-1.139*aim-.252*cock;
            flex=.866-.622*aim+.152*kick;
            out=.524-.319*aim; twist=.078-.23*aim;
            rx=-.297+.282*aim;ry=.846*(1-aim)-.541*aim;
            rz=.133+.329*aim+.401*spell;
          } else {
            x=-.323-.051*prep+.297*strike;
            flex=1.256+.534*prep+.614*strike;
            twist=-.769+.201*prep;out=.182+.211*prep+.174*strike;
          }

        } else if(id==='fang'&&!right){
          out=.437+.287*spell;flex=1.135+.464*spell;rx=.007;ry=-.526;rz=-.12;
        } else if(blade&&(right||dual)){
          // The leading wrist takes a different path from the following
          // wrist. Both blades are in flight at the recorded impact key.
          const load=(right?weight(u,0,.174,.383):weight(u,.046,.251,.473))*active*(special?1:.637);
          const lead=twin&&special?.411:.453;
          const swing=(right?weight(u,.124,lead,.874):weight(u,.216,special?.507:.573,.958))*active;
          const cut=swing*(special?1:right?.90:.637);
          const cross=twin?cut*(id==='swift'?.86:special?1:.72):0;
          const wrap=(right?weight(u,.339,.516,.862):weight(u,.393,.603,.931))*active;
          const scissor=twin&&special?weight(u,.352,.566,.794)*active:0;
          x=.026+(heavy?-.361:.228)*load-(right?1.575:1.357)*cut-.083*wrap+s*(.166*cross+.133*scissor);
          flex=1.047+(heavy?.91:.424)*load-.764*cut+.223*wrap;
          out=.451+(.63+(right?.094:.016))*load-.292*cut+
            (heavy?.302*cut:0)+.136*wrap;
          twist=s*(.115*cut-.162*cross-.054*load);
          const restPitch=id==='frost'?.453:id==='forge'?2.609:2.163;
          rx=restPitch-(heavy?2.446:1.436)*load-
            (restPitch-(twin?(right?.956:1.105):1.491))*cut+.093*wrap+s*.112*scissor;
          ry=-.26+(.192+s*.09)*cut-.082*load;
          rz=-s*(.693+.316*load-.608*cut-.91*cross-.142*wrap);
          if(id==='forge'){ry=-.018;rz*=.6;}
          if(id==='frost'&&special){
            // Lift the sword first. The talisman catches up on the downbeat.
            x=.026-1.119*invoke-1.332*release;
            flex=1.047+.183*invoke-.653*release;
            out=.451+.374*invoke-.219*release;
            rx=.453-.669*invoke+.513*release+.358*finish;
            rz=.693-.348*invoke-.504*release+.127*finish;
          }
        } else if(id==='sage'&&!right){
          x-=.706*invoke+.266*release;
          flex=.876+.544*invoke+.116*release;
          out=.557+.203*release;
          rx-=.688*release-.137*finish;
          rz+=.418*release;
        } else if(right&&id==='ember'){
          x=-.748-.02*cock+.096*sight-.164*kick;
          flex=1.757+.221*cock-.686*sight+.448*kick-.778*cheer;
          out=.628-.124*sight+.065*kick-.81*cheer;
          twist=-.556+.098*sight-.214*cock;
          rx=-.215*cock+.082*sight;ry=.032;rz=.023;
        } else if(right&&id==='falcon'){
          x=-.137-1.526*prep-1.451*strike+.813*follow;
          out=.77+.615*prep-.566*strike;
          flex=1.446+.728*prep-1.215*strike-.278*follow;
          twist=.118*strike;
        } else if(crossbow){
          // Yan Qing braces the free hand against the turn. The bow comes
          // level before the string releases, then his elbow absorbs recoil.
          if(right){
            x=-.33+.261*cock-1.072*sight-.035*spell-.031*kick;
            flex=1.11+.614*cock-.812*sight+.275*kick;
            out=.539+.152*cock-.124*sight+.085*kick;
            twist=.118-.226*sight-.173*kick;
            rx=.145-.137*sight-.086*follow;ry=-.307+.225*sight;
            rz=.29+.246*cock-.236*sight;
            // At board scale the back view hides a forward-held crossbow.
            // Lower it out to the side between shots, then return to aim.
            if(!detail){
              const carry=(1-smooth(u/.23)*(1-smooth((u-.62)/.38)))*(1-cheer);
              out+=.286*carry;ry-=.717*carry;rx+=.21*carry;
            }
          }else{
            x=-.041+.252*beat*walk-.234*cock+.436*sight-.154*kick;
            flex=.912+.366*cock-.216*sight+.134*follow;
            out=.449+.23*cock+.136*sight+.168*spell+.14*kick;
            twist=-.474+.328*sight;
            rx=.172;ry=-.533;rz=.12;
          }
        } else if(right){
          x=-.244-.124*prep-.97*strike-.67*spell;
          flex=(id==='sage'?.895:1.188)+.811*prep-.917*strike;
          out=.55+.258*prep+.229*spell;
          rx=.027-.391*prep+.395*strike;
          rz=.214+.124*prep-.257*strike;
          if(id==='shen'){rz=.941;rx=.39;flex=1.029+.451*prep;}
        } else{
          x+=.353*prep-1.131*strike-.421*spell;
          flex+=.753*prep-.31*strike;
          out+=.363*prep+.711*spell;
        }
        if(right&&(id==='solar'||id==='halo'||id==='lyra'||id==='shen')){
          twist-=.569*strike+.397*cheer;
          if(id==='solar'){
            // Fan the command out to the side instead of across the eyes.
            twist-=.384*spell+.263*finish;
            rz+=.363+.486*spell-.372*finish;
            rx+=.347*spell+.502*finish;
            ry+=.544*invoke+.222*release;
          }else if(id==='halo'){
            x-=.514*invoke;
            rz+=.326*strike-.325*invoke+.308*finish;
            rx-=.229*invoke+.143*release;
          }else if(id==='lyra'){
            x+=.184*invoke-.181*release;
            flex+=.26*invoke;
            rx+=.979*release;
            rz+=.333*invoke-.296*release;
          }else{
            rz+=.475*spell-.336*finish;
            x-=.614*invoke;
          }
        }
        // Offset the supporting gesture from the weapon. Each object
        // (gourd, seal, chain or letter) has a different arc and weight.
        if(!right&&magic&&special){
          if(id==='lyra'){
            x=carryPitch-.633*invoke-.196*release;
            out=.32+.403*invoke+.174*release;
            flex=.635+.672*invoke+.311*release;
            rx+=.245*invoke-.193*finish;
          }else if(id==='frost'){
            x=carryPitch-.283*invoke-1.36*release;
            flex=.635+.876*invoke-.287*release;
            out=.32+.215*invoke+.176*finish;
            rx+=.564*release;
          }else if(id==='solar'||id==='shen'){
            x=carryPitch+.508*invoke+.638*release-.298*finish;
            flex=.635+.347*invoke-.116*release;
            out=.32+.238*invoke+.356*release;
          }else if(id==='halo'){
            x=carryPitch-.205*invoke-1.105*release;
            flex=.635+.488*invoke-.117*release;
            out=.32+.769*release+.263*finish;
          }else if(cannon){
            x=carryPitch-.774*sight+.314*kick;
            flex=.635+.673*sight+.237*kick;
            out=.32+.243*sight+.205*kick;
          }
        }
        if(id==='forge')out-=.484*cheer;
        if(id==='falcon'&&right)rz+=.886*spell;
        x+=.044*wave+.237*stagger-(right?.739:.692)*cheer-.192*reel+.238*buckle;
        twist+=s*.522*cheer;
        out+=.041*breath+.458*stagger+.939*cheer+.144*reel;
        // Keep the loaded crossbow's fletching clear of the floor on landing.
        const restTwist=crossbow&&right?.064:0;
        arm.rotation.set(lerp(x,.033,fall),twist*alive+restTwist*fall,s*lerp(out,.682,fall),'YZX');
        elbow.rotation.set(-lerp(flex,.257,fall),0,0);
        inverse.copy(arm.quaternion).multiply(elbow.quaternion).invert();
        armEuler.set(lerp(rx+.047*wave-.32*cheer,.028,fall),lerp(ry,id==='ember'?1.57:0,fall),
          lerp(rz,-s*1.434,fall));
        palm.quaternion.setFromEuler(armEuler);
        if(right&&shooter&&sight>0){
          // Cancel chest roll only while aiming. The local +Z line of both
          // weapons then agrees with the board's forward-facing projectile.
          sightLine.copy(j.hips.quaternion).multiply(j.spine.quaternion).invert();
          releaseAim.setFromEuler(armEuler.set((bow?-.079:cannon?-.082:0)-
            kick*(bow?.064:cannon?.278:special?.159:.107),0,crossbow?.037+.136*kick:cannon?0:.114));
          palm.quaternion.slerp(sightLine.multiply(releaseAim),sight);
        }
        palm.quaternion.premultiply(inverse);
      }
      if(j.bolt){
        // Tape.actionProgress maps projectile launch to .45. The flying
        // bolt belongs to the board effect from that frame onwards.
        const snap=smooth((u-.405)/.045),reset=smooth((u-.7)/.17);
        const loose=snap*(1-reset);
        j.catch.position.z=-.170+.168*loose;
        j.bolt.position.z=-.170+.354*loose;
        j.bolt.scale.setScalar(1-.998*smooth((u-.432)/.018)*(1-smooth((u-.86)/.084)));
      }
      if(j.draw){
        // Build the nock along the arrow in bow space, then bring the
        // free hand to it. Only the string follows the arrow on release.
        const draw=hold(u,.093,.284,.427,.657)*active;
        if(draw>0){
          inverse.copy(j.upperArmR.quaternion).multiply(j.forearmR.quaternion).multiply(j.palmR.quaternion);
          grip.copy(rest);
          grip.z-=.119*hold(u,.171,.359,.442,.602);
          grip.applyQuaternion(inverse).add(hand(held,'R'));
          releaseAim.copy(j.upperArmL.quaternion).multiply(j.forearmL.quaternion).multiply(j.palmL.quaternion);
          solveGrip('L',1,grip,releaseAim,draw);
          const nock=hand(free,'L').sub(held).applyQuaternion(inverse.invert());
          j.draw.position.copy(rest).lerp(nock,hold(u,.198,.284,.391,.45)*active);
        }else j.draw.position.copy(rest);
      }
    };
  }

  F.figure=function figure(id,{detail=false,pool=null}={}){
    if(!Object.hasOwn(palettes,id)) throw new RangeError('Unknown Folio figure '+id);
    const key=detail?id+'/exhibit':id;
    if(detail)pool=null;
    const live=pool?.live||bank;
    let entry=live.get(key);
    if(!entry){
      entry=pool?.take(key)||sculpt(id,detail);
      live.set(key,entry);
    }
    entry.users++;
    const root=new T.Group(), mesh=new T.SkinnedMesh(entry.g,enamelMaterial());
    root.name='Folio/'+id;
    mesh.name=id;
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    mesh.boundingSphere=entry.g.boundingSphere.clone();
    const joints={}, bones=[];
    for(const {name,parent,x,y,z} of entry.bones){
      const joint=new T.Bone();
      joint.name=name;
      joint.position.set(x,y,z);
      joints[name]=joint;
      (parent<0?mesh:bones[parent]).add(joint);
      bones.push(joint);
    }
    const rig=new T.Skeleton(bones);
    mesh.bind(rig);
    root.add(mesh);
    const pose=animator(id,joints,detail);
    pose();
    if(!entry.unit){
      mesh.updateMatrixWorld(true);
      mesh.computeBoundingBox();
      entry.unit=1.65/mesh.boundingBox.max.y;
    }
    mesh.scale.setScalar(entry.unit);
    root.updateMatrixWorld(true);
    let released=false;
    const edges=entry.edges?.map(({index,guard,tip})=>({hand:bones[index],guard,tip}));
    return {root,pose,edges,dispose(){
      if(released) return;
      released=true;
      root.removeFromParent();
      rig.dispose();
      mesh.material.dispose();
      if(--entry.users===0){
        live.delete(key);
        if(pool)pool.keep(key,entry);
        else entry.g.dispose();
      }
    }};
  };
})(globalThis);
