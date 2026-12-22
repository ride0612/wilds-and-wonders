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
  if(typeof module==='object'&&module.exports){
    require('./patina.js');
    if(!F.baking)require('./relief.js');
  }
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
  function pigment(rgb, gloss=0, light=0, flesh=0) {
    const c = typeof rgb==='number' || typeof rgb==='string' ? new T.Color(rgb) : rgb;
    return {r:c.r,g:c.g,b:c.b,gloss,light,flesh};
  }
  const color = c => typeof c === 'object' ? c : pigment(c);
  const mix = (a,b,t) => {
    a = color(a); b = color(b);
    return {r:lerp(a.r,b.r,t),g:lerp(a.g,b.g,t),b:lerp(a.b,b.b,t),gloss:lerp(a.gloss,b.gloss,t),
      light:lerp(a.light,b.light,t),flesh:lerp(a.flesh||0,b.flesh||0,t)};
  };
  const mul = (c,t) => {
    c = color(c);
    return {r:c.r*t,g:c.g*t,b:c.b*t,gloss:c.gloss,light:c.light,flesh:c.flesh};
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
      this.weights=[]; this.index=[]; this.bones=[]; this.shelter=[];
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
      // Carry the painter's mask through blush, ink, beard and hand shading.
      // Colour alone cannot distinguish Guan Sheng's cheeks from lacquer.
      this.shelter.push(0,Math.round(255*clamp(c.flesh||0)));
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
      g.setAttribute('shelter',new T.Uint8BufferAttribute(this.shelter,2,true));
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
  // The adult turnarounds use the sole, patella, hip and wrist as fixed
  // landmarks. Keep the lengths used by the native two-link IK solver.
  const tailoringProfiles={
    wolf:{skull:[.411,.513,.477],pivot:.506,shoulder:.169,hip:.084,
      face:[174,.52,1.06,14,6,12,-4,0x30252a],
      chest:.685,waist:.671,coat:.729,depth:.741,arm:.651,hand:.653,boot:.578},
    moon:{skull:[.416,.497,.451],pivot:.504,shoulder:.149,hip:.073,
      face:[162,.461,1.048,13,6,10,2,0x282334],
      chest:.728,waist:.662,coat:.617,depth:.664,arm:.65,hand:.632,boot:.576,bow:.631}
  };
  // Fine yarn and brushed metal in bind coordinates. Keep the weave off
  // flesh, hair and lacquer. Suppress it before it aliases on small cards.
  function textileFinish(mat){
    const prepare=mat.onBeforeCompile,key=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>key+'-tailoring-1';
    mat.onBeforeCompile=(shader,renderer)=>{
      prepare.call(mat,shader,renderer);
      shader.fragmentShader=shader.fragmentShader.replace('body*=wash;',`
        vec2 warp=vec2(vBind.x+.52*vBind.z,vBind.y-.29*vBind.z);
        vec2 rate=fwidth(warp);
        float span=max(rate.x,rate.y);
        float cloth=smoothstep(.024,.05,vLacquer.x)*(1.-smoothstep(.13,.19,vLacquer.x))*(1.-skin);
        float fine=1.-smoothstep(.0013,.0041,span);
        float weave=sin(510.*warp.x)*cos(555.*warp.y)+.62*sin(388.*warp.y+warp.x*70.);
        vec2 diagonal=vec2(warp.x+warp.y,warp.x-warp.y)*102.;
        float satin=cos(diagonal.x)*cos(diagonal.y)*(1.-smoothstep(.004,.014,span));
        body*=1.+cloth*(.092*weave*fine+.072*satin);
        body+=cloth*(.046+.024*satin)*rim*diffuseSky*(1.-cover);
        body+=metal*glint*.078*fine*sin(483.*warp.y+sin(27.*warp.x));
        body*=wash;`);
    };
  }
  // Tailor the bind mesh before normals and inverse matrices are built.
  // Use one continuous waist field for cloth, seams and metal fittings.
  // Never scale a posed joint or move a socket along the weapon.
  function fitCostume(b,cut,handEnd){
    const axes=b.bones.map(j=>({x:j.x,y:j.y,z:j.z}));
    for(const [i,j] of b.bones.entries())if(j.parent>=0){
      const p=axes[j.parent],v=axes[i];
      v.x+=p.x;v.y+=p.y;v.z+=p.z;
    }
    for(const j of b.bones){
      if(j.name.startsWith('upperArm'))j.x=Math.sign(j.x)*cut.shoulder;
      if(j.name.startsWith('thigh'))j.x=Math.sign(j.x)*cut.hip;
      if(j.name==='cape')j.z*=cut.depth;
    }
    for(let i=0,k=0;i<b.pos.length;i+=3,k+=4){
      const bone=b.joints[k],name=b.bones[bone].name,axis=axes[bone];
      const x=b.pos[i],y=b.pos[i+1],z=b.pos[i+2],s=Math.sign(axis.x);
      if(cut.bow&&i>=handEnd&&['palmR','catch','bolt'].includes(name)){
        // Treat tiller, trigger, bowstring and bolt as one assembly, about
        // the hand rather than about the origin of each moving part.
        const palm=axes[name==='palmR'?bone:b.bones[bone].parent];
        b.pos[i]=-cut.shoulder+(x-palm.x)*cut.bow;
        b.pos[i+1]=palm.y+(y-palm.y)*cut.bow;
        b.pos[i+2]=z*cut.bow;
      }else if(/^(upperArm|forearm|palm)/.test(name)){
        const r=name.startsWith('palm')?cut.hand:cut.arm*(1-.136*smooth((.944-y)/.18));
        b.pos[i]=s*cut.shoulder+(x-axis.x)*r;
        b.pos[i+2]=z*r;
        if(name.startsWith('palm'))b.pos[i+1]=axis.y+(y-axis.y)*cut.hand;
      }else if(/^(thigh|shin|foot)/.test(name)){
        const r=lerp(cut.boot,.83,smooth((y-.294)/.369));
        b.pos[i]=s*cut.hip+(x-axis.x)*r;
        if(name.startsWith('foot')){
          // A welt under the ball, a rising toe and an intact rear counter.
          // The latter also touches ground when the actor falls on his back.
          const toe=smooth((z-.048)/.145);
          b.pos[i+2]=z*(1-.29*smooth(z/.127));
          b.pos[i+1]+=.012*toe*toe-.032*toe*smooth((y-.046)/.049);
          b.pos[i]+=.006*s*toe;
        }else b.pos[i+2]=axis.z+(z-axis.z)*r*1.08;
      }else if(name==='spine'||name==='hips'||name==='hem'||name==='cape'){
        const upper=smooth((y-.873)/.217),flare=smooth((.793-y)/.367);
        const width=lerp(lerp(cut.waist,cut.chest,upper),cut.coat,flare);
        const throat=name==='spine'&&b.shelter[k/2+1]!==0&&y>1.175;
        const neck=throat?smooth((y-1.175)/.11):0;
        b.pos[i]=x*lerp(width,.621,neck);
        b.pos[i+2]=z*lerp(cut.depth+.055*flare,.659,neck);
        if(throat)b.pos[i+1]-=.023*neck;
        if(name==='hem')b.pos[i+1]-=.045*flare;
      }else if(name==='shaft'){
        b.pos[i]=x*lerp(cut.hand,1,smooth((y-axis.y-.61)/.27));
        b.pos[i+2]=axis.z+(z-axis.z)*cut.hand;
      }
    }
    if(cut.bow){
      for(const j of b.bones)if(j.name==='catch'||j.name==='bolt'){
        j.y*=cut.bow;j.z*=cut.bow;
      }
      for(const edge of b.edges){
        edge.tip.multiplyScalar(cut.bow);
        edge.guard.multiplyScalar(cut.bow);
      }
    }
  }
  // Proportion the entire skull in bind space, including moving locks,
  // beard pivots and the brow / eyelid hinges. A nonuniform bone scale
  // would distort the rotating hair and the blink at runtime.
  function shapeHead(head,id,cut){
    const b=head.mesh,origin=head.m.elements;
    const broad=['oak','forge','warden','halo','fang'].includes(id);
    const narrow=['moon','ash','rime','lyra','swift','frost','solar'].includes(id);
    const [sx,sy,sz]=cut?cut.skull:[broad?.908:narrow?.916:.88,broad?.946:.966,broad?.915:.929];
    const rise=cut?cut.pivot-b.bones[head.bone].y:broad?.011:id==='wolf'?.024:.018;
    const attached=new Uint8Array(b.bones.length);
    attached[head.bone]=1;
    b.bones[head.bone].y+=rise;
    for(let i=head.bone+1;i<b.bones.length;i++){
      const joint=b.bones[i];
      if(!attached[joint.parent])continue;
      attached[i]=1;
      joint.x*=sx;joint.y*=sy;joint.z*=sz;
    }
    for(let i=0,j=0;i<b.pos.length;i+=3,j+=4){
      if(!attached[b.joints[j]])continue;
      b.pos[i]=origin[12]+(b.pos[i]-origin[12])*sx;
      b.pos[i+1]=origin[13]+rise+(b.pos[i+1]-origin[13])*sy;
      b.pos[i+2]=origin[14]+(b.pos[i+2]-origin[14])*sz;
    }
  }

  function throat(body,head,skin,w,detail){
    const wide=Math.max(.93,Math.min(1.14,.54+.44*w));
    const under=mul(mix(skin,0x593531,.15),.68);
    loft(body,skin,[[.309,.104,.09,0,-.006,under],[.355,.116,.096,0,-.008,mul(skin,.92)],
      [.391,.093,.086,0,-.004,skin,[head,.19]],[.428,.084,.083,0,.002,under,[head,.44]],
      [.459,.089,.084,0,.006,under,[head,.7]],[.499,.099,.09,0,.009,under,[head,.93]]],
      detail?24:12,(x,y,z,a,i)=>{
        const t=i/5,strap=cos(3*a+Math.sign(x)*(1.47-2.1*t)),front=smooth(cos(a));
        const lift=front*(strap*.0045+.004*cos(a*5));
        return [x*wide,y,z+lift,.91+front*(.12+.09*strap)-.09*t];
      });
  }

  // Curved clumps with a broad satin highlight. Each ridge is part of the
  // moving lock rather than a card pointing at the camera.
  function tress(p,c,points,detail,wide=[1,0,0]) {
    const b=p.mesh,start=b.rgb.length;
    const path=detail?flow(points):points,n=detail?9:6;
    const strands=path.map(([x,y,z,r,d],i)=>{
      const t=i/(path.length-1);
      return [x,y,z,r,d,mul(c,.74+.74*sin(t*PI)+.23*cos(13*t))];
    });
    plume(p,c,strands,n,wide);
    if(detail)for(let j=start;j<b.rgb.length;j+=3){
      const f=(j-start)/3,a=TAU*(f%n)/n,t=Math.floor(f/n)/(path.length-1);
      const light=.91+.24*cos(3*a+.28+.76*sin(t*PI))+.31*cos(a-.44);
      for(let k=0;k<3;k++)b.rgb[j+k]*=light;
    }
  }
  function coiffure(head,locks,id,w,detail) {
    const is=(...ids)=>ids.includes(id);
    const c=portraits[id][7],silk=mix(c,0x977487,.043);
    const lady=is('sage','fang'),free=is('forge','warden'),pony=is('veil','page','rime');
    const youth=is('moon','swift','page','thorn','veil');
    const wave=is('wolf','moon','thorn','ash','frost','knight','lion','solar','ember','falcon','lyra');
    const plated=is('tusk','ash','ember','falcon','rime');
    // Sweep the hairline above the ears and taper into the nape. The
    // undercut follows the skull even where a cap leaves the neck bare.
    loft(head,c,[[-.136,w*.69,.101,0,-.044],[-.113,w*.88,.149,0,-.035],
      [-.061,w*.995,.183,0,-.016],[.003,w+.017,.195,0,-.009],
      [.127,w*.923,.174,0,-.016],[.178,.115,.125,0,-.017],[.202,.061,.073]],detail?36:14,
      (x,y,z,a,i)=>{
        const peak=id==='wolf'?-.018*Math.exp(-12*(1-cos(a)))+.005*sin(7*a):0;
        const lift=[.213,.193,.145,.091,.006,0,0][i]*smooth((cos(a)+.177)*1.66);
        const ear=Math.exp(-20*(cos(a)+.11)**2),edge=clamp((3-i)/3);
        const h=y+lift+edge*(.071*ear-.012*cos(5*a)+.009*sin(9*a)+peak);
        const tuck=1-(plated?.108:.055)*edge*ear;
        return [x*tuck,h,z,.776+.196*cos(a*8-.44*i)+.114*sin(14*a+.69*i)];
      });
    if(!wave&&!plated){
      const strands=detail?9:5;
      for(let i=0;i<strands;i++){
        const t=2*i/(strands-1)-1,a=t*1.167,x=w*sin(a),z=-cos(a),h=.022*cos(2.38*i);
        const y=free?-.17:lady?-.127:-.146;
        tress(head,i%3===0?silk:c,[[.56*x,.108,z*.112,.031,.027],
          [.89*x+.021,.052,z*.177,.059,.031],[1.09*x+.011,-.031,z*.191,.054,.027],
          [1.02*x,-.087+h,z*.173,.044,.027],[.82*x-.01,y+h,z*.139-.014,.003,.002]],
          detail,[cos(a),0,sin(a)]);
      }
    }
    for(const s of sides){
      const limit=lady?-.103:youth?-.085:-.053;
      const t=w*s;
      tress(head,c,[[.61*t,.106,.09,.036,.027],[t*.756,.077,.08,.039,.024],
        [t*.943,-.005,.072,.035,.026],[t*.83,limit,.106,.004,.003]],detail,[0,0,1]);
      if(id==='wolf'){
        // Uneven hair at the liner, one short turned lock and one longer,
        // wind-blown temple curl clear of the beard and the ear.
        tress(head,silk,[[s*.015,.093,.162,.031,.026],[s*.069,.099,.166,.032,.022],
          [s*.112,.081,.136,.027,.021],[s*.159,.049,.109,.028,.021],
          [s*.178,-.017,.096,.021,.016],[s*.214,-.067,.064,.012,.01],
          [s*.239,-.056,.017,.001,.001]],detail,[0,.8,.6]);
        if(detail){
          tress(head,c,[[s*.022,.094,.151,.036,.02],[s*.043,.078,.164,.025,.017],
            [s*.023,.072,.173,.02,.012],[-s*.002,.062,.179,.012,.009],
            [-s*.002,.046,.178,.001,.001]],true);
          tress(head,c,[[s*.131,.092,.047,.023,.025],[s*.163,.051,.061,.041,.027],
            [s*.166,.01,.065,.035,.026],[s*.158,-.048,.068,.017,.014],
            [s*.149,-.077,.062,.002,.002]],true,[0,0,1]);
          tress(head,mul(silk,1.2),[[s*.143,.071,.099,.019,.014],[s*.174,.027,.089,.024,.019],
            [s*.189,-.042,.11,.015,.011],[s*.211,-.083,.089,.009,.006],
            [s*.222,-.102,.047,.001,.001]],true,[0,0,1]);
        }
      }else if(lady||youth||is('frost','lion')){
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
      if(id==='moon'){
        tress(head,silk,[[s*.012,.096,.162,.029,.016],[s*.064,.078,.173,.031,.022],
          [s*.093,.052,.162,.023,.017],[s*.137,.019,.131,.022,.014],
          [s*.167,.006,.099,.013,.009],[s*.196,.021,.082,.002,.002]],detail,[0,1,0]);
        tress(head,c,[[s*.13,.075,.08,.031,.036],[s*.157,.019,.067,.036,.025],
          [s*.149,-.023,.078,.029,.018],[s*.145,-.068,.092,.016,.012],
          [s*.122,-.087,.118,.002,.001]],detail,[0,0,1]);
        if(detail){
          tress(head,mul(silk,1.14),[[s*.042,.089,.163,.017,.016],[s*.023,.068,.173,.021,.014],
            [s*.014,.06,.178,.013,.009],[s*.002,.046,.179,.001,.001]],true);
          tress(head,mul(silk,.81),[[s*.129,.019,.04,.03,.019],[s*.143,-.049,.059,.023,.019],
            [s*.159,-.086,.071,.016,.011],[s*.164,-.112,.054,.002,.001]],true,[0,0,1]);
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
      const len=id==='ash'?.55:id==='thorn'?.464:short?.313:id==='wolf'?.339:.403;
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
        if(id==='wolf'){
          for(let k=2;k<path.length;k++){
            const slide=smooth((k-2)/4);
            path[k][0]+=slide*(.137+.064*t+.019*cos(7*i));
            path[k][1]+=slide*(.055*t+.014*cos(7*i));
            path[k][2]+=slide*(.044-.021*sin(i*3));
          }
          path[3][0]+=.022;
        }
        if(id!=='wolf'&&!pony){
          // Uncover the ear. The back locks rest against the nape and
          // fan out over the embroidered collar rather than beside it.
          for(let k=1;k<path.length;k++){
            const v=k/6,u=smooth((v-.44)*2.1);
            const sweep=short?.105:.047;
            path[k][0]*=(plated?.748:short?.81:.855)+.045*cos(i*2);
            path[k][1]-=(short?.036:.01)*u;
            path[k][2]+=sweep*u-(plated?.104:.082)*Math.abs(t)*(1-u);
            path[k][3]*=.79;path[k][4]*=.81;
          }
        }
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
    const palmShade=mix(skin,0x672c26,.46),nail=mix(skin,0xffd2bb,.32);
    const soft=s>0&&['oak','halo','shen','ember','moon','veil'].includes(id);
    const scale=Math.min(1.14,.83+.19*bulk);
    if(!detail){
      // Keep the small silhouette legible at board distance.
      egg(palm,mul(skin,.85),.013*s,-.006,-.009,.054*bulk,.066,.055*bulk,8,4);
      for(let i=0;i<4;i++){
        const c=mul(skin,.73+.058*i),y=i*.027-.047;
        if(soft)plume(palm,c,[[.039,y,.023,.019],[.025,1.17*y,.067,.017],[-.006,1.23*y,.079+.008*i,.014],[-.02,1.2*y,.078+.008*i,.006]],5,[0,1,0]);
        else egg(frame(palm,.012*s,y,.046,0,0,s*.08),c,0,0,0,.045+.006*sin(i),.016,.021,6,3);
      }
      plume(palm,skin,[[-.014*s,.035,-.026,.026],[-.045*s,.046,.013,.024],
        [-.054*s,.032,.05,.022],[-.029*s,.018,.066,.018],[-.023*s,.013,.065,.006]],6);
      return;
    }
    const p=soft?frame(palm,0,0,0,-.34,s*.15):palm;
    const knuckle=(x,y,z,w,d)=>[s*x*scale,y*scale,z*scale,w*scale,d*scale];
    // Colour the nail bed directly on the last phalanx. The old separate
    // oval could appear to float when the hero turned a hand toward us.
    const digit=(path,thumb=false)=>{
      const b=p.mesh,base=b.pos.length,count=thumb?12:10;
      plume(p,skin,path,count,[0,1,0]);
      const axis=V(),point=V(),toPalm=p.m.clone().invert();
      for(let k=0;k<path.length;k++){
        const [x,y,z]=path[k],t=k/(path.length-1);
        for(let j=0;j<count;j++){
          const i=base+3*(k*count+j);
          axis.fromArray(b.pos,i).applyMatrix4(toPalm).sub(point.set(x,y,z)).normalize();
          const outside=axis.x*x+axis.z*z;
          const nailBed=smooth((outside-.028)/.03)*smooth((t-.64)/.14)*smooth((.995-t)/.081);
          const strength=(thumb?1:.67)*nailBed;
          const c=mul(path[k][5],.78+.19*clamp(outside/.039)+.08*axis.y);
          const pigment=mix(c,nail,strength);
          b.rgb[i]=pigment.r;b.rgb[i+1]=pigment.g;b.rgb[i+2]=pigment.b;
        }
      }
    };
    egg(p,palmShade,.016*s*scale,-.006,-.012,.045*scale,.064*scale,.044*scale,11,6);
    egg(p,skin,.033*s*scale,-.003,-.006,.035*scale,.055*scale,.047*scale,11,6);
    for(let i=0;i<4;i++){
      const r=[.0122,.0144,.015,.0146][i],y=[-.045,-.02,.006,.033][i];
      const v=i-1.55,edge=Math.abs(v),length=.045-.004*edge;
      const path=[
        knuckle(.026,y*.77,-.035,r*1.12,.021),
        knuckle(.05,y*.93,-.008,r*1.23,.022),
        knuckle(.057-.005*edge,y,.028,r*1.19,.019),
        knuckle(.049-.003*edge,y,.047-.004*edge,r*1.09,.017),
        knuckle(.03,y+.001,.053-.003*edge,r*.98,.016),
        knuckle(.007,y+.002,.058-.003*edge,r*1.06,.015),
        knuckle(-.021,y+.003,.054-.003*edge,r*.93,.014),
        knuckle(-length,y+.005,.033,r*.83,.013),
        knuckle(-length,y+.004,.026,.005,.005)
      ];
      if(soft){
        const reach=[.081,.099,.113,.108][i],curl=[.047,.036,.027,.016][i];
        const fan=1.16+.12*(id==='moon'||id==='veil');
        path.splice(3,6,knuckle(.053,y*1.03,reach*.39,r*1.03,.019),
          knuckle(.044,y*1.12,reach*.6,r,.017),knuckle(.032,y*fan,reach*.84,r*1.02,.015),
          knuckle(.009,y*fan,reach*.98,r*.91,.014),knuckle(-curl*.76,y*fan,reach,r*.78,.012),
          knuckle(-curl,y*fan*.98,reach*.926,.005,.005));
      }
      const smoothPath=flow(path).map(([x,h,z,w,d],j,arr)=>{
        const t=j/(arr.length-1);
        const tint=.43+.44*sin(PI*t)+.11*cos(t*21)-.24*(j===7||j===12);
        return [x,h,z,w,d,mix(palmShade,skin,tint)];
      });
      digit(smoothPath);
    }
    const thumb=flow([knuckle(-.004,.021,-.044,.023,.026),knuckle(-.034,.042,-.03,.028,.027),
      knuckle(-.053,.054,.007,.024,.022),knuckle(-.056,.046,.037,.021,.018),
      knuckle(-.047,.035,.055,.019,.017),knuckle(-.042,.028,.065,.017,.014),
      knuckle(-.026,.017,.071,.017,.013),knuckle(-.017,.012,.069,.007,.006)]);
    if(soft)for(let k=1;k<thumb.length;k++){
      const bend=smooth(k/(thumb.length-1));
      thumb[k][0]-=.035*bend;thumb[k][1]+=.032*bend;thumb[k][2]-=.012*bend;
    }
    digit(thumb.map((a,k)=>[...a,mix(palmShade,skin,.79+.19*cos(.83*k))]),true);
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
  function portrait(head,id,skin,trim,beard,detail,cut) {
    const b=head.mesh,is=(...group)=>group.includes(id);
    const [width,chin,L,eye,rise,brow,lift,hair]=cut?.face||portraits[id],w=width/1000;
    const lady=is('ash','sage','fang'),youth=is('moon','veil','page','rime','falcon','ash','swift','sage');
    const round=is('oak','forge','wolf','warden'),elder=is('tusk','lyra','halo','solar','frost','ember');
    const long=is('knight','solar','lyra','frost','tusk');
    const faceShade=mix(skin,0x612637,.36),rouge=mix(skin,0xd1473e,lady?.36:.215);
    const jaw=(.715+chin*.393)*w,temple=w*(youth?.976:.96);
    const earTop=.018,eyeY=-.016,eyeX=w*(lady?.408:.386);
    const eyeW=w*(cut?.208:lady?.259:youth?.246:round?.219:.231)*(detail?1:1.065);
    const noseW=(lady?.018:youth?.0198:round?.025:.0235);
    const noseH=elder?.041:lady?.028:youth?.033:round?.04:.037;
    // y, half breadth, front plane, occipital plane. Increasing the sampling
    // density near the sockets keeps their visible borders flush at all LODs.
    const sections=[
      [-.194,.132*w,.134,.088],[-.186,(.123+.31*chin)*w,.154,.041],
      [-.17,(.19+.54*chin)*w,.163,-.021],[-.151,w*(.243+.752*chin),.166,-.074],
      [-.121,jaw*(youth?.844:.91),.17,-.117],[-.091,jaw,.17,-.149],
      [-.064,w*.972,.167,-.165],[-.044,w,.166,-.176],
      [-.015,temple,.166,-.18],[.013,temple,.173,-.184],
      [.043,w*.976,.175,-.184],[.084,w*.976,.164,-.177],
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
      const cheek=bell(ab-.103,.051)*bell(a+.054-.12*(ab-.09),.025);
      const socket=bell(ab-eyeX,.047)*bell(a+.015,.021);
      const hollow=bell(ab-.098,.036)*bell(a+.092+.25*(ab-.11),.029);
      const chin=bell(x,.054)*bell(a+.162,.019);
      const muzzle=bell(x,.058)*bell(a+.112,.026);
      const lip=bell(ab-.009,.007)*bell(a+.101,.013);
      const ridge=bell(ab-.066,.067)*bell(a-.013-.17*(ab-.05),.018);
      const nostril=bell(ab-noseW*.93,noseW*.55)*bell(a+.081,.010);
      const tip=bell(x,noseW*.84)*bell(a+.076,.015);
      const bridge=bell(x,noseW*.79)*bell(a+.042,.054);
      const glabella=bell(x,.023)*bell(a-.011,.031);
      const offset=(youth?.005:.01)*cheek-(detail?.01:.008)*socket-
        (youth?.0007:.003)*hollow+(youth?.005:.009)*chin+(youth?.004:.006)*muzzle+.0024*lip+
        (lady?.007:.011)*ridge+noseH*(.57*tip+.83*bridge+.443*nostril+.19*glabella);
      return offset*clamp(cosA*3);
    }
    function surface(x,y) {
      const [r,f,z]=planes(y),q=Math.sqrt(Math.max(0,1-(x/r)**2));
      return (f+z)*.5+(f-z)*.5*q+shape(x,y,q);
    }
    function stain(x,y){
      const l=Math.abs(x),a=yn(y);
      const orbit=bell(l-eyeX,.052)*bell(a+.007,.023);
      const furrow=bell(l-.016-.24*Math.max(a-.007,0),.0048)*bell(a-.027,.017);
      const cheek=bell(l-.094,.046)*bell(a+.059,.029);
      const fold=bell(l-.038+.58*(a+.087),.009)*bell(a+.105,.027);
      let c=mix(skin,rouge,clamp(cheek+.91*bell(x,.027)*bell(a+.081,.016)));
      c=mix(c,faceShade,clamp(orbit+.67*bell(a+.093,.008)*bell(x,.031)+.55*fold));
      const sun=1+.12*bell(x,noseW*.49)*bell(a+.05,.039)+.1*cheek;
      const shadow=.15*bell(l-noseW*.91,noseW*.53)*bell(a+.055,.03)+
        .23*bell(x,noseW*1.45)*bell(a+.089,.01)+.22*orbit+.19*bell(x,.033)*bell(a+.136,.007);
      c=mul(c,sun-shadow-(lady||youth?.04:.19)*furrow-(youth?.025:elder?.136:.093)*fold);
      if(cut){
        const trough=bell(a+.035+.16*(l-.074),.007)*bell(l-.076,.04);
        const temple=bell(a-.028,.073)*smooth((l-.076)/.081);
        const plane=bell(a+.076-.355*(l-.083),.019)*bell(l-.101,.045);
        const age=id==='wolf'?1:.46;
        c=mul(c,1-age*(.21*trough+.14*temple+.16*plane));
        c=mix(c,0x783e34,.27*bell(a+.116,.01)*bell(x,.04));
      }
      if(beard&&beard!=='moustache'){
        const fringe=smooth((l-.114)/.041)+smooth((-.139-a+l*.24)/.039);
        c=mix(c,mul(hair,1.37),clamp(fringe)*smooth((-.014-a)/.065)*.71);
      }
      if(id==='arrow')c=mix(c,0x1d6265,.91*mask(x,y));
      return c;
    }
    const ring=[];
    for(let i=0;i<sections.length;i++){
      const [y,rx,f,z]=sections[i];
      if(i&&(detail||i===5||i===6||i===7||i===8)){
        const count=detail?(i>=5&&i<=8?5:i>=12?2:3):2;
        for(let j=1;j<count;j++){
          const h=lerp(sections[i-1][0],y,j/count),[r,a,d]=planes(h);
          ring.push([h,r,(a-d)*.5,0,(a+d)*.5]);
        }
      }
      ring.push([y,rx,(f-z)*.5,0,(f+z)*.5]);
    }
    const n=detail?70:23,base=b.pos.length/3;
    // Cosine redistributes front loops towards the lips and nose. Back
    // loops remain broad under the hair. Paint recesses and cheek warmth.
    for(let j=0;j<ring.length;j++){
      const [y,rx,rz,,cz]=ring[j];
      for(let i=0;i<n;i++){
        const a=i*TAU/n,theta=a-(detail?.81:.61)*sin(a),q=cos(theta),x=sin(theta)*rx;
        const z=cz+q*rz+(q>0?shape(x,y,q):0);
        const socket=bell(Math.abs(x)-eyeX,.044)*bell(y-eyeY,.026);
        const shade=q<=0?.73:.74+.26*q-.106*socket-.116*bell(y+.09,.01)*bell(x,.032)-
          .19*bell(y+.182,.032)-(id==='wolf'?.246:.11)*smooth((y-.002)/.09);
        b.point(head,q>0?stain(x,y):color(skin),x,y,z,shade);
      }
      if(j)b.strip(base+(j-1)*n,n);
    }
    b.close(base,n,true);b.close(base+(ring.length-1)*n,n,false);
    const lids=detail?frame(b.joint(head,'lids',0,eyeY,0),0,-eyeY,0):head;
    const brows=detail?b.joint(head,'brows'):head;
    const browColor=elder&&id==='tusk'?0x3f3640:hair;
    for(const s of sides){
      const X=t=>s*(eyeX+t*eyeW),Y=t=>eyeY+.00068*rise*t;
      const h=eye*.001*(lady?.816:youth?.749:round?.641:.699)*(detail?1:1.2);
      const aperture=t=>Math.max(.001,1-t*t);
      const top=t=>Y(t)+h*(.94-.071*t)*aperture(t);
      const bottom=t=>Y(t)-h*(.89+.176*t)*aperture(t);
      // Curved cornea tucked under a double upper lid. The iris and the
      // reflections share this curved surface even in three-quarter view.
      const lens=(x,y)=>{
        const t=(Math.abs(x)-eyeX)/eyeW,f=(y-Y(t))/h;
        return surface(x,y)+.0028+Math.max(0,.0082*(1-t*t)-.0029*f*f);
      };
      const side=s<0,lidW=detail?22:8;
      patch(lids,lidW,detail?6:3,side,(u,v)=>{
        const t=u*2-1,x=X(t),y=lerp(bottom(t),top(t),v);
        return [x,y,lens(x,y),mix(0xf5e9d9,0xac7567,.69*t*t),.975-.4*v*v];
      });
      const irisX=eyeX-eyeW*(cut?.022:id==='swift'?.138:.067),irisY=eyeY+.0006;
      const rad=(round?.0131:lady?.0157:youth?.0136:.0127)*(detail?1:1.13);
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
      for(const [dx,dy,r] of detail?[[-.31,.22,.00265],[.36,-.32,.0012]]:[[-.29,.17,.0036]]){
        const x=s*irisX+rad*dx,y=irisY+rad*dy;
        egg(lids,white,x,y,lens(x,y)+.0026,r,r,.0019,detail?8:5,3);
      }
      for(const upper of [true,false]){
        const dir=upper?1:-1;
        const outline=t=>upper?top(t):bottom(t);
        const rimWidth=t=>(upper?(lady?.0051:elder?.0032:.0039):.00128)*(.24+.84*(1-t*t)+.21*(1+t));
        // The ink edge tapers where the two lids meet.
        patch(lids,lidW,1,side===upper,(u,v)=>{
          const t=2*u-1,x=X(t),a=outline(t),y=a+dir*rimWidth(t)*(v-.23);
          return [x,y,lens(x,a)+.0032-v*.0003,upper?hair:mix(hair,skin,.245)];
        });
        if(detail){
          patch(lids,lidW,4,side===upper,(u,v)=>{
            const t=2*u-1,a=outline(t),width=(upper?.011:.013)*(.27+.73*aperture(t)),y=a+dir*(rimWidth(t)*.68+v*width);
            // Fan the skin of the outer canthus out onto the temple. This
            // preserves the narrower adult eye opening when the lid blinks.
            const tail=cut?s*.017*smooth((t-.62)/.38)*v:0;
            const x=X(t)+tail;
            const c=stain(x,y),ink=upper?mix(c,0x64322b,.45):mix(c,0x9e503d,.19);
            const edge=upper?.0026:.00165;
            const z=lerp(lens(X(t),a)+edge,surface(x,y)-.0002,smooth(v))+.0008*sin(PI*v)-Math.abs(tail)*(1-v);
            return [x,y,z,mix(c,ink,upper?.66*bell(v-.74,.19):.42*(1-v)),.865+.055*sin(v*PI)];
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
      const t0=round?-1.19:id==='swift'?-1.12:-1.073,th=brow*(detail?.000656:.000735);
      const tail=round||is('knight','thorn','tusk')?.014:elder?.023:.018;
      const arch=elder?.008:lady?.009:id==='moon'?.0024:mild?.006:.0024;
      const line=t=>eyeY+h+(round?.017:.019)+(id==='moon'?.012:mild?.008:lady?.012:id==='knight'?.021:round?.012:.014)*t
        +arch*sin(PI*(t+.83)*.61)+(is('swift','moon','sage')?.0021*s:0)-tail*smooth((t-.39)/1.16)
        -.0031*bell(t+.86,.29);
      const browQ=(t,v)=>{
        const x=X(t),height=th*(.62+.48*(1-t*t*.32))*Math.max(.025,1-smooth((t-.22)/1.3))*(.16+.84*smooth((t-t0)/.39));
        const y=line(t)+height*v;
        return [x,y,surface(x,y)+.0025+height*(1-v*v)*.36+.001*(1-t*t)];
      };
      patch(brows,detail?19:8,detail?6:2,side,(u,v)=>{
        const t=lerp(t0,1.51,u),a=browQ(t,v*2-1);
        return [...a,browColor,.71+.71*bell(v-.71,.21)];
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
      const plated=is('tusk','rime','ash','ember','falcon');
      const ep=frame(head,(w-(plated?.014:.006))*s,earTop-.052,-.008,0,s*.49,s*.255);
      if(plated)ep.m.scale(V(.42,.79,.56));
      const el=id==='swift'?1.28:1;
      egg(ep,mul(rouge,.92),s*.014,0,0,.034*el,.057,.029,detail?15:7,detail?10:4);
      if(detail){
        egg(ep,mul(faceShade,.58),s*.014,.004,.024,.018*el,.035,.007,10,6);
        plume(ep,skin,flow([[s*.004,.033,.018,.008],[s*.012,.049,.018,.008],[s*.031*el,.048,.017,.008],
          [s*.046*el,.028,.01,.007],[s*.041*el,-.012,.019,.006],[s*.026,-.042,.02,.007],[s*.009,-.046,.017,.009]]),6);
        plume(ep,rouge,flow([[s*.019,-.024,.028,.005],[s*.031,.003,.023,.006],[s*.022,.025,.031,.004],[s*.01,.019,.03,.002]]),5);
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
      const nx=s*noseW*.789,ny=eyeY-.071*L;
      if(detail){
        const wing=frame(head,nx,ny,surface(nx,ny)+.0005,.43,s*.32,-.16*s);
        egg(wing,mul(faceShade,.29),0,0,.001,noseW*.296,.0024,.0029,9,4);
      }
    }
    // A vermilion bow, corners and a shallow chin crease. Upper and lower
    // lips use separate sweeps to keep the dark parting line narrow.
    const mw=is('swift','halo','fang','forge')?.062:lady?.052:round?.056:.051;
    const lips=(t)=>{
      const corner=.001*lift*(t*t)*(id==='swift'?1+.54*t:id==='moon'?.82+.23*t:1);
      return eyeY-.102*L+corner-.0014*bell(t,.19)+.0005*sin(t*3);
    };
    for(const lower of [true,false]){
      const c=lady?0xb92830:mix(skin,0x94372e,beard?.55:youth?.48:.43);
      patch(head,detail?22:10,detail?5:2,lower,(u,v)=>{
        const t=u*2-1,f=Math.max(.001,1-t*t),x=t*mw,mid=lips(t);
        const y=mid+(lower?-1:1)*v*(lower?.008*L:.005+.002*bell(Math.abs(t)-.32,.19))*f;
        const z=surface(x,y)+(.0019+.0038*sin((v+.07)*PI))*f+.0013*(1-v);
        return [x,y,z,mix(c,stain(x,y),smooth((v-.59)*2.42)*.83),lower?.76+.28*bell(v-.54,.24):.67];
      });
    }
    const pts=Array.from({length:detail?15:7},(_,i)=>{
      const t=i/(detail?7:3)-1,x=t*mw,y=lips(t);
      return [x,y,surface(x,y)+.0045*(1-t*t)+.0011,.0009+.001*(1-t*t)];
    });
    plume(head,0x4a1719,pts,detail?6:4);
    if(!beard)return;
    const tiger=beard==='tiger',wild=is('forge','oak'),square=id==='halo';
    const j=long?b.joint(head,'beard',0,-.151,.157):null;
    const tuft=j?frame(j,0,.151,-.157):head;
    // A lower mass at the jaw, then overlapping curved locks. The parting
    // and the curl of the tips distinguish a river fighter from a scholar.
    if(tiger||square||wild){
      // A close-clipped jaw sweeps below the chin. The returning edge
      // wraps underneath, so the profile is solid from either shoulder.
      const spread=id==='warden'?1.019:1;
      const drop=id==='forge'?.132:id==='oak'?.087:square?.031:0;
      const line=(t,v)=>{
        const d=Math.abs(t),a=1.36*t,d2=d*d;
        const rise=(wild?.101:.115)*d2+.012*bell(d,.117);
        const upper=-.154+rise-.013*bell(d-.29,.21)+(wild?.02:square?.009:0);
        const lower=(cut&&id==='wolf'?-.209:-.223)+.104*d+.023*d2-.04*d*(1-d)-drop*(1-d2);
        const bend=.5-.5*cos(v*PI);
        const x=sin(a)*w*(.879+(.127+(wild?.14:0))*sin(PI*v)+.037*d);
        const y=lerp(upper,lower,smooth(Math.min(v*1.44,1)))+.068*smooth((v-.68)/.32);
        const root=surface(x,eyeY+(upper-eyeY)*L);
        const z=lerp(root,.17*cos(a)+.008*(1-d),bend)+(.011+drop*.4)*sin(PI*v)-
          .016*bell(v,.11)-(.09-.038*d)*smooth((v-.69)/.31);
        return [x*spread,eyeY+(y-eyeY)*L,z];
      };
      patch(head,detail?40:18,detail?8:4,true,(u,v)=>{
        const t=u*2-1,hairline=.004*sin(47*t)*sin(PI*v);
        const [x,y,z]=line(t,v);
        return [x,y+hairline,z,hair,.57+.4*sin(PI*v)+.17*cos(36*t-1.7*v)];
      });
      const count=detail?9:wild?4:5;
      for(let i=-count;i<=count;i++){
        const t=i/count,s=Math.sign(t),d=Math.abs(t),f=sin(3.96*i),a=1.36*t;
        const width=(detail?.016:.028)*(1.03-.36*d+.32*cos(i*4.11))*(wild?1.44:1);
        const tuft=(v,h,r)=>{
          const [x,y,z]=line(t-.149*s*sin(.75*PI*v)+.046*f*v,v);
          const scruff=wild?.036*sin(v*6+i*1.61)*v:0;
          return [x+sin(a)*.005*sin(v*PI)+scruff,y+h-.36*scruff,z+.002*cos(a),r*width,r*(.0059+.101*drop)];
        };
        const path=[tuft(.014,.003,.25),tuft(.135,-.005+.004*f,.87),tuft(.32,.002,1.21),
          tuft(.48,.001,1.14),tuft(.59,-.004,.69),tuft(.68,-.006-.006*f,.055)];
        if(wild){
          const p=path[5];
          p[0]+=s*.026;p[1]+=.012*f;p[2]+=.022*cos(i*3.57);
        }
        if(!detail)path.splice(1,1);
        tress(head,mul(hair,1.07+.26*cos(i*5.59)),path,detail,[cos(a),.04,-sin(a)]);
      }
      for(const s of sides){
        const x=w*s;
        tress(head,hair,[[x*.83,wild?-.009:.02,.057,.006,.005],[x*.96,-.033,.04,.022,.016],
          [x*.99,-.086,.038,.021,.017],[x*.94,-.133,.054,.019,.015],
          [x*.741,-.168,.098,.002,.002]],detail,[0,0,1]);
        if(wild){
          for(let k=0;k<(detail?4:2);k++){
            const y=-.042-k*(detail?.027:.052),g=.017*cos(2.7*k);
            tress(head,mul(hair,1.15+g*11),[[x*.8,y,.051,.02,.028],
              [x*.976,y-.037,.088,.034,.032],[x*1.052,y-.061,.102,.042,.025],
              [x*1.131,y-.058+g,.093,.029,.018],[x*1.235,y-.029+g,.07,.002,.002]],detail,[0,1,0]);
          }
        }
      }
    }else if(beard==='point'||long){
      const fork=beard==='fork',grey=id==='tusk';
      const length=({arrow:.099,lion:.101,solar:.337,tusk:.309,lyra:.365,knight:.465,frost:.457})[id];
      const span=({arrow:.058,lion:.088,solar:.073,tusk:.123,lyra:.076,knight:.113,frost:.069})[id];
      const count=detail?8:4;
      const drift=id==='knight'?.081:id==='frost'?-.037:id==='solar'?.026:0;
      // A swept, tapering core connects the point and the loose front
      // locks to the jaw. Its roots remain on the beard hinge.
      const tow=(v)=>drift*(v-.33*sin(TAU*v));
      const rise=v=>(long?.062:.006)*sin(v*1.82);
      const core=[.96,.84,.6,.36,.19,.087,.031,0].map(v=>{
        const size=(.044+.975*(1-v*v))*(.43+.57*smooth(v/.13));
        return [-.15*L-length*v,span*size,.047*size,tow(v),.121+rise(v),mul(hair,1-.46*v)];
      });
      loft(tuft,hair,core,detail?18:8);
      for(let i=-count;i<=count;i++){
        const t=i/count,d=Math.abs(t),s=Math.sign(i),wisp=cos(i*4.923),kink=sin(i*1.75);
        const half=span*t,start=eyeY+L*(-.126+.009*d*d+.0025*wisp+.007*bell(t,.19)),rz=surface(half,start);
        const end=-.159*L-length*(1-(long?.33:.67)*d*d)+(long?.019:.007)*wisp;
        const lock=span*(detail?.196:.326)*(1.03+.184*kink);
        const point=v=>{
          const split=fork?s*.037*smooth(d*3)*smooth(v*1.18):0,u=smooth(v*(long?9:4.1));
          const x=half*(1-.65*v*v)+tow(v)+split+.021*kink*v+.008*cos(7*v+i)*sin(PI*v);
          const y=lerp(start,end,v);
          const z=lerp(rz-.011,.177-.044*d*d+rise(v),u)+.011*kink*v;
          const r=lock*(.35+.73*u)*(1-.955*v**3);
          return [x,y,z,r,r*.923];
        };
        const path=(detail?[0,.041,.094,.22,.33,.48,.66,.8,.93,1]:[0,.14,.49,.81,1]).map(point);
        const tone=grey&&i%4===0?0x554b55:mul(hair,1.06+.25*sin(i*2.53));
        tress(tuft,tone,path,detail);
      }
      if(long){
        patch(tuft,detail?34:12,detail?5:3,true,(u,v)=>{
          const t=2*u-1,d=Math.abs(t),x=t*span*(.96-.062*v)+.005*sin(5*v)*t*v;
          const y=eyeY-L*(.129-.008*bell(t,.23)-.013*d*d+.077*v+.004*sin(t*16));
          const depth=lerp(surface(x,y)-.004,.185-.038*d*d,smooth(2.6*v));
          return [x,y,depth+.006*sin(v*PI)-.023*v**4,hair,.83+.18*cos(17*t+v)];
        });
      }
      if(id==='knight'||grey)for(const s of sides){
        const x=w*s;
        tress(head,hair,[[x*.87,-.013,.072,.016,.016],[x*.96,-.061,.064,.022,.018],
          [x*.91,-.115,.071,.027,.019],[x*.69,-.164,.113,.028,.023],
          [x*.42,-.234,.163,.002,.002]],detail,[0,0,1]);
      }
    }
    for(const s of sides){
      const up=is('ember','halo','warden'),curl=id==='ember';
      const moustache=(x,y,w,offset=0)=>{
        const h=eyeY+(y-eyeY)*L,z=surface(Math.min(.089,x),h);
        return [s*x,h,z+.002+offset,w];
      };
      const path=[moustache(.001,-.103,.003),moustache(.019,-.099,.008),
        moustache(.047,-.101,up?.012:.009),moustache(.067,up?-.102:-.112,.011),
        moustache(.074,up?-.099:long?-.133:-.133,.010,.003),
        moustache(curl?.153:long?.115:.094,up?-.09:long?-.184:-.156,.0012,curl?.008:long?.039:.001)];
      const hairs=detail?flow(path):path;
      plume(head,hair,hairs,detail?9:5,[0,1,0]);
      if(detail){
        plume(head,mul(hair,1.29),hairs.map(([x,y,z,r])=>[x,y+r*.39,z+r*.37,r*.63]),7,[0,1,0]);
        plume(head,mix(hair,0x986954,.17),hairs.map(([x,y,z,r])=>[x,y+r*.32,z+r*1.03,r*.116]),4);
      }
    }
  }


  function sculpt(id,detail=false,cut=null){
    const [tone,dye,under,belt,border,w,chin,beard]=palettes[id];
    const skin=pigment(cut&&id==='moon'?0xe5a37c:tone,0,0,1);
    const is=(...names)=>names.includes(id);
    const lady=is('sage','ash','fang'), scholar=is('solar','halo','lyra','frost');
    const armor=is('arrow','knight','lion','tusk','rime','ember','falcon','ash');
    const bare=is('page','oak','forge','veil'), heavy=w>1.15;
    const wide=is('halo','fang','forge'), open=is('forge','page','oak');
    const helmet=is('tusk','rime','ember','falcon','ash','lion');
    const bows=bowIds.includes(id), pole=poleIds.includes(id);
    const hair=portraits[id][7], cloth=pigment(cut&&id==='moon'?0x52365d:dye,.06), trim=metal(border);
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
    // Embroidery and ink follow the triangles of cloth or skin. Interpolate
    // on either side of the strip diagonal so petals follow the actual folds
    // in both meshes. These lofts use the unrotated axes of the joint.
    function stitches(p,start,n){
      return (angle,row,lift)=>{
        const u=(angle/TAU+1)*n, i=Math.floor(u), k=Math.floor(row);
        const a=start+k*n+i%n, next=start+k*n+(i+1)%n;
        const x=u-i,y=row-k, t=Math.min(x,y), h=1-Math.max(x,y), s=Math.abs(x-y);
        const at=j=>h*b.pos[3*a+j]+t*b.pos[3*(next+n)+j]+s*b.pos[3*(x>y?next:a+n)+j]-p.m.elements[12+j];
        return [at(0)+lift*sin(angle),at(1),at(2)+lift*cos(angle)];
      };
    }
    function brocade(p,c,surface){
      const tiers=detail?2:1;
      for(let j=0;j<tiers;j++)for(let i=0;i<8;i++){
        const a=TAU*(i+j*.5)/8;
        patch(p,detail?4:2,detail?6:3,false,(u,v)=>{
          const blade=sin(PI*(.09+.831*v));
          const x=(u*2-1)*blade*(j?.186:.277),y=lerp(j?.054:.12,j?.564:1,v);
          const ridge=blade*sin(PI*u),light=.51+.41*ridge+.21*v;
          const point=surface(cos(a)*x+sin(a)*y,cos(a)*y-sin(a)*x,.005+j*.004+.003*ridge);
          return [...point,c,light];
        });
      }
      patch(p,4,4,false,(u,v)=>{
        const x=u*2-1,y=v*2-1;
        return [...surface(.165*x*(1-.32*y*y),.165*y*(1-.32*x*x),.014),c,1.169-.28*(x*x+y*y)];
      });
    }
    // Shi Jin's coiled dragon. Vary brush pressure in the tangent plane,
    // keeping the whole line on the body even as its radius changes.
    function dragon(p,surface){
      const stroke=(knots,c=tattoo)=>{
        const brush=detail?flow(knots):knots;
        patch(p,detail?3:2,brush.length-1,false,(u,v,i,j)=>{
          const a=brush[Math.max(0,j-1)],d=brush[Math.min(brush.length-1,j+1)];
          const [x,y,r]=brush[j],dx=d[0]-a[0],dy=d[1]-a[1];
          const width=(u*2-1)*r/Math.max(.001,Math.hypot(dx,dy));
          return [...surface(x+width*dy,y-width*dx,.004),c,.739+.412*sin(u*PI)];
        });
      };
      stroke([[-.91,.389,.041],[-.736,.413,.136],[-.601,.503,.167],[-.466,.46,.119],
        [-.322,.259,.136],[-.075,.205,.122],[.272,.492,.146],[.599,.531,.134],
        [.766,.353,.137],[.815,.081,.116],[.721,-.191,.128],[.526,-.346,.12],
        [.163,-.353,.111],[-.267,-.164,.119],[-.515,-.172,.094],[-.687,-.371,.089],
        [-.631,-.647,.074],[-.42,-.713,.062],[-.153,-.596,.041],[-.119,-.519,.005]]);
      stroke([[-.66,.474,.039],[-.556,.742,.067],[-.641,.936,.001]]);
      stroke([[-.502,.486,.055],[-.286,.696,.05],[-.139,.781,.007]]);
      stroke([[-.832,.34,.046],[-.774,.154,.049],[-.538,.161,.007]]);
      if(detail){
        stroke([[-.46,.228,.046],[-.63,.056,.061],[-.93,.081,.006]]);
        stroke([[.339,-.297,.047],[.243,-.573,.052],[.426,-.853,.004]]);
        for(let i=0;i<10;i++){
          const a=i*.266-.98,x=.454+.324*cos(a),y=.067+.447*sin(a);
          stroke([[x,y,.04],[x+.039*cos(a),y+.097*sin(a),.033],
            [x+.161*cos(a)-.056,y+.234*sin(a),.002]]);
        }
      }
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
    // A strip cut on the bias has broad faces and a rolled edge. Keep its
    // parallel-transported cross section as it twists from knot to loose end.
    function streamer(p,c,knots,across=[1,0,0]){
      const path=detail?flow(knots):knots, n=detail?12:8;
      const first=b.pos.length/3, tangent=V(), side=V(...across), normal=V();
      path.forEach(([x,y,z,w,twist],i)=>{
        const prev=path[Math.max(i-1,0)], next=path[Math.min(i+1,path.length-1)];
        tangent.set(next[0]-prev[0],next[1]-prev[1],next[2]-prev[2]).normalize();
        normal.crossVectors(side,tangent).normalize();
        side.crossVectors(tangent,normal).normalize();
        const t=i/(path.length-1);
        for(let j=0;j<n;j++){
          const a=TAU*j/n,u=sin(a), v=cos(a);
          const fold=sin(4.8*u+2.7*t)*(.18+.06*t);
          const h=(v*.16+fold)*w,dx=cos(twist)*u*w-sin(twist)*h,dz=sin(twist)*u*w+cos(twist)*h;
          const height=i===path.length-1?w*(.23*u+.11*sin(5*u)):0;
          b.point(p,color(c),x+dx*side.x+dz*normal.x+height*tangent.x,
            y+dx*side.y+dz*normal.y+height*tangent.y,z+dx*side.z+dz*normal.z+height*tangent.z,
            .78+.32*sin(PI*t)+fold*v*1.6-.21*u*u);
        }
        if(i)b.strip(first+(i-1)*n,n);
      });
      b.close(first,n,true);b.close(first+(path.length-1)*n,n,false);
    }
    // Creases bunch above the bent elbow. Wrinkles run diagonally into the
    // inner elbow and open up along the outer arm, tapering at the shoulder.
    function insetSleeve(arm,s,r,hue,roll=null){
      const folds=[[-.268,.73,.58],[-.246,1.03,.88],[-.23,.96,.64],[-.214,1.17,1.21],
        [-.19,1.19,.82],[-.172,.942,.57],[-.148,1.11,1.16],[-.105,1.092,.78],
        [-.062,1.14,.95],[-.012,1.12,1],[.034,.96,.97],[.067,.654,.81],[.08,.27,.71]];
      const rings=armor&&!detail?folds.filter((_,i)=>![3,6,8,11].includes(i)):folds;
      const start=b.pos.length/3, count=detail?18:armor?8:10;
      loft(arm,hue,rings.map(([y,k,l],i)=>{
        const lining=id==='wolf'&&y>-.16, cap=id==='moon'?smooth((y+.077)/.143):
          is('swift','thorn')?smooth((y+.113)/.117):0;
        const width=k*r*(lining?.78:1-.158*cap)*(roll&&y<-.17?1.114:1);
        const follow=y<-.203?[arms[s].elbow,.487*smooth((-.203-y)/.07)]:undefined;
        return [y-.023*cap,width,width,0,0,mul(roll&&i<3?roll:lining?cloth:hue,l),follow];
      }),count,(x,y,z,a,j)=>{
        const t=clamp((y+.26)/.34), tuck=sin(3*a+2.4*t+.41*s);
        const ridge=sin(4*a+.53*t+.56*s), drape=.05*tuck+.045*ridge;
        const tilt=.021*cos(a+.47*s)+.008*tuck+.015*sin(2*a+j*.62);
        return [x*(1+drape),y+tilt*sin(PI*(.1+.9*t)),z*(1+drape)-.008*(1-t),
          .89+.17*tuck+.12*ridge-.22*Math.max(0,-s*x/r)];
      });
      if(id==='halo'){
        const at=stitches(arm,start,count);
        brocade(arm,0xe4a14c,(x,y,h)=>at(s*1.39+x*.667,8+y*1.68,h));
      }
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
      const breeches=[[-.378,r*.91,r,0,0,trousers,[knee,.64]],[-.328,r*1.167,.106,0,0,trousers,[knee,.221]],
        [-.309,r*1.28,.117,0,0,mul(trousers,.69),[knee,.082]],
        [-.282,r*1.376,.137],[-.239,r*1.314,.132],[-.174,r*1.26,.129],[-.016,r*1.13,.109]];
      loft(leg,trousers,breeches,detail?16:armor?8:10,
        (x,y,z,a,j)=>{
          const inset=id==='wolf'?1-.318*smooth((y+.36)/.145):1;
          const tuck=cos(4*a+.48*j+s*.51), fold=inset*(1+.064*tuck);
          return [x*fold,y+(j===0?0:.014*cos(3*a+.67*j)),z*fold,.8+.189*tuck+.088*sin(2*a+j)];
        });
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
      loft(shoeBone,shoe,[[-.09,r*1.13,.149,0,.047,soot],[-.073,r*1.16,.154,0,.049,0x6b4634],
        [-.061,r*1.154,.153,0,.049,0xaa8056],[-.05,r*1.14,.15,0,.046],[.017,r*1.01,.134,0,.039],[.071,r*.84,.081]],11,
        (x,y,z,a,k)=>[x,y-(k===4?.017*Math.max(0,cos(a)):0),z,.808+.146*cos(2*a)]);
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
      const armStart=b.pos.length/3;
      const roll=is('thorn','arrow','ember','sage','warden','shen')||id==='oak'&&s>0;
      // One continuous deltoid and one continuous forearm section. Leather, skin
      // and piping meet at a shared ring so no trim can punch through the wrist.
      if(id==='wolf')insetSleeve(arm,s,rr,0xb8aba0);
      else if(id==='moon')insetSleeve(arm,s,rr*.93,mix(cloth,0x592447,.179));
      else if(!bare||roll){
        const hue=is('rime','lion','falcon','ash','ember')?0xd4bca1:cloth;
        const lining=id==='oak'?0x982f23:is('thorn','sage')?0xd6b797:0xcbbb98;
        insetSleeve(arm,s,rr*(scholar?1.066:armor?.961:1.017),hue,roll?lining:null);
      }
      else loft(arm,skin,[[-.252,rr*.747,rr*.731,0,0,skin,[elbow,.364]],[-.189,rr*.982,rr],[-.128,rr*1.068,rr*1.047],
        [-.061,rr*1.128,rr*1.116],[-.009,rr*1.087,rr*1.072],[.052,rr*.858,rr*.861],
        [.077,rr*.513,rr*.507],[.082,rr*.231,rr*.214]],detail?16:10,
        (x,y,z,a,k)=>[x*(1+.049*sin(2*a+.361*k)),y,z+.008*sin(PI*(k/7)),
          .87+.092*cos(a-s*.517)-.097*cos(3*a+k*.42)]);
      const bareElbow=bare||is('sage','moon'), elbowHue=bareElbow?skin:id==='wolf'?0x9e9186:cloth;
      egg(elbow,elbowHue,0,0,0,rr*.81,rr*.833,rr*.819,detail?12:8,5);
      const sleeve=scholar||id==='fang';
      const cuff=id==='moon'?0x583766:id==='rime'||id==='lion'?steel:is('thorn','oak','forge','veil','page','ember','arrow')?metal(0x543730):shoe;
      if(sleeve){
        const drop=id==='solar'?.122:id==='frost'?.117:.106;
        loft(elbow,cloth,[[-.231,.037,.038,0,0,skin,[palm,.33]],[-.181,.054,.054,0,0,mul(skin,.72)],
          [-.159,.117,.11,0,0,mul(under,.49)],[-.173,.128,.129,0,0,under],[-.163,.131,.131,0,0,mul(IVORY,.83)],
          [-.149,.132,.136,0,0,binding],[-.123,.137,.135,0,0,under],[-.11,.133,.128],[-.071,.13,.125],
          [-.05,rr*1.049,rr*1.043,0,0,mul(cloth,.59)],[-.022,rr*1.099,rr*1.048]],detail?22:12,
          (x,y,z,a,k)=>{
            const h=smooth((k-1)/2)*(1-smooth((k-5)/5)), hang=Math.max(0,-cos(a))*h;
            const fold=cos(a*4+k*.31);
            return [x*(1+.056*fold),y+h*(.013*fold+s*x*.097)-hang*.028,
              z-hang*drop,.831+.163*fold-.294*hang];
          });
      }else if(cut&&id==='moon'&&s<0){
        // Yan Qing wears one vambrace. Ink follows the skin of the opposite
        // forearm and clears the moving wrist instead of crossing its seam.
        const first=b.pos.length/3,segments=detail?24:12;
        loft(elbow,skin,[[-.232,.039,.04,0,0,skin,[palm,.38]],[-.204,.045,.046],
          [-.171,.049,.051],[-.14,.055,.058],[-.106,.066,.069],[-.069,.074,.075],
          [-.039,.074,.072],[-.025,.072,.073,0,0,0xad9584],[-.012,.084,.085,0,0,0xe8d1b4],
          [.016,.08,.082,0,0,0xb69a87]],segments);
        const at=stitches(elbow,first,segments);
        brocade(elbow,0x205160,(x,y,h)=>at(-1.003+x*.961,4.04+1.79*y,h*.43));
        for(const sign of sides)plume(elbow,0x193b45,[0,.27,.56,.84,1].map(t=>[
          ...at(-1.03+sign*(.45+.68*sin(4*t)),3.59-2.16*t,.002),.0045-.0038*t]),5);
      }else if(id==='sage'){
        loft(elbow,skin,[[-.236,.042,.043,0,0,skin,[palm,.49]],[-.205,.049,.048,0,0,skin,[palm,.171]],
          [-.147,.065,.066],[-.083,.081,.082],[-.037,.079,.079],[0,.066,.068]],detail?16:10);
      }else{
        const lip=id==='moon'?-.092:-.045;
        const handOff=[[-.229,.034,.039,0,0,skin,[palm,.48]],[-.206,.045,.045,0,0,skin,[palm,.21]],
          [-.188,.052,.054,0,0,mul(skin,.7)],[-.184,.063,.065,0,0,mul(shoe,.692)],
          [-.179,.071,.071,0,0,binding],[-.168,.074,.074,0,0,binding],[-.165,.073,.073,0,0,mul(cuff,.653)]];
        loft(elbow,cuff,[...handOff,
          [lip-.032,rr*1.073,rr*1.068],[lip-.026,rr*1.09,rr*1.091,0,0,binding],
          [lip-.008,rr*1.088,rr*1.089,0,0,binding],[lip,rr*.894,rr*.902,0,0,elbowHue],
          [lip+.008,rr*.866,rr*.872,0,0,elbowHue],[-.002,rr*.765,rr*.772,0,0,elbowHue]],detail?16:armor?8:10);
      }
      if(armor||id==='shen'){
        // Each pauldron has a lifted armpit and a long outer skirt. The studs
        // and chased plates use the same cut line instead of a level cylinder.
        const pad=frame(arm,0,0,0,0,0,-s*.117);
        const R=heavy?.149:id==='shen'?.12:.128;
        const shoulderCut=(a,i)=>{
          const outside=s*sin(a);
          return -.032*outside+.055*smooth(-outside)+(.011+.004*i)*cos(a*2)+.008*sin(a*3)*s;
        };
        for(let i=0;i<3;i++){
          const y=-.136+i*.064, r=R*(.91+i*.061);
          const padHue=is('knight','falcon')?mix(brass,gold,.5):id==='ember'?0x722d22:scale;
          loft(pad,padHue,[[y,r*.958,r*.96,0,0,mul(binding,.49)],[y+.012,r*1.02,r*1.02,0,0,binding],
            [y+.024,r,r],[y+.056,r*.931,r*.93,0,0,mul(padHue,.713)],
            [y+(i===2?.096:.093),r*(i===2?.512:.814),r*(i===2?.558:.816)]],detail?16:9,
            (x,h,z,a,k)=>[x,h+shoulderCut(a,i)*(i===2?(1-.24*k):1-.103*k),z,
              .851+.076*cos(6*a)+.079*sin(a)*s]);
          if(detail)for(let j=-2;j<=2;j++){
            const a=s*(PI*.5+j*.5), q=frame(pad,sin(a)*r,y+.021+shoulderCut(a,i)*.829,cos(a)*r,0,a);
            if(i<2)plate(q,padHue,[[-r*.229,.039],[r*.229,.039],[r*.206,-.019],[0,-.036],[-r*.206,-.019]],0,.006,.004);
            gem(q,binding,0,0,.012,.009);
          }
        }
        const seal=frame(pad,R*.981*s,-.018,.013,-.236,s*1.416,-.05*s);
        if(detail&&is('knight','tusk','lion','ash','arrow')){
          faceplate(seal,.083,is('tusk','arrow')?brass:gold);
        }else{
          lozenge(seal,trim,0,0,.005,.056,.059,.014);
          if(detail)scroll(seal,bronze,0,0,.033,.041,s);
        }
      }
      if(is('forge','thorn','swift')){
        const shawl=id==='swift'?0x302439:id==='thorn'?0x49353a:cloth;
        const torn=id!=='swift', fall=id==='forge'?-.086:torn?-.132:-.057;
        loft(arm,shawl,[[fall,rr*1.25,rr*1.247,0,0,torn?mul(IVORY,.497):mul(shawl,.47)],
          [fall+.016,rr*1.356,rr*1.331],[fall+.048,rr*1.263,rr*1.254],
          [.038,rr*1.079,rr*1.074],[.079,rr*.831,rr*.77],[.088,rr*.36,rr*.41]],detail?24:14,
          (x,y,z,a,j)=>{
            const raise=(1-j/5), edge=torn?.023*cos(7*a)-.02*s*sin(a):-.058*sin(a)*s;
            const tooth=.714+.205*cos(5*a-.77*j)+.088*sin(a*3);
            return [x*(.923+.104*tooth),y+edge*raise*raise,z*(.94+.097*tooth),tooth];
          });
      }
      if(detail&&!sleeve&&id!=='sage'&&!(cut&&id==='moon'&&s<0)){
        const high=id==='moon';
        const radius=high?.09:.074+.021*bulk;
        const boss=frame(elbow,s*.48*radius,high?-.143:-.117,radius*.817,.18,s*.489,-s*.036);
        if(high)rosette(boss,brass,.022,5);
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
        const at=stitches(arm,armStart,detail?16:10);
        if(id==='oak')brocade(arm,tattoo,(x,y,h)=>at(s*1.082+x*.846,3.07+y*1.749,h*.39));
        else dragon(arm,(x,y,h)=>at(s*1.054+x*1.391,2.916+y*2.331,h));
      }
    }
    const main=arms[-1].palm,off=arms[1].palm,handEnd=b.pos.length;
    // Bone-local sockets for deterministic weapon trails and missile origins.
    // They only describe the existing mesh. They never move an attack target.
    function edge(p,tip,guard=V(0,.079,0)){
      (b.edges??=[]).push({index:p.bone,guard,tip});
    }
    // Interlocking robe fronts. The raised bound edge crosses the chest and
    // disappears behind the sash. Skirts have independent, weighted folds.
    const torsoStart=b.pos.length/3;
    // Carry the lower end of the diagonal bindings into the same hip bend
    // as the two lower sections of the torso underneath.
    function tuckAtBelt(first){
      for(let i=first;i<b.pos.length/3;i++){
        const y=b.pos[3*i+1]-body.m.elements[13];
        const t=y<.094?lerp(.88,.27,clamp((y-.006)/.088)):.27*clamp((.212-y)/.118);
        b.joints[4*i+1]=hips.bone;
        b.weights[4*i]=1-t;b.weights[4*i+1]=t;
      }
    }
    if(!bare&&!armor&&id!=='wolf'){
      const folds=[[-.131,girth,.13,0,0,under,[hips,.95]],[.006,girth,.126,0,0,mul(cloth,.61),[hips,.88]],
        [.041,girth*1.14,.148,0,0,mul(cloth,1.05),[hips,.58]],[.068,girth*1.133,.145,0,0,mul(cloth,.88),[hips,.36]],
        [.081,girth*1.031,.128,0,0,mul(cloth,.56),[hips,.31]],[.116,girth*1.116,depth],
        [.187,chest*.963,depth],[.279,chest*1.04,depth],[.349,chest*.78,depth*.85],[.386,.089,.088]];
      const start=b.pos.length/3,n=detail?26:16;
      loft(body,cloth,folds,n,(x,y,z,a,i)=>{
        const nearBelt=i>1&&i<6, crease=cos(5*a-.33*i)+.56*cos(8*a+.39*i);
        const gather=.038*crease*(nearBelt?1:.64);
        return [x*(1+gather),y+(nearBelt?.012:.007)*sin(2*a+.54*i),z*(1+gather),.866+.133*crease];
      });
      if(id==='halo'){
        const at=stitches(body,start,n);
        for(const a of [0,PI])brocade(body,0xe4a14c,(x,y,h)=>at(a+.512*x,6.1+1.12*y,h));
      }
    }else loft(body,bare&&id!=='veil'?skin:cloth,[[-.131,girth,.13,0,0,under,[hips,.95]],[.006,girth,.126,0,0,cloth,[hips,.88]],
      [.094,girth*1.046,depth*.86,0,0,undefined,[hips,.27]],[.212,chest,depth],[.294,chest*1.04,depth],
      [.349,chest*.78,depth*.85],[.386,.089,.088]],16);
    throat(body,head,skin,w,detail);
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
      const cut=frayed?.035*cos(12*a):id==='moon'?.079*sin(a+.461):.017*cos(5*a);
      const y=.013-t*(len+.013)+t*(cut+len*(gown?.044:frayed?.18:.204)*lift);
      const flare=gown?.126:long?.097:.093;
      const rz=lerp(id==='wolf'?.154:.131,.23,t)+.025*sin(t*PI)+flare*t*front+.032*front*sin(t*PI);
      const rx=lerp(girth+(id==='wolf'?.025:0),skirt,t)+.051*sin(t*PI)+.018*t*front;
      const tuck=sin(2*a+1.27*t)*.682+cos(5*a-.71*t)*.318;
      const pull=cos(pleats*a+.45*t+.87*tuck);
      const crease=.84+.209*pull+.11*tuck-.136*cos(pleats*2*a+.9*t+1.74*tuck);
      const gather=1+(.04+.078*t)*(pull+.27*tuck)*(armor?.537:1);
      const flap=(armor?.012:gown?.019:.027)*t*tuck;
      return [((rx-.016*t)*gather+offset)*sin(a),y+flap,
        (rz*gather+offset)*cos(a)-.039*t,.742*crease+.227*t];
    }
    const gathers=detail?[1,.962,.951,.932,.879,.859,.677,.482,.264,0]:[1,.94,.879,.801,.453,0];
    const borderPaint=detail?[mul(inside,.77),inside,mul(band,.58),band,band,cloth]:[inside,band,band,cloth];
    loft(hem,cloth,gathers.map((t,k)=>[-t,1,1,0,0,borderPaint[k]||cloth,t===0?[hips,.9]:undefined]),detail?48:24,
      (x,y,z,a,j)=>drape(a,gathers[j],j===0?-.016:0));
    if(id==='halo'){
      const at=stitches(hem,robeStart,detail?48:24);
      for(const a of [-.715,.715,PI-.997,PI,PI+.997]){
        brocade(hem,0xe4a14c,(x,y,h)=>at(a+.291*x,detail?5.91+.82*y:3.32+.432*y,h));
      }
    }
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
      if(id==='halo'){
        path.length=1;
        path.push([s*.077,.337,depth-.021,.043,.021],[s*.021,.319,depth-.01,.041,.014]);
      }
      if(is('moon','ember','ash','falcon','lion'))continue; // The folded collar covers the facings.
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
      const knot=frame(hips,id==='moon'?-.077:0,.039,gown?.213:.199);
      const sash=id==='solar'?under:silk;
      const sy=id==='sage'||id==='fang'?.64:id==='solar'?1.4:1;
      const thick=id==='moon'?1:heavy?1.38:1.21;
      loft(knot,sash,[[-.043,.032,.024,0,.019],[-.023,.05,.036,0,.019],
        [.014,.048,.042,0,.019],[.036,.032,.027,0,.019]],detail?14:8,
        (x,y,z,a)=>[x*thick,y+x*.209,z,.82+.23*cos(4*a)]);
      for(const s of sides){
        const l=(s<0?.361:.262)*sy, k=thick, lift=gown?.144:.119;
        const fold=frame(knot,s*.026,-.021,.031,0,0,s*.183);
        streamer(fold,sash,[[0,.029,.021,.025*k,.037],[s*.016*k,-l*.201,.053,.041*k,.092],
          [s*.011*k,-l*.412,.089,.043*k,.326*s],[s*.006,-l*.68,.107,.044*k,.138*s],
          [-s*.007,-l,lift,.047*k,-.21*s]]);
        if(id==='moon'){
          if(s<0)plume(hips,mul(sash,.918),[[-.064,.043,.194,.017],[-.129,-.022,.169,.021],
            [-.208,-.036,.097,.022],[-.216,-.019,.048,.016],[-.179,.064,.012,.014]],detail?9:5);
        }else cord(knot,mul(sash,1.032),.019,[[0,0,0],[s*girth*.673,.029,-.035],[s*girth,.044,-.101]],5);
        if(detail)cord(knot,mul(sash,1.42),.007,
          [[s*.03*k,.035,.025],[s*.009*k,.02,.059],[-s*.009*k,-.028,.054]],4);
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
        if(id==='lion')emblem.m.scale(V(.791,.791,.84));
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
      // The bib follows the skirt gathering at the waist. Below the knot the
      // cut widens, hangs over the raised centre fold, then turns back under.
      function apron(x,v,h=0){
        const a=x*(.831-.193*v), turn=smooth((v-.921)/.079);
        const t=v*(.992-.054*x*x);
        const [px,y,z]=drape(a,t,.029+.014*sin(v*PI)+h);
        const fold=cos(a*8.2+v*.76);
        return [px,y-.059*v*v*(1-.59*x*x)+.016*x*v,z+.009*fold-.021*turn];
      }
      patch(hem,detail?20:10,detail?14:7,true,(u,v)=>{
        const x=u*2-1;
        return [...apron(x,v),under,.812+.173*cos(x*6+v*.63)-.31*(1-v)**4];
      });
      const gilt=id==='sage'?0xdda46d:0xe3b278;
      for(const s of sides){
        const path=Array.from({length:13},(_,i)=>i<7?apron(.902*s,.939*i/6,.004):
          apron(.902*s*(12-i)/6,.939,.004));
        cord(hem,gilt,.007,path,4);
        if(detail){
          const border=[[.459,.86],[.776,.86],[.776,.755],[.563,.755],[.563,.82],[.68,.82]];
          cord(hem,gilt,.004,border.map(([u,v])=>apron(s*u,v,.005)),4);
        }
      }
      const bias=id==='sage'?.201:0;
      brocade(hem,gilt,(x,y,h)=>apron(bias+x*.39,.634-y*.214,h));
      if(detail){
        for(const d of sides){
          const leaf=[[-.021,.815,.006],[.16,.832,.021],[.237,.815,.023],[.391,.747,.002]];
          plume(hem,gilt,leaf.map(([u,v,r])=>[...apron(u*d,v,.01),r,.005]),6);
        }
      }
    }
    const waist=hasKnot?silk:shoe;
    loft(hips,waist,[[.008,girth+.036,.169,0,0,shoe],[.026,girth+.043,.178],[.063,girth+.047,.181],[.101,girth+.038,.168,0,0,hasKnot?mul(waist,.72):binding]],detail?22:14);
    if(detail&&hasKnot)for(const d of sides){
      const y=d===1?.057:.031;
      loft(hips,mul(waist,d===1?1.035:.761),[[y,girth+.044,.178],[y+.014,girth+.049,.185],[y+.032,girth+.045,.173]],20,
        (x,h,z,a)=>[x,h+sin(a*2)*d*.019,z]);
    }
    const buckle=frame(hips,0,.057,cut&&id==='wolf'?.219:armor?.197:.181);
    if(!hasKnot||id==='moon'||id==='page'){
      panel(buckle,binding,.076,.049);
      panel(buckle,shoe,.058,.036,.014);
      if(cut&&id==='wolf')faceplate(frame(buckle,0,0,.021),.071,metal(0xb2884c));
      else if(detail&&is('tusk','lion','ash','knight','falcon','page'))faceplate(frame(buckle,0,0,.021),.086,gold);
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
      loft(back,sash,[[-.037,.031,.023],[-.014,.052,.043],[.014,.051,.043],[.031,.036,.026]],8);
      for(const s of sides){
        const length=id==='moon'?.351:len*.659, bias=id==='moon'?1:.32;
        streamer(back,sash,[[0,0,.025,.029,-.179],[s*.065,-.032,.044,.041,-.61*s],
          [.021*bias+s*.042,-length*.304,.063,.042,.23],[.042*bias+s*.055,-length*.68,.117,.051,-.195*s],
          [.063*bias+s*.049,-length-.043*s,.136,.047,.257*s]]);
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
    portrait(head,id,skin,trim,beard,detail,cut);
    // Natural hairlines, topknots and wrapped scarves. No hair under the monk's beads.
    if(id!=='oak'){
      coiffure(head,locks,id,fw,detail);
      if(cut&&detail){
        // Wisps cross the hairline rather than tracing a solid helmet edge.
        // The shooting eye stays unobstructed on the crossbow side.
        for(const s of sides){
          const wind=id==='wolf'?.022:.012;
          for(let i=0;i<4;i++){
            const u=i/3,h=.014*sin(3.8*i+s);
            const path=[[s*.042,.102,.16,.009],[s*(.079+.021*u),.078+h,.176-.013*u,.007],
              [s*(.114+.024*u),.056+h,.152-.024*u,.0057],
              [s*(.131+.035*u),.014+h,.12-.023*u,.004],
              [s*(.123+.058*u)+wind,-.042+.045*u,.119-.026*u,.0006]];
            plume(head,mul(hair,1.14+.44*i),flow(path),5);
          }
          for(let i=0;i<3;i++){
            const x=s*(.144+.014*i),t=.047*sin(i*2.03+s*.68);
            plume(head,mul(hair,1.24+i*.36),flow([[x,.056,.075,.012],[x+s*.023,.002,.091,.009],
              [x+s*.011+wind,-.052+t*.4,.099,.0056],[x+wind,-.096+t,.118,.0034],
              [x+wind*1.84,-.128+t,.112,.0006]]),5);
          }
        }
      }
      if(is('sage','fang','thorn','frost','shen','forge','knight','page','arrow','veil')){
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
        if(!is('thorn','moon'))for(const s of sides){
          const long=id==='page', gap=s<0?.91:1.05;
          streamer(locks,fabric,[[0,.052,-.033,.028,-.347*s],[.082*s,.049,-.103,.037,-.626*s],
            [.147*s,-.033,-.174,.042,.448*s],[.196*s,-.105,-.257,.034,.802*s],
            [s*(long?.295:.21),(long?-.257:-.154)*gap,-.328,.026,.122*s],
            [s*(long?.384:.247),(long?-.329:-.173)*gap,-.363,.009,-.356*s]]);
        }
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
            const curve=[[0,0,0,.028,.164],[.087,.022*s,-.048,.047,.418*s],
              [.173,.034*s-.022,-.087,.05,.214*s],[.263,.058*s-.074,-.117,.049,-.57*s],
              [.326-.024*s,.081*s-.18,-.164,.045,-.326*s],[.372+.021*s,.076*s-.224,-.224,.032,.275*s]];
            streamer(tail,s>0?0x805675:0x5e415f,curve,[0,1,0]);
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
        const silver=id==='rime', phoenix=id==='ash', lionMask=id==='tusk', copper=id==='ember';
        const shell=metal(silver?0x8294ab:lionMask?0x303344:copper?0x895133:0x433339);
        const edge=metal(silver?0xd3dce5:lionMask?0xb39776:copper?0xd79a52:0xeeb852);
        const shadow=metal(silver?0x394558:lionMask?0x181921:0x48251c);
        const accent=metal(silver?0xbe8651:lionMask?0x95693f:copper?0xb86934:0xd59032);
        const span=fw+.036,band=metal(silver?0x687689:lionMask?0x555164:copper?0x763d2c:0x98561f);
        function makeCap(){
          // Sweep the frontal rim up above the brow, then drop into the
          // side guards. Each ring has a separately rolled lip and lining.
          const profile=[[.014,.861,.163,1,shadow],[.002,copper?1.104:.987,copper?.209:.187,1,shadow],
            [.01,copper?1.144:1.04,copper?.217:.201,1,edge],[.023,copper?1.102:1.023,copper?.208:.201,1,edge],
            [.031,1.003,.191,.963,shadow],[.047,1.001,.192,.915,band],
            [.071,.993,.189,.837,band],[.075,1.017,.195,.824,edge],
            [.083,1.004,.193,.802,shadow],[.12,.974,.185,.61,shell],
            [.164,.873,.169,.323,shell],[.203,.69,.129,.071,shell],
            [.225,.436,.088,0,band],[.238,.292,.057,0,phoenix?shell:edge]];
          const count=detail?48:20, start=b.pos.length/3;
          const rings=detail?profile:profile.filter((_,i)=>[0,1,2,4,6,7,9,10,11,13].includes(i));
          const arch=a=>{
            if(copper)return .086*smooth((cos(a)-.195)/.577)-.039*smooth(-cos(a));
            const u=Math.abs(sin(a)), bridge=.016*Math.exp(-(u*u)/.015);
            const arc=.067+.021*Math.exp(-((u-.469)**2)/.098)-bridge;
            return arc*smooth((cos(a)-.169)/.56)-.026*smooth(-cos(a));
          };
          loft(head,shell,rings.map(([y,r,d,,c])=>[y,r*span,d,0,0,c]),count,(x,y,z,a,k)=>{
            const rise=rings[k][3], wave=cos(8*a), flute=(1-rise)*(.0049*wave+.002);
            return [x+flute*sin(a),y+arch(a)*rise,z+flute*cos(a)-.031*smooth(-cos(a)),
              .872+.163*wave+.087*cos(16*a)];
          });
          if(detail){
            const at=stitches(head,start,count);
            for(let i=0;i<8;i++){
              const a=i*PI/4;
              const weld=[8,9,10,11,12].map((k,j)=>{
                const p=at(a,k,.003);
                p[1]+=.0012*j;
                return [...p,.0068-.0009*j];
              });
              plume(head,edge,weld,5);
              for(let j=0;j<3;j++){
                const p=at(a+(j+.5)*PI/12,5.36,.004);
                gem(head,edge,...p,.0066);
              }
            }
            if(!lionMask)for(const s of sides){
              const curl=[[.201,9.3],[.393,10.52],[.619,10.29],[.791,9.1],[.667,8.61],
                [.524,9.03],[.52,9.693],[.618,9.541]];
              plume(head,edge,curl.map(([a,k],i)=>[...at(s*a,k,.004),i===7?.002:.007]),5);
            }
          }
          return {rings,arch};
        }
        const {rings,arch}=makeCap();
        function cheek(s){
          // A tapered cheek plate carries three successive vanes. Keep the
          // forward corners close to the ear and sweep the free tips back.
          if(lionMask||copper){
            const flap=frame(head,s*(fw+.009),-.003,.011,0,s*1.446,-s*.069);
            const outline=copper?[[-.077,.051],[.101,.043],[.06,-.049],[.117,-.129],
              [.031,-.151],[-.059,-.119],[-.062,-.047]]:
              [[-.089,.039],[.064,.059],[.131,.028],[.159,-.126],[.044,-.114],[-.068,-.156],[-.091,-.063]];
            const cut=k=>outline.map(([x,y])=>[s*x*k,y*k]);
            plate(flap,shadow,cut(1),0,.014,.004);
            plate(flap,edge,cut(.931),.014,.008,.002);
            plate(flap,copper?shell:band,cut(.819),.022,.007,.002);
            if(lionMask){
              const ear=[[s*.116,.084,.037,.004], [s*.108,.029,.044,.031],
                [s*.062,-.007,.041,.034],[s*.009,-.014,.044,.019]];
              plume(flap,edge,detail?flow(ear):ear,detail?9:5);
              if(detail)scroll(flap,accent,-s*.016,-.076,.041,.059,s);
            }else if(detail){
              scroll(flap,edge,-s*.003,-.082,.036,.04,s);
              for(const u of sides)gem(flap,edge,s*(.027+.052*u),-.115,.032,.009);
            }
            gem(flap,edge,-s*.018,-.009,.043,.027);
            return;
          }
          const guard=frame(head,s*(fw+.012),-.003,.011,0,s*(phoenix?1.207:1.405),-s*.072);
          const cut=[[-.078,.051],[-.021,.068],[.097,.028],[.108,-.041],
            [.064,-.087],[-.012,-.113],[-.064,-.073]];
          const blade=k=>cut.map(([x,y])=>[s*x*k,y*k*(phoenix?.77:1)]);
          plate(guard,shadow,blade(1.026),0,.011,.003);
          plate(guard,edge,blade(.934),.009,.011,.002);
          if(detail)plate(guard,band,blade(.803),.017,.008,.003);
          for(let i=0;i<3;i++){
            const leaf=phoenix?[[-s*.049,-.041,.036,.014,.009],[-s*.021,.012-.018*i,.07,.027,.017],
              [s*.049,.036-i*.034,.093,.033,.016],[s*.103,.112-i*.046,.11,.024,.012],
              [s*(.098+.046*i),.218-.066*i,.091+.021*i,.001,.001]]:
              [[-s*.056,-.053,.034,.016,.009],[-s*.013,-.019-i*.016,.047,.026,.009],
              [s*.047,.018-i*.028,.044,.023,.011],[s*.094,.048-i*.037,.051,.018,.009],
              [s*(.132-i*.01),.119-i*.054,.051,.001,.001]];
            plume(guard,i===0?edge:mul(edge,.97-.141*i),detail?flow(leaf):leaf,detail?8:5,[0,1,0]);
            if(phoenix&&detail)plume(guard,accent,flow(leaf.map(([x,y,z],k)=>[x,y-(k===4?0:.008),z+(k===4?0:.015),k===4?.001:.006])),5);
          }
          if(phoenix){
            egg(guard,accent,-s*.031,-.024,.061,.053,.054,.022,detail?14:7,detail?7:3);
            if(detail){
              hoop(guard,edge,-s*.031,-.024,.077,.049,.05,.008);
              scroll(guard,shadow,-s*.029,-.021,.081,.034,s);
            }
          }else if(detail)scroll(guard,shadow,-s*.024,-.034,.057,.035,s);
          gem(guard,edge,-s*.037,-.033,phoenix?.084:.057,.021);
        }
        for(const s of sides)cheek(s);
        if(lionMask){
          // Huyan Zhuo's flared nape plates sit below the iron skull.
          const n=detail?32:14;
          function nape(u,t){
            const a=1.311+u*(TAU-2.622), flare=smooth(t);
            return [sin(a)*(span+.043*flare),.052-.19*t+.017*cos(a*4)*t,
              cos(a)*(.209+.04*flare)];
          }
          patch(head,n,detail?12:6,true,(u,v)=>{
            const p=nape(u,v);
            return [...p,v>.91||v>.341&&v<.522?edge:shell,.713+.162*cos(6*PI*u)];
          });
          if(detail)for(let k=0;k<=8;k++){
            const u=k/8;
            plume(head,band,[0,.31,.67,1].map(t=>[...nape(u,t),.006]),4);
            gem(head,accent,...nape(u,.878),.008);
          }
        }
        function browPlate(){
          // Raised central brow inlay. Its upper end leans back into the
          // cap so the setting does not hang over the bridge of the nose.
          const badge=frame(head,0,copper?.141:.137,.193), inlay=b.pos.length;
          const crest=lionMask?[[0,.078],[.071,.074],[.104,.018],[.076,-.028],[0,-.071],[-.076,-.028],[-.104,.018],[-.071,.074]]:
            id==='falcon'?[[0,.075],[.063,.021],[.047,-.032],[0,-.064],[-.047,-.032],[-.063,.021]]:
            copper?[[0,.052],[.041,.032],[.053,0],[.044,-.028],[0,-.046],[-.044,-.028],[-.053,0],[-.041,.032]]:
            [[0,.079],[.047,.037],[.066,-.004],[.036,-.028],[0,-.064],[-.036,-.028],[-.066,-.004],[-.047,.037]];
          plate(badge,shadow,crest,0,.007,.001);
          plate(badge,lionMask?band:edge,crest.map(([x,y])=>[x*.88,y*.886]),.008,.007,.002);
          if(lionMask){
            // Raised lion mask with swept eyebrows, a broad nose and tusks.
            for(const s of sides){
              const brow=[[s*.004,.013,.042,.011],[s*.047,.041,.036,.019],
                [s*.078,.035,.029,.018],[s*.112,.061,.021,.002]];
              plume(badge,edge,detail?flow(brow):brow,detail?9:5);
              lozenge(badge,shadow,s*.049,.007,.031,.037,.016,.007);
              if(detail){
                const ear=[[s*.039,.045],[s*.074,.069],[s*.099,.064],[s*.082,.035]];
                plate(badge,band,ear,.015,.012,.006);
                gem(badge,gold,s*.048,.009,.044,.012);
                egg(badge,edge,s*.023,-.024,.044,.029,.021,.017,9,5);
                plume(badge,accent,[[s*.044,-.021,.043,.012],[s*.072,-.014,.036,.013],
                  [s*.106,.012,.01,.002]],6);
              }
              rod(badge,IVORY,[s*.043,-.021,.046],[s*.033,-.059,.033],.011,.002,detail?8:4);
            }
            plate(badge,accent,[[-.04,.007],[0,.026],[.04,.007],[0,-.028]],.042,.014,.011);
            if(detail){
              lozenge(badge,shadow,0,-.009,.068,.024,.016,.004);
              lozenge(badge,accent,0,.047,.034,.021,.034,.008);
              cord(badge,shadow,.005,[[-.04,-.034,.054],[0,-.021,.069],[.04,-.034,.054]],4);
            }
          }else if(copper){
            if(detail){
              hoop(badge,band,0,0,.019,.04,.039,.007,16);
              scroll(badge,shadow,0,.002,.024,.033,1);
            }
            gem(badge,accent,0,0,.022,.021);
          }else if(id==='falcon'){
            const emblem=metal(0x693e25);
            lozenge(badge,emblem,0,.001,.018,.014,.047,.004);
            for(const s of sides){
              const branch=[[0,-.024,.021,.004],[s*.026,-.001,.022,.009],[s*.033,.024,.019,.002]];
              plume(badge,emblem,branch,5);
            }
          }else if(phoenix){
            if(detail)hoop(badge,accent,0,.001,.026,.037,.044,.008,18);
            egg(badge,metal(0x86171a),0,0,.025,.03,.036,.017,detail?14:8,detail?6:3);
            gem(badge,0xe2402d,0,.004,.036,.012);
          }else lozenge(badge,accent,0,.005,.018,.031,.046,.006);
          if(detail&&(silver||phoenix)){
            for(const s of sides)plume(badge,accent,[[s*.003,-.036,.014,.005],
              [s*.034,-.016,.019,.012],[s*.045,.013,.017,.004]],6);
            if(!phoenix)lozenge(badge,IVORY,0,.007,.031,.011,.023,.003);
          }
          for(let j=inlay;j<b.pos.length;j+=3){
            const x=b.pos[j]-head.m.elements[12],y=b.pos[j+1]-head.m.elements[13];
            let h=.047,z=.184;
            for(let k=2;k<rings.length;k++){
              const [top,r,d,rise]=rings[k], a=Math.asin(clamp(Math.abs(x)/(span*r)));
              const next=top+arch(a)*rise, depth=d*cos(a);
              if(next>=y){
                b.pos[j+2]+=lerp(z,depth,clamp((y-h)/(next-h)))-.193;
                break;
              }
              h=next;z=depth;
            }
          }
        }
        browPlate();
        if(!silver&&!phoenix){
          loft(head,accent,[[.211,.063,.063],[.229,.076,.074,0,0,shadow],
            [.243,.064,.061,0,0,edge],[.251,.048,.047],[.268,.053,.054,0,0,band]],detail?18:8);
        }else{
          if(silver)loft(head,accent,[[.216,.073,.071],[.238,.071,.068],[.243,.051,.052,0,0,shadow],
            [.256,.062,.061,0,0,edge],[.263,.051,.053,0,0,shadow],
            [.268,.046,.046,0,0,RED],[.294,.041,.041,0,0,0x8b1f22]],detail?18:9);
          for(const s of sides){
            if(phoenix){
              const socket=frame(head,s*.081,.203,.034,-.391,0,-s*.43);
              loft(socket,accent,[[-.022,.048,.047],[.013,.051,.05],[.021,.043,.044,0,0,shadow],
                [.028,.038,.037,0,0,0x76191c],[.067,.033,.032,0,0,RED],
                [.077,.034,.033,0,0,0x9c171d]],detail?16:7);
              if(detail)for(const y of [.037,.054])ring(socket,0x801818,y,.037,.003,12);
            }
            const root=frame(locks,0,-.047,.133),path=[],n=detail?40:phoenix?20:14,first=b.pos.length/3;
            for(let i=0;i<=n;i++){
              const t=i/n, puff=sin(t*PI),sweep=sin(1.535*PI*t+.23*s);
              if(phoenix){
                const width=(.024+.013*puff)*(1-t**4)+.0017;
                const hue=mix(0x381c1d,0xe2ad6c,.477+.476*cos(10*PI*t-.31*s));
                path.push([s*(.101+.307*t+.118*puff),.245+.376*sin(PI*t)-.24*t,
                  .018-.734*t+.028*sweep*puff,width,.004+.005*puff,hue]);
                continue;
              }
              const width=(.003+.021*sin(PI*(.164+.816*t)))*(1-t**7)+.001;
              const hue=mix(0x554c61,0xe8e0dc,.627+.239*cos(17.8*t+.39*s));
              path.push([s*(.012+.341*t+.063*puff),.274+.197*sin(PI*.955*t)-.017*t,
                -.017-.349*t+.033*sweep*puff,width,.0044,hue]);
            }
            plume(root,edge,path,detail?8:6,[1,-.6*s,0]);
            if(detail){
              if(phoenix)for(let j=0;j<=n;j++)for(let k=0;k<8;k++){
                const t=j/n, q=sin(TAU*k/8),stripe=cos(14*PI*t-.41*s-1.71*Math.abs(q));
                const hue=mix(0x4b2420,0xf1bb77,smooth((stripe+.134)*1.093));
                const i=3*(first+8*j+k);
                b.rgb[i]=hue.r;b.rgb[i+1]=hue.g;b.rgb[i+2]=hue.b;
              }
              const rachis=path.map(([x,y,z],i)=>[x,y+.004*sin(PI*i/n),z+.004,.0042*(1-i/n)+.001]);
              plume(root,phoenix?0x8a5932:0xfff4d6,rachis,4);
              for(const side of [2,6])for(let i=2;i<=34;i+=2){
                const bar=(k,t,r)=>{
                  const q=(first+8*k+side)*3;
                  return [...path[k].slice(0,3).map((v,j)=>lerp(v,b.pos[q+j]-root.m.elements[12+j],t)),r];
                };
                const speck=.238*cos(.92*i+s);
                plume(root,mul(phoenix?path[i+2][5]:0xe8dfd8,.763+speck),
                  [bar(i,.36,.003),bar(i+2,.781,.0058),bar(i+4,(phoenix?1.162:1.327)+.61*speck,.00065)],4);
              }
            }
            // The red socket stays on the head. The loose plume bends with
            // the hair joint, without detaching when the bow is drawn.
            for(let i=first;i<b.pos.length/3;i++){
              const flex=smooth((Math.abs(b.pos[3*i])-(phoenix?.143:.04))/.208);
              b.joints[4*i+1]=head.bone;
              b.weights[4*i]=flex;b.weights[4*i+1]=1-flex;
            }
          }
        }
      }
      if(id==='lion'){
        egg(head,hair,0,.192,-.047,.113,.083,.103);
        rod(head,gold,[0,.156,-.013],[0,.241,-.013],.129,.089,10);
        lozenge(head,trim,0,.206,.116,.093,.108);
        lozenge(head,metal(0x2bada4),0,.206,.148,.066,.078);
        const count=detail?9:5;
        for(let i=0;i<count;i++){
          const u=2*i/(count-1)-1,flank=Math.abs(u),lift=.027*sin(i*3.84);
          const rise=-.054, trail=-.135;
          const path=[[.016*u,.191+rise,.133,.024,.022],[u*.038,.271+rise,.111,.038,.032],
            [u*.068,.292+rise-.039*flank,.02,.042,.035],
            [u*.088,.265+rise-.031*flank,-.098+trail*.35,.042,.038],
            [u*.103+.019,.157-.023*flank+lift,-.17+trail*.61,.038,.029],
            [.087*u+.04,.082+lift+.047*flank,-.235+trail,.029,.02],
            [.116*u+.049,.064+lift+.044*flank,-.291+trail+.036*flank,.003,.003]];
          tress(locks,0xf8e2c5,path,detail);
        }
      }
      // Hold the red horsehair in the socket while the loose end follows
      // the locks. The three plumes sweep clear of their different weapons.
      if(is('tusk','falcon','ember')){
        const count=detail?11:5, drift=id==='falcon'?-.249:id==='ember'?.205:.286;
        const height=id==='falcon'?.038:id==='ember'?-.011:.024;
        for(let i=0;i<count;i++){
          const u=2*i/(count-1)-1,flank=Math.abs(u),f=sin(i*4.04),wind=cos(i*2.386);
          const first=b.pos.length/3,lift=height+.031*sin(i*3.84);
          const shade=i%3?i%2?0x89171d:0xaa241d:0xb63126;
          const curl=[[u*.014,.203,.14,.023,.018],[u*.035,.275+.41*lift,.126,.034,.026],
            [u*.067+.124*drift,.321-.029*flank+lift,.054+.019*f,.039,.041],
            [u*.092+.288*drift,.295-.039*flank+lift,-.032,.043,.034],
            [u*.096+.426*drift,.217-.061*flank+lift,-.107+.028*wind,.038,.036],
            [u*.083+.512*drift,.139+.051*f+lift,-.184,.036,.028],
            [u*.092+.679*drift,.091+.072*wind+lift,-.253+.038*f,.024,.021],
            [u*.088+.942*drift,.106+.083*wind+lift,-.288+.059*flank,.012,.01],
            [u*.079+drift,.064+.102*wind+lift,-.36+.046*f,.001,.001]];
          tress(locks,shade,curl,detail);
          for(let j=first;j<b.pos.length/3;j++){
            const flex=.09+.91*smooth((.019-b.pos[3*j+2])/.19);
            b.joints[4*j+1]=head.bone;
            b.weights[4*j]=flex;b.weights[4*j+1]=1-flex;
          }
        }
      }
      if(id==='wolf'){
        // Lin Chong's split-bamboo rain hat. The snow line follows the
        // conical slope, with the lee side bare and thin snow at the rim.
        const hat=frame(head,0,cut?.105:.101,-.007,cut?-.111:-.287,.02,-.028), hatStart=b.pos.length;
        hat.m.scale(cut?V(1.051,.894,.94):V(.938,1,.94));
        const N=detail?72:32;
        const reed=0x9e6b45,rattan=0x673d29;
        const slope=r=>.229-r*.516;
        const at=(a,r,h=0)=>[sin(a)*r,slope(r)+h,cos(a)*r];
        loft(hat,reed,[[.129,.119,.119,0,0,0x342426],[-.019,.414,.414,0,0,0x744121],
          [-.026,.439,.439,0,0,rattan],[-.01,.454,.454,0,0,0x633721],
          [.0005,.453,.453,0,0,0xe2a564],[.011,.426,.426],[.145,.161,.161],[.207,.045,.045]],N,
          (x,y,z,a,k)=>[x,y+.0042*sin(a*3),z,.86+.203*cos(a*N/2)+.104*sin(15*a)]);
        const rim=(r,y,c,w,n=N)=>{
          const path=Array.from({length:n+1},(_,i)=>[...at(i*TAU/n,r,y+.0042*sin(i*TAU*3/n)),w]);
          plume(hat,c,path,detail?6:4,[0,1,0]);
        };
        rim(.449,.003,rattan,detail?.008:.009);
        if(detail){
          rim(.447,.009,0xe9af69,.0034);rim(.421,.006,0x784221,.0042);
          rim(.389,.006,0xce9054,.003);rim(.254,.006,0x603e28,.006);
        }
        const spokes=detail?24:12;
        for(let i=0;i<spokes;i++){
          const a=i*TAU/spokes;
          rod(hat,i%2?rattan:0xc7935e,at(a,.439,.004),at(a,.056,.007),.0045,.0033,detail?6:4);
          if(detail){
            rod(hat,rattan,at(a,.423,-.035),at(a,.126,-.035),.0055,.004,4);
            const stitch=[at(a-.014,.435,.006),at(a-.011,.455,.006),at(a+.011,.455,-.014),at(a+.02,.436,-.023)];
            cord(hat,0xe1b368,.0034,stitch,4);
          }
        }
        const drift=a=>.268+.042*cos(3*a+.85)+.051*sin(7*a)+.024*sin(13*a+.23)+.033*cos(23*a);
        const edge=[-.011,-.012,.005,.017,.032,.011,.003];
        const snow=[0x596788,0x596788,0x9db1c9,0xd3e1ee,0xeeeff5,0xc8dcf0,0x94a4b6]
          .map((hue,i)=>[i*.034,.06,.06,0,0,hue]);
        loft(hat,IVORY,snow,N,(x,y,z,a,i)=>{
          const r=lerp(drift(a),.049,[1,0,.01,.072,.33,.83,1][i]);
          const h=edge[i]+.007*cos(5*a+i*.38)+.006*sin(15*a+.54*i);
          return [...at(a,r,h),.91+.09*cos(a*8+i*.22)];
        });
        if(detail){
          for(let i=0;i<20;i++){
            const a=i*2.39996,r=.354+.057*sin(19*i),q=.011+.034*((sin(i*9)+1)/2)**2;
            const v=frame(hat,...at(a,r,.0025),.477,a,.05*sin(i));
            loft(v,0xb8ccdf,[[-.01,q,q*.65],[.004,q*1.4,q*.618],[q*.42,q*.73,q*.36,0,0,0xefedf2]],6,
              (x,y,z,u)=>[x,y+q*.142*cos(3*u),z]);
          }
        }
        loft(hat,bronze,[[.189,.086,.086],[.214,.089,.089,0,0,brass],[.227,.062,.062],[.24,.076,.076,0,0,rattan]],detail?18:9);
        // The front bamboo spars bend up above the brow. Lift the reeds,
        // bindings and snow together to keep the eyes clear from the board.
        for(let i=hatStart;i<b.pos.length;i+=3){
          b.pos[i+1]+=(cut?.029:.061)*smooth((b.pos[i+2]-head.m.elements[14]-.093)/.302);
        }
        egg(hat,hair,0,.262,-.009,.071,.058,.067,detail?12:8,4);
        streamer(hat,0xc12a26,[[.023,.261,0,.031,.16],[.087,.36,-.028,.054,.21],
          [.169,.358,-.089,.06,.446],[.254,.291,-.14,.049,.941],[.319,.248,-.19,.058,1.11],
          [.405,.267,-.239,.037,.813],[.448,.282,-.272,.022,.231],[.527,.208,-.304,.005,-.043]],[0,1,0]);
        streamer(hat,0x941b1c,[[.01,.236,.013,.027,-.11],[.109,.304,.009,.041,-.408],
          [.192,.26,-.063,.027,-.257],[.26,.191,-.12,.036,.659],[.342,.164,-.189,.023,.448],
          [.408,.093,-.225,.003,.08]],[0,1,0]);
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
      const at=stitches(body,torsoStart,16),first=b.pos.length/3;
      dragon(body,(x,y,h)=>at(PI+x*.712,3.247+y*1.276,h));
      for(const s of sides){
        const binding=[[.486,1.05],[.674,2.13],[.838,2.718],[.92,3.51],[.902,4.259],[.962,4.879],
          [1.01,5.311]].map(([a,k])=>[...at(PI+s*a,k,.009),.037,.014]);
        binding.push([-s*.116,.37,-.017,.042,.019],[-s*.098,.37,.079,.04,.023]);
        plume(body,IVORY,detail?flow(binding):binding,detail?10:6);
      }
      tuckAtBelt(first);
      lozenge(head,trim,0,.157,.184,.071,.074);
      egg(hips,bronze,girth+.044,-.069,.104,.068,.079,.067);
    }
    if(id==='swift'){
      tress(head,hair,[[0,-.139,.162,.019,.011],[0,-.151,.174,.025,.011],
        [.003,-.171,.172,.021,.013],[.01,-.193,.173,.01,.009],
        [.018,-.208,.18,.001,.001]],detail);
      for(const s of sides)tress(head,hair,[[s*.127,-.021,.084,.015,.017],
        [s*.144,-.059,.074,.018,.019],[s*.161,-.089,.061,.017,.013],
        [s*.192,-.098,.043,.008,.008],[s*.211,-.085,.036,.001,.001]],detail,[0,1,0]);
    }
    if(id==='veil'){
      for(const y of [.141,.234])rod(body,IVORY,[-.086,y,.193],[.071,y,.201],.011);
      lozenge(body,IVORY,0,.298,.209,.031,.049);
      for(const s of sides)scroll(frame(hem,s*.141,-.168,.131,0,s*.686),IVORY,0,0,.005,.053,s);
    }
    if(id==='moon'){
      // The shawl has a pointed centre and a narrow gilt return. The diagonal
      // facing runs down from under it to the belt rather than crossing it.
      const collar=cut?pigment(0x543756,.095):0x543756, goldThread=0xe3b985;
      const facing=[[-.114,.017,.127,.03,.011],[-.084,.077,.153,.034,.015],[-.045,.139,.167,.034,.013],
        [.004,.201,.167,.033,.012],[.039,.244,.15,.028,.008]];
      plume(body,0xac714f,facing,detail?12:7,[1,0,0]);
      for(const s of sides)cord(body,0xebc18f,.005,facing.map(([x,y,z])=>[x+.024*s,y-.012*s,z+.009]),4);
      const shawlCuts=[[.298,.189,.171,0x241e35],[.311,.198,.179,goldThread],[.313,.201,.188,0xb08072],
        [.305,.202,.196,collar],[.301,.211,.222,0x6a4362],[.283,.213,.268,0x664367],
        [.264,.2,.284,0x462c43],[.257,.186,.298,0x835374],[.226,.178,.31,collar],
        [.197,.151,.332,0x916883],[.156,.131,.342,0x4d3248],[.122,.111,.356,0x372739]];
      const at=(a,k)=>{
        const [w,d,h]=shawlCuts[k],u=sin(a),v=cos(a),r=k/(shawlCuts.length-1);
        const crease=sin(4*a+1.36*r)+.55*cos(9*a-.946*r);
        const rise=(.149-.114*r)*Math.abs(u)**.79+.011*sin(a*2+.71*k)*r;
        const bias=cut?.029*sin(a+.6)*(1-r)-.043*u*u*(1-r):0;
        return [w*u*(1+.018*crease),h+rise+bias,d*v*(1+.013*crease),.906+.117*crease];
      };
      const facingStart=b.pos.length/3;
      loft(body,collar,shawlCuts.map(([w,d,h,c])=>[h,w,d,0,0,c]),detail?42:20,(x,y,z,a,k)=>at(a,k));
      for(let i=facingStart;i<b.pos.length/3;i++){
        const x=b.pos[i*3], t=smooth((Math.abs(x)-.179)/.11)*.319;
        b.joints[i*4+1]=arms[x<0?-1:1].arm.bone;
        b.weights[i*4]=1-t;b.weights[i*4+1]=t;
      }
      // The thread follows the woven surface when viewed in profile.
      function motif(a,r){
        const p=V(...at(a,4)), axis=V(...at(a+.08,4)).sub(V(...at(a-.08,4))).normalize();
        const n=axis.clone().cross(V(...at(a,5)).sub(V(...at(a,3)))).normalize();
        const q=frame(body,...p.addScaledVector(n,.004).toArray());
        q.m.multiply(new T.Matrix4().makeBasis(axis,n.clone().cross(axis),n));
        if(detail){
          rosette(q,goldThread,r,6);
          for(const u of sides)lozenge(q,0xbf8764,u*r*1.38,-.004,-.004,r*.56,r*.277,.004);
        }else lozenge(q,goldThread,0,0,0,r,r*.809,.006);
      }
      for(const s of sides){
        for(const d of [0,PI])motif(d+s*.477,.033);
        const sleeve=frame(arms[s].elbow,.045*s,-.064,.064,0,s*.61);
        if(!cut)scroll(sleeve,tattoo,0,.001,0,.026,s);
      }
      if(detail){motif(0,.024);motif(PI,.027);}
      if(cut&&detail){
        // Gold leaves interlaced with the existing silk flowers on either
        // face of the mantle. All stitches follow the triangular folds.
        const silkPoint=stitches(body,facingStart,42);
        for(const d of [0,PI])for(const s of sides){
          const at=(t,row,h)=>silkPoint(d+s*t,row,h);
          const c=pigment(0xcd9865,.37);
          for(let n=0;n<5;n++){
            const u=.093+.16*n;
            const leaf=[[0,0,.003],[.028,.452,.019],[.069,.752,.013],[.105,1.046,.001]];
            plume(body,c,leaf.map(([x,y,w])=>[...at(u+x,4.5+y,.006),w,.003]),6);
          }
          for(const h of [2.2,3.36]){
            const line=Array.from({length:23},(_,i)=>[...at(i*.039,h+.071*cos(i*PI),.004),.0028]);
            plume(body,c,line,5);
          }
        }
      }
      const pouch=frame(frame(hips,.272,-.077,.062,0,1.254),0,0,0,-.478,0,-.124);
      panel(frame(pouch,0,.097,-.013),shoe,.026,.059,0,.016);
      loft(pouch,shoe,[[-.079,.052,.03],[-.066,.081,.041],[.039,.083,.044],[.081,.074,.034]],detail?16:8);
      plate(pouch,0x623f31,[[-.073,.066],[.073,.066],[.071,.009],[0,-.027],[-.071,.009]],.036,.011,.003);
      lozenge(pouch,brass,0,-.004,.055,.022,.023,.005);
      const end=frame(frame(hips,.128,.039,.143,0,.625),0,0,0,-.59);
      tassel(end,silk,.207,.025);
    }
    if(id==='warden'){
      // Bundles of rushes tied at the neck and staggered in courses. The
      // outer split reed of each bundle catches light along its narrow edge.
      function rush(p,shade,nodes,axis){
        const path=detail?flow(nodes):nodes;
        const reeds=path.map(([x,y,z,r,d],i)=>{
          const t=i/(path.length-1);
          return [x,y,z,r,d,mul(shade,.617+.43*smooth(t*2)+.149*sin(4*t))];
        });
        plume(p,shade,reeds,detail?6:5,axis);
        if(detail){
          const splint=nodes.map(([x,y,z,r,d],i)=>{
            const t=i/(nodes.length-1);
            return [x+r*.64*axis[0],y-t*t*.028+d*(1-t),z+r*.71*axis[2]-d*t,
              .009-.006*t,.005-.003*t];
          });
          plume(p,mul(shade,1.32),splint,4,axis);
        }
      }
      const fringe=detail?13:9, courses=detail?3:2, bundles=detail?25:21;
      for(const s of sides){
        for(let j=0;j<(detail?2:1);j++)for(let i=0;i<fringe;i++){
          const u=2*(i+.19*j)/(fringe-1)-1, wave=sin(7.12*i+4.83*j+s);
          const f=.47-.049*j, h=.204+.067*j+.026*wave;
          const r=detail?.022:.031, rise=j*.026;
          const gold=mul(0xd19646,.84+.194*cos(4*i+s)+.082*j);
          rush(body,gold,[[s*.09,.36,u*.101,r,.016],[s*.206,.421+rise,u*.126,r,.019],
            [s*.333,.408+rise,u*.151,r*1.13,.018],[s*(f-.041),h+.097,u*.177,r,.015],
            [s*(f+.014*wave),h,u*.191+.013*wave,r*.26,.006]],[0,0,1]);
        }
        cord(body,0xbe8540,.018,[[0,.371,-.168],[.169*s,.419,-.122],[.201*s,.449,0],
          [.164*s,.407,.119],[.095*s,.307,.182],[0,.268,.203],[.059*s,.184,.211]]);
      }
      for(let j=0;j<courses;j++)for(let i=0;i<bundles;i++){
        const u=2*(i+.26*sin(j*4.21))/(bundles-1)-1;
        const t=.399-j*.096+.024*cos(i*4+j), z=-.181+.103*u*u-.029*j;
        const hue=mul(0xe0a055,.563+.17*cos(4*i)+j*.178);
        const r=detail?.021:.026;
        rush(cape,hue,[[.169*u,.039,-.036+.042*u*u,r,.017],
          [.276*u,.018,-.096+.044*u*u-.016*j,r*1.271,.018],
          [.321*u,-t*.461,z*.793,r*1.262,.021],[.368*u,-t*.824,z,r*1.19,.019],
          [.39*u+.013*cos(i*3.7),-t+.024*u*u,z-.021,r*.593,.009]],[1,0,0]);
      }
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
        const gather=snow?1:short?.366:.624;
        const tuck=cos(PI*(5.65*v+.77*u*u-.089*u))*(1-v)*.039;
        const breeze=.029*cos(PI*(2.746*u+.64*v))*v;
        return [x+.024*sin(1.54*PI*v)*v*gather,
          y+(-.058*Math.abs(u)*sin(v*PI)+.026*sin(7*u-1.9)*v)*gather,
          z+(breeze-tuck)*gather];
      }
      const cols=snow?(detail?38:18):detail?32:14, stride=cols+1, grid=b.pos.length/3;
      const rows=snow?(detail?[0,.047,.09,.128,.166,.213,.26,.328,.378,.431,.481,.532,.578,.642,.715,.768,
        .812,.857,.893,.93,.95,.977,1]:[0,.103,.194,.276,.381,.492,.598,.736,.838,.929,.968,1]):
        detail?[0,.08,.15,.25,.36,.46,.56,.66,.72,.78,.84,.9,.944,.963,.987,1]:[0,.15,.37,.59,.764,.925,.966,1];
      const layer=rows.length*stride;
      for(let side=0;side<2;side++){
        for(let j=0;j<rows.length;j++)for(let i=0;i<=cols;i++){
          const u=i/cols*2-1, v=rows[j], rim=v>.946&&v<.991;
          let c=color(rim?edging:side?mul(dye,.59):dye);
          const pos=mantle(u,v,side?-.022:0);
          let shade=.842-.163*cos(4*PI*u+.87*v);
          const wash=side?0:sin(19*u+v*21)*sin(8.73*u-v*4.2);
          if(!side){
            const drape=5.65*v+.77*u*u-.089*u;
            shade+=.238*sin(PI*drape-.82)*(1-v)+.083*wash-.327*smooth((.326-v)/.27);
          }
          if(snow&&!side){
            const drift=v+.324*u*u+.017*sin(u*17)+.013*wash;
            const flurry=smooth((.116-Math.abs(drift-1.114))/.078)*smooth((Math.abs(u)-.57)*4.9);
            const snowing=smooth((.082-Math.abs(drift-.684))/.078)*smooth((u-.247)/.328);
            const fleck=Math.max(flurry,snowing);
            c=mix(c,0xe1e9ed,fleck);pos[2]-=.012*fleck;
          }
          b.point(cape,c,pos[0],pos[1],pos[2],shade);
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
        // Continuous shoulder yoke. Anchor the neck to the spine and let the
        // outside corners rise with either arm. Snow lies in the upper pleat.
        const frost=0xd5e3ee;
        const cuts=[
          [.135,.352,.188,0x1d2839],[.127,.376,.192,0x29354c],[.139,.381,.195,0x71809c],
          [.153,.379,.191,0x465b78],[.181,.375,.189,0x526481],[.211,.373,.196,0x475675],
          [.239,.365,.187,0x26354a],[.256,.374,.193,0x667491],[.313,.366,.182,0x52607d],
          [.357,.328,.155,0x657289],[.399,.26,.133,0x425574],[.401,.149,.115,0x343c55]];
        const tailoring=detail?cuts:cuts.filter((_,k)=>![3,5,8].includes(k)), count=detail?48:24;
        const first=b.pos.length/3;
        for(const [k,[y,rx,rz,hue]] of tailoring.entries()){
          for(let i=0;i<count;i++){
            const a=TAU*i/count,u=sin(a),v=cos(a), t=clamp((y-.14)/.24);
            const ridge=sin(5*a-1.9*t)+.57*cos(8*a+.85*t);
            const x=rx*u+.008*u*ridge, outside=smooth((Math.abs(x)-.186)/.105);
            const roll=outside*(.038+.046*(1-t))*smooth(Math.abs(v)*3.6)*Math.sign(v);
            const z=rz*v+.008*v*ridge+roll-(1-outside)*.049*Math.max(0,v);
            const h=y+(.124*Math.max(v,0)**2.4-.04*Math.max(-v,0)**2.4)*(1-t)+
              .007*ridge+sin(a*2+.28*t)*.021*sin(t*PI)-.021*t*(1-outside);
            const wt=outside*(.061+.576*(1-t));
            const part={...body,other:arms[x<0?-1:1].arm.bone,weight:wt};
            const snowLine=.787+.078*cos(5*a)+.053*sin(15*a);
            const fleck=smooth((.155-Math.abs(t-snowLine))/.11)*smooth((Math.abs(u)-.751)/.227);
            const speck=smooth((.072-Math.abs(t-.217-.103*sin(8*a)))/.067)*smooth((.192-Math.abs(u-.899))/.11);
            const ice=Math.max(fleck,speck);
            b.point(part,mix(hue,frost,ice),x,h+.011*ice,z,.892+.123*ridge);
          }
          if(k)b.strip(first+(k-1)*count,count);
        }
        // Close the nonplanar hem inwards, not with a triangle fan from the
        // front point: a fan here crosses the scarf when either arm rises.
        const lining=b.point(body,color(0x1a2230),0,.253,0);
        for(let i=0;i<count;i++)b.index.push(lining,first+(i+1)%count,first+i);
        b.close(first+(tailoring.length-1)*count,count,false);
        // A dark overlapping placket of worn scale mail inside the open coat.
        for(let i=0;i<3;i++){
          for(const d of [-1,0,1]){
            const q=frame(body,d*.065,.048+i*.066,.158+i*.007-.01*Math.abs(d),-.07,d*.279);
            panel(q,metal((d+i)%2?0x58413a:0x4e3b37),.034,.034,0,.006);
            if(detail)gem(q,brass,.012,-.008,.008,.005);
          }
        }
        for(const s of sides){
          plume(body,mul(0x846555,.89),[[s*.181,.29,.111,.028,.01],[s*.127,.19,.178,.025,.01],
            [s*.101,.125,.172,.018,.014],[s*.104,.018,.15,.021,.01]],detail?9:6);
        }
        const scarlet=cut?pigment(0x9d221e,.063):0xb62721;
        const scarfCuts=[[.287,.217,.221,.38],[.305,.269,.25,.88],[.32,.273,.246,1.21],
          [.337,.245,.234,.41],[.347,.257,.237,.89],[.369,.269,.228,1.29],[.383,.242,.215,.48],
          [.393,.244,.214,.76],[.415,.227,.202,1.27],[.426,.194,.178,.91],[.432,.137,.144,.42]];
        loft(body,scarlet,scarfCuts.map(([y,x,z,m])=>[y,x,z,0,0,mul(scarlet,m)]),detail?40:18,
          (x,y,z,a,k)=>{
            const bias=.313*sin(k*.78+.57), fold=sin(5*a+k*.289);
            return [x+.005*fold,y-.076*Math.abs(cos(a-bias))**2.6+.009*fold,
              z+.008*fold+.029*Math.max(0,cos(a)),.897+.115*fold];
          });
        if(cut&&detail){
          const at=stitches(body,b.pos.length/3-40*scarfCuts.length,40);
          for(const row of [2,5,8]){
            const line=Array.from({length:41},(_,i)=>[...at(i*TAU/40,row,.004),.0027]);
            plume(body,pigment(row===5?0xc37042:0x81231f,.099),line,5);
          }
        }
        const knot=frame(body,.049,.239,.264,0,0,-.394);
        loft(knot,scarlet,[[-.046,.034,.027],[-.029,.06,.041],[.008,.056,.045],[.048,.036,.033]],detail?16:8,
          (x,y,z,a)=>[x+.004*cos(4*a),y+.009*cos(3*a),z,.82+.33*cos(a*4)]);
        streamer(body,scarlet,[[.049,.257,.241,.024,.522],[.091,.196,.225,.052,.717],
          [.114,.139,.208,.047,.48],[.156,.101,.191,.059,.147],[.133,.046,.196,.047,-.19]]);
        streamer(body,0x9c171d,[[.061,.249,.248,.021,-.127],[.045,.207,.251,.033,.16],
          [.07,.173,.238,.041,.381],[.072,.115,.227,.044,.09]]);
        streamer(cape,scarlet,[[.08,.035,-.04,.026,.397],[.028,-.07,-.173,.067,.49],
          [.067,-.18,-.195,.074,-.09],[.133,-.336,-.269,.069,-.33],[.128,-.409,-.352,.072,-.2]]);
        streamer(cape,0x991b22,[[.124,.031,-.049,.027,.104],[.091,-.089,-.141,.065,-.07],
          [.207,-.184,-.251,.056,-.477],[.203,-.306,-.31,.088,-.851]]);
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
    if(is('forge','veil')){
      loft(body,cloth,[[.048,girth*1.04,depth*.904],[.236,chest*1.062,depth*1.075],[.302,chest*1.052,depth*1.063],[.366,chest*.79,depth*.79]],18,
        (x,y,z,a,i)=>[x,y-Math.max(0,cos(a))**8*[0,.122,.23,.28][i],z,.81+.17*cos(a*9)]);
    }
    if(id==='oak'){
      const at=stitches(body,torsoStart,16),first=b.pos.length/3;
      brocade(body,tattoo,(x,y,h)=>at(PI+.524+x*.309,3.669+y*.924,h*.47));
      patch(body,detail?16:8,detail?22:12,true,(u,v)=>{
        const x=u*2-1,a=PI+lerp(-1.493,1.352,v)+x*.163;
        const k=lerp(4.89,1.094,v)+x*.636,crease=sin(13*u+1.617*v);
        const lift=.022+.009*crease;
        return [...at(a,k,lift),u>=.623&&u<=.786?belt:cloth,.926+.267*crease];
      });
      tuckAtBelt(first);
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
      const cuts=[[0,.243,.205,.42],[.079,.288,.232,.76],[.172,.294,.243,1.19],
        [.276,.268,.223,.42],[.432,.286,.247,1.13],[.576,.253,.228,.51],
        [.744,.248,.229,1.16],[.902,.211,.183,.92],[1,.138,.125,.61]];
      loft(body,mantle,cuts.map(([t,rx,rz,k])=>[t,rx,rz,0,0,mul(mantle,k)]),detail?32:16,
        (x,t,z,a)=>{
          const along=cos(a+.146*sin(t*6)),front=Math.max(0,along),back=Math.max(0,-along);
          const y=lerp(.237-.061*front**4-.112*back**4,.411-.044*along**2,t);
          const fold=sin(5*a+1.606*t),pull=sin(a*2+.41*t);
          return [x+.009*fold,y+.009*fold+.016*pull,z+.012*pull,.867+.126*fold];
        });
      const clasp=frame(body,0,.286,.239);
      if(id==='ash'||id==='lion'){
        egg(clasp,brass,0,0,0,.061,.061,.021,9,5);
        if(detail)rosette(frame(clasp,0,0,.022),gold,.051,8);
      }else{
        loft(clasp,0x9b1717,[[-.041,.033,.026],[-.016,.059,.041],[.023,.052,.039],[.041,.031,.022]],detail?14:8,
          (x,y,z,a)=>[x,y+x*.16,z,.891+.23*cos(4*a)]);
        for(const d of sides)streamer(clasp,mantle,[[0,0,0,.029,-.14*d],[d*.041,-.039,.034,.044,.37*d],
          [d*.073,-.084,.021,.049,.5*d],[d*.077,-.132,-.009,.042,-.49*d],
          [d*.112,-.17+.019*d,-.024,.012,.128]]);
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
          // Chamfer the wooden tiller and seat the metal shoe below the rail.
          // Its upper face remains below the travelling string at y = .162.
          const corner=(x,y,z,a)=>{
            const bevel=1+.238*sin(2*a)**2;
            return [x*bevel*1.072,y,z*bevel+.006,.84+.138*cos(4*a)];
          };
          loft(stock,wood,[[-.257,.054,.051,0,0,bronze],[-.23,.054,.05],
            [-.184,.041,.046],[.016,.044,.052],[.119,.054,.054],[.251,.046,.047],
            [.262,.046,.047,0,0,iron],[.335,.045,.046,0,0,pewter],[.349,.039,.04,0,0,bronze]],8,corner);
          for(const y of [-.219,.047,.159,.271,.323]){
            const r=y===.159?.056:.05;
            loft(stock,brass,[[y-.008,r,r],[y-.003,r+.004,r+.002],[y+.008,r,r,0,0,bronze]],8,corner);
          }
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
        // Roll the socket about the shaft after aligning its local Y with
        // bolt Z. The broadhead and the ferrule must stay on the same line.
        const point=frame(frame(bolt,0,0,0,PI/2),0,0,0,0,.524);
        rod(point,bronze,[0,.58,0],[0,.623,0],.014,.018,7);
        bladeStrip(point,[[.604,-.012,.012,.012],[.617,-.032,.032,.015],
          [.643,-.029,.029,.013],[.722,-.001,.001,.001]],pewter,edgeSteel);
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
        const tail=frame(hips,.177*s,0,.041);
        streamer(tail,RED,[[0,.048,0,.024,.122],[.075*s,-.062,.099,.046,s*.74],
          [.097*s,-.218,.121,.052,.371],[.184*s,-.305,.064,.041,-s*.739],
          [.26*s,-.364,-.064,.033,.192],[.31*s,-.488,-.048,.047,.69],
          [.294*s,-.589,.012,.015,-.121]]);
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
      for(let i=0;i<7;i++){
        const a=i*TAU/7;
        const stud=frame(gun,.149*sin(a),-.289,.149*cos(a),0,a);
        lozenge(stud,brass,0,0,0,.014,.016,.007);
      }
    }
    if(cut)fitCostume(b,cut,handEnd);
    shapeHead(head,id,cut);
    const built=b.bake();
    if(b.edges)built.edges=b.edges;
    return built;
  }
  function animator(id,j,detail,cut) {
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
    const stride=role==='guard'?.344:magic?.339:.35;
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
    // Resistance through the point, then the much smaller rebound of the
    // hands. Both lobes can be sampled directly, even when rewinding.
    function recoil(u){
      return .612*weight(u,.398,.508,.694)-.251*weight(u,.566,.724,.976);
    }
    return function pose({time=0,walk=0,stridePhase,attack=-1,cast=-1,hit=0,dead=-1,seed=0,win=0,
      actionWeight=1,cutPhase=-1,chain=0,exchange=0,air=0,land=0,turn=0,
      hitSide=0,hitBack=1,hitLag=hit}={}) {
      // Absolute-time sampling supports pauses, seeking and replay speed changes.
      // The chest takes the blow, the knees yield, then the weight rolls
      // onto the back. The head and loose cloth settle after contact.
      const reel=weight(dead,0,.135,.36);
      const buckle=weight(dead,.022,.291,.636);
      const fall=smooth((dead-.092)/.786), alive=1-fall;
      const footing=settle(dead,.35,.009);
      const roll=weight(dead,.365,.622,.85);
      const thud=weight(dead,.799,.906,1);
      const offset=seed*6.28+index*.831,t=time+offset;
      const phase=stridePhase??(time*11.4+seed*3.19);
      const beat=sin(phase),stepRate=cos(phase);
      walk=clamp(walk)*footing; hit=clamp(hit)*alive; win=clamp(win)*alive;
      air=clamp(air)*footing;land=clamp(land)*footing;
      turn=Math.max(-1,Math.min(1,turn))*footing;
      chain=clamp(chain)*footing;
      actionWeight=clamp(actionWeight);
      hitLag=clamp(hitLag)*alive;
      // Keep idle, walking and victory cyclic at their own authored periods.
      const breath=lerp(lerp(sin(t*2.64),sin(phase+.53),walk),sin(t*8),win)*alive;
      const wave=lerp(lerp(sin(time*2.64+offset*3.14),sin(phase-.82),walk),sin(t*8+.82),win)*alive;
      const u=cast>=0?cast:attack;
      const special=cast>=0;
      // A blow may interrupt a cast. Let the arms finish their momentum
      // after the knees give way, then stop driving the cape into the floor.
      const releaseArm=dead>0?settle(dead,.484,.042):1;
      // A cancelled wind-up loses weight at the joints, before either IK
      // solve. Don't play the swing backwards or pull the hands off a shaft.
      const active=alive*releaseArm*actionWeight,step=footing*actionWeight;
      const sight=shooter?hold(u,.098,.411,.486,.956)*active:0;
      const cock=shooter?weight(u,0,.198,.411)*active:0;
      const kick=shooter?weight(u,.45,.561,.772)*active:0;
      const prep=weight(u,0,.207,.459)*active*(special?1:.844);
      const strike=weight(u,.143,.487,.989)*active;
      const follow=weight(u,.373,.646,1)*active;
      const gather=weight(u,.512,.741,1)*active;
      // Keep the same guard as the outgoing arm relinquishes control and the
      // next attack takes over. It also spans a short gap with no action.
      const transition=1-hold(u,.01,.296,.474,.983)*actionWeight;
      const ready=chain*transition,pass=exchange*transition*footing;
      const inhale=sin((time+seed*6.28)*2.64)*(1-walk)*(1-win)*footing*(1-.8*strike);
      const spell=cast>=0?strike:0;
      const invoke=magic&&special?weight(u,.039,.322,.606)*active:0;
      const release=magic&&special?hold(u,.257,.466,.527,.875)*active:0;
      const finish=magic&&special?weight(u,.438,.677,.968)*active:0;
      const cheer=win*(.87+.13*sin(t*8));
      const leap=win*Math.max(0,sin(t*8))**2*.14;
      const ward=(role==='guard')?spell:0;
      // Once Li Kui's momentum carries the axes past a half turn, complete
      // the pivot. Use the frozen interruption phase plus a little coast,
      // so the chosen rest angle cannot flip partway through the fade.
      const spin=id==='forge'&&special&&actionWeight>0?
        TAU*lerp(cutPhase+.032>.2645?1:0,smooth((u-.014)/.501),actionWeight):0;
      const reach=magic||shooter?.076:dual?.242:spear&&special?.299:.226;
      const sweep=spear?-(special?.389:.206)*prep+.761*strike+.111*follow:
        thrust?-.315*prep+.774*strike+.146*follow:
        id==='knight'?-.671*prep+1.023*strike+.574*follow+.164*ready-.131*pass:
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
      const load=weight(u,0,.166,.395)*step;
      const transfer=weight(u,.088,.408,.949)*step;
      const stepIn=hold(u,.081,.389,.562,.984)*step;
      const plant=weight(u,.304,.467,.728)*step;
      const impact=recoil(u)*active;
      // A braced or kneeling fighter can still flinch in the face and hands
      // without taking the full standing knockback a second time.
      const resolve=(1-.724*hold(u,0,.201,.539,.951)*actionWeight)*(1-.731*buckle);
      const stagger=hit*resolve,echo=hitLag*resolve;
      const back=stagger*hitBack,side=stagger*hitSide;
      const brace=.068*back+.067*buckle;
      const drive=(shooter?(.064*sight-(cannon?.097:.046)*kick)*footing-.048*load:
        reach*transfer-.073*load-.019*impact*footing)-brace+
        .037*walk+.046*air+.047*ready-.031*pass+.032*land;
      const spread=role==='guard'||dual?.121:.079;
      const pressure=shooter?(special?.563:.272):special?1:.72;
      const tilt=.036*stagger-.11*side+.041*stepRate*walk-.051*load+.042*plant-.044*turn;
      const sway=.011*breath-.049*stepRate*walk-.053*load+.055*transfer+
        .06*side+.025*turn-.021*ready-.026*pass+.019*gather*footing;
      let depth=.729-(dual?.04:0)+.009*inhale-.084*load-.061*stagger-.076*plant*pressure-.119*buckle
        -(.084-.046*stepRate*stepRate)*walk-.046*air-.113*land-.055*ready;
      // Landing and winding up may coincide. The knees share the available
      // bend. Dai Zong's long streamers need a little more clearance.
      depth=-limitReach(-depth,id==='shen'?-.624:dual?-.578:-.596,.024);
      // The pelvis starts unwinding before the chest, then turns back under
      // the receding weapon. Counter-rotate it briefly when changing heading.
      const wind=(turn*.151+.071*air)*(1-.73*strike);
      const hipYaw=.37*sweep*footing-.083*load+.139*(transfer-strike*footing)
        -.059*gather*footing-.075*ready-.043*pass+.119*walk*beat-wind-.085*side;
      stance.setFromEuler(hipEuler.set(0,hipYaw,tilt));
      unwind.copy(stance).invert();
      // Pick up the trailing heel before it comes forward and land after
      // the foot has begun moving back. The stance travels almost linearly
      // relative to the hip, the airborne leg covers more ground in less time.
      const lift=walk*(1.638-.638*walk);
      for(const s of sides){
        const front=s>0,leg=front?j.thighL:j.thighR;
        const swing=Math.max(0,(s*stepRate+.417)/1.417);
        const strideZ=s*stride*beat*(1+.304*s*stepRate+.118*stepRate*stepRate*(1-.565*s*stepRate));
        // At the ends of a run the trailing foot steps under the body.
        // Clear the toe before blending its horizontal reach back to rest.
        const rear=Math.max(0,-s*beat);
        const tuck=walk*(1-walk)*rear*rear*smooth((s*stepRate+.46)/.52);
        const lunge=front?reach*1.232*stepIn-.045*load:0;
        const rise=front?((magic||shooter?.059:.091)*weight(u,0,.207,.407)+.062*weight(u,.545,.747,.994))*step:0;
        const ankle=ankles[Number(front)];
        // Plan the sole on the ground plane before undoing pelvis rotation.
        // The stance leg is independent of the swing of the upper body.
        ankle.set(leg.position.x+s*spread-sway-s*.034*walk,
          .09+.164*lift*swing*swing*(1-.173*s*beat)+.171*tuck+rise*(1-walk)+(front?.148:.076)*air,
          lerp(lerp(s*.074+lunge,strideZ,walk+.238*tuck),front?.241:-.217,air)-drive);
        ankle.sub(socket.copy(leg.position).applyQuaternion(stance));
        depth=limitReach(depth,ankle.y+Math.sqrt(Math.max(.01,.672**2-ankle.x**2-ankle.z**2)),.029);
      }
      j.hips.position.set(sway,(depth+leap)*cos(fall*PI*.5)+floorHeight*fall+
        (.043+.035*buckle+(dual?.022:0))*sin(fall*PI)-.041*roll+.009*thud,drive-.165*fall);
      if(spin){
        // Pivot Li Kui's weight on the right boot during his full turn.
        const x=j.thighR.position.x-spread,z=-.074,c=cos(spin),s=sin(spin);
        j.hips.position.x=x+(sway-x)*c+(drive-z)*s;
        j.hips.position.z=z+(drive-z)*c-(sway-x)*s-.165*fall;
      }
      j.hips.rotation.set(-1.51*fall,spin+hipYaw,tilt+.11*fall,'YXZ');
      j.spine.rotation.set(
        (.037+(dual?.135:0))*alive+(dual?.193:.246)*walk+.019*breath-.016*inhale-.171*prep+
        (magic||shooter?.064:.228)*strike-(cannon?.151:.078)*kick-.209*back-.235*cheer-.24*ward+
        .103*ready+.176*land+.077*air+.044*gather+
        .192*fall-.163*reel+.092*buckle+.027*thud,
        .63*sweep-(dual?.156:bow?.036:.093)*alive-.254*walk*beat+.136*ready-.088*pass-.057*side+.044*turn+.029*inhale,
        -.077*prep+.11*strike-.043*back-.138*side+.054*win*wave-.057*turn+.035*walk*stepRate-.062*gather,'YXZ');
      // The board camera looks down from above. In the exhibition the
      // player's eye level is much lower, so let the chin settle naturally.
      j.head.rotation.set(-.356+(detail?.278*alive:0)-.177*walk-(dual?.104:0)-.019*breath+
        -.104*strike-.038*prep-.172*cheer+.038*back-.151*echo*hitBack-.065*ready-.087*land+
        (id==='wolf'?.768:.37)*fall-.147*reel+.113*buckle+.068*thud,
        -.77*sweep+.062*wave+.113*walk*beat+.214*turn-.075*ready+.101*pass+.068*side,
        .036*breath+.084*echo-.121*echo*hitSide+.084*side+.22*fall+.118*reel,'YXZ');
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
      const folds=robe?-limitReach(depth-.694,0,.017)*footing:0;
      j.hem.scale.y=1-.045*buckle-.031*stagger-folds;
      j.cape.scale.y=1-.049*buckle-.056*stagger;
      const catchUp=weight(u,.291,.587,.951)*active;
      const drift=weight(u,.556,.804,1)*active;
      const lag=catchUp-.56*drift-.53*strike;
      const trail=.264*turn+.126*ready-.137*pass+.169*air+.217*echo*hitSide;
      j.locks.rotation.set(.042*wave+.26*walk+.21*strike-.131*prep-.28*fall+.236*lag+.124*echo-.109*thud+.172*air-.124*land,
        .087*wave+.116*impact-.609*trail,.09*breath-.32*sweep-.17*lag-.128*reel-.54*trail);
      j.hem.rotation.set(robe?-.044-.194*walk-.205*prep-.113*strike-.05*fall:
        .053+.119*walk+.128*strike-.148*fall,-.247*sweep+.154*lag-.623*trail,.09*beat*walk-.056*impact+.044*echo);
      j.cape.rotation.set(.128+.062*wave+(.429-.081*stepRate)*walk+.249*strike-.077*prep-.454*fall+.296*lag+
        .129*echo+.17*reel-.085*thud+.152*air+.106*ready-.092*land,.143*breath-.493*sweep+.326*lag-trail,
        .072*wave+.139*walk*beat-.096*impact+.136*catchUp-.107*drift-.348*trail);

      if(pole){
        const shaft=j.shaft;
        let rx=.018+.022*wave+.024*cheer-.051*echo*hitBack+.244*ready-.125*pass+.094*walk-.071*turn,rz;
        let high=.181+.011*breath+.227*cheer+.041*reel-.056*buckle-.042*ready-.027*walk;
        if(thrust){
          // A spear is chambered under the arm, a fork plunges and the
          // long staff strikes slightly higher, at the shoulder.
          rx+=(spear?(special?.217:.324):.171)*prep+(spear&&special?.766:.73)*strike+.123*follow-.042*impact;
          const rest=id==='lion'?1.258:1.018;
          const finish=spear?1.143:id==='lion'?1.439:1.602;
          rz=rest+(spear&&special?.504:.197)*prep+(finish-rest)*strike+.18*follow+.027*impact+.034*cheer;
          high+=(spear?-.044:.099)*prep+.086*strike+.018*follow;
        }else if(id==='knight'){
          // Carry the crescent across the target and out past the left shoulder.
          rx+=-.188*prep+.574*strike+.164*follow+.141*ready-.084*pass;
          rz=1.018-.084*prep+.196*strike+.265*follow+.112*cheer;
          high+=.099*prep+.117*strike+.013*follow;
        }else if(id==='page'){
          // Shi Jin draws low, then lets the blade rise through the stroke.
          rx+=.189*prep+.619*strike+.183*follow;
          rz=1.018+.822*prep+.307*strike-.392*follow+.112*cheer;
          high+=-.041*prep+.117*strike+.105*follow;
        }else{
          rx+=-.239*prep+.153*strike+.117*follow;
          rz=.124+.182*prep+1.121*strike+.346*follow+.25*spell+.398*cheer;
        }
        // A low, outward recovery keeps the butt clear of the upper body.
        // The pole owns both palms, even through a flinch or a change of gait.
        rz+=.159*ready-.074*pass+.118*walk+.102*gather+.043*echo*hitSide;
        high-=.055*gather;
        shaft.rotation.set(rx*alive,0,lerp(rz,1.564,fall),'ZXY');
        direction.set(0,1,0).applyQuaternion(shaft.quaternion);
        shaft.position.set(-.044*prep+(thrust?.103:.083)*strike-.031*gather,high,.331-.016*prep+.029*strike+.013*follow);
        if(id==='oak'){
          shaft.position.set(-.493+.228*strike+.082*cheer,.141+.265*prep+.124*strike+.289*cheer+.025*walk,
            .18+.238*strike+.112*follow+.054*prep);
          shaft.position.addScaledVector(direction,-.184);
          // When a side blow tips the monk towards his staff, the ferrule
          // plants first and pushes the gripping hand up. Solve the elbow
          // afterwards so that it remains on the same physical handle.
          const heel=held.copy(shaft.position).addScaledVector(direction,-.715)
            .applyQuaternion(j.spine.quaternion).add(j.spine.position).applyQuaternion(j.hips.quaternion).y+j.hips.position.y;
          shaft.position.y-=limitReach(heel-.012,0,.018)*footing;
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
        const swing=Math.max(0,(s*stepRate+.417)/1.417);
        const target=ankles[Number(s>0)];
        target.y-=depth;
        target.applyQuaternion(unwind);
        const lateral=Math.hypot(target.x,target.y);
        const bend=Math.acos(Math.max(-1,Math.min(1,(target.lengthSq()-upperLen**2-lowerLen**2)/(2*upperLen*lowerLen))));
        const pitch=-Math.atan2(target.z,lateral)-Math.atan2(lowerLen*sin(bend),upperLen+lowerLen*cos(bend));
        leg.rotation.set(lerp(pitch+kneeBias,.058*s,fall),0,alive*Math.atan2(target.x,-target.y),'ZXY');
        shin.rotation.x=lerp(bend-kneeBias-ankleBias,.164,fall);
        foot.quaternion.copy(stance).multiply(leg.quaternion).multiply(shin.quaternion).invert();
        foot.quaternion.multiply(angle.setFromAxisAngle(axis,(.251-.406*s*beat)*lift*swing*swing+
          (s>0?-.119:.287)*air-.43*fall));

        if(pole&&(id!=='oak'||right))continue;
        const arm=j['upperArm'+k], elbow=j['forearm'+k], palm=j['palm'+k];
        const carryPitch=.067+s*.47*beat*walk;
        let x=carryPitch, flex=.635, out=.32, twist=0;
        let rx=.021,ry=-.29,rz=-s*.215;
        if(bow){
          const aim=hold(u,.03,.385,.461,.97)*active;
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
          const power=active*(special?1:.598),force=active*(special?1:right?.90:.637);
          const load=(right?weight(u,0,.181,.404):weight(u,.027,.233,.493))*power;
          const windup=(right?weight(u,0,.239,.473):weight(u,.042,.274,.516))*power;
          const lead=twin&&special?.416:.45;
          const cut=(right?weight(u,.091,lead,.911):weight(u,.177,special?.507:.573,.956))*force;
          // Unwind the wrist after the elbow. Keep the leading arm extended
          // while the trailing blade crosses, then fold it back past the hip.
          const edge=(right?weight(u,.153,lead+.036,.945):weight(u,.213,special?.536:.609,.986))*force;
          const cross=twin?edge*(id==='swift'?.86:special?1:.72):0;
          const wrap=(right?weight(u,.309,.522,.906):weight(u,.376,.616,.966))*active;
          const scissor=twin&&special?weight(u,.352,.566,.794)*active:0;
          x=.026+(heavy?-.361:.228)*load-(right?1.575:1.357)*cut-.083*wrap+s*(.166*cross+.133*scissor);
          flex=1.047+(heavy?.91:.424)*load-.764*cut+.223*wrap+.106*gather;
          out=.451+(.63+(right?.094:.016))*load-.292*cut+
            (heavy?.302*cut:0)+.136*wrap+.094*gather;
          twist=s*(.115*cut-.162*cross-.054*load);
          const restPitch=id==='frost'?.453:id==='forge'?2.609:2.163;
          rx=restPitch-(heavy?2.446:id==='frost'?.87:1.436)*windup-
            (restPitch-(twin?(right?.956:1.105):1.491))*edge+.093*wrap+s*.112*scissor;
          ry=-.26+(.192+s*.09)*edge-.082*windup;
          rz=-s*(.693+.316*windup-.608*edge-.91*cross-.142*wrap-.072*gather);
          if(id==='forge'){ry=-.018;rz*=.6;}
          if(id==='frost'&&special){
            // Lift the sword first. The talisman catches up on the downbeat.
            x=.026-1.119*invoke-1.332*release;
            flex=1.047+.183*invoke-.653*release;
            out=.451+.374*invoke-.219*release;
            rx=.453-.669*invoke+.513*release+.358*finish;
            rz=.693-.348*invoke-.504*release+.127*finish;
          }
          x-=(right?.243:.124)*ready+s*.105*pass;
          rx+=(id==='frost'?.207:-.289)*ready-.115*pass;
          rz+=s*.182*ready-.106*pass;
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
            x=-.33+.206*cock-1.072*sight-.035*spell-.031*kick-.213*ready+.092*pass;
            flex=1.11+.548*cock-.812*sight+.275*kick-.094*ready;
            out=.539+.145*cock-.124*sight+.085*kick+.072*gather;
            twist=.118-.226*sight-.173*kick;
            rx=.145-.137*sight-.086*follow+.146*gather;ry=-.307+.225*sight+.127*ready;
            rz=.29+.216*cock-.236*sight-.139*gather;
            // At board scale the back view hides a forward-held crossbow.
            // Lower it out to the side between shots, then return to aim.
            if(cut){
              const carry=(1-hold(u,0,.323,.567,1)*active)*(1-cheer)*(1-fall);
              x+=.446*carry;flex-=.745*carry;out-=.282*carry;
              rx+=1.056*carry;ry-=.29*carry;rz+=.743*carry;
            }else if(!detail){
              const carry=(1-hold(u,0,.323,.567,1)*active)*(1-cheer)*(1-.364*ready+.096*pass);
              out+=.286*carry;ry-=.717*carry;rx+=.21*carry;
            }
          }else{
            x=-.041+.224*beat*walk-.234*cock+.436*sight-.154*kick-.283*gather;
            flex=.912+.366*cock-.216*sight+.134*follow+.154*gather;
            out=.449+.23*cock+.136*sight+.168*spell+.14*kick;
            twist=-.474+.328*sight;
            rx=.172;ry=-.533;rz=.12;
            if(cut){
              const loose=(1-hold(u,0,.37,.58,1)*active)*(1-cheer)*(1-fall);
              flex-=.617*loose;out-=.196*loose;x+=.139*loose;
              rx+=1.074*loose;ry+=.43*loose;rz-=.18*loose;
            }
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
        // The elbow absorbs the blow before the cuff and wrist, with less
        // deflection on a loaded arm. At a run the two arms counter the legs.
        const stability=right&&shooter?1-.76*sight:1;
        const pump=(right&&shooter?.172:.306)*walk*beat;
        x+=.044*wave+(.153*back+.074*echo)*stability-(right?.739:.692)*cheer-.192*reel+.238*buckle+
          s*(pump+.238*air)-.106*land-.056*ready;
        flex+=.119*walk+.093*air+.121*echo*stability+.077*pass;
        twist+=s*.522*cheer-.142*side-.085*turn;
        out+=.041*breath+(.227*stagger+.092*echo+s*.109*side)*stability+.939*cheer+.144*reel+
          .092*ready+.119*air+.094*land;
        rx+=.078*echo*hitBack-.043*inhale;
        rz+=.081*echo*hitSide-.057*turn;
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
        const loose=snap*(1-reset)*actionWeight;
        const size=cut?.bow??1;
        j.catch.position.z=(-.170+.168*loose)*size;
        j.bolt.position.z=(-.170+.354*loose)*size;
        j.bolt.scale.setScalar(1-.998*smooth((u-.432)/.018)*(1-smooth((u-.86)/.084))*actionWeight);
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

  F.figure=function figure(id,{detail=false,pool=null,adult=F.adultFigures}={}){
    if(!Object.hasOwn(palettes,id)) throw new RangeError('Unknown Folio figure '+id);
    const cut=adult&&tailoringProfiles[id];
    const key=(cut?'adult/':'')+id+(detail?'/exhibit':'');
    if(detail||cut)pool=null;
    const live=pool?.live||bank;
    let entry=live.get(key);
    if(!entry){
      entry=pool?.take(key);
      if(!entry){
        entry=sculpt(id,detail,cut);
        if(!F.baking)F.CourtLight.carve(entry,cut?'adult/'+id:id,detail);
      }
      live.set(key,entry);
    }
    entry.users++;
    const root=new T.Group(), mesh=new T.SkinnedMesh(entry.g,F.CourtLight.material());
    if(cut&&detail)textileFinish(mesh.material);
    root.name='Folio/'+id;
    mesh.name=id;
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    mesh.boundingSphere=entry.g.boundingSphere.clone();
    function articulate(body){
      const joints={},bones=[];
      for(const {name,parent,x,y,z} of entry.bones){
        const joint=new T.Bone();
        joint.name=name;
        joint.position.set(x,y,z);
        joints[name]=joint;
        (parent<0?body:bones[parent]).add(joint);
        bones.push(joint);
      }
      const edges=entry.edges?.map(({index,guard,tip})=>({hand:bones[index],guard,tip}));
      return {bones,edges,pose:animator(id,joints,detail,cut)};
    }
    const {bones,edges,pose}=articulate(mesh);
    const rig=new T.Skeleton(bones);
    mesh.bind(rig);
    root.add(mesh);
    pose();
    if(!entry.unit){
      mesh.updateMatrixWorld(true);
      mesh.computeBoundingBox();
      entry.unit=1.65/mesh.boundingBox.max.y;
    }
    mesh.scale.setScalar(entry.unit);
    root.updateMatrixWorld(true);
    // Historical trail samples share the weapon sockets and joint layout.
    // They never pose the visible rig or allocate a second skinned mesh.
    let released=false,sample;
    function sampler(){
      if(!sample){
        const root=new T.Group(),body=new T.Group();
        body.scale.setScalar(entry.unit);
        root.add(body);
        const {pose,edges}=articulate(body);
        pose();
        root.updateMatrixWorld(true);
        sample={root,pose,edges};
      }
      return sample;
    }
    return {root,pose,edges,sampler,dispose(){
      if(released) return;
      released=true;
      sample=null;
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
