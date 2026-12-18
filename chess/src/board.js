/* Projected 7 × 8 arena. Native skinned models and the pre-rendered fallback use
 * the same foot anchors. Cards, effects and highlights never determine targeting. */
(function (C) {
  'use strict';
  const { $, asset, itemSrc }=C.V;
  const {points,point,slotAt,clamp,mix,seed,scale,ease,tau}=C.space;
  const {aura,alpha,star,stroke,ellipse,sigil,sparks,bubble,rand,text}=C.FX;
  const W=1600,H=728, sinPitch=Math.sin(37*Math.PI/180);
  const alt = p => p.size*1.46;
  const isBench = n=> n>=28 && n<37;
  const tagColor=star=>['','#ebf1ec','#91d9ff','#ffd251'][star];
  const sides=['#7ef0bd','#ff796d'];
  const gold='#ffe299', water='#97fff1', jade='#bcff95', blocked='#ff9d78';
  function diamond(g,x,y,w,h,c) {
    g.beginPath();g.moveTo(x,y-h);g.lineTo(x+w,y);g.lineTo(x,y+h);g.lineTo(x-w,y);g.closePath();
    g.fillStyle=c;g.fill();
  }
  function hex(g,x,y,rx,ry) {
    g.moveTo(x,y-ry);g.lineTo(x+rx,y-ry*.5);g.lineTo(x+rx,y+ry*.5);
    g.lineTo(x,y+ry);g.lineTo(x-rx,y+ry*.5);g.lineTo(x-rx,y-ry*.5);g.closePath();
  }
  // A foot-to-foot guide. It sits behind the figures, with the same end points
  // as hit testing. Keep the seal to the side, clear of the drag portrait.
  function route(g,from,to,t,c) {
    const {x,y}=point(from),dest=point(to),dx=dest.x-x,dy=dest.y-y;
    const arch=Math.min(56,Math.hypot(dx,dy)*.18);
    g.save();g.lineCap='round';
    g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+dx*.5,y+dy*.5-arch,dest.x,dest.y);
    g.strokeStyle='#04182491';g.lineWidth=5;g.stroke();
    g.setLineDash([8,8]);g.lineDashOffset=-t*32;g.lineWidth=2.4;g.strokeStyle=c;g.stroke();
    g.restore();
  }
  function targetSeal(g,slot,action,plates) {
    const p=point(slot),bench=isBench(slot);
    let x=p.x+(bench?41:p.rx*.78),y=p.y+(bench?13:14);
    if(!bench && plates.some(b=>Math.abs(x-b.x)<20+b.rx && Math.abs(y-b.y)<17+b.ry)){
      x=p.x-p.rx*.78;
      if(plates.some(b=>Math.abs(x-b.x)<20+b.rx && Math.abs(y-b.y)<17+b.ry))y-=22;
    }
    const c=action==='deny'?blocked:action==='swap'||action==='combine'?gold:water;
    g.save();g.lineCap=g.lineJoin='round';
    diamond(g,x,y,20,17,'#061724');diamond(g,x,y,18,15,c);diamond(g,x,y,16,13,'#10293c');
    if(action==='swap'){
      for(const d of [-1,1]){
        stroke(g,x-7*d,y-3*d,x+7*d,y-3*d,c,2);
        stroke(g,x+3*d,y-7*d,x+7*d,y-3*d,c,2);
      }
    }else if(action==='combine'){
      star(g,x,y,10,c,4,0,.39);
    }else if(action==='deny'){
      for(const d of [-1,1])stroke(g,x-5,y+5*d,x+5,y-5*d,c,2.6);
    }else if(action==='equip'){
      stroke(g,x-6,y,x-2,y+4,c,2.4);stroke(g,x-2,y+4,x+6,y-5,c,2.4);
    }else{
      stroke(g,x-6,y,x+6,y,c,2.2);stroke(g,x,y-6,x,y+6,c,2.2);
    }
    g.restore();
  }
  const cosPitch=Math.cos(37*Math.PI/180);
  function placeRig(rig,f,time,dt,extra=0){
    const root=rig.root;
    root.position.set(f.x-W/2,0,(f.y-H/2-f.lift-extra)/sinPitch);
    root.rotation.y=f.yaw;root.scale.setScalar(f.size);
    rig.pose({time,dt,walk:f.walk,stridePhase:f.stridePhase,attack:f.attack,cast:f.poseCast??f.cast,
      hit:f.hitImpulse??f.hit,hitLag:f.hitLag,hitSide:f.hitSide,hitBack:f.hitBack,
      dead:f.dying,seed:f.u.seed,win:f.win,actionWeight:f.actionWeight,chain:f.chain,exchange:f.exchange,cutPhase:f.cutPhase,
      turn:f.turn,land:f.land,air:f.air});
  }
  // Orthographic projection in the board's own coordinate system. The camera
  // transforms both canvas layers afterwards, including previously sampled tips.
  function projectEdges(rig) {
    const project=(hand,v)=>{
      const p=v.clone().applyMatrix4(hand.matrixWorld);
      return {x:W*.5+p.x,y:H*.5+p.z*sinPitch-p.y*cosPitch};
    };
    return rig.edges.map(({hand,guard,tip})=>[project(hand,guard),project(hand,tip)]);
  }
  class Board {
    constructor(settings) {
      this.settings=settings;
      this.g=$('ground').getContext('2d');this.fx=$('magic').getContext('2d');
      this.actors=new Map();this.stand=[];this.rendered=[];this.items={};this.sprites={};
      this.tape=null;this.clock=0;this.selected=-1;this.over=-1;this.drag=-1;
      this.focus=null;this.preview=null;this.flares=[];this.still=null;
      this.renderer=null;this.failed=false;this.stageView=null;this.lens=null;
      this.radiance=new C.BattleLight.Radiance();
      this.rescale();
    }
    init3D(){
      if(this.renderer || this.failed || !C.figure || !globalThis.THREE || this.settings.quality==='lite')return;
      try {
        const T=globalThis.THREE, cvs=$('world');
        const context=cvs.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance',premultipliedAlpha:true});
        if(!context)throw Error('WebGL 2 unavailable');
        this.renderer=new T.WebGLRenderer({canvas:cvs,context,alpha:true,antialias:true});
        this.renderer.setClearColor(0,0);this.renderer.outputColorSpace=T.SRGBColorSpace;
        this.scene=new T.Scene();
        this.cam=new T.OrthographicCamera(-W/2,W/2,H/2,-H/2,.1,3000);
        this.cam.position.set(0,1400*sinPitch,1400*Math.sqrt(1-sinPitch*sinPitch));this.cam.lookAt(0,0,0);
        this.lighting();
        cvs.addEventListener('webglcontextlost',e=>{
            e.preventDefault();this.failed=true;cvs.hidden=true;this.clearActors();this.invalidate();
        });
        cvs.addEventListener('webglcontextrestored',()=>{this.failed=false;this.reconcile();this.rescale();});
        this.rescale();
      }catch(err){this.failed=true;$('world').hidden=true;console.warn('改用离线棋子图层',String(err));}
    }
    prepareSurface(){
      if(this.shadowField||!this.g)return;
      this.shadowField=new C.ShadowField(W,H,sinPitch);
      if(this.settings.quality!=='lite'){
        this.shadowField.prepare(this.g);
        C.CourtLight.prepare();
      }
    }
    lighting(){
      this.still=null;
      this.spriteLight=new WeakMap();
    }
    rescale(){
      this.still=null;
      const ratio=clamp(Math.max(1,(devicePixelRatio||1)*Math.min(innerWidth/1600,innerHeight/900)),1,1.8);
      const resolution=this.settings.quality==='high'?Math.max(1.2,ratio):1;
      for(const g of [this.g,this.fx]){
        g.canvas.width=Math.round(W*resolution);g.canvas.height=Math.round(H*resolution);
        g.setTransform(g.canvas.width/W,0,0,g.canvas.height/H,0,0);
      }
      if(this.renderer){
        const dpr=this.settings.quality==='high'?Math.max(1.5,ratio):1;
        this.renderer.setPixelRatio(dpr);this.renderer.setSize(W,H,false);
      }
      $('world').hidden=!this.active3D();
      // Canvas resizing clears every layer, even when playback is paused.
      if(this.tape)this.draw(this.clock);
    }
    active3D(){return this.renderer && !this.failed && this.settings.quality!=='lite';}
    invalidate(){
      this.still=null;
      // Newly loaded fallback sprites must also appear on a paused replay.
      if(!this.tape || this.pendingFrame)return;
      const clock=this.clock;
      this.pendingFrame=requestAnimationFrame(()=>{
        this.pendingFrame=null;
        if(this.tape && clock===this.clock)this.draw(clock);
      });
    }
    image(src){
      const a=new Image();
      a.onload=()=>this.invalidate();
      a.src=src;
      return a;
    }
    clearActors(keepMeshes=false){
      for(const v of this.actors.values())v.dispose();
      this.actors.clear();
      if(!keepMeshes)this.pool?.clear();
    }
    // Give the browser a chance to present the assembled board before
    // consuming a jump or a wind-up. This is local, before replay time
    // zero. A missing image or a slow device cannot hold the fight open.
    cueOpening(minimum=.125){
      this.opening={minimum,elapsed:0,settled:0,draws:0};
    }
    openingFrame(dt){
      const o=this.opening;
      if(!o||!this.tape||this.tape.time>0){this.opening=null;return false;}
      o.elapsed+=dt;
      const loading=this.cels&&[...this.cels.sheets.values()].some(i=>!i.ready&&!i.failed);
      o.settled=dt>1/30||loading?0:o.settled+dt;
      if(o.elapsed>=.56||o.elapsed>=o.minimum&&o.settled>=.072&&o.draws>=3){
        this.opening=null;
        return false;
      }
      // Reuse the opening pose for the first canvas composites. A late
      // texture also invalidates the board independently while paused.
      if(o.draws++<13||dt>1/30)this.draw(this.clock);
      return true;
    }
    release(keepMeshes=false) {
      this.opening=null;
      this.showcase=false;
      this.strike=null;this.stageView=null;this.setLens(null);
      this.still=this.captions=null;
      const hadScene=!!(this.tape||this.stand.length);
      this.clearActors(keepMeshes);
      this.cels?.dispose();
      this.stand=[];this.rendered=[];this.flares=[];this.tape=this.cels=null;
      this.player=this.foe=null;
      if(hadScene&&this.renderer&&!this.failed)this.renderer.clear();
    }
    reconcile() {
      this.init3D();
      if(!this.active3D()){
        this.clearActors();
        if(C.sheets)(this.cels??=new C.Cels.Studio()).prime(this);
        return;
      }
      this.cels?.dispose();this.cels=null;
      this.pool??=new C.BoardMeshes();
      const group=this.tape?this.tape.list.concat(this.stand.map(k=>k.u)):this.stand.map(k=>k.u);
      const detail=!!this.showcase&&this.settings.quality==='high';
      // Take the incoming meshes before retiring the outgoing ones so the
      // latter cannot evict data we already know we need for this plan.
      const uids=new Set();
      for(const u of group){
        uids.add(u.uid);
        let obj=this.actors.get(u.uid);
        if(obj && (obj.id!==u.id||obj.detail!==detail)){obj.dispose();obj=null;}
        if(obj)continue;
        const rig=C.figure(u.id,{pool:this.pool,detail});rig.id=u.id;rig.detail=detail;this.scene.add(rig.root);
        rig.mat=rig.root.children[0].material;
        // All actors use one WebGL program, including their last 420 ms.
        // Changing transparent/needsUpdate on the first fallen actor forced
        // the GPU driver to compile another program in the middle of a hit.
        rig.mat.transparent=true;
        rig.mat.blending=THREE.NoBlending;
        C.BattleLight.bind(rig);
        // Submit the first material while we are still assembling the rest
        // of the lineup. Reading program status on the first draw can block
        // on the driver if it receives both commands together.
        if(!this.renderer.info.programs.length){
          this.renderer.compile(rig.root,this.cam,this.scene);
          C.CourtLight.prepare(this.renderer);
          this.prepareSurface();
          this.renderer.getContext().flush();
        }
        this.actors.set(u.uid,rig);
      }
      for(const [uid,model] of this.actors)if(!uids.has(uid)){model.dispose();this.actors.delete(uid);}
    }
    plan(p,foe,snap=false) {
      this.opening=null;
      this.showcase=false;
      this.strike=null;
      this.still=null;
      const previous=new Map(this.rendered.map(f=>[f.u.uid,f]));
      this.tape=null;this.stand=[];this.player=p;this.foe=foe;
      for(const actor of this.actors.values())actor.trailTape=actor.past=null;
      const add=(owner,unit,slot,side)=>{
        if(!unit)return;
        const s=C.stats(unit,owner), pt=point(slot,side),slotId=side?slot+100:slot;
        const u={...unit,slot:slotId,side,seed:seed(unit.uid),maxHp:s.hp,hp:s.hp,mana:s.startMana,maxMana:s.mana,shield:s.shield};
        const old=snap?null:previous.get(u.uid);
        const dest={u,...pt,size:pt.size*scale(u),yaw:pt.x<800?.43:-.43,
          attack:-1,cast:-1,dying:-1,hit:0,walk:0,win:0,stun:0,lift:0,bench:isBench(slotId)};
        if(old && (Math.abs(old.x-pt.x)>1||Math.abs(old.y-pt.y)>1))dest.transition={from:old,start:this.clock};
        this.stand.push(dest);
      };
      p.board.forEach((v,i)=>add(p,v,i,0));p.bench.forEach((v,i)=>add(p,v,i+28,0));
      if(foe)foe.board.forEach((v,i)=>add(foe,v,i,1));
      this.reconcile();this.targets();
    }
    combat(tape,showcase=false) {
      this.opening=null;
      this.showcase=showcase;
      this.strike=null;
      this.selected=this.over=this.drag=-1;this.focus=this.preview=null;
      this.stand=this.stand.filter(k=>k.bench);this.flares=[];
      this.tape=tape;
      this.reconcile();this.targets();
    }
    targets(){
      $('targets').innerHTML=this.tape?'':points.slice(28).map((d,i)=>{
        const u=C.unitAt(this.player,i),name=u?C.heroes[u.id].name:'空位';
        const desc=(i>=28?'备战席 '+(i-27):'第 '+(1+Math.floor(i/7))+' 排 第 '+(1+i%7)+' 格')+' '+name;
        return `<button class="tile-access" data-act="slot" data-n="${i}" aria-label="${desc}" style="left:${d.x-d.rx*.86}px;top:${d.y-26}px;width:${d.rx*1.72}px;height:49px"></button>`;
      }).join('');
    }
    celebrate(uid,type){
      this.flares.push({uid,type,t:this.clock});
    }
    hit(x,y,placing=false) {
      if(!placing){
        let pick=-1,best=Infinity;
        // Prefer the body centre when a front model overlaps a rear hex.
        for(const f of this.rendered){
          if(f.dying>=0 || f.u.slot===this.drag)continue;
          const w=f.bench?43:f.size*.54, h=f.bench?43:f.size*.88;
          const d=((x-f.x)/w)**2+((y-f.y+alt(f)*.45)/h)**2;
          if(d<=1.04 && d<best){pick=f.u.slot??-1;best=d;}
        }
        if(pick!==-1)return pick;
      }
      return slotAt(x,y,false);
    }
    hitFighter(x,y) {
      let best=.96,unit=null;
      for(const f of this.rendered){
        if(f.dying>=0||f.bench)continue;
        const d=((x-f.x)/(f.size*.58))**2+((y-f.y+f.lift+alt(f)*.47)/(f.size*.91))**2;
        if(d<best){unit=f.u;best=d;}
      }
      return unit;
    }
    // Read-only formation preview. For a component, rate the finished item
    // rather than the ingredient. A full loadout may still accept a combine.
    forecast(){
      const p=this.player, over=this.over;
      if(this.tape || !p)return {chosen:-1,origin:-1};
      const item=this.drag<0 && this.preview?p.bag.indexOf(this.preview):-1;
      const chosen=item>=0?-1:this.drag>=0?this.drag:this.selected;
      const unit=C.unitAt(p,chosen),target=C.unitAt(p,over);
      const swapOnly=isBench(chosen) && p.board.filter(Boolean).length>=p.level;
      let offers=null,action=null;
      if(item>=0){
        offers=[];
        for(const {u} of this.stand)if(!u.side){
          const q=C.equipPreview(p,item,u.slot);
          offers[u.slot]={...q,preferred:q.ok && C.fitItem(q.item,u.id)>=8/9};
        }
        if(over>=0 && over<37){
          const q=offers[over];
          action=!q?.ok?'deny':q.combined?'combine':'equip';
        }
      }else if(unit && over>=0 && over<37 && over!==chosen){
        action=target?'swap':swapOnly && !isBench(over)?'deny':'move';
      }
      const origin=unit && action && action!=='deny'?over:chosen;
      return {chosen,swapOnly,action,offers,origin,range:unit?C.heroes[unit.id].range:0};
    }
    ground(t,frames,view) {
      const {chosen,swapOnly,offers,action,origin,range}=view;
      const g=this.g,moving=chosen>=0,grid=this.settings.grid;
      const pulse=.5+.5*Math.sin(t*4);
      g.save();g.lineJoin='round';
      if (!this.tape) {
        // Batch unchanged cells, especially on the default 56-tile board.
        const layer=(start,end,test,fill,line,width)=>{
          g.beginPath();
          for(let i=start;i<end;i++){
            if(test && !test(i))continue;
            const p=points[i];
            hex(g,p.x,p.y,p.rx*.973,p.ry*.975);
          }
          g.fillStyle=fill;g.fill();g.lineWidth=width;g.strokeStyle=line;g.stroke();
        };
        if(grid){
          layer(0,28,null,'#b34a4308','#e9dbc822',1.25);
          layer(28,56,null,'#07425111',swapOnly||offers?'#cefff32a':'#cefff370',1.25);
        }
        if(moving){
          layer(28,56,swapOnly?i=>this.player.board[i-28]:null,'#095e745c','#71ede2bc',1.8);
          if(origin>=0 && origin<28){
            const reach=i=>C.distance(origin+28,i)<=range;
            layer(0,28,reach,'#e777473e','#ffde99cc',1.8);
            layer(28,56,i=>(!swapOnly||this.player.board[i-28])&&reach(i),'#68ffca35','#a2ffcebc',1.7);
          }
        }
        if(offers){
          layer(28,56,i=>offers[i-28]?.ok,'#087f894d','#8af1e4c9',1.8);
          layer(28,56,i=>offers[i-28]?.preferred,'#aadf5332',jade,2.5);
        }
        for(const j of [chosen,this.over]){
          if(j<0 || j>=28)continue;
          const p=point(j),own=j===chosen;
          const c=own?gold:action==='deny'?blocked:action==='combine'||action==='swap'?gold:water;
          aura(g,p.x,p.y,p.rx*1.4,c,.49,.6);
          g.beginPath();hex(g,p.x,p.y,p.rx*.973,p.ry*.975);
          g.fillStyle=action==='deny'&&!own?'#c62e2859':alpha(c,own?.32:.24);g.fill();
          g.strokeStyle='#0a2334b0';g.lineWidth=5;g.stroke();
          g.strokeStyle=c;g.lineWidth=3;g.stroke();
          g.beginPath();hex(g,p.x,p.y,p.rx*.871,p.ry*.865);
          g.strokeStyle=alpha(c,.9);g.lineWidth=1.5;g.stroke();
          if(chosen===this.over)break;
        }
        const y=(points[22].y+points[29].y)/2;
        const edge=g.createLinearGradient(297,0,1303,0);
        edge.addColorStop(0,'#ffe29000');edge.addColorStop(.22,'#ffe7af9c');edge.addColorStop(.5,'#fff5c860');edge.addColorStop(.78,'#ffe7af9c');edge.addColorStop(1,'#ffe29000');
        g.setLineDash([5,6]);stroke(g,300,y,1300,y,edge,1.6);g.setLineDash([]);
        for (const x of [320,1280]){diamond(g,x,y,8,5,'#634523');diamond(g,x,y,6,3,'#ffe3ac');}
      }
      if(!this.stageView)this.bench(g,chosen,offers,action);
      if(moving && (action==='swap'||action==='move'))route(g,chosen,this.over,t,action==='swap'?gold:water);
      this.radiance.ground(g);
      this.shadows(g,frames,chosen,action,offers,pulse,t);
      g.restore();
    }
    bench(g,chosen,offers,action){
      // Stepped bench in the lower stone apron.
      const grad=g.createLinearGradient(0,630,0,705);
      grad.addColorStop(0,'#142231bc');grad.addColorStop(1,'#041221f7');
      const path=(x,y,w,h,s)=>{
        g.beginPath();g.moveTo(x+s,y);g.lineTo(x+w-s,y);g.lineTo(x+w,y+h*.78);g.lineTo(x+w-8,y+h);g.lineTo(x+8,y+h);g.lineTo(x,y+h*.78);g.closePath();
      };
      path(290,627,1020,79,22);g.fillStyle=grad;g.fill();g.strokeStyle='#e5c187e3';g.lineWidth=1.6;g.stroke();
      for(let i=0;i<9;i++){
        const d=point(i+28),hl=this.over===i+28,active=chosen===i+28,has=this.player?.bench[i];
        const q=offers?.[i+28],match=has && this.focus===has.id;
        const c=hl&&action==='deny'?blocked:active||match?gold:q?.preferred?jade:hl||q?.ok?water:has?'#ccaf75':'#95b6b9';
        path(d.x-53,634,106,64,8);
        g.lineWidth=(hl||active||match||q?.preferred)?2.4:1.1;g.strokeStyle=alpha(c,hl||has||active?.98:.58);g.stroke();
        g.fillStyle=hl||active||match||q?.preferred?alpha(c,.29):i%2?'#29455469':'#0c223080';g.fill();
        if(!has) {
          diamond(g,d.x,664,13,6.9,alpha(c,.4));
          diamond(g,d.x,664,10,5,'#122337');
          diamond(g,d.x,664,5,2.5,alpha(c,.8));
          stroke(g,d.x-34,664,d.x-17,664,alpha(c,.5),1);
          stroke(g,d.x+34,664,d.x+17,664,alpha(c,.5),1);
        }
      }
    }
    shadows(g,frames,chosen,action,offers,pulse,t){
      if(!frames.length)return;
      this.shadowField??=new C.ShadowField(W,H,sinPitch);
      this.shadowField.draw(g,this,frames,chosen);
      for (const f of frames){
        const {u,x,y,size}=f, dying=clamp(f.dying),s=size*.52;
        if(this.strike&&(this.strike.from===u.uid||this.strike.to===u.uid)){
          // Only in a selected replay. These ground rings leave the normal
          // combat silhouettes, floating numbers and HP bars unobstructed.
          const source=this.strike.from===u.uid,c=source?gold:sides[u.side];
          g.save();
          aura(g,x,y,s*1.95,c,.36,.44);
          ellipse(g,x,y,s+12,s*.415+6,null,'#041724d9',6);
          if(!source)g.setLineDash([11,4]);
          ellipse(g,x,y,s+12,s*.415+6,null,c,3.5);
          for(const k of [-1,1])diamond(g,x+k*(s+13),y,6,5,c);
          g.restore();
        }
        g.save();g.globalAlpha=(f.lift>0?.58:1)*(1-dying);
        if(!f.bench && (!this.tape || f.dying<0)){
          const color=u.boss?'#ff9762':sides[u.side];
          if(u.boss){
            sigil(g,{x,y},s+10,t*.56,'#ff7b43',8);
            aura(g,x,y,s*1.54,'#fb5028',.32+.18*pulse,.44);
          }
          const focus=!u.side && this.focus && (C.heroes[u.id].traits.includes(this.focus)||this.focus===u.id);
          const selected=u.slot!==undefined && (u.slot===chosen||u.slot===this.over);
          const recommend=offers?.[u.slot]?.preferred;
          if(focus||selected||recommend) {
            const tint=selected&&action==='deny'?blocked:recommend?jade:gold;
            sigil(g,{x,y},s+6,t*.9,tint,6);
            aura(g,x,y,s*1.4,tint,.36+.18*pulse,.44);
          }
          C.ShadowField.seal(g,x,y,s,color,tagColor(u.star),u.star||1,focus||selected||recommend||u.boss);
        }
        g.restore();
      }
    }
    models(frames,time,dt,chosen) {
      const usd=this.active3D();
      if(usd)for(const obj of this.actors.values())obj.root.visible=false;
      for(const f of frames) {
        if(f.dying===1)continue;
        const {u,x,y,size,lift,yaw}=f;
        const selected=u.slot!==undefined && (u.slot===chosen || u.slot===this.over);
        const fade=1-clamp((f.dying-.49)/.51), liftY=lift+(selected?5:0);
        if(usd) {
          const obj=this.actors.get(u.uid); if(!obj)continue;
          const {root,mat}=obj;
          root.visible=true;
          placeRig(obj,f,time,dt,selected?5:0);
          mat.blending=fade<1?THREE.NormalBlending:THREE.NoBlending;
          mat.opacity=fade;
          const highlight=f.hit*(f.dying<0?.086:.023)+(selected?.085:0);
          const flare=u.boss?.065+.03*Math.sin(time*3):0;
          mat.emissive.setRGB(highlight+flare,highlight*.78,highlight*.58+flare*.34);
          C.CourtLight.dress(mat,this.weather,x,y,f.bench);
          this.radiance.illuminate(obj,f);
        }else{
          const back=Math.cos(yaw)<0,key=u.id+(back?'-back':'-front');
          const img=f.cel?null:(this.sprites[key] ||= this.image(asset('pawns/'+key+'.webp')));
          if(!f.cel&&(!img.complete||!img.naturalWidth))continue;
          const g=this.g,w=size*2.56;
          g.save();g.translate(x,y-liftY);
          if(f.cel?C.Cels.flipped(f):(Math.sin(yaw)<0)!==back)g.scale(-1,1);
          g.globalAlpha=fade;
          if(f.cel)C.Cels.draw(g,f);
          else{
            const sprite=f.bench?img:C.CourtLight.sprite(img,this.weather,this.spriteLight);
            g.drawImage(sprite,-w*.5,-w*.76,w,w);
          }
          g.restore();
        }
      }
      if(usd)this.renderer.render(this.scene,this.cam);
    }
    bladeEdges(uid,time) {
      if(!this.active3D()){
        const tape=this.tape,u=tape?.units.get(uid);
        if(!this.cels||!u)return null;
        const t=Number.isFinite(time)?clamp(time,0,tape.total):tape.time;
        return this.cels.project(tape.motionAt(u,t),t);
      }
      const actor=this.actors.get(uid);
      if(!actor?.edges)return null;
      if(!Number.isFinite(time))return actor.root.visible?projectEdges(actor):null;
      const tape=this.tape,u=tape?.units.get(uid);
      if(!u)return null;
      time=clamp(time,0,tape.total);
      // The effect supplies canonical times relative to release. Sampling
      // only those knots is independent of playback rate and seek direction.
      if(actor.trailTape!==tape){
        actor.trailTape=tape;
        actor.past=new Map();
      }
      const past=actor.past;
      if(past.has(time))return past.get(time);
      const sample=actor.sampler();
      placeRig(sample,tape.motionAt(u,time),time,0);
      sample.root.updateMatrixWorld(true);
      const result=projectEdges(sample);
      if(past.size>=36)past.delete(past.keys().next().value);
      past.set(time,result);
      return result;
    }
    plateLayout(frames,plates) {
      const bars=[];
      for(const f of frames){
        if(f.dying>=0)continue;
        const {u,x,y,lift}=f;
        const w=f.bench?56:u.boss?105:u.star===3?86:75;
        const gear=this.settings.items!==false?u.items.length:0;
        const n=u.star||1,l=Math.round(x)-Math.round(w/2),left=l-16-(n-1)*11,right=l+w+2;
        let top=f.bench?607:Math.max(gear||u.boss?88:66,Math.floor(y-alt(f)-lift-10));
        // Frames are in back-to-front order. Account for rank stars and
        // item rows as well as the health bars on moving fighters.
        if(!f.bench)for(const a of bars){
          if(a.f.bench || left>a.right+2 || right<a.left-2)continue;
          const gap=u.boss||(gear && l+gear*20>a.left && l<a.right)?37:18;
          if(Math.abs(top-a.top)<gap)top=a.top+gap;
        }
        bars.push({f,x:Math.round(x),top,w,gear,l,n,left,right});
        if(plates&&!f.bench){
          plates.push({x:(left+right)/2,y:top+5,rx:(right-left)/2,ry:8});
          if(gear)plates.push({x:l+gear*10,y:top-12,rx:gear*10,ry:10});
          if(u.boss)plates.push({x,y:top-14,rx:19,ry:10});
        }
      }
      return bars;
    }
    bars(g,frames,t,plates,clean=false) {
      // Bubbles share the exact moving body centre. Only tiny HUD lettering
      // benefits from snapping to whole pixels, especially in a moving shot.
      for(const f of frames){
        if(f.dying>=0)continue;
        const {u,x,y,size,lift}=f;
        if(this.tape && u.shield>0 && !f.bench)bubble(g,x,y-size*.77-lift,size*.75,'#80dfff');
        if(f.stun>0) {
          for(let j=0;j<3;j++){
            const a=t*5+j*tau/3;
            const k=this.lens?.zoom||1;
            star(g,x+Math.cos(a)*24*k,y-lift-size*1.35+Math.sin(a)*7*k,8*k,'#ffed7e',5,a*.6,.55);
          }
        }
      }
      if(clean)return;
      const bars=this.plateLayout(this.lens?frames.filter(f=>f.y-f.lift>0&&f.y-f.lift-f.size*1.65<H&&f.x>=0&&f.x<=W):frames,plates);
      for(const {f,x,w,l,top,n,gear,left,right} of bars){
        const {u}=f;
        const hue=tagColor(u.star);
        if(!f.bench) {
          const green=!u.side;
          // One ink plate for rank and gauges. Cut only the outer corners
          // so the first and last pixels of each gauge stay unobstructed.
          g.beginPath();
          g.moveTo(left+4,top-2);g.lineTo(right,top-2);g.lineTo(right,top+10);
          g.lineTo(right-3,top+13);g.lineTo(left,top+13);g.lineTo(left,top+2);
          g.closePath();g.fillStyle='#141f1eea';g.fill();
          g.fillStyle='#c9a96e';
          g.fillRect(left+4,top-2,l-left-8,1);g.fillRect(l-3,top+1,1,9);g.fillRect(right-11,top+12,8,1);
          g.fillStyle=green?'#153c34':'#3f211e';g.fillRect(l,top,w,7);
          if(f.trail>u.hp) {g.fillStyle='#fdd18e';g.fillRect(l,top,w*clamp(f.trail/u.maxHp),7);}
          const hp=Math.round(w*clamp(u.hp/u.maxHp));
          g.fillStyle=green?'#49d19c':'#ed5744';g.fillRect(l,top,hp,7);
          g.fillStyle=green?'#acffda':'#ffae92';g.fillRect(l,top,hp,2);
          if(u.shield>0){
            const q=w*clamp(u.shield/u.maxHp);
            g.fillStyle='#c6f7ff';g.fillRect(l+Math.min(hp,w-q),top,q,7);
          }
          g.fillStyle='#13242990';
          const count=clamp(Math.floor(u.maxHp/135),4,14);
          for(let j=1;j<count;j++)g.fillRect(l+Math.round(j*w/count),top,1,7);
          g.fillStyle='#173654';g.fillRect(l,top+8,w,3);
          g.fillStyle='#62bdff';g.fillRect(l,top+8,Math.round(w*clamp(u.mana/u.maxMana)),3);
        }
        const yStar=top+5;
        for(let j=0;j<n;j++){
          const xs=f.bench?x+(j-(n-1)/2)*13:l-9-11*j;
          star(g,xs,yStar,8.6,'#14201f',5,0,.48);
          star(g,xs,yStar,6.3,hue,5,0,.5);
        }
        if (u.boss)text(g,'首领',x,top-14,16,'#ffce83');
        if(gear){
          const px=f.bench?17:18;
          u.items.forEach((id,j)=>{
            const a=this.items[id] ||= this.image(itemSrc(id));
            if(!a.complete||!a.naturalWidth)return;
            const xx=f.bench?Math.round(x+(j-u.items.length/2)*(px+2)):l+j*(px+2);
            const yy=f.bench?681:top-px-3;
            g.fillStyle='#172021';g.fillRect(xx-1,yy-1,px+2,px+2);
            g.drawImage(a,xx,yy,px,px);
            g.strokeStyle=C.items[id].color;g.lineWidth=.9;g.strokeRect(xx+.5,yy+.5,px-1,px-1);
          });
        }
      }
    }
    ambience(t) {
      if(this.settings.motion===false||this.settings.quality==='lite')return;
      const g=this.g;g.save();
      for(let i=0;i<31;i++){
        const x=(rand(i*5)*1680+t*9)%1680-40;
        const y=(rand(i*17)*705+7400-t*(4+rand(i+14)*8))%740;
        const s=rand(i*11+4),o=.12+.68*(.5+.5*Math.sin(i+1.8*t));
        const c=i%2?'#fff8b7':'#e7ffff';
        aura(g,x,y,5+6*s,c,o*.46);star(g,x,y,1+s*3,alpha(c,o),4,t*.4+i);
      }
      const snow=this.weather==='snow',fire=this.weather==='fire',night=this.weather==='night';
      for(let j=0;j<(snow?91:fire?46:night?0:18);j++){
        const q=(t*(.047+rand(j+5)*.078)+rand(j+11))%1;
        let x=rand(j+65)*515+q*(246+rand(j)*312)+24*Math.sin(6*q+j),y=-16+q*597+Math.sin(t+j)*19;
        if(snow){x=rand(j+12)*1900-320*q+13*Math.sin(t+j);y=q*712;}
        if(fire){x=(j%2?1280:0)+rand(j+50)*315+42*Math.sin(t+j);y=(1-q)*553;}
        g.save();g.translate(x,y);g.rotate(q*14+j);g.globalAlpha=clamp(3-3*q)*.9;
        if(snow)ellipse(g,0,0,1+2*rand(j),1.7,'#effaffbb');
        else if(fire)ellipse(g,0,0,1+rand(j),3,j%2?'#ffdc82':'#ff7733');
        else ellipse(g,0,0,5+2*rand(j),1+2*Math.abs(Math.cos(j+t)),this.weather==='dawn'?'#fff3ec':j%2?'#df693c':'#ebc183');
        g.restore();
      }
      for(const [x,y] of [[125,542],[1517,584],[326,53],[1279,55]]){
        aura(g,x,y,42,'#58fffd',.27+.22*Math.sin(t*3+y));
      }
      g.restore();
    }
    // Render the rig again at the selected camera scale. The same projection
    // drives the painted board, foot shadows, blade anchors and impact layer.
    setLens(l){
      const old=this.lens,cam=this.cam;
      if(!l&&!old)return;
      this.lens=l;
      const {x,y,zoom}=l||{x:W/2,y:H/2,zoom:1};
      if(cam){
        cam.left=x-W/2-W*.5/zoom;cam.right=x-W/2+W*.5/zoom;
        cam.top=H/2-y+H*.5/zoom;cam.bottom=H/2-y-H*.5/zoom;
        cam.updateProjectionMatrix();
      }
      $('court').style.transform=l?`translate3d(${W/2-x*zoom}px,${H/2-y*zoom}px,0) scale(${zoom})`:'';
    }
    draw(time,dt=0) {
      this.clock=time;
      const tape=this.tape,t=tape?tape.time:time;
      // Once a 2D planning frame has settled there is nothing to animate.
      // Sprite and item load events, a new plan and rescaling invalidate it.
      if(!tape && this.settings.quality==='lite' && !this.flares.length && !this.stand.some(f=>f.transition)){
        const next=[this.over,this.drag,this.selected,this.preview,this.focus,this.settings.grid,this.settings.items,this.player?.level,this.weather];
        if(this.still && next.every((v,i)=>v===this.still[i]))return;
        this.still=next;
      }else this.still=null;
      const stage=this.stageView;
      const frames=stage?[]:this.stand.map(k=>{
        if(!k.transition)return k;
        const f=clamp((time-k.transition.start)/.25);
        if (f===1){k.transition=null;return k;}
        const old=k.transition.from,a=ease(f);
        return {...k,x:mix(old.x,k.x,a),y:mix(old.y,k.y,a),lift:20*Math.sin(Math.PI*f),walk:.72,size:mix(old.size,k.size,a)};
      });
      if(tape)for(const u of tape.list)frames.push(tape.frame(u));
      this.rendered=frames.sort((a,b)=>a.y-b.y);
      const g=this.g,fx=this.fx;
      g.clearRect(0,0,W,H);fx.clearRect(0,0,W,H);
      const lens=stage?.camera(t);
      this.setLens(lens||null);
      if(lens)for(const ctx of [g,fx]){
        ctx.save();ctx.translate(W/2,H/2);ctx.scale(lens.zoom,lens.zoom);ctx.translate(-lens.x,-lens.y);
      }
      this.ambience(t);
      this.radiance.sample(tape,this.settings.quality,this.settings.motion!==false);
      const view=this.forecast();
      // The transparent WebGL canvas sits above the ground canvas. Submit
      // its pose first so cast shadows use these exact joints even on seek.
      const skinned=this.active3D();
      if(skinned)this.models(frames,t,dt,view.chosen);
      else if(tape&&C.sheets)(this.cels??=new C.Cels.Studio()).prepare(this,frames,t);
      this.ground(this.settings.motion===false||this.settings.quality==='lite'?0:t,frames,view);
      if(!skinned)this.models(frames,t,dt,view.chosen);
      if(tape) C.FX.drawFX(g,fx,tape,this.settings.quality!=='high',(uid,time)=>this.bladeEdges(uid,time),this.settings.motion!==false);
      if(lens){g.restore();fx.restore();}
      const plates=view.action?[]:null;
      const barFrames=lens?frames.map(f=>({...f,x:W/2+(f.x-lens.x)*lens.zoom,
        y:H/2+(f.y-lens.y)*lens.zoom,size:f.size*lens.zoom,lift:f.lift*lens.zoom})):frames;
      this.bars(fx,barFrames,t,plates,stage?.clean);
      if(view.action)targetSeal(fx,this.over,view.action,plates);
      if(tape&&!stage){
        if(this.captions?.data!==tape.data || this.captions.items!==this.settings.items){
          this.captions={data:tape.data,items:this.settings.items,
            positions:C.FX.captionLayout(tape.data,(frames,mask)=>this.plateLayout(frames,mask))};
        }
        C.FX.combatText(fx,tape,this.settings.numbers,this.captions.positions);
      }
      for(const flare of this.flares) {
        const f=frames.find(k=>k.u.uid===flare.uid);if(!f)continue;
        const q=clamp((time-flare.t)/1.06),{x,y,size}=f,merge=flare.type==='merge', color=merge?'#ffe784':'#8ffff4';
        C.FX.pulse(g,f,color,q,merge?93:62);
        sparks(fx,x,y-size*.45,color,q,merge?28:14,merge?99:68,77,true);
        aura(fx,x,y-size*.63,72,color,1-q*2.4);
        if(merge && q<.92){
          fx.save();fx.globalAlpha=clamp((.92-q)*4);
          for(let i=0;i<f.u.star;i++){
            const a=(i-(f.u.star-1)*.5)*31,b=y-alt(f)-9-31*ease(clamp(q*2));
            star(fx,x+a,b,18,'#6a3f12',5,0,.48);
            star(fx,x+a,b,15,'#ffda56',5,0,.47);
            star(fx,x+a,b,9,'#fff3ae',5,0,.52);
          }
          fx.restore();
        }
      }
      this.flares=this.flares.filter(k=>time-k.t<1.1);
    }
  }
  C.Board=Board;
})(globalThis.Folio);
