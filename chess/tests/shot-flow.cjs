'use strict';
// Run against either checkout independently. Values use the game's 1600 × 728
// playable surface. Screen travel is measured at the current optical centre.
const assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const read=n=>require(path.join(root,n));
for(const name of ['roster','rules','combat','league','annals','story','campaign','tape'])read('src/'+name+'.js');
const C=globalThis.Folio;
C.V={};C.app={enter(){},hud:{clearTip(){}}};
global.document={getElementById:()=>({replaceChildren(){}})};
read('src/battle-strip.js');read('src/theatre.js');
for(const fixture of ['three-v-three','crowd-fixture']){
  const {g,seed}=read('tests/'+fixture+'.cjs').setup();
  const data=C.fight(g.players[0],g.pve,seed,true),tape=new C.Tape(data);
  const a={board:{tape},settings:{motion:true,speed:1},review:true,paused:true};
  const stage=Object.assign(Object.create(C.Theatre.prototype),{a,draw(){a.board.lens=this.camera(tape.time);}});
  // Obtain the production shot plan before HUD construction, without DOM or GL.
  const stop={};let track;
  Object.defineProperty(stage,'track',{set(v){track=v;throw stop;},get(){return track;}});
  try{stage.mount();}catch(e){if(e!==stop)throw e;}
  const peaks={},newer=!!stage.changeShot;
  let samples=0,offscreen=0,live=0,cropped=0,minRoom=Infinity;
  const update=(kind,key,value)=>{
    const slot=peaks[kind]??={};slot[key]=Math.max(value,slot[key]||0);
  };
  const distance=(p,q,kind)=>{
    const x=(p.x-q.x)*q.zoom,y=(p.y-q.y)*q.zoom,z=Math.abs(q.zoom/p.zoom-1);
    update(kind,'shiftPx',Math.hypot(x,y));update(kind,'ratioPct',100*z);
    update(kind,'cornerPx',Math.hypot(Math.abs(x)+800*z,Math.abs(y)+364*z));
    return {x,y};
  };
  for(const id of [1,2,...tape.list.map(u=>u.uid)]){
    const locked=typeof id==='string',kind=locked?'follow':id===1?'team':'duel';
    if(locked)stage.follow(id);else stage.tracking=id;
    let prior=null,delta=null;
    const copy=new C.Tape(data);
    for(let i=0;i<=Math.ceil(tape.total*60);i++){
      const t=Math.min(tape.total,i/60),q=stage.camera(t);
      assert([q.x,q.y,q.zoom].every(Number.isFinite));
      assert(q.zoom>=1&&q.zoom<3.4);
      if(prior){
        const d=distance(prior,q,kind);
        if(delta)update(kind,'acceleration',Math.hypot(d.x-delta.x,d.y-delta.y));
        delta=d;
      }
      if(locked){
        copy.seek(t);
        const u=copy.units.get(id),f=copy.frame(u);
        if(f.dying<0){
          const centre=364+(f.y-f.lift-.82*f.size-q.y)*q.zoom;
          const x=800+(f.x-q.x)*q.zoom;
          if(x<0||x>1600||centre<0||centre>728)offscreen++;
          // Padded box from headwear to the foot marker. A test of centre
          // coordinates alone missed a jump clipping through both edges.
          const head=364+(f.y-f.lift-1.87*f.size-q.y)*q.zoom;
          const feet=364+(q.y-(f.y-f.lift+.45*f.size))*q.zoom;
          const room=Math.min(head,feet,x-1.24*f.size*q.zoom,1600-x-1.24*f.size*q.zoom);
          live++;minRoom=Math.min(minRoom,room);if(room<0)cropped++;
        }
      }
      samples++;prior=q;
    }
  }
  if(newer){
    assert.equal(offscreen,0);assert.equal(cropped,0,'Clipped actor envelope');
    assert(minRoom>5,'Unsafe follow shot at the viewport edge');
    for(const rate of [.5,1,2]){
      stage.lock=null;stage.tracking=1;a.paused=false;a.settings.speed=rate;
      tape.seek(1.25);stage.draw();
      for(const uid of [tape.list[0].uid,tape.list.at(-1).uid,undefined]){
        const p=a.board.lens;
        stage.follow(uid);const q=a.board.lens;
        assert(Math.hypot(p.x-q.x,p.y-q.y,p.zoom-q.zoom)<1e-6,'First frame of manual switch jumped');
        const at=tape.time;
        let prev=q;
        const frames=Math.ceil(stage.blend.duration/rate*60)+1;
        assert(frames<=55,'Longer than a 0.88 s camera move');
        for(let i=1;i<=frames;i++){
          tape.seek(at+i*rate/60);stage.draw();
          distance(prev,a.board.lens,'manual');prev=a.board.lens;
        }
        assert.deepEqual(a.board.lens,stage.targetShot(tape.time));
      }
    }
    a.paused=true;stage.follow(tape.list[1].uid);
    assert.deepEqual(a.board.lens,stage.targetShot(tape.time));
    a.paused=false;a.settings.motion=false;stage.follow(tape.list[2].uid);
    assert.deepEqual(a.board.lens,stage.targetShot(tape.time));
  }
  console.log(JSON.stringify({fixture,samples,offscreen,live,cropped,minRoom,peaks},(_,v)=>typeof v==='number'?+v.toFixed(3):v));
}
