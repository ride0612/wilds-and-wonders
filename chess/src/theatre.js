/* An exhibition uses the same fight, tape, skinned rigs and effects as a round.
 * Its teams never enter a campaign, a shop, matchmaking or a save slot. */
(function(C){
  'use strict';
  const {$,ico,asset,esc}=C.V;
  const {mix,clamp,ease}=C.space;
  const seed=20261218;
  const scenery=[
    ['court','枫庭','grove'],['dawn','破晓','sun'],['night','月夜','luna'],
    ['snow','风雪','snow'],['fire','火船','flame']
  ];
  // Board slots are in each owner's own coordinates. Frozen regression
  // fixtures in tests/ have their own lists and compare exact event digests.
  const bouts=[
    {name:'火照连营',count:9,arena:'fire',highlight:1.38,
      a:[[1,'wolf'],[3,'warden'],[5,'page'],[8,'swift'],[15,'frost'],[18,'shen'],[21,'rime'],[24,'lyra'],[26,'moon']],
      b:[[1,'knight'],[3,'lion','clock'],[5,'oak','bell'],[12,'thorn'],[16,'solar','clock'],[18,'ember','spring'],
         [21,'halo','spring'],[23,'sage'],[26,'falcon','book']]},
    {name:'夜渡交锋',count:3,arena:'night',highlight:6.2,
      a:[[9,'wolf'],[11,'warden'],[24,'moon']],b:[[12,'oak'],[8,'thorn'],[22,'sage']]}
  ];
  function performanceTape(n){
    const match=bouts[n],g=C.newCampaign({seed});
    for(const [p,team,side] of [[g.players[0],match.a,'A'],[g.pve,match.b,'B']]){
      p.board.fill(null);p.bench.fill(null);p.level=match.count===3?6:9;
      for(const [slot,id,...items] of team)p.board[slot]={uid:side+slot,id,star:2,items};
    }
    return new C.Tape(C.fight(g.players[0],g.pve,seed,true));
  }

  // Plan a smooth camera path from the recorded positions. A symmetric window
  // anticipates movement and plays identically after a seek or a rate change.
  // Never advance or rewind the real battle to frame a shot.
  const wide={x:800,y:340,zoom:1.075},hz=10;
  function constrain(x,y,zoom){
    const w=800/zoom,h=364/zoom;
    return {x:clamp(x,w+1,1599-w),y:clamp(y,h-14,744-h),zoom};
  }
  function planCamera(data){
    const t=new C.Tape(data),raw=[],bounds=[];
    const deaths=C.BattleStrip.defeats(t);
    const cast=data.events.filter(e=>e.type==='cast');
    for(let i=0;i<=Math.ceil(t.total*hz);i++){
      t.seek(i/hz);
      let left=1600,right=0,top=728,bottom=0;
      for(const u of t.list){
        if(u.deathAt>=0&&t.time-u.deathAt>.47)continue;
        const p=t.at(u.uid),y=p.y-(p.lift||0);
        const size=p.size*C.space.scale(u);
        left=Math.min(left,p.x-1.23*size);right=Math.max(right,p.x+1.23*size);
        top=Math.min(top,y-size*1.84-14);bottom=Math.max(bottom,p.y+size*.53);
      }
      bounds.push(left>right?bounds.at(-1):{left,right,top,bottom});
      if(left>right){raw.push(raw.at(-1)||wide);continue;}
      const z=clamp(Math.min(1496/(right-left),685/(bottom-top)),1.075,2.38);
      let x=(left+right)/2,y=(top+bottom)/2,mag=z;
      const k=deaths.find(e=>e.t>t.time-.56&&e.t<t.time+1.22);
      if(k){
        const a=t.at(k.from),b=t.at(k.to);
        const weight=clamp(1-Math.abs(t.time-k.t+.19)/1.03);
        const target=clamp(Math.min(1320/(Math.abs(a.x-b.x)+300),713/(Math.abs(a.y-b.y)+200)),z,3.18);
        const amount=ease(clamp(weight*1.7));
        x=mix(x,(a.x+b.x)/2,amount);y=mix(y,(a.y+b.y)/2-55,amount);mag=mix(z,target,amount);
      }else{
        let x0=0,y0=0,w=0;
        for(const e of cast){
          const a=clamp(1-Math.abs(t.time-e.t-.24)/.74);
          if(!a)continue;
          const from=t.at(e.uid),to=t.at(e.target)||from;
          x0+=a*(from.x+to.x)/2;y0+=a*((from.y+to.y)/2-55);w+=a;
        }
        if(w>0){const q=.24*clamp(w);x=mix(x,x0/w,q);y=mix(y,y0/w,q);mag=mix(z,Math.min(2.18,z+.36),q);}
      }
      raw.push(constrain(x,y,mag));
    }
    return raw.map((p,i)=>{
      let x=0,y=0,z=0,s=0;
      for(let j=-10;j<=10;++j){
        const a=raw[clamp(i+j,0,raw.length-1)],w=1+Math.cos(Math.PI*j/11);
        x+=w*a.x;y+=w*a.y;z+=w*a.zoom;s+=w;
      }
      const duel=constrain(x/s,y/s,z/s);
      const box=bounds[i];
      if(!box)return {duel,team:wide};
      // Give the camera a little lead before a leap. Coverage of the full
      // formation takes priority over the killer's close shot in team mode.
      let {top,bottom,left,right}=box;
      for(let j=Math.max(0,i-3);j<=Math.min(bounds.length-1,i+4);j++){
        const q=bounds[j];if(!q)continue;
        top=Math.min(top,q.top);bottom=Math.max(bottom,q.bottom);
        left=Math.min(left,q.left);right=Math.max(right,q.right);
      }
      const zoom=clamp(Math.min(duel.zoom,1460/(right-left),662/(bottom-top)),1.035,2.36);
      const cx=clamp(mix((left+right)/2,duel.x,.21),right-759/zoom,left+759/zoom);
      const cy=clamp(mix((top+bottom)/2,duel.y,.21),bottom-342/zoom,top+342/zoom);
      return {duel,team:constrain(cx,cy,zoom)};
    });
  }
  // Average the *ratio* of adjacent magnifications. Moving the same
  // distance in either direction then takes the same amount of screen time.
  function glide(points,radius){
    return points.map((_,i)=>{
      let x=0,y=0,log=0,sum=0;
      for(let j=-radius;j<=radius;j++){
        const p=points[clamp(i+j,0,points.length-1)],w=1+Math.cos(j*Math.PI/(radius+1));
        x+=w*p.x;y+=w*p.y;log+=w*Math.log(p.zoom);sum+=w;
      }
      return constrain(x/sum,y/sum,Math.exp(log/sum));
    });
  }
  function smoothPath(frames){
    const team=glide(frames.map(f=>f.team),7),duel=glide(frames.map(f=>f.duel),6);
    return frames.map((_,i)=>[wide,team[i],duel[i]]);
  }
  // Follow a tapped actor. Leave room in the direction of the attack and
  // ease back to the surviving team once the actor has fallen. Build on a
  // separate playback head so even a backwards seek keeps the same framing.
  function followPath(data,uid,track){
    const t=new C.Tape(data),centres=[],boxes=[];
    for(let i=0;i<track.length;i++){
      t.seek(i/hz);
      const u=t.units.get(uid),p=t.at(uid),q=t.at(u.focus)||p;
      const height=p.size*C.space.scale(u),lift=p.lift||0;
      boxes.push(u.deathAt<0?{top:p.y-lift-height*1.88,bottom:p.y-lift+height*.45}:null);
      const x=p.x+clamp((q.x-p.x)*.39,-117,117);
      const dy=clamp((q.y-p.y+(lift-(q.lift||0)))*.38,-37,37);
      const y=p.y-lift-height*.71+dy*.68;
      const z=clamp(674/(2.32*height+1.6*Math.abs(dy)+lift*.91),1.63,3.37);
      const back=track[i][1],fade=u.deathAt<0?0:ease(clamp((t.time-u.deathAt-.31)/1.47));
      // Pull out first so the pan travels a shorter distance in the viewport.
      const out=fade+.42*fade*(1-fade);
      centres.push(constrain(mix(x,back.x,fade),mix(y,back.y,fade),z*(back.zoom/z)**out));
    }
    // Smoothing the centre alone makes a tall jump outrun the camera:
    // the hat hits the top edge on the way up and the boots are lost on
    // landing. Measure both ends against the actual smoothed camera.
    const path=glide(centres,7);
    const limits=path.map((p,i)=>{
      const box=boxes[i];
      if(!box)return p;
      const reach=Math.max(p.y-box.top,box.bottom-p.y);
      // Fast travel consumes more of the vertical margin between 10 Hz
      // knots. Reserve another 24 px at full extension.
      const halfHeight=318-24*ease(clamp((reach-123)/76));
      return {...p,zoom:clamp(halfHeight/reach,1.055,p.zoom)};
    });
    // Propagate safe magnifications in both directions. Pull back before
    // a crossing, then ease in again without a sudden zoom on touchdown.
    const rate=Math.exp(.49/hz);
    for(let i=1;i<limits.length;i++)limits[i].zoom=Math.min(limits[i].zoom,limits[i-1].zoom*rate);
    for(let i=limits.length-2;i>=0;i--)limits[i].zoom=Math.min(limits[i].zoom,limits[i+1].zoom*rate);
    const lens=glide(limits,3);
    return glide(path.map((p,i)=>constrain(p.x,p.y,lens[i].zoom)),2);
  }
  function cubic(a,b,c,d,f){
    return b+.5*f*((c-a)+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));
  }
  const format=t=>t.toFixed(2);
  const button=(key,label,icon,cls='')=>`<button type="button" class="${cls}" data-film="${key}" aria-label="${label}" title="${label}">${ico(icon,24)}</button>`;
  class Theatre{
    constructor(a){
      this.a=a;this.active=this.demo=false;
      this.root=$('theatre');
      this.root.addEventListener('click',e=>{
        const btn=e.target.closest('button[data-film]');
        if(btn&&!btn.disabled)this.command(btn.dataset.film);
      });
      this.root.addEventListener('input',e=>{
        if(e.target.id==='filmSeek')this.seek(e.target.valueAsNumber);
      });
      $('field').addEventListener('click',e=>{
        if(!this.active)return;
        if(this.picker){this.sceneMenu(false);return;}
        const field=$('field').getBoundingClientRect(),l=this.a.board.lens;
        const x=l.x+((e.clientX-field.left)/field.width-.5)*1600/l.zoom;
        const y=l.y+((e.clientY-field.top)/field.height-.5)*728/l.zoom;
        this.follow(this.a.board.hitFighter(x,y)?.uid);
      });
    }
    get tape(){return this.a.board.tape;}
    get canSeek(){return this.demo||this.a.review;}
    get paused(){return this.demo?this.still:this.a.paused;}
    get speed(){return this.demo?this.rate:this.a.slow?.rate||this.a.settings.speed;}
    follow(uid){
      const u=this.tape.units.get(uid);
      if(!u||this.lock?.uid===uid){
        if(!this.lock)return;
        this.lock=null;
      }else{
        this.lock={uid,name:C.heroes[u.id].name,path:followPath(this.tape.data,uid,this.track)};
      }
      this.changeShot();
    }
    changeShot(){
      const from=this.a.board.lens,t=this.tape.time;
      this.blend=null;
      if(!this.paused&&from&&this.a.settings.motion){
        const to=this.targetShot(t),travel=Math.hypot(from.x-to.x,from.y-to.y);
        const stops=Math.abs(Math.log(to.zoom/from.zoom));
        const seconds=clamp(.23+.00058*travel*Math.sqrt(from.zoom*to.zoom)+.376*stops,.23,.88);
        this.blend={from,t,duration:seconds*this.speed};
      }
      this.draw();
    }
    camera(t){
      const shot=this.targetShot(t),b=this.blend;
      if(!b||t<b.t||t>=b.t+b.duration)return shot;
      const p=ease(clamp((t-b.t)/b.duration)),start=b.from;
      const k=Math.log(shot.zoom/start.zoom),z=start.zoom*Math.exp(k*p);
      // Travel inversely to magnification so panning in a close shot costs
      // the same number of screen pixels as panning in the wide shot.
      const q=Math.abs(k)<1e-6?p:Math.expm1(-k*p)/Math.expm1(-k);
      return constrain(mix(start.x,shot.x,q),mix(start.y,shot.y,q),z);
    }
    targetShot(t){
      if(!this.tracking&&!this.lock)return wide;
      const f=clamp(t*hz,0,this.track.length-1),i=Math.floor(f);
      const at=j=>this.lock?this.lock.path[j]:this.track[j][this.tracking];
      const a=at(Math.max(i-1,0)),b=at(i),c=at(Math.min(i+1,this.track.length-1)),d=at(Math.min(i+2,this.track.length-1));
      const n=f-i;
      return constrain(cubic(a.x,b.x,c.x,d.x,n),cubic(a.y,b.y,c.y,d.y,n),cubic(a.zoom,b.zoom,c.zoom,d.zoom,n));
    }
    enter(n=0){
      const a=this.a;
      if(this.active||a.pages.current||a.game&&!a.combat)return;
      this.demo=!a.game;
      if(!this.demo&&!this.tape)return;
      this.active=true;this.tracking=a.settings.motion?1:0;
      this.clean=this.demo;this.rate=1;this.muted=a.settings.muted;
      this.returnFocus=document.activeElement;
      a.hud.clearTip();a.input.cancelDrag();
      $('stage').dataset.theatre='on';
      $('match').hidden=false;$('home').hidden=true;this.root.hidden=false;
      if(this.demo){
        this.previousCourt={weather:a.board.weather,art:document.documentElement.style.getPropertyValue('--court')};
        this.start(n);
      }else this.mount();
    }
    setCourt(id){
      const b=this.a.board;
      document.documentElement.style.setProperty('--court','url("'+asset(id+'.webp')+'")');
      b.weather=id;b.lighting();
    }
    sceneName(){
      const btn=this.controls.scenery;
      const [,label,icon]=scenery.find(([id])=>id===this.a.board.weather);
      btn.innerHTML=ico(icon,23)+'<span>'+label+'</span>'+ico('next',14);
      btn.title='切换景色　L 轮换';
      btn.setAttribute('aria-label','切换景色，当前'+label);
      btn.removeAttribute('aria-busy');
      if(this.picker)for(const option of this.picker.querySelectorAll('[aria-pressed]')){
        option.setAttribute('aria-pressed',String(option.dataset.film==='scene-'+this.a.board.weather));
      }
    }
    // A choice temporarily takes the place of the title bar. Keep the whole
    // playing field visible, including its back row, at every camera scale.
    sceneMenu(open){
      const btn=this.controls.scenery;
      if(!btn||open===!!this.picker)return;
      btn.setAttribute('aria-expanded',String(open));
      if(!open){
        this.picker.remove();this.picker=null;
        btn.focus({preventScroll:true});
        return;
      }
      const panel=this.picker=document.createElement('div');
      panel.className='film-scenes';
      panel.setAttribute('role','group');panel.setAttribute('aria-label','切换演武景色');
      panel.innerHTML=`<button type="button" data-film="sceneExit">${ico('back',24)} 返回</button>
        <h2>棋盘景色</h2>
        <div>${scenery.map(([id,name])=>`<button type="button" data-film="scene-${id}" aria-pressed="${id===this.a.board.weather}">
          <img alt="" src="${esc(asset(id+'.webp'))}"><span>${name}</span></button>`).join('')}</div>
        <small><kbd>L</kbd> 轮换</small>`;
      this.root.querySelector('.film-head').append(panel);
      panel.querySelector('[aria-pressed=true]').focus({preventScroll:true});
    }
    async chooseScene(id){
      if(!this.active||!this.demo||!scenery.some(s=>s[0]===id))return false;
      this.sceneMenu(false);
      this.pendingScene=null;
      const btn=this.controls.scenery;
      if(this.a.board.weather===id){btn.removeAttribute('aria-busy');return true;}
      // Decode first. A slow decode must never overwrite a newer selection,
      // a different bout or the player's own board after leaving the show.
      const request=this.pendingScene={id};
      btn.setAttribute('aria-busy','true');
      try{
        const img=new Image();
        img.src=asset(id+'.webp');
        await img.decode();
      }catch{
        if(this.pendingScene===request){
          this.pendingScene=null;btn.removeAttribute('aria-busy');
          this.a.toast('景色载入失败，已保留原景色',true);
        }
        return false;
      }
      if(this.pendingScene!==request)return false;
      this.pendingScene=null;
      this.setCourt(id);
      this.sceneName();
      this.draw();
      return true;
    }
    start(n){
      if(!this.demo||!bouts[n])return;
      const a=this.a,b=a.board,match=bouts[n];
      this.which=n;this.still=false;this.end=false;
      this.pendingScene=this.picker=null;
      this.setCourt(match.arena);
      document.documentElement.style.setProperty('--background','var(--court)');
      // The six-actor performance can afford the gallery's embroidered rigs.
      b.combat(performanceTape(n),match.count===3);
      b.cueOpening(.28);
      a.audio.scene('combat');
      this.mount();
    }
    mount(){
      const a=this.a,t=this.tape;
      this.blend=this.lock=null;
      this.track=smoothPath(planCamera(t.data));
      this.marks=new C.BattleStrip(t,true).marks;
      this.lastCue=null;this.lastButtons=null;this.lastTime=-1;
      const demo=this.demo,canSeek=this.canSeek;
      this.root.innerHTML=`
        <header class="film-head">
        <div class="film-left">
        <button type="button" data-film="back" aria-label="${demo?'返回大厅':'退出观战'}">${ico('back',25)} ${demo?'大厅':'返回'}</button>
        <h2>${demo?'演武场':a.review?'战斗回放':'观战'}</h2>
        ${demo?bouts.map((b,i)=>`<button type="button" class="film-mode" data-film="bout${i}" aria-pressed="${i===this.which}">${b.name}<small>${b.count}v${b.count}</small></button>`).join(''):''}
        </div>
        <div class="film-score" aria-label="存活人数"><span>我方</span><b id="filmBlue"></b>${ico('pvp',26)}<b id="filmRed"></b><span>敌方</span></div>
        <div class="film-options">
          ${demo?'<button type="button" data-film="scenery" aria-expanded="false" aria-keyshortcuts="L"></button>':''}
          <button type="button" data-film="camera" aria-pressed="${!!this.tracking}" title="切换镜头 C　点选好汉可单独跟拍">${ico('scout',25)}<span></span></button>
          <button type="button" data-film="clean" aria-pressed="${!this.clean}" title="显示或隐藏血条和装备">${ico('health',23)}<span></span></button>
          ${button('mute','切换声音','sound')}${button('full','全屏','full')}
        </div></header>
        <footer class="film-foot">
          <div class="film-call" id="filmCall"></div>
          <div class="film-controls">
           ${canSeek?button('restart','从头播放','roll'):''}
           ${button('pause','暂停','pause','film-pause')}
           <button type="button" data-film="speed" title="切换速度"></button>
           <time id="filmTime"></time>
           <div class="film-track"><div><i></i>${this.marks.filter(m=>m.kind==='pvp').map(m=>`<b class="film-mark side-${m.side}" style="left:${100*m.t/t.total}%"></b>`).join('')}</div>
           <input type="range" id="filmSeek" aria-label="观战进度" min="0" max="${t.total.toFixed(3)}" value="0" step=".01" ${canSeek?'':'disabled'}></div>
           <time>${format(t.total)} 秒</time>
           <button type="button" class="film-main" data-film="special"></button>
          </div>
        </footer>`;
      this.seekBar=$('filmSeek');this.call=$('filmCall');
      this.controls=Object.fromEntries([...this.root.querySelectorAll('[data-film]')].map(x=>[x.dataset.film,x]));
      if(demo)this.sceneName();
      if(!this.demo&&a.review&&!this.marks.some(m=>m.kind==='pvp'))this.controls.special.hidden=true;
      a.board.stageView=this;
      this.draw();this.controls.back.focus({preventScroll:true});
      a.frame=performance.now();
    }
    draw(){
      this.a.board.draw(this.a.clock);
      this.sync(true);
    }
    sync(force=false){
      if(!this.active)return;
      const t=this.tape,time=t.time,c=this.controls,full=this.a.isFull();
      const buttons=[this.paused,this.speed,this.tracking,this.lock?.uid,this.clean,this.muted,full,this.end].join('|');
      if(buttons!==this.lastButtons){
        this.lastButtons=buttons;
        const p=c.pause,icon=this.end?'roll':this.paused?'play':'pause';
        p.innerHTML=ico(icon,27);p.title=this.end?'重新播放':this.paused?'继续':'暂停';
        p.setAttribute('aria-label',p.title);
        c.speed.textContent=this.speed+'×';
        c.speed.setAttribute('aria-label','切换速度，当前 '+this.speed+' 倍');
        c.camera.setAttribute('aria-pressed',String(!!(this.tracking||this.lock)));
        c.camera.querySelector('span').textContent=this.lock?'跟拍 · '+this.lock.name:['全景','跟拍','特写'][this.tracking];
        c.camera.title=this.lock?'解除跟拍 C　或点空地返回':'切换镜头 C　点选好汉可单独跟拍';
        c.clean.setAttribute('aria-pressed',String(!this.clean));
        c.clean.querySelector('span').textContent=this.clean?'无血条':'血条';
        c.mute.innerHTML=ico(this.muted?'muted':'sound',24);
        c.mute.setAttribute('aria-label',this.muted?'开启声音':'静音');
        c.full.innerHTML=ico(full?'shrink':'full',23);
        c.full.setAttribute('aria-label',full?'退出全屏':'全屏');
        c.special.innerHTML=ico(this.demo||this.canSeek?'time':'speed',21)+(this.demo?'慢看名场面':this.canSeek?'半速回看':'跳过战斗');
      }
      if(!force&&Math.abs(time-this.lastTime)<.04&&!this.paused)return;
      this.lastTime=time;
      this.seekBar.value=String(time);
      const progress=(100*time/t.total).toFixed(3)+'%';
      this.seekBar.parentNode.style.setProperty('--time',progress);
      $('filmTime').textContent=format(time);
      let blue=0,red=0;
      for(const u of t.list)if(u.hp>0)u.side?red++:blue++;
      if($('filmBlue').textContent!==String(blue))$('filmBlue').textContent=blue;
      if($('filmRed').textContent!==String(red))$('filmRed').textContent=red;
      const mark=this.end?'end':this.marks.findLast(m=>m.t<=time&&time-m.t<.94&&m.kind==='pvp')||
        this.marks.findLast(m=>m.t<=time&&time-m.t<1.42)||'opening';
      if(mark===this.lastCue)return;
      this.lastCue=mark;
      const end=mark==='end',opening=mark==='opening';
      const title=end?(['我方胜出','敌方胜出'][t.data.winner]||'平分秋色'):opening?'两军交锋':mark.line;
      const desc=end?'演武结束':opening?'点选好汉单独跟拍':mark.desc;
      this.call.className='film-call'+(mark.side===1?' red':'');
      this.call.innerHTML=`<i>${ico(end?'flag':opening?'pvp':mark.kind,29)}</i><div><small>${esc(desc)}</small><b>${esc(title)}</b></div>`;
    }
    tick(dt){
      const t=this.tape;
      if(this.still)return;
      if(this.a.board.opening&&this.a.board.openingFrame(dt))return;
      t.step(dt,this.rate,this.stopAt??t.total,(...args)=>this.a.event(...args));
      if(t.time>=t.total){
        this.still=true;this.end=true;this.stopAt=null;
        if(t.data.winner>=0)this.a.audio.sfx(t.data.winner===0?'win':'loss');
      }
      else if(this.stopAt!=null&&t.time>=this.stopAt){
        this.still=true;this.stopAt=null;this.rate=this.previousRate;
      }
      this.a.clock+=dt;
      this.a.board.draw(this.a.clock,dt);this.sync();
    }
    seek(time,play=false){
      if(!this.canSeek||!Number.isFinite(time))return;
      this.blend=null;
      if(this.demo){
        if(this.stopAt!=null){this.rate=this.previousRate;this.stopAt=null;}
        this.a.board.opening=null;this.still=!play;
        this.tape.seek(time);this.end=this.tape.time>=this.tape.total;
        this.a.frame=performance.now();
      }else{
        this.a.seekReview(time);
        if(play)this.a.pause();
      }
      this.draw();
    }
    command(k){
      if(!this.active)return;
      const a=this.a,t=this.tape;
      if(this.demo){
        if(k==='scenery'){this.sceneMenu(!this.picker);return;}
        if(k==='sceneExit'){this.sceneMenu(false);return;}
        if(k.startsWith('scene-')){this.chooseScene(k.slice(6));return;}
        if(this.picker)this.sceneMenu(false);
      }
      switch(k){
        case 'back':this.close();return;
        case 'bout0':case 'bout1':
          if(this.stopAt!=null){this.rate=this.previousRate;this.stopAt=null;}
          this.start(Number(k.at(-1)));return;
        case 'pause':
          if(!this.demo)a.pause();
          else if(this.end){this.seek(0,true);return;}
          else this.still=!this.still;
          break;
        case 'restart':this.seek(0,true);return;
        case 'speed':{
          if(this.demo){
            const speeds=[.5,1,1.5,2];
            this.stopAt=null;
            this.rate=speeds[(speeds.indexOf(this.rate)+1)%speeds.length];
          }else a.speed();
          break;
        }
        case 'special':
          if(this.demo){
            const from=bouts[this.which].highlight;
            if(this.tracking&&a.settings.motion)this.tracking=this.which===1?2:1;
            this.seek(from,true);
            this.previousRate=this.rate;this.rate=.5;
            this.stopAt=from+(this.which===0?2.08:1.97);
          }else if(a.review){
            const m=this.marks.findLast(m=>m.kind==='pvp'&&m.t<=t.time)||this.marks.find(m=>m.kind==='pvp');
            if(m)a.watchStrike(m.index);
          }else{this.close();a.finish();return;}
          break;
        case 'mute':
          this.muted=!this.muted;a.audio.mix({muted:this.muted});
          break;
        case 'full':a.full().then(()=>{if(this.active)this.sync(true);});return;
        case 'camera':
          if(this.lock)this.lock=null;
          else this.tracking=(this.tracking+1)%3;
          this.changeShot();return;
        case 'clean':this.clean=!this.clean;this.draw();return;
        default:return;
      }
      this.sync(true);
    }
    key(e){
      const k=e.key.toLowerCase();
      if(k==='tab'||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
      if(this.demo&&k==='l'){
        e.preventDefault();if(e.repeat)return;
        const next=this.pendingScene?.id||this.a.board.weather;
        this.chooseScene(scenery[(scenery.findIndex(s=>s[0]===next)+1)%scenery.length][0]);return;
      }
      if(this.picker){
        if(k==='escape'){e.preventDefault();this.sceneMenu(false);return;}
        if(k===' '&&this.picker.contains(e.target))return;
        if(k==='arrowleft'||k==='arrowright'){
          e.preventDefault();
          const choices=[...this.picker.querySelectorAll('[aria-pressed]')];
          const i=choices.indexOf(document.activeElement),n=choices.length;
          choices[((i<0&&k==='arrowleft'?0:i)+(k==='arrowleft'?-1:1)+n)%n].focus({preventScroll:true});
          return;
        }
      }
      const key={escape:'back',v:'back',m:'mute',t:'speed',' ':'pause',p:'pause',c:'camera',h:'clean',r:'restart',s:'special'}[k];
      if(key){
        e.preventDefault();
        if(!e.repeat)this.command(key);
      }else if(k==='arrowleft'||k==='arrowright'){
        e.preventDefault();this.seek(this.tape.time+(k==='arrowleft'?-1:1));
      }else if(k===','||k==='.'){
        e.preventDefault();this.seek(this.tape.time+(k===','?-1:1)/60);
      }else if(k==='['||k===']'){
        e.preventDefault();
        const living=this.tape.list.filter(u=>u.deathAt<0);
        const i=living.findIndex(u=>u.uid===this.lock?.uid);
        if(living.length)this.follow(living[((i<0&&k==='['?0:i)+(k==='['?-1:1)+living.length)%living.length].uid);
      }
    }
    close(leaving=false){
      if(!this.active)return;
      const a=this.a,demo=this.demo;
      this.active=this.demo=false;
      this.pendingScene=this.picker=null;
      this.root.hidden=true;this.root.replaceChildren();
      this.blend=this.lock=this.track=this.controls=this.seekBar=this.call=this.marks=this.lastCue=null;
      this.stopAt=null;this.end=false;
      delete $('stage').dataset.theatre;
      a.board.stageView=null;a.board.setLens(null);
      a.audio.mix(a.settings);
      if(demo){
        document.documentElement.style.setProperty('--court',this.previousCourt.art);
        a.board.weather=this.previousCourt.weather;a.board.lighting();this.previousCourt=null;
        a.board.release();a.progress.refresh();a.hud.home();a.audio.scene('menu');
      }else if(!leaving){
        a.board.draw(a.clock);a.hud.live(true);
      }
      if(!leaving){
        const f=demo?document.querySelector('[data-act=exhibition]'):this.returnFocus;
        if(f?.isConnected)f.focus({preventScroll:true});
      }
      this.returnFocus=null;a.frame=performance.now();
    }
  }
  C.Theatre=Theatre;
})(globalThis.Folio);
