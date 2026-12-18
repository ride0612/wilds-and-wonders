/* 归航手记 · retain one completed route per companion even after a match
 * falls out of the recent record list. Reading never issues a game action. */
(function(C){
  'use strict';
  const {esc,asset,ico,face}=C.V;
  const letters={
  "wolf": {
    "title": "第二锅水开前",
    "quote": "那时我还嫌她费事。",
    "body": [
      "林教头说起他娘子，妈就把案板往旁边挪了挪。我本来想劝他两句，又不知道能劝什么。等第二锅水开，葱白已经切了满满一小碟。",
      "我坐在自家饭桌边，忽然特别想我妈。她明明就站在我跟前。以后再接到她的电话，哪怕只够说两句，也别光催她挂。"
    ]
  },
  "oak": {
    "title": "下楼那几步",
    "quote": "俺肯背他，他若自家走得，便不背。",
    "body": [
      "在书店值晚班，我最怕临锁门有人喊「等一下」。那天车等了十分钟，我一边盼着司机快走，一边又怕他真走了。写到这儿，脸上还有点烫。",
      "师父扛起两筐书，杜叔才有手去扶栏杆。下回我又嫌杜叔走得慢，记得先上楼看看，他手里还拿着多少东西。"
    ]
  },
  "moon": {
    "title": "那五分钟",
    "quote": "昨天听着你喊，今天可算亲手接你下车了。",
    "body": [
      "我在担架上躺了五分钟，听着无线电里那个「我」喊了五分钟。好几次差点也跟着喊起来，想告诉方晴，那不是我。她要听见两个我，得多害怕。",
      "燕青帮她把两截竹子对齐，我才松开咬紧的牙。那天我特别想跟她背一对丑包。这句留给自己看，别让她知道。"
    ]
  }
};
  const companions=Object.keys(letters);
  const picks={patch:['board','coat'],voice:['stairs','echo'],tow:['boat','hemp']};
  function load(source){
    const kept={};
    for(const id of companions){
      const rec=source?.[id];
      if(!rec||!Number.isSafeInteger(rec.at)||!['female','male'].includes(rec.gender))continue;
      if(!Object.keys(picks).every(key=>picks[key].includes(rec.choices?.[key]))||rec.choices.companion!==id)continue;
      const {patch,voice,tow}=rec.choices;
      kept[id]={at:rec.at,gender:rec.gender,choices:{patch,voice,tow,companion:id}};
    }
    return kept;
  }
  function remember(app,at){
    const c=app.game?.campaign;
    if(!c||app.game.phase!=='end'||app.game.rank!==1)return;
    const id=c.choices.companion;
    const saved=load({[id]:{at,gender:c.gender,choices:c.choices}});
    Object.assign(app.profile.journal,saved);
  }
  // Both the printed log and the illustrated reader use the saved route,
  // even if the player has started a new run with a different protagonist.
  function route(app,id){
    const note=app.profile.journal[id];
    if(!note||!companions.includes(id))return null;
    return {round:12,phase:'end',campaign:{...note,cursor:0,scene:null}};
  }
  function bar(notes){
    const ids=Object.keys(notes);
    if(!ids.length)return '';
    const latest=ids.sort((a,b)=>notes[b].at-notes[a].at)[0];
    return `<button class="archive-badge" data-act="journal" data-k="${latest}">
      <img src="${asset('epilogue/'+latest+'.webp')}" alt=""><span>
      <strong>${ico('book',21)} 归航手记</strong><small>重读本章与已解锁的尾声</small></span>
      <div>${companions.map(k=>notes[k]?face({avatar:k},53):`<i>${ico('lock',18)}</i>`).join('')}</div>
      ${ico('next',20)}</button>`;
  }
  function marginLink(app,id,small=false){
    const status=C.Margins?.status(app,id);
    if(!status?.unlocked)return '';
    const badge=status.unread?`<b class="unread-slips" aria-label="${status.unread} 件未读">${status.unread}</b>`:'';
    return `<button class="slip-link${small?'':' alt'}" data-act="margins" ${id?'data-k="'+id+'"':''}>
      ${ico('quill',small?17:20)} 渡口拾遗 ${badge}${small?ico('next',14):''}</button>`;
  }
  function show(app,c){
    const notes=app.profile.journal,id=c.id,note=notes[id],letter=letters[id];
    if(!note||!letter)return '';
    const name=C.heroes[id].name,src=asset('epilogue/'+id+'.webp');
    if(c.type==='painting')return `<button class="full-art" data-act="dismiss" aria-label="返回手记"><img src="${src}" alt="${letter.title}"></button>`;
    if(c.type==='memories'){
      const page=c.index??12;
      const g=route(app,id);
      return `<div class="revisit">
        <nav>${[...C.story.chapters,{title:name+'同行'}].map((ch,j)=>
          `<button data-act="memory" data-n="${j}" aria-pressed="${j===page}"><b>${j===12?'终':String(j+1).padStart(2,'0')}</b>${ch.title}</button>`).join('')}</nav>
        <section>${app.story.panel('log',g,page)}</section>
      </div>`;
    }
    const tabs=companions.map(k=>{
      const available=!!notes[k],active=id===k;
      return `<button data-act="journal" data-k="${k}" aria-pressed="${active}" ${available?'':'disabled'}>
        ${available?face({avatar:k},42):ico('lock',20)}${available?C.heroes[k].name+'同行':'待归航'}</button>`;
    }).join('');
    return `<div class="journal-card">
      <div><button class="postcard" data-act="painting" data-k="${id}" aria-label="查看原画">
        <img src="${src}" alt="${name}的归航留影"><span>${ico('full',18)} 展开</span>
        <b>「${esc(letter.quote)}」</b></button></div>
      <article><small>临江市　/　折页计划　·　归航留记</small>
        <h3>${esc(letter.title)}</h3>${letter.body.map(p=>`<p>${esc(p)}</p>`).join('')}
        <div class="ink-mark">${name}同行</div></article></div>
      <div class="journal-bottom"><nav>${tabs}</nav>
        ${marginLink(app,id)}
        <button class="ornate" data-act="memories" data-k="${id}">${ico('book',20)} 重读这一程</button></div>`;
  }
  C.Journal={load,remember,bar,show,marginLink,route};
})(globalThis.Folio);
