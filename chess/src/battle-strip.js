/* Live battle readout and post-round review share the same read-only tape.
 * Keep element references rather than rebuilding portraits on each frame. */
(function(C){
  'use strict';
  const {$,ico,esc,picture}=C.V;
  const percent=(n,max)=>Math.max(0,Math.min(100,n*100/(max||1)))+'%';
  // Simulation ticks are 0.05 s apart. Keep decimal hundredths so that
  // a hit at 7.55 is not labelled 7.5 on its own pause marker.
  const seconds=t=>(Math.round(t*100)/100).toFixed(2);
  function highlights(tape){
    // A tick may contain two reciprocal hits or several targets of one
    // skill. The last damage *to this victim* owns the elimination.
    const hits=new Map(),out=[];
    let index=0;
    for(const e of tape.data.events){
      if(e.type==='damage')hits.set(e.uid,e);
      if(e.type==='overtime'){
        out.push({t:e.t,kind:'time',line:'进入加时',desc:'决战时刻'});
        continue;
      }
      if(e.type!=='cast'&&e.type!=='death')continue;
      const dead=e.type==='death',hit=dead?hits.get(e.uid):null;
      const actor=tape.units.get(dead?e.source||hit?.source:e.uid);
      const victim=tape.units.get(e.uid);
      if(!actor||!victim)continue;
      const h=C.heroes[actor.id],name=C.heroes[victim.id].name;
      const mark={t:e.t,side:actor.side,kind:dead?'pvp':'spark',hero:h.name,target:name,
        line:dead?h.name+' 击败 '+name:h.skill,desc:(actor.side?'敌方':'我方')+' · '+(dead?'击破':h.name+' 施法')};
      if(dead){
        Object.assign(mark,{index:index++,from:actor.uid,to:victim.uid,heroId:actor.id,targetId:victim.id});
        if(hit?.t===e.t&&hit.source===actor.uid){
          const via=hit.kind==='skill'?h.skill:hit.kind==='attack'?'普攻':hit.kind==='item'?'装备':hit.kind==='trait'?'羁绊':'伤害';
          mark.via=via;
          mark.amount=hit.amount;
          mark.blocked=hit.blocked||0;
          mark.crit=!!hit.crit;
        }
      }
      out.push(mark);
    }
    return out;
  }
  function squad(tape,side){
    const name=side?'敌方':'我方';
    return `<div class="squad-bar side-${side}">
      <div class="squad-top"><b>${ico(side?'pvp':'guard',18)} ${name}存活 <span></span></b><small></small></div>
      <div class="squad-icons">${tape.list.map((u,i)=>u.side!==side?'':`<button data-tip="fighter:${esc(u.uid)}" data-act="fighter" data-n="${i}"
          aria-label="查看${name}${C.heroes[u.id].name}的战斗详情">${picture(u.id)}<i></i></button>`).join('')}</div></div>`;
  }
  const step=(n,label,icon)=>`<button data-act="review-step" data-n="${n}" aria-label="${label}一秒" data-tip="plain:${label} 1 秒">${ico(icon,16)}1 秒</button>`;
  class BattleStrip {
    static get overtimeRule(){
      return '第 22 秒进入加时。攻速变为 1.5 倍，伤害从 1.5 倍逐步提高，治疗和新增护盾仅剩 35%。第 35 秒仍未分胜负则判平。';
    }
    static defeats(tape){return highlights(tape).filter(m=>m.kind==='pvp');}
    constructor(tape,review){
      this.tape=tape;
      this.review=review;
      this.marks=highlights(tape);
      this.kills=this.marks.filter(m=>m.kind==='pvp');
      this.lastTime=-Infinity;
    }
    markup(){
      const tape=this.tape;
      const track=this.review?`<div class="review-track">
        ${step(-1,'后退','back')}
        <time id="playHead"></time>
        <div class="seek-wrap">
          <div class="seek-line"><span></span>${this.marks.filter(m=>m.kind==='pvp').map(m=>`<i class="side-${m.side}" style="left:${percent(m.t,tape.total)}"></i>`).join('')}</div>
          <input id="replaySeek" type="range" aria-label="回放进度，方向键前后移动一秒" min="0" max="${tape.total.toFixed(3)}" step="0.01" value="0">
        </div>
        <time>${seconds(tape.total)} 秒</time>
        ${step(1,'前进','arrow')}
      </div>`:`<div class="battle-foot"><i></i><span>${ico('time',16)} 点击好汉头像查看战况　·　战报中可回放</span><i></i></div>`;
      return `<section class="battle-strip ${this.review?'is-review':''}">
        <div class="squad-line">${squad(tape,0)}
        <div id="moment"></div>${squad(tape,1)}</div>${track}</section>`;
    }
    mount(){
      this.groups=[...document.querySelectorAll('.squad-bar')].map(group=>({
        count:group.querySelector('.squad-top span'),hp:group.querySelector('small'),
        pieces:[...group.querySelectorAll('button')].map(node=>({node,index:Number(node.dataset.n),bar:node.querySelector('i')}))
      }));
      this.head=$('playHead');this.slider=$('replaySeek');this.moment=$('moment');
      this.foot=document.querySelector('.battle-foot span');
      this.help=this.foot?.innerHTML;
      if(this.review){
        const kills=this.kills,events=kills.length?kills:this.marks.filter(m=>m.kind==='spark');
        this.slowButton=$('slowReview');
        $('bag').innerHTML=events.length?`<div class="bag-box reel">
          <h3 class="strip">${ico('time',18)} ${kills.length?'击败时刻':'施法时刻'} <small>点击回看</small></h3>
          <div id="reelList">${events.map(m=>`<button class="side-${m.side}" data-act="review-mark" data-n="${m.t}" data-i="${m.index??''}" aria-label="跳转至 ${seconds(m.t)} 秒，${m.desc}，${m.line}">
            <time>${seconds(m.t)}s</time><b>${m.hero}</b>${ico(m.kind,15)}<span>${kills.length?m.target:m.line}</span>
          </button>`).join('')}</div></div>`:'';
        this.rows=[...document.querySelectorAll('#reelList button')];
      }
      this.update(true);
    }
    update(force=false){
      const t=this.tape,time=t.time;
      if(!force&&Math.abs(time-this.lastTime)<.06)return;
      this.lastTime=time;
      if(this.foot&&this.overtime!==t.overtime){
        this.overtime=t.overtime;
        this.foot.classList.toggle('extra-time',this.overtime);
        this.foot.innerHTML=this.overtime?ico('time',17)+' 加时　攻速 ×1.5　伤害持续提高　治疗和新增护盾仅剩 35%　35 秒未分胜负则平局':this.help;
      }
      if(this.slider){
        this.slider.value=String(time);
        this.slider.setAttribute('aria-valuetext',seconds(time)+' 秒');
        this.head.textContent=seconds(time)+' 秒';
        this.slider.parentNode.style.setProperty('--played',percent(time,t.total));
        const current=this.focus?this.rows[this.focus.index]:this.rows.findLast(row=>+row.dataset.n<=time);
        if(this.slowButton){
          const hit=this.focus||this.kills[current?.dataset.i]||this.kills[0];
          if(this.slowButton.dataset.n!==String(hit.index)){
            this.slowButton.dataset.n=String(hit.index);
            this.slowButton.setAttribute('aria-label','半速回看 '+seconds(hit.t)+' 秒，'+hit.line);
            this.slowButton.querySelector('span').textContent=seconds(hit.t)+' 秒 · 半速回看';
          }
        }
        if(this.activeRow!==current){
          this.activeRow?.classList.remove('active');
          this.activeRow=current;
          current?.classList.add('active');
          const list=$('reelList');
          if(list&&!list.matches(':hover'))list.scrollTop=current?current.offsetTop-current.offsetHeight:0;
        }
      }
      for(const g of this.groups){
        let n=0,hp=0,total=0;
        for(const p of g.pieces){
          const u=t.list[p.index];
          if(u.hp>0)n++;
          hp+=Math.max(0,u.hp);total+=u.maxHp;
          if(p.hp===u.hp)continue;
          p.hp=u.hp;p.node.classList.toggle('down',u.hp<=0);p.bar.style.width=percent(u.hp,u.maxHp);
        }
        if(g.n!==n){g.n=n;g.count.textContent=n+' / '+g.pieces.length;}
        if(g.life!==hp){g.life=hp;g.hp.textContent='总生命 '+Math.round(hp)+' / '+total;}
      }
      // A defeat stays legible through a burst of simultaneous casts.
      const mark=this.focus||this.marks.findLast(m=>m.t<=time&&m.kind==='pvp'&&time-m.t<1)||
        this.marks.findLast(m=>m.t<=time)||null;
      const winding=mark===this.focus&&!!mark&&time<mark.t;
      if(this.last===mark&&this.winding===winding)return;
      this.last=mark;this.winding=winding;
      this.moment.className=mark?.side!=null?'side-'+mark.side:'';
      const desc=this.review&&mark?.via?mark.via+(winding?'':' · '+mark.amount+' 伤害'):mark?.desc;
      this.moment.innerHTML=mark?`<small>${ico(mark.kind,15)} ${desc}　${seconds(mark.t)} 秒</small><b>${winding?mark.hero+' → '+mark.target:mark.line}</b>`:
        `<small>${ico('pvp',16)} ${this.review?'战斗回放':'即时战况'}</small><b>两军交锋</b>`;
    }
  }
  C.BattleStrip=BattleStrip;
})(globalThis.Folio);
