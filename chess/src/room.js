/* Optional private-room client. Offline play never contacts a server.
 * A room credential is scoped to this origin and this browser tab. */
(function(C){
  'use strict';
  const {$,esc,ico,diffNames}=C.V;
  const TOKEN='bushufu.room.v1', RECORD=TOKEN+'.record';
  const six=s=>typeof s==='string' && /^\d{6}$/.test(s);
  const local=h=>h==='127.0.0.1'||h==='localhost';
  function privateHost(h){
    if(local(h))return true;
    const octets=h.split('.');
    if(octets.length!==4||!octets.every(v=>/^(0|[1-9]\d{0,2})$/.test(v)&&Number(v)<=255))return false;
    const [a,b,c]=octets.map(Number);
    return a===10 || a===192&&b===168 || a===172&&b>=16&&b<=31 ||
      a===169&&b===254&&c>0&&c<255;
  }
  // Parse the original text before URL normalization (e.g. no integer,
  // octal or shortened hosts, userinfo, backslashes, queries or redirects).
  function invitation(text){
    const m=/^http:\/\/(localhost|[0-9.]+):([1-9]\d{0,4})\/?(?:#(\d{6}))?$/i.exec(text.trim());
    if(!m||!privateHost(m[1].toLowerCase())||Number(m[2])>65535)return null;
    return 'http://'+m[1].toLowerCase()+':'+m[2]+'/'+(m[3]?'#'+m[3]:'');
  }
  function store(key,value){
    try{
      if(value===undefined)return sessionStorage.getItem(key);
      if(value===null)sessionStorage.removeItem(key);
      else sessionStorage.setItem(key,value);
      return true;
    }catch{return null;}
  }
  const changed=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);
  const button=(k,text,n,cl='lan-flat')=>`<button class="${cl}" data-act="room-${k}"${n==null?'':' data-n="'+n+'"'}>${text}</button>`;
  const mainButton=(k,text)=>button(k,text,null,'ornate lan-main');

  class Room{
    constructor(a){
      this.a=a;
      this.online=location.protocol==='http:'&&privateHost(location.hostname)&&!location.username&&!location.password;
      this.code=this.online && six(location.hash.slice(1))?location.hash.slice(1):'';
      this.lobby=null;
      this.token=null;
      this.revision=-1;
      this.running=null;
      this.command=false;
      this.failures=0;
      this.offset=0;
      this.options={difficulty:a.settings.difficulty||'normal',prepSeconds:60};
    }
    get busy(){return this.command||this.failures>0;}
    boot(){
      if(!this.online)return;
      const saved=store(TOKEN);
      if(saved && /^[a-zA-Z0-9_-]{43}$/.test(saved)){
        this.token=saved;
        this.open();
        this.refresh();
      }else if(this.code || local(location.hostname)&&location.port==='47637')this.open();
      window.addEventListener('online',()=>this.refresh());
      window.addEventListener('pageshow',event=>{if(event.persisted)this.refresh();});
    }
    open(){
      if(this.a.game?.net){this.a.pages.open('leave');return;}
      this.a.pages.open('room');
      this.focusForm();
    }
    focusForm(){
      const field=$('lanName')||$('lanAddress');
      if(field)field.focus({preventScroll:true});
    }
    remaining(){
      const limit=this.a.game?.net?.deadline;
      return limit==null||limit<0?-1:Math.max(0,(limit-performance.now()-this.offset)/1000);
    }
    updateClock(){
      const seconds=this.remaining(), label=seconds<0?'':Math.ceil(seconds)+' 秒';
      for(const node of document.querySelectorAll('.net-clock'))if(node.textContent!==label)node.textContent=label;
      const end=$('netEnd');
      if(!end||!this.lobby)return;
      const {phase,host}=this.lobby;
      const key=phase+(host?'host':'peer');
      if(end.dataset.lan===key)return;
      end.dataset.lan=key;
      end.innerHTML=phase!=='done'?'已记录本局名次，其他好友仍在对战。':
        !host?'本局已结束，等待房主重开。':
        document.querySelector('[data-act="room-reset"]')?'':button('reset','返回房间再来一局');
    }
    repaint(){
      if(['room','leave'].includes(this.a.pages.current?.type))this.a.pages.repaint();
    }
    dismiss(type){
      if(this.command)return true;
      if(type==='room'&&this.token){this.a.pages.open('leave');return true;}
      // Settings can close the page stack before asking to leave. Keep the
      // result or final standings reachable if the player chooses to stay.
      const {pages,game,review}=this.a;
      if(type==='leave'&&!pages.stack?.length&&!review&&['result','end'].includes(game?.phase)){
        pages.close();
        pages[game.phase]();
        return true;
      }
      return false;
    }
    clear(){
      clearTimeout(this.timer);
      this.running?.abort();
      this.running=null;
      this.token=this.lobby=null;
      this.revision=-1;
      this.recordId=null;
      this.command=false;
      this.failures=0;
      store(TOKEN,null);
      store(RECORD,null);
      $('lanReconnect')?.remove();
    }
    home(){
      this.clear();
      this.a.game=null;
      this.a.home();
    }
    schedule(delay=400){
      clearTimeout(this.timer);
      if(this.token)this.timer=setTimeout(()=>this.refresh(),delay);
    }
    refresh(){
      if(!this.token||this.running)return;
      return this.request('state');
    }
    send(action,arg,arg2){
      const g=this.a.game;
      if(!g?.net||!this.token||this.busy||g.net.waiting)return;
      return this.request('act',{action,arg,arg2,round:g.round,phase:g.phase});
    }
    problem(msg){
      const hint=$('lanError');
      if(hint){hint.textContent=msg;hint.hidden=false;}
      else this.a.fail(msg);
    }
    connection(msg){
      let bar=$('lanReconnect');
      if(!msg){bar?.remove();return;}
      if(!bar){
        bar=document.createElement('div');
        bar.id='lanReconnect';
        bar.setAttribute('role','status');
        $('stage').appendChild(bar);
      }
      bar.innerHTML=`<span>${esc(msg)}</span>${button('retry','重连')}${button('detach','退出本机')}`;
    }
    async request(kind,body){
      if(!this.online||this.command||kind!=='join'&&!this.token)return;
      const post=kind!=='state';
      // A local command supersedes an outstanding poll. No ambiguous POST
      // is retried after a network failure. Read back the host's state first.
      clearTimeout(this.timer);
      this.running?.abort();
      const controller=this.running=new AbortController();
      this.command=post;
      const trigger=post&&document.querySelector('.lan-box .lan-main');
      if(trigger){
        trigger.disabled=true;
        trigger.setAttribute('aria-busy','true');
      }
      const timeout=setTimeout(()=>controller.abort(),6000);
      const start=performance.now();
      const headers={};
      if(post)headers['Content-Type']='application/json';
      if(kind!=='join')headers.Authorization='Bearer '+this.token;
      const since=!post&&this.revision>=0?'?since='+this.revision:'';
      let data,status;
      try{
        const response=await fetch('/api/'+kind+since,{
          method:post?'POST':'GET', headers, signal:controller.signal, mode:'same-origin',
          credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
          body:post?JSON.stringify(body):undefined
        });
        status=response.status;
        data=await response.json();
        if(!data||typeof data.ok!=='boolean'||status>=500)throw new Error();
      }catch{
        if(this.running!==controller)return;
        this.running=null;
        this.command=false;
        if(!this.token){
          this.problem('无法连接房间，请确认房主的开房窗口仍在运行。');
        }else{
          this.failures++;
          this.connection('连接中断，正在尝试重连…');
          if(this.failures===1&&this.a.pages.current?.type==='leave')this.repaint();
          this.schedule(Math.min(5000,500*2**Math.min(4,this.failures-1)));
        }
        return;
      }finally{
        clearTimeout(timeout);
        if(trigger){
          trigger.disabled=false;
          trigger.removeAttribute('aria-busy');
        }
      }
      if(this.running!==controller)return;
      this.running=null;
      this.command=false;
      if(status===401 || status===403&&this.token){
        this.home();
        this.open();
        this.problem(status===401?'席位已失效，请输入当前房间码重新加入。':'连接被拒绝，请使用房主提供的局域网地址。');
        return;
      }
      if(status>=400){
        this.problem(data.msg||'房间暂时不可用');
        this.schedule();
        return;
      }
      const restored=this.failures>0;
      this.failures=0;
      this.connection('');
      if(kind==='join'){
        if(!data.ok||!data.lobby||!/^[-\w]{43}$/.test(data.token||'')){
          this.problem(data.msg||'未能加入房间');return;
        }
        this.token=data.token;
        if(!store(TOKEN,this.token))this.a.toast('此窗口无法保存席位，刷新后无法自动重连。',true);
      }
      if(body?.action==='leaveRoom'&&data.ok){this.home();return data.result;}
      if(Number.isFinite(data.serverTime))this.offset=data.serverTime-(start+performance.now())/2;
      this.schedule();
      if(restored){
        if(this.a.pages.current?.type==='leave')this.repaint();
        this.a.toast('已重新连接好友房');
      }
      if(data.lobby)this.apply(data,body);
      if(!data.ok)this.a.fail(data.msg||data.result?.msg);
      return data.result;
    }

    apply(data,body){
      const a=this.a, old=a.game, g=data.game, r=data.result;
      const action=body?.action;
      const previous=this.lobby;
      this.lobby=data.lobby;
      this.revision=data.revision;
      if(!g){
        if(!this.lobby.host||!previous?.host){
          this.options={difficulty:this.lobby.difficulty,prepSeconds:this.lobby.prepSeconds};
        }
        this.recordId=null;
        store(RECORD,null);
        if(old?.net){
          a.game=null;
          a.home();
          this.open();
        }else if(!previous||changed(previous,this.lobby))this.repaint();
        return;
      }
      // The host keeps its RNG private. Give App.record a stable local key
      // for this match, including page reloads and subsequent rematches.
      const rematch=old?.net&&(g.round<old.round||previous?.phase==='done'&&this.lobby.phase==='playing');
      if(rematch){
        this.recordId=null;
        store(RECORD,null);
      }
      if(g.seed==null){
        if(!this.recordId){
          this.recordId=Number(store(RECORD))||data.serverTime;
          store(RECORD,String(this.recordId));
        }
        g.seed=this.recordId;
      }
      if(!old?.net||rematch){
        a.enter(g);
      }else{
        const previousFoe=a.foe;
        a.game=g;
        if(old.phase!==g.phase||old.round!==g.round){
          if(r?.ok)a.sound(action,r);
          a.transition(action||'sync',r?.msg);
        }else if(r?.ok&&!['start','finish','next','pick','resetRoom','startRoom'].includes(action)){
          a.after(action,r,body.arg,body.arg2);
        }else{
          if(r?.ok){
            a.sound(action,r);
            if(r.msg)a.toast(r.msg);
          }
          const locked=old.net.waiting!==g.net.waiting;
          const note=old.net.note!==g.net.note;
          const planning=g.phase==='prepare';
          const selection=g.phase==='draft'||g.phase==='augment';
          // Do not rebuild the battle or close dialogs for peer commands.
          // A changed local board on GET can be a POST whose response was lost.
          if(planning||selection){
            const mine=changed(old.players[0],g.players[0]);
            const returnHome=locked&&g.net.waiting&&a.scouting;
            if(returnHome)a.scoutId=-1;
            const foeMoved=changed(previousFoe?.board,a.foe?.board);
            if(locked||mine)a.resetSelection();
            if(mine||foeMoved||returnHome)a.board.plan(a.p,a.foe);
            if(returnHome)a.hud.players();
            if(mine){a.hud.bag();a.hud.traits();}
            if(mine||locked)a.hud.market();
            if(locked)a.hud.ribbon();
            if(locked||mine||note)a.hud.hint();
            if(selection&&(locked||note||changed(old.choices,g.choices)||changed(old.rerolled,g.rerolled))){
              if(!a.pages.collapsed)a.pages.choices();
            }
            const ready=document.querySelector('.engage .under-btn');
            const readyText=`已准备 ${g.net.ready} / ${g.net.total}`;
            if(ready&&!a.scouting&&ready.textContent!==readyText)ready.textContent=readyText;
          }
          if(g.phase==='result'&&locked&&a.pages.current?.type==='result')a.pages.repaint();
          if(!a.meter&&old.players.some((p,i)=>p.hp!==g.players[i].hp||p.rank!==g.players[i].rank))a.hud.players();
        }
      }
      this.updateClock();
    }
    join(){
      if(this.token||this.command)return;
      if(!this.online){
        const link=invitation($('lanAddress')?.value||'');
        if(!link){this.problem('请输入完整的本机或局域网邀请地址，包含 http:// 和端口号。');return;}
        if(window.chrome?.webview&&window.FOLIO_DESKTOP)window.chrome.webview.postMessage('lan:'+link);
        else if(window.chrome?.webview){this.problem('请在系统浏览器打开此邀请链接。');return;}
        else location.assign(link);
        return;
      }
      const name=($('lanName')?.value||'').normalize('NFC').trim();
      const code=($('lanCode')?.value||'').trim();
      if(!name||[...name].length>8||/[\p{C}\p{Zl}\p{Zp}<>&"'\x60]/u.test(name)||!/[\p{L}\p{N}\p{S}\p{P}]/u.test(name)){
        this.problem('请填写 1 至 8 个可见字符作为昵称。');
        $('lanName')?.focus();
        return;
      }
      if(!six(code)){
        this.problem('请填写房主提供的六位数字房间码。');
        $('lanCode')?.focus();
        return;
      }
      return this.request('join',{name,code});
    }
    links(){
      return (this.lobby?.urls||[]).filter(url=>typeof url==='string'&&invitation(url));
    }
    async copyLink(n){
      const field=$('lanLink'+n), link=this.links()[n];
      if(!field||!link)return;
      try{
        await navigator.clipboard.writeText(link);
      }catch{
        field.focus();field.select();
        let copied=false;
        try{copied=document.execCommand('copy');}catch{}
        if(!copied){this.a.toast('已选中邀请链接，请按 Ctrl+C 复制');return;}
      }
      this.a.toast('已复制邀请链接，仅分享给同一局域网的好友');
    }
    action(k,n,id){
      if(this.command)return;
      const a=this.a, lobby=this.lobby;
      if(k==='room-retry')return this.refresh();
      if(k==='room-detach'){
        if(a.pages.current?.type!=='leave')a.pages.open('leave');
        return;
      }
      if(k==='room-back'){a.pages.back();return;}
      if(k==='room-join')return this.join();
      if(k==='room-host'&&window.FOLIO_DESKTOP&&!this.online){
        window.chrome.webview.postMessage('host-room');return;
      }
      if(!this.token)return;
      if(k==='room-offline'&&this.failures){this.home();return;}
      if(k==='room-leave'){a.pages.open('leave');return;}
      if(k==='room-exit')return this.request('act',{action:'leaveRoom'});
      if(!lobby||this.failures)return;
      if(k==='room-copy')return this.copyLink(n);
      if(!lobby.host)return;
      if(k==='room-reset'&&lobby.phase==='done')return this.request('act',{action:'resetRoom'});
      if(lobby.phase!=='lobby')return;
      if(k==='room-start')return this.request('act',{action:'startRoom',arg:this.options});
      if(k==='room-diff'&&Object.hasOwn(diffNames,id))this.options.difficulty=id;
      else if(k==='room-time'&&[45,60,90].includes(n))this.options.prepSeconds=n;
      else return;
      this.repaint();
    }

    panel(type){
      if(type==='leave'){
        const text=this.failures?'当前无法确认房间状态。仅退出本机将清除本页席位，房间内仍会按时自动操作。':
          this.lobby?.phase==='playing'&&!this.a.game?.rank?'离开后本局由电脑接管，无法中途重新加入。':
          this.lobby?.host&&this.lobby.names.length>1?'下一位好友会接任房主。请保持开房窗口运行，以免其他好友断开。':'确认离开当前好友房，返回游戏大厅？';
        return `<section class="lan-box lan-confirm"><p>${text}</p>
          <div class="lan-actions">${button('back','留下')}${mainButton(this.failures?'offline':'exit',this.failures?'仅退出本机':'离开房间')}</div></section>`;
      }
      if(this.lobby)return this.lobbyPanel();
      if(this.token)return `<section class="lan-box lan-confirm"><p>正在恢复好友房席位…</p>
          <div class="lan-actions">${button('detach','退出重连')}</div></section>`;
      const host=local(location.hostname);
      const head=`<div class="lan-banner"><small>${ico('flag',18)} 梁 山 聚 义</small>
        <strong>${this.online?'同赴水泊，一局会武':'与好友同局会武'}</strong>
        <p>私人局域网　·　最多 8 人　·　空位由电脑补齐</p></div>`;
      const error='<p class="lan-error" role="alert" id="lanError" hidden></p>';
      if(!this.online)return `<section class="lan-box">${head}
        <div class="lan-how"><div><h3>${ico('flag',21)} 我要开房</h3>
          <p>${window.FOLIO_DESKTOP?'点击下方「在本机开房」':'在 Windows 版中双击 <b>联机开房.cmd</b>'}，浏览器会填好房间码。房主先输入昵称加入，整局保持开房窗口运行。</p></div>
          <div><h3>${ico('people',22)} 加入好友</h3>
          <p>与房主连入同一可信的私人网络。用浏览器打开邀请链接，或在下方粘贴地址，再输入昵称。</p></div></div>
        <label class="lan-field">邀请链接<input id="lanAddress" inputmode="url" autocomplete="off" spellcheck="false" maxlength="96" placeholder="http://192.168.1.8:47637/#123456"></label>
        ${error}<div class="lan-actions">${window.FOLIO_DESKTOP?button('host',ico('flag',18)+' 在本机开房'):''}${mainButton('join','打开好友房 '+ico('next',19))}</div></section>`;
      return `<section class="lan-box">${head}
        <div class="lan-fields">
          <label class="lan-field">昵称<input id="lanName" maxlength="16" autocomplete="off" placeholder="1 至 8 个字" spellcheck="false"></label>
          <label class="lan-field">房间码<input id="lanCode" inputmode="numeric" maxlength="6" autocomplete="off" value="${esc(this.code)}" placeholder="六位数字"></label>
        </div>
        <p class="lan-help">${host?'房主请先在本机加入，房间码见开房窗口。入座后即可复制好友邀请链接。':'房主需先在本机加入。使用邀请链接时，房间码会自动填入。'}</p>
        ${error}<div class="lan-actions">${mainButton('join','加入房间 '+ico('next',19))}</div></section>`;
    }
    lobbyPanel(){
      const l=this.lobby,o=this.options;
      const seats=Array.from({length:8},(_,i)=>{
        const name=l.names[i], mine=l.seat===i;
        return `<div class="lan-seat${mine?' lan-me':''}${name?'':' lan-open'}">
          <span>${i+1}</span><b>${name?esc(name):'空席'}</b>
          <small>${i===0?'房主':''}${mine?i===0?' · 我':'我':''}</small></div>`;
      }).join('');
      const links=this.links().map((url,i)=>`<div class="lan-link">
        <input id="lanLink${i}" aria-label="邀请链接 ${i+1}" readonly value="${esc(url)}">
        ${button('copy','复制链接',i)}</div>`).join('');
      const settings=l.host?`<div class="lan-settings">
        <div><b>电脑难度</b>${Object.entries(diffNames).map(([k,v])=>`<button data-act="room-diff" data-k="${k}" aria-pressed="${o.difficulty===k}">${esc(v)}</button>`).join('')}</div>
        <div><b>备战时间</b>${[45,60,90].map(n=>`<button data-act="room-time" data-n="${n}" aria-pressed="${o.prepSeconds===n}">${n} 秒</button>`).join('')}</div>
        </div>`:'';
      return `<section class="lan-box">
        <div class="lan-row"><div>${ico('people',24)} 已入座 <strong>${l.names.length} / 8</strong></div>
          <div>房间码 <strong class="lan-digits">${esc(l.code)}</strong></div></div>
        <div class="lan-seats">${seats}</div>
        <div class="lan-share"><h3>邀请好友 <small>只分享给同一私人网络内的好友</small></h3>
          <div class="lan-links retain-scroll">${links||'<p>未找到可分享的地址，请检查房主电脑的局域网连接。</p>'}</div>
        </div>${settings}
        <div class="lan-actions">${button('leave','离开房间')}
          ${l.host?mainButton('start',ico('pvp',23)+' 开始对局'):'<span class="lan-wait">等待房主开始对局…</span>'}</div>
        <p class="lan-help">${l.host?'请等好友全部入座再开局。':'开局后自动进入棋盘。'}空席由电脑补齐，开局后不能加入。</p>
      </section>`;
    }
  }
  C.Room=Room;
})(globalThis.Folio);
