'use strict';
// node chess/tests/motion-continuity.cjs [old/chess] [chess] [--quick] [--detail] [--edges] [--label=motion]
// --edges covers all 24 actors in 120 additional deterministic formations.
// Numerical replay, without a browser. Each source tree runs in its own
// process with its own combat logic, fixtures, Three, Board.models and rigs.
// Values below are projected stage pixels on a 1600 × 900 board, without a
// cinematic lens. Hips are a weight-shift proxy, not a physical mass model.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const args=process.argv.slice(2),quick=args.includes('--quick'),detail=args.includes('--detail');
const roots=args.filter(arg=>!arg.startsWith('--'));
const scenes=['three-v-three','crowd-fixture'];
const expected=['ede6cfee4540bb43bc8cae6f29ec616418bb28311c70e68405fbaccc18d9f6e7',
  'def6f6e13efc6f88102b4ecf10a0ea7d571f11e447f69f1c4714e425232b49f7'];
const hash=r=>createHash('sha256').update(JSON.stringify(r)).digest('hex');
const round=v=>Math.round(v*1e6)/1e6;
const distance=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
const second=(p,q,r)=>Math.hypot(p[0]-2*q[0]+r[0],p[1]-2*q[1]+r[1]);
const turn=(x,y)=>Math.atan2(Math.sin(y-x),Math.cos(y-x))*180/Math.PI;
const byTime=(a,b)=>a-b;

