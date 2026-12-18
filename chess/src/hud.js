(function (C) {
  'use strict';
  const {$,esc,ico,asset,picture,item,cost,stars,iconBtn,traitLabel,colors,diffNames,seal}=C.V;
  const count = p=>p.board.filter(Boolean).length;
  const meter = v=> Math.max(0,Math.min(100,v*100)).toFixed(2)+'%';
  const pad = n=>('0'+n).slice(-2);
  const face = (p,sz=50) => `<span class="face" style="--s:${sz}px">${picture(p.avatar)}</span>`;
  const plans = {save:'存钱升人口',tempo:'抢占等级优势',roll:'追三星棋子',flex:'灵活换阵'};
  const money = (n,small=false) => `<span class="money ${small?'minor':''}">${ico('coin',small?17:24)}${n}</span>`;
  const statTypes={damage:'伤害',taken:'承伤',heal:'治疗',shield:'护盾'};
  function rankOrder(g) {
    return g.players.slice().sort((a,b)=>b.hp-a.hp||(a.rank||0)-(b.rank||0)||b.wins-a.wins||a.id-b.id);
  }
  function plate(h,role=true){
    return `<div class="tag-row">${h.traits.map(t=>`<span>${traitLabel(t,role?17:15)}</span>`).join('')}</div>`;
  }
  function vitals(u){
    return {hp:Math.round(u.hp)+'/'+u.maxHp,mana:Math.round(u.mana)+'/'+u.maxMana,shield:Math.round(u.shield)};
  }
  function statGrid(unit,p,current,s=C.stats(unit,p||undefined)) {
    const grid=chips=>`<div class="stat-grid">${chips.map(([ic,n,v])=>`<div>${ico(ic,16)}<span>${n}</span><b>${v}</b></div>`).join('')}</div>`;
    const opening=[['pvp','攻击',s.atk],['guard','护甲',s.armor],['speed','攻速',Number(s.speed.toFixed(2))],['ranger','射程',s.range]];
    if(!current)return grid([['health','生命',s.hp],...opening,['mana','法力',s.startMana+'/'+s.mana]]);
    // Tape records exact vitals. Temporary buffs and debuffs are not in the
    // public event stream, so never present opening stats as current values.
    const now=vitals(current),value=k=>`<span data-vital="${k}">${now[k]}</span>`;
    return `<div class="tt-bottom"><b>${current.side?'敌方':'我方'}战况</b><span>当前护盾 <b>${value('shield')}</b></span></div>
      ${grid([['health','生命',value('hp')],['mana','法力',value('mana')]])}
      <div class="bonus-stats">开场属性与技能</div>${grid(opening)}`;
  }
  function statCard(unit,p,current,extra=''){
    if(!unit)return '';
    const h=C.heroes[unit.id],s=C.stats(unit,p||undefined),color=colors[h.cost];
    return `<div class="tt-head" style="--tier:${color}">${picture(h.id)}<div><h3>${h.name} ${stars(unit.star||1,15)}</h3>${plate(h,false)}</div>${money(h.cost,true)}</div>
      ${statGrid(unit,p,current,s)}
      <div class="tt-skill"><b style="color:${h.color}">${ico('spark',16)} ${h.skill}</b><p>${C.skillText(unit,p||undefined)}</p></div>
      <div class="bonus-stats">暴击 ${s.crit}%　技能 ${s.spell}%　吸血 ${s.vamp}%${!current&&s.shield?'　护盾 '+s.shield:''}</div>
      ${unit.items?.length?`<div class="tt-items">${unit.items.map(it=>`<span>${item(it,27,false)}${C.items[it].name}</span>`).join('')}</div>`:''}${extra}`;
  }
  function traitCard(id,p){
    const a=C.traits[id],b=C.bonds(p?.board||[]).find(v=>v.id===id),n=b?.count||0;
    return `<h3>${ico(id,24)} ${a.name} <small>已上阵 ${n} / 4</small></h3>
      <div class="tt-tiers">${a.tiers.map((k,j)=>`<div class="${k===n?'active':n>k?'past':''}"><b>${k}</b><span>${a.effects[j]}</span></div>`).join('')}</div>
      ${a.note?`<p class="note">${a.note}</p>`:''}
      <div class="tt-roster">${a.members.map(id=>`<div class="${p?.board.some(u=>u?.id===id)?'fielded':''}">${picture(id)}${C.heroes[id].name}</div>`).join('')}</div>
      <p class="note">不同棋子才会计入羁绊。同名棋子只计一次。</p>`;
  }
  function itemCard(id,p,bag=-1,outsideBag=false) {
    const it=C.items[id];if(!it)return '';
    const tips=new Set();
    if(p)p.board.forEach((u,slot)=>{
      if(!u)return;
      const q=bag>=0?C.equipPreview(p,bag,slot):null;
      if(q&&!q.ok||C.fitItem(q?.item||id,u.id)<8/9)return;
      tips.add(C.heroes[u.id].name+(q?.combined?'（合成'+C.items[q.item].name+'）':''));
    });
    // In the recipe book both ingredients must exist in different slots.
    // Worn components and draft offers already supply the first ingredient.
    const first=bag>=0?bag:p?.bag.indexOf(id);
    const pairs=it.parts.length?'':C.parts.map(k=>{
      const combined=C.combine(id,k);
      const can=(outsideBag||first>=0)&&p?.bag.some((z,i)=>z===k&&(outsideBag||i!==first));
      return `<div class="${can?'possible':''}">${item(k,25,false)} <em>+</em> ${item(id,25,false)} <em>=</em> ${item(combined,26,false)} <span>${C.items[combined].name}</span>${can?ico('check',16):''}</div>`;
    }).join('');
    return `<div class="tt-head">${item(id,53,false)}<div><h3 style="color:${it.color}">${it.name}</h3>
       ${it.parts.length?it.parts.map(a=>C.items[a].name).join(' ＋ '):'基础散件'}</div></div>
       <p>${it.desc}</p>
       ${tips.size?`<p class="recommend">适合　${[...tips].join('、')}</p>`:''}
       ${pairs?`<div class="tt-recipes">${pairs}</div>`:''}
       ${bag>=0?`<p class="note">拖给己方棋子装备，或拖到另一件散件合成。出售棋子可收回装备。</p>`:''}`;
  }
  function bondSummary(changes){
    return changes.length?`<div class="bond-delta">${changes.map(({id,from,to})=>
      `<span class="${to>from?'gain':'loss'}">${traitLabel(id,16)} ${from} → ${to}</span>`).join('')}</div>`:'';
  }
  function wearCard(p,bag,slot){
    const q=C.equipPreview(p,bag,slot),u=C.unitAt(p,slot);
    if(!q.ok)return `<p class="bad-drop">${ico('close',18)} ${q.msg}</p>`;
    const gear=C.items[q.item],now=C.stats(u,p);
    const next={...u,items:u.items.slice()};next.items[q.index]=gear.id;
    const after=C.stats(next,p);
    const diff=[['hp','生命'],['atk','攻击'],['speed','攻速'],['armor','护甲'],['startMana','初始法力'],
      ['crit','暴击','%'],['spell','技能','%'],['vamp','吸血','%'],['shield','护盾']].map(([k,label,unit=''])=>{
        if(!Number.isFinite(now[k])||!Number.isFinite(after[k]))return '';
        const one=Number(now[k].toFixed(2)),two=Number(after[k].toFixed(2));
        return one===two?'':`<span>${label} <b>${one}${unit} → ${two}${unit}</b></span>`;
      }).join('');
    const name=C.heroes[u.id].name;
    return `<div class="wear-head">${item(q.item,45,false)}<div><small>${name} · ${q.combined?'合成并装备':'装备'}</small>
      <h3 style="color:${gear.color}">${gear.name}${C.fitItem(q.item,u.id)>=8/9?'<em>推荐</em>':''}</h3></div></div>
      ${q.combined?`<p class="parts-used">${C.items[u.items[q.index]].name} ＋ ${C.items[p.bag[bag]].name}</p>`:''}
      ${diff?`<div class="wear-delta">${diff}</div>`:''}<p>${gear.desc}</p>`;
  }
  function forecastsAfterSpending(p,cost){
    if(p.gold<cost)return '<span class="loss">还差 '+(cost-p.gold)+' 金</span>';
    const gold=p.gold-cost,interest=C.incomeInfo({...p,gold}).interest,prev=C.incomeInfo(p).interest;
    return `<span>余 ${gold} 金</span><span class="${interest<prev?'loss':''}">利息 ${prev===interest?'+'+prev:prev+' → '+interest}</span>`;
  }
  function augCard(a){
    return `<h3 style="color:${a.color}">${ico(a.id,23)} ${a.name}</h3><p>${a.desc}</p>`;
  }
  function prestige(r){return r===1?'冠军':'第 '+r+' 名';}
  const chapterNames = ['','十字坡','山神庙','水寨','梁山泊','终局'];
  function buildRoster(p,max=9) {
    return `<div class="compact-roster">${p.board.filter(Boolean).slice(0,max).map(u=>`<div style="--tier:${colors[C.heroes[u.id].cost]}">${picture(u.id)}${stars(u.star,11)}</div>`).join('')}</div>`;
  }
  function leaderboard(g,scoutId) {
    return rankOrder(g).map((p,i)=>`<button class="contender ${p.id===0?'self':''} ${p.id===g.opponent?'next':''} ${p.rank>1?'out':''} ${p.id===scoutId?'watch':''}"
          data-act="scout" data-n="${p.id}" data-tip="scout:${p.id}" aria-label="查看${esc(p.name)}的阵容">
          <em>${i+1}</em>${face(p,46)}<div class="contender-data"><div><b>${p.id?esc(p.name):'我'}</b>${p.id===g.opponent?ico('pvp',17):p.id===scoutId?ico('scout',17):''}<strong>${p.hp||'淘汰'}</strong></div>
          <div class="hp-track"><div style="width:${meter(p.hp/C.maxHp)}"></div></div></div></button>`).join('');
  }
  function damageMeter(tape,k='damage',side=0) {
    const rows=tape.list.filter(u=>u.side===side).sort((a,b)=>b.stats[k]-a.stats[k]);
    const max=Math.max(...rows.map(u=>u.stats[k]),1);
    return rows.map(u=>`<div class="hit-row ${u.hp?'':'out'}" data-tip="fighter:${u.uid}">
      ${picture(u.id)}<div><span>${C.heroes[u.id].name} <b>${Math.round(u.stats[k])}</b></span>
      <div class="hit-track"><div style="width:${meter(u.stats[k]/max)};background:${C.heroes[u.id].color}"></div></div></div></div>`).join('');
  }
  function homeFx(){
    $('embers').innerHTML=Array.from({length:42},(_,i)=>{
      const n=C.FX.rand(i*31.72),m=C.FX.rand(i*9.09);
      return `<i style="left:${n*93}%;top:${8+m*99}%;width:${1+(i%5)}px;height:${1+i%5}px;animation-delay:-${i*1.3}s;animation-duration:${5+n*7}s"></i>`;
    }).join('');
  }

  class HUD {
    constructor(a) {
      this.a=a;this.lastStats=0;this.lastSec=-1;this.tipKey=null;
      const style=document.documentElement.style;
      for(const k of ['court','library','crest']){
        const url=asset(k+(k==='crest'?'.svg':'.webp'));
        style.setProperty('--'+k,'url("'+url+'")');
      }
      homeFx();
    }
    tools(){
      const a=this.a,home=!a.inMatch;
      $('tools').innerHTML=[
        ...(home&&location.search==='?from=fold'&&location.pathname.endsWith('/chess/index.html')?['<a class="fold-return" href="../index.html">'+ico('back',19)+' 返回原大厅</a>']:[]),
        ...(!home?[iconBtn('codex','book','棋子与装备图鉴  Tab')]:[]),
        iconBtn('guide','help','玩法与快捷键'),
        iconBtn('mute',a.settings.muted?'muted':'sound',a.settings.muted?'开启声音  M':'静音  M'),
        iconBtn('full',a.isFull()?'shrink':'full',a.isFull()?'退出全屏  F11':'全屏  F11'),
        iconBtn('settings','settings','设置  Esc')
      ].join('');
    }
    home() {
      const a=this.a,s=a.slots.story,g=a.slots.solo,history=a.profile.history;
      if(a.theatre?.active)return;
      $('stage').dataset.view='home';document.documentElement.style.setProperty('--background','var(--library)');
      $('match').hidden=$('chronicle').hidden=true;$('home').hidden=false;this.tools();
      const mode=(label,k,icon,desc,resume)=>`<div class="mode-row ${k}">
        <button class="entry" data-act="${k}" aria-label="${label}"><span class="mode-glyph">${ico(icon,29)}</span><span class="mode-copy"><strong>${label}</strong><small>${desc}</small></span>${resume?'':ico('next',22)}</button>
        ${resume?`<button class="restart" data-act="fresh" data-k="${k}" data-tip="plain:重新开始${k==='story'?'剧情':'对局'}" aria-label="重新开始${k==='story'?'剧情':'对局'}">${ico('roll',20)}</button>`:''}</div>`;
      $('shelf').innerHTML=`<div class="title-art"><div class="heading-knot"><i></i>${seal()}<i></i></div>
        <h1><img src="${asset('title.webp')}" alt="绝不认书"></h1><div class="subtitle"><i></i><span>水浒卷</span><i></i></div></div>
        <div class="home-actions">
          ${mode(s?'续读 · 梁山夜渡':'梁山夜渡','story','quill',s?`第 ${s.round} 回　${C.story.chapters[s.round-1].title}`:a.progress.backup.story?'原存档异常 · 可恢复备份':'第一章　·　单人剧情',s)}
          ${mode(g?'继续对局':'八人会武','solo','pvp',g?`${diffNames[g.difficulty]}　·　第 ${C.roundInfo(g.round).label} 回合　${g.players[0].hp} 生命`:a.progress.backup.solo?'原存档异常 · 可恢复备份':'单人对阵七位电脑棋手',g)}
        ${mode('好友同局','room','people','局域网　·　最多八人',false)}
        <button type="button" data-act="exhibition" class="film-entry"><i>${ico('play',17)}</i><b>演武场</b><span>九对九 · 三对三</span>${ico('next',18)}</button>
        <div class="home-links"><button data-act="codex">${ico('book',23)} 好汉图鉴</button><i></i>
        <button data-act="records">${ico('medal',23)} 我的战绩${history.length?`<span>${history.length}</span>`:''}</button></div></div>`;
    }
    arena(){
      const a=this.a,g=a.game,r=g.round;
      const series=g.campaign?[null,'night','dawn','court','court','court','night','snow','night','fire','fire','night','dawn']:
        ['court','snow','night','fire','dawn'];
      const selected=a.settings.arena==='auto'?series[g.campaign?r:Math.min(4,Math.floor((r-1)/5))]:a.settings.arena;
      if(a.board.weather!==selected){
        a.board.weather=selected;
        document.documentElement.style.setProperty('--court','url("'+asset(selected+'.webp')+'")');
        a.board.lighting();
      }
    }
    game(){
      const a=this.a,g=a.game;
      this.arena();
      $('stage').dataset.view='match';document.documentElement.style.setProperty('--background','var(--court)');
      $('match').hidden=false;$('home').hidden=$('chronicle').hidden=true;
      this.tools();
      $('mast').innerHTML=`<button data-act="home" data-tip="plain:${g.net?'离开好友房':'返回大厅，进度自动保存'}" aria-label="返回大厅">${ico('back',20)}${seal(true)}<div><b>绝不认书</b><span>水 浒 卷</span></div></button>${a.combat?`<button class="watch-live" data-act="watch-live" data-tip="plain:观战视角　V">${ico('scout',23)} 观战</button>`:''}`;
      this.ribbon();this.traits();this.bag();this.players();this.market();this.hint();
      this.live(true);this.clearTip();
      $('stage').dataset.phase=a.combat?'combat':g.phase;
    }
    ribbon(){
      const a=this.a,g=a.game,ri=a.round(g.round),battle=a.combat;
      const f=a.scouting?a.foe:C.foe(g);
      const status=g.net?.waiting?'等候':a.review?'回放':battle?'交战':g.phase==='result'?'结算':g.phase==='draft'?'聚义':g.phase==='augment'?'强化':'备战';
      const nodes=Array.from({length:g.campaign?3:5},(_,k)=>{
        const r=g.round-ri.step+k+1,inf=a.round(r),c=r===g.round?'now':r<g.round?'past':'';
        const done=g.history.find(row=>row.round===r&&(!g.campaign||row.win));
        return `<button class="node ${c} ${done?.win?'won':done?'lost':''}" data-tip="round:${r}" data-act="rounds" aria-label="第${inf.label}回合 ${inf.name}">${ico(done?(done.win?'check':'close'):inf.type,17)}</button>`;
      }).join('');
      $('ribbon').innerHTML=`<div class="ribbon-cut"><div class="now-phase">
        <button class="stage-no" data-act="rounds" data-tip="round:${g.round}">${ri.label}</button>
        <span class="phase-txt" id="phaseName">${status}</span></div>
        <div class="nodes">${nodes}</div>
        <button class="enemy" data-act="${a.scouting?'return':'opponent'}" data-tip="plain:${a.scouting?'返回本轮对手':'点击查看对手详情'}">
        ${ico(a.scouting?'scout':g.pve?'pve':'pvp',22)}<span>${a.scouting?'侦察 · ':''}${esc(f?.name||'终局')}</span></button>
        <span id="watch" class="watch" ${battle?`data-tip="plain:${C.BattleStrip.overtimeRule}"`:''}></span></div><div class="timebar"><i id="progress"></i></div>`;
    }
    traits(){
      const a=this.a,p=a.p, list=C.bonds(p.board);
      $('traits').innerHTML=`<section class="trait-box"><h3 class="strip">${ico('stack',19)} 阵容羁绊 <button data-act="traits" data-tip="plain:查看全部羁绊" aria-label="查看全部羁绊">${ico('next',15)}</button></h3>
      <div class="trait-scroll" style="--row:${Math.min(45,Math.floor(350/Math.max(1,list.length)))}px">
      ${list.map(b=>{
        const tr=C.traits[b.id];
        return `<button class="bond t${b.tier}" data-act="trait" data-k="${b.id}" data-tip="trait:${b.id}">
          <span class="sigil">${ico(b.id,22)}</span>
          <strong>${b.count}</strong><b>${tr.name}</b>
          <span class="breaks">${tr.tiers.map(k=>`<span class="${b.count===k?'on':b.count>k?'past':''}">${k}</span>`).join('')}</span>
        </button>`;
      }).join('')||'<p>上阵棋子激活羁绊</p>'}</div>
      ${p.augments.length?`<div class="perks">${p.augments.map(k=>`<button class="perk" data-act="perks" style="--perk:${C.augments[k].color}" data-tip="augment:${k}" aria-label="${C.augments[k].name}">${ico(k,24)}</button>`).join('')}</div>`:''}
      </section>`;
    }
    bag(){
      const a=this.a,p=a.p;
      if(a.review)return;
      const scroll=$('bag').querySelector('.item-list')?.scrollTop || 0;
      $('bag').innerHTML=`<div class="bag-box"><h3 class="strip">${ico('bag',18)} 装备 <small>${p.bag.length}</small><button data-act="recipes" aria-label="装备合成表" data-tip="plain:查看装备与合成配方">合成表 ${ico('next',14)}</button></h3>
       <div class="item-list">${p.bag.map((id,i)=>`<button draggable="false" class="piece ${a.bagIndex===i?'active':''}" data-tip="bag:${i}" data-act="item" data-n="${i}" aria-label="选择${C.items[id].name}">${item(id,42,false)}</button>`).join('')}
       ${Array.from({length:Math.max(0,4-p.bag.length)},()=>`<i class="piece empty">${ico('spark',14)}</i>`).join('')}</div></div>`;
      if(scroll)$('bag').querySelector('.item-list').scrollTop=scroll;
      C.Guidance.mark($('bag'));
    }
    players(){
      const a=this.a,g=a.game,showD=a.meter && a.board.tape;
      $('players').innerHTML=`<div class="roster-head">
        <button class="${showD?'':'active'}" data-act="ranking">${g.campaign?ico('book',18)+' 战事':ico('trophy',18)+' 排名 <small>'+g.players.filter(p=>p.hp>0).length+'/8</small>'}</button>
        <button class="${showD?'active':''}" data-act="stats" ${a.board.tape?'':'disabled'} aria-label="战斗统计">${ico('chart',18)} 统计</button>
        </div>${showD?`<div class="dmg-box"><div class="dmg-tabs">${Object.entries(statTypes).map(([k,v])=>`<button class="${k===a.meterKey?'on':''}" data-act="measure" data-k="${k}">${v}</button>`).join('')}</div>
          <div id="damageList">${damageMeter(a.board.tape,a.meterKey,a.side)}</div>
          <button class="switch-side" data-act="sides">${ico('swap',16)} ${a.side?'敌方':'我方'} · 切换阵营</button></div>`:
         g.campaign?a.story.mission():`<div class="rank-list">${leaderboard(g,a.scoutId)}</div>`}`;
    }
    market(){
      const a=this.a,p=a.p,g=a.game,full=p.level===C.levelCap,xp=C.levelXp(p.level);
      const battle=a.combat,locked=!a.canPlan,selected=C.unitAt(p,a.selected);
      const n=count(p), streak=Math.abs(p.streak);
      this.strip=battle&&(a.review||!a.battleShop)?new C.BattleStrip(a.board.tape,a.review):null;
      const undo=!g.net&&!locked,prev=a.planHistory.last;
      const total=C.projection(g).total;
      const button=undo?`<button class="undo" data-act="undo" aria-label="撤销上一步" data-tip="plain:${prev?'撤销'+prev+'　Z':'可撤销本轮操作，刷新后清空'}" ${prev?'':'disabled'}>${ico('undo',18)} 撤销 <kbd>Z</kbd></button>`:'';
      const deploy=`<button class="deploy" data-act="deploy" data-tip="plain:自动将备战席的棋子补到空缺人口，保留当前站位  Q" ${locked?'disabled':''}>${ico('grid',18)} 自动补位 <kbd>Q</kbd></button>`;
      const buy=(id,i)=>{
        if(!id)return `<div class="offer sold">${ico('quill',36)}<span>已招募</span></div>`;
        const h=C.heroes[id],owned=C.owned(p,id),merge=owned%3===2;
        const heroTag=merge?`<span class="tier-up">${ico('star',13)} ${owned===8?'升三星':'升二星'}</span>`:
          owned&&owned<9?`<span class="owned">${ico('stack',13)} ${owned}</span>`:'';
        return `<button class="offer tier-${h.cost} ${merge?'merge':''} ${p.gold<h.cost?'poor':''} ${a.favorite(id)?'pinned':''}" data-act="buy" data-hero="${id}" data-tip="buy:${i}" data-n="${i}" style="--tier:${colors[h.cost]}" aria-label="购买${h.name}，${h.cost}金" ${locked?'disabled':''}>
          ${picture(id)}<div class="card-wash"></div>
          ${heroTag}
          ${a.favorite(id)?`<span class="fave">${ico('pin',17)}</span>`:''}
          <div class="card-label">${plate(h,false)}<div class="card-base"><b>${h.name}</b><small>${h.title}</small>${money(h.cost,true)}</div></div>
        </button>`;
      };
      $('reserve').innerHTML=`<div class="res-left"><span class="reserve-use" data-tip="plain:备战席可容纳 9 名棋子。拖到商店出售，或选中后按 E。">${ico('people',19)}备战席 <b>${p.bench.filter(Boolean).length}/9</b></span>
        ${selected&&a.canPlan?`<button class="sell-btn" data-act="sell" aria-label="出售选中棋子">出售 ${money(C.price(selected),true)}<kbd>E</kbd></button>`:''}</div>
        <div class="res-right ${undo?'can-undo':''}">${battle?(a.review?
          (this.strip?.kills.length?`<button class="deploy" id="slowReview" data-act="strike-watch">${ico('play',19)}<span>慢看此击</span></button>`:'<span class="review-tag">战报回放</span>'):
          `<button class="deploy" data-act="battle-shop">${a.battleShop?ico('chart',19)+' 查看战况':ico('purse',19)+' 查看商店'}</button>`):
          a.scouting?`<button class="deploy" data-act="return">${ico('back',17)} 返回对局</button>`:button+deploy}</div>`;
      $('market').innerHTML=(this.strip?this.strip.markup():`<section class="economy">
          <div class="level-row" data-tip="xp"><span class="level-icon">${p.level}</span><b>等级</b>
          <div class="xp-right"><span>${full?'最高等级':p.xp+' / '+xp+' 经验'}</span><div class="xp-track"><i style="width:${meter(full?1:p.xp/xp)}"></i></div></div></div>
          <button class="econ-btn buy-xp" data-act="xp" data-tip="xp" ${locked||full?'disabled':''}>${ico('xp',25)}<b>${full?'已满级':'购买经验'}</b>${full?'':money(4,true)}<kbd>F</kbd></button>
          <button class="econ-btn" data-act="roll" data-tip="roll" ${locked?'disabled':''}>${ico('roll',21)}<b>刷新</b>${money(2,true)}<kbd>D</kbd></button>
        </section>
        <section class="shop-wrap">
          <div class="market-line"><div class="odds" data-tip="odds">${C.odds(p.level).map((o,j)=>`<span style="--tier:${colors[j+1]}">${o}%</span>`).join('')}</div>
          <div class="purse" data-tip="income">${money(p.gold)}<span><small>胜</small> +${total}</span></div>
          <div class="right-line">${streak?`<span class="streak ${p.streak<0?'negative':''}" data-tip="income">${ico(p.streak>0?'flame':'snow',16)}${streak} 连${p.streak>0?'胜':'败'}</span>`:''}
          <button class="shop-lock ${p.locked?'on':''}" data-act="lock" data-tip="plain:保留本轮商店到下回合，可随时解锁  L" ${locked?'disabled':''}>${ico(p.locked?'lock':'open',17)} ${p.locked?'已锁定':'锁定'}</button></div></div>
          <div class="offers">${p.shop.map(buy).join('')}</div>
        </section>`)+`<section class="engage">
          <div class="engage-info">
            ${a.review?`<span class="capacity">${ico('people',20)} 参战 <b>${a.board.tape.list.filter(u=>!u.side).length}</b> 人</span>`:
             `<span class="capacity ${n<p.level?'vacant':''}" data-tip="plain:等级等于可上阵人数上限">${ico('people',20)} 上阵 <b>${n}</b><em>/ ${p.level}</em></span>`}
            <button data-act="speed" class="speed" data-tip="plain:切换战斗速度  T">${ico('speed',16)}<span id="speedValue">${a.settings.speed}×</span></button>
          </div>
          ${battle?`<div class="playback"><button class="ornate battle-btn" data-act="pause">${ico(a.paused?'play':'pause',22)} ${a.paused?'继续战斗':'暂停'}</button>
          <button class="skip" data-act="skip" data-tip="plain:立即查看本场结算  S">${ico('skip',21)} ${a.review?'战报':'跳过'}</button></div>`:
          `<button class="ornate battle-btn" data-act="${a.scouting?'return':'start'}" ${locked&&!a.scouting?'disabled':''}>${ico(a.scouting?'back':'pvp',28)}<b>${a.scouting?'返回对局':g.net?.waiting?'准备就绪':g.net?'准备开战':'开始战斗'}</b></button>`}
          <div class="under-btn">${C.Guidance.controls(a)}</div>
        </section>`;
      this.strip?.mount();
      C.Guidance.mark($('reserve'));C.Guidance.mark($('market'));
    }
    reviewPaused(){
      const b=$('market').querySelector('[data-act=pause]'),paused=this.a.paused;
      if(!b||b.dataset.paused===String(paused))return;
      b.dataset.paused=String(paused);
      b.innerHTML=paused?ico('play',22)+' 继续战斗':ico('pause',22)+' 暂停';
    }

    hint(){C.Guidance.render(this.a);}
    live(force=false) {
      const a=this.a,b=a.board,tape=b.tape;
      if(!a.inMatch)return;
      const combat=a.combat&&tape;
      if(combat)this.strip?.update(force);
      if(tape&&this.tipKey?.startsWith('fighter:')){
        const u=tape.units.get(this.tipKey.slice(8));
        if(!u)this.clearTip();
        else {
          const numbers=[u.hp,u.mana,u.shield,u.stats.damage,u.stats.kills,u.stats.casts].join('/');
          if(numbers!==this.tipNumbers){
            this.tipNumbers=numbers;
            $('info').innerHTML=this.tooltip(this.tipKey);
          }
        }
      }
      // A local dialog freezes single player, but a room can keep playing.
      const panel=a.pages?.current;
      if(tape&&a.game.net&&panel?.type==='unit'&&panel.live){
        const u=tape.units.get(panel.unit.uid);
        if(u&&(panel.hp!==u.hp||panel.mana!==u.mana||panel.shield!==u.shield)){
          const now=vitals(u);
          for(const node of $('page').querySelectorAll('[data-vital]'))node.textContent=now[node.dataset.vital];
          panel.hp=u.hp;panel.mana=u.mana;panel.shield=u.shield;
        }
      }
      const sec=combat?Math.floor(tape.time):Math.ceil(a.left);
      if(force || sec!==this.lastSec){
        this.lastSec=sec;
        const k=$('watch');
        if(k){
          k.classList.toggle('urgent',!!(combat?tape.overtime:a.timed && sec<=7));
          k.innerHTML=combat?(tape.overtime?'加时 ':'')+pad(sec)+'<small> 秒</small>':(a.timed&&a.canPlan||a.game.net&&a.left>=0)?ico('timer',14)+sec:ico('time',18)+'<span>自由</span>';
        }
      }
      if($('progress'))$('progress').style.transform='scaleX('+ (combat?Math.max(0,1-tape.time/tape.total):a.timed?Math.max(0,Math.min(1,a.left/(a.room?.lobby?.prepSeconds||a.settings.seconds))):1)+')';
      if(tape && a.meter && $('damageList') && (force || Math.abs(tape.time-this.lastStats)>=.24)){
        this.lastStats=tape.time;
        const html=damageMeter(tape,a.meterKey,a.side);
        if(this.lastMeter!==html||force){$('damageList').innerHTML=html;this.lastMeter=html;}
      }
    }
    tooltip(key) {
      const [type,k,z]=key.split(':'),i=Number(k),j=Number(z),a=this.a,p=a.p,g=a.game;
      const u=g&&C.unitAt(p,a.selected);
      switch(type){
        case 'plain':return '<p>'+esc(key.slice(6))+'</p>';
        case 'wear':return wearCard(p,i,j);
        case 'swap':{
          const d=C.deployment(p,i,j);
          if(!d)return '';
          return `<h3 class="${d.bad?'bad-drop':''}">${ico(d.bad?'close':'swap',19)} ${d.label}</h3>${d.hint?'<p>'+d.hint+'</p>':bondSummary(d.changes)}`;
        }
        case 'craft':{
          const id=C.combine(p.bag[i],p.bag[j]);
          if(!id)return '<p class="bad-drop">只能合成两件散件</p>';
          return '<h3>合成预览</h3>'+itemCard(id,p);
        }
        case 'difficulty':return '<h3>'+diffNames[k]+'难度</h3><p>'+({easy:'电脑出手较慢，适合初次接触自走棋。',normal:'对手会存钱、追星、凑羁绊并根据你的前后排调整站位。',hard:'对手更善于协同出装和预留关键牌，适合熟悉运营节奏的行者。'})[k]+'</p>';
        case 'round': {
          const r=a.round(i),row=g.history.findLast(z=>z.round===i);
          if(g.campaign)return `<h3>${ico(r.type,21)} ${r.label}　${r.name}</h3><p>${i<=g.round?esc(C.story.chapters[i-1].objective):"故事尚未展开"}</p>`;
          return `<h3>${ico(r.type,21)} ${r.label}　${r.name}</h3><p>${row?esc(row.opponent)+' · '+(row.win?'胜利':row.draw?'平局':'失利')+'　剩余生命 '+row.hp:
          ({pvp:i>=22?'从此回合开始，落败即淘汰。':'与其他行者交锋，落败时损失生命。',pve:'击败寂蚀回响可获得两件散件，失利获得一件。',augment:'三选一强化本局阵容，每项可免费替换一次。',draft:'生命较低的行者先选，获得一名棋子和一件装备。'})[r.type]}</p>`;
        }
        case 'income':{
          const o=C.projection(g);
          return `<h3>${ico('purse',21)} 本轮获胜可得　${money(o.total,true)}</h3>
           <div class="tt-income"><span>基础金币<b>+${o.base}</b></span><span>利息<b>+${o.interest}</b></span>
           <span>连胜或连败<b>+${o.streak}</b></span><span>强化<b>+${o.bonus}</b></span>
           ${o.reward?'<span>过关奖励<b>+'+o.reward+'</b></span>':''}</div>
           <div class="tt-bottom">平局 +${o.draw} 金　失利 +${o.loss} 金</div>
           <p class="note">每留 10 金多收 1 金利息，上限 5 金。${g.campaign?'失利后金币不足 8 时补到 8 金。':g.pve?'本轮不改变连胜或连败场数。':'连胜或连败达 2、4、6 场，分别多收 1、2、3 金。'}</p>`;
        }
        case 'roll':return `<h3>${ico('roll',20)} 刷新商店　${money(2,true)}</h3>
          <div class="tt-bottom">${forecastsAfterSpending(p,2)}</div><p class="note">刷新会解除锁定${g.net?'':'，并清空撤销记录'}。</p>`;
        case 'odds':
        case 'xp':return `<h3>${ico('xp',23)} 等级与招募概率</h3><p>花 4 金币买 4 经验。${g.campaign?'获胜再加 4 经验，首领战获胜加 6 经验。':'每回合自然获得 2 经验。'}等级越高，上阵人数越多。</p>
          <div class="odds-grid"><span>等级</span>${colors.slice(1).map((c,j)=>`<span style="color:${c}">${j+1}费</span>`).join('')}
          ${Array.from({length:C.levelCap-2},(_,j)=>[j+3,...C.odds(j+3)].map((v,k)=>`<span class="${j+3===p.level?'on':''}">${v}${k?'%':''}</span>`).join('')).join('')}</div>
          ${type==='xp'&&p.level<C.levelCap?`<div class="tt-bottom">购买后 ${forecastsAfterSpending(p,4)}</div>`:''}`;
        case 'buy': {
          const id=p.shop[i];if(!id)return '';
          const owned=C.owned(p,id),h=C.heroes[id];
          const can=C.canFit(p,id),merge=owned%3===2;
          const note=p.gold<h.cost?'金币不足':!can?'备战席已满':merge?'购买即升'+(owned===8?'三星':'二星'):'单击购买';
          const changes=C.bondChanges(p.board,[...p.board,{id}]);
          return statCard({id,star:1},null,null,`<div class="tt-bottom">拥有 ${owned} 张　共享牌池余 ${g.pool[id]} / ${C.poolSize(id)}</div>
            ${changes.length?`<div class="gain-row">上阵后${bondSummary(changes)}</div>`:''}
            ${can?`<div class="tt-bottom">招募后 ${forecastsAfterSpending(p,h.cost)}</div>`:''}
            <p class="note">${note}　·　右键查看详情</p>`);
        }
        case 'hero':return statCard({id:k,star:1});
        case 'slot':{
          const owner=i>=100?a.foe:p, unit=C.unitAt(owner,i>=100?i-100:i);
          if(!unit)return '';
          if(a.bagIndex>=0 && i<100){
            return wearCard(p,a.bagIndex,i);
          }
          return statCard(unit,owner,null,i<100&&a.canPlan?`<div class="tt-bottom">出售 ${money(C.price(unit),true)}　<kbd>E</kbd>　右键查看详情</div>`:'');
        }
        case 'fighter': {
          const unit=a.board.tape?.units.get(k);
          if(!unit)return '';
          const side=unit.side?a.foe:p;
          return statCard(unit,side,unit,`<div class="tt-bottom" data-combat-totals>伤害 ${unit.stats.damage}　击败 ${unit.stats.kills}　施法 ${unit.stats.casts}</div>`);
        }
        case 'trait':return traitCard(k,z===undefined?p:z==='pve'?g.pve:g.players[j]);
        case 'roster':{
          const owner=k==='pve'?g.pve:g.players[i];
          return statCard(owner?.board[j],owner);
        }
        case 'augment':return augCard(C.augments[k]);
        case 'bag': {
          if(a.bagIndex>=0&&a.bagIndex!==i) {
            const id=C.combine(p.bag[i],p.bag[a.bagIndex]);if(id)return '<h3>合成预览</h3>'+itemCard(id,p);
          }
          return itemCard(p.bag[i],p,i);
        }
        case 'item':{
          if(z==='opponent')return itemCard(k);
          const panel=a.pages?.current;
          return itemCard(k,p,-1,panel?.type==='player'||(!panel&&g?.phase==='draft'));
        }
        case 'scout':{
          const x=g.players[i];
          return `<h3>${face(x,42)} ${esc(x.name)}　<small>${x.level} 级　${money(x.gold,true)}</small></h3>
           <p>${x.rank?prestige(x.rank):x.id?(plans[x.plan]||"好友棋手")+(x.focus?.length?"　·　"+x.focus.map(k=>C.traitNames[k]).join(" / "):""):'我的阵容'}　${x.wins} 胜 ${x.losses} 负</p>
           ${buildRoster(x)}<p>${C.bonds(x.board).filter(b=>b.tier).map(b=>b.count+' '+C.traitNames[b.id]).join('　')}</p>
           <p class="note">${a.canPlan&&i?'单击侦察上半场阵容':'单击查看阵容详情'}</p>`;
        }
        default:return '';
      }
    }
    showTip(key,x,y,anchor=null){
      const info=$('info');
      if(!key){this.clearTip();return;}
      if(this.tipKey!==key){
        const body=this.tooltip(key);
        if(!body){this.clearTip();return;}
        this.tipKey=key;this.tipNumbers=null;info.className=/^(plain|swap):/.test(key)?'simple':'';
        info.innerHTML=body;info.hidden=false;
      }
      const w=info.offsetWidth,h=info.offsetHeight;
      if(!anchor&&/^(slot|fighter|wear|craft|swap):/.test(key)){
        // Keep the centre, the held piece and all possible drop targets clear.
        const left=x<800?1580-w:20;
        info.style.left=left+'px';
        info.style.top=Math.round(Math.min(700-h,Math.max(88,y-h*.5)))+'px';
        return;
      }
      let left=x+23,top=y-h-19;
      if(anchor){
        const r=anchor.getBoundingClientRect(),p=this.a.loc(r.left,r.top);
        const right=p.x+r.width/this.a.scale,bottom=p.y+r.height/this.a.scale;
        if(anchor.closest('#market')){left=p.x+(right-p.x-w)/2;top=p.y-h-12;}
        else if(p.x<280) {left=right+12;top=p.y-22;}
        else if(right>1300) {left=p.x-12-w;top=p.y-16;}
        else if(p.y<110){left=p.x+(right-p.x-w)/2;top=bottom+11;}
      }
      if(top<8)top=y+23;
      if(left+w>1588)left=x-w-24;
      info.style.left=Math.round(Math.max(10,Math.min(1590-w,left)))+'px';
      info.style.top=Math.round(Math.max(10,Math.min(890-h,top)))+'px';
    }
    clearTip(){this.tipKey=null;$('info').hidden=true;}
  }
  Object.assign(C.V,{count,meter,pad,face,plans,money,rankOrder,plate,statGrid,statCard,traitCard,itemCard,augCard,prestige,chapterNames,buildRoster,statTypes});
  C.HUD=HUD;
})(globalThis.Folio);
