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
        const rows=readSoFar(g).filter(({part,i})=>section===null||(part==='ending'?12:i-1)===section);
        return `<div class="chron-log retain-scroll" tabindex="0" aria-label="已读剧情">${rows.map(({part,i,lines})=>
          `${part!=='outro'?`<h3 data-round="${part==='ending'?'end':i}">${part==='ending'?'尾声':'第'+cn[i]+'回　'+C.story.chapters[i-1].title}</h3>`:''}
          ${lines.map(l=>{
            if(!Array.isArray(l)){
              const o=answer(l,g);
              return `<p class="log-choice"><b>抉择</b><span>${esc(l.prompt)}　${o?esc(o.text):'尚未选择'}</span></p>`;
            }
            return `<p class="${l[0]==='n'?'narration':''}"><b>${name(l[0])}</b><span>${esc(l[1])}</span></p>`;
          }).join('')}`).join('')}</div>`;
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
    // index belongs only to this viewer. The campaign cursor stays at the latest
    // line so rereading a decision can never reopen it or issue another reward.
    render(index=this.a.game.campaign.cursor){
      const a=this.a,g=a.game,c=g.campaign,r=g.round,ch=C.story.chapters[r-1];
      const script=C.lines(g),step=script[index],last=index===script.length-1;
      const bg=landscape(ch.bg,script,index),scene=$('chronicle'),review=index<c.cursor;
      const choice=!!step.options&&!review,picked=step.options&&review?answer(step,g):null;
      const speaker=step.options?'n':step[0],text=picked?step.prompt+'　'+picked.text:choice?step.prompt:step[1];
      const ending=c.scene==='ending';
      const cameo=ending&&keepsakes[c.choices.companion]?.includes(index);
      const person=cameo?'n':speaker==='me'?c.gender:speaker;
      const panel=cameo?asset('epilogue/'+c.choices.companion+'.webp'):path(bg);
      this.index=index;this.age=0;this.duration=1.65+[...text].length*.144;this.isChoice=choice;
      if(review||choice)this.auto=false;
      $('stage').dataset.view='story';$('home').hidden=$('match').hidden=true;scene.hidden=false;
      a.hud.tools();a.hud.clearTip();
      if(!$('scene-art')){
        scene.innerHTML='<div id="scene-art"></div><div id="scene-actor"></div><div id="scene-script"></div>';
      }
      if(panel!==this.lastBG){
        this.lastBG=panel;
        const src=`url("${panel}")`;document.documentElement.style.setProperty('--background',src);
        $('scene-art').innerHTML=`<div class="scene-wash" style="background-image:${src.replaceAll('"',"'")}"></div>${motes(bg)}<div class="scene-shade"></div>`;
        a.audio.sfx(amb[bg]||'paper');
        this.signal=bg==='signal'?{wait:1.12,remaining:2}:null;
      }
      if(this.person!==person){
        this.person=person;
        const hero=C.heroes[person];
        const src=hero?asset('speakers/'+person+'.webp'):path(person);
        $('scene-actor').innerHTML=person==='n'?'':`<img alt="" class="talker ${hero?'ancient':'modern'}" src="${src}">`;
        const img=$('scene-actor').querySelector('img');
        if(img&&hero)img.addEventListener('error',()=>{img.className='talker cameo';img.src=heroSrc(person);},{once:true});
      }
      const title=ending?'尾声　·　'+name(c.choices.companion)+'同行':'第'+cn[r]+'回　'+ch.title;
      const unread=C.Margins?.status(a)?.unread;
      const location=cameo&&c.choices.companion==='moon'?'临江市 · 研究所车场':bg===ch.bg?ch.location:locations[bg];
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
      const main=`<button class="line-panel ${person==='n'?'narrative':''}" data-act="read-next" aria-label="${nextLabel}" aria-describedby="speech">
          <div class="read-text"><div class="line-name">${ico('quill',20)}
          ${speaker==='n'?`<b>${picked?'我的抉择':esc(location)}</b>`:`<b>${name(speaker)}</b> <span>${C.heroes[speaker]?.title||({me:'旧书店店员',lan:'折页计划',qing:'通信组'}[speaker])||''}</span>`}</div>
          <p id="speech" aria-live="polite">${esc(text)}</p></div>
          <span class="line-more">${review?'<em>回看中</em>':''}${nextLabel} ${ico('next',20)}</span>
          <i class="line-progress" style="width:${(index+1)/script.length*100}%"></i></button>`;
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
      // The first two calls are complete. Do not queue the later knocks
      // if the reader has turned the page or left the story.
      if(this.signal&&(this.signal.wait-=dt)<=0){
        this.signal.wait=1.12;
        this.a.audio.sfx(--this.signal.remaining?'bamboo':'bamboo-cut');
        if(!this.signal.remaining)this.signal=null;
      }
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
    action(k,n){
      const a=this.a;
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
