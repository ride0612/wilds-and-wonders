// Original Water Margin turnarounds calibrated in the same orthographic
// front, left and back views used by the UE inspection room.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const T=require('../../vendor/three.js');
const drawings=require('../Art/turnarounds.json');
// Stature, head count, facial length and temple, shoulder/hip half spans,
// build, hem drop and equipment scale. Measurements exclude hats and crests.
const dimensions={
  oak:    [1.91,7.02,1.01,191,.242,.124,1.12,.246,1.100],
  arrow:  [1.84,7.31,1.05,167,.200,.098,1.01,.321,.789],
  sage:   [1.69,7.34, .98,161,.154,.094, .92,.220,.847],
  thorn:  [1.88,7.26,1.05,175,.219,.102,1.05,.282,.882],
  knight: [1.94,7.32,1.05,180,.229,.109,1.05,.197,.985],
  solar:  [1.84,7.43,1.08,155,.173,.091, .98,.176,.808],
  lion:   [1.92,7.25,1.02,179,.224,.107,1.04,.212,.942],
  halo:   [1.77,7.10, .95,193,.200,.109,1.05,.184,.867],
  frost:  [1.86,7.45,1.05,159,.177,.092, .97,.176,.915],
  tusk:   [1.91,7.16,1.06,180,.228,.111,1.07,.237,.834],
  rime:   [1.81,7.44,1.01,160,.181,.091, .98,.218,.785],
  wolf:   [1.84,7.23,1.04,177,.201,.099,1.00,.226,.868],
  ember:  [1.87,7.17,1.01,184,.219,.106,1.04,.328,.832],
  forge:  [1.94,7.01,1.02,196,.249,.119,1.11,.340,.946],
  falcon: [1.79,7.35,1.02,163,.186,.091, .98,.302,.821],
  ash:    [1.73,7.42,1.01,153,.159,.094, .93,.235,.846],
  moon:   [1.78,7.36,1.01,159,.176,.088, .97,.294,.717],
  warden: [1.86,7.16,1.04,184,.224,.109,1.07,.331,.936],
  veil:   [1.75,7.42,1.02,165,.174,.089, .97,.402,.752],
  lyra:   [1.77,7.31,1.09,158,.174,.094, .99,.176,.847],
  fang:   [1.72,7.01, .93,194,.197,.119,1.07,.312,.880],
  shen:   [1.80,7.43,1.11,159,.177,.088, .97,.346,.745],
  swift:  [1.72,7.37,1.05,154,.162,.086, .95,.341,.796],
  page:   [1.87,7.31,1.03,171,.212,.096,1.03,.307,.933]
};
const profiles=Object.fromEntries(Object.entries(dimensions).map(([id,row])=>{
  const [height,heads,chin,temple,shoulder,hip,bulk,hem,tool]=row;
  const lady=['sage','ash','fang'].includes(id);
  const broad=['oak','forge','warden','halo','fang'].includes(id);
  const lean=['moon','ash','rime','lyra','swift','frost','solar'].includes(id);
  const eyes=temple*.001*(lady?.408:.386)*(broad?.908:lean?.916:.88);
  const unit=id==='wolf'?.905:id==='moon'?.935:(1.661+.335*(height-1.81))/height;
  const mirror=['sage','moon','wolf','lion','tusk'].includes(id);
  return [id,{height,heads,chin,eyes,shoulder,hip,unit,bulk,hem,tool,lady,broad,mirror}];
}));
function verifyAdult(id) {
  assert(profiles[id] && drawings[id],id+' requires a verified adult turnaround');
  const bytes=fs.readFileSync(path.join(__dirname,'../Art/Turnarounds',id+'.png'));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),drawings[id].sha256,
               id+' adult drawing changed. Review the front, profile and back before rebuilding.');
}
const vec=(...args)=>new T.Vector3(...args);
const clamp=v=>Math.max(0,Math.min(1,v));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const mix=(x,y,t)=>x+(y-x)*t;
const blend=(v,a,b)=>smooth((v-a)/(b-a));
const bell=(x,w)=>Math.exp(-((x/w)**2));
const yMap=(v,table)=>{
  let i=1;
  while(i<table.length-1 && v>table[i][0])++i;
  const [a,x]=table[i-1], [b,y]=table[i];
  return mix(x,y,(v-a)/(b-a));
};
const digit=/^(index|fingers|thumb)[RL]$/;
const hand=/^(palm|index|fingers|thumb)[RL]$/;
const hair=/^(beard|locks|brows)$/;
const head=/^(head|lids|brows|beard|locks)$/;
const shaft=/^(shaft|tuft|tuftEnd)$/;
const bolt=/^(bolt|catch)$/;
const opensGrip=id=>['wolf','page','lion','knight','warden','arrow','rime'].includes(id);
const exposedArm=(id,k)=>id==='veil'||id==='page'||id==='forge'||(id==='oak'&&k.endsWith('R'));

// Millimetres of zygomatic breadth, mandibular breadth, bridge depth,
// outer canthus rise, lip corner lift and brow incline at the outer third.
// All attachments use this same field, including the moving lid geometry.
const planes={
  oak:    [ 3, 7, 2,-1,  0, 0], arrow:  [ 2, 0, 3, 0, -1, 2],
  sage:   [-1, 2,-2, 1,  1,-2], thorn:  [ 3, 6, 1,-1,  1, 1],
  knight: [ 1, 5, 4, 1, -1, 2], solar:  [-2,-2, 3, 0,  1,-2],
  lion:   [ 1, 3, 2, 0,  0, 1], halo:   [ 2, 2, 1,-2,  1,-2],
  frost:  [-2,-1, 4, 1,  0, 1], tusk:   [ 1, 5, 3,-1, -1,-2],
  rime:   [-1, 2, 1, 0,  1,-1], wolf:   [ 2, 4, 2, 0, -1, 1],
  ember:  [ 3, 4, 1,-1,  2, 1], forge:  [ 5, 8, 0, 1, -2, 2],
  falcon: [ 1, 3, 0, 1,  0, 1], ash:    [-2, 1,-1, 0,  2,-1],
  moon:   [-1, 2, 0, 1,  1,-2], warden: [ 2, 3, 1,-1,  0, 2],
  veil:   [ 0, 1, 0, 0,  1,-2], lyra:   [-1, 1, 3,-1,  2,-2],
  fang:   [ 2, 1,-2,-1,  1, 0], shen:   [-1,-1, 2, 1, -1, 2],
  swift:  [ 0,-3, 3, 1,  2, 1], page:   [ 2, 5, 0, 0,  0, 1]
};

