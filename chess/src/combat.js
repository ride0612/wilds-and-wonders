/* 绝不认书 · 水浒卷。战斗与回放共用本地定步时钟。 */
(function (C) {
  'use strict';
  const {context,calculate,skillValues,dist,neighbors,xy} = C._battleRules;
  const HZ = 20, OVER = HZ*22, END = HZ*35;
  const adjacent = [neighbors, neighbors.map(row => row.slice().reverse())];
  const alive = u => u.hp > 0;
  const distance = (u,v) => dist[u.cell][v.cell];
  const nearest = u => (a,b) => distance(u,a)-distance(u,b);
  const wounded = (a,b) => a.hp*b.maxHp-b.hp*a.maxHp;
  const except = (list,u) => list.filter(v => v!==u);
  const splash = (list,u,r) => list.filter(v => v!==u && distance(u,v)<=r);

  // Project a tile centre onto the axis of a spell. A hex has unit width.
  function onRay(u,v,w,behind) {
    const a = xy[u.cell], b = xy[v.cell], p = xy[w.cell];
    const dx = b.x-a.x, dy = b.y-a.y, x = p.x-b.x, y = p.y-b.y;
    const length = Math.hypot(dx,dy), projection = (x*dx+y*dy)/length;
    return (behind ? projection>0 && distance(v,w)<=2 : projection<0 && projection>-length)
      && Math.abs(dx*y-dy*x) <= .500001*length;
  }
  function aim(u,v,friends,foes) {
    switch (u.id) {
      case 'oak': return [u,...except(friends,u).sort(nearest(u)).slice(0,2)];
      case 'warden': return [u,...except(friends,u).sort(wounded).slice(0,1)];
      case 'sage': {
        const ally = friends.sort(wounded)[0];
        return [ally,...splash(friends,ally,1)];
      }
      case 'halo': return friends.sort(wounded).slice(0,1);
      case 'lyra': return friends.sort(wounded).slice(0,3);
      case 'fang': return friends.sort(wounded).slice(0,2);
      case 'arrow': return [v,...foes.filter(w => onRay(u,v,w,true)).sort(nearest(v)).slice(0,1)];
      case 'solar': {
        const end = foes.sort(nearest(u)).pop();
        return [end,...foes.filter(w => onRay(u,end,w,false))];
      }
      case 'moon': return foes.sort(wounded).slice(0,1);
      case 'rime': return foes.sort(nearest(u)).slice(0,3);
      case 'swift': return [v,...except(foes,v).sort(wounded).slice(0,1)];
      case 'page': return [v,...except(foes,v).sort((a,b)=>b.s.atk-a.s.atk).slice(0,1)];
      case 'falcon': {
        const rest = except(foes,v).sort(nearest(v)), next = rest.shift();
        return next ? [v,next,...rest.sort(nearest(next)).slice(0,1)] : [v];
      }
      case 'lion': return [v,...splash(foes,u,2).filter(w => w!==v)];
      case 'wolf': return [v,...splash(foes,u,1).filter(w => w!==v)];
      case 'shen': {
        const count = w => splash(foes,w,2).length;
        const center = foes.sort((a,b)=>count(b)-count(a)||nearest(u)(a,b))[0];
        return [center,...splash(foes,center,2)];
      }
      case 'knight': case 'frost': case 'ember': case 'ash': return [v,...splash(foes,v,1)];
      default: return [v];
    }
  }

  C.fight = function (a,b,seed,record=true) {
    let tick = 0, rng = 2166136261;
    for (const ch of String(seed)) rng = Math.imul(rng^ch.charCodeAt(0),16777619);
    function random() {
      let x = rng = (rng + 0x6d2b79f5)|0;
      x = Math.imul(x ^ (x>>>15),x|1);
      x ^= x + Math.imul(x ^ (x>>>7), x|61);
      return ((x^(x>>>14))>>>0)/4294967296;
    }
    const teams = [[],[]], all = [], fighters = [], events = [], stats = Object.create(null);
    const cells = Array(56).fill(null), pending = [], changed = new Set();
    const emit = (type,fields) => { if (record) events.push({type,t:tick/HZ,...fields}); };
    const dirty = u => { if (record) changed.add(u); };
    const group = (u,enemy=false) => teams[enemy?1-u.side:u.side].filter(alive);
    for (const [side,p] of [a,b].entries()) {
      const ctx = context(p);
      ctx.board.forEach((unit,slot) => {
        if (!unit) return;
        const {uid,id,star=1,items=[],power=1,boss=false} = unit;
        const cell = side ? 27-slot : 28+slot;
        const s = calculate(unit,ctx,slot), h = C.heroes[id];
        const init = {uid,id,star,items:items.slice(),side,cell,power,boss,hp:s.hp,maxHp:s.hp,
          shield:s.shield,mana:s.startMana,maxMana:s.mana,stun:0};
        const log = stats[uid] = {damage:0,taken:0,heal:0,kills:0,shield:s.shield,casts:0};
        const u = {...init,h,s,log,gear:s.counts,perks:ctx.perks,aura:ctx.levels,
          ready:4,cycle:0,focus:null,hits:0,received:0,low:false,
          fan:0,rime:0,thorn:0,warden:0,lyra:0,bell:0,snow:0,slow:0};
        fighters.push(init);
        teams[side].push(u);
        all.push(u);
        cells[cell] = u;
      });
    }
    const survivors = teams.map(t => t.length);
    function shuffle(list) {
      for (let i=list.length-1;i>0;--i) {
        const j = Math.floor(random()*(i+1));
        [list[i],list[j]] = [list[j],list[i]];
      }
    }
    shuffle(all);
    const overtime = () => tick>=OVER;
    const last = u => alive(u) && u.perks.has('last') && survivors[u.side]<=2;
    function mana(u,n) {
      if (!alive(u) || !n || u.mana>=u.maxMana) return;
      u.mana = Math.min(u.maxMana,u.mana+n);
      dirty(u);
    }
    function grant(u,v,n,type,kind) {
      if (!alive(v) || !n) return;
      let amount = Math.round(n*(v.thorn>tick ? .5 : 1)*(overtime() ? .35 : 1));
      if (type==='heal') {
        amount = Math.min(v.maxHp-v.hp,amount);
        v.hp += amount;
      } else v.shield += amount;
      if (!amount) return;
      u.log[type] += amount;
      dirty(v);
      if (record) emit(type,{uid:v.uid,source:u.uid,amount,kind});
    }
    const heal = (u,v,n,kind='skill') => grant(u,v,n,'heal',kind);
    const guard = (u,v,n,kind='skill') => grant(u,v,n,'shield',kind);
    function stun(u,v,seconds) {
      if (!alive(v) || (tick<8*HZ && (v.gear.boots || v.perks.has('proof')))) return;
      const ticks = Math.round(seconds*HZ*(1-v.s.tenacity/100));
      if (tick+ticks<=v.stun || !ticks) return;
      v.stun = tick+ticks;
      dirty(v);
      if (record) emit('stun',{uid:v.uid,source:u.uid,duration:ticks/HZ});
    }
    function hurt(u,v,n,kind='skill') {
      if (!alive(v) || !n) return 0;
      const crit = (kind==='attack' || (kind==='skill' && u.s.canCrit)) && random()*100<u.s.crit;
      const armor = Math.max(0,v.s.armor+(v.warden>tick?15:0)-(v.fan>tick?18:0)
        -(v.rime>tick?15:0)-u.s.pierce);
      const boost = 100+u.s.damageBoost+(last(u)?25:0)+(u.perks.has('finish') && v.hp<.4*v.maxHp?35:0);
      const ramp = overtime()?1.5+(tick-OVER)/(HZ*5):1;
      const raw = n*(crit?1.5:1)*boost/(100+armor)*(1-v.s.mitigation/100)*ramp;
      const amount = Math.min(v.hp+v.shield,Math.max(1,Math.round(raw)));
      const blocked = Math.min(v.shield,amount);
      v.shield -= blocked;
      v.hp -= amount-blocked;
      u.log.damage += amount;
      v.log.taken += amount;
      dirty(v);
      if (record) emit('damage',{uid:v.uid,source:u.uid,amount,blocked,kind,...(crit?{crit:true}:{})});
      if (!alive(v)) {
        ++u.log.kills;
        --survivors[v.side];
        cells[v.cell] = null;
        v.stun = 0;
        if (record) emit('death',{uid:v.uid});
        if (v.perks.has('memory')) for (const w of group(v)) heal(v,w,w.maxHp*.05,'augment');
      } else {
        if (!v.low && v.hp*2<v.maxHp) {
          v.low = true;
          if (v.gear.crest) guard(v,v,.25*v.maxHp*v.gear.crest,'item');
          if (v.perks.has('bookmark')) guard(v,v,.2*v.maxHp,'augment');
        }
        if (kind==='attack') mana(v,5+3*(v.gear.bell||0));
        if (kind==='skill') mana(v,3);
      }
      heal(u,u,amount*(u.s.vamp+(last(u)?20:0))/100,kind);
      return amount;
    }
    const book = u => Math.min(u.log.casts,3)*15*(u.gear.book||0);
    const proc = (u,n) => n*u.s.scale*(u.s.spell+book(u))/100;
    function strike(u,v) {
      if (!alive(v)) return;
      const g = u.gear, atk = u.s.atk;
      hurt(u,v,atk*(1+(u.hp*2<u.maxHp ? .35*(g.fruit||0) : 0)),'attack');
      mana(u,12+4*(g.seal||0));
      ++u.hits;
      if (g.fan) v.fan = tick+4*HZ;
      if (u.aura.snow) { v.snow = tick+2*HZ; v.slow = u.aura.snow; }
      if (v.gear.bell) u.bell = tick+2*HZ;
      if (u.hits%3===0) {
        if (u.aura.flame) hurt(u,v,atk*u.aura.flame/100,'trait');
        if (g.firepen) hurt(u,v,atk*.8*g.firepen,'item');
        if (g.arc) for (const w of group(u,true).sort(nearest(u)).slice(0,2))
          hurt(u,w,proc(u,80*g.arc),'item');
      }
      if (++v.received%5===0 && v.gear.lantern && alive(v))
        for (const w of splash(group(v,true),v,1)) hurt(v,w,proc(v,110*v.gear.lantern),'item');
    }
    function spell(u,targets,values) {
      const [x,y] = values;
      let total = 0;
      targets.forEach((v,i) => {
        if (!alive(v)) return;
        switch (u.id) {
          case 'oak': guard(u,v,i?y:x); break;
          case 'warden': guard(u,v,x); v.warden = tick+4*HZ; break;
          case 'sage': heal(u,v,i?y:x); break;
          case 'halo': heal(u,v,x); guard(u,v,y); break;
          case 'fang': guard(u,v,i?y:x); if (!i) mana(v,18); break;
          case 'lyra': heal(u,v,x); v.lyra = tick+4*HZ; break;
          case 'arrow': case 'knight': case 'ember': case 'swift': hurt(u,v,i?y:x); break;
          case 'falcon': hurt(u,v,values[i]); break;
          case 'thorn': hurt(u,v,x); v.thorn = tick+5*HZ; break;
          case 'rime': hurt(u,v,x); v.rime = tick+4*HZ; break;
          case 'lion': hurt(u,v,x); stun(u,v,1.2); break;
          case 'tusk': hurt(u,v,x); stun(u,v,1.5); break;
          case 'frost': case 'shen': hurt(u,v,x); if (!i) stun(u,v,u.id==='frost'?1.2:1.5); break;
          case 'wolf': total += hurt(u,v,x); break;
          case 'moon': hurt(u,v,x); if (!alive(v)) mana(u,30); break;
          case 'ash': hurt(u,v,!i && v.hp*2<v.maxHp?2*x:x); break;
          case 'veil': hurt(u,v,x+(v.hp*2<v.maxHp?y:0)); break;
          default: hurt(u,v,x);
        }
      });
      if (u.id==='wolf') heal(u,u,.3*total);
      if (u.id==='thorn') heal(u,u,y);
      if (['page','lion','tusk'].includes(u.id)) guard(u,u,y);
    }

    // Lock the targets at wind-up. Released projectiles can outlive their caster.
    function start(u,v,cast) {
      const targets = cast?aim(u,v,group(u),group(u,true)):[v];
      const ranged = u.s.range>1;
      const fx = cast?u.h.fx:!ranged?'slash':u.h.role==='ranger'?'arrow':'bolt';
      const flies = cast?['arrow','chain','volley'].includes(fx):ranged;
      const travel = flies?Math.min(9,2+distance(u,targets[0])):0;
      const wind = cast?7:4;
      const duration = cast?12:7;
      const values = cast?skillValues(u.id,u.s,book(u)):null;
      if (record) emit(cast?'cast':'attack',{uid:u.uid,target:targets[0].uid,
        targets:targets.map(w=>w.uid),duration:duration/HZ,hit:(wind+travel)/HZ,travel:travel/HZ,fx});
      pending.push({u,targets,values,launch:tick+wind,hit:tick+wind+travel});
      u.ready = tick+duration;
      if (!cast) { u.cycle = 1; return; }
      ++u.log.casts;
      u.mana = 0;
      dirty(u);
      mana(u,12*(u.gear.clock||0));
      if (u.h.role==='healer' && u.aura.healer)
        for (const w of group(u)) if (w!==u) mana(w,u.aura.healer);
      if (u.gear.chalice && u.log.casts===1)
        for (const w of group(u)) guard(u,w,w.maxHp*.08*u.gear.chalice,'item');
    }
    function move(u,to,jump=false) {
      const steps = jump?11:6;
      if (record) emit('move',{uid:u.uid,from:u.cell,to,duration:steps/HZ,...(jump?{jump:true}:{})});
      cells[u.cell] = null;
      cells[to] = u;
      u.cell = to;
      u.ready = tick+steps;
    }
    // Reserve a free tile beside the deepest enemy on this flank. Resolve all
    // choices against the original formation so opposing rogues can cross.
    function leap() {
      const planned = [], reserved = new Set();
      for (const u of all) if (u.h.role==='rogue') {
        const col = u.cell%7, depth = c => u.side?Math.floor(c/7):7-Math.floor(c/7);
        const score = c => depth(c)*2-Math.abs(c%7-col);
        const enemies = group(u,true).sort((a,b)=>score(b.cell)-score(a.cell));
        for (const v of enemies) {
          const choices = adjacent[u.side][v.cell].filter(c => !cells[c] && !reserved.has(c));
          if (!choices.length) continue;
          const to = choices.sort((a,b)=>score(b)-score(a))[0];
          planned.push({u,v,to});
          reserved.add(to);
          break;
        }
      }
      for (const {u,v,to} of planned) { u.focus = v; move(u,to,true); }
      // Let the opening jump land before anyone can target the new occupants.
      if (planned.length) for (const u of all) u.ready = planned[0].u.ready;
    }
    // Breadth first search to any firing position. Never step through an ally
    // or block on an unreachable target when a different one is accessible.
    const queue = new Uint8Array(56), first = new Int16Array(56);
    function approach(u,foes) {
      first.fill(-1);
      first[u.cell] = u.cell;
      queue[0] = u.cell;
      let n = 1;
      for (let i=0;i<n;i++) {
        const c = queue[i];
        for (const next of adjacent[u.side][c]) {
          if (cells[next] || first[next]!==-1) continue;
          first[next] = i?first[c]:next;
          for (const v of foes) if (dist[next][v.cell]<=u.s.range) {
            move(u,first[next]);
            return;
          }
          queue[n++] = next;
        }
      }
      u.ready = tick+3;
    }
    function speed(u) {
      let add = (u.lyra>tick?25:0)+Math.min(7,u.hits)*4*(u.gear.wings||0);
      if (u.id==='forge') add += 18*Math.min(3,u.log.casts);
      if (u.perks.has('rush') && tick>=8*HZ) add -= 30;
      if (u.perks.has('fury')) add += 7*Math.min(5,Math.floor(tick/(4*HZ)));
      const slow = (u.snow>tick?u.slow:0)+(u.bell>tick?20:0);
      return (u.s.speed+u.h.speed*add/100)*(1-slow/100)*(overtime()?1.5:1);
    }
    function act(u) {
      if (u.cycle>0) u.cycle -= speed(u)/HZ;
      if (u.ready>tick || u.stun>tick) return;
      const cast = u.mana===u.maxMana && (u.id!=='sage' ||
        teams[u.side].some(w => alive(w) && w.hp<w.maxHp));
      if (!cast && u.cycle>1e-8) return;
      let v = u.focus;
      if (!v || !alive(v) || distance(u,v)>u.s.range) {
        const foes = group(u,true).sort(nearest(u));
        v = foes[0];
        if (distance(u,v)>u.s.range) { approach(u,foes); return; }
        u.focus = v;
      }
      start(u,v,cast);
    }
    function pulse(u) {
      if (u.aura.grove) heal(u,u,u.maxHp*u.aura.grove/100,'trait');
      if (u.gear.heart) heal(u,u,u.maxHp*u.gear.heart/100,'item');
      mana(u,u.s.mpRegen);
      if (u.gear.staff && tick%(4*HZ)===0)
        heal(u,group(u).sort(wounded)[0],u.maxHp*.08*u.gear.staff,'item');
    }
    if (survivors[0] && survivors[1]) leap();
    while (tick<END && survivors[0] && survivors[1]) {
      ++tick;
      if (tick===OVER) emit('overtime');
      if (tick%HZ===0) for (const u of all) if (alive(u)) pulse(u);
      let keep = 0;
      for (const job of pending) {
        const {u,targets,values,hit,launch} = job;
        if (tick<=launch && (!alive(u) || u.stun>tick)) continue;
        if (tick<hit) pending[keep++] = job;
        else if (values) spell(u,targets,values);
        else strike(u,targets[0]);
      }
      pending.length = keep;
      if (tick<END && survivors[0] && survivors[1]) {
        shuffle(all);
        for (const u of all) if (alive(u)) act(u);
      }
      if (record) {
        for (const u of all) if (u.stun===tick) dirty(u);
        for (const u of changed) emit('state',{uid:u.uid,hp:u.hp,mana:u.mana,shield:u.shield,
          stun:Math.max(0,u.stun-tick)/HZ});
        changed.clear();
      }
    }
    const winner = !survivors[0] && survivors[1]?1:!survivors[1] && survivors[0]?0:-1;
    return {winner,time:tick/HZ,survivors,fighters,events,stats:{...stats}};
  };
})(globalThis.Folio);
