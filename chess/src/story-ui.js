/* 梁山夜渡 · the chapter order and the selected lines come from the campaign save.
 * The transcript is reconstructed from settled choices, never by replaying rewards. */
(function(C){
  'use strict';
  const {$,esc,ico,asset,heroSrc,item,face,iconBtn}=C.V;
  const acts=['号箭','落后人','还差一个','两头等'];
  const cn=['〇','一','二','三','四','五','六','七','八','九','十','十一','十二'];
  const locations={breach:'临江市 · 旧书店',signal:'芦洲 · 旧栈桥',shop:'临江市 · 旧书店',lab:'临江市 · 折页计划研究所',inn:'南山 · 朱贵酒店',wharf:'芦洲 · 栈桥',
    shore:'梁山泊 · 芦洲',dawn:'梁山泊 · 南山渡口',battle:'芦洲 · 南汊',home:'临江市 · 家中',snow:'雪夜幻景',hall:'梁山 · 忠义堂'};
  const amb={breach:'open',signal:'bamboo',shop:'rain',lab:'open',inn:'paper',shore:'oar',dawn:'oar',wharf:'oar',snow:'wind',battle:'drum',hall:'gong',home:'paper'};
  const path=id=>asset('story/'+id+'.webp');
  const keepsakes={wolf:[16,17],oak:[18],moon:[20,21]};
  const name=k=>({n:'旁白',me:'我',qing:'方晴',lan:'沈岚'}[k]||C.heroes[k]?.name||'');
  const answer=(line,g)=>line.options.find(o=>o.value===g.campaign.choices[line.key]);
  function sceneCopy(g,i,scene){
    return C.lines({...g,round:i,campaign:{...g.campaign,scene}});
  }
  function readSoFar(g){
    const rows=[],cs=g.campaign;
    for(let i=1;i<=g.round;i++){
      for(const part of i===12?['intro','outro','ending']:['intro','outro']){
        if(i===g.round&&part==='outro'&&![ 'outro','ending' ].includes(cs.scene)&&g.phase!=='end')return rows;
        if(part==='ending'&&!cs.choices.companion)return rows;
        const current=i===g.round&&cs.scene===part,script=sceneCopy(g,i,part);
        const lines=current?script.slice(0,cs.cursor+1):script;
        rows.push({i,part,lines});
        if(current)return rows;
      }
    }
    return rows;
  }
  function landscape(bg,lines,index){
    for(let k=0;k<=index;k++)if(lines[k][2])bg=lines[k][2];
    return bg;
  }
  function motes(k){
    if(!['battle','wharf','snow','shop','dawn','shore'].includes(k))return '';
    let n=k==='snow'?94:35;
    return `<div class="particles scene-${k}">${Array.from({length:n},(_,i)=>{
      const r=C.FX.rand(i*7+51),m=C.FX.rand(i*9.1);
      return `<i style="top:${m*92}%;left:${r*100}%;animation-delay:-${i*1.78}s;animation-duration:${(k==='snow'?2:4)+r*6}s;--size:${1+i%5}px"></i>`;
    }).join('')}</div>`;
  }
  // Live playback and the archive share scenery, portraits, timing and sound.
  // A row in the archive ends at the furthest line the player has reached.
  function sceneFrame(c,r,part,script,index,review){
    const ch=C.story.chapters[r-1],step=script[index],bg=landscape(ch.bg,script,index);
    const choice=!!step.options&&!review,picked=step.options&&review?answer(step,{campaign:c}):null;
    const speaker=step.options?'n':step[0];
    const text=step.options?step.prompt+(review?'　'+(picked?.text||'尚未选择'):''):step[1];
    const ending=part==='ending',id=c.choices.companion,cameo=ending&&keepsakes[id]?.includes(index);
    const person=cameo?'n':speaker==='me'?c.gender:speaker;
    const panel=cameo?asset('epilogue/'+id+'.webp'):path(bg);
    const title=ending?'尾声　·　'+name(id)+'同行':'第'+cn[r]+'回　'+ch.title;
    const location=cameo&&id==='moon'?'临江市 · 研究所车场':bg===ch.bg?ch.location:locations[bg];
    const label=step.options?(picked?'我的抉择':'抉择'):location;
    const duration=1.65+[...text].length*.144;
    return {bg,panel,location,title,person,speaker,label,text,duration,choice,ending};
  }
  function soundCue(state,bg,audio){
    audio.sfx(amb[bg]||'paper');
    state.signal=bg==='signal'?{wait:1.12,remaining:2}:null;
  }
  function playSignal(state,dt,audio){
    // The first two calls are complete. Stop scheduling as soon as this
    // viewer leaves the bridge, even if another viewer is still paused there.
    if(state.signal&&(state.signal.wait-=dt)<=0){
      state.signal.wait=1.12;
      audio.sfx(--state.signal.remaining?'bamboo':'bamboo-cut');
      if(!state.signal.remaining)state.signal=null;
    }
  }
  function paint(state,{bg,panel,person},audio,art,actor){
    if(panel!==state.lastBG){
      state.lastBG=panel;
      const src=`url("${panel}")`;
      if(art.id==='scene-art')document.documentElement.style.setProperty('--background',src);
      art.innerHTML=`<div class="scene-wash" style="background-image:${src.replaceAll('"',"'")}"></div>${motes(bg)}<div class="scene-shade"></div>`;
      soundCue(state,bg,audio);
    }
    if(state.person!==person){
      state.person=person;
      const hero=C.heroes[person];
      const src=hero?asset('speakers/'+person+'.webp'):path(person);
      actor.innerHTML=person==='n'?'':`<img alt="" class="talker ${hero?'ancient':'modern'}" src="${src}">`;
      const img=actor.querySelector('img');
      if(img&&hero)img.addEventListener('error',()=>{img.className='talker cameo';img.src=heroSrc(person);},{once:true});
    }
  }
  function dialogue({speaker,person,text,label},nextLabel,progress,review,archive=false){
    const id=archive?'archive-speech':'speech';
    return `<button class="line-panel ${person==='n'?'narrative':''}" data-act="${archive?'read-revisit-next':'read-next'}" aria-label="${nextLabel}" aria-describedby="${id}">
        <div class="read-text"><div class="line-name">${ico('quill',20)}
        ${speaker==='n'?`<b>${esc(label)}</b>`:`<b>${name(speaker)}</b> <span>${C.heroes[speaker]?.title||({me:'旧书店店员',lan:'折页计划',qing:'通信组'}[speaker])||''}</span>`}</div>
        <p id="${id}" aria-live="polite">${esc(text)}</p></div>
        <span class="line-more">${review?'<em>回看中</em>':''}${nextLabel} ${ico('next',20)}</span>
        <i class="line-progress" style="width:${progress*100}%"></i></button>`;
  }
  function excerpt(g,section){
    return readSoFar(g).filter(({part,i})=>section===null||(part==='ending'?12:i-1)===section);
  }
  function entry(g,part,i,l,index){
    const text=l.options?l.prompt+'　'+(answer(l,g)?.text||'尚未选择'):l[1];
    const speaker=l.options?'抉择':name(l[0]),id=g.campaign.choices.companion;
    const preview=part==='ending'&&index===keepsakes[id]?.[0]?asset('epilogue/'+id+'.webp'):
      ['signal','breach'].includes(l[2])?path(l[2]):'';
    return `<p class="${l.options?'log-choice':l[0]==='n'?'narration':''}">
      <button class="log-line" data-act="read-revisit" data-k="${i}.${part}" data-n="${index}" aria-label="重温画面　${speaker}　${esc(text)}">
        <b>${speaker}</b><span>${esc(text)}</span>
        ${preview?`<img loading="lazy" alt="" src="${preview}">`:''}${ico('play',16)}
      </button></p>`;
  }
  class Chronicle{
    constructor(a){this.a=a;this.auto=false;this.age=0;this.lastBG=null;this.person=null;}
    leave(){
      this.auto=false;this.age=0;this.lastBG=this.person=this.signal=null;
      $('chronicle').hidden=true;$('chronicle').replaceChildren();
    }
    mission(){
      const a=this.a,g=a.game,ch=C.story.chapters[g.round-1];
      const boss=C.foe(g).board.find(u=>u?.boss),retries=g.campaign.retries;
      return `<section class="mission"><div class="mission-img" style="background-image:url('${path(ch.bg)}')"></div>
        <div class="mission-copy">
        <small>第${cn[g.round]}回　·　${acts[Math.floor((g.round-1)/3)]}</small>
        <h3>${ch.title}</h3><p>${esc(ch.objective)}</p>
        <div class="mission-enemy">${ico(boss?'pve':'pvp',17)} ${boss?'首领　'+C.heroes[boss.id].name:g.round===4?'切磋':'寂蚀伪身'}<b>× ${boss?1:ch.foes.length}</b></div>
        ${retries?`<small class="trials">重整 ${retries} 次　敌方已削弱</small>`:''}
        <div class="mission-health">${ico('health',16)} 生命 <b>${a.p.hp}</b><span>/${C.maxHp}</span></div>
        <button data-act="chapter">${ico('book',18)} 本章回目 ${ico('next',14)}</button>
        <button data-act="read-log">${ico('quill',18)} 回顾前文 ${ico('next',14)}</button>
        ${C.Journal.marginLink(a,null,true)}</div></section>`;
    }
    summary(){
      const a=this.a,g=a.game,choices=[];
      for(const s of readSoFar(g)){
        for(const l of s.lines){
          if(!l.options||l.key==='companion')continue;
          const o=answer(l,g);
          if(o)choices.push(`<span>${ico('quill',16)} ${esc(o.text)}</span>`);
        }
      }
      return choices.join('');
    }
    panel(type,g=this.a.game,section=null){
      if(type==='log'){
        return `<div class="log-guide">${ico('play',17)} 点任一句，重温当时的画面</div>
        <div class="chron-log retain-scroll" tabindex="0" aria-label="已读剧情">${excerpt(g,section).map(({part,i,lines})=>
          `${part!=='outro'?`<h3 data-round="${part==='ending'?'end':i}">${part==='ending'?'尾声':'第'+cn[i]+'回　'+C.story.chapters[i-1].title}</h3>`:'<div class="after-battle">战后</div>'}
          ${lines.map((line,index)=>entry(g,part,i,line,index)).join('')}`).join('')}</div>`;
      }
      return `<div class="chapter-map">${acts.map((label,i)=>`<article><h3>第${cn[i+1]}幕　${label}</h3>${C.story.chapters.slice(i*3,i*3+3).map((q,j)=>{
        const r=i*3+j+1,past=r<g.round||r===g.round&&(g.campaign.scene==='outro'||g.campaign.scene==='ending'||g.result?.win);
        return `<button class="${r===g.round?'here':past?'past':'future'}" data-act="read-section" data-n="${r}" ${r>g.round?'disabled':''}>
          ${ico(past?'check':r===g.round?'quill':'lock',17)} 第${cn[r]}回
          <b>${r<=g.round?esc(q.title):'尚未展开'}</b>${r<=g.round?ico('next',16):''}</button>`;
      }).join('')}</article>`).join('')}</div><div class="page-end">
        <button class="alt" data-act="read-log">${ico('book',19)} 回顾前文</button>${C.Journal.marginLink(this.a)}
        <button class="ornate" data-act="dismiss">返回</button></div>`;
    }
    // A self-contained, read-only page. Snapshot only one available scene and
    // its selected answers. Advancing here never dispatches a campaign action.
    openRevisit(index,key){
      const a=this.a,source=a.pages.current;
      if(!['log','memories'].includes(source?.type)||!Number.isInteger(index)||index<0)return;
      const archive=source.type==='memories';
      const g=archive?C.Journal.route(a,source.id):a.game;
      if(!g?.campaign)return;
      const row=excerpt(g,archive?source.index??12:null).find(s=>s.i+'.'+s.part===key);
      if(!row||index>=row.lines.length)return;
      source.returnTop=$('page').querySelector('.chron-log').scrollTop;
      const focus=document.activeElement?.matches('.log-line:focus-visible');
      const {gender,choices}=g.campaign;
      a.pages.open('revisit',{row,index,campaign:{gender,choices:{...choices}},auto:false,age:0,
        focus:focus?index:null,music:a.audio._name,muted:a.settings.muted,large:a.settings.largeText});
    }
    revisit(c){
      const a=this.a;
      c.person=c.lastBG=null;
      a.audio.scene('story');
      // Pages inserts the returned markup synchronously. Paint only if the
      // user is still in this exact viewer by the time the DOM is available.
      queueMicrotask(()=>{if(a.pages.current===c)this.drawRevisit(c);});
      return '<div id="archive-art"></div><div id="archive-actor"></div><div id="archive-script"></div>';
    }
    drawRevisit(c){
      const {i,part,lines}=c.row,at=c.index,last=at===lines.length-1;
      const frame=sceneFrame(c.campaign,i,part,lines,at,true);
      c.duration=frame.duration;c.bg=frame.bg;
      if(last)c.auto=false;
      paint(c,frame,this.a.audio,$('archive-art'),$('archive-actor'));
      const step=part==='intro'?'战前　':part==='outro'?'战后　':'';
      $('archive-script').innerHTML=`<header class="story-rail">
        ${iconBtn('dismiss','back','返回原文  Esc')}
        <div class="cur-title"><small>重温画面　·　${step}${at+1} / ${lines.length}</small><strong>${frame.title}</strong></div>
        <span>${ico('flag',16)} ${esc(frame.location)}</span></header>
        <div class="archive-tools">${iconBtn('read-revisit-mute',c.muted?'muted':'sound',c.muted?'开启声音  M':'静音  M')}</div>
        ${dialogue(frame,last?'返回原文':'下一句',(at+1)/lines.length,false,true)}
        <nav class="read-controls" aria-label="重温操作">
          <button data-act="read-revisit-first" ${at?'':'disabled'}>${ico('undo',19)} 从头看</button>
          <button data-act="read-revisit-prev" ${at?'':'disabled'}>${ico('back',18)} 上一句</button>
          <button data-act="read-revisit-auto" class="${c.auto?'on':''}" ${last?'disabled':''}>${ico(c.auto?'pause':'play',17)} ${c.auto?'暂停':'自动'}</button>
          <button data-act="read-revisit-size"><i aria-hidden="true">Aᴀ</i>${c.large?'标准字':'大字'}</button>
          ${frame.bg==='signal'&&!c.muted?`<button data-act="read-revisit-cue">${ico('music',18)} 重听</button>`:''}
        </nav>`;
    }
    leaveRevisit(c){
      c.signal=null;c.auto=false;
      const a=this.a;
      a.audio.mix(a.settings);a.audio.scene(c.music);
      document.documentElement.dataset.largeText=a.settings.largeText?'on':'off';
      if(c.focus!==null)queueMicrotask(()=>{
        const {i,part}=c.row;
        $('page').querySelector(`.log-line[data-k="${i}.${part}"][data-n="${c.focus}"]`)?.focus({preventScroll:true});
      });
    }
    revisitFrame(c,dt){
      playSignal(c,dt,this.a.audio);
      if(c.auto&&(c.age+=dt)>=c.duration)this.revisitAction('read-revisit-next');
    }
    revisitKey(e){
      const key=e.key.toLowerCase();
      if(key==='enter'&&e.target.matches('button'))return false;
      const action={a:'auto',m:'mute',l:'back',arrowleft:'prev',arrowright:'next',
        ' ':'next',enter:'next',home:'first',end:'last'}[key];
      if(!action)return false;
      e.preventDefault();
      if(!e.repeat)this.revisitAction('read-revisit-'+action);
      return true;
    }
    revisitAction(k){
      const a=this.a,c=a.pages.current;
      if(c?.type!=='revisit')return;
      const end=c.row.lines.length-1,at=c.index;
      switch(k){
        case 'read-revisit-back':a.pages.back();return;
        case 'read-revisit-next':
          if(at===end){a.pages.back();return;}
          c.index++;break;
        case 'read-revisit-prev':c.index=Math.max(0,at-1);c.auto=false;break;
        case 'read-revisit-first':c.index=0;c.auto=false;break;
        case 'read-revisit-last':c.index=end;c.auto=false;break;
        case 'read-revisit-auto':c.auto=!c.auto;break;
        case 'read-revisit-size':
          c.large=!c.large;
          document.documentElement.dataset.largeText=c.large?'on':'off';
          break;
        case 'read-revisit-mute':
          c.muted=!c.muted;
          a.audio.mix({muted:c.muted});
          if(!c.muted&&c.bg==='signal')soundCue(c,c.bg,a.audio);
          break;
        case 'read-revisit-cue':
          if(!c.muted&&c.bg==='signal')soundCue(c,c.bg,a.audio);
          return;
        default:return;
      }
      if(c.index!==at)a.audio.sfx('paper');
      c.age=0;
      this.drawRevisit(c);
    }
    // index belongs only to this viewer. The campaign cursor stays at the latest
    // line so rereading a decision can never reopen it or issue another reward.
    render(index=this.a.game.campaign.cursor){
      const a=this.a,g=a.game,c=g.campaign,scene=$('chronicle'),review=index<c.cursor;
      const script=C.lines(g),step=script[index],last=index===script.length-1;
      const frame=sceneFrame(c,g.round,c.scene,script,index,review),r=g.round;
      const {choice,text,ending,title,location}=frame;
      this.index=index;this.age=0;this.duration=frame.duration;this.isChoice=choice;
      if(review||choice)this.auto=false;
      $('stage').dataset.view='story';$('home').hidden=$('match').hidden=true;scene.hidden=false;
      a.hud.tools();a.hud.clearTip();
      if(!$('scene-art')){
        scene.innerHTML='<div id="scene-art"></div><div id="scene-actor"></div><div id="scene-script"></div>';
      }
      paint(this,frame,a.audio,$('scene-art'),$('scene-actor'));
      const unread=C.Margins?.status(a)?.unread;
      const items=choice?`<section class="decide" aria-labelledby="choice-prompt"><div class="prompt">
        <small>${step.key==='companion'?'归航同行':'折页抉择'}</small>
        <h2 id="choice-prompt">${esc(text)}</h2></div><div class="decide-list">${step.options.map((o,i)=>{
          const gift=C.items[o.reward],h=C.heroes[o.value];
          return `<button data-act="read-answer" data-n="${i}" aria-keyshortcuts="${i+1}"><kbd>${i+1}</kbd>
            ${h?face({avatar:o.value},55):''}<b>${esc(o.text)}</b>
            ${gift?`<span class="choice-gift"><i aria-hidden="true">${item(o.reward,43,false)}</i>
              <span>${gift.name}<small>${esc(gift.desc.replace(/。$/,''))}</small></span></span>`:''}${ico('next',19)}</button>`;
        }).join('')}</div><p class="choice-hint">${step.key==='companion'?'只能邀请一位好汉。归航后可在「我的战绩」重读这段尾声。':'选定后获得对应散件，后文也会随之改变。'}</p></section>`:'';
      const nextLabel=last?(ending?'卷终':c.scene==='intro'?'前往备战':r===12?'读尾声':'翻至下一回'):'下一句';
      const main=dialogue(frame,nextLabel,(index+1)/script.length,review);
      $('scene-script').innerHTML=`<header class="story-rail">
        ${iconBtn('home','back','存档并返回大厅')}<button class="cur-title" data-act="chapter" data-tip="plain:本章回目 · 点击已读回目可重读前文">
        <small>水浒卷　/　梁山夜渡${unread?`<b class="unread-slips" aria-label="渡口拾遗有 ${unread} 件未读">${unread}</b>`:''}</small><strong>${title}</strong></button>
        <span>${ico('flag',16)} ${esc(location)}</span></header>
        ${choice?items:main}
        <nav class="read-controls" aria-label="阅读操作">
          <button data-act="read-prev" data-tip="plain:回看本段上一句  ←" ${index?'':'disabled'}>${ico('back',18)} 上一句</button>
          <button data-act="read-log" data-tip="plain:回顾前文  L">${ico('book',18)} 回顾</button>
          ${review?`<button data-act="read-current" class="on">${ico('arrow',19)} 回到当前</button>`:
          `<button data-act="read-auto" class="${this.auto?'on':''}" data-tip="plain:自动翻页会停在抉择处  A" ${choice?'disabled':''}>${ico(this.auto?'pause':'play',17)} ${this.auto?'暂停':'自动'}</button>
          <button data-act="read-skip" data-tip="plain:跳至下一处选择或本段结尾" ${choice?'disabled':''}>${ico('skip',19)} 跳读</button>`}
          <button data-act="read-size" data-tip="plain:切换剧情字号"><i aria-hidden="true">Aᴀ</i><span>大字</span><span>标准字</span></button>
        </nav>`;
    }
    frame(dt){
      playSignal(this,dt,this.a.audio);
      if(this.isChoice||!this.auto)return;
      this.age+=dt;
      if(this.age>=this.duration)this.a.act('line');
    }
    key(k){
      if(!this.isChoice){
        if(k===' '||k==='enter'||k==='arrowright')this.action('read-next');
        if(k==='a')this.action('read-auto');
      }else if(/^[1-3]$/.test(k))this.action('read-answer',Number(k)-1);
      if(k==='arrowleft')this.action('read-prev');
      if(k==='l')this.action('read-log');
    }
    action(k,n,id){
      const a=this.a;
      if(k==='read-revisit'){this.openRevisit(n,id);return;}
      if(k.startsWith('read-revisit-')){this.revisitAction(k);return;}
      if(a.pages.current?.type==='revisit')return;
      if(!a.game?.campaign)return;
      if(k==='read-section'){
        if(!Number.isInteger(n)||n<1||n>a.game.round)return;
        a.pages.open('log');
        const log=$('page').querySelector('.chron-log');
        log.scrollTop=log.querySelector('[data-round="'+n+'"]').offsetTop;
        return;
      }
      if(k==='read-log'){a.pages.open('log');return;}
      if(a.game?.phase!=='story')return;
      if(k==='read-size'){a.setting('largeText');return;}
      if(k==='read-prev'&&this.index>0){this.render(this.index-1);return;}
      if(this.index<a.game.campaign.cursor){
        if(k==='read-current')this.render();
        if(k==='read-next')this.render(this.index+1);
        return;
      }
      if(k==='read-answer'&&this.isChoice)a.act('answer',n);
      if(k==='read-next'&&!this.isChoice)a.act('line');
      if(k==='read-skip'&&!this.isChoice){this.auto=false;a.act('skip');}
      if(k==='read-auto'&&!this.isChoice){this.auto=!this.auto;this.render();}
    }
  }
  C.Chronicle=Chronicle;
})(globalThis.Folio);