function inspectTree(root){
  const read=n=>require(path.join(root,n));
  const T=read('vendor/three.js');
  for(const module of ['roster','rules','combat','league','annals','story','campaign','stone','figures','tape'])
    read('src/'+module+'.js');
  const C=globalThis.Folio;
  C.V={}; C.FX={};
  read('src/board.js');
  // setup() constructs its fixture via newCampaign. Stub only its HUD work.
  C.app={enter(){},hud:{clearTip(){}}};
  globalThis.document={getElementById:()=>({replaceChildren(){}})};
  const version=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/class="version">[^<]*<span>([\d.]+)/)[1];
  const results=scenes.map((scene,i)=>{
    const {g,seed}=read('tests/'+scene+'.cjs').setup();
    const replay=C.fight(g.players[0],g.pve,seed,true);
    assert.equal(hash(replay),expected[i],scene+' fixed recording changed');
    const row=inspect(C,T,replay);
    assert.equal(hash(replay),expected[i],scene+' sampling altered the recording');
    return {scene,hash:expected[i],...row};
  });
  return {version,results,edges:args.includes('--edges')?inspectEdges(C,T):undefined};
}
function boardProbe(C,T,tape){
  const actors=new Map(),single=new Map(),rigs=[];
  const sin=Math.sin(37*Math.PI/180),cos=Math.cos(37*Math.PI/180),v=new T.Vector3();
  const project=p=>[p.x+800,364+sin*p.z-cos*p.y];
  for(const u of tape.list){
    const a=C.figure(u.id,{detail});
    a.id=u.id;a.mat=a.root.children[0].material;
    a.sites=Object.fromEntries(['hips','head','palmL','palmR','forearmL','forearmR','footL','footR','cape']
      .map(name=>[name,a.root.getObjectByName(name)]));
    actors.set(u.uid,a);rigs.push(a);
  }
  // Render only the skeletal matrices. The production pose function receives
  // exactly the same inputs it would from the real board at this instant.
  const board=Object.assign(Object.create(C.Board.prototype),{
    actors,over:-1,active3D:()=>true,radiance:{illuminate(){}},settings:{quality:'high',motion:true},
    renderer:{render(){for(const rig of board.actors.values())if(rig.root.visible)rig.root.updateMatrixWorld(true);}}
  });
  function frame(time,dt=1/60,head=tape,only,neutral=false){
    board.tape=head.seek(time);
    const one=only!=null;
    const states=one?[head.frame(head.units.get(only))]:head.list.map(u=>head.frame(u));
    if(one){
      single.clear();single.set(only,actors.get(states[0].u.id));board.actors=single;
      if(neutral)Object.assign(states[0],{attack:-1,cast:-1,poseCast:-1,walk:0,turn:0,chain:0,
        exchange:0,air:0,land:0,hit:0,hitImpulse:0,hitImpact:0,hitLag:0,hitSide:0,hitBack:1,cutPhase:-1,actionWeight:1});
    }else board.actors=actors;
    board.models(states,time,dt,-1);
    return states.map(f=>{
      const {u}=f,a=board.actors.get(u.uid);
      if(f.dying===1)return null;
      assert(a.root.visible&&a.id===u.id);
      const p={root:project(a.root.position)},soles={};
      for(const [key,bone] of Object.entries(a.sites)){
        p[key]=project(v.setFromMatrixPosition(bone.matrixWorld));
        if(key.startsWith('foot')){
          // Heel and toe landmarks match the sole stamps in ground.js.
          soles[key]=[-.046,.121].map((z,n)=>{
            v.set(0,n?-.089:-.09,z).applyMatrix4(bone.matrixWorld);
            return [v.x,v.z,v.y/f.size];
          });
        }
      }
      for(const [j,e] of a.edges.entries())for(const k of ['tip','guard'])
        p[k+j]=project(v.copy(e[k]).applyMatrix4(e.hand.matrixWorld));
      const local=one?Object.fromEntries(a.root.children[0].skeleton.bones.map(b=>[b.name,b.quaternion.clone()])):undefined;
      return {uid:u.uid,name:C.heroes[u.id].name,t:time,p,soles,yaw:a.root.rotation.y,local,
        hipsYaw:a.sites.hips.rotation.y,
        walk:f.walk,phase:f.stridePhase,move:u.moving,act:u.act,cut:u.cutAt,hit:u.hitAt,
        impulse:f.hitImpulse};
    });
  }
  return {actors,rigs,board,frame};
}
function inspect(C,T,replay){
  const tape=new C.Tape(replay),{actors,rigs,board,frame}=boardProbe(C,T,tape);
  const bags={};
  function sample(key,value,f,part){
    if(!Number.isFinite(value))throw Error('Nonfinite '+key+' '+f.uid+' at '+f.t);
    const bag=bags[key]??={values:[],max:-1};
    bag.values.push(value);
    if(value<=bag.max)return;
    bag.max=value;
    bag.worst={uid:f.uid,name:f.name,t:round(f.t),part,action:f.act?.type,started:f.act?.t,
      cut:f.cut??undefined,hit:f.t-f.hit<=.25?f.hit:undefined};
  }
  const last=new Map(),joins=new Set(),near=new Set(),boundaries=new Set(),interrupts=new Set();
  const actions=new Set(['move','attack','cast']);
  const hits=new Map();
  for(const e of replay.events){
    const u=last.get(e.uid);
    boundaries.add(e.t);
    if(e.duration)boundaries.add(e.t+e.duration);
    if(e.type==='stun'||e.type==='death'){
      // v1.5 interrupted wind-ups return over 155 ms. Later builds may
      // coast and release the blend over an independent 164 ms interval.
      boundaries.add(e.t+.155);boundaries.add(e.t+.164);
    }
    if(e.type==='damage'){
      const key=e.uid+'@'+e.t;
      const hit=hits.get(key)||{uid:e.uid,t:e.t,amount:0,blocked:0};
      hit.amount+=e.amount;hit.blocked+=e.blocked||0;
      hits.set(key,hit);
    }
    if(!actions.has(e.type))continue;
    if(u){
      const gap=e.t-u.t-u.duration;
      assert(gap>=-1e-6,'Overlapping actions '+e.uid+' at '+e.t);
      if(u.type!=='move'&&e.type!=='move'&&gap<=.150001){
        near.add(e);if(gap<1e-6)joins.add(e);
      }
    }
    if(e.type!=='move')boundaries.add(e.t+e.hit-e.travel);
    last.set(e.uid,e);
  }
  for(const clip of tape.movePlan?.actions?.values()||[]){
    boundaries.add(clip.t+clip.length);
    boundaries.add(clip.t+clip.visual);
  }
  const frequency=60,frames=Math.floor(tape.total*frequency);
  const reference=[];
  for(let i=0;i<=frames;i++){
    const t=i/frequency,now=frame(t);
    reference.push(now);
    for(const [j,f] of now.entries()){
      const prev=reference[i-1]?.[j],before=reference[i-2]?.[j];
      if(!prev||!f)continue;
      const yaw=turn(prev.yaw,f.yaw);
      sample('turn',Math.abs(yaw),f);
      if(before)sample('turnChange',Math.abs(yaw-turn(before.yaw,prev.yaw)),f);
      const m=f.move,landing=m?.jump&&Math.abs(t-m.t-m.duration)<.10;
      const cut=f.cut!=null&&t>=f.cut&&t-f.cut<.18;
      if(cut)interrupts.add(f.uid+'@'+f.cut);
      const walking=m&&!m.jump&&f.walk>.2&&prev.walk>.2;
      if(walking&&Number.isFinite(f.phase)&&Number.isFinite(prev.phase)){
        const radians=turn(prev.phase,f.phase)*Math.PI/180;
        sample('strideRadiansPerSec',Math.abs(radians)*frequency,f);
        sample('backwardStride',Math.max(0,-radians),f);
        for(const key of ['footR','footL']){
          // Horizontal displacement of the more stationary contact site,
          // measured on the floor. Exclude airborne points.
          const ground=f.soles[key].map((pt,k)=>{
            const old=prev.soles[key][k];
            return Math.max(Math.abs(pt[2]),Math.abs(old[2]))<.018?distance(pt,old):Infinity;
          });
          const slip=Math.min(...ground);
          if(Number.isFinite(slip))sample('stanceSlip',slip,f,key);
        }
      }
      for(const [part,p] of Object.entries(f.p)){
        const label=part.replace(/[LR0-9]$/,''),q=prev.p[part];
        const delta=distance(p,q);
        sample('step.'+label,delta,f,part);
        if(!before)continue;
        const dv=second(p,q,before.p[part]);
        sample('change.'+label,dv,f,part);
        if(part==='hips'&&landing)sample('landingHips',dv,f);
        if(part==='hips'&&m&&!m.jump&&Math.abs(t-m.t-m.duration)<.05)sample('stepEndHips',dv,f);
        if(label!=='tip')continue;
        if(cut)sample('cutTip',dv,f,part);
        if(joins.has(f.act)&&t-f.act.t<.05)sample('comboTip',dv,f,part);
        if(t-f.hit<.07)sample('hitTip',dv,f,part);
        if(f.act&&Math.abs(t-f.act.t-f.act.hit+f.act.travel)<=.051&&f.cut==null)
          sample('strikeTip',delta,f,part);
      }
    }
  }
  // Include the exact end even if the final interval is shorter than 1/60 s.
  if(frames/frequency<tape.total)reference.push(frame(tape.total,0));
  assert.equal(tape.index,replay.events.length);
  // A move can be continuous but still return to a dead stop at a combo
  // boundary. Compare tip speed across that boundary with the fastest step
  // in its ±100 ms neighbourhood. Some deliberate holds will also score low.
  for(const e of joins){
    const j=tape.list.findIndex(u=>u.uid===e.uid),index=Math.round(e.t*frequency);
    const f=reference[index]?.[j];
    if(!f||index<6||index+6>=reference.length)continue;
    const speed=[];
    for(let i=index-5;i<=index+6;i++){
      const a=reference[i-1]?.[j],b=reference[i]?.[j];
      if(!a||!b){speed.length=0;break;}
      speed.push(Math.max(...Object.keys(b.p).filter(k=>k.startsWith('tip')).map(k=>distance(b.p[k],a.p[k]))));
    }
    if(speed.length){
      const atJoin=(speed[5]+speed[6])*.5;
      sample('comboSpeed',atJoin,f);
      sample('comboSpeedShare',atJoin/Math.max(.00001,...speed),f);
    }
  }
  // Distinguish a true positional discontinuity from a fast, continuous cut.
  // Tape consumes events within 1 µs. Straddle each action boundary by 2 µs.
  let edges=0;
  // Coalesce floating-point spellings of the same boundary (e.g. .1+.2).
  for(const t of [...new Set(Array.from(boundaries,round))].sort(byTime)){
    if(t<=0||t>=tape.total)continue;
    const left=frame(t-.000002),right=frame(t+.000002);
    for(const [i,f] of right.entries()){
      const prev=left[i];if(!prev||!f)continue;
      for(const [k,p] of Object.entries(f.p))sample('boundaryPx',distance(p,prev.p[k]),f,k);
      sample('boundaryTurn',Math.abs(turn(prev.yaw,f.yaw)),f);
    }
    edges++;
  }
  assert(bags.boundaryPx.max<.20,'Position jump '+JSON.stringify(bags.boundaryPx.worst));
  assert(bags.boundaryTurn.max<.05,'Facing jump '+JSON.stringify(bags.boundaryTurn.worst));

  // Same action and state stream with only the damage cues removed. Isolates
  // physical flinch from attacking or walking. Simultaneous hits count once
  // per victim. Nearby strikes may overlap in this diagnostic. A completely
  // blocked packet is grouped separately. Heavy here means more than 160
  // points before the shield, a reporting bin independent of gameplay.
  const quiet=new C.Tape({...replay,events:replay.events.filter(e=>e.type!=='damage')});
  for(const lag of [.033,.062,.097])for(const hit of hits.values()){
    const t=hit.t+lag,idx=tape.list.findIndex(u=>u.uid===hit.uid);
    const f=frame(t)[idx],other=frame(t,1/60,quiet)[idx];
    if(!f||!other)continue;
    const tier=hit.blocked>=hit.amount?'blocked':hit.amount>160?'heavy':'light';
    const phase=lag===.033?'':Math.round(lag*1000)+'ms.';
    for(const key of ['hips','head','tip0']){
      const shift=distance(f.p[key],other.p[key]);
      sample(phase+'flinch.'+key,shift,f);
      sample(phase+tier+'.'+key,shift,f);
    }
  }

  // Run the *whole* timeline on different clocks. Compare only instants
  // shared with the canonical 60 Hz samples, including out-of-order scrubs.
  let checked=0,maxError=0;
  function verify(now,index){
    const expected=reference[index];
    for(const [i,f] of now.entries()){
      const fixed=expected[i];
      assert.equal(!!f,!!fixed);
      if(!fixed)continue;
      let error=Math.max(Math.abs(turn(fixed.yaw,f.yaw)),Math.abs(f.walk-fixed.walk),
        Math.abs((f.phase??0)-(fixed.phase??0)),Math.abs(f.impulse-fixed.impulse));
      for(const [key,p] of Object.entries(f.p))error=Math.max(error,distance(p,fixed.p[key]));
      assert(error<1e-5,'Time-dependent pose '+f.uid+' at '+f.t+', error '+error);
      maxError=Math.max(error,maxError);checked++;
    }
  }
  const schedules=quick?[[30,2],[60,.5]]:[[30,1],[60,.5],[60,2],[60,3],[144,1]];
  for(const [fps,rate] of schedules){
    for(let i=0;i*rate<=tape.total*fps;i++){
      const tick=i*rate*frequency/fps;
      const integral=Number.isInteger(tick);
      const poses=frame(integral?tick/frequency:i*rate/fps,1/fps);
      if(integral)verify(poses,tick);
    }
    verify(frame(tape.total,0),reference.length-1);
  }
  for(let i=frames;i>=0;i-=37){
    verify(frame(i/frequency,0),i);
    verify(frame(i/frequency,0),i);
  }
  // Historical trail queries must reproduce the live guard and tip, even
  // across a backwards seek. Reading them must leave the live actor intact.
  let history=null;
  if(tape.motionAt&&rigs[0].sampler){
    history={points:0,maxError:0,peakCache:0};
    const sampleEdges=f=>{
      const pairs=C.Board.prototype.bladeEdges.call(board,f.uid,f.t);
      assert(pairs?.length,'Missing weapon history for '+f.uid);
      for(const [i,pair] of pairs.entries())for(const [k,{x,y}] of pair.entries()){
        const error=distance([x,y],f.p[(k?'tip':'guard')+i]);
        assert(error<1e-5,'Weapon trail mismatch '+f.uid+' at '+f.t+' by '+error+' px');
        history.maxError=Math.max(history.maxError,error);history.points++;
      }
      history.peakCache=Math.max(history.peakCache,actors.get(f.uid).past?.size||0);
    };
    const pose=()=>rigs.map(r=>r.root.children[0].skeleton.bones.flatMap(b=>
      [...b.position.toArray(),...b.quaternion.toArray(),...b.scale.toArray(),...b.matrixWorld.elements]));
    frame(tape.total*.41,0);
    const saved=pose(),time=tape.time,index=tape.index;
    for(let i=frames;i>=0;i-=quick?11:3)for(const f of reference[i])if(f)sampleEdges(f);
    assert.deepEqual(pose(),saved,'Sampling changed the visible rig');
    assert.equal(tape.time,time);assert.equal(tape.index,index);
    assert(history.peakCache<=36,'Weapon history grew beyond its per-actor budget');
    // Reuse the same actors with a different tape at the same timestamps.
    // A cache keyed only by absolute time would replay the previous hit pose.
    const hit=[...hits.values()].find(h=>h.amount>h.blocked);
    for(const head of [tape,quiet,tape]){
      const f=frame(hit.t+.062,0,head).find(x=>x?.uid===hit.uid);
      sampleEdges(f);
    }
  }
  for(const rig of rigs)rig.dispose();
  const metrics={};
  for(const [key,{values,max,worst}] of Object.entries(bags)){
    values.sort(byTime);
    const quantile=q=>round(values[Math.ceil(values.length*q)-1]);
    metrics[key]={n:values.length,median:quantile(.5),p95:quantile(.95),max:round(max),worst};
  }
  return {frames:reference.length,edges,schedules,checked,maxError,history,joins:joins.size,within150ms:near.size,
    interruptions:[...interrupts],metrics};
}