// Rest positions in author units. The crown is a point on the cranium and
// the chin lies under the mouth. Neither the beard nor the hat is a landmark.
function anatomy(id,src,detail) {
  const p=profiles[id], wolf=id==='wolf', h=p.height, bulk=p.bulk;
  const foot=.075, leg=(.539*h-foot)/(.785-.09);
  const ankle=foot+.008*leg, sole=ankle-foot, hip=foot+(.785-.09)*leg;
  const shoulder=sole+.817*h, spine=sole+.607*h;
  const headLength=h/p.heads;
  const originalFaceScale=p.broad?.946:.966;
  const oldChin=(-.016-.178*p.chin)*originalFaceScale, oldCrown=.199*originalFaceScale;
  const sy=headLength/(oldCrown-oldChin), crown=sole+h, chin=crown-headLength;
  const skull=crown-oldCrown*sy;
  const arm=.18*h, fore=.166*h;
  const weapon=id==='moon'?vec(.385,.65,.717):src.shaft?vec(.684*bulk,p.tool,.684*bulk):vec(p.tool,p.tool,p.tool);
  const fist=(p.lady?.678:.741)*bulk;
  const dst={ world:vec(), hips:vec(0,hip,0), spine:vec(0,spine,0), head:vec(0,skull,.015) };
  const trunk=[[.785,hip],[.86,spine],[1.168,shoulder],[1.265,shoulder+.066],[1.359,chin+.041]];
  const top=y=>yMap(y,trunk);
  const waist=[[.785,hip],[.843,spine-.023],[.86,spine],[.891,spine+.045]];
  const drape=[[.306,sole+h*p.hem],[.785,hip],[.843,spine-.023],[.86,spine]];
  const hem=y=>yMap(y,drape);
  const faceX=wolf?.501:id==='moon'?.515:sy*(p.lady?.732:p.broad?.774:.79);
  const faceZ=sy*(p.lady?.87:.892);
  const [cheek,angle,bridge,canthus,smile,arch]=planes[id].map(v=>v*.001);
  const customFace=wolf||id==='moon';
  const bareLip=['rime','falcon','veil','page','thorn','sage','ash','fang','swift'].includes(id);
  const close=detail ? (customFace ? 1 : bareLip ? (p.lady ? .68 : .84) : 0) : 0;
  const youthful=['page','swift','rime','moon','falcon','veil'].includes(id);
  const round=['oak','forge','warden','wolf'].includes(id);
  const ala=round?.022:p.lady?.0163:youthful?.0185:.0205;
  const orbitX=customFace?(wolf?.060:.056):p.eyes;
  const portraitY=y=>customFace?y:(y+.015)/(originalFaceScale*p.chin)-.015;
  function portrait(v,dye) {
    // Use one continuous coordinate field for skin, socket rims, eye whites,
    // pupils and moving lids. Narrow the opening without moving its centre.
    let {x,y,z}=v.clone().sub(src.head);
    const sign=Math.sign(x), ax=Math.abs(x), t=ax-p.eyes;
    const front=blend(z,.063,.123), orbit=front*bell(t,.059)*bell(y+.016,.038);
    const jaw=front*blend(-y,.055,.145);
    const forehead=blend(y,.054,.165);
    const upper=blend(y,.108,.261);
    const strands=blend(-z,.068,.205);
    let xx=(x-.19*sign*t*orbit)*faceX;
    xx*=1-(wolf?.048:.078)*jaw;
    xx+=sign*blend(ax,.018,.108)*(angle*bell(y+.126,.064)+cheek*bell(y+.057,.037))*blend(z,-.04,.052);
    let yy=(y-.277*(y+.0155)*orbit)*sy+canthus*orbit*blend(ax,.045,.094);
    let zz=z*faceZ;
    // Preserve the nasal bridge and lips in profile as the orbital plate
    // recedes. Two overlapping cheek planes break the spherical silhouette.
    zz+=front*((.0064+bridge)*bell(x,.024)*bell(y+.034,.058)-
          .0071*bell(t,.041)*bell(y+.009,.018)+
          .0045*bell(t+.003,.056)*bell(y-.013,.018)+
          .0057*bell(ax-.090,.042)*bell(y+.048,.024)-
          .0041*bell(ax-.086,.042)*bell(y+.092,.034)+
          .005*bell(x,.045)*bell(y+.155,.023));
    const mouth=bell(y+.114,.026)*front;
    yy+=mouth*(smile-.0035)*blend(ax,.014,.051);
    zz+=mouth*.0022*bell(x,.046);
    if(close&&z>.061&&y<.079&&y>-.208) {
      // Carry the ala, columella and philtrum through the same smooth field
      // as the lip, nostril rims and facial hair so no feature floats.
      const level=portraitY(y);
      const face=close*blend(z,.061,.137)*blend(z,.259,.214)*blend(level,.079,.048)*blend(level,-.208,-.165);
      const nose=.0034*bell(ax-ala,.0108)*bell(level+.078,.0105)
          -.0022*bell(ax-ala*1.57,.009)*bell(level+.081,.019)
          +.0013*bell(x,.007)*bell(level+.088,.007)
          -.0022*bell(x,.028)*bell(level+.094,.0067)
          -.0027*bell(x,.017)*bell(level+.038,.031)
          +.0014*bell(x,.015)*bell(level+.072,.011);
      const centre=.00051*bell(ax-.008,.0064)*bell(level+.104,.009)
          -.00029*bell(x,.0068)*bell(level+.102,.009)
          +.0016*bell(x,.023)*bell(level+.126,.008)
          -.0017*bell(x,.033)*bell(level+.136,.008);
      const eye=ax-orbitX;
      const roll=bell(eye,.035)*bell(level+.030-.102*eye,.007);
      const pad=bell(ax-.078,.047)*bell(level+.051-.34*(ax-.078),.026);
      const hollow=bell(ax-.085,.034)*bell(level+.087-.38*(ax-.078),.026);
      const fold=bell(ax-.034+.52*(level+.081),.008)*bell(level+.094,.019);
      const socket=bell(eye,.045)*bell(level+.006-.16*eye,.019);
      zz+=face*(nose+centre+(wolf?1:.72)*(.00085*roll+.0017*pad-.0017*hollow-.0011*fold-.0012*socket));
      yy+=face*(.0026*bell(x,.035)*bell(level+.078,.016)-.0007*bell(x,.032)*bell(level+.113,.008));
    }
    if(dye==='brows') {
      const root=blend(ax,.018,.053), tail=blend(ax,.061,.111);
      const skew=sign*(wolf?.00165:.00089);
      yy=sy*(.018+(y-.013)*(p.broad?.598:.532))+.002*(1-root)+
         arch*root+skew*bell(ax-.056,.044)-.0028*tail;
      xx*=.968+.037*tail;
      zz+=.0011;
    }
    if(dye==='moustache') {
      const root=blend(ax,.001,.041), tail=blend(ax,.052,.108);
      yy+=(.001+.0012*sign)*root-.0016*tail;
      zz+=.0018*root+.0007*Math.sin(x*235);
      if(wolf&&close) {
        const arch=blend(ax,.080,.038);
        yy-=arch*(.0027+.00085*Math.sin(x*128)+.11*(y+.101));
        zz-=.0021*arch;
      }
    }
    // Headwear and locks have their own transverse proportions. Retain
    // generous fur and fabric clearances outside the temples.
    const outer=blend(Math.max(ax,Math.abs(z)),.153,.247);
    const cap=wolf?Math.max(upper,outer*forehead):upper;
    xx*=1+cap*(wolf?.19:.115)+strands*.038;
    zz*=1+cap*(wolf?.073:.037);
    yy-=upper*Math.max(0,y-.185)*(wolf?.189:.196);
    if(wolf) {
      yy-=.041*outer*blend(z,.068,.379);
      yy-=.019*upper;
      xx*=1+.059*outer;
    }
    if(dye==='locks') {
      const length=blend(-y,.148,.363);
      yy-=length*(wolf?.063:.01);
      zz-=.017*length;
    }
    // In the approved front plates the snow tuft and the white flower are
    // on the viewer's left. Mirror the complete head attachment group.
    return dst.head.clone().add(vec(p.mirror?-xx:xx,yy,zz));
  }
  for(const side of ['R','L']) {
    const n=side==='R'?-1:1;
    dst['thigh'+side]=vec(n*p.hip,hip-.013*leg,0);
    dst['shin'+side]=vec(n*p.hip,hip-.361*leg,.009*leg);
    dst['foot'+side]=vec(n*p.hip,ankle,0);
    dst['upperArm'+side]=vec(n*p.shoulder,shoulder,0);
    dst['forearm'+side]=vec(n*p.shoulder,shoulder-arm,0);
    dst['palm'+side]=vec(n*p.shoulder,shoulder-arm-fore,0);
  }
  for(const [k,v] of Object.entries(src)) {
    if(dst[k]) continue;
    if(head.test(k))dst[k]=portrait(v,k);
    else if(k==='hem')dst[k]=vec(0,hem(v.y),v.z*.711);
    else if(k==='cape')dst[k]=vec(0,top(v.y),v.z*.713);
    else if(k==='shaft')dst[k]=dst.spine.clone().add(vec(0,.221,.382));
    else if(k==='tuft'||k==='tuftEnd')dst[k]=v.clone().sub(src.shaft).multiply(weapon).add(dst.shaft);
    else if(digit.test(k)) {
      const parent='palm'+k.slice(-1);
      dst[k]=v.clone().sub(src[parent]).multiplyScalar(fist).add(dst[parent]);
    } else if(bolt.test(k)||k==='draw')dst[k]=v.clone().sub(src.palmR).multiply(weapon).add(dst.palmR);
    else if(k==='sling')dst[k]=v.clone().sub(src.spine).multiply(vec(.845,1.23,.703)).add(dst.spine);
    else throw Error(id+' missing adult attachment '+k);
  }
  const longRobe=['solar','frost','lyra'].includes(id);
  function point(v,k,isEquipment=false,neck=false,whiskers=false,skin=false) {
    const {x,y,z}=v, suffix=k.slice(-1);
    const relative=(name,scale)=>v.clone().sub(src[name]).multiply(scale).add(dst[name]);
    if(neck) {
      const t=blend(y,1.17,1.36);
      const sternum=bell(Math.abs(x)-.049,.018)*blend(z,.011,.067);
      return vec(x*mix(.647,p.broad?.631:.583,t)*bulk,top(y),
                 z*.628*bulk+.0027*sternum+.003*t);
    }
    if(head.test(k)) return portrait(v,whiskers?'moustache':k);
    if(k==='spine') {
      const collar=blend(y,1.107,1.278);
      const ribs=blend(y,.892,1.096);
      const width=mix(wolf?.742:p.lady&&!p.broad?.628:.695,wolf?.846:.765,ribs);
      const clavicle=bell(y-1.158,.064)*blend(Math.abs(x),.089,.184);
      const lining=id==='forge'&&skin?blend(Math.abs(x),.092,.171)*blend(y,.956,1.043):0;
      return vec(x*(width+.043*clavicle-.105*lining)*bulk,top(y),z*(mix(.718,.66,collar)-.261*lining)*bulk);
    }
    if(k==='hips')return vec(x*(wolf?.722:.68)*bulk,y<.785?hem(y):yMap(y,waist),z*.712*bulk);
    if(k==='cape') {
      const drop=blend(y,1.133,.400);
      const span=x/(.39+.138*drop), gather=blend(1.19-y,.009,.208);
      const fold=.5+.5*Math.cos(15.3*span+1.69*drop+.37*Math.sin(y*8.3));
      const scoop=.49+.51*Math.cos(21*y-6*span*span+1.3*Math.sin(6*x));
      return vec(x*mix(.776,.716,drop)*bulk,
                 yMap(y,[[.215,h*.213],[1.188,top(1.188)]])+
                   gather*(.044*span*span-.025*fold*drop),
                 z*.676*bulk-gather*(.021*fold+.014*scoop*(1-drop)));
    }
    if(k==='hem') {
      const flare=blend(y,.86,.34);
      const pleat=Math.sin(8*Math.atan2(z,x)+.83*flare)+.38*Math.sin(49*x+8*y);
      const gathers=.014*pleat*blend(.836-y,.006,.14);
      const extra=longRobe?blend(.835-y,.009,.114)*(.053+.145*bell(y-.712,.174)):0;
      return vec(x*(mix(.713,wolf||p.lady?.790:.724,flare)+gathers+extra)*bulk,hem(y)+.005*pleat*flare,
                 z*(mix(.706,.642,flare)+gathers+extra*.46)*bulk);
    }
    if(k.startsWith('thigh')||k.startsWith('shin')) {
      const knee=bell(y-.465,.081), angle=Math.atan2(z,x-src[k].x);
      const tuck=knee*(.054+.067*Math.sin(104*y+2.7*Math.sin(2*angle+.44)));
      const width=mix(.610,.717,blend(y,.232,.564))+tuck;
      const under=longRobe?1-.35*blend(y,.327,.568):1;
      return relative(k,vec(width*bulk*under,leg,(.744+tuck)*bulk*under));
    }
    if(k.startsWith('foot')) {
      const toe=blend(z,.065,.203), instep=blend(y,.018,.116);
      const out=relative(k,vec((wolf?.553:.569)*(1-.14*toe)*bulk,foot/.09,.876*bulk));
      out.y+=.009*toe*toe-.027*toe*instep;
      out.z-=.018*toe*instep;
      return out;
    }
    if(k.startsWith('upperArm')) {
      const cap=blend(y,1.148,1.203);
      const t=(src[k].y-y)/.241, bare=exposedArm(id,k);
      const u=Math.atan2(v.z,(x-src[k].x)*Math.sign(src[k].x));
      const crease=bell(t-.84,.24)*Math.sin(34*t+2.1*Math.cos(2*u+.7));
      const cut=bare?.089*bell(t-.113,.215)+.047*bell(t-.597,.22)-.077*bell(t-.834,.152):
                      .048*crease+.017*Math.sin(5*u+2.6*t);
      const q=relative(k,vec((.718+cut)*bulk,mix(arm/.241,.594,cap),(.748+cut)*bulk));
      if(bare) {
        q.z+=.019*bell(t-.577,.207)*blend(z,-.028,.051);
        q.x+=Math.sign(src[k].x)*(.008*bell(t-.149,.259)-.005*bell(t-.593,.204));
      }
      q.x-=Math.sign(x)*.009*bell(y-1.173,.044);
      if(id==='forge'&&skin) {
        const inside=blend(y,1.046,1.093);
        q.x=mix(q.x,dst[k].x,.31*inside);
        q.z*=1-.31*inside;
        q.y-=.029*inside;
      }
      return q;
    }
    if(k.startsWith('forearm')) {
      const t=(src[k].y-y)/.224;
      const roll=bell(t-.176,.163)*Math.sin(38*t+2.4*Math.atan2(v.z,x-src[k].x));
      const width=exposedArm(id,k)||id==='sage'?.063*bell(t-.187,.184):.034*roll;
      return relative(k,vec((.677+width)*bulk,fore/.224,(.706+width)*bulk));
    }
    if(hand.test(k))return relative('palm'+suffix,isEquipment?weapon:vec(fist,fist,fist));
    if(bolt.test(k)||k==='draw')return relative('palmR',weapon);
    if(k==='sling')return relative('sling',vec(.8,.934,.853));
    if(shaft.test(k))return relative('shaft',weapon);
    if(k==='world')return v.clone();
    throw Error(id+' unknown vertex '+k);
  }
  return {src,dst,point,weapon,leg,arm,fore,chin,crown,sole,close,customFace,orbitX,ala,portraitY};
}

