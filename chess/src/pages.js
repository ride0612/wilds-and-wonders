/* Independent dialogs leave the saved game and deterministic battle untouched. */
(function(C){
  'use strict';
  const {$,esc,ico,asset,picture,item,cost,stars,iconBtn,colors,diffNames,plate,seal,face,
    money,buildRoster,rankOrder,traitCard,itemCard,statCard,prestige,statTypes}=C.V;
  const titles={settings:'设置',guide:'玩法指南',new:'选择行程',codex:'好汉图鉴',records:'我的战绩',perks:'阵中奇策',
    journal:'归航手记',memories:'重读 · 梁山夜渡',painting:'归航留影',margins:'渡口拾遗',revisit:'重温画面',
    traits:'阵容羁绊',recipes:'装备合成',unit:'好汉详情',player:'阵容一览',rounds:'对局进程',result:'战报',end:'终局',
    room:'好友同局',leave:'离开好友房',conflict:'另一窗口已更新存档',log:'前文回顾',turns:'造型三视图',model:'实机棋子',compare:'造型对照',chapter:'本章回目'};
  const tabs={codex:'好汉',traits:'羁绊',recipes:'装备',perks:'强化'};
  const types={story:'梁山夜渡',solo:'八人会武',room:'好友同局'};
  const diffs={
    solo:{easy:'对手的运营节奏较慢，适合初次上阵。',normal:'对手会攒利息、合成装备并根据阵容调整站位。',hard:'对手更擅长抢牌、搭配装备和追求三星。'},
    story:{easy:'敌人较弱，适合专心读完这场夜渡。',normal:'兼顾招募和布阵，逐步破解十二道难关。',hard:'敌人更强，需要仔细分配金币与装备。'}
  };
  const action=(k,txt,cls='alt',more='')=>`<button class="${cls}" data-act="${k}" ${more}>${txt}</button>`;
  function slider(k,v,name){
    return `<label class="slider"><b>${name}</b><input type="range" data-volume="${k}" min="0" max="100" value="${Math.round(v*100)}"><span>${Math.round(v*100)}%</span></label>`;
  }
  class Pages{
    constructor(a){
      this.a=a;this.current=null;this.stack=[];this.collapsed=false;
      this.gallery=new C.Gallery(a);
    }
    close(){
      if(this.current?.type==='revisit')this.a.story.leaveRevisit(this.current);
      // Leave the live story cursor, auto timer and board selection as they
      // were. Only the little counter under the modal can have changed.
      if(this.a.game?.campaign){
        const remaining=C.Margins.status(this.a).unread;
        for(const badge of document.querySelectorAll('.story-rail .unread-slips,.mission .unread-slips')){
          if(!remaining){badge.remove();continue;}
          badge.textContent=remaining;
          badge.setAttribute('aria-label','渡口拾遗有 '+remaining+' 件未读');
        }
      }
      this.gallery.stop();this.current=null;this.stack=[];this.a.hud.clearTip();
      $('overlay').hidden=true;$('page').replaceChildren();
      $('match').inert=$('home').inert=$('tools').inert=$('chronicle').inert=false;
    }
    back(){
      const cur=this.current;if(!cur)return;
      if(cur.type==='revisit'&&this.stack.length)this.a.story.leaveRevisit(cur);
      if(['room','leave'].includes(cur.type)&&this.a.room.dismiss(cur.type))return;
      if(this.stack.length){this.current=this.stack.pop();this.repaint();return;}
      if(['end','result'].includes(cur.type))return;
      this.close();
    }
    open(type,data={},replace=false){
      if(!Object.hasOwn(titles,type))return;
      if(!this.current){this.a.input?.cancelDrag();this.a.audio.sfx('open');}
      else if(!replace)this.stack.push(this.current);
      this.current={type,...data};this.repaint();
    }
    repaint(){
      const c=this.current;if(!c)return;
      const a=this.a,type=c.type,page=$('page'),panel=$('overlay');
      const prev=page.querySelector('.retain-scroll')?.scrollTop||0;
      this.gallery.stop();a.hud.clearTip();
      let title=titles[type],body='',cls='',head='';
      const locked=['result','end'].includes(type),read=type==='log'||type==='chapter';
      if(Object.hasOwn(tabs,type)){
        cls='codex-panel';
        head=`<nav class="book-tabs">${Object.entries(tabs).map(([k,s])=>action('book-tab',s,k===type?'on':'',`data-k="${k}"`)).join('')}</nav>`;
      }
      if(type==='new'){
        title=c.mode==='story'?'第一章　梁山夜渡':'八人会武';body=this.newGame(c);
      }else if(type==='conflict')body=this.conflict(c);
      else if(type==='guide')body=this.guide();
      else if(type==='settings')body=this.settings();
      else if(type==='codex')body=this.gallery.index(c);
      else if(['model','turns','compare'].includes(type)){
        body=this.gallery.preview(c);cls='exhibit';title=C.heroes[c.id].title+' · '+C.heroes[c.id].name;
      }else if(type==='traits')body=this.traits(c);
      else if(type==='recipes')body=this.recipes(c);
      else if(type==='perks')body=this.perks();
      else if(type==='records')body=this.records();
      else if(type==='margins')body=C.Margins.show(a,c);
      else if(type==='revisit')body=a.story.revisit(c);
      else if(['journal','memories','painting'].includes(type))body=C.Journal.show(a,c);
      else if(type==='unit')body=this.unit(c);
      else if(type==='player')body=this.player(c.id);
      else if(type==='rounds')body=this.rounds();
      else if(type==='result'||type==='end'){body=type==='result'?this.report():this.outcome();cls='report-panel';}
      else if(type==='room'||type==='leave')body=a.room.panel(type);
      else if(read)body=a.story.panel(type);
      const back=this.stack.length>0;
      page.className='box '+cls+' view-'+type;
      page.setAttribute('aria-label',title);
      page.innerHTML=`${locked?'':`<header class="page-top"><h2>${ico('spark',18)} ${title}</h2>${head}${iconBtn('dismiss',back?'back':'close',back?'返回':'关闭',22)}</header>`}
        <div class="page-body">${body}</div>`;
      $('match').inert=$('home').inert=$('tools').inert=$('chronicle').inert=true;
      panel.hidden=false;page.focus({preventScroll:true});
      page.querySelector('.page-body').scrollTop=0;
      const sc=page.querySelector('.retain-scroll');if(sc)sc.scrollTop=type==='log'?sc.scrollHeight:type==='memories'?0:prev;
      if(sc&&c.returnTop!=null){sc.scrollTop=c.returnTop;delete c.returnTop;}
      if(type==='model')this.gallery.mount(c);
      if(type==='room')page.querySelector('input:enabled')?.focus();
    }
    frame(now,dt){
      if(this.current?.type==='model')this.gallery.frame(now*.001,dt);
      if(this.current?.type==='revisit')this.a.story.revisitFrame(this.current,dt);
    }
    cycle(step){
      if(this.current?.type==='memories'){
        this.current.index=((this.current.index??12)+step+13)%13;this.repaint();return;
      }
      if(!['codex','turns','model','compare'].includes(this.current?.type))return;
      this.gallery.cycle(this.current,step);this.repaint();
    }
    action(k,n,id,b){
      const c=this.current,a=this.a;
      if(k==='showChoices'){this.toggleChoices();return;}
      if(k==='readHero'){this.open('codex',{id});return;}
      if(k==='dismiss'){this.back();return;}
      if(!c)return;
      const set=()=>{this.repaint();};
      switch(k){
        case 'journal':case 'painting':case 'memories':
          if(Object.hasOwn(a.profile.journal,id))this.open(k,{id},k==='journal'&&c.type===k);
          break;
        case 'memory':if(c.type==='memories'){c.index=n;set();}break;
        case 'gender':c.gender=id;set();break;
        case 'difficulty':c.diff=id;set();break;
        case 'go':a.start(c.mode,c.gender,c.diff);break;
        case 'again':this.open('new',{mode:a.mode,gender:a.game.campaign?.gender,diff:a.game.difficulty});break;
        case 'book-tab':this.open(id,{},true);break;
        case 'codex-hero':c.id=id;c.star=1;set();break;
        case 'quality-star':c.star=n;set();break;
        case 'role':c.filter=id;set();break;
        case 'trait-select':case 'item-select':c.id=id;set();break;
        case 'watch-art':this.open(id,{id:c.id,filter:c.filter,angle:c.angle||0},['turns','model','compare'].includes(c.type));break;
        case 'compare-view':c.angle=n;this.repaint();break;
        case 'model-motion':this.gallery.motion(id);break;
        case 'model-spin':this.gallery.orient(id);break;
        case 'model-focus':this.gallery.focus(id);break;
        case 'model-scene':this.gallery.scenery(id);break;
        case 'cycle':this.cycle(n);break;
        case 'tab-hero':this.open('codex',{id});break;
        case 'hero-slot':this.open('unit',{unit:a.p.board.concat(a.p.bench).find(u=>u?.uid===id),side:0});break;
        case 'sell-unit':this.close();a.act('sell',n);break;
        case 'make-item':{
          const p=a.p,parts=C.items[id].parts,i=p.bag.indexOf(parts[0]),j=p.bag.findIndex((z,q)=>q!==i&&z===parts[1]);
          if(i<0||j<0){a.fail('背包内的散件不足');return;}
          this.close();a.act('combine',i,j);break;
        }
        case 'show-player':this.open('player',{id:n});break;
        case 'spy':this.close();a.scout(n);break;
        case 'report-side':c.side=n;set();break;
        case 'report-stat':c.stat=id;set();break;
        case 'report-strike':{
          const kills=C.BattleStrip.defeats(a.board.tape);
          if(!kills[n])break;
          c.strike=n;
          const card=$('strikeCard');
          if(card){
            const keyboard=b?.matches(':focus-visible');
            card.outerHTML=this.strike(kills,n);
            if(keyboard)$('strikeCard').querySelector('[data-dir="'+b.dataset.dir+'"]')?.focus({preventScroll:true});
          }
          break;
        }
        case 'chapter':this.open('chapter');break;
        case 'to-home':this.close();a.home();break;
      }
    }
    checkpoint(g){
      const phases={story:'剧情',prepare:'备战',augment:'奇策',draft:'选将',combat:'交战',result:'战报'};
      const sub=g.campaign?.scene;
      const scene={intro:'战前',outro:'战后',ending:'尾声'}[sub];
      const where=g.phase==='story'?(scene||'剧情')+' 第 '+(g.campaign.cursor+1)+' 句':phases[g.phase];
      return '第 '+g.round+' 回 · '+where+' · '+g.players[0].gold+' 金';
    }
    conflict(c){
      const other=c.newer?this.checkpoint(c.newer):c.raw==null?'没有进行中的对局':'存档无法读取';
      return `<div class="slot-compare">
        <p>《${types[c.mode]}》的本机进度已经变化。${this.a.progress.unsaved.has(c.mode)?'当前进度只保留在此窗口，请核对后选择。':'本次操作尚未执行。'}</p>
        <div><b>本机存档</b><span>${esc(other)}</span></div>
        <div><b>当前窗口</b><span>${esc(this.checkpoint(this.a.game))}</span></div>
        <p>回大厅可查看本机存档。选择覆盖将用当前窗口的进度替换它。</p>
        <div class="page-end">${action('slot-keep','用当前进度覆盖')+action('slot-lobby','保留本机存档，回大厅','ornate')}</div></div>`;
    }
    newGame(c){
      const a=this.a,story=c.mode==='story',old=a.slots[c.mode],replace=old||a.corrupt.includes(c.mode);
      const backup=a.progress.backup[c.mode];
      c.diff=c.diff||a.settings.difficulty;c.gender=c.gender||'female';
      return `<div class="new-game">
        ${story?`<p class="intro-copy">临江市的旧书店还差最后一道锁。门外的人喊着你的小名，门里却站着另一个他。</p>
          <div class="leads">${[['female','女主角'],['male','男主角']].map(([k,v])=>`<button class="lead ${c.gender===k?'chosen':''}" data-act="gender" data-k="${k}" aria-pressed="${c.gender===k}">
            <img src="${asset('story/'+k+'.webp')}" alt=""><b>${v}</b>${c.gender===k?ico('check',22):''}</button>`).join('')}</div>`:
          `<div class="lobby-hero" style="background-image:linear-gradient(90deg,#051828e8 5%,#091a2888 44%,transparent 70%),url('${asset('court.webp')}')"><div><b>八座一局，胜者留名</b>
          <p>与七位电脑棋手同场争夺梁山好汉。<br>攒钱、升星、布阵，做最后的赢家。</p></div></div>`}
        <div class="choose-diff">${Object.entries(diffNames).map(([k,v])=>action('difficulty',v,k===c.diff?'active':'',`data-k="${k}" aria-pressed="${k===c.diff}"`)).join('')}</div>
        <p class="subtext">${diffs[c.mode][c.diff]}</p>
        <div class="notice ${replace?'warning':''}">${ico(replace?'refresh':'save',18)}
        ${backup?'原存档无法读取。备份在'+esc(this.checkpoint(backup))+'，恢复或重开将覆盖原档。':
          replace?(old?'':'原存档无法读取。')+'重新开始将覆盖'+types[c.mode]+'的进度。':'进度自动保存在本机。剧情和会武各有一份存档。'}</div>
        <div class="page-end">${action('go',ico(story?'book':'pvp',24)+(replace?'确认重新开始':story?'翻开第一页':'进入棋盘'),backup?'alt':'ornate')}
          ${backup?action('slot-recover',ico('undo',22)+' 恢复备份','ornate',`data-k="${c.mode}"`):''}</div></div>`;
    }
    settings(){
      const a=this.a,s=a.settings,net=a.game?.net;
      const row=(label,k,values,disabled=false)=>`<div class="setting-row"><b>${label}</b><div>${values.map(([v,t])=>action('key',t,s[k]===v?'active':'',`data-k="${k}" data-v="${v}" aria-pressed="${s[k]===v}" ${disabled?'disabled':''}`)).join('')}</div></div>`;
      const check=(k,label,disabled=false)=>`<button data-act="key" data-k="${k}" aria-pressed="${s[k]}" class="toggle ${s[k]?'active':''}" ${disabled?'disabled':''}>${ico(s[k]?'check':'minus',18)} ${label}</button>`;
      return `<div class="settings-list">
        ${slider('music',s.music,'音乐')+slider('effects',s.effects,'音效')}
        ${row('画面品质','quality',[['high','精细 3D'],['normal','标准 3D'],['lite','轻量 2D']])}
        ${row('棋盘景色','arena',[['auto','随局'],['court','枫庭'],['dawn','破晓'],['night','月夜'],['snow','风雪'],['fire','火船']])}
        ${row('战斗速度','speed',[[1,'1×'],[1.5,'1.5×'],[2,'2×'],[3,'3×']])}
        ${row('备战时限','seconds',[[30,'30 秒'],[60,'60 秒'],[90,'90 秒']],!!net||!s.timed)}
        <div class="setting-checks">
          ${check('timed','备战倒计时',!!net)}${check('muted','全部静音') + check('motion','环境动态') + check('guidance','新手提示')+
            check('grid','常显格线')+check('numbers','战斗数字')+check('items','显示装备')+check('largeText','剧情大字')}
        </div>
        <p class="note">${net?'好友房按房主设置计时，打开菜单时对局继续。':'关闭备战倒计时后，可自由安排布阵时间。'} 无法使用 WebGL 时自动切换至轻量棋子。</p>
        <div class="page-end">${a.inMatch?action('to-home',ico('home',20)+(net?'离开房间':'存档并回大厅')):''}
          ${action('dismiss','完成','ornate')}</div></div>`;
    }
    guide(){
      const p=[
        ['book','梁山夜渡','十二场战斗共用一支队伍。每三回遇到首领。若未取胜，可保留队伍重试，本关敌人会逐步削弱。剧情抉择影响后文，跳读会停在下个选择处。'],
        ['coin','招募与升星','点击商店购买。三个相同星级的同名好汉自动升一星，最高三星。备战席有九格，满席时仍可买能立即合成的牌。'],
        ['people','布阵与羁绊','下半场是你的阵地。把铁壁放前排，神射放后排。拖动或依次点击两个格子换位。上阵不同好汉激活同一羁绊，选中好汉能看射程。'],
        ['bag','装备与撤销','散件可以拖到好汉身上或另一件散件上。拖到商店出售好汉会返还装备。单人备战按 Z 可撤销 20 步。刷新、开战或离开对局会清空记录。'],
        ['xp','金币与人口','等级决定上场人数。保留每 10 金币多收 1 金利息，上限 5 金。锁定后商店保留到下轮。可在图鉴中标记想要的好汉。'],
        ['pvp','八人会武','共用有限牌池，生命归零即淘汰。败方扣除生命，第 22 回合起输掉即出局。强化三选一，每项可换一次。聚义选将时，生命较低的棋手先选。']
      ];
      return `<div class="guide-cards">${p.map(([icon,t,copy])=>`<article><h3>${ico(icon,22)} ${t}</h3><p>${copy}</p></article>`).join('')}</div><div class="key-map">
        ${[['1 – 5','招募'],['D','刷新'],['F','买经验'],['L','锁店'],['Q','自动补位'],['E','出售'],['空格','开战或暂停'],['T','切换速度'],['S','跳至战报'],['Tab','图鉴'],['M','静音'],['Esc','取消或设置'],['Z','撤销一步'],['← →','回放前后 1 秒'],['F11','全屏']].map(([k,v])=>`<span><kbd>${k}</kbd> ${v}</span>`).join('')}</div>`;
    }
    records(){
      const list=this.a.profile.history;
      const other=list.filter(r=>r.mode!=='story');
      const notes=this.a.profile.journal,endings=Object.keys(notes);
      return `<div class="record-summary"><b>${ico('trophy',21)} 会武夺魁　${other.filter(r=>r.rank===1).length}</b><b>${ico('quill',21)} 梁山同行　${endings.length}/3</b><span>最近 30 场</span></div>
      ${C.Journal.bar(notes)}
      <div class="record-list retain-scroll">${list.map(r=>`<article><div class="standing ${r.rank===1?'champion':''}">${r.mode==='story'?'通关':prestige(r.rank)}</div>
        <div><b>${types[r.mode]}　${diffNames[r.difficulty]}</b><p>${r.companion?C.heroes[r.companion].name+'同行':r.wins+' 胜 '+r.losses+' 负'}　·　${r.round} 回</p></div>
        ${buildRoster(r)}<time>${new Date(r.at).toLocaleDateString('zh-CN')}</time></article>`).join('')||
        `<div class="nothing">${ico('medal',63)}<h3>尚无战绩</h3><p>完成第一场会武或通关《梁山夜渡》后，队伍会记在这里。</p></div>`}</div>`;
    }


    traits(c){
      const a=this.a,own=a.p?C.bonds(a.p.board):[],ids=Object.keys(C.traits);
      const id=c.id=c.id||own[0]?.id||ids[0],tr=C.traits[id];
      const entries=ids.map(k=>{
        const row=own.find(b=>b.id===k),n=row?.count||0;
        const q=C.traits[k];
        return action('trait-select',`${ico(k,32)} <span><b>${q.name}</b><small>${q.tiers.join(' / ')}</small></span>${a.p?`<strong>${n}</strong>`:''}`,
          'trait-page-tile '+(id===k?'active':'')+(row?.tier?' formed':''),`data-k="${k}"`);
      });
      return `<div class="folio-split"><div class="formation-groups"><h3>阵营</h3><div>${entries.slice(0,6).join('')}</div>
        <h3>职能</h3><div>${entries.slice(6).join('')}</div><p class="note">每位好汉分别归入一种阵营和一种职能。阵营是本作依据人物经历编排的组合。</p></div>
        <section class="detail trait-info">${traitCard(id,a.p)}
          <div class="trait-links">${tr.members.map(k=>action('tab-hero',C.heroes[k].title+' · '+C.heroes[k].name+ico('next',15),'',`data-k="${k}"`)).join('')}</div></section></div>`;
    }
    recipes(c){
      const a=this.a,p=a.p,sel=c.id=c.id||p?.bag[0]||'ink',it=C.items[sel];
      const owns=k=>{
        if(!p)return false;
        const parts=C.items[k].parts;
        const l=parts.length?p.bag.indexOf(parts[0]):-1;
        return parts.length?l>=0&&p.bag.some((v,i)=>i!==l&&v===parts[1]):p.bag.includes(k);
      };
      const cell=k=>action('item-select',item(k,55,false)+(owns(k)?ico('check',18):''),'craft-cell '+(k===sel?'selected':''),`data-k="${k}" data-tip="item:${k}" aria-label="${C.items[k].name}"`);
      return `<div class="folio-split"><div class="craft-left"><h3>两件散件合成一件成装</h3><div class="forge-grid"><span>${ico('plus',30)}</span>
        ${C.parts.map(cell).join('')}${C.parts.map(k=>cell(k)+C.parts.map(t=>cell(C.combine(k,t))).join('')).join('')}</div>
        <p class="note">对照首行和首列找配方。${p?'带勾的散件已在背包中，带勾的成装可以立即合成。':'点击图标查看物品效果。'}</p></div>
        <div class="detail recipe-info">${itemCard(sel,p)}
          ${it.parts.length?`<div class="combine-row">${it.parts.map(cell).join(ico('plus',19))}${ico('arrow',25)}${item(sel,62)}</div>
          ${p&&a.canPlan?action('make-item',owns(sel)?'在背包合成':'背包散件不足','ornate',`data-k="${sel}" ${owns(sel)?'':'disabled'}`):''}`:''}
          <p class="note">拖到好汉身上的第二件散件会自动合成。出售好汉可收回成装，不能拆回散件。</p></div></div>`;
    }
    perks(){
      const p=this.a.p,owned=id=>p?.augments.includes(id)||false;
      return `<div class="perk-list retain-scroll">${Object.values(C.augments).sort((x,y)=>+owned(y.id)-+owned(x.id)).map(v=>
        `<article style="--color:${v.color}"><div>${ico(v.id,34)}</div><section><h3>${v.name} ${owned(v.id)?'<small>已获得</small>':''}</h3>
        <p>${v.desc}</p></section></article>`).join('')}</div>`;
    }
    unit(c){
      const a=this.a,u=c.unit;if(!u)return '';
      const p=c.side?a.foe:a.p,h=C.heroes[u.id],sale=!c.side&&a.canPlan&&C.unitAt(a.p,c.slot)===u;
      return `<div class="unit-page"><div><div class="hero-frame">${picture(u.id)}<b>${h.title} · ${h.name}</b></div><p>${C.annals[u.id].intro}</p></div>
        <div class="detail">${statCard(u,p,c.live?u:null)}</div>
        </div><div class="page-end">${sale?action('sell-unit',ico('coin',19)+' 出售　'+C.price(u)+' 金币','alt warning',`data-n="${c.slot}"`):''}
        ${action('tab-hero','查阅图鉴','ornate',`data-k="${u.id}"`)}</div>`;
    }
    player(id){
      const a=this.a,g=a.game,p=id==='pve'?g.pve:g.players[id];
      if(!p)return '<p>对手已离场</p>';
      const pv=id==='pve',me=id===0;
      const bonds=C.bonds(p.board).filter(v=>v.tier);
      return `<div class="player-heading">${face(p,74)}<div><h2>${esc(p.name)} <small>${pv?(g.campaign&&g.round===4?'梁山切磋':'寂蚀伪身'):p.rank?prestige(p.rank):p.level+' 级'}</small></h2>
        <p>${pv?g.campaign?esc(C.story.chapters[g.round-1].objective):'击败它们可多得一件装备散件。':p.wins+' 胜 '+p.losses+' 负　'+ico('health',17)+' '+p.hp+'　'+money(p.gold,true)}</p></div></div>
        <div class="scout-bonds">${bonds.map(b=>`<span data-tip="trait:${b.id}:${id}">${ico(b.id)} ${b.count} ${C.traitNames[b.id]}</span>`).join('')||'暂无激活羁绊'}</div>
        <div class="scout-units">${p.board.map((u,slot)=>!u?'':`<button data-act="tab-hero" data-k="${u.id}" data-tip="roster:${id}:${slot}">${picture(u.id)}
        <div><span>${u.boss?'首领 · ':''}${C.heroes[u.id].name} ${stars(u.star,14)}</span>
        <div>${u.items.map(k=>me?item(k,23):`<span data-tip="item:${k}:opponent">${item(k,23,false)}</span>`).join('')}</div></div></button>`).join('')}</div>
        ${p.augments.length?`<div class="scout-bonds">${p.augments.map(k=>`<span data-tip="augment:${k}">${ico(k)} ${C.augments[k].name}</span>`).join('')}</div>`:''}
        <div class="page-end">${!pv&&!me&&g.phase==='prepare'&&!g.net?.waiting?action('spy',a.scoutId===id?'返回我的棋盘':'侦察站位','ornate',`data-n="${id}"`):action('dismiss','返回','ornate')}</div>`;
    }
    rounds(){
      const a=this.a,g=a.game;
      if(g.campaign)return a.story.panel('chapter');
      return `<div class="round-log retain-scroll">${Array.from({length:25},(_,i)=>{
        const r=i+1,inf=a.round(r),v=g.history[i];
        return `<div class="round-entry ${r===g.round?'now':''}"><b>${inf.label}</b><span>${ico(inf.type)} ${inf.name}</span>
         <span>${v?esc(v.opponent):r===g.round?esc(a.foe.name):''}</span>
         ${v?`<b class="${v.win?'win':'lose'}">${v.win?'胜':v.draw?'平':'负'}</b><span>${ico('health',17)} ${v.hp}</span><span>${money(v.income,true)}</span>`:r===g.round?'<b>本轮</b>':''}</div>`;
      }).join('')}</div><p class="note">第 22 回合起落败即淘汰。最后一名存活的棋手获胜。</p>`;
    }
    hideChoices(){this.collapsed=false;$('choices').hidden=true;$('choices').replaceChildren();}
    toggleChoices(){
      this.collapsed=!this.collapsed;this.choices();
    }
    choices(){
      const a=this.a,g=a.game,p=a.p,box=$('choices'),aug=g.phase==='augment',wait=g.net?.waiting;
      box.hidden=false;box.classList.toggle('collapsed',this.collapsed);
      const clock=g.net?'<b class="net-clock"></b>':'';
      if(this.collapsed){box.innerHTML=action('showChoices',ico('back',18)+' 返回'+(aug?'强化':'聚义')+clock,'ornate');return;}
      const title=aug?'择一奇策':'聚义选将';
      const lead=wait?esc(g.net.note||'等待其他棋手选择'):aug?'获得一项强化。每个位置有一次免费更换机会。':
        g.campaign?'选一名好汉和随身装备，一同带入后续战斗。':'选择一名好汉和一件装备。生命较低的棋手先选。';
      const choices=!aug?g.choices.map((q,i)=>{
        const h=C.heroes[q.id],owned=C.owned(p,q.id),fits=C.canFit(p,q.id);
        return `<button class="draft-pick" style="--tier:${colors[h.cost]}" data-act="pick" data-n="${i}" ${wait?'disabled':''}>
          <div class="draft-img">${picture(q.id)}${money(h.cost,true)}${owned?`<em>${owned%3===2?'可升星':'已有 '+owned}</em>`:''}</div>
          <div class="draft-data" data-tip="hero:${q.id}"><b>${h.name}</b>${plate(h,false)}</div>
          <div class="draft-item" data-tip="item:${q.item}">${item(q.item,39,false)}<span>${C.items[q.item].name}</span></div>
          ${fits?'':`<div class="refund">好汉折为 ${h.cost} 金</div>`}</button>`;
      }).join(''):g.choices.map((id,i)=>{
        const v=C.augments[id],used=g.rerolled[i];
        return `<article class="augment-card" style="--accent:${v.color}">
          <button data-act="pick" data-n="${i}" class="aug-pick" ${wait?'disabled':''}>
            <div class="aug-mark">${ico(id,68)}</div>
            <h3>${v.name}</h3><p>${v.desc}</p><span>选取此策 ${ico('next',16)}</span>
          </button>
          <button data-act="reroll" data-n="${i}" class="aug-replace" ${wait||used?'disabled':''}>${ico(used?'check':'roll',20)} ${used?'已更换':'免费更换'}</button>
        </article>`;
      }).join('');
      box.innerHTML=`<div class="choose-stack"><div class="choice-title"><h2>${ico(aug?'augment':'draft',32)} ${title}</h2>
        <p>${lead} ${clock}</p></div>
        <div class="pick-grid ${aug?'augment-grid':'draft-grid'}" style="--cols:${Math.min(5,g.choices.length)}">${choices}</div>
        <div class="choice-footer">${action('showChoices',ico('scout')+' 查看棋盘')}
        ${action('codex',ico('book')+' 查阅图鉴')}</div></div>`;
    }
    result(tab){this.open('result',tab||{side:0,stat:'damage'});}
    end(){this.open('end');}
    strike(kills,n=0){
      if(!kills.length)return '';
      const m=kills[n]||kills[0],i=m.index,len=kills.length;
      const face=(id,side)=>`<span class="strike-face side-${side}">${picture(id)}<span>
        <small>${side?'敌方':'我方'}</small><b>${C.heroes[id].name}</b></span></span>`;
      const step=d=>len<2?'':action('report-strike',ico(d<0?'back':'next',20),'strike-arrow',
        `data-n="${(i+d+len)%len}" data-dir="${d}" aria-label="${d<0?'上':'下'}一次击败"`);
      const details=m.amount?`${m.crit?'暴击 ':''}${m.amount} 伤害${m.blocked?'（含护盾 '+m.blocked+'）':''}`:'';
      return `<div id="strikeCard">
        <div class="strike-switch">${step(-1)}<span><b>${i===0?'首次击败':i===len-1?'最后一击':'击败时刻'}</b><small>${i+1} / ${len}</small></span>${step(1)}</div>
        <div class="strike-detail" aria-live="polite">
          ${face(m.heroId,m.side)}
          <span class="strike-blow"><b>${m.via||'命中'} ${ico('arrow',18)}</b><small>${details}</small></span>
          ${face(m.targetId,1-m.side)}
        </div>
        ${action('strike-watch',ico('play',19)+'<span>半速回看<small>命中于 '+m.t.toFixed(2)+' 秒</small></span>','strike-watch',
          `data-n="${i}" aria-label="半速回看 ${m.t.toFixed(2)} 秒，${m.line}"`)}
      </div>`;
    }
    report(){
      const a=this.a,g=a.game,t=a.board.tape,r=g.result,p=a.p,c=this.current;
      const rows=t.list.filter(u=>u.side===c.side).sort((x,y)=>y.stats[c.stat]-x.stats[c.stat]);
      const max=Math.max(...rows.map(u=>u.stats[c.stat]),1);
      const next=g.net?.waiting?'等候其他棋手':g.campaign?r.win?'继续剧情':'重整再战':g.rank?'查看名次':'下一回合';
      const showName=id=>id==='pve'?g.pve?.name||'伪身':id===0?'我':g.players[id]?.name||'对手';
      // PvE has one row per participant, in random order. The snapshot
      // always puts this player's real duel on the left, also on a LAN.
      const matchups=(g.pairs||[]).filter(q=>!q.ghost||q.a===0)
        .sort((x,y)=>Number(y.a===0)-Number(x.a===0));
      const reward=`<div class="report-rewards">${money(r.income)}<span>${ico('xp',20)} +${r.xp} 经验</span>${r.loot.map(id=>item(id,37)).join('')}</div>`;
      const col=g.campaign?`<div class="objective"><b>${esc(C.story.chapters[g.round-1].title)}</b>
          <p>${r.win?esc(C.story.chapters[g.round-1].objective):'保留好汉和装备，重新整队后再战。下次敌人将更弱，金币已补至至少 8 金。'}</p></div>`:
          `<div class="duels ${matchups.length>5?'duels-full':''}">${matchups.map(q=>`<div class="${q.a===0?'mine':''}">
          <span class="${q.winner===0?'win':''}">${esc(showName(q.a))}</span><strong>${q.winner===-1?'平':q.winner===0?'胜':'负'}</strong>
          <span class="${q.winner===1?'win':''}">${esc(showName(q.b))}${q.ghost?' · 镜像':''}</span></div>`).join('')}</div>`;
      return `<div class="report ${r.win?'won':'lost'}">
        <div class="conclusion"><h2>${r.win?'战　胜':r.draw?'平　局':'失　利'}</h2>
        <p>第 ${a.round(g.round).label} 回合　·　${esc(r.opponent)}　·　${g.replay.time.toFixed(1)} 秒</p></div>
        <div class="report-body"><section class="rewards-panel"><h3>${ico('flag',19)} 本轮收获</h3>
          ${reward}
          <div class="summary-hp">${ico('health',19)} 剩余生命 <b>${p.hp}</b>${r.damage?`<span class="lose">−${r.damage}</span>`:r.dealt?`<span class="win">对手 −${r.dealt}</span>`:''}</div>
          ${col}
          ${r.knockedOut.length?`<p class="knockouts">出局　${r.knockedOut.map(k=>esc(showName(k))).join('、')}</p>`:''}
        </section>
        <section class="score-panel"><div class="report-tabs">${action('report-side',ico('swap',17)+(c.side?'敌方':'我方'),'team-side',`data-n="${1-c.side}"`)}
          ${Object.entries(statTypes).map(([k,v])=>action('report-stat',v,c.stat===k?'active':'',`data-k="${k}"`)).join('')}</div>
          <div class="score-rows">${rows.map(u=>`<div data-tip="fighter:${u.uid}">${picture(u.id)}
            <b>${C.heroes[u.id].name}</b>${stars(u.star,13)}<div><i style="width:${C.V.meter(u.stats[c.stat]/max)};background:${C.heroes[u.id].color}"></i></div>
            <strong>${Math.round(u.stats[c.stat])}</strong></div>`).join('')}</div></section></div>
        ${this.strike(C.BattleStrip.defeats(t),c.strike)}
        <div class="page-end">${action('replay',ico('refresh',20)+' 回放') }
        ${action('next',next+ico('next',17),'ornate',g.net?.waiting?'disabled':'')}
        ${g.net?'<span class="net-clock"></span>':''}</div></div>`;
    }
    outcome(){
      const a=this.a,p=a.p,g=a.game,h=g.campaign?C.heroes[g.campaign.choices.companion]:null,champ=g.rank===1;
      const team=p.board.filter(Boolean);
      const top=rankOrder(g);
      return `<div class="outcome ${champ?'champ':'place'}">
        <div class="end-hero">${h?picture(h.id):ico(champ?'trophy':'medal',78)}
        <div><small>${h?'第一章 · 梁山夜渡':types[a.mode]+' · '+diffNames[g.difficulty]}</small>
        <h2>${h?'同行 · '+h.name:champ?'会武夺魁':prestige(g.rank)}</h2>
        <p>${h?'十二战已过，旧书店的灯又亮了。':g.round+' 回合　'+p.wins+' 胜 '+p.losses+' 负'}</p></div></div>
        <div class="end-team">${team.map(u=>`<div data-tip="hero:${u.id}">${picture(u.id)}<span>${stars(u.star,13)} ${C.heroes[u.id].name}</span></div>`).join('')}</div>
        ${h?`<div class="end-decisions">${a.story.summary()}</div>`:`<div class="ranking-table">${top.map((q,i)=>`<div class="${q.id===0?'mine':''}"><em>${i+1}</em>${face(q,32)}<span>${q.id===0?'我':esc(q.name)}</span><strong>${q.hp}</strong>${ico('health',15)}</div>`).join('')}</div>`}
        ${g.net?'<div id="netEnd"></div>':''}
        <div class="page-end">${action('home',ico('home')+(g.net?'离开好友房':'返回大厅'))}
          ${h?action('journal',ico('quill',21)+' 归航手记','alt',`data-k="${h.id}"`):''}
          ${h?C.Journal.marginLink(a,h.id):''}
        ${g.net?'':action('again',h?'重读本章':'再来一局','ornate')}</div></div>`;
    }
  }
  C.Pages=Pages;
})(globalThis.Folio);