// Keep a reproducible mix of first-turn leaps, spin attacks and projectiles.
// The simulation and roster come exclusively from the build being inspected.
function* formations(C){
  let state=458913;
  function roll(n){
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    return Math.floor(n*state/2**32);
  }
  const rogues=C.ids.filter(id=>C.heroes[id].role==='rogue');
  function side(prefix,n){
    const board=Array(28).fill(null),ids=[...C.ids];
    for(let k=0;k<n;k++){
      let index=roll(ids.length);
      if(k===0&&roll(3)!==0)index=ids.indexOf(rogues[roll(rogues.length)]);
      if(k===1&&roll(3)===0)index=ids.indexOf(prefix==='a'?'forge':'lion');
      if(k===2&&roll(3)===0)index=ids.indexOf(prefix==='a'?'ember':'frost');
      const [id]=ids.splice(index<0?ids.length-1:index,1);
      let slot=roll(board.length);
      while(board[slot])slot=(slot+1)%board.length;
      board[slot]={id,uid:prefix+k,star:2,items:roll(2)?['spring']:[]};
    }
    return {board};
  }
  for(let seed=1006;seed<1126;seed++){
    const n=1+roll(9);
    yield {seed,replay:C.fight(side('a',n),side('b',n),seed,true)};
  }
}
function inspectEdges(C,T){
  const {actors,rigs,frame}=boardProbe(C,T,{list:C.ids.map(id=>({id,uid:id}))});
  const modern=!!C.Tape.prototype.motionAt,digest=createHash('sha256');
  const seen=new Set(),counts={},peaks={},idle={checks:0,maxMatrixError:0},casts=new Set();
  const muzzle={launched:0,suppressed:0};
  const stepStats=()=>({actions:0,overlaps:0,nextStrike:0,maxPx:0,maxDeg:0,tipChanges:[]});
  const steps={recorded:stepStats(),synthetic150ms:stepStats()};
  function first(key){
    if(seen.has(key))return false;
    seen.add(key);return true;
  }
  function peak(key,value,context,part){
    assert(Number.isFinite(value),'Non-finite '+key+' '+JSON.stringify(context));
    if(!peaks[key]||value>peaks[key].value)peaks[key]={...context,part,value:round(value)};
  }
  // Check recovery into the first moving foot, its fade-out, and the end of
  // the step. A projected tip may move quickly and still be continuous.
  function moveExit(tape,prev,move,next,stats,context){
    const {uid,t}=move,at=time=>frame(time,0,tape,uid)[0];
    const end=prev.t+(tape.movePlan?.actions.get(prev).length??prev.duration);
    const state=time=>tape.seek(time).frame(tape.units.get(uid));
    stats.actions++;
    if(next.type!=='move')stats.nextStrike++;
    if(end>t+1e-6){
      const blend=state((end+t)/2);
      assert(blend.walk>0&&blend[prev.type]>=0,'Missing moving recovery '+JSON.stringify(context));
      stats.overlaps++;
    }
    if(modern){
      assert(end>t&&end<next.t,'Recovery crosses next action '+JSON.stringify(context));
      const left=state(next.t-.000002),right=state(next.t+.000002);
      assert(left.attack<0&&left.cast<0,'Old action remains '+JSON.stringify(context));
      if(next.type!=='move')assert(right[next.type]>=0,'Missing follow-up '+JSON.stringify(context));
    }
    for(const knot of [t,end,next.t]){
      const a=at(knot-.000002),b=at(knot+.000002);
      for(const [k,p] of Object.entries(a.p))stats.maxPx=Math.max(stats.maxPx,distance(p,b.p[k]));
      for(const [k,q] of Object.entries(a.local))
        stats.maxDeg=Math.max(stats.maxDeg,q.angleTo(b.local[k])*180/Math.PI);
    }
    let before,old,largest=0;
    for(let i=-8;i<=12;i++){
      const f=at(t+i/60);
      if(before)for(const [k,p] of Object.entries(f.p))if(k.startsWith('tip'))
        largest=Math.max(largest,second(p,old.p[k],before.p[k]));
      before=old;old=f;
    }
    if(largest>(stats.worst?.value??-1))stats.worst={...context,value:round(largest)};
    stats.tipChanges.push(largest);
  }
  for(const {seed,replay} of formations(C)){
    digest.update(JSON.stringify(replay));
    const ids=new Map(replay.fighters.map(f=>[f.uid,f.id])),last=new Map(),tape=new C.Tape(replay);
    const pose=(uid,time)=>frame(time,0,tape,uid)[0];
    for(const [index,e] of replay.events.entries()){
      const {uid,t,type}=e,id=ids.get(uid),prev=last.get(uid);
      const context={seed,uid,id,t};
      const act=type==='cast'||type==='attack',move=type==='move';
      const gap=prev?round(t-prev.t-prev.duration):Infinity;
      const handoff=gap===0;
      let kind;
      // Test every eligible cast. The canceled case can come after the
      // hypothetical muzzle cue but before the simulation's launch tick.
      if(modern&&type==='cast'&&(id==='ember'||id==='arrow')){
        const clip=tape.movePlan.actions.get(e),cues=[];
        const aborted=replay.events.slice(index+1).some(x=>x.uid===uid&&
          (x.type==='death'||x.type==='stun')&&x.t<t+e.hit-e.travel-1e-6);
        assert.equal(clip.cut!=null,aborted,'Interrupted cast '+JSON.stringify(context));
        tape.seek(t).seek(t+e.hit,event=>{
          if(event.uid===uid&&event.muzzle)cues.push(event.t);
        });
        assert.equal(cues.length,aborted?0:1,'Launch cue '+JSON.stringify(context));
        if(cues.length){
          assert(Math.abs(cues[0]-t-clip.visual)<1e-6);
          muzzle.launched++;
        }else muzzle.suppressed++;
      }
      if(type==='cast')casts.add(id);
      if(act||move){
        assert(gap>=-1e-6,'Overlapping actions '+JSON.stringify(context));
        last.set(uid,e);
        if(move&&prev&&prev.type!=='move'&&gap<(prev.type==='attack'?.112:.082)){
          const next=replay.events.slice(index+1).find(x=>x.uid===uid&&['move','attack','cast'].includes(x.type));
          assert(next&&Math.abs(next.t-t-e.duration)<1e-6,'Missing immediate follow-up '+JSON.stringify(context));
          moveExit(tape,prev,e,next,steps.recorded,context);
          if(next.type!=='move'){
            // Real walking steps last .30 s. Keep this separate from the
            // recording: halve one step and launch the next action at its end.
            const short={...e,duration:.15},strike={...next,t:t+.15};
            const events=[...replay.events.slice(0,index),short,strike];
            const test=new C.Tape({...replay,events,time:t+2,winner:-1});
            moveExit(test,prev,short,strike,steps.synthetic150ms,context);
          }
        }
        if(handoff&&move&&prev.jump)kind='leapRun';
        else if(handoff&&act&&prev.type!=='move'&&first('chain/'+id))kind='chain';
        else if(first(type+'/'+id))kind=type;
        else if(gap<.18&&first([prev.type,type,id,gap].join('/'))){
          kind=gap?'shortGap':'handoff';
          context.from=prev.type;context.to=type;context.gap=gap;
        }
      }else if(type==='damage'&&first('hit/'+id))kind='hit';
      else if(prev&&(type==='death'||type==='stun')){
        if(prev.type==='move'&&t<prev.t+prev.duration-1e-6)kind='move-'+type;
        if(prev.type==='attack'&&t<prev.t+prev.hit-prev.travel-1e-6)kind='attackCut';
        if(prev.type==='cast'&&t<prev.t+prev.hit-prev.travel-1e-6){
          kind='castCut';
          if(id==='forge')kind=t-prev.t>=.25-1e-6?'lateSpin':'earlySpin';
          if((id==='ember'||id==='arrow')&&t-prev.t>.22)kind='shotCut';
        }
      }
      if(!kind)continue;
      context.kind=kind;
      counts[kind]=(counts[kind]||0)+1;
      if(t>0){
        const left=pose(uid,t-.000002),right=pose(uid,t+.000002);
        for(const [part,p] of Object.entries(left.p)){
          const diff=distance(p,right.p[part]);
          peak('boundaryPx',diff,context,part);
          if(kind==='leapRun')peak('leapRunPx',diff,context,part);
        }
        for(const [part,q] of Object.entries(left.local))
          peak('boundaryDeg',q.angleTo(right.local[part])*180/Math.PI,context,part);
      }
      // Follow the first action of each kind per actor, plus every unusual
      // handoff or interruption. Unwrap yaw before measuring reverse motion.
      let before,old,reverse=0;
      const end=kind===type?Math.ceil(e.duration*60):12;
      for(let i=-Math.min(Math.round(t*60),6);i<=end;i++){
        const f=pose(uid,t+i/60);
        if(!f)break;
        if(old){
          const when={...context,at:round(f.t)};
          for(const [part,q] of Object.entries(f.local))
            peak('jointDeg',q.angleTo(old.local[part])*180/Math.PI,when,part);
          for(const [part,p] of Object.entries(f.p)){
            if(part.startsWith('tip')&&kind==='lateSpin'&&i>0)
              peak('lateSpinTipPx',distance(p,old.p[part]),when,part);
            if(before)peak('changePx',second(p,old.p[part],before.p[part]),when,part);
          }
          if(i>0&&kind==='lateSpin')reverse+=Math.max(0,-turn(old.hipsYaw,f.hipsYaw));
        }
        before=old;old=f;
      }
      if(kind==='lateSpin')peak('lateSpinReverseDeg',reverse,context,'hips');
      // Truncate a real recording after a transition. The idle comparison
      // preserves breathing phase, location and heading. Compare *all* bones,
      // including cloth and weapon parts outside the projected landmarks.
      if(type==='death'||!['hit','chain','leapRun','cast','lateSpin','attackCut'].includes(kind)||
         !first('idle/'+kind+'/'+id))continue;
      const prefix=new C.Tape({...replay,events:replay.events.slice(0,index+1),time:t+3,winner:-1});
      const bones=actors.get(id).root.children[0].skeleton.bones;
      const rest=t+2;
      if(modern){
        const field={hit:'hitImpulse',chain:'chain',leapRun:'land'}[kind];
        const at=t+(kind==='hit'?.062:0);
        if(field){
          prefix.seek(at);
          assert(prefix.frame(prefix.units.get(uid))[field]>0,'Unexercised '+field+' '+JSON.stringify(context));
        }
      }
      frame(rest,0,prefix,uid);
      const saved=bones.flatMap(b=>b.matrixWorld.toArray()),f=prefix.frame(prefix.units.get(uid));
      for(const field of ['chain','exchange','hit','hitImpulse','hitImpact','hitLag','land','walk','air','turn'])
        assert.equal(f[field]??0,0,'Lingering '+field+' '+JSON.stringify(context));
      frame(rest,0,prefix,uid,true);
      const clean=bones.flatMap(b=>b.matrixWorld.toArray());
      const error=Math.max(...clean.map((x,i)=>Math.abs(x-saved[i])));
      assert(error<1e-6,'Idle mismatch '+JSON.stringify(context)+' error '+error);
      idle.maxMatrixError=Math.max(idle.maxMatrixError,error);idle.checks++;
    }
  }
  for(const rig of rigs)rig.dispose();
  for(const stats of Object.values(steps)){
    const changes=stats.tipChanges.sort(byTime),n=changes.length;
    assert(stats.nextStrike>0&&n===stats.actions);
    if(modern)assert(stats.maxPx<.2&&stats.maxDeg<.1,'Moving recovery discontinuity '+JSON.stringify(stats));
    stats.tipChanges={median:round(changes[Math.ceil(n*.5)-1]),p95:round(changes[Math.ceil(n*.95)-1]),
      max:round(changes[n-1])};
  }
  assert.equal(casts.size,C.ids.length,'Missing hero skill');
  for(const key of ['move','attack','cast','hit','chain'])
    assert.equal(counts[key],C.ids.length,'Partial roster coverage for '+key);
  for(const key of ['leapRun','lateSpin','earlySpin','shotCut','move-stun','move-death','attackCut','shortGap'])
    assert(counts[key]>0,'No coverage for '+key);
  if(modern){
    assert(muzzle.launched>0&&muzzle.suppressed>0,'No live or canceled muzzle cue coverage');
    assert(peaks.boundaryPx.value<.2,'Position jump '+JSON.stringify(peaks.boundaryPx));
    assert(peaks.boundaryDeg.value<.1,'Joint jump '+JSON.stringify(peaks.boundaryDeg));
    assert(peaks.lateSpinReverseDeg.value<30,'Spin rewound '+JSON.stringify(peaks.lateSpinReverseDeg));
  }
  const recordingHash=digest.digest('hex');
  assert.equal(recordingHash,'fbc0f74f21dba4933544b302e0c823b6a2009675ed32d6c0b9450afcfbbab397',
    'Additional combat recordings changed');
  return {hash:recordingHash,casts:casts.size,counts,peaks,idle,muzzle:modern?muzzle:null,steps};
}
function compare(){
  if(!roots.length)roots.push(path.join(__dirname,'..'));
  const label=args.find(arg=>arg.startsWith('--label='))?.slice(8)||'motion';
  assert(/^[a-zA-Z0-9_-]{1,60}$/.test(label),'Use a short alphanumeric label');
  const builds=roots.map(root=>{
    const dir=path.resolve(root);
    assert(fs.existsSync(path.join(dir,'src','figures.js')),'Expected a chess folder: '+dir);
    const result=execFileSync(process.execPath,[__filename,'--measure',dir,...(quick?['--quick']:[]),
      ...(detail?['--detail']:[]),...(args.includes('--edges')?['--edges']:[])],{encoding:'utf8',maxBuffer:4*1024*1024});
    return {source:path.relative(path.resolve(__dirname,'../..'),dir),...JSON.parse(result)};
  });
  const target=path.resolve(__dirname,'../../.build/chess/v16/qa',label+'.json');
  if(builds[0].edges)for(const {version,edges} of builds){
    assert.equal(edges.hash,builds[0].edges.hash,'Additional combat recordings changed');
    console.log('120 formations',version,edges.hash.slice(0,12),edges.counts,edges.idle,
      edges.muzzle,edges.steps,edges.peaks);
  }
  fs.mkdirSync(path.dirname(target),{recursive:true});
  const units={step:'projected px per frame',change:'delta of step vectors in px per frame squared',
    turn:'degrees per frame',stanceSlip:'ground xz units per frame, heel or toe below .018 local height',
    comboSpeedShare:'mean of 2 joining steps divided by maximum within +/-100 ms',
    flinch:'projected px relative to the same replay with damage cues omitted at +33 ms unless specified'};
  fs.writeFileSync(target,JSON.stringify({detail,quick,stage:[1600,900],hz:60,units,builds},null,2)+'\n');
  for(const [i,scene] of scenes.entries()){
    const tests=builds.map(row=>row.results[i]);
    console.log(scene,expected[i].slice(0,12),'|',builds.map(b=>b.version).join('  →  '));
    for(const key of ['landingHips','stepEndHips','turn','turnChange','step.hips','step.tip','change.tip',
      'comboTip','comboSpeedShare','cutTip','hitTip','strikeTip','stanceSlip','boundaryPx','flinch.hips','flinch.head']){
      if(!tests.some(r=>r.metrics[key]))continue;
      console.log(key.padEnd(16),tests.map(r=>{
        const m=r.metrics[key];if(!m)return '—';
        return m.median+' / '+m.max+' @ '+m.worst.uid+' '+m.worst.t+'s';
      }).join('  →  '));
    }
    console.log('Checks',tests.map(r=>({poses:r.checked,boundaries:r.edges,combos:r.joins,
      cuts:r.interruptions.length,replayError:r.maxError,history:r.history})));
  }
  console.log('Median / max. Stage px per 60 Hz step or change in step, degrees for turn. Details:',target);
}
if(args.includes('--measure')){
  assert.equal(roots.length,1);
  process.stdout.write(JSON.stringify(inspectTree(path.resolve(roots[0]))));
}else compare();