function surfaces(mesh,id,plan,features) {
  const a=mesh.geometry.attributes, b=mesh.skeleton.bones.map(v=>v.name);
  if(id==='frost'||id==='lyra') {
    // The original rigid brocade plate is a separate run on the hem.
    // Refit its trim to the continuous robe surface after skinning.
    plan.panel=new Uint8Array(a.position.count);
    for(let i=0;i<a.position.count;) {
      if(b[a.skinIndex.getX(i)]!=='hem'){i++;continue;}
      const start=i;
      let front=true;
      while(i<a.position.count&&b[a.skinIndex.getX(i)]==='hem') {
        front&&=Math.abs(a.position.getX(i))<.125&&a.position.getZ(i)>.18;
        i++;
      }
      if(front)plan.panel.fill(1,start,i);
    }
  }
  const alpha=new Uint8Array(a.position.count);
  const wings=plan.wings=[];
  const fringe=new Set();
  if(plan.close&&plan.customFace)for(const f of features)if(f.type==='moustache') {
    // The main plume, its second sweep and the fine highlight have 12
    // matching cross sections with 9, 7 and 4 points around each section.
    for(let i=f.indices[0];i<f.indices[0]+12*(9+7+4);i++)fringe.add(i);
  }
  const wolf=id==='wolf';
  const gown=['solar','frost','lyra'].includes(id);
  for(let i=0;i<alpha.length;i++) {
    const k=b[a.skinIndex.getX(i)], secondary=b[a.skinIndex.getY(i)];
    const skin=a.shelter.getY(i);
    const prop=hand.test(k) && skin<.12;
    const v=vec().fromBufferAttribute(a.position,i), n=vec().fromBufferAttribute(a.normal,i);
    const neck=k==='spine'&&((secondary==='head'&&a.skinWeight.getY(i)>0)||
      (v.y>=1.168&&skin>.54&&Math.abs(v.x)<.128&&Math.abs(v.z)<.105));
    const c=vec().fromBufferAttribute(a.color,i), p=v.clone().sub(plan.src.head);
    const ax=Math.abs(p.x), ink=c.x+c.y+c.z;
    // Each alar guide is a five-ring ellipsoid with nine points per ring.
    // The original face shadow has a skin coefficient of 0.64, stored as UNORM8.
    if(plan.close&&!plan.customFace&&k==='head'&&p.z>.149&&ax<.033&&p.y<-.067&&p.y>-.096&&
       Math.abs(skin-.64)<.002&&c.x<.24)wings.push(i);
    const whiskers=plan.close&&plan.customFace?fringe.has(i):k==='head' && skin<.1 && ink<.127 && p.y<-.081 && p.y>-.162 &&
          ax>.007&&ax<.122&&p.z>.094 && Math.abs(p.y+.119)+ax>.056;
    const f=u=>plan.point(u,k,prop,neck,whiskers,skin>.49);
    const q=f(v);
    // Transport the sculpt's original normals using the local Jacobian.
    // Rebuilding normals from triangles would flatten the raised eyelid rim.
    const diff=d=>f(v.clone().add(d)).sub(q);
    const x=diff(vec(.0001,0,0)),y=diff(vec(0,.0001,0)),z=diff(vec(0,0,.0001));
    const next=vec().crossVectors(y,z).multiplyScalar(n.x)
        .addScaledVector(vec().crossVectors(z,x),n.y)
        .addScaledVector(vec().crossVectors(x,y),n.z);
    if(profiles[id].mirror&&head.test(k))next.negate();
    if(next.lengthSq()>1e-24)next.normalize();
    else next.copy(n);
    if(neck) {
      const h=q.y-plan.dst.upperArmL.y;
      const slope=.019-.024*blend(h,.016,.089);
      next.lerp(vec(q.x,slope,q.z-.004).normalize(),.83).normalize();
      // Unify the jaw shadow and the skin on the six successive throat
      // loops. A baked, high-contrast rim would still turn with the neck.
      c.multiplyScalar(yMap(h,[[0,1.57],[.032,1.184],[.056,.763],[.081,1.096],[.101,.994],[.13,.91]]));
    }
    a.position.setXYZ(i,q.x,q.y,q.z);
    a.normal.setXYZ(i,next.x,next.y,next.z);
    if(id==='forge'&&k.startsWith('shin')&&q.y<.203) {
      // Li Kui's wide gait flexes the tongue across the instep. Share only
      // the lowest boot folds with the foot. Plant and sole stay untouched.
      const wrap=.221*blend(q.y,.203,.095);
      if(a.skinWeight.getX(i)===1) {
        a.skinIndex.setY(i,b.indexOf('foot'+k.slice(-1)));
        a.skinWeight.setXY(i,1-wrap,wrap);
      }
    }
    // Keep the scholar robe on the same knee as its embroidery while
    // striding. The central fold shares the motion of the two legs.
    if(gown&&(k.startsWith('thigh')||k.startsWith('shin'))) {
      // Ease the hidden trouser leg into the surrounding cloth near the
      // knee, leaving the pelvis, ankle and foot contacts untouched.
      const inside=.294*blend(q.y,.267,.488)*blend(q.y,.891,.69);
      if(inside>0) {
        assert.equal(a.skinWeight.getW(i),0,id+' undergarment needs a free skin slot');
        for(let j=0;j<3;j++)a.skinWeight.array[i*4+j]*=1-inside;
        a.skinWeight.setW(i,inside);a.skinIndex.setW(i,b.indexOf('hem'));
      }
    }
    if(k==='hem'&&gown&&v.y<.817) {
      const drop=plan.dst.hips.y-q.y, leg=blend(drop,-.048,.143)*.952;
      const portion=blend(q.x,-.152,.152), nearest=q.x>0?'L':'R';
      const shin=leg*blend(drop,.36,.829)*.628*blend(Math.abs(q.x),.006,.132);
      a.skinIndex.setXYZW(i,b.indexOf('hem'),b.indexOf('thighL'),b.indexOf('thighR'),b.indexOf('shin'+nearest));
      a.skinWeight.setXYZW(i,1-leg,(leg-shin)*portion,(leg-shin)*(1-portion),shin);
    }
    const face=blend(p.z,.074,.126), mask=blend(skin,.22,.79);
    const fibres=hair.test(k) || (k==='head' && p.y<.145 && ink<.123 && skin<.24 &&
                  (p.y>.042||p.y<-.068||ax>.122));
    alpha[i]=Math.round(127.5*(1+(fibres?1:-mask)));
    if(fibres) {
      const fleck=.5+.5*Math.cos(287*p.x+8*Math.sin(17*p.y)+49*p.z);
      const sheen=bell(p.y+.112,.144)*(.51+.49*Math.max(0,next.z));
      c.multiplyScalar(.84+.25*fleck+.21*sheen);
      if(wolf) c.addScaledVector(vec(.014,.012,.010),fleck*sheen);
      if(k==='beard'||k==='head'&&p.y<-.084) {
        const tuft=bell(p.y+.164,.136)*blend(p.z,.025,.112);
        const brush=.49+.31*Math.sin(575*p.x+34*p.y)+.2*Math.cos(308*p.x-74*p.y);
        c.addScaledVector(vec(.021,.012,.009),tuft*(.33+brush));
        c.multiplyScalar(1+.14*tuft*Math.sin(417*p.x+51*p.y));
      }
    }
    if((k==='head'||k==='lids') && skin>.16 && face>0) {
      const socket=bell(ax-profiles[id].eyes,.041)*bell(p.y+.006,.024);
      const ridge=bell(ax-.051,.059)*bell(p.y-.018,.014);
      const brow=bell(p.x,.016)*bell(p.y-.011,.024);
      const lips=bell(p.x,.047)*bell(p.y+.117,.011);
      const jaw=blend(-p.y,.077,.166)*blend(ax,.126,.061);
      const cheeks=bell(ax-.087,.047)*bell(p.y+.054,.029);
      c.multiplyScalar(1+face*(.061*ridge-.241*socket-.073*jaw-(wolf?.227:.081)*brow));
      c.x*=1+.05*cheeks;
      if(!wolf) {
        c.x*=1+face*(.103*lips+.029*cheeks);
        c.y*=1-face*.236*lips;
        c.z*=1-face*.131*lips;
      }
    }
    if(mask>0&&!wolf)c.multiplyScalar(1-.129*mask);
    if(plan.close&&(k==='head'||k==='lids')&&skin>.15&&face>0&&p.y<.077&&p.y>-.175) {
      const y=plan.portraitY(p.y), eye=ax-plan.orbitX, ala=plan.ala;
      const t=plan.close*face*blend(p.z,.238,.203)*blend(y,.077,.045)*blend(y,-.175,-.142);
      const plane=bell(ax-.078,.044)*bell(y+.050-.35*(ax-.078),.022);
      const cheek=bell(ax-.091,.041)*bell(y+.063-.35*(ax-.078),.026);
      const jaw=bell(ax-.086,.051)*bell(y+.097-.51*(ax-.089),.031);
      const roll=bell(eye,.033)*bell(y+.029-.114*eye,.0064);
      const rim=bell(eye,.036)*bell(y+.038-.104*eye,.008);
      const inner=bell(eye+.029,.015)*bell(y+.013,.014);
      const lid=bell(eye,.041)*bell(y-.001-.16*eye,.009);
      const tip=bell(p.x,.015)*bell(y+.072,.011);
      const wing=bell(ax-ala,.011)*bell(y+.079,.011);
      const nostril=bell(ax-ala*.88,.011)*bell(y+.088,.0068);
      const seam=bell(ax-ala*1.51+.35*(y+.080),.0086)*bell(y+.082,.014);
      const philtrum=bell(p.x,.007)*bell(y+.103,.012);
      const bow=bell(ax-.009,.0058)*bell(y+.105,.011);
      const lip=bell(p.x,.034)*bell(y+.124,.005);
      const under=bell(p.x,.028)*bell(y+.136,.006);
      const warmth=.16*cheek+.35*wing+.19*tip+.32*inner+.27*rim+.37*lip+.34*nostril;
      const tone=.057*plane-.108*jaw+.061*roll-.082*rim-.133*inner+.12*lid+
           .103*tip+.092*wing-.22*nostril-.134*seam-.068*philtrum+.032*bow+.16*lip-.144*under;
      c.x*=1+t*(tone+.068*warmth);
      c.y*=1+t*(tone-.118*warmth+.039*cheek);
      c.z*=1+t*(tone-.089*warmth+.057*jaw+.069*rim+.047*cheek);
      // Shorten the curved recess under the ala on the two custom heads.
      if(plan.customFace&&k==='head'&&ax>.007&&ax<.028&&y<-.081&&y>-.096&&p.z>.154&&c.x<.17&&skin>.42) {
        const dx=ax-(wolf?.0178:.0163);
        const narrow=.67*bell(dx,.007);
        const onSide=Math.sign(q.x);
        a.position.setXYZ(i,q.x+onSide*.24*dx,q.y-.00052+.154*dx,q.z-.00014);
        c.addScaledVector(vec(.158,.073,.049),.96-narrow);
        const toward=vec(.18*onSide,-.52,.78).normalize();
        next.lerp(toward,.49).normalize();
        a.normal.setXYZ(i,next.x,next.y,next.z);
      }
    }
    if(k.startsWith('upperArm')) {
      const h=(plan.src[k].y-v.y)/.241;
      const groove=bell(h-.32,.067)*(.45+.55*blend(Math.abs(v.x-plan.src[k].x),.022,.093));
      if(exposedArm(id,k)) {
        c.multiplyScalar(1+.061*bell(h-.54,.22)-.132*groove-.113*bell(h-.914,.126));
        if(mask>.5)c.y*=1-.064*bell(h-.82,.22);
      } else if(mask<.22)c.multiplyScalar(1-.131*groove+.067*Math.sin(25*h+19*v.z));
    }
    if(wolf&&k==='spine'&&Math.abs(q.x)>.134&&q.y>1.23&&c.z>c.x*.86&&mask<.15) {
      // Break up the broad white shoulder cap into a shaded cloth base.
      const frost=blend(c.x+c.y+c.z,.146,.857);
      c.multiplyScalar(1-.733*frost);
      c.x+=.012*frost;
    }
    if(k==='brows') {
      // Feather the roots into the brow ridge and stagger short hairs.
      const root=1-blend(ax,.019,.041), fade=blend(ax,.078,.112);
      c.multiplyScalar(1.44+.48*Math.sin(ax*402-p.y*157));
      c.addScaledVector(vec(.043,.018,.012),.21+.66*root+.46*fade);
    }
    if(k==='spine'&&wolf&&c.x>3*c.y)c.multiplyScalar(.81);
    if(k==='head'&&wolf&&p.y>.126&&c.x>3*c.y)c.multiplyScalar(.745);
    // Push dye and metal apart in value without replacing the authored
    // colour boundaries, embroidery or areas of snow on the cape.
    if(k==='hem'||k==='cape'||k==='spine') {
      const crease=.5+.5*Math.sin(106*v.x+15*Math.sin(v.y*2.21)+52*v.z);
      const cloth=(1-mask)*(1-blend(a.lacquer.getX(i),.12,.54));
      c.multiplyScalar(1+cloth*(.039*crease-.021));
      if(k==='cape')c.multiplyScalar(1+cloth*(.079*Math.sin(44*v.x+1.74*v.y)-.066));
      if(wolf&&k==='cape')c.addScaledVector(vec(.021,.011,.007),cloth*.59);
    }
    if(!wolf&&mask<.17&&!fibres&&!head.test(k)&&!hand.test(k)) {
      // Earth and indigo dyes retain their local colours under the court
      // lights. Use a lower chroma on large areas than on gilded fittings.
      const cloth=1-blend(a.lacquer.getX(i),.11,.47);
      const value=.26*c.x+.59*c.y+.15*c.z, saturation=Math.max(c.x,c.y,c.z)-Math.min(c.x,c.y,c.z);
      const age=blend(saturation,.054,.59)*(.18+.16*cloth);
      c.lerp(vec(1.05*value,value,.925*value),age);
      c.multiplyScalar(1-.084*age-.074*cloth);
    }
    a.color.setXYZ(i,c.x,c.y,c.z);
  }
  const index=mesh.geometry.index.array;
  for(let i=0;i<index.length;i+=3) {
    const flip=profiles[id].mirror&&head.test(b[a.skinIndex.getX(index[i])]);
    if(flip) [index[i+1],index[i+2]]=[index[i+2],index[i+1]];
  }
  mesh.geometry.setAttribute('surfaceClass',new T.Uint8BufferAttribute(alpha,1,true));
  mesh.geometry.computeBoundingBox();
  mesh.geometry.computeBoundingSphere();
}

