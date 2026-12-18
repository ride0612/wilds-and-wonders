'use strict';
// Project actual skinned vertices in vulnerable close shots on a fixed tape.
// Run against the current folder or a second checkout. No WebGL is needed.
const path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..')),read=file=>require(path.join(root,file));
const T=read('vendor/three.js');
for(const id of ['roster','rules','combat','league','annals','story','campaign','stone','figures','tape'])read('src/'+id+'.js');
const C=globalThis.Folio;
C.app={enter(){},hud:{clearTip(){}}};C.V={};C.FX={};
globalThis.document={getElementById:()=>({replaceChildren(){}})};
for(const id of ['board','battle-strip','theatre'])read('src/'+id+'.js');
const sin=Math.sin(37*Math.PI/180),cos=Math.cos(37*Math.PI/180),v=new T.Vector3();
const first=[['B8',0,1.4],['B8',6.6,8.2],['A24',5.2,6.6],['A9',23.85,25.5]];
const next=[['A8',0,1.4],['B12',0,1.4],['B12',1.65,2.60],['B16',3.1,4.92],['A1',5.45,6.95],['A15',9.9,11.3]];
for(const [file,detail,cuts] of [['three-v-three',true,first],['crowd-fixture',false,next]]){
  const {g,seed}=read('tests/'+file+'.cjs').setup(),tape=new C.Tape(C.fight(g.players[0],g.pve,seed,true));
  const actors=new Map(),board=Object.assign(Object.create(C.Board.prototype),{
    tape,actors,over:-1,active3D:()=>true,radiance:{illuminate(){}},settings:{quality:'high',motion:true},
    renderer:{render(){for(const a of actors.values())a.root.updateMatrixWorld(true);}}
  });
  const a={board,settings:board.settings,review:true,paused:true};
  const stage=Object.assign(Object.create(C.Theatre.prototype),{a,draw(){board.lens=this.camera(tape.time);}});
  const stop={};let track;
  Object.defineProperty(stage,'track',{set(v){track=v;throw stop;},get(){return track;}});
  try{stage.mount();}catch(e){if(e!==stop)throw e;}
  const counts={frames:0,vertices:0,clipped:0};
  for(const [uid,start,end] of cuts){
    const id=tape.units.get(uid).id,actor=C.figure(id,{detail}),mesh=actor.root.children[0];
    actor.mat=mesh.material;actor.id=id;actors.set(uid,actor);
    stage.lock=null;stage.follow(uid);
    let clipped=0,min=Infinity,at;
    for(let i=0;i<=Math.round((end-start)*60);i++){
      const t=Number((start+i/60).toFixed(9));
      tape.seek(t);
      const f=tape.frame(tape.units.get(uid)),c=stage.camera(t);
      if(f.dying>=0)break;
      board.models([f],t,0,-1);
      const n=mesh.geometry.attributes.position.count;
      let margin=Infinity;
      for(let j=0;j<n;j++){
        mesh.getVertexPosition(j,v).applyMatrix4(mesh.matrixWorld);
        const x=Math.abs((800+v.x-c.x)*c.zoom),y=Math.abs((364+v.z*sin-v.y*cos-c.y)*c.zoom);
        margin=Math.min(margin,800-x,364-y);
      }
      counts.vertices+=n;counts.frames++;
      if(margin<min){min=margin;at=t;}
      if(margin<0){clipped++;counts.clipped++;}
    }
    actors.delete(uid);actor.dispose();
    console.log(id,uid,start,end,'min px',min.toFixed(2),'at',at.toFixed(3),'cropped',clipped);
  }
  console.log(file,counts);
  if(!process.argv[2])assert.equal(counts.clipped,0,'Cropped a close shot');
}
