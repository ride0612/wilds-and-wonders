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
  function sculpt(id){
    const [skin,dye,under,belt,border,w,chin,beard]=palettes[id];
    const is=(...names)=>names.includes(id);
    const lady=is('sage','ash','fang'), scholar=is('solar','halo','lyra','frost');
    const armor=is('arrow','knight','lion','tusk','rime','ember','falcon','ash');
    const bare=is('page','oak','forge','moon','veil'), heavy=w>1.15;
    const wide=is('halo','fang','forge'), open=is('forge','page','oak');
    const helmet=is('tusk','rime','ember','falcon','ash','lion');
    const bows=bowIds.includes(id), pole=poleIds.includes(id);
    const hair=id==='tusk'?0x272532:0x17141d, cloth=pigment(dye,.06), trim=metal(border);
    const scale=is('lion','rime')?steel:is('tusk','shen')?iron:id==='ember'?bronze:metal(dye);
    const shoe=0x2b2023, tattoo=0x124457;
    const b=new Clay(), root=b.joint(null,'world'), hips=b.joint(root,'hips',0,.785,0);
    const body=b.joint(hips,'spine',0,.075,0), head=b.joint(body,'head',0,.565,.018);
    const locks=b.joint(head,'locks',0,.047,-.133), hem=b.joint(hips,'hem',0,.058,-.012);
    const cape=b.joint(body,'cape',0,.328,-.117);
    const shoulder=.222*w, chest=.209*w, girth=(wide?.195:.159)*w, depth=heavy?.173:.145;
    const arms={};
    for(const s of sides){
      const k=s<0?'R':'L';
      const leg=b.joint(hips,'thigh'+k,s*.102*w,-.013,0), knee=b.joint(leg,'shin'+k,0,-.348,.009);
      const shoeBone=b.joint(knee,'foot'+k,0,-.326,-.009);
      const arm=b.joint(body,'upperArm'+k,s*shoulder,.308,0);
      const elbow=b.joint(arm,'forearm'+k,0,-.241,0);
      const palm=b.joint(elbow,'palm'+k,0,-.224,0);
      arms[s]={arm,elbow,palm};
      const r=.084*Math.sqrt(w),wrap=id==='page'?RED:is('veil','thorn')?IVORY:under;
      loft(leg,mul(under,.71),[[-.379,r*.84,r],[-.278,r*1.26,.112],[-.19,r*1.32,.116],[-.016,r*1.17,.117]],10);
      loft(knee,wrap,[[-.352,r*.8,.074],[-.21,r*.92,.086],[-.136,r*1.07,.092],[-.06,r*1.17,.091,0,0,belt],[.027,r,.081]],10);
      for(let i=0;i<4;i++){
        const y=-.099-i*.055;
        loft(knee,armor?scale:mix(wrap,IVORY,.32),[[y,r*(1.13-i*.063),.1-i*.005],[y+.019,r*(1.14-i*.063),.1-i*.005]],9,
          (x,h,z)=>[x,h+x*s*(i%2?.19:-.19),z]);
      }
      if(id==='shen'){
        const charm=frame(knee,0,-.175,.103,0,0,s*.06);
        panel(charm,paper,.048,.119);
        for(let i=0;i<4;i++) rod(charm,RED,[-.031,.063-i*.04,.017],[.027,.042-i*.04,.017],.009);
      }
      loft(shoeBone,shoe,[[-.09,r*1.13,.149,0,.047,soot],[-.062,r*1.16,.154,0,.049,IVORY],[-.041,r*1.14,.15,0,.046],[.017,r*1.01,.134,0,.039],[.071,r*.84,.081]],11);
      if(is('thorn','arrow','ember','oak','sage')){
        const boot=frame(knee,0,-.18,.095);
        plate(boot,shoe,[[-.081,.083],[0,.134],[.081,.083],[.061,-.142],[-.061,-.142]],.001,.019);
        scroll(boot,bronze,0,.04,.031,.053,s);
        rod(boot,bronze,[-.065,-.071,.019],[.065,-.071,.019],.008);
      }
      const bulk=Math.sqrt(w)*(open?1.099:1);
      const rr=.093*bulk;
      egg(arm,bare?skin:cloth,0,-.034,0,rr*1.14,rr*1.26,rr*1.14);
      loft(arm,bare?skin:cloth,[[-.25,rr*.81,.08],[-.183,rr,rr],[-.116,rr*1.09,rr*1.04],[-.039,rr,rr]],10);
      egg(elbow,bare?skin:cloth,0,0,0,rr*.85,rr*.88,rr*.85);
      const sleeve=scholar||id==='fang';
      const size=sleeve?.146:rr;
      loft(elbow,sleeve?cloth:bare||id==='sage'?skin:shoe,[[-.208,.069,.066,0,0,sleeve?under:shoe],[-.188,size*.88,size*.84,0,0,trim],
        [-.167,size,size],[-.13,size*.98,size],[-.061,size*.94,size*.94],[-.025,rr,rr,0,0,sleeve?cloth:under]],11);
      if(!sleeve&&!bare) for(const y of [-.127,-.085])rod(elbow,armor?scale:belt,[0,y,0],[0,y+.027,0],rr*1.012);
      if(armor||id==='shen'){
        const pad=frame(arm,0,0,0,0,0,-s*.166);
        const R=heavy?.157:.133;
        for(let i=0;i<3;i++){
          const y=-.161+i*.068, r=R*(.85+i*.09);
          loft(pad,id==='knight'?trim:scale,[[y,r,r,0,0,trim],[y+.019,r,r],[y+.055,r*.957,r*.96],[y+(i===2?.128:.094),r*(i===2?.5:.86),r*.74]],11);
        }
        const seal=frame(pad,R*s,.004,0,0,s*1.41);
        hoop(seal,trim,0,0,0,.055,.055,.011,12);
        scroll(seal,trim,0,0,.012,.04,s);
      }
      if(is('thorn','oak','sage','arrow','ember','forge','veil')){
        if(id!=='sage'){
          const band=frame(elbow,0,-.121,0);
          loft(band,shoe,[[-.076,rr*.94,rr*.95,0,0,bronze],[-.052,rr*.94,rr*.94],[.038,rr*1.07,rr*1.07],[.067,rr*1.17,rr*1.16,0,0,trim]],10);
          scroll(band,bronze,0,0,rr*1.06,.049,s);
        }
        if(id!=='forge'&&id!=='veil'&&(id!=='oak'||s>0)){
          loft(arm,cloth,[[-.242,rr*1.17,rr*1.15,0,0,IVORY],[-.187,rr*1.31,rr*1.28],[-.154,rr*1.21,rr*1.21],[-.109,rr*1.32,rr*1.41],[-.025,rr*1.09,rr*1.08]],12,
            (x,y,z,a)=>[x,y+.013*cos(a*3),z,.85+.13*cos(5*a)]);
        }
      }
      // Grip axes run through the fist. Leave the handle visible on either
      // side and place the thumb over the top of the curled fingers.
      egg(palm,skin,.011*s,-.006,-.008,.057*bulk,.067,.057*bulk);
      for(let i=0;i<4;i++)egg(palm,mul(skin,.83+.056*i),.012*s,i*.027-.047,.045,.048,.018,.027,6,3);
      egg(frame(palm,-.037*s,.026,.039,0,0,-s*.68),skin,0,0,0,.027,.049,.03,6,3);
      if(is('page','oak','moon')){
        const ink=frame(arm,s*rr*.42,-.083,rr*.91,0,s*.5);
        scroll(ink,tattoo,0,.014,0,rr*.83,s);
        cord(ink,tattoo,.01,[[.047*s,.019,0],[.041*s,-.064,0],[-.043*s,-.088,0],[0,-.161,-.016]]);
        scroll(frame(arm,rr*s,-.084,0,0,s*1.57),tattoo,0,0,.005,.067,s);
        scroll(frame(elbow,0,-.091,rr),tattoo,0,0,0,.052,-s);
      }
    }
    const main=arms[-1].palm,off=arms[1].palm;
    // Interlocking robe fronts. The raised bound edge crosses the chest and
    // disappears behind the sash. Skirts have independent, weighted folds.
    loft(body,bare?skin:cloth,[[-.131,girth,.13,0,0,under,[hips,.95]],[.006,girth,.126,0,0,cloth,[hips,.88]],
      [.094,girth*1.046,depth*.86,0,0,undefined,[hips,.27]],[.212,chest,depth],[.294,chest*1.04,depth],
      [.349,chest*.78,depth*.85],[.386,.089,.088]],16);
    loft(body,skin,[[.31,.097,.092],[.457,.079,.081]],10);
    const long=scholar||is('page','rime','moon','thorn','arrow','knight','tusk','lion','wolf','ash','sage','fang','oak');
    const len=scholar?.642:id==='rime'?.589:id==='sage'?.557:long?.461:id==='swift'?.197:.271;
    const gown=scholar||id==='rime';
    const skirt=girth+(gown?.193:long?.136:.095);
    loft(hem,cloth,[[-len,skirt,.217,0,0,under],[-len+.021,skirt,.218,0,0,trim],[-len+.035,skirt,.218],
      [-len*.81,skirt*.956,.207],[-len*.4,skirt*.81,.181],[.013,girth,.123,0,0,under,[hips,.9]]],24,
      (x,y,z,a,i)=>{
        const k=1-i/5, pleat=cos(10*a), f=1+.059*k*pleat;
        const flare=gown?Math.max(0,cos(a))*(i===5?0:i===4?.075:.17):0;
        return [x*f,y+k*(.026*cos(a*6)+len*(gown?.118:.54)*smooth((cos(a)-.37)*1.64)),z*f-.051*k+flare,.78+.19*pleat];
      });
    for(const s of sides){
      const front=frame(body,0,0,s<0?.011:0);
      const path=[[s*.079,.37,.094,.049],[chest*s*.67,.294,.127,.062],
        [s*(open?.129:s<0?.051:.076),.205,depth-.006,.058],[s*(open?.083:s<0?-.116:-.018),s<0?.068:.156,depth*.83,.044]];
      if(id!=='oak'||s===1){
        plume(front,cloth,path,8,[1,0,0]);
        const edge=path.map(([x,y,z])=>[x-s*.023,y,z+.039]);
        cord(front,under,.023,edge);
        cord(front,trim,.009,edge.map(([x,y,z])=>[x-s*.019,y,z+.011]));
      }
      if(open){
        egg(body,skin,chest*.405*s,.243,depth*.82,chest*.464,.081,.056);
        if(id==='page'||id==='oak'&&s<0)scroll(body,tattoo,chest*.376*s,.249,depth*.82+.057,.059,s);
      }
    }
    if(is('oak','thorn','sage','arrow','forge','veil','rime','page','swift')){
      const knot=frame(hips,0,.049,.198);
      egg(knot,belt,0,0,.017,.054,.051,.051);
      for(const s of sides){
        plume(knot,belt,[[0,.015,.041,.035,.019],[s*.088,-.084,.063,.055,.021],[s*.061,-.237,.117,.056,.019],[s*.082,s<0?-.39:-.303,.163,.041,.013]],7);
        cord(knot,mul(belt,1.32),.022,[[0,0,0],[s*girth*.63,.019,-.035],[s*girth,.044,-.083]]);
      }
    }
    if(id==='oak'){
      for(const i of [-1,0,1])scroll(body,tattoo,-.139+.045*i,.271-.043*i,.195,.034,-1);
      for(const s of sides)scroll(frame(hem,s*.164,-.281,-.216,0,PI-s*.433),0x355271,0,0,0,.081,s);
      for(const x of [-.037,.037])for(const z of [.029,.087]) egg(head,wood,x,.195-z*.29,z,.011,.009,.011,6,3);
      plume(body,cloth,[[.171,.342,.086,.118],[.156,.256,.196,.123],[.042,.137,.186,.129],[-.149,.031,.118,.11]],9,[1,1,0]);
      cord(body,trim,.017,[[.248,.319,.076],[.224,.213,.18],[.123,.096,.18],[-.074,.012,.163]]);
    }
    if(armor){
      // Individually laced lamellae with overlapping skirts and rolled borders.
      for(let i=0;i<5;i++){
        const low=i<3, y=low?-.203+i*.092:.126+(i-3)*.079;
        const p=low?hem:body, rw=low?girth+.079-.02*i:chest, rz=low?.197-.011*i:depth+.019;
        for(let j=0;j<10;j++){
          const a=(j+.5*(i%2))*TAU/10;
          if(low&&cos(a)>.88)continue;
          const lam=frame(p,sin(a)*rw,y,cos(a)*rz,0,a);
          const hue=id==='knight'&&low?trim:(j+i)%3===1?mix(scale,trim,.12):scale;
          panel(lam,hue,rw*.337,.057,.001,.012);
          rod(lam,trim,[-rw*.309,-.046,.012],[rw*.309,-.046,.012],.007);
          if(i===4||i===0)lozenge(lam,trim,0,.012,.019,.012,.013,.005);
        }
      }
      const emblem=frame(body,0,.203,depth+.049);
      egg(emblem,trim,0,0,0,.105,.101,.028,14);
      egg(emblem,scale,0,0,.021,.084,.082,.022,12);
      if(id==='lion') for(const s of sides){
        cord(emblem,gold,.012,[[0,-.053,.045],[s*.048,.017,.046],[s*.067,.084,.043],[s*.038,.109,.04]]);
        scroll(emblem,gold,s*.034,.009,.053,.023,s);
      } else scroll(emblem,trim,0,0,.049,.063,1);
    }
    if(is('sage','fang')){
      const apron=frame(hem,0,0,.128,-.265);
      plate(apron,under,[[-.153,0],[.153,0],[.208,-.421],[.121,-.498],[-.186,-.464]],0,.018);
      cord(apron,trim,.011,[[-.172,-.421,.021],[.1,-.455,.021],[.177,-.404,.021]]);
      blossom(frame(apron,0,-.299,.042),belt,.074);
    }
    loft(hips,belt,[[.008,girth+.037,.166,0,0,shoe],[.026,girth+.041,.17],[.063,girth+.035,.171],[.101,girth+.034,.166,0,0,trim]],14);
    const buckle=frame(hips,0,.055,.178);
    panel(buckle,trim,.076,.049);
    panel(buckle,shoe,.058,.036,.014);
    scroll(buckle,gold,0,0,.036,.027,1);
    for(const s of sides){
      const end=frame(hem,girth*s*.66,-.023,.153,-.25,0,s*.32);
      const l=s<0?.262:.19;
      plume(end,belt,[[0,0,0,.039,.018],[0,-l*.62,.043,.044,.017],[-s*.034,-l,.099,.031,.008]],6);
      rod(end,trim,[-s*.034,-l+.027,.109],[s*.006,-l+.021,.111],.009);
    }

    // Broad brocade panels retain their contrast at bench scale.
    if(scholar||is('page','knight','tusk','arrow','rime','wolf','lion')){
      const n=frame(hem,0,-.003,gown?.203:.151,gown?-.355:-.265), l=len*(scholar?.925:.859);
      const hue=scholar?cloth:armor?under:cloth;
      plate(n,id==='page'?under:trim,[[-.1,.019],[.1,.019],[.118,-l],[0,-l-.039],[-.121,-l]],0,.013);
      plate(n,hue,[[-.085,.01],[.085,.01],[.095,-l+.017],[0,-l-.012],[-.097,-l+.017]],.016,.011);
      scroll(n,id==='page'?under:trim,0,-l+.089,.037,.067,1);
      for(const s of sides){
        rod(n,belt,[.023*s,-.01,.056],[.034*s,-.112,.057],.01);
        tassel(frame(n,.034*s,-.094,.057),belt,.146,.027);
      }
    }
    if(is('page','moon','swift','sage','fang','veil','shen')){
      const back=frame(hem,0,-.007,-.152,0,PI);
      egg(back,belt,0,0,0,.054,.045,.044);
      for(const s of sides){
        plume(back,belt,[[0,0,.016,.022],[s*.103,.012,.026,.04,.016],[s*.047,-.081,.045,.038,.021],[s*.101,-.265,.118,.034,.012]],7);
      }
    }
    if(is('moon','veil','page','oak')){
      for(const s of sides){
        const q=frame(arms[s].arm,s*.075,-.049,.067,0,s*.79);
        if(id==='veil'||(id==='oak'&&s>0)) continue;
        plume(q,tattoo,[[-.079,-.016,.031,.009],[-.027,.051,.031,.019],[.035,.054,.034,.022],[.055,.008,.033,.015],[.025,-.019,.038,.005]],6);
        rod(q,tattoo,[.037,.052,.032],[.068,.093,.032],.012,.001);
        egg(q,IVORY,.046,.046,.051,.006,.006,.004,5,3);
      }
    }
    // Chins, cheekbones, eyelids and brows vary independently of costume.
    const fw=.173*(wide?1.15:heavy?1.088:lady?.974:1), jaw=.109*chin;
    const sy=id==='shen'?1.135:wide?.954:1;
    const face=frame(head);
    loft(face,skin,[[-.185*sy,jaw*.59,.069,0,.056,mul(skin,.72)],[-.141*sy,jaw*1.09,.117,0,.042],
      [-.086,fw*.921,.153,0,.026],[-.022,fw,.177,0,.006],[.073,fw,.171],
      [.144,fw*.79,.142,0,-.016],[.18,fw*.486,.093,0,-.017],[.191,.029,.039,0,-.019]],18,
      (x,y,z,a,i)=>[x,y,z,1-(i===3?.146:0)*cos(a)]);
    const round=is('oak','forge','warden','wolf'), phoenix=is('knight','ash','moon','rime','sage','swift');
    for(const s of sides){
      egg(head,skin,s*fw,-.053,.005,.036,.061,.039,8);
      const lid=frame(head,s*fw*.407,-.035,.175,0,s*.357,s*(phoenix?.215:round?.139:.076));
      const h=round?.028:phoenix?.016:.019;
      egg(lid,soot,0,.004,0,.052,h+.007,.012,10);
      egg(lid,0xfff2d2,0,-.002,.005,.049,h,.013,10);
      egg(lid,0x392024,-.006*s,0,.016,.023,h,.008,8);
      egg(lid,soot,-.006*s,.004,.022,.015,h*.79,.006,7);
      egg(lid,white,-.012*s,.009,.028,.006,.006,.004,5,3);
      const brow=round||is('knight','halo','tusk','thorn')?.022:id==='swift'?.008:.014;
      const arch=round?.067:scholar?.057:.061;
      plume(lid,hair,[[-.049*s,.036,.007,.009],[.001*s,arch,.012,brow,brow*.74],[.042*s,arch+.004,.002,brow*.75],[.072*s,arch-.011,-.012,.002]],6,[0,1,0]);
      if(phoenix||lady)plate(lid,soot,[[s*.017,h],[s*.075,h+.014],[s*.041,-.005]],.014,.003,.001);
      if(id==='arrow'&&s<0){
        const blue=0x13676a;
        plate(lid,blue,[[-.069,.07],[-.027,.086],[.042,.049],[.046,-.041],[-.006,-.089],[-.064,-.048]],-.008,.008,.003);
        egg(lid,blue,-.037,-.051,0,.038,.043,.013,8);
      }
      if(lady){
        hoop(head,trim,s*(fw+.009),-.112,.015,.021,.035,.007,10);
        egg(head,RED,s*(fw+.009),-.147,.017,.014,.022,.014,6);
      }
      if(is('lyra','halo','solar','tusk','shen','ember')){
        rod(lid,mul(skin,.54),[s*.04,-.032,.003],[s*.069,-.017,-.014],.004,.001);
      }
    }
    loft(head,skin,[[-.094,.028,.021,0,.18,mul(skin,.67)],[-.073,lady?.021:.034,.028,0,.183],[.032,.013,.011,0,.174]],8);
    const smile=is('swift','moon','fang','rime','sage')?.019:round?-.013:.001;
    cord(head,lady?0xad2824:0x612922,lady?.007:.005,[[-.043,-.122,.163],[0,-.122,.175],[.041,-.119+smile,.163]]);
    if(beard){
      const wild=is('forge','oak'), flowing=is('knight','solar','frost','lyra','tusk');
      const chinBone=flowing?b.joint(head,'beard',0,-.102,.148):null;
      const tuft=flowing?frame(chinBone,0,.102,-.148):head;
      const len=({cascade:.458,fork:.331,wild:.207,full:.16,tiger:.109,square:.126,point:.099})[beard];
      if(len)for(let i=-6;i<=6;i++){
        const t=i/6, d=Math.abs(t), start=wild||round||id==='halo'?-.131+.137*d*d:-.129+.015*d;
        const base=(wild||round||id==='halo'?fw*.85:.111)*t, shift=beard==='fork'?Math.sign(i)*.056:0;
        const end=flowing?-.118-len+.094*d:beard==='square'?-.263:-.127-len+.116*d*d;
        const r=id==='forge'?.048:wild?.037:flowing?.03:.024;
        const shade=id==='tusk'&&i%3===0?0x706568:mul(hair,.72+(i+7)%3*.46);
        plume(tuft,shade,[[base,start,.145-d*d*.096,r],[base*1.035,start-.052,.181-d*d*.093,r*1.19],
          [base*(flowing?.68:.969)+shift,(start+end)*.5-.025,.222-d*d*.071,r],
          [base*(flowing?.59:.872)+shift+(flowing?.034:.012)*sin(i),end-.018*cos(i*4),.217+(flowing?.071:0)-.049*d,wild?.012:.003]],7);
      }
      for(const s of sides)plume(head,hair,[[0,-.106,.184,.011],[s*.041,-.108,.184,.021],
        [s*.089,-.121,.165,.021],[s*(id==='ember'?.189:.123),id==='ember'?-.085:-.171,.144,.003]],7,[0,1,0]);
    }
    // Natural hairlines, topknots and wrapped scarves. No hair under the monk's beads.
    if(id!=='oak'){
      loft(head,hair,[[-.127,fw*.88,.154,0,-.024],[.005,fw+.021,.198,0,-.009],
        [.124,fw*.924,.172,0,-.016],[.18,.116,.124,0,-.016],[.201,.063,.073]],16,
        (x,y,z,a,i)=>[x,y+[.216,.117,.023,0,0][i]*smooth((cos(a)+.22)*1.4),z,.8+.24*cos(a*8)]);
      for(const s of sides)plume(head,hair,[[s*fw*.776,.106,.101,.045],[s*fw*.94,.012,.081,.037],
        [s*fw*.91,lady?-.184:-.083,.082,.005]],7);
      if(id==='forge'||id==='warden'){
        for(let i=0;i<(id==='forge'?23:15);i++){
          const a=i*2.399,x=sin(a),z=cos(a),h=.119+.067*sin(3*i);
          plume(head,mul(hair,1.05+.39*cos(2*i)),[[x*.095,h,z*.106,.061],
            [x*.167,h+.035,z*.147,.071],[x*.202+.046,h+.043,z*.179-.041,.057],
            [x*.241+.034,h+.039*sin(i)-.018,z*.171-.12,.006]],7);
        }
      }
      if(is('thorn','ash','veil','page','frost','ember','knight','solar','lion','moon','warden','wolf','rime')){
        const pony=is('veil','page','rime');
        for(let i=-4;i<=4;i++){
          const a=i*.397,x=sin(a),z=-cos(a);
          const l=id==='thorn'?.468:id==='ash'?.527:.412;
          plume(locks,mul(hair,1.16+.44*cos(i*2)),pony?[
            [x*.034,.103,.035,.043],[x*.071,.181,-.085,.053],[x*.082,.135,-.187,.06],[x*.09,-.053,-.256,.048],[x*.089+.06,-.276+.015*i,-.326,.006]
          ]:[[x*.134,.04,.136+z*.131,.06],[x*.178,-.131,.131+z*.203,.067],[x*.191,-.256,.092+z*.26,.062],[x*.229,-l-.046*cos(i),.035+z*.337,.009]],7);
        }
      }
      if(is('sage','fang','thorn','frost','shen','forge','knight','page','arrow','moon','veil','wolf')){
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
        if(id==='thorn'||id==='moon') {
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
      if(is('sage','moon','fang')){
        blossom(frame(head,-.152,.148,.091,0,-.46),id==='sage'?RED:id==='moon'?IVORY:gold,id==='sage'?.101:.069);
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
        const hat=frame(head,0,.086,0,-.276);
        for(let i=-2;i<=2;i++)plume(hat,RED,[[0,.228,0,.031],[i*.024,.301,-.051,.046],[i*.03,.299,-.181,.057],[i*.048+.1,.204,-.446,.003]],7);
        loft(hat,0xc48c4b,[[-.033,.426,.426,0,0,wood],[-.005,.452,.452,0,0,0xecba71],[.159,.17,.17],[.22,.056,.056]],26);
        for(let i=0;i<20;i++){
          const a=i*PI/10;
          rod(hat,0x895321,[sin(a)*.441,0,cos(a)*.441],[sin(a)*.051,.218,cos(a)*.051],.006,.004);
        }
        loft(hat,0xe7f4ff,[[.044,.353,.353],[.069,.32,.32],[.17,.181,.181],[.236,.069,.069]],26,
          (x,y,z,a,i)=>[x,y+(i===0?.046*cos(a*5):0),z]);
      }
    }

    if(is('oak','thorn')){
      for(let i=0;i<21;i++){
        const a=i*TAU/21, z=cos(a);
        egg(body,id==='oak'?mul(wood,1+.32*sin(i)):IVORY,.188*w*sin(a),.344-.208*Math.max(z,0)**2,(id==='oak'?.277:.233)*z,.041*w,.044*w,.041*w,8,4);
      }
    }
    if(id==='page'){
      const ink=frame(body,0,.223,-depth-.006,0,PI);
      plume(ink,tattoo,[[-.142,.066,-.031,.029],[-.038,.024,.018,.029],[.072,.073,.007,.036],
        [.128,.001,-.012,.034],[.034,-.057,.006,.023],[-.089,-.076,-.018,.014],[-.112,-.013,-.006,.005]],7);
      for(const s of sides){
        rod(ink,tattoo,[-.12,.072,-.013],[-.128+s*.044,.137,-.025],.014,.002);
        cord(ink,IVORY,.015,[[s*.17,.125,-.052],[s*.18,-.041,-.043],[s*.107,-.15,-.009]]);
        scroll(frame(hem,s*.174,-.298,.123,0,s*.47),under,0,0,0,.061,s);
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
      loft(body,cloth,[[.218,.218,.193,0,0,trim],[.258,.25,.195],[.347,.222,.18]],14,(x,y,z,a)=>[x,y-.073*Math.abs(cos(a)),z]);
      for(const s of sides){
        blossom(frame(body,s*.102,.265,.179,0,s*.42),trim,.046);
        blossom(frame(body,s*.091,.268,-.174,0,PI-s*.42),trim,.045);
        scroll(frame(arms[s].elbow,0,-.078,.087),tattoo,0,0,0,.048,s);
      }
    }
    if(id==='warden'){
      for(const s of sides)for(let i=0;i<9;i++){
        const t=i/8, q=frame(body,.121*s,.358,.143-t*.297);
        plume(q,mul(0xc88c46,.72+.43*cos(4*i)),[[0,0,0,.032],[s*.143,.023,0,.041],[s*.26,-.047,0,.034],[s*.352,-.139-.032*cos(i),0,.004]],5,[0,0,1]);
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
    if(is('wolf','ash','lion','knight','frost','tusk','warden')){
      const straw=id==='warden', snow=id==='wolf';
      const dye=straw?0xb98b45:snow?cloth:id==='knight'?0x084036:under;
      const len=straw?.391:id==='tusk'?.458:.858;
      const count=straw?19:11;
      for(let i=0;i<count;i++){
        const t=i/(count-1)*2-1, r=straw?.049:.081;
        const end=.369*t, z=-.244+.152*t*t;
        const path=[[.211*t,.01,-.059+.073*t*t,r,.033],[.29*t,-len*.218,z*.66,r,.043],
          [end*.94,-len*.72,z,r,.027],[end,-len+.094*t*t+.021*cos(i*3),z-.037,r*(straw?.13:.86),.019]];
        plume(cape,mul(dye,.79+.14*cos(i*3)),path,7,[1,0,0]);
        if(!straw) rod(cape,trim,[end-r*.72,path[3][1],z-.048],[end+r*.72,path[3][1],z-.048],.013);
      }
      if(snow){
        for(const s of sides)for(let i=0;i<3;i++){
          const snowEdge=frame(cape,s*(.239+.055*i),-.084-i*.023,-.057,0,s*.33,-s*.33);
          egg(snowEdge,0xe2edf6,0,0,0,.066,.029,.092,8,4);
        }
        loft(body,RED,[[.246,.204,.183],[.316,.238,.205],[.38,.198,.193]],14,(x,y,z,a)=>[x,y+x*.211,z]);
        plume(cape,RED,[[.151,.024,.016,.054],[.283,.022,-.171,.073,.023],[.451,-.119,-.291,.066,.027],[.529,-.237,-.423,.029,.017]],7);
      }
      if(!straw){
        const seal=frame(cape,0,id==='tusk'?-.284:-.535,-.286,-.114,PI);
        if(id==='knight'){
          cord(seal,gold,.019,[[.031,.201,0],[-.048,.149,0],[.125,.083,0],[-.072,-.026,0],[.091,-.127,0],[-.034,-.184,0]]);
          scroll(seal,gold,.036,.214,0,.048,1);
        }
        hoop(seal,trim,0,0,0,.117,.117,.009);
        scroll(seal,trim,0,0,.011,.081,1);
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
    if(is('page','oak','moon')){
      const back=frame(body,0,.221,-depth,0,PI);
      scroll(back,tattoo,0,0,.009,.1,1);
      for(const s of sides)cord(back,tattoo,.01,[[0,-.079,.021],[s*.109,-.103,.001],[s*.142,-.08,-.019],[s*.159,-.026,-.038]]);
    }
    if(is('swift','ash','solar')){
      const loop=frame(hips,.17*w,0,.063,.122,.889);
      for(let i=0;i<4;i++)hoop(loop,id==='ash'?RED:id==='solar'?trim:0xb78a5e,0,-.086,.018*i,.09,.145-i*.011,.011,15);
    }
    if(is('falcon','shen','sage','fang')){
      const pouch=frame(hips,-girth,-.021,.089,0,-.556);
      egg(pouch,under,0,0,0,.089,.113,.07);
      hoop(pouch,gold,0,0,.061,.046,.046,.007,10);
      tassel(frame(pouch,0,-.063,.061),belt,.125,.027);
    }
    if(id==='lyra'){
      const pack=frame(cape,0,-.147,-.141,0,PI);
      panel(pack,wood,.24,.201,0,.109);
      for(let i=-4;i<=4;i++)panel(frame(pack,i*.047,0,.115),0xd8a656,.019,.178);
      for(const y of [-.133,.115,.187])panel(frame(pack,0,y,.021),y>.17?0xd69039:wood,.247,.018,0,.135);
      panel(frame(pack,0,0,.143),paper,.074,.087);
      egg(pack,IVORY,0,-.041,.19,.059,.079,.044);
      rod(pack,RED,[0,.014,.191],[0,.036,.191],.027);
      rod(pack,0xd9b076,[-.268,.228,.043],[.268,.228,.043],.048);
      for(let i=-2;i<=2;i++){
        const leaf=frame(pack,.126,.139,.091,0,0,.462*i);
        lozenge(leaf,0x568247,0,.09,0,.034,.104);
      }
      for(const s of sides)cord(body,0xbd8841,.021,[[s*.158,.023,.042],[s*.166,.233,.131],[s*.14,.373,.035],[s*.157,.317,-.181]]);
    }
    if(id==='fang'){
      pennant(frame(off,0,0,0,0,PI),RED,.598,.323);
      rod(off,wood,[0,0,0],[0,-.606,0],.021);
      sabre(frame(hips,girth+.029,0,.009,-2.87),.27,'dagger');
      rod(head,trim,[-.216,.21,-.034],[.155,.185,-.049],.014);
      blossom(frame(head,0,.185,.143),trim,.051);
    }
    if(is('falcon','ember','ash','lion')){
      loft(body,id==='lion'?under:0xb2231b,[[.219,.293,.223],[.274,.313,.22],[.352,.228,.184]],16,(x,y,z,a,i)=>[x,y-(i===0?.082:.024)*Math.pow(Math.abs(cos(a)),6),z,.88+.11*cos(7*a)]);
      egg(body,id==='lion'||id==='ash'?trim:RED,0,.255,.211,.064,.061,.055);
    }
    if(id==='falcon'){
      egg(off,0xac261b,0,-.142,0,.09,.093,.091);
      hoop(off,gold,0,-.058,0,.041,.059,.009);
      tassel(frame(off,.058,-.161,.049),gold,.11,.021);
      const p=frame(cape,0,-.238,-.163,0,0,-.806);
      rod(p,wood,[0,-.882,0],[0,.772,0],.023);
      tassel(frame(p,0,.78,0),RED,.18,.066);
      lozenge(p,steel,0,.879,0,.055,.165,.022);
    }
    function sabre(p,L,variant){
      const w=variant==='dagger'?.05:.075;
      rod(p,wood,[0,-.146,0],[0,.119,0],.026);
      rod(p,trim,[0,.071,0],[0,.116,0],.086,.089,10);
      egg(p,trim,0,-.141,0,.037,.047,.037,7);
      const q=frame(p,0,.114,0), curve=variant==='sun'?.177:.091;
      plate(q,steel,[[-w*.62,0],[w*.62,0],[w,L*.681],[curve,L],[-w*.86,L*.817],[-w,L*.552]],0,.021);
      for(const s of sides){
        cord(q,white,.008,[[-w*.527,0,.021*s],[-w*.741,L*.583,.026*s],[-w*.63,L*.781,.024*s],[curve*.92,L*.969,.009*s]]);
        if(variant==='sun')hoop(q,gold,0,L*.276,.029*s,.024,.024,.006,9);
      }
    }
    if(id==='arrow'||id==='sage')for(const s of sides){
      if(s<0&&id==='arrow')continue;
      const p=frame(hips,s*(girth+.073),-.012,.028,-2.798,0,-s*.076);
      rod(p,wood,[0,-.166,0],[0,.376,0],.033,.047);
      for(const y of [-.163,.022,.28,.39])rod(p,trim,[0,y,0],[0,y+.034,0],y===.022?.067:.047);
    }
    if(pole){
      // The entire shaft is rigid. All gripping wrists target this bone.
      const p=b.joint(body,'shaft',0,.181,.315);
      const base=id==='wolf'?1.068:id==='lion'?1.024:id==='oak'?.683:.849;
      rod(p,id==='oak'?iron:id==='lion'?0xaf5220:wood,[0,id==='oak'?-.676:-.838,0],[0,base,0],.024,id==='oak'?.035:.025,9);
      for(const y of [id==='oak'?-.669:-.851,id==='oak'?-.61:-.726,-.31,.254,.504,base-.1,base-.048])rod(p,trim,[0,y,0],[0,y+.039,0],.035,.036,9);
      const q=frame(p,0,base,0);
      if(id==='oak'){
        for(const s of sides){
          plume(q,steel,[[0,.046,0,.073,.03],[s*.124,.053,0,.061,.034],[s*.21,.135,0,.045,.028],[s*.243,.274,0,.003]],8);
          hoop(q,trim,s*.124,.006,0,.045,.059,.01,12);
        }
        rod(q,bronze,[0,-.131,0],[0,.053,0],.057,.087);
        plate(p,steel,[[-.04,-.623],[-.095,-.701],[0,-.737],[.095,-.701],[.04,-.623]],0,.029);
      }
      if(id==='knight'){
        const blade=frame(q,0,-.211,0);
        plate(blade,metal(0x467b62),[[0,-.045],[.123,.081],[.163,.219],[.075,.396],[-.193,.593],[-.049,.345],[-.062,.218],[-.181,.192],[-.097,.046]],0,.036,.038);
        for(const s of sides){
          plume(blade,white,[[.075,.036,s*.029,.013],[.143,.178,s*.034,.023],[.09,.333,s*.031,.032],[-.182,.581,0,.002]],6);
          scroll(blade,trim,0,.199,.074*s,.067,1);
          cord(blade,trim,.009,[[0,.148,.075*s],[.046,.257,.063*s],[-.057,.409,.042*s]]);
        }
        egg(blade,gold,0,.025,0,.103,.089,.06);
        tassel(frame(blade,-.075,.043,0),RED,.289,.054);
      }
      if(id==='wolf'){
        tassel(q,RED,.279,.086);
        plume(q,steel,[[0,-.054,0,.047],[.041,.089,0,.061,.027],[-.015,.191,0,.039,.025],[.021,.328,0,.003]],7);
      }
      if(id==='page'||id==='warden'){
        if(id==='page')for(const s of sides){
          plume(q,steel,[[s*.139,-.096,0,.002],[s*.091,.023,0,.037],[s*.099,.15,0,.028],[s*.15,.239,0,.002]],6);
          scroll(q,trim,s*.056,.012,.041,.036,s);
        }
        for(const s of sides){
          const dx=id==='page'?.105:.156;
          plume(q,steel,[[0,-.074,0,.027],[s*dx,.01,0,.033],[s*dx,.149,0,.026],[s*dx,.241,0,.002]],6);
        }
        lozenge(q,steel,0,.118,0,id==='page'?.082:.043,.243,.031);
        tassel(frame(q,0,-.047,0),id==='page'?RED:0x204178,.176,.051);
      }
    }
    if(bows||id==='moon'){
      const cross=id==='moon';
      const p=frame(main,0,0,cross?.131:0,0,0,cross?PI/2:0);
      const nock=cross?null:b.joint(main,'draw',0,0,-.205);
      const r=cross?.349:.612;
      for(const s of sides){
        const limb=frame(p,0,0,0,0,0,s<0?PI:0);
        plume(limb,id==='rime'?steel:wood,[[0,0,0,.029],[0,.31*r,.028,.032,.041],[0,.67*r,-.023,.027,.033],[0,.892*r,-.177,.022,.023],[0,r,-.153,.015,.015,trim]],7);
        rod(limb,trim,[0,.267*r,.021],[0,.382*r,.028],.039);
        rod(limb,IVORY,[0,r,-.153],[0,0,-.205],.005,.005,6,limb,nock||limb);
      }
      if(cross)rod(main,wood,[0,0,-.177],[0,0,.348],.041);
      rod(p,IVORY,[0,0,-.205],[0,0,.321],.009,.009,6,nock||p,p);
      rod(p,steel,[0,0,.292],[0,0,.421],.037,.001,5);
      if(bows){
        const bag=b.joint(body,'sling',.178,.138,-.248), quiver=frame(bag,0,0,0,.146,0,-.438);
        loft(quiver,wood,[[-.24,.071,.062,0,0,trim],[-.194,.079,.078],[.152,.097,.091],[.196,.099,.099,0,0,trim]],10);
        for(let i=-2;i<=2;i++){
          const dart=frame(quiver,.032*i,.176,-.012,0,0,-.114*i);
          rod(dart,wood,[0,0,0],[0,.238,0],.008);
          lozenge(dart,i%2?IVORY:belt,0,.179,0,.029,.081,.017);
        }
      }
    }
    if(is('thorn','ash','fang','veil','forge','tusk','swift'))for(const s of sides){
      if(is('veil','fang')&&s>0)continue;
      const p=arms[s].palm;
      if(id==='forge'){
        rod(p,wood,[0,-.203,0],[0,.469,0],.037);
        const q=frame(p,0,.338,0);
        plate(q,iron,[[-.078*s,-.074],[.109*s,-.096],[.246*s,-.216],[.31*s,-.019],[.264*s,.187],[.093*s,.107],[-.078*s,.091]],0,.053);
        plume(q,steel,[[.251*s,-.212,0,.014],[.301*s,-.084,0,.037,.031],[.31*s,.043,0,.042,.025],[.261*s,.188,0,.01]],6);
        rod(q,bronze,[0,-.113,0],[0,.113,0],.069);
        scroll(q,bronze,.139*s,.003,.059,.075,s);
      } else if(id==='tusk'){
        rod(p,iron,[0,-.17,0],[0,.728,0],.041,.018);
        for(let i=0;i<9;i++){
          const r=.065-.004*i,y=.094+.069*i;
          rod(p,i%3?steel:trim,[0,y,0],[0,y+.046,0],r,r*.75,6);
        }
        tassel(frame(p,0,-.154,0),RED,.143,.033);
      } else if(id==='swift'){
        hoop(p,0xb0824c,0,.013,0,.094,.142,.014);
        rod(p,iron,[0,.062,0],[0,.285,0],.021);
        for(const d of sides)plume(p,steel,[[0,.241,0,.017],[.087*d,.319,0,.029],[.144*d,.253,0,.015],[.123*d,.195,0,.002]],6);
      } else sabre(p,id==='veil'?.286:id==='fang'?.394:.523,id==='ash'?'sun':id==='veil'?'dagger':'snow');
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
        egg(q,0xd98d24,0,-.159,0,.135,.139,.135,12,7);
        egg(q,0xefad36,0,.008,0,.089,.112,.089);
        rod(q,wood,[0,.077,0],[0,.157,0],.031);
        tassel(frame(q,-.087,-.024,.031),RED,.21,.036);
        for(let i=-1;i<=1;i++)rod(main,steel,[.01*i,0,0],[.087*i,.284,0],.007,.003);
      }
    }
    if(id==='solar'){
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
      rod(main,wood,[0,-.176,0],[0,.117,0],.027);
      rod(main,trim,[-.126,.103,0],[.126,.103,0],.025);
      plate(main,steel,[[-.054,.11],[.054,.11],[.049,.726],[0,.839],[-.051,.726]],0,.018);
      for(let i=0;i<7;i++)lozenge(main,bronze,0,.19+.068*i,.029,.014,.027,.004);
      for(let i=-1;i<=1;i++)scroll(frame(cape,i*.23,-.316+.057*i,-.139),0xbcdedc,0,0,0,.163,i===0?1:-1);
    }
    if(id==='shen'){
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
    if(id==='falcon')egg(main,metal(0x58616c),0,.069,.025,.081);
    if(id==='ember'){
      const gun=frame(main,0,.165,-.066,PI/2);
      rod(main,wood,[0,-.081,0],[0,.141,0],.037);
      loft(gun,bronze,[[-.467,.069,.069],[-.386,.126,.126],[-.221,.144,.144],[.397,.118,.118],[.469,.151,.151],[.509,.15,.15]],16);
      rod(gun,soot,[0,.504,0],[0,.518,0],.101,.109,16);
      for(const y of [-.31,-.174,.279,.422])rod(gun,trim,[0,y,0],[0,y+.041,0],.151,.15,14);
      for(let i=0;i<7;i++)lozenge(main,shine(0xff8821),.073*cos(i*2),.316+.056*sin(i*2),-.426+.024*i,.013,.027);
    }
    return b.bake();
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

  function animator(id,j) {
    const {role,index}=F.heroes[id];

    const bow=bowIds.includes(id), pole=!!j.shaft, magic=role==='healer'||role==='mage';
    const dual=['thorn','tusk','forge','fang','ash','swift','veil'].includes(id);
    const blade=id==='frost'||id==='sage'||dual;
    // Solve in thorax space. Shoulder, pole direction and the two link lengths
    // determine the elbow circle. Select its outward/downward point on each side.
    const axisDown=V(0,-1,0), line=V(), upper=V(), lower=V(), offset=V(), direction=V();
    const grip=V(), qInv=new T.Quaternion();
    function solveGrip(k,s){
      const a=j['upperArm'+k], e=j['forearm'+k], hand=j['palm'+k];
      const L=-e.position.y, M=-hand.position.y;
      line.copy(direction).multiplyScalar(-s*.184).add(j.shaft.position).sub(a.position);
      const d=line.length();
      line.normalize();
      const run=(d*d+L*L-M*M)/(2*d);
      offset.set(s*.86,-1,-.54);
      offset.addScaledVector(line,-offset.dot(line)).normalize();
      upper.copy(line).multiplyScalar(run).addScaledVector(offset,Math.sqrt(Math.max(0,L*L-run*run)));
      lower.copy(line).multiplyScalar(d).sub(upper).normalize();
      a.quaternion.setFromUnitVectors(axisDown,upper.normalize());
      e.quaternion.setFromUnitVectors(axisDown,lower);
      hand.quaternion.copy(e.quaternion).invert().multiply(j.shaft.quaternion);
      e.quaternion.premultiply(qInv.copy(a.quaternion).invert());
    }
    const stride=role==='guard'?.22:magic?.196:.261;
    const inverse=new T.Quaternion();
    const armEuler=new T.Euler(0,0,0,'YXZ');
    const angle=new T.Quaternion(), axis=V(1,0,0);
    const held=V(), free=V(), rest=V(0,0,-.205);
    function hand(target,k){
      const upper=j['upperArm'+k], lower=j['forearm'+k];
      return target.copy(j['palm'+k].position).applyQuaternion(lower.quaternion)
        .add(lower.position).applyQuaternion(upper.quaternion).add(upper.position);
    }
    const weight=(u,rise,top,fall)=>smooth((u-rise)/(top-rise))*smooth((fall-u)/(fall-top));
    return function pose({time=0,walk=0,attack=-1,cast=-1,hit=0,dead=-1,seed=0,win=0}={}) {
      // Absolute-time sampling supports pauses, seeking and replay speed changes.
      const fall=smooth(dead), alive=1-fall;
      const t=time+seed*6.28+index*.831;
      const breath=sin(t*2.64)*alive, wave=sin(t*3.14)*alive;
      const beat=sin(time*11.4+seed*3.19);
      walk=clamp(walk)*alive; hit=clamp(hit)*alive; win=clamp(win)*alive;
      const u=cast>=0?cast:attack;
      const prep=weight(u,0,.248,.434)*alive;
      const strike=weight(u,.255,.45,.95)*alive;
      const follow=weight(u,.45,.603,1)*alive;
      const spell=cast>=0?strike:0;
      const cheer=win*(.87+.13*sin(t*8));
      const leap=win*Math.max(0,sin(t*8))*.14+(dual||pole?.14:.087)*weight(cast,.14,.346,.603)*alive;
      const ward=(role==='guard')?spell:0;
      const spin=id==='forge'&&cast>=0?TAU*smooth((u-.107)/.425):0;
      const reach=magic||bow?.076:dual?.294:.226;
      const sweep=(bow?.586:pole||dual?-.81:-.45)*prep+
        (bow?.48:pole?.25:.39)*strike+.24*follow;
      const drive=reach*strike-.083*prep;
      const spread=(role==='guard'||dual?.121:.079)+.032*strike;
      const step=.074*(1-walk)+beat*stride*walk+.126*strike;
      const extension=Math.abs(step)+Math.abs(drive*.57);
      const depth=Math.min(.729-(dual?.04:0)-.086*prep-.038*strike-.047*hit+.026*walk*beat*beat,
        .103+Math.sqrt(.674**2-spread**2-extension**2));
      const sway=.028*walk*beat+.011*breath;
      j.hips.position.set(sway,(depth+leap)*cos(fall*PI*.5)+.224*fall+(.039+(dual?.022:0))*sin(fall*PI),drive-.165*fall);
      j.hips.rotation.set(-1.51*fall,spin+sweep*.37,.11*hit+.11*fall,'YXZ');
      j.spine.rotation.set(
        (.037+(dual?.135:0))*alive+.126*walk+.019*breath-.224*prep+
        (magic||bow?.055:.23)*strike-.34*hit-.235*cheer-.24*ward+.192*fall,
        .63*sweep-(dual?.156:bow?.036:.093)*alive+.093*walk*beat,
        -.066*prep+.086*strike-.087*hit+.054*win*wave,'YXZ');
      j.head.rotation.set(-.356-.092*walk-(dual?.104:0)-.019*breath+
        -.073*strike-.053*prep-.172*cheer-.139*hit+(id==='wolf'?.768:.37)*fall,
        -.75*sweep+.062*wave-.051*walk*beat,
        .036*breath+.156*hit+.22*fall,'YXZ');
      if(j.beard)j.beard.rotation.x=.18*alive+.062*wave-.134*strike;
      // Flatten soft layers against the back as the torso rolls onto the board.
      j.locks.scale.z=1-.76*fall;
      j.hem.scale.z=1-.49*fall;
      j.cape.scale.z=1-.63*fall;
      j.locks.rotation.set(.042*wave+.24*walk+.26*strike-.153*prep-.28*fall,.087*wave,.09*breath-.32*sweep);
      const robe=['halo','solar','lyra','frost','rime'].includes(id);
      j.hem.rotation.set(robe?-.044-.194*walk-.205*prep-.113*strike-.05*fall:
        .053+.119*walk+.128*strike-.148*fall,-.247*sweep,.056*beat*walk);
      j.cape.rotation.set(.128+.062*wave+.42*walk+.224*strike-.13*prep-.454*fall,
        .143*breath-.427*sweep,.072*wave+.14*walk*beat);

      if(pole){
        const shaft=j.shaft;
        const thrust=['wolf','warden','lion'].includes(id);
        const rx=.018+.022*wave-.332*prep+(thrust?.973:.598)*strike+.024*cheer;
        const rz=id==='oak'?.124+.182*prep+.726*strike+.346*follow+.481*spell:
          (id==='lion'?1.258:1.018)+.174*prep+
          (thrust?.157:.39)*strike+.551*follow-.286*cheer+(thrust?-.297:.477)*spell;
        shaft.rotation.set(rx*alive,0,lerp(rz+.398*cheer,1.564,fall),'ZXY');
        direction.set(0,1,0).applyQuaternion(shaft.quaternion);
        shaft.position.set(.052*strike-.035*prep,.181+.139*prep+.099*strike+.227*cheer+.011*breath,.331+.052*strike);
        if(id==='oak'){
          shaft.position.set(-.493+.162*strike+.082*cheer,.141+.265*prep+.124*strike+.289*cheer,.18+.183*strike);
          shaft.position.addScaledVector(direction,-.184);
        }
        for(const s of sides){
          if(id==='oak'&&s>0)continue;
          const a=j[s<0?'upperArmR':'upperArmL'];
          grip.copy(shaft.position).addScaledVector(direction,-s*.184).sub(a.position);
          const reach=Math.sqrt(Math.max(0,.462**2-grip.x**2-grip.y**2));
          shaft.position.z=Math.min(shaft.position.z,reach+s*.184*direction.z);
        }
        solveGrip('R',-1);
        if(id!=='oak')solveGrip('L',1);
      }
      if(j.sling) j.sling.position.z=-.248+.137*fall;
      for(const s of sides) {
        const k=s<0?'R':'L', right=s<0;
        const leg=j['thigh'+k], shin=j['shin'+k], foot=j['foot'+k];
        // Two-link leg solve with stance and swing phases. The ankle offsets
        // in bind space are factored out before leveling the sole.
        const swing=Math.max(0,s*cos(time*11.4+seed*3.19));
        const lift=.168*walk*swing*swing+.137*prep*(right?0:1);
        const front=s*step-drive*.57;
        const down=depth-.013-.09-lift;
        const vertical=Math.hypot(spread,down);
        const distance=Math.min(.6741,Math.hypot(vertical,front));
        const bend=Math.acos(Math.min(1,(distance*distance-.348**2-.326**2)/(2*.348*.326)));
        const pitch=-Math.atan2(front,vertical)-Math.atan2(.326*sin(bend),.348+.326*cos(bend));
        leg.rotation.set(lerp(pitch+.026,.058*s,fall),0,s*Math.atan2(spread,down),'ZXY');
        shin.rotation.x=lerp(bend-.054,.164,fall);
        foot.quaternion.copy(leg.quaternion).multiply(shin.quaternion).invert();
        foot.quaternion.multiply(angle.setFromAxisAngle(axis,.372*walk*swing-.43*fall));

        if(pole&&(id!=='oak'||right))continue;
        const arm=j['upperArm'+k], elbow=j['forearm'+k], palm=j['palm'+k];
        let x=.067+s*.47*beat*walk, flex=.635, out=.32, twist=0;
        let rx=.021,ry=-.29,rz=-s*.215;
        if(bow){
          const aim=weight(u,0,.268,.951);
          if(right){
            x=-.39-.911*aim;
            flex=.866-.622*aim;
            out=.524-.412*aim; twist=.078+.226*aim;
            rx=-.297+.282*aim;ry=.846*(1-aim)-.541*aim;
            rz=.133+.329*aim+.401*spell;
          } else {
            x=-.323+1.034*prep-.131*strike;
            flex=1.256+1.114*prep-.451*strike;
            twist=-.769+.606*strike; out=.182+.52*strike;
          }

        } else if(id==='fang'&&!right){
          out=.437+.287*spell;flex=1.135+.464*spell;rx=.007;ry=-.526;rz=-.12;
        } else if(blade&&(right||dual)){
          const punch=right?strike:Math.max(spell,follow*.883);
          x=.026-1.384*punch+.556*prep;
          flex=1.047+.667*prep-.704*punch;
          out=.451+.836*prep-.32*punch+.484*spell;
          twist=s*.187*punch;
          rx=.453+1.297*punch-.928*prep;
          if(id==='thorn'||id==='sage'||id==='forge'||id==='ash'||id==='tusk'||id==='veil'||id==='fang'||id==='swift')rx+=1.71*Math.max(0,1-punch-prep);
          ry=-.26+(.212+s*.115)*punch;
          rz=-s*(.693+.22*prep-.691*punch);
          if(id==='forge'){rx+=.446*(1-punch-prep);ry=-.018;rz*=.6;}
        } else if(id==='sage'&&!right){
          flex=.876+.776*spell;
          out=.557;
        } else if(right&&id==='ember'){
          x=-.991-.36*prep+.535*strike;
          flex=1.936+.188*prep-.75*strike-.91*cheer;
          out=.892-1.46*cheer;
          rx=-.25*prep+.423*strike; ry=-.323+.287*strike; rz=.023;
        } else if(right&&id==='falcon'){
          x=-.137-.91*prep-1.384*strike;
          out=.77+.603*prep-.663*strike;
          flex=1.446+.862*prep-1.336*strike;
        } else if(right||id==='moon'){
          x=-.244-.124*prep-.97*strike-.67*spell;
          flex=(id==='sage'?.895:1.188)+.811*prep-.917*strike;
          out=.55+.258*prep+.229*spell;
          rx=.027-.391*prep+.395*strike;
          rz=.214+.124*prep-.257*strike;
          if(id==='shen'){rz=.941;rx=.39;flex=1.029+.451*prep;}
          if(id==='moon'){
            out=right?.517:.111;
            twist=right?.135:-1.076;ry=-.383+.317*strike;
            rx=.114-.209*strike;rz=.417-.321*strike;
          }
        } else{
          x+=.353*prep-1.131*strike-.421*spell;
          flex+=.753*prep-.31*strike;
          out+=.363*prep+.711*spell;
        }
        if(right&&['solar','halo','lyra','shen'].includes(id)){
          twist-=.569*strike+.397*cheer;
          if(id==='solar'){
            // Fan the command out to the side instead of across the eyes.
            twist-=.498*spell;
            rz+=.363+.524*spell;
            rx+=.669*spell;
          }
          if(id==='halo')rz+=.326*strike;
        }
        if(id==='lyra'&&!right)flex+=.826*spell;
        if(id==='frost'&&right){rx-=1.437*spell;rz+=.58*spell;}
        if(id==='shen'&&right)rz+=.475*spell;
        if(id==='forge')out-=.484*cheer;
        if(id==='falcon'&&right)rz+=.886*spell;
        x+=.044*wave+.237*hit-(right?.739:.692)*cheer;
        twist+=s*.522*cheer;
        out+=.041*breath+.458*hit+.939*cheer;
        arm.rotation.set(lerp(x,.033,fall),twist,s*lerp(out,.682,fall),'YZX');
        elbow.rotation.x=-lerp(flex,.257,fall);
        inverse.copy(arm.quaternion).multiply(elbow.quaternion).invert();
        armEuler.set(lerp(rx+.047*wave-.32*cheer,.028,fall),lerp(ry,id==='ember'?1.57:0,fall),
          lerp(rz,-s*1.434,fall));
        palm.quaternion.setFromEuler(armEuler).premultiply(inverse);
      }
      if(j.draw){
        inverse.copy(j.upperArmR.quaternion).multiply(j.forearmR.quaternion).multiply(j.palmR.quaternion).invert();
        const nock=hand(free,'L').sub(hand(held,'R')).applyQuaternion(inverse);
        j.draw.position.copy(rest).lerp(nock,weight(u,.048,.284,.45)*alive);
      }
    };
  }

  F.figure=function figure(id){
    if(!Object.hasOwn(palettes,id)) throw new RangeError('Unknown Folio figure '+id);
    let entry=bank.get(id);
    if(!entry){
      entry=sculpt(id);
      bank.set(id,entry);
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
    const pose=animator(id,joints);
    pose();
    if(!entry.unit){
      mesh.updateMatrixWorld(true);
      mesh.computeBoundingBox();
      entry.unit=1.65/mesh.boundingBox.max.y;
    }
    mesh.scale.setScalar(entry.unit);
    root.updateMatrixWorld(true);
    let released=false;
    return {root,pose,dispose(){
      if(released) return;
      released=true;
      root.removeFromParent();
      rig.dispose();
      mesh.material.dispose();
      if(--entry.users===0){
        entry.g.dispose();
        bank.delete(id);
      }
    }};
  };
})(globalThis);