function fitFigure(rig,id,detail,features=[]) {
  assert(profiles[id],id+' missing body measurements');
  const mesh=rig.root.children[0], sk=mesh.skeleton;
  if(!detail) {
    const geo=mesh.geometry=mesh.geometry.clone(), release=rig.dispose;
    rig.dispose=()=>{geo.dispose();release();};
  }
  const bones=Object.fromEntries(sk.bones.map(b=>[b.name,b]));
  const src=Object.fromEntries(sk.bones.map((b,i)=>[b.name,
    vec().setFromMatrixPosition(sk.boneInverses[i].clone().invert())]));
  const model=anatomy(id,src,detail);
  surfaces(mesh,id,model,features);
  finishModel(mesh,id,model,detail,features);
  // Hua Rong holds the bow on the left. Reflect the articulated figure as
  // one piece, including the quiver, and keep the triangles front facing.
  if(id==='rime') {
    const idx=mesh.geometry.index.array;
    for(let i=0;i<idx.length;i+=3) [idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]];
  }
  const local=(origins,b)=>origins[b.name].clone().sub(origins[b.parent.name]||vec());
  rig.sourceBind=sk.bones.map(b=>local(src,b));
  rig.adult=model;
  const target=sk.bones.map(b=>local(model.dst,b));
  for(const [i,b] of sk.bones.entries()) {
    const p=model.dst[b.name];
    sk.boneInverses[i].makeTranslation(-p.x,-p.y,-p.z);
  }
  mesh.scale.setScalar(profiles[id].unit);
  for(const edge of rig.edges) {
    edge.tip=edge.tip.clone().multiply(model.weapon);
    edge.guard=edge.guard.clone().multiply(model.weapon);
  }
  const base=rig.pose;
  rig.pose=(pose={})=>{
    for(const [i,b] of sk.bones.entries()) {
      b.position.copy(rig.sourceBind[i]);
      b.quaternion.identity();
      b.scale.setScalar(1);
    }
    base(pose);
    if(pose.profile) {
      const q=bones.hips.quaternion.clone().multiply(bones.spine.quaternion);
      bones.head.quaternion.premultiply(q.clone().invert().multiply(Z(pose.profile)).multiply(q));
    }
    retarget(bones,id,pose,detail,model,sk.bones,target);
  };
  rig.pose();
  rig.root.updateMatrixWorld(true);
  return rig;
}
module.exports={verifyAdult,fitFigure,profiles,opensGrip};

const X=t=>new T.Quaternion().setFromAxisAngle(vec(1,0,0),t);
const Y=t=>new T.Quaternion().setFromAxisAngle(vec(0,1,0),t);
const Z=t=>new T.Quaternion().setFromAxisAngle(vec(0,0,1),t);
const settle=(v,a,b)=>{const t=clamp((v-a)/(b-a));return t**3*(10-15*t+6*t*t);};
function relaxed(b,k,w,wave,grip='free') {
  const s=k==='L'?1:-1;
  const arm=b['upperArm'+k], elbow=b['forearm'+k], palm=b['palm'+k];
  const [spread,flex,pitch,yaw,tilt]={
    free:[.201,-.223,1.398,-.013,.618],
    bolt:[.218,-.193,1.403,.142,.119],
    blade:[.276,-.282,2.49,.238,-.091],
    axe:[.286,-.34,2.493,.442,.178],
    vessel:[.315,-.37,.066,.344,-.028],
    bow:[.351,-.594,.218,.311,.052],
    banner:[.313,-.626,-.081,.748,-.058],
    scroll:[.26,-.524,1.33,.61,-.076]
  }[grip];
  const upper=Z(s*(spread+.014*wave)).multiply(X(.059+.022*wave*s));
  const lower=X(flex+.021*wave);
  arm.quaternion.slerp(upper,w);
  elbow.quaternion.slerp(lower,w);
  const wrist=X(pitch).multiply(Y(s*yaw)).multiply(Z(s*tilt));
  palm.quaternion.slerp(upper.multiply(lower).invert().multiply(wrist),w);
  if(b['index'+k]&&grip==='free') {
    b['index'+k].quaternion.multiply(Y(s*.051*w));
    b['fingers'+k].quaternion.multiply(Y(s*.039*w));
    b['thumb'+k].quaternion.multiply(Y(-s*.062*w));
  }
}
// Plant each prop relative to the fitted shoulder. The archer's last
// contact is the string, which must fit the new arm lengths at full draw.
function carryProps(b,id,w,wave,u,active) {
  const dual=['thorn','ash','swift','tusk','frost'];
  const spare=['sage','lyra','solar','falcon'];
  relaxed(b,'L',w,wave,dual.includes(id)?'blade':id==='forge'?'axe':
          spare.includes(id)?'vessel':id==='fang'?'banner':'free');
  if(opensGrip(id)) {
    b.indexL.position.addScaledVector(vec(-.205,0,-.048),w);
    b.thumbL.position.addScaledVector(vec(.205,0,-.048),w);
    b.fingersL.position.z+=.202*w;
  }
  if(b.shaft)return;
  if(id==='solar'||id==='halo'||id==='ember') {
    const [x,y,z,pitch,yaw,tilt]={
      solar:[-.171,-.335,.319,.187,-.432,.255],
      halo:[-.347,-.302,.334,.055,.558,.024],
      ember:[-.345,-.109,.33,-.207,-.314,.106]
    }[id];
    const hand=vec(x,b.upperArmR.position.y+y+.011*wave,z);
    reachArm(b,'R',hand,X(pitch).multiply(Y(yaw)).multiply(Z(tilt)),w);
  } else {
    relaxed(b,'R',w,wave,b.draw?'bow':id==='moon'?'bolt':id==='forge'?'axe':
            id==='shen'||id==='falcon'?'scroll':'blade');
  }
  if(b.draw) {
    const hand=k=>b['palm'+k].position.clone().applyQuaternion(b['forearm'+k].quaternion)
      .add(b['forearm'+k].position).applyQuaternion(b['upperArm'+k].quaternion).add(b['upperArm'+k].position);
    const frame=b.upperArmR.quaternion.clone().multiply(b.forearmR.quaternion).multiply(b.palmR.quaternion);
    const nock=hand('L').sub(hand('R')).applyQuaternion(frame.invert());
    b.draw.position.lerp(nock,settle(u,.198,.284)*settle(u,.45,.391)*active);
  }
  if(id==='rime') {
    b.hips.position.x*=-1;
    b.hips.scale.x*=-1;
    b.hips.quaternion.y*=-1;
    b.hips.quaternion.z*=-1;
  }
}
function reachArm(b,k,target,q,blend) {
  const arm=b['upperArm'+k], elbow=b['forearm'+k], palm=b['palm'+k];
  const u=-elbow.position.y,v=-palm.position.y;
  const line=target.clone().sub(arm.position), d=line.length();
  const side=vec(k==='L'?.79:-.79,-1,-.59);
  line.normalize();
  side.addScaledVector(line,-line.dot(side)).normalize();
  const a=(d*d+u*u-v*v)/(2*d);
  const upper=line.clone().multiplyScalar(a).addScaledVector(side,Math.sqrt(Math.max(0,u*u-a*a)));
  const lower=line.multiplyScalar(d).sub(upper).normalize();
  const q1=new T.Quaternion().setFromUnitVectors(vec(0,-1,0),upper.normalize());
  const q2=new T.Quaternion().setFromUnitVectors(vec(0,-1,0),lower);
  arm.quaternion.slerp(q1,blend);
  elbow.quaternion.slerp(q1.invert().multiply(q2),blend);
  palm.quaternion.slerp(q2.invert().multiply(q),blend);
}
function riseToGuard(b,carry,wave,pose) {
  const stand=carry*(1-blend(pose.walk||0,0,.15))*(1-blend(pose.air||0,0,.2))*
    (1-blend(pose.land||0,0,.27))*settle(pose.dead??-1,.038,0);
  if(stand<=0)return;
  const hips=b.hips, legs=[];
  const thigh=-b.shinL.position.y, shin=-b.footL.position.y;
  const length=Math.hypot(thigh,b.shinL.position.z), lower=Math.hypot(shin,b.footL.position.z);
  const height=.075-b.thighL.position.y+Math.sqrt((length+lower-.005)**2-.071**2-.031**2);
  for(const k of ['R','L']) {
    const a=b['thigh'+k], m=b['shin'+k], f=b['foot'+k];
    const pos=f.position.clone().applyQuaternion(m.quaternion).add(m.position)
      .applyQuaternion(a.quaternion).add(a.position).applyQuaternion(hips.quaternion).add(hips.position);
    const rot=hips.quaternion.clone().multiply(a.quaternion).multiply(m.quaternion).multiply(f.quaternion);
    legs.push({a,m,f,pos,rot,s:k==='R'?-1:1});
  }
  hips.position.lerp(vec(.005*wave,height+.0026*wave,0),stand);
  hips.quaternion.slerp(new T.Quaternion(),stand);
  b.spine.quaternion.slerp(Y(.014*wave).multiply(X(.007-.005*wave)),stand*.91);
  for(const {a,m,f,pos,rot,s} of legs) {
    const q=pos.lerp(vec(a.position.x+s*.070,.075,s*.031),stand).sub(hips.position)
      .applyQuaternion(hips.quaternion.clone().invert()).sub(a.position);
    const bend=Math.acos(Math.max(-1,Math.min(1,(q.lengthSq()-length**2-lower**2)/(2*length*lower))));
    const pitch=-Math.atan2(q.z,Math.hypot(q.x,q.y))-Math.atan2(lower*Math.sin(bend),length+lower*Math.cos(bend));
    const bias=Math.atan2(m.position.z,thigh), tilt=Math.atan2(-f.position.z,shin);
    a.quaternion.copy(Z(Math.atan2(q.x,-q.y))).multiply(X(pitch+bias));
    m.quaternion.copy(X(bend-bias-tilt));
    f.quaternion.copy(hips.quaternion).multiply(a.quaternion).multiply(m.quaternion).invert()
      .multiply(rot.slerp(Y(s*.128),stand));
  }
}
function retarget(b,id,pose,detail,model,bones,target) {
  const {dead=-1,walk=0,hit=0,win=0,attack=-1,cast=-1,seed=0,time=0,actionWeight=1,chain=0}=pose;
  const u=cast>=0?cast:attack;
  const wave=Math.sin(time*2.64+seed*6.28);
  const alive=1-smooth((dead-.092)/.786);
  // Li Kui begins a full turn with both axes. Finish lifting him from
  // rest before the hips turn through 180 degrees and change slerp arc.
  const ready=id==='forge'&&cast>=0?.189:.323;
  const work=settle(u,.007,ready)*settle(u,.995,.629)*clamp(actionWeight);
  const carry=clamp((1-work)*(1-.927*clamp(walk))*(1-.71*clamp(hit))*(1-clamp(win))*
    (1-.88*clamp(chain))*settle(dead,.237,0));
  const {leg,weapon}=model;
  const p=b.hips.position;
  p.set(.936*p.x,.075+leg*(p.y-.09),p.z*leg);
  for(const [i,j] of bones.entries()) {
    const k=j.name;
    if(k==='hips'||k==='shaft')continue;
    if(bolt.test(k))j.position.multiply(weapon);
    else if(k==='brows')j.position.multiplyScalar(.654);
    else if(k==='sling') {
      const recoil=.854*(j.position.z+.248);
      j.position.copy(target[i]).z+=recoil;
    }
    else j.position.copy(target[i]);
  }
  // The smaller board skeleton receives the same neck angle as the close-up.
  if(!detail)b.head.quaternion.multiply(X(.278*alive));
  riseToGuard(b,carry,wave,pose);
  carryProps(b,id,carry,wave,u,alive*clamp(actionWeight)*settle(dead,.484,.042));
  if(!b.shaft)return;
  const body=b.hips.quaternion.clone().multiply(b.spine.quaternion);
  const inverse=body.clone().invert();
  const origin=b.spine.position.clone().applyQuaternion(b.hips.quaternion).add(p);
  const lift=vec(0,1,0).applyQuaternion(inverse);
  const stand=vec(-.018+.012*wave,1,.028).normalize();
  const foot=id==='oak'?.715:.877;
  const tip=id==='oak'?1.004:id==='knight'?1.197:id==='lion'?1.060:id==='wolf'?1.362:1.201;
  const x=b.upperArmR.position.x-(id==='oak'?.173:id==='warden'?.148:.118);
  const line=vec(x,.012,id==='oak'?.287:.236).addScaledVector(stand,foot*weapon.y).sub(origin).applyQuaternion(inverse);
  const shaft=b.shaft, center=shaft.position;
  center.set(center.x*1.084,center.y*1.27,center.z*1.267).lerp(line,carry);
  center.z+=.42*carry*(1-carry);
  const upright=inverse.clone().multiply(new T.Quaternion().setFromUnitVectors(vec(0,1,0),stand));
  shaft.quaternion.slerp(upright,carry);
  const dir=vec(0,1,0).applyQuaternion(shaft.quaternion);
  const right=mix(.184*weapon.y,id==='oak'?.492:.441,carry), left=-.184*weapon.y;
  const catchPole=id==='oak'?0:1-blend(carry,.011,.446);
  const limit=model.arm+model.fore-.004;
  for(let i=0;i<6;i++) {
    for(const k of ['L','R']) {
      const v=center.clone().addScaledVector(dir,k==='R'?right:left).sub(b['upperArm'+k].position);
      if(v.length()>limit)center.addScaledVector(v,(limit/v.length()-1)*(k==='R'?1:catchPole));
    }
    const y=origin.y+center.dot(lift);
    const floor=.010-Math.min(-foot*weapon.y*dir.dot(lift),tip*weapon.y*dir.dot(lift));
    if(y<floor)center.addScaledVector(lift,(floor-y)*alive);
  }
  reachArm(b,'R',center.clone().addScaledVector(dir,right),shaft.quaternion,1);
  reachArm(b,'L',center.clone().addScaledVector(dir,left),shaft.quaternion,catchPole);
}

