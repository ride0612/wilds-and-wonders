/* 绝不认书 · 水浒卷   Local game shell, independent reading and tournament saves.
 * Input, playback and saves all use the same action interface as the LAN host. */
(function(C) {
  'use strict';
  const {$,esc,ico,asset,diffNames}=C.V;
  const STORAGE='bushufu.shuihu.v1.';
  const opts={quality:'high',arena:'auto',music:.4,effects:.63,muted:false,difficulty:'normal',speed:1,
    seconds:60,timed:false,grid:true,motion:!matchMedia('(prefers-reduced-motion: reduce)').matches,
    numbers:true,items:true,guidance:true,largeText:false};
  const lists={arena:['auto','court','dawn','night','snow','fire'],quality:['high','normal','lite'],difficulty:Object.keys(diffNames),speed:[1,1.5,2,3],seconds:[30,60,90]};
  const scenes={start:'start',buy:'buy',pick:'pick',roll:'roll',xp:'xp',lock:'lock',sell:'sell',move:'move',
    deploy:'move',equip:'equip',combine:'equip',reroll:'roll',line:'paper',answer:'pick',skip:'paper'};
  const cap=(v,min,max)=>Math.max(min,Math.min(v,max));
  function load(key){
    try{return JSON.parse(localStorage.getItem(STORAGE+key))}catch{return null}
  }
  function safePrefs(old){
    const p={...opts};
    for(const [k,v] of Object.entries(p)){
      const x=old?.[k];
      if(typeof v!==typeof x || lists[k]&&!lists[k].includes(x))continue;
      p[k]=['music','effects'].includes(k)?cap(x,0,1):x;
    }
    return p;
  }
  function safeRecords(old){
    return (Array.isArray(old)?old:[]).filter(r=>r&&typeof r.key==='string'&&Number.isSafeInteger(r.at)
      &&['solo','story','room'].includes(r.mode)&&Object.hasOwn(diffNames,r.difficulty)&&Number.isInteger(r.rank)
      &&r.rank>=1&&r.rank<=8&&Number.isInteger(r.round)&&Number.isInteger(r.wins)&&Number.isInteger(r.losses)
      &&Array.isArray(r.board)&&r.board.length<=9&&r.board.every(u=>C.ids.includes(u?.id)&&[1,2,3].includes(u.star))
      &&(!r.companion||C.ids.includes(r.companion))).slice(0,30);
  }
  // A mute/quality change in a second window must not erase an unlocked
  // letter, a more recent ending or a match that finished in the first.
  function mergeArchive(p,other){
    if(!other)return;
    const rows=p.history.concat(safeRecords(other.history)).sort((a,b)=>b.at-a.at);
    const seen=new Set();
    p.history=rows.filter(r=>!seen.has(r.key)&&seen.add(r.key)).slice(0,30);
    for(const [id,note] of Object.entries(C.Journal.load(other.journal))){
      if(!p.journal[id]||p.journal[id].at<note.at)p.journal[id]=note;
    }
    for(const [key,mask] of Object.entries(C.Margins.load(other.margins)))
      p.margins[key]=(p.margins[key]||0)|mask;
  }
  // A storage event can be queued behind another writer. Its own payload
  // may be the only surviving copy of a just-unlocked clue or ending.
  function syncArchive(a,payload){
    let incoming;
    try{incoming=JSON.parse(payload);}catch{return;}
    if(!incoming||typeof incoming!=='object'||Array.isArray(incoming))return;
    const current=load('profile');
    if(!current||typeof current!=='object'||Array.isArray(current))return;
    mergeArchive(a.profile,incoming);
    mergeArchive(a.profile,current);
    // Repair only the archive if information is missing. Keep the latest
    // writer's settings and favourites, and do not echo identical events.
    const archive={history:safeRecords(current.history),journal:C.Journal.load(current.journal),
      margins:C.Margins.load(current.margins)};
    const before=JSON.stringify(archive);
    mergeArchive(archive,a.profile);
    if(JSON.stringify(archive)!==before)a.persist('profile',{...current,...archive});
  }
  class App {
    constructor(){
      this.corrupt=[];
      const old=load('profile');
      this.profile={settings:safePrefs(old?.settings),history:safeRecords(old?.history),journal:C.Journal.load(old?.journal),
        margins:C.Margins?.load(old?.margins)??{},
        pins:Array.isArray(old?.pins)?[...new Set(old.pins.filter(k=>C.ids.includes(k)))]:[]};
      this.settings=this.profile.settings;
      this.slots={story:null,solo:null};
      this.progress=new C.Progress(this,STORAGE);
      this.game=null;this.inMatch=false;this.paused=false;this.review=false;this.slow=null;
      this.planHistory=new C.PlanHistory();
      this.selected=this.bagIndex=this.scoutId=-1;
      this.meter=false;this.meterKey='damage';this.side=0;
      this.left=0;this.clock=0;this.frame=performance.now();this.rescale();
      this.audio=new C.Sound();this.audio.mix(this.settings);
      this.board=new C.Board(this.settings);this.hud=new C.HUD(this);
      this.pages=new C.Pages(this);this.story=new C.Chronicle(this);this.room=new C.Room(this);
      this.theatre=new C.Theatre(this);this.input=new C.Input(this);this.autoFail=false;
      this.applyPrefs(false);this.home();
      this.loop=this.loop.bind(this);
      requestAnimationFrame(this.loop);
      this.room.boot();
      // Let the cover paint before preparing the small shared surfaces.
      // WebGL itself stays lazy for readers browsing the lobby.
      requestAnimationFrame(()=>{
        if(!this.game&&!this.pages.current)this.board.prepareSurface();
      });
      const show=()=>{
        $('splash').classList.add('loaded');
        setTimeout(()=>{
          $('splash').hidden=true;
          if(this.game||this.pages.current)return;
          // A local comparison sheet can open one exact figure on its plate.
          // Restrict both inputs to existing records. Never create a match.
          const [,id,plate]=/^#model-([a-z]+)-([a-z]+)$/.exec(location.hash)||[];
          if(C.ids.includes(id)&&plate!=='auto'&&lists.arena.includes(plate)){
            this.pages.open('codex',{id});
            this.pages.open('model',{id,plate,field:true});
          }else if(/^#show-[39]$/.test(location.hash)){
            this.theatre.enter(location.hash==='#show-3'?1:0);
            if(!this.settings.motion)this.theatre.seek(0);
          }
        },440);
      };
      const cover=new Image();cover.src=asset('library.webp');
      Promise.race([cover.decode().catch(()=>{}),new Promise(r=>setTimeout(r,1400))]).then(show);
      if(this.corrupt.length)setTimeout(()=>{
        if(this.corrupt.length&&!this.game)this.toast('有存档无法读取，原数据已保留',true);
      },700);
      window.addEventListener('storage',e=>{
        if(e.key===STORAGE+'profile'){
          syncArchive(this,e.newValue);
          if(!this.game&&!this.pages.current)this.hud.home();
        }
        if(!this.game&&!this.pages.current&&(e.key===null||e.key===STORAGE+'story'||e.key===STORAGE+'solo')){
          this.progress.refresh();this.hud.home();
        }
      });
      window.addEventListener('resize',()=>this.rescale());
      document.addEventListener('fullscreenchange',()=>{this.rescale();this.hud.tools();this.theatre.sync(true);});
      window.addEventListener('pagehide',()=>this.save());
      window.addEventListener('blur',()=>this.input.cancelDrag());
      document.addEventListener('visibilitychange',()=>{
        this.frame=performance.now();this.input.cancelDrag();
        if(document.hidden)this.save();else this.room.refresh();
      });
    }
    get p(){return this.game?.players[0]}
    get scouting(){return this.scoutId>0 && this.game?.phase==='prepare'}
    get foe(){return this.game?(this.scouting?this.game.players[this.scoutId]:C.foe(this.game)):null}
    get combat(){return this.review||this.game?.phase==='combat'}
    get canPlan(){return this.game?.phase==='prepare'&&!this.scouting&&!this.game.net?.waiting}
    get timed(){return this.game?.phase==='prepare'&&(!!this.game?.net||this.settings.timed)}
    get mode(){return this.game?.net?'room':this.game?.campaign?'story':'solo'}
    get busy(){return this.game?.net&&this.room.busy}
    rescale(){
      this.scale=Math.max(.01,Math.min(innerWidth/1600,innerHeight/900));
      document.documentElement.style.setProperty('--scale',this.scale);
      this.board?.rescale();
    }
    loc(x,y){
      const r=$('stage').getBoundingClientRect();
      return {x:(x-r.left)/this.scale,y:(y-r.top)/this.scale};
    }
    isFull(){return !!document.fullscreenElement||!!this.nativeFull}
    async full(){
      if(window.FOLIO_DESKTOP&&window.chrome?.webview){window.chrome.webview.postMessage('fullscreen');return;}
      try{
        if(document.fullscreenElement)await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      }catch{this.toast('请用浏览器菜单进入全屏',true)}
    }
    round(i){
      if(!this.game?.campaign)return C.roundInfo(i);
      const ch=C.story.chapters[i-1],step=(i-1)%3+1,stage=Math.ceil(i/3);
      return {step,stage,label:stage+'-'+step,name:i<=this.game.round?ch.title:'未读',type:i%3?'pvp':'pve'};
    }
    persist(k,v,raw){
      try{
        if(k==='profile'&&v===this.profile)mergeArchive(v,load(k));
        if(v===null)localStorage.removeItem(STORAGE+k);
        else localStorage.setItem(STORAGE+k,raw??JSON.stringify(v));
        return true;
      }catch{
        if(!this.storageError)this.toast('浏览器无法保存，请保留窗口继续游戏',true);
        this.storageError=true;return false;
      }
    }
    save(){
      const g=this.game;
      if(!g||g.net)return;
      this.progress.save(g);
    }
    record(){
      const g=this.game,p=this.p,mode=this.mode;
      const key=[mode,g.seed,g.difficulty,g.campaign?.gender,g.net?this.room.lobby?.seat:''].join('.');
      if(this.profile.history.some(r=>r.key===key))return;
      const at=Date.now();
      C.Journal.remember(this,at);
      this.profile.history.unshift({key,mode,rank:g.rank,at,difficulty:g.difficulty,round:g.round,
        wins:p.wins,losses:p.losses,companion:g.campaign?.choices.companion||null,
        board:p.board.filter(Boolean).map(u=>({id:u.id,star:u.star}))});
      this.profile.history.length=Math.min(30,this.profile.history.length);
      this.persist('profile',this.profile);
    }
    favorite(id){return this.profile.pins.includes(id)}
    pin(id){
      if(!C.ids.includes(id))return;
      const pins=this.profile.pins;
      if(this.favorite(id))pins.splice(pins.indexOf(id),1);else pins.push(id);
      this.persist('profile',this.profile);
      if(this.p&&this.game.phase!=='story')this.hud.market();
      this.pages.repaint();
    }
    applyPrefs(write=true){
      document.documentElement.dataset.motion=this.settings.motion?'on':'off';
      document.documentElement.dataset.largeText=this.settings.largeText?'on':'off';
      this.audio.mix(this.theatre.active?{...this.settings,muted:this.theatre.muted}:this.settings);
      if(write)this.persist('profile',this.profile);
    }
    setting(k,v){
      if(!Object.hasOwn(opts,k))return;
      const s=this.settings;
      if(v===undefined&&typeof s[k]==='boolean')v=!s[k];
      if(typeof s[k]==='number')v=Number(v);
      s[k]=safePrefs({...s,[k]:v})[k];
      if(k==='arena'&&this.game)this.hud.arena();
      if(k==='quality'){
        if(this.game&&this.game.phase!=='story')this.board.reconcile();
        else if(s.quality==='lite')this.board.clearActors();
        this.board.rescale();
      }
      if((k==='seconds'||k==='timed')&&!this.game?.net)this.left=s.seconds;
      this.applyPrefs();
      if(this.paused&&this.board.tape&&['arena','items','numbers','motion'].includes(k))this.board.draw(this.clock);
      this.hud.tools();
      if(this.game&&this.game.phase!=='story'){this.hud.hint();this.hud.live(true);}
      if(k==='speed'&&this.slow)this.focusStrike();
      if($('speedValue'))$('speedValue').textContent=(this.slow?.rate||s.speed)+'×';
      if(this.pages.current?.type==='settings'&&!['music','effects'].includes(k))this.pages.repaint();
    }
    speed(){
      if(this.slow){this.focusStrike();return;}
      const r=lists.speed;this.setting('speed',r[(r.indexOf(this.settings.speed)+1)%r.length]);
    }
    home(){
      if(this.game?.net){this.pages.open('leave');return}
      this.theatre.close(true);
      this.planHistory.clear();
      this.save();this.input.cancelDrag();this.pages.close();this.story.leave();
      this.board.release();this.inMatch=this.review=this.paused=false;this.game=null;this.slow=null;
      this.selected=this.scoutId=this.bagIndex=-1;
      $('choices').hidden=true;$('callout').replaceChildren();$('toast').replaceChildren();
      this.progress.refresh();
      this.hud.clearTip();this.hud.home();this.audio.scene('menu');
      if(this.progress.unsaved.size)this.toast('进度只留在此窗口，请勿关闭或刷新',true);
    }
    start(mode,gender,difficulty=this.settings.difficulty,seed){
      if(!this.progress.ready(mode))return;
      this.setting('difficulty',difficulty);
      const opt={difficulty,gender,seed:seed??crypto.getRandomValues(new Uint32Array(1))[0]};
      this.corrupt=this.corrupt.filter(k=>k!==mode);
      this.enter(mode==='story'?C.newCampaign(opt):C.newGame(opt));
    }
    enter(g){
      this.pages.close();this.inMatch=true;this.game=g;this.meterKey='damage';this.side=0;
      this.review=this.paused=false;this.board.release();this.transition('enter');
    }
    resetSelection(){
      this.input.cancelDrag();this.hud.clearTip();
      this.selected=this.board.selected=this.bagIndex=this.board.over=-1;
      this.board.focus=this.board.preview=null;
    }
    resetPlan(){
      this.resetSelection();this.scoutId=-1;this.pages.hideChoices();this.pages.close();
      this.review=this.paused=this.battleShop=false;this.slow=null;
    }
    transition(action,msg){
      this.theatre.close(true);
      this.planHistory.clear();
      this.resetPlan();this.save();
      const g=this.game,p=this.p;
      $('callout').replaceChildren();
      if(g.phase==='story'){
        this.board.release(true);this.story.render();this.audio.scene('story');
        if(msg&&action==='answer')this.toast(msg);
        return;
      }
      this.story.leave();
      this.left=g.net?this.room.remaining():this.settings.seconds;
      const tape=['combat','result','end'].includes(g.phase)&&!!g.replay;
      this.meter=tape;this.side=0;
      this.board.plan(p,this.foe,true);
      if(tape){
        this.board.combat(new C.Tape(g.replay));
        if(g.phase!=='combat')this.board.tape.seek(this.board.tape.total);
      }
      this.hud.game();this.board.draw(this.clock);
      if(g.phase==='combat'){
        this.audio.scene(g.campaign?g.round===12?'finale':'combat':g.round>=16?'finale':'combat');
        $('toast').replaceChildren();
        this.banner('交 锋');
        if(!g.net)this.board.cueOpening();
        this.frame=performance.now();
      }else if(g.phase==='result'){
        this.audio.sfx(g.result.win?'win':'loss');
        this.audio.scene('prepare');this.pages.result(action==='return'?this.reviewTab:undefined);
      }else if(g.phase==='end'){
        this.record();this.pages.end();this.audio.scene(g.rank===1?'victory':'defeat');
      }else{
        this.audio.scene('prepare');
        if(g.phase==='draft'||g.phase==='augment')this.pages.choices();
        if(msg&&action==='pick')this.toast(msg);
      }
    }
    sound(action,r){
      const name=r?.merged?'merge':scenes[action];
      if(name)this.audio.sfx(name);
    }
    fail(msg){
      this.audio.sfx('error');this.toast(msg||'此时无法操作',true);
    }
    act(action,arg,arg2){
      const g=this.game;if(!g||this.busy)return;
      if(action==='undo'&&(!this.canPlan||g.net||this.pages.current))return;
      if(g.net)return this.room.send(action,arg,arg2);
      if(!this.progress.check(this.mode))return;
      const r=this.planHistory.act(g,action,arg,arg2);
      if(!r.ok){this.fail(r.msg);return r;}
      this.after(action,r,arg,arg2);
      return r;
    }
    after(action,r,arg,arg2){
      this.sound(action,r);
      if(['start','finish','next','pick','line','answer','skip'].includes(action)){
        this.transition(action,r.msg);return;
      }
      this.save();this.resetSelection();
      if(action==='reroll'){this.pages.choices();return;}
      if(action==='undo'){
        this.board.flares.length=0;
        $('toast').replaceChildren();
        this.audio.sfx('move');
      }
      this.board.plan(this.p,this.foe);
      if(r.merged)this.board.celebrate(r.merged.uid,'merge');
      if(action==='equip'){
        const unit=C.unitAt(this.p,arg2);
        if(unit)this.board.celebrate(unit.uid,'equip');
      }
      this.hud.game();
      if(r.merged)this.toast(C.heroes[r.merged.id].name+'　升至 '+r.merged.star+' 星');
      else if(r.msg&&!['move','roll','buy','lock'].includes(action))this.toast(r.msg);
    }
    toast(message,bad=false){
      if(!message)return;
      const node=document.createElement('div');node.classList.toggle('bad',bad);
      node.innerHTML=ico(bad?'close':'spark',18)+esc(message);
      const box=$('toast');if(box.childElementCount>=3)box.firstElementChild.remove();
      box.appendChild(node);setTimeout(()=>node.remove(),2200);
    }
    banner(s){
      $('callout').innerHTML='<div>'+esc(s)+'</div>';const d=$('callout').firstChild;setTimeout(()=>d.remove(),1360);
    }


    slot(n){
      if(this.combat)return;
      const p=this.p;
      if(n>=100){
        const enemy=C.unitAt(this.foe,n-100);
        if(enemy)this.pages.open('unit',{unit:enemy,side:1});
        return;
      }
      if(!this.canPlan||n<0||n>=37||this.busy)return;
      const u=C.unitAt(p,n);
      if(this.bagIndex>=0){
        if(!u){this.fail('请选择一名己方好汉');return;}
        this.act('equip',this.bagIndex,n);return;
      }
      if(this.selected!==-1&&n!==this.selected){
        this.act('move',this.selected,n);return;
      }
      const newSel=u&&n!==this.selected?n:-1;
      this.resetSelection();
      this.selected=this.board.selected=newSel;
      if(newSel>=0)this.audio.sfx('click');
      this.hud.market();this.hud.hint();this.hud.bag();
    }
    bag(n){
      if(!this.canPlan||this.busy)return;
      if(this.bagIndex>=0&&this.bagIndex!==n){
        if(C.combine(this.p.bag[this.bagIndex],this.p.bag[n])){this.act('combine',this.bagIndex,n);return;}
      }
      const next=n===this.bagIndex?-1:n;
      this.resetSelection();this.bagIndex=next;
      this.board.preview=this.p.bag[next]||null;
      this.hud.bag();this.hud.hint();this.hud.market();
    }
    scout(id){
      const g=this.game;
      if(id===0||g.phase!=='prepare'||g.net?.waiting){
        if(this.scouting&&id===0){this.scout(-1);return;}
        this.pages.open('player',{id});return;
      }
      this.resetSelection();
      this.scoutId=this.scoutId===id?-1:id;
      this.board.plan(this.p,this.foe,true);this.hud.game();
    }
    cancel(){
      if(this.scouting){this.scout(-1);return;}
      this.resetSelection();this.hud.hint();this.hud.bag();this.hud.market();
    }
    pause(){
      if(!this.combat)return;
      this.paused=!this.paused;this.hud.reviewPaused();
      if(this.review&&!this.paused&&!this.slow)this.focusStrike();
      // The live strip and meter are throttled during playback. On a pause
      // their last sampled frame must agree with the board and scrubber.
      if(this.paused)this.hud.live(true);
      if(this.paused&&this.game.net)this.toast('仅暂停本机回放，好友房计时继续');
    }
    replay(){
      if(!this.game.replay)return;
      this.reviewTab={side:this.pages.current?.side||0,stat:this.pages.current?.stat||'damage',strike:this.pages.current?.strike||0};
      this.pages.close();this.paused=false;this.review=true;this.meter=true;
      this.side=this.reviewTab.side;this.meterKey=this.reviewTab.stat;
      this.board.combat(new C.Tape(this.game.replay));
      // The report and the replay strip use different compositor layers.
      // Present the opening pose while those layers settle, as for a live bout.
      if(!this.game.net)this.board.cueOpening(.082);
      this.hud.game();this.audio.scene('combat');
      this.frame=performance.now();
    }
    // A highlight uses the already recorded tape. Its half-speed window
    // belongs to this viewer only and never changes the player's preference.
    focusStrike(index,slow=false){
      const strip=this.hud.strip;if(!this.review||!strip)return;
      const m=strip.kills[index]||null;
      this.slow=m&&slow?{rate:.5,stop:m.t+.62}:null;
      this.board.strike=strip.focus=m;
      if(m)this.reviewTab.strike=m.index;
      if($('speedValue'))$('speedValue').textContent=(this.slow?.rate||this.settings.speed)+'×';
      strip.update(true);
    }
    watchStrike(index){
      if(this.pages.current?.type==='result')this.replay();
      if(!this.review||this.pages.current)return;
      const m=this.hud.strip?.kills[index];if(!m)return;
      this.seekReview(Math.max(0,m.t-1.35),index,true);
      this.frame=performance.now();
    }
    seekReview(seconds,index,slow=false){
      const tape=this.board.tape;
      if(!this.review||!tape||!Number.isFinite(seconds)||this.pages.current)return;
      this.board.opening=null;
      this.paused=!slow;
      tape.seek(seconds);
      this.focusStrike(index,slow);
      this.hud.clearTip();
      this.hud.reviewPaused();
      this.board.draw(this.clock);
      this.hud.live(true);
    }
    finish(){
      if(!this.combat||this.busy)return;
      const t=this.board.tape;
      t.seek(t.total);this.board.draw(this.clock);this.hud.live(true);
      if(this.review){this.transition('return');return;}
      this.act('finish');
    }
    event(e,u,pos){
      C.combatCue(this.audio,e,u,pos,this.board.lens);
    }
    action(k,n,id,button){
      const g=this.game;
      this.hud.clearTip();
      if(k==='margins'||k.startsWith('margin-'))return C.Margins?.action(this,k,n,id);
      if(['start','deploy','roll','xp','lock','buy','sell','undo'].includes(k)){
        if(this.canPlan)this.act(k,k==='sell'?(Number.isInteger(n)?n:this.selected):n);return;
      }
      if(['pick','reroll','next'].includes(k)){
        if(g&&!g.net?.waiting)this.act(k,n);return;
      }
      switch(k){
        case 'exhibition':case 'watch-live':this.theatre.enter();break;
        case 'home':this.home();break;
        case 'story':case 'solo':
          if(!this.progress.ready(k))return;
          if(this.slots[k])this.enter(this.slots[k]);else this.pages.open('new',{mode:k});
          break;
        case 'slot-recover':this.progress.recover(id);break;
        case 'slot-lobby':this.progress.resolve(false);break;
        case 'slot-keep':this.progress.resolve(true);break;
        case 'fresh':this.pages.open('new',{mode:id});break;
        case 'room':this.room.open();break;
        case 'mute':this.setting('muted');break;
        case 'full':this.full();break;
        case 'speed':this.speed();break;
        case 'settings':case 'records':case 'guide':case 'rounds':case 'codex':case 'perks':case 'recipes':case 'traits':case 'chapter':
          this.pages.open(k);break;
        case 'trait':this.pages.open('traits',{id});break;
        case 'opponent':this.pages.open('player',{id:this.scouting?this.scoutId:g.opponent});break;
        case 'scout':this.scout(n);break;
        case 'return':this.scout(-1);break;
        case 'cancel':this.cancel();break;
        case 'hideHints':this.setting('guidance',false);break;
        case 'item':this.bag(n);break;
        case 'slot':this.slot(n);break;
        case 'pause':this.pause();break;
        case 'skip':this.finish();break;
        case 'ranking':case 'stats':this.meter=k==='stats';this.hud.players();break;
        case 'sides':this.side=1-this.side;this.hud.players();break;
        case 'measure':this.meterKey=id;this.hud.players();break;
        case 'replay':this.replay();break;
        case 'strike-watch':this.watchStrike(n);break;
        case 'review-step':this.seekReview(this.board.tape.time+n);break;
        case 'review-mark':this.seekReview(n,button?.dataset.i);break;
        case 'battle-shop':
          if(this.combat&&!this.review){this.battleShop=!this.battleShop;this.hud.market();}
          break;
        case 'fighter':{
          const unit=this.board.tape?.list[n];
          if(this.combat&&unit)this.pages.open('unit',{unit,side:unit.side,live:true});
          break;
        }
        case 'pin':this.pin(id);break;
        case 'key':this.setting(id,button.dataset.v);break;
        default:
          if(k.startsWith('read-'))this.story.action(k,n,id);
          else if(k.startsWith('room-'))this.room.action(k,n,id);
          else this.pages.action(k,n,id,button);
      }
    }
    loop(now){
      requestAnimationFrame(this.loop);
      const dt=cap((now-this.frame)*.001,0,.25);this.frame=now;
      if(document.hidden)return;
      if(this.theatre.demo){this.theatre.tick(dt);return;}
      if(this.pages.current)this.pages.frame(now,dt);
      const g=this.game;if(!g)return;
      if(g.net){this.left=this.room.remaining();this.room.updateClock();}
      if(g.phase==='story'){if(!this.pages.current)this.story.frame(dt);return;}
      const frozen=this.pages.current&&!g.net&&(this.review||!['result','end'].includes(g.phase));
      if(frozen)return;
      this.clock+=dt;
      const t=this.board.tape;
      if(this.combat&&t&&!this.paused&&!this.busy){
        if(!g.net&&this.board.opening&&this.board.openingFrame(dt))return;
        const rate=this.slow?.rate??this.settings.speed,stop=this.slow?.stop??t.total;
        const sounds=(e,u,pos)=>this.event(e,u,pos);
        if(g.net&&!this.review)t.seek(Math.min(stop,t.time+dt*rate),sounds);
        else t.step(dt,rate,stop,sounds);
        if(this.slow&&t.time>=this.slow.stop){
          this.focusStrike(this.reviewTab.strike);
          this.board.draw(this.clock);this.pause();this.theatre.sync(true);
          return;
        }
        if(t.time>=t.total){this.finish();return;}
      }
      if(!g.net&&this.timed){
        this.left=Math.max(0,this.left-dt);
        if(!this.left){
          if(this.scouting)this.scout(-1);
          this.input.cancelDrag();
          const r=this.act('start');
          if(!r?.ok)this.left=this.settings.seconds;
          return;
        }
      }
      if(!this.theatre.active)this.hud.live();
      if(this.theatre.active&&!this.paused)this.theatre.sync();
      if(!this.pages.current&&!(this.combat&&this.paused)){
        this.board.draw(this.clock,dt);
      }
    }
  }
  try{
    C.app=new App();
    if(window.chrome?.webview)window.chrome.webview.addEventListener('message',e=>{
      if(e.data==='windowed'||e.data==='fullscreen'){C.app.nativeFull=e.data==='fullscreen';C.app.hud.tools();}
    });
  }catch(err){
    console.error(err);
    $('splash').innerHTML='<h2>未能翻开水浒卷</h2><p>请检查游戏文件是否完整，或用新版浏览器重新打开。</p><p>'+esc(err.message)+'</p>';
  }
})(globalThis.Folio);
