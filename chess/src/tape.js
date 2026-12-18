/* The simulation runs once per round. Replay, skip, pause and the damage meter all
 * read this small, deterministic playback head. No animation changes match state. */
(function (C) {
  'use strict';
  const clamp = (x, a=0, b=1) => Math.max(a, Math.min(x,b));
  const mix = (a,b,t) => a + (b-a)*t;
  const ease = t=> t*t*(3-2*t);
  const tau = Math.PI*2;
  const diff = (x,y) => Math.atan2(Math.sin(y-x),Math.cos(y-x));
  // Perspective fit to Court's inner keystone rectangle. All input and layers
  // share these points, independent of GPU availability or window DPI.
  const plane = Array.from({length:56},(_,cell)=>{
    const r = (cell/7)|0, t = (r+.69)/8.38;
    const depth = t/(1+.23*(1-t));
    const step = 110.5+29.5*depth, ry= (456/8.38)*1.23/((1+.23*(1-t))**2)*.649;
    return {x:800+(cell%7+(r%2)*.5-3.25)*step, y:156+455*depth, rx:step*.485, ry, size:step*.617, cell};
  });
  const seats = Array.from({length:9},(_,i)=>({x:800+(i-4)*110,y:681,rx:51,ry:23,size:54,cell:56+i}));
  const points = plane.concat(seats);
  function point(slot,side=0){ return points[side===1?27-slot:slot+28]; }
  function slotAt(x,y,allowEnemy=false) {
    if (y>=615 && y<=711) {
      const i=Math.round((x-800)/110)+4;
      return i>=0 && i<=8 ? 28+i : -1;
    }
    let best=Infinity,slot=-1;
    for (let i=allowEnemy?0:28; i<56; ++i) {
      const p=points[i],ax=Math.abs((p.x-x)/p.rx),ay=Math.abs((p.y-y)/p.ry);
      const d=Math.max(ax,.5*ax+ay);
      if(d<best && d<1.09) {best=d;slot=i>=28?i-28:100+(27-i);}
    }
    return slot;
  }
  function angle(a,b) {return Math.atan2(b.x-a.x,(b.y-a.y)*1.66);}
  function seed(uid){
    let n=17;
    for(const s of String(uid))n=(n*37+s.charCodeAt(0))%7919;
    return n*.191;
  }
  const aliveStats = () => ({damage:0,heal:0,taken:0,shield:0,casts:0,kills:0});
  function actor(f){
    const p=points[f.cell];
    return {...f, seed:seed(f.uid), face:f.side?(p.x<800?.52:-.52):(p.x<800?2.62:-2.62),
      moving:null, motion:null, act:null, cutAt:null, hitAt:-100, lastHitAt:-100, deathAt:-1, stunUntil:0, tailHp:f.hp,
      healthAt:-100, stats:{...aliveStats(),shield:f.shield || 0}, aimAt:-10, focus:null};
  }
  // Plan only the presentation path. The grid, collision checks and combat
  // ticks stay in the recording. Two contiguous steps share the same velocity
  // at their common hex centre and the same foot phase through a turn.
  function paths(events) {
    const last=new Map(),segments=new Map();
    for(const e of events){
      if(e.type!=='move')continue;
      const a=points[e.from],b=points[e.to],prev=last.get(e.uid);
      const m={e,a,b,prev,ax:0,ay:0,bx:0,by:0,first:true,last:true,phase:0};
      const length=Math.hypot(b.x-a.x,1.66*(b.y-a.y));
      m.stride=length/((a.size+b.size)*.5)*tau/1.64;
      if(prev&&!e.jump&&!prev.e.jump&&prev.e.to===e.from&&Math.abs(prev.e.t+prev.e.duration-e.t)<1e-5){
        const sec=e.duration+prev.e.duration;
        const dx=(b.x-prev.a.x)/sec,dy=(b.y-prev.a.y)/sec;
        prev.bx=dx*prev.e.duration;prev.by=dy*prev.e.duration;
        m.ax=dx*e.duration;m.ay=dy*e.duration;
        m.phase=prev.phase+prev.stride;
        m.first=prev.last=false;
      }
      segments.set(e,m);last.set(e.uid,m);
    }
    return segments;
  }
  function location(u,time) {
    let m=u.motion;
    if(!m)return points[u.cell];
    while(time<m.e.t&&m.prev)m=m.prev;
    return onPath(m,time);
  }
  function onPath(m,time) {
    const {a,b,e}=m,f=clamp((time-e.t)/e.duration);
    if(f>=1)return b;
    const q=ease(f);
    if(e.jump){
      const z=.5-.5*Math.cos(tau*f);
      return {x:mix(a.x,b.x,q),y:mix(a.y,b.y,q),size:mix(a.size,b.size,q),lift:145*z};
    }
    const start=f*(1-f)*(1-f),end=f*f*(f-1);
    return {x:mix(a.x,b.x,q)+m.ax*start+m.bx*end,y:mix(a.y,b.y,q)+m.ay*start+m.by*end,
      size:mix(a.size,b.size,q),lift:0};
  }
  // The two instantaneous ranged skills resolve on the same tick as the
  // damage. Start their *visual* projectile a little earlier. No timing in
  // the combat record changes and interrupted casts never launch one.
  function flightTime(e,id) {
    if(e.type==='cast'&&((id==='ember'&&e.fx==='burst')||(id==='arrow'&&e.fx==='ray')))return .135;
    return e.travel||0;
  }
  const ramp=t=>ease(clamp(t));
  const pulse=(t,a,b,c)=>ramp((t-a)/(b-a))*ramp((c-t)/(c-b));
  function recent(list,t) {
    let lo=0,hi=list.length;
    while(lo<hi){
      const i=(lo+hi)>>>1;
      if(list[i].t<=t)lo=i+1;else hi=i;
    }
    return lo-1;
  }
  function position(track,t) {
    const m=track.moves[recent(track.moves,t)];
    return m?onPath(m,t):points[track.f.cell];
  }
  // An unwrapped heading and bounded angular velocity let an actor start a
  // turn with the weight shift, including while descending from an initial leap.
  function heading(track,e,goal) {
    const list=track.turns,prev=list.at(-1);
    const from=prev?prev.from+prev.delta:track.initial;
    const delta=diff(from,goal),amount=Math.abs(delta)/Math.PI;
    if(amount<1e-6)return;
    const lead=e.type==='move'?.035+.065*amount:.035+.108*amount;
    const start=Math.max(0,e.t-lead,prev?.end||0);
    const end=e.t+(e.jump?.212:e.type==='move'?.106+.077*amount:.078+.078*amount);
    list.push({t:start,end,from,delta});
  }
  // Integrate a smooth acceleration ramp, a constant-speed middle and
  // its reflection. A half turn no longer whips through one extreme frame.
  function bearing(track,t) {
    const a=track.turns[recent(track.turns,t)];
    if(!a)return {yaw:track.initial,turn:0};
    if(t>=a.end)return {yaw:a.from+a.delta,turn:0};
    const d=a.end-a.t,f=(t-a.t)/d,r=.27,x=Math.min(f,1-f),k=x/r;
    const p=x<r?r*k*k*k*(1-.5*k):x-r*.5;
    const q=p/(1-r),rate=ramp(k)/(d*(1-r));
    return {yaw:a.from+a.delta*(f<.5?q:1-q),turn:clamp(a.delta*rate/14,-1,1)};
  }
  function plan(replay,segments) {
    const tracks=new Map(),actions=new Map();
    for(const f of replay.fighters){
      tracks.set(f.uid,{f,initial:actor(f).face,moves:[],turns:[],events:[],blows:[],clips:[],death:Infinity});
    }
    for(const e of replay.events) {
      const tr=tracks.get(e.uid);
      if(!tr)continue;
      if(e.type==='move'){
        const m=segments.get(e);
        m.t=e.t;
        // A phase measured along the path shares the incoming and outgoing
        // speed at a corner, even when perspective changes cell size.
        m.entry=Math.hypot(m.ax,m.ay*1.66)/m.a.size*tau/1.64;
        m.exit=Math.hypot(m.bx,m.by*1.66)/m.b.size*tau/1.64;
        tr.moves.push(m);
      }
      if(e.type==='move'||e.type==='attack'||e.type==='cast')tr.events.push(e);
    }
    for(const e of replay.events){
      const tr=tracks.get(e.uid);
      if(!tr)continue;
      const f=tr.f;
      if(e.type==='damage'){
        const source=tracks.get(e.source);
        const dir=source?angle(position(source,e.t),position(tr,e.t)):null;
        const hp=Math.max(1,f.maxHp||f.hp),wound=Math.max(0,e.amount-(e.blocked||0));
        const force=wound===0?.21:clamp(.27+2.6*wound/hp+(e.crit?.135:0)+(e.kind==='skill'?.115:0),.27,1);
        tr.blows.push({t:e.t,dir,force});
      }else if(e.type==='stun'||e.type==='death'){
        const clip=tr.clips.at(-1);
        if(clip&&clip.cut==null&&e.t<clip.t+clip.strike-1e-6)clip.cut=e.t;
        if(e.type==='death')tr.death=e.t;
      }else if(e.type==='attack'||e.type==='cast'){
        const strike=clamp(e.hit-(e.travel||0),.08,e.duration*.82);
        const clip={t:e.t,e,strike,visual:e.hit-flightTime(e,f.id),cut:null};
        actions.set(e,clip);tr.clips.push(clip);
      }
    }
    for(const tr of tracks.values()){
      for(let i=0;i<tr.events.length;i++){
        const e=tr.events[i],next=tr.events[i+1];
        if(e.type==='move'){heading(tr,e,angle(points[e.from],points[e.to]));continue;}
        const clip=actions.get(e),target=tracks.get(e.target);
        if(clip.cut!=null)clip.visual=clip.strike;
        if(target&&e.target!==e.uid){
          heading(tr,e,angle(position(tr,e.t),position(target,e.t+clip.visual)));
        }
        const gap=next?Math.max(0,next.t-e.t-e.duration):Infinity;
        const extra=e.type==='attack'?.112:.082;
        // Let the upper body finish its follow-through over the first step.
        // A step lasts .30 s. Cap the overlap even for a shortened replay.
        clip.length=e.duration+Math.min(extra,gap+(next?.type==='move'?next.duration:0));
        if(clip.cut!=null)clip.cutPhase=actionProgress(clip,clip.cut,clip.strike);
        if(next&&next.type!=='move'&&gap<.18&&clip.cut==null){
          // Carry the counter-rotation into the next wind-up. The carry
          // vanishes on both sides of a long pause, never on a hard switch.
          const n=actions.get(next),start=e.t+clip.visual+.026;
          const link={start,at:next.t,ready:Math.min(next.t-.014,start+.123),leave:next.t+.024,
            end:next.t+Math.min(.165,n.visual*.81),weight:1-.58*ramp(gap/.18)};
          n.from=clip.to=link;
        }
      }
      delete tr.events;
    }
    return {tracks,actions};
  }
  function carry(link,t){
    return !link?0:link.weight*ramp((t-link.start)/(link.ready-link.start))*ramp((link.end-t)/(link.end-link.leave));
  }
  // Cubic Hermite. The old linear pieces met with two different velocities
  // at release. Both halves now share the same slope at the exact hit frame.
  function pace(x,a,b) {
    return x+x*(1-x)*((a-1)*(1-x)-(b-1)*x);
  }
  function actionProgress(clip,t,hit) {
    if(!clip||t<clip.t||t>=clip.t+clip.length)return -1;
    const dt=t-clip.t,recover=clip.length-hit;
    const before=.45/hit,after=.55/recover;
    const rate=.92*2*before*after/(before+after);
    if(dt<=hit)return .45*pace(dt/hit,1.13,rate/before);
    return .45+.55*pace((dt-hit)/recover,rate/after,1.28);
  }
  function actionAt(tr,t) {
    const clip=tr.clips[recent(tr.clips,t)];
    if(!clip)return {attack:-1,cast:-1,chain:0,exchange:0,cutPhase:-1,actionWeight:1};
    const {cut,e}=clip;
    const interrupted=cut!=null&&t>=cut;
    const fade=interrupted?clamp((t-cut)/.164):0;
    const actionWeight=1-ease(fade);
    const cutPhase=interrupted?clip.cutPhase:-1;
    // A cancelled blow does not play its wind-up backwards. Coast forward
    // for a fraction of the remaining wind-up, and release the pose itself.
    const room=interrupted?Math.min(.046,(clip.t+clip.strike-cut)*.72):0;
    const dt=interrupted?cut+room*(1-Math.exp(-(t-cut)/Math.max(.001,room))):t;
    const u=fade>=1?-1:actionProgress(clip,dt,clip.strike);
    const cast=e.type==='cast';
    const visual=clip.strike!==clip.visual?actionProgress(clip,dt,clip.visual):u;
    const link=clip.from&&t<=clip.from.end?clip.from:clip.to;
    const chain=actionWeight*carry(link,t);
    const exchange=chain?chain*(2*ramp(.5+5*(t-link.at))-1):0;
    return {attack:cast?-1:u,cast:cast?u:-1,poseCast:cast?visual:-1,actionWeight,chain,exchange,cutPhase};
  }
  function landing(m,t) {
    if(!m?.last)return 0;
    const dt=t-m.t-m.e.duration;
    return m.e.jump?pulse(dt,-.105,.018,.186):.26*pulse(dt,-.078,0,.127);
  }
  function walkAt(m,t) {
    if(!m)return {walk:0,air:0,land:0};
    const age=t-m.t,left=m.e.duration-age,jump=m.e.jump;
    // The first running step may start on the exact leap landing tick.
    // Preserve the preceding compression while the new foot starts to move.
    const land=landing(m,t)+(age<.186?landing(m.prev,t):0);
    if(left<=0)return {walk:0,air:0,land};
    const f=clamp(age/m.e.duration);
    const weight=(m.first?ramp(age/.104):1)*(m.last?ramp(left/.118):1);
    if(jump)return {walk:.46*weight,stridePhase:1.29+1.54*ease(f),air:weight,
      land:land+.55*pulse(age,0,.038,.12)};
    const stridePhase=m.phase+ease(f)*m.stride+f*(1-f)*((1-f)*m.entry-f*m.exit);
    return {walk:.97*weight,stridePhase,land,air:0};
  }
  function impulse(tr,t,yaw) {
    let amp=0,lag=0,x=0,z=0,weight=0;
    const blows=tr.blows;
    for(let i=recent(blows,t);i>=0;--i){
      const b=blows[i],dt=t-b.t;
      if(dt>=.31)break;
      const now=b.force*pulse(dt,0,.062,.268);
      const delayed=b.force*pulse(dt-.035,0,.062,.268);
      const w=now+.5*delayed,dir=b.dir==null?Math.PI:b.dir-yaw;
      // Independent overlapping reactions saturate without a discontinuity.
      amp+=(1-amp)*now;lag+=(1-lag)*delayed;
      x+=Math.sin(dir)*w;z-=Math.cos(dir)*w;weight+=w;
    }
    return {hitImpulse:amp,hitLag:lag,hitSide:weight?x/weight:0,hitBack:weight?z/weight:1};
  }
  class Tape {
    constructor(replay) {
      this.data=replay;
      this.total=replay.time+1.02;
      this.paths=paths(replay.events);
      this.movePlan=plan(replay,this.paths);
      this.reset();
    }
    reset() {
      this.time=0;this.index=0;this.fx=[];this.overtime=false;
      this.list=this.data.fighters.map(actor);
      this.units=new Map(this.list.map(f=>[f.uid,f]));
    }
    at(uid, t=this.time) {
      const u=this.units.get(uid);
      return u && location(u,t);
    }
    // Pose sampling has no dependency on the preceding rendered frame.
    // The same track also supplies historical blade anchors across a seek.
    motionAt(u,t=this.time) {
      const tr=this.movePlan.tracks.get(u.uid);
      const m=tr.moves[recent(tr.moves,t)];
      const p=m?onPath(m,t):points[tr.f.cell];
      const face=bearing(tr,t),step=walkAt(m,t);
      if(step.stridePhase!=null&&!m.e.jump&&u.seed%2>=1)step.stridePhase+=Math.PI;
      return {u,x:p.x,y:p.y,...face,lift:p.lift||0,size:scale(u)*p.size,
        dying:t>=tr.death?clamp((t-tr.death)/.83):-1,
        ...step,...actionAt(tr,t),...impulse(tr,t,face.yaw),
        win:this.data.winner===u.side&&t<tr.death?ramp((t-this.data.time-.07)/.48):0};
    }
    frame(u) {
      const t=this.time,f=this.motionAt(u,t);
      f.stun=Math.max(0,u.stunUntil-t);
      f.hit=clamp(1-(t-u.hitAt)/.23);
      f.trail=mix(u.tailHp,u.hp,ease(clamp((t-u.healthAt-.12)/.38)));
      return f;
    }
    // Keep a sporadic stalled callback (resize, texture upload, etc.) from
    // consuming an entire wind-up. Continuous low refresh rates still play
    // at wall-clock speed. Only local playback uses this clock, never the host.
    step(dt,rate,stop=this.total,onEvent) {
      const previous=this.period||1/60;
      const limit=Math.max(1/30,previous*1.85);
      const elapsed=clamp(dt,0,.25);
      this.period=mix(previous,Math.min(elapsed,.10),.22);
      // Carry replay seconds, not wall seconds. A rate change during
      // recovery must not rescale time already spent at the old rate.
      const owed=this.backlog||0,seconds=Math.min(limit,elapsed);
      const paid=Math.min(owed,Math.min(elapsed*.10,limit-seconds)*rate);
      const next=Math.min(stop??this.total,this.time+seconds*rate+paid);
      const backlog=clamp(owed-paid+Math.min(.12,elapsed-seconds)*rate,0,.36);
      this.seek(next,onEvent,true);
      this.backlog=this.time>=this.total||this.time>=(stop??this.total)?0:backlog;
      return this;
    }
    seek(t,onEvent,playing=false) {
      if(!playing){this.period=1/60;this.backlog=0;}
      const next=clamp(t,0,this.total);
      if(next<this.time){this.reset();onEvent=null;}
      const before=this.time;
      // A slow callback can cross both a launch and its impact. Gather the
      // cues first and preserve simulation order on equal timestamps.
      let cues;
      const events=this.data.events,fx=this.fx;
      while (this.index<events.length && events[this.index].t<=next+.000001) {
        const e=events[this.index++], u=this.units.get(e.uid), v=this.units.get(e.source);
        if(e.type==='overtime') this.overtime=true;
        if (!u) {if(onEvent)(cues??=[]).push([e]); continue;}
        const pos=location(u,e.t), log=v?.stats;
        // The simulation cancels a wind-up interrupted before release.
        // A projectile that is already airborne survives its caster. Do
        // not guess the order of simultaneous jobs on a launch tick.
        const act=u.act;
        if((e.type==='stun'||e.type==='death')&&act&&u.cutAt==null&&e.t<act.t+act.hit-act.travel-.000001){
          u.cutAt=e.t;u.focus=null;
          const visual=fx.findLast(x=>x.e===act);
          if(visual)visual.cutAt=e.t;
        }
        switch(e.type) {
          case 'move':
            u.moving=e;u.motion=this.paths.get(e);u.cell=e.to;u.focus=null;
            break;
          case 'cast':
          case 'attack': {
            if (e.type==='cast') u.stats.casts++;
            u.act=e;u.cutAt=null;u.focus=e.target; break;
          }
          case 'state':
            if(e.hp<u.hp){u.tailHp=u.hp;u.healthAt=e.t;}
            u.hp=e.hp;u.mana=e.mana;u.shield=e.shield;
            u.stunUntil=e.t+(e.stun||0);break;
          case 'damage':
            if(e.t>u.hitAt)u.lastHitAt=u.hitAt;
            u.hitAt=e.t;u.stats.taken+=e.amount;
            if(log)log.damage+=e.amount;
            u.lastSource=e.source;break;
          case 'heal': if(log)log.heal+=e.amount;break;
          case 'shield': if(log)log.shield+=e.amount;break;
          case 'stun': u.stunUntil=e.t+e.duration;break;
          case 'death': {
            const killer=this.units.get(e.source||u.lastSource);
            if(killer)killer.stats.kills++;
            u.deathAt=e.t;u.hp=0;break;
          }
        }
        if(e.type!=='state' && next-e.t<=1.9) {
          const visual={e,pos,color:C.heroes[u.id].color,seq:this.index};
          if(e.type==='cast'&&this.movePlan.actions.get(e)?.cut!=null&&flightTime(e,u.id)>e.travel)visual.aborted=true;
          fx.push(visual);
          if (onEvent)(cues??=[]).push([e,u,pos]);
        }
      }
      // Cross the actual launch point on the same clock as the hands. Do
      // not queue a timer that could fire after pausing or scrubbing away.
      // The melee whoosh leads the contact by 100 ms. Presentation callbacks
      // never add a synthetic launch to the replay or its FX list.
      if(onEvent&&next>before)for(const {e,pos,cutAt,aborted} of fx){
        if(e.type==='cast'&&!aborted&&flightTime(e,this.units.get(e.uid).id)>e.travel){
          // Powder leaving the muzzle and the shell striking are separate sounds.
          const who=this.units.get(e.uid),shot=e.t+e.hit-flightTime(e,who.id);
          if(shot>before+1e-6&&shot<=next+1e-6)(cues??=[]).push([{type:'release',uid:e.uid,t:shot,
            fx:who.id==='arrow'?'arrow':'bolt',muzzle:true},who,pos]);
        }
        if(e.type!=='attack'&&!(e.type==='cast'&&(e.travel>0||e.fx==='burst')))continue;
        const at=e.t+e.hit-(e.travel||(e.type==='attack'?.1:0));
        if(at<=before+1e-6||at>next+1e-6)continue;
        if(cutAt!=null&&cutAt<=at+1e-6)continue;
        (cues??=[]).push([{type:'release',uid:e.uid,t:at,fx:e.fx},this.units.get(e.uid),pos]);
      }
      if(cues){
        if(cues.length>1)cues.sort((a,b)=>a[0].t-b[0].t);
        for(const cue of cues)onEvent(...cue);
      }
      this.time=next;
      while(fx.length && next-fx[0].e.t>1.9)fx.shift();
      return this;
    }
  }
  function scale(f) {return (f.boss?1.17:1)*[1,1,1.074,1.145][f.star||1];}
  Object.assign(C,{Tape, space:{flightTime,clamp,mix,ease,tau,angle,diff,seed,point,points,slotAt,scale}});
})(globalThis.Folio);
