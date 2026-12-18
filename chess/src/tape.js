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
      moving:null, act:null, hitAt:-100, deathAt:-1, stunUntil:0, tailHp:f.hp,
      healthAt:-100, stats:{...aliveStats(),shield:f.shield || 0}, aimAt:-10, focus:null};
  }
  function location(u,time) {
    if (!u.moving) return points[u.cell];
    const e=u.moving, f=clamp((time-e.t)/e.duration);
    if(f>=1)return points[e.to];
    const a=points[e.from], b=points[e.to], q=mix(f,ease(f),e.jump?.87:.32);
    return {x:mix(a.x,b.x,q),y:mix(a.y,b.y,q),size:mix(a.size,b.size,q),lift:e.jump?145*4*f*(1-f):0};
  }
  function look(u,time) {
    const sec=time-u.aimAt;
    return u.face+diff(u.face,u.faceTo??u.face)*ease(clamp(sec/.125));
  }
  function aim(u,time,yaw) {
    u.face=look(u,time);u.faceTo=yaw;u.aimAt=time;
  }
  function actionProgress(e, t) {
    if (!e || t<e.t || t>=e.t+e.duration) return -1;
    const dt=t-e.t, strike=clamp(e.hit-(e.travel||0),.08,e.duration*.82);
    return dt<=strike ? .45*dt/strike : .45+.55*(dt-strike)/(e.duration-strike);
  }
  class Tape {
    constructor(replay) {
      this.data=replay;
      this.total=replay.time+1.02;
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
    frame(u) {
      const t=this.time, e=u.act, dead=u.deathAt>=0;
      const p=location(u,t);
      const m=u.moving, walk=m && t<m.t+m.duration?.95:0;
      const progress=actionProgress(e,t);
      return {u, ...p, yaw:look(u,t), lift:p.lift||0, size:scale(u)*p.size,
        dying:dead?clamp((t-u.deathAt)/.83):-1, stun:Math.max(0,u.stunUntil-t),
        hit:clamp(1-(t-u.hitAt)/.23), trail:mix(u.tailHp,u.hp,ease(clamp((t-u.healthAt-.12)/.38))),
        walk, attack:e?.type==='attack'?progress:-1, cast:e?.type==='cast'?progress:-1,
        win:this.data.winner===u.side && !dead?clamp((t-this.data.time)*2):0};
    }
    seek(t,onEvent) {
      const next=clamp(t,0,this.total);
      if(next<this.time)this.reset();
      const events=this.data.events,fx=this.fx;
      while (this.index<events.length && events[this.index].t<=next+.000001) {
        const e=events[this.index++], u=this.units.get(e.uid), v=this.units.get(e.source);
        if(e.type==='overtime') this.overtime=true;
        if (!u) {if(onEvent)onEvent(e); continue;}
        const pos=location(u,e.t), log=v?.stats;
        switch(e.type) {
          case 'move':
            u.moving=e;u.cell=e.to;u.focus=null;
            aim(u,e.t,angle(points[e.from],points[e.to]));break;
          case 'cast':
          case 'attack': {
            const dst=this.at(e.target,e.t)||pos;
            if (e.type==='cast') u.stats.casts++;
            if (u.uid!==e.target) aim(u,e.t,angle(pos,dst));
            u.act=e;u.focus=e.target; break;
          }
          case 'state':
            if(e.hp<u.hp){u.tailHp=u.hp;u.healthAt=e.t;}
            u.hp=e.hp;u.mana=e.mana;u.shield=e.shield;
            u.stunUntil=e.t+(e.stun||0);break;
          case 'damage':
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
          fx.push({e,pos,color:C.heroes[u.id].color,seq:this.index});
          if (onEvent) onEvent(e,u,pos);
        }
      }
      this.time=next;
      while(fx.length && next-fx[0].e.t>1.9)fx.shift();
      return this;
    }
  }
  function scale(f) {return (f.boss?1.17:1)*[1,1,1.074,1.145][f.star||1];}
  Object.assign(C,{Tape, space:{clamp,mix,ease,tau,angle,diff,seed,point,points,slotAt,scale}});
})(globalThis.Folio);