// Add fine, skinned trim over the fitted garment. Each stroke samples a
// triangle in the new bind pose and inherits that triangle's deformation.
// The cape edge can swing and the tattoo can cross an elbow without sliding.
function finishModel(mesh,id,plan,detail,features) {
  const g=mesh.geometry, a=g.attributes, idx=g.index.array;
  const bones=mesh.skeleton.bones.map(b=>b.name);
  const wolf=id==='wolf', shoulder=plan.dst.upperArmL.y;
  const base=a.position.count, pos=[], normals=[], colors=[], mats=[], weights=[], joints=[], mask=[], kinds=[], faces=[];
  const replaced=new Set();
  const pending=[];
  const posAt=i=>vec().fromBufferAttribute(a.position,i);
  const normAt=i=>vec().fromBufferAttribute(a.normal,i);
  const boneAt=i=>bones[a.skinIndex.getX(i)];
  const paint=(hex,f=1)=>new T.Color(hex).multiplyScalar(f);
  function put(p,n,c,inks,polish=.04,skin=0,kind=128) {
    const i=pos.length/3;
    pos.push(...p.toArray()); normals.push(...n.toArray());
    colors.push(c.r,c.g,c.b);
    mats.push(polish,0); mask.push(0,Math.round(skin*255));kinds.push(kind);
    const active=[...inks.entries()].sort((a,b)=>b[1]-a[1]).slice(0,4);
    const total=active.reduce((n,[,w])=>n+w,0);
    assert(total>.8);
    for(let k=0;k<4;k++) {
      joints.push(active[k]?.[0]??0);
      weights.push((active[k]?.[1]??0)/total);
    }
    return i;
  }
  function face(i,j,k,limit=.09) {
    if(i<0||j<0||k<0)return;
    // While a ring is still being swept its next vertex may not exist.
    // Resolve winding only once every cross-section is complete.
    pending.push([i,j,k,limit]);
  }
  function triangulate(i,j,k,limit) {
    assert(Math.max(i,j,k)<pos.length/3,id+' incomplete sculpted surface');
    const p=vec().fromArray(pos,i*3), u=vec().fromArray(pos,j*3).sub(p), v=vec().fromArray(pos,k*3).sub(p);
    if(Math.max(u.lengthSq(),v.lengthSq())>limit*limit)return;
    const normal=vec().crossVectors(u,v);
    if(normal.lengthSq()<1e-20)return;
    const out=vec().fromArray(normals,i*3).add(vec().fromArray(normals,j*3)).add(vec().fromArray(normals,k*3));
    if(normal.dot(out)<0)faces.push(base+i,base+k,base+j);
    else faces.push(base+i,base+j,base+k);
  }
  const quad=(a,b,c,d,limit)=>{face(a,b,c,limit);face(b,d,c,limit);};
  // Both poses are sculpted on corresponding rings, including the web of
  // the thumb and the creases at the distal finger joints. On a changing
  // grip, encode the displacement in existing phalanx weights. The palm
  // origin and the weapon socket never have to move relative to each other.
  function sculptHand(side) {
    const s=side==='R'?-1:1, palm='palm'+side, parent=bones.indexOf(palm);
    const pivot=plan.dst[palm], body=profiles[id];
    const open=s===1&&['oak','moon','halo','shen','ember','veil'].includes(id);
    const changing=s===1&&opensGrip(id);
    const scale=.001*body.bulk*(body.lady?.909:1);
    const tone=new T.Color(0);
    let samples=0;
    for(let i=0;i<base;i++)if(boneAt(i)==='forearm'+side&&a.shelter.getY(i)>.45&&
                              posAt(i).distanceToSquared(pivot)<.055**2) {
      tone.add(new T.Color().fromBufferAttribute(a.color,i));
      samples++;
    }
    assert(samples>0,id+' wrist skin');
    tone.multiplyScalar(1.045/samples);
    const nail=tone.clone().lerp(paint(0xffcfb6),.178);
    const ring=detail?12:5;
    function section(name,rows,factor=1) {
      const finger=name!=='palm', digit=bones.indexOf(name+side);
      const start=pos.length/3;
      const count=detail?2*rows.length-1:rows.length;
      const points=[];
      for(let j=0;j<count;j++) {
        const t=j*(rows.length-1)/(count-1);
        const i=Math.floor(t),u=t-i;
        const row=k=>rows[Math.max(0,Math.min(rows.length-1,k))];
        points.push(rows[i].map((v,k)=>v+.5*u*((row(i+1)[k]-row(i-1)[k])+
            u*(2*row(i-1)[k]-5*v+4*row(i+1)[k]-row(i+2)[k]+
               u*(-row(i-1)[k]+3*v-3*row(i+1)[k]+row(i+2)[k])))));
      }
      for(let j=0;j<count;j++) {
        const t=j/(count-1),p=points[j];
        const before=points[Math.max(0,j-1)],after=points[Math.min(count-1,j+1)];
        const basis=h=>vec(s*(after[h+1]-before[h+1]),0,before[h]-after[h]).normalize();
        const closedNormal=basis(0), relaxedNormal=basis(2);
        for(let k=0;k<ring;k++) {
          const u=k*Math.PI*2/ring, sx=Math.cos(u), sy=Math.sin(u);
          const sample=(h,n)=>vec(s*p[h],p[4]+sy*p[6]*factor,p[h+1]).addScaledVector(n,sx*p[5]*factor).multiplyScalar(scale);
          const grip=sample(0,closedNormal),relaxed=sample(2,relaxedNormal);
          const normal=n=>n.clone().multiplyScalar(sx).add(vec(0,sy*p[5]/p[6],0)).normalize();
          const n=normal(closedNormal).lerp(normal(relaxedNormal),open?1:changing?.59:0).normalize();
          const links=new Map();
          if(changing) {
            const dx=relaxed.x-grip.x, dz=relaxed.z-grip.z;
            const lateral=Math.abs(dx)/.205, along=Math.max(0,(dz+.048*lateral)/.202);
            assert(lateral+along<=1,id+' finger travel exceeds skin palette');
            links.set(parent,1-lateral-along);
            links.set(bones.indexOf(dx<0?'indexL':'thumbL'),lateral);
            links.set(bones.indexOf('fingersL'),along);
          } else if(detail&&finger) {
            const weight=blend(t,.061,.57);
            links.set(parent,1-weight);
            links.set(digit,weight);
          } else links.set(parent,1);
          const crease=finger?bell(t-.39,.042)+bell(t-.681,.042):0;
          const tint=.836+.116*Math.sin(t*Math.PI)+.064*sx-.116*crease;
          const colour=tone.clone().multiplyScalar(tint);
          if(finger) {
            colour.g*=1-.061*bell(t-.31,.18);
            const plate=blend(t,.716,.819)*blend(t,.985,.947)*blend(name==='thumb'?-sx:sx,.31,.84);
            colour.lerp(nail,.88*plate);
          }
          put((open?relaxed:grip).add(pivot),n,colour,links,.025,.95,12);
          if(j) {
            const a=start+(j-1)*ring+k,b=start+(j-1)*ring+(k+1)%ring;
            quad(a,b,a+ring,b+ring,.12);
          }
        }
      }
    }
    // The rows contain transverse and forward offsets for the two poses,
    // elevation, then the two radii of each cross-section in millimetres.
    section('palm',[
      [ 5,-37, 1,-24,-1, 4, 7],[ 7,-32, 2,-17,0,18,26],
      [18,-23, 4,  0, 1,24,34],[28,-12, 5, 17,0,21,39],
      [37, -1, 6, 33,-1,15,43],[37, 10, 8, 46,-2,12,41],
      [31, 17, 9, 55,-2, 5,31],[27, 20, 9, 57,-2, 1,12]
    ]);
    for(let k=0;k<4;k++) {
      const y=[-34,-13,9,30][k], tip=[104,122,132,125][k];
      const bend=[-26,-20,-15,-10][k], w=[.84,.973,1.01,.98][k];
      section(k===3?'index':'fingers',[
        [34,-9, 6,36,.88*y,10,12],[42, 2,10,49,y,12,12],
        [41,17,12,59,y,11,12],[35,29,12,.56*tip,y,10,11],
        [24,35,10,.68*tip,y,11,12],[ 9,38, 6,.78*tip,y,10,11],
        [-5,36, 1,.875*tip,y+1,9,11],[-16,30,bend*.37,.942*tip,y+1,8,10],
        [-23,21,bend*.84,.988*tip,y+2,8,9],[-25,16,bend,tip,y+2,1,2]
      ],w);
    }
    section('thumb',[
      [14,-29,2, 1,14,13,15],[ 0,-24,-6, 9,24,17,18],
      [-16,-14,-13,20,34,14,15],[-27,0,-18,31,40,13,13],
      [-31,17,-21,45,42,12,11],[-27,31,-21,56,39,12,11],
      [-17,41,-20,65,31,11,10],[-5,44,-17,72,25,10, 9],
      [3,42,-14,75,21, 1, 2]
    ]);
  }
  for(let i=0;i<idx.length;i+=3) {
    const v=idx[i];
    if(hand.test(boneAt(v))&&a.shelter.getY(v)>.12)replaced.add(i);
    if(plan.panel?.[v])replaced.add(i);
  }
  for(const side of ['R','L'])sculptHand(side);
  function lock(points,radius,tint,joint,kind=255,segments=8) {
    const curve=new T.CatmullRomCurve3(points);
    const frames=curve.computeFrenetFrames(segments,false);
    const ring=detail?5:4, attached=new Map([[bones.indexOf(joint),1]]);
    const start=pos.length/3;
    for(let j=0;j<=segments;j++) {
      const t=j/segments, middle=curve.getPointAt(t);
      const size=radius*(.32+.68*Math.sin(Math.PI*(.25+.75*t)))*(1-.92*smooth((t-.55)/.45));
      for(let k=0;k<ring;k++) {
        const angle=k*Math.PI*2/ring;
        const n=frames.normals[j].clone().multiplyScalar(Math.cos(angle))
          .addScaledVector(frames.binormals[j],Math.sin(angle)).normalize();
        const c=paint(tint,.72+.43*Math.sin(t*Math.PI)+.12*Math.cos(angle));
        put(middle.clone().addScaledVector(n,size),n,c,attached,.092,0,kind);
        if(j) {
          const a=start+(j-1)*ring+k,b=start+(j-1)*ring+(k+1)%ring;
          quad(a,b,a+ring,b+ring,.155);
        }
      }
    }
  }
  // Resample the helix and earlobe on their own closed loops. A weighted
  // cubic surface keeps the inside of the ear visible without a hard ledge.
  const faceJoint=new Map([[bones.indexOf('head'),1]]);
  const replaceEar=new Set();
  for(const {type,indices} of features) {
    if(type==='moustache') {
      const crest=[];
      for(let i=0;i<indices.length;i+=9) {
        const row=indices.slice(i,i+9).map(posAt);
        crest.push(row.reduce((a,b)=>a.z>b.z?a:b));
      }
      const arc=new T.CatmullRomCurve3(crest);
      const sign=Math.sign(crest.at(-1).x);
      const streaks=wolf?13:7, trimRoots=plan.close&&plan.customFace;
      for(let i=0;i<streaks;i++) {
        const t=i/streaks, start=(trimRoots?.043:.011)+.63*t;
        const end=Math.min(1,start+.19+.18*Math.sin(i*1.53)**2);
        const offset=(trimRoots?.00153:.0027)*Math.sin(4*i+.7*sign);
        const line=[];
        for(let j=0;j<=5;j++) {
          const u=j/5;
          const p=arc.getPointAt(mix(start,end,u));
          p.x+=sign*(.001*Math.sin(3*u+1.72*i)+.0023*u);
          p.y+=offset-(trimRoots?.0016:.0031)*u*u+.0013*Math.cos(u*3.7+i);
          p.z+=.0001+.0011*Math.sin(Math.PI*u);
          line.push(p);
        }
        lock(line,(trimRoots?.00048:.00062)+.00026*(i%3),i%3===2?0x563b31:i%2?0x36232a:0x261c24,'head',255,7);
      }
      continue;
    }
    const ring=({ear:15,bowl:10,helix:6,fold:5})[type];
    const rows=indices.length/ring, start=pos.length/3;
    const n=2*ring, count=2*(rows-1);
    for(const v of indices)replaceEar.add(v);
    const sample=(j,k)=>indices[Math.min(rows-1,Math.max(0,j))*ring+(k+ring)%ring];
    const smooth=(u)=>[Math.pow(1-u,3),4-6*u*u+3*u**3,1+3*u+3*u*u-3*u**3,u**3].map(v=>v/6);
    for(let j=0;j<=count;j++)for(let k=0;k<n;k++) {
      const y=Math.floor(j/2),x=Math.floor(k/2), wy=smooth(j*.5-y), wx=smooth(k*.5-x);
      const p=vec(), normal=vec(), c=new T.Color(0);
      for(let u=0;u<4;u++)for(let v=0;v<4;v++) {
        const i=sample(y+u-1,x+v-1), w=wy[u]*wx[v];
        p.addScaledVector(posAt(i),w);
        normal.addScaledVector(normAt(i),w);
        c.add(new T.Color().fromBufferAttribute(a.color,i).multiplyScalar(w));
      }
      const h=p.y-plan.dst.head.y;
      if(type==='helix') {
        const lobe=blend(h,-.023,-.046);
        p.z-=.0042*lobe;
        c.multiplyScalar(.914);
      }
      if(type==='bowl')c.multiplyScalar(1.122);
      put(p,normal.normalize(),c,faceJoint,.031,.84,8);
      if(j) {
        const a=start+(j-1)*n+k,b=start+(j-1)*n+(k+1)%n;
        quad(a,b,a+n,b+n);
      }
    }
  }
  if(replaceEar.size)for(let i=0;i<idx.length;i+=3)if(replaceEar.has(idx[i]))replaced.add(i);
  // Acceleration grid for the orthographic projection. No visual effect
  // relies on render order or a transparent plane taped to the character.
  function painter(select,side=1,query=false) {
    const cells=new Map(), cell=(x,y)=>x+4096*y;
    const index=x=>Math.floor(x*40);
    for(let i=0;i<idx.length;i+=3) {
      if(replaced.has(i))continue;
      const v=[idx[i],idx[i+1],idx[i+2]];
      if(!select(boneAt(v[0]),v[0]))continue;
      const p=v.map(posAt), n=v.map(normAt);
      const minX=index(Math.min(...p.map(q=>q.x))), maxX=index(Math.max(...p.map(q=>q.x)));
      const minY=index(Math.min(...p.map(q=>q.y))), maxY=index(Math.max(...p.map(q=>q.y)));
      const [A,B,C]=p, det=(B.y-C.y)*(A.x-C.x)+(C.x-B.x)*(A.y-C.y);
      if(Math.abs(det)<1e-11)continue;
      const item={v,p,n,det};
      for(let x=minX;x<=maxX;x++)for(let y=minY;y<=maxY;y++){
        const key=cell(x,y);if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push(item);
      }
    }
    function project(x,y,c,polish,offset,kind) {
      const samples=cells.get(cell(index(x),index(y)));
      if(!samples)return -1;
      let best=-10, face, ratio;
      for(const item of samples) {
        const [A,B,C]=item.p;
        const u=((B.y-C.y)*(x-C.x)+(C.x-B.x)*(y-C.y))/item.det;
        if(u<-.0001||u>1.0001)continue;
        const v=((C.y-A.y)*(x-C.x)+(A.x-C.x)*(y-C.y))/item.det;
        const w=1-u-v;
        if(v<-.0001||w<-.0001)continue;
        const sample=side*(A.z*u+B.z*v+C.z*w);
        if(sample>best){best=sample;face=item;ratio=[u,v,w];}
      }
      if(!face)return -1;
      const influence=new Map(), normal=vec();
      for(let i=0;i<3;i++) {
        const vertex=face.v[i];
        normal.addScaledVector(face.n[i],ratio[i]);
        for(let k=0;k<4;k++) {
          const j=a.skinIndex.array[vertex*4+k], w=a.skinWeight.array[vertex*4+k]*ratio[i];
          if(w>1e-7)influence.set(j,(influence.get(j)||0)+w);
        }
      }
      normal.normalize();
      if(normal.z*side<0)normal.negate();
      if(query) {
        const tone=vec();
        for(let i=0;i<3;i++)tone.addScaledVector(vec().fromBufferAttribute(a.color,face.v[i]),ratio[i]);
        return {normal,tone,z:side*best};
      }
      return put(vec(x,y,side*(best+offset)),normal,c,influence,polish,0,kind);
    }
    if(query)return project;
    return (curve,width,color,count=24,polish=.67,offset=.0011,kind=128)=>{
      let l=-1,r=-1;
      for(let i=0;i<=count;i++) {
        const t=i/count, [x,y]=curve(t);
        const [a,b]=curve(Math.max(0,t-.002)),[d,e]=curve(Math.min(1,t+.002));
        const w=typeof width==='number'?width:width(t);
        const k=w*.5/Math.max(.000001,Math.hypot(d-a,e-b)), dx=(b-e)*k,dy=(d-a)*k;
        const c=paint(color,.84+.16*Math.sin(t*Math.PI));
        const L=project(x-dx,y-dy,c,polish,offset,kind),R=project(x+dx,y+dy,c,polish,offset,kind);
        if(i)quad(l,r,L,R,.035);
        l=L;r=R;
      }
    };
  }
  const pi=Math.PI;
  if(plan.close) {
    // Smooth the eyelid onto the orbital rim.
    const wings=new Set(plan.wings);
    if(wings.size) {
      assert.equal(wings.size,90,id+' nose guides');
      for(let i=0;i<idx.length;i+=3)if(wings.has(idx[i]))replaced.add(i);
    }
    const skin=painter((k,i)=>k==='head'&&a.shelter.getY(i)>.32,1,true);
    // Follow the alar plane with a narrow crescent. Its colour falls back
    // to the cheek on either edge and stays in place in profile.
    if(wings.size)for(const s of [-1,1]) {
      const c=vec();
      for(const i of wings)if(Math.sign(a.position.getX(i))===s)c.add(posAt(i));
      c.multiplyScalar(1/45);
      const start=pos.length/3;
      for(let j=0;j<=16;j++)for(let k=0;k<5;k++) {
        const t=j/16,d=2*t-1,v=k*.25;
        const x=c.x+s*d*(profiles[id].lady?.00368:.00424);
        const y=c.y+.00071*d-.00091*d*d+.00224*(v-.51)*(1.065-.87*d*d);
        const {normal,tone,z}=skin(x,y);
        const ink=bell(v-.64,.34)*blend(1-d*d,0,.78);
        const base=new T.Color(tone.x,tone.y,tone.z);
        const tint=base.lerp(paint(0x492424),.61*ink);
        put(vec(x,y,z+.00031),normal,tint,faceJoint,.031,.73,14);
        if(j*k) {
          const i=start+j*5+k;
          quad(i-6,i-5,i-1,i);
        }
      }
    }
    for(let i=0;i<base;i++)if(boneAt(i)==='lids'&&a.shelter.getY(i)>.47) {
      const p=posAt(i), rim=skin(p.x,p.y);
      if(rim===-1)continue;
      const fall=blend(plan.dst.head.y-p.y,.003,.021);
      const c=vec().fromBufferAttribute(a.color,i).lerp(rim.tone,plan.close*(.237+.303*fall));
      const n=normAt(i).lerp(rim.normal,plan.close*(.246+.525*fall)).normalize();
      a.color.setXYZ(i,c.x,c.y,c.z);
      a.normal.setXYZ(i,n.x,n.y,n.z);
    }
  }
  // The parting is fixed to the cranium, the lengths use the existing
  // lagging hair joint. The longest ends take some motion from the mantle
  // so they settle over it rather than cutting straight through the back.
  const hairFall={arrow:.281,thorn:.522,knight:.693,solar:.542,lion:.461,frost:.647,
    rime:.39,wolf:.36,ember:.398,forge:.318,falcon:.345,ash:.644,moon:.292,
    warden:.238,veil:.314,lyra:.248,shen:.229,swift:.223,page:.243};
  if(hairFall[id]) {
    const pony=['veil','rime','page','arrow'].includes(id);
    const long=hairFall[id]>.44, cape=['wolf','knight','lion','frost','ash'].includes(id);
    const count=detail?(long?17:pony?9:11):(long?6:4);
    const span=pony?.053:long?.117:.098;
    const dark=id==='ash'||id==='thorn';
    for(let i=0;i<count;i++) {
      const t=i/(count-1),u=t*2-1;
      const phase=4.72*t+.906*Math.sin(i*3.71);
      const d=hairFall[id]*(1.00-.257*u*u+.076*Math.sin(3.84*i));
      const wave=(long?.027:.017)*Math.sin(3.47*i+1.31);
      const strand=v=>{
        const loose=blend(v,0,.56), knot=1-loose;
        const drift=(pony?.067:.014)*Math.sin(pi*v+.36);
        const width=span*(pony?1-.73*knot:1-.55*knot);
        return plan.dst.head.clone().add(vec(
          u*width+drift+loose*(wave*Math.sin(phase+v*10.7)+.023*Math.sin(5.8*v)),
          (pony?.105:.037)-d*v+.011*Math.sin(phase)*loose,
          -.077-.052*Math.sin(pi*.86*v)-.022*knot-(cape?.137:pony?.143:.071)*loose+
            .042*u*u+.016*loose*Math.cos(phase+v*13.8)));
      };
      const color=dark?[0x38232a,0x493137,0x392831]:[0x27202c,0x3b303c,0x342637];
      const curve=new T.CatmullRomCurve3(Array.from({length:9},(_,k)=>strand(k/8)));
      const n=detail?16:8, width=detail?7:4,start=pos.length/3;
      for(let j=0;j<=n;j++) {
        const p=j/n,center=curve.getPointAt(p),tangent=curve.getTangentAt(p);
        const x=vec().crossVectors(vec(0,0,1),tangent).normalize();
        const z=vec().crossVectors(tangent,x).normalize();
        const root=1-blend(p,.029,.28);
        const end=blend(p,.32,.98)*(cape?.32:long?.17:.06);
        const links=new Map([[bones.indexOf('head'),root],
          [bones.indexOf('locks'),1-root-end],[bones.indexOf(cape?'cape':'spine'),end]]);
        const taper=(.27+.73*blend(p,0,.18))*(1-.98*blend(p,.53,1));
        const r=(pony?.016:.024)*taper;
        for(let k=0;k<width;k++) {
          const a=k*2*pi/width+.31*Math.sin(6*p),c=Math.cos(a),s=Math.sin(a);
          const normal=x.clone().multiplyScalar(c*.56).addScaledVector(z,s).normalize();
          const q=center.clone().addScaledVector(x,c*r).addScaledVector(z,s*r*.61);
          const tint=.77+.136*c+.15*Math.sin(phase+14*p)+.16*Math.pow(Math.cos(3*a+.43*p),4);
          put(q,normal,paint(color[i%3],tint),links,.086,0,255);
          if(j) {
            const b=start+(j-1)*width+k,d=start+(j-1)*width+(k+1)%width;
            quad(b,d,b+width,d+width,.201);
          }
        }
      }
    }
  }
  const wreath=(p,cx,cy,r,col,petals=5)=>{
    for(let j=0;j<petals;j++){
      const theta=(j+.19)*2*pi/petals;
      p(t=>{
        const radius=r*(.1+.9*t), a=theta+.16*Math.sin(t*pi);
        return [cx+Math.cos(a)*radius,cy+Math.sin(a)*radius];
      },t=>r*(.115+.433*Math.sin(t*pi)),col,7,.22,.00165);
    }
    p(t=>[cx+r*.14*Math.cos(t*2*pi),cy+r*.14*Math.sin(t*2*pi)],r*.206,0xd2a068,12,.69,.002);
  };
  const knot=(p,x,y,r,color)=>{
    p(t=>[x+r*t*Math.cos(3.6*pi*t),y+r*t*Math.sin(3.6*pi*t)],.0029,color,24,.63,.002);
  };
  // Recut only the skin under the ink. A tattoo is pigment within the
  // existing surface and must not cast a second shadow over the throat.
  function blossom(joint,x,y,radius) {
    const density=detail?10:3, ink=paint(0x315862), stem=paint(0x41645c);
    const petal=(x,y,n)=>{
      const d=Math.hypot(x,y), angle=Math.atan2(y,x);
      const brim=.66+.26*Math.cos(n*angle+.64*d);
      return (1-blend(d-brim,-.046,.077))*(.45+.45*bell(d-brim+.113,.19))+.34*bell(d,.21);
    };
    const area=(x,y)=>{
      const stemX=.38*Math.sin(2.17*y+.33);
      const root=bell(x-stemX,.081)*blend(y,-2.73,-1.92)*blend(y,.03,-.61);
      const bud=petal(x,y,6);
      const small=petal((x-.34)*2.17,(y+1.71)*2.17,5);
      let foliage=root;
      for(let k=0;k<3;k++) {
        const sign=k%2?1:-1, h=-.47-.47*k;
        const dx=(x-.38*Math.sin(2.17*h+.33))*sign, dy=y-h;
        foliage=Math.max(foliage,bell(dx-.31,.249)*bell(dy-.55*dx,.106));
      }
      return [Math.min(1,Math.max(bud,small)),foliage];
    };
    for(let i=0;i<idx.length;i+=3) {
      const ids=[idx[i],idx[i+1],idx[i+2]];
      if(ids.some(v=>boneAt(v)!==joint||a.shelter.getY(v)<.54))continue;
      const pt=ids.map(posAt), norms=ids.map(normAt);
      if(pt.every(q=>q.z<.008)||pt.every(q=>q.x<x-radius*1.3)||pt.every(q=>q.x>x+radius*1.3)||
         pt.every(q=>q.y<y-radius*2.8)||pt.every(q=>q.y>y+radius))continue;
      replaced.add(i);
      let prev=[];
      for(let row=0;row<=density;row++) {
        const next=[];
        for(let col=0;col<=density-row;col++) {
          const ratio=[1-(row+col)/density,row/density,col/density];
          const p=vec(),n=vec(),c=new T.Color(0),links=new Map();
          let coverage=0;
          for(let v=0;v<3;v++) {
            const index=ids[v],t=ratio[v];
            p.addScaledVector(pt[v],t);
            n.addScaledVector(norms[v],t);
            c.add(new T.Color().fromBufferAttribute(a.color,index).multiplyScalar(t));
            coverage+=a.shelter.getY(index)*t;
            for(let k=0;k<4;k++) {
              const link=a.skinIndex.array[index*4+k],weight=a.skinWeight.array[index*4+k]*t;
              if(weight>1e-7)links.set(link,(links.get(link)||0)+weight);
            }
          }
          const [petals,leaves]=area((p.x-x)/radius,(p.y-y)/radius);
          const fade=blend(p.z,0,.022);
          c.lerp(stem,.79*fade*leaves).lerp(ink,.937*fade*petals);
          const j=put(p,n.normalize(),c,links,.023,coverage,14);
          if(row)face(j,prev[col],prev[col+1],.15);
          if(row&&col)face(prev[col],next[col-1],j,.15);
          next.push(j);
        }
        prev=next;
      }
    }
  }
  // The trapezius continues under each sleeve and the collar. The inside
  // edge stays on the spine, the outer edge follows the deltoid. This
  // closes the notch over the shoulder in profile, even at full extension.
  const tailoring={
    arrow:[0x305749,0xd7ae65], sage:[0xbc2022,0xdfa25e], thorn:[0x403035,0xc7ac84],
    knight:[0x08734e,0xd5a354], solar:[0xe1e3cd,0x346376], halo:[0x30232c,0xb89561],
    frost:[0x36648b,0xc2dfdf], rime:[0xeef5e6,0x9bafbe], forge:[0x241e27,0x9c6445],
    lyra:[0x40775f,0xc29f64], fang:[0xe0741c,0xb87139], shen:[0xd89228,0x9b5431],
    swift:[0x533152,0x997147], veil:[0x358994,0xe0bc84], page:[0xffe7c5,0x433459],
    tusk:[0x244383,0xac884f], oak:[0xca701e,0x79451e]
  };
  const suit=tailoring[id];
  if(suit)for(const s of [-1,1]) {
    if(id==='oak'&&s<0)continue;
    const cloth=skin=>skin?0xe3ba98:suit[0];
    const span=plan.dst.upperArmL.x, rings=detail?18:9, sides=detail?22:12;
    const start=pos.length/3,upper=bones.indexOf(s<0?'upperArmR':'upperArmL'),body=bones.indexOf('spine');
    const plates=['arrow','knight','tusk','rime','shen','page'].includes(id);
    for(let i=0;i<=rings;i++) {
      const t=i/rings, x=mix(.043,span+(plates?-.012:.025),t);
      const wrap=blend(x,span-.084,span+.026), muscle=bell(x-span,.047);
      const skin=id==='veil'&&x>span-.036;
      const weight=blend(x,span-.10,span+.018)*.89;
      const attached=new Map([[body,1-weight],[upper,weight]]);
      const ridge=.067-.034*t+.011*muscle-(plates?.052:.012)*blend(t,.63,.934);
      const depth=mix(.048,.071,blend(t,.07,.62))-.024*wrap;
      const ry=.071-.019*wrap;
      for(let j=0;j<sides;j++) {
        const theta=j*2*pi/sides, z=Math.sin(theta), y=Math.cos(theta);
        const relief=.0014*(Math.sin(17*t+2*theta)+.4*Math.sin(13*t-3*theta));
        const p=vec(s*x,shoulder+ridge-ry+y*(ry+relief),z*(depth+relief));
        const n=vec(s*(.09+.57*wrap),y,z).normalize();
        const c=paint(cloth(skin),.87+.09*y+.06*Math.sin(theta*3+17*t));
        put(p,n,c,attached,.028,skin?.87:0,skin?13:128);
        if(i) {
          const a=start+(i-1)*sides+j,b=start+(i-1)*sides+(j+1)%sides;
          quad(a,b,a+sides,b+sides);
        }
      }
    }
  }
  if(id!=='oak')for(const s of [-1,1]) {
    // A short cluster at each temple joins the broad sculpted locks with
    // the strands at the cheek. The root and tip have different tangents.
    const h=(x,y,z)=>plan.point(plan.src.head.clone().add(vec(-s*x,y,z)),'head');
    for(let i=0;i<(detail?9:2);i++) {
      const x=.126+.004*i,d=.009*Math.sin(7*i+1.6*s);
      const tip=-.069-.023*Math.cos(2.29*i+1.31*s)-.022*(i%2);
      const wrapped=['veil','thorn','warden','arrow','swift','forge','shen','page'].includes(id);
      lock([h(x-.043,.086,wrapped?.086:.133),h(x,.053+d,(wrapped?.092:.116)+d),
        h(x+.007+d,-.006,.111+d),h(x-.007+d,tip*.73,.102+d),
        h(x+.013+d,tip,.094-.017*Math.cos(i))],.00087+.00026*(i%4),
        wolf?0x49322c:i%3===1?0x493541:0x33232f,'head',255,detail?11:5);
    }
    if(detail&&(wolf||id==='moon'))for(let i=0;i<4;i++) {
      const spread=.009*i,d=.004*Math.sin(4*i+s);
      lock([h(.049,.098,.138),h(.093+spread,.081+d,.155),
        h(.141+spread,.043,.132-spread),h(.165+spread,-.013-spread,.088+d),
        h(.149+spread,-.049-spread,.097+d),h(.143+spread,-.061-2*spread,.089+d)],
        .0018-.00021*i,i%2?0x43333a:0x302128,'head',255,13);
    }
    if(wolf&&detail)for(let i=0;i<18;i++) {
      const u=i/17,x=.004+.105*u,depth=.183-.067*u*u;
      const bend=.005*Math.sin(i*3.27+s);
      const start=-.159+.035*u*u-.006*Math.sin(i*3.03+s),end=-.223+.053*u*u+.009*Math.cos(i*1.75);
      lock([h(x,start,depth-.042),h(x+.003+bend,mix(start,end,.35),depth-.009),
          h(x-.003+bend,mix(start,end,.72),depth+.001),h(x-.012+bend,end,depth-.006)],
          .00056+.00019*(i%3),i%4===0?0x644033:0x35252a,'head',255,7);
    }
  }
  if(detail&&['knight','lion','ash','frost','tusk'].includes(id)) {
    const back=painter(k=>k==='cape',-1),silver=id==='frost';
    const hem=id==='tusk'?1.017:id==='frost'?.611:.453;
    const trim=silver?0xafcbda:id==='tusk'?0xb4865c:0xc6995d;
    for(const s of [-1,1]) {
      const sweep=t=>[s*(.001+.281*t),hem+.045*t+.039*t*t+.017*Math.cos(t*4)];
      for(const h of [0,.013])back(t=>{const [x,y]=sweep(t);return [x,y+h];},h?.0027:.0052,trim,43,.46,.00162);
      for(let i=0;i<3;i++) {
        const [x,y]=sweep(.184+.291*i);
        const radius=.022+.006*i;
        back(t=>[x+s*radius*t*Math.cos(3.41*pi*t),y+.053+radius*t*Math.sin(3.41*pi*t)],
          t=>.0021+.0054*t,trim,32,.39,.0024);
      }
    }
  }
  if(plan.panel) {
    const cloth=painter(k=>k==='hem');
    const color=id==='lyra'?0xd9ac65:0xc3e0e3;
    const end=profiles[id].height*profiles[id].hem+.039;
    const y=plan.dst.spine.y-.092;
    for(const s of [-1,1]) {
      for(const width of [.036,.044])cloth(t=>[s*width*(1+.48*t),mix(y,end,t)],
        width<.04?.0028:.0046,color,detail?64:36,.38,.0016);
      cloth(t=>[s*.066*t,end-.039*(1-t)],.005,color,detail?21:12,.48,.0018);
      if(detail)for(let k=0;k<4;k++) {
        const h=mix(y,end,.25+.207*k);
        knot(cloth,s*.019,h,.014,color);
      }
    }
  }
  if(id==='oak')blossom('upperArmR',-.243,shoulder-.069,.049);
  if(wolf) {
    // Metallic lamellae are under the mantle. Snow gathers on the high
    // folds; gold thread follows the pair of slopes away from the scarf.
    const mantle=painter((k,i)=>k==='spine'&&a.color.getX(i)<a.color.getZ(i)*1.64);
    const robe=painter(k=>k==='hem'), back=painter(k=>k==='cape',-1);
    for(const s of [-1,1]){
      const fold=t=>[s*(.116+.188*t),shoulder-.028-.137*t+.011*Math.sin(4.5*t)];
      for(const off of [0,.012])mantle(t=>{const [x,y]=fold(t);return [x,y+off];},.0036,0xc29459,27);
      for(let i=0;i<4;i++) {
        const [x,y]=fold(.145+.217*i);
        if(detail)knot(mantle,x,y+.029,.012,0xc7985f);
      }
      const snow=(t,k)=>[s*(.139+.156*t),shoulder+.041-.079*t-.028*k+.008*Math.sin(13*t+k)];
      for(let i=0;i<(detail?3:1);i++)mantle(t=>snow(t,i),
        t=>(.004+.013*Math.pow(Math.sin(19*t+i),4))*(.19+.81*Math.sin(t*pi)),
        i===0?0xe4e5ec:0xcbd0de,29,.06,.0023);
      for(const x of [.076,.089])robe(t=>[s*(x+.061*t),1.058-.553*t],
                            x<.08?.0038:.0028,0xbc915b,detail?52:26);
      if(detail)for(let i=0;i<5;i++) {
        const t=(i+.51)/5;
        knot(robe,s*(.104+.061*t),1.058-.553*t,.012,0xb78658);
      }
    }
    const scallop=t=>.462+.075*t*t+.014*Math.sin(t*7);
    for(const b of [0,.019,.087])back(t=>[.563*(t-.5),scallop(2*t-1)+b],
      b===.019?.0032:.0058,b===.087?0xa97f53:0xd4a469,detail?95:46);
    if(detail)for(let i=0;i<11;i++){
      const t=(i-5)/5;
      knot(back,.244*t,scallop(.88*t)+.053,.021,0xd8ad68);
    }
    for(let i=0;i<(detail?8:3);i++) {
      const s=i%2?-1:1, y=.635+.079*i;
      back(t=>[s*(.234*t+.009*Math.cos(i*6)),y+.071*t*t-.029*Math.sin(t*4+i)],
        t=>.002+.012*Math.pow(Math.sin(t*22+i),4)*Math.sin(t*pi),0xbfc8d5,detail?42:21,.04,.002);
    }
  } else if(id==='moon') {
    const shawl=painter(k=>k==='spine');
    for(const s of [-1,1]) {
      const edge=t=>[s*(.006+.204*t),shoulder-.109+.118*t-.018*Math.sin(pi*t)];
      for(const b of [0,.012])shawl(t=>{const [x,y]=edge(t);return [x,y+b];},.0038,0xd2a468,31);
      if(detail) {
        shawl(t=>[s*(.025+.153*t),shoulder-.049+.059*t+.009*Math.cos(t*13)],.0027,0xcb985e,32);
        for(let i=0;i<7;i++) {
          const t=(i+.45)/7, sign=i%2?-1:1;
          shawl(v=>[s*(.025+.153*t-.009*v),shoulder-.049+.059*t+.009*Math.cos(t*13)+sign*.014*v],
            v=>.009*Math.sin(pi*v)+.0007,0xc3965c,7);
        }
      }
    }
    blossom('spine',-.041,shoulder+.064,.022);
    blossom('forearmR',-.188,1.071,.031);
    if(detail) {
      wreath(shawl,-.066,shoulder-.033,.023,0xe5b497,7);
      wreath(shawl,.104,shoulder+.004,.019,0xd1a58b,7);
      const robe=painter(k=>k==='hem');
      for(const s of [-1,1])for(const y of [0,.013,.045])robe(t=>[s*(.055+.175*t),.637+y+.072*t-.012*Math.sin(5*t)],
                  y===0?.005:.0035,0xd2a36a,41);
    }
  }
  if(detail&&!wolf&&id!=='moon') {
    const trim=suit?.[1]??(id==='lion'?0xd9bd76:id==='ash'?0xe7b46f:0xc7965a);
    const robe=painter(k=>k==='hem'), fabric=painter(k=>k==='spine');
    const height=plan.dst.spine.y;
    const hem=profiles[id].hem*profiles[id].height+.033;
    const long=['solar','frost','lyra','rime','halo'].includes(id);
    const guard=['knight','tusk','ash','lion','rime','falcon','ember','arrow','shen'].includes(id);
    const botanical=['sage','ash','lyra','fang','halo'].includes(id);
    for(const s of [-1,1]) {
      if(id!=='veil') {
        const slope=t=>[s*(.046+.181*t),hem+.057*t*t+.015*Math.sin(t*5.2)];
        for(const off of [0,.013])robe(t=>{
          const [x,y]=slope(t); return [x,y+off];
        },off?.0028:.0047,trim,31,.42,.0015);
        if(botanical) {
          const [x,y]=slope(.597);
          wreath(robe,x,y+.041,.023,trim,id==='ash'?7:5);
        }
      }
      if(long) {
        const panel=t=>[s*(.052+.034*t*t),height-.129-(height-hem-.163)*t];
        robe(panel,.0039,trim,63,.49,.0017);
        for(let i=0;i<6;i++) {
          const [x,y]=panel((i+.53)/6);
          knot(robe,x+.016*s,y,.011,trim);
        }
      }
      if(guard) {
        const plate=painter(k=>k===(s>0?'upperArmL':'upperArmR'));
        const cx=s*plan.dst.upperArmL.x;
        for(let i=0;i<3;i++) {
          const edge=t=>[cx+s*(t-.46)*.139,shoulder-.058-.054*i-.027*t+.007*Math.sin(t*6)];
          plate(edge,.0034,trim,23,.69,.0017);
          const [x,y]=edge(.726);
          knot(plate,x,y+.018,.009,trim);
        }
      } else if(['sage','solar','frost','lyra','swift','fang','halo'].includes(id)) {
        const arm=painter(k=>k===(s>0?'upperArmL':'upperArmR')),cx=s*plan.dst.upperArmL.x;
        for(const off of [0,.012])arm(t=>[cx+s*(t-.49)*.139,shoulder-.158-.02*t+.008*Math.sin(t*5)+off],
                                          .0037,trim,26,.32,.0016);
        if(botanical)wreath(arm,cx,shoulder-.091,.027,trim,6);
        else knot(arm,cx,shoulder-.114,.016,trim);
      }
      if(['forge','thorn','warden','swift','veil','oak','page'].includes(id)) {
        const bracer=painter(k=>k===(s>0?'forearmL':'forearmR')),cx=s*plan.dst.upperArmL.x;
        const wrist=plan.dst.palmL.y;
        for(const offset of [.063,.081,.182])bracer(t=>[cx+.11*(t-.5),wrist+offset-.007*Math.cos(t*6)],
                                                   .0038,trim,23,.48,.0014);
      }
    }
    if(botanical)wreath(fabric,.101,shoulder-.102,.024,trim,5);
  }
  if(detail)for(const s of [-1,1]){
    const suffix=s>0?'L':'R', leg='shin'+suffix,foot='foot'+suffix;
    const shoe=painter(k=>k===leg||k===foot),cx=plan.dst[foot].x;
    for(const y of [.115,.134,.345,.357])shoe(t=>[cx+.13*(t-.5),y+.005*Math.cos(t*2*pi)],.0042,
        y>.30?0xb89260:0x9a7647,21);
    for(const u of [-1,1]){
      knot(shoe,cx+u*.021,.276,.014,0xc29862);
      shoe(t=>[cx+u*(.014+.019*t+.003*Math.sin(t*6)),.148+.113*t],.0022,0xbf925a,15);
    }
  }
  for(const tri of pending)triangulate(...tri);
  const append=(k,data)=>{
    const attr=a[k], arr=new attr.array.constructor(attr.array.length+data.length);
    arr.set(attr.array);arr.set(data,attr.array.length);
    g.setAttribute(k,new T.BufferAttribute(arr,attr.itemSize,attr.normalized));
  };
  append('position',pos);append('normal',normals);append('color',colors);append('lacquer',mats);
  append('skinWeight',weights);append('skinIndex',joints);append('surfaceClass',kinds);append('shelter',mask);
  const Indices=g.attributes.position.count>65535?Uint32Array:Uint16Array;
  const kept=replaced.size?idx.filter((_,i)=>!replaced.has(i-i%3)):idx;
  const indices=new Indices(kept.length+faces.length);indices.set(kept);indices.set(faces,kept.length);
  // Remove superseded geometry before either LOD is written to the pack.
  const remap=new Int32Array(g.attributes.position.count).fill(-1);
  for(const i of indices)remap[i]=0;
  let used=0;
  for(let i=0;i<remap.length;i++)if(remap[i]===0)remap[i]=used++;
  for(const [key,attr] of Object.entries(g.attributes)) {
    const size=attr.itemSize, data=new attr.array.constructor(size*used);
    for(let i=0;i<remap.length;i++)if(remap[i]>=0) {
      for(let j=0;j<size;j++)data[remap[i]*size+j]=attr.array[i*size+j];
    }
    g.setAttribute(key,new T.BufferAttribute(data,size,attr.normalized));
  }
  for(let i=0;i<indices.length;i++)indices[i]=remap[indices[i]];
  g.setIndex(new T.BufferAttribute(indices,1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
}
