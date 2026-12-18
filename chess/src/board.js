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
  const getImage=src=>{const a=new Image();a.src=src;return a;};
  function diamond(g,x,y,w,h,c) {
    g.beginPath();g.moveTo(x,y-h);g.lineTo(x+w,y);g.lineTo(x,y+h);g.lineTo(x-w,y);g.closePath();
    g.fillStyle=c;g.fill();
  }
  function hex(g,x,y,rx,ry) {
    g.beginPath();g.moveTo(x,y-ry);g.lineTo(x+rx,y-ry*.5);g.lineTo(x+rx,y+ry*.5);
    g.lineTo(x,y+ry);g.lineTo(x-rx,y+ry*.5);g.lineTo(x-rx,y-ry*.5);g.closePath();
  }
  class Board {
    constructor(settings) {
      this.settings=settings;
      this.g=$('ground').getContext('2d');this.fx=$('magic').getContext('2d');
      this.actors=new Map();this.stand=[];this.rendered=[];this.items={};this.sprites={};
      this.tape=null;this.clock=0;this.selected=-1;this.over=-1;this.drag=-1;
      this.focus=null;this.preview=null;this.flares=[];this.lastDraw=-1;this.pin=null;
      this.renderer=null;this.failed=false;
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
        this.scene.add(new T.HemisphereLight(0xfff6e7,0x8996bd,1.9));
        const key=new T.DirectionalLight(0xfff1da,2.05), rim=new T.DirectionalLight(0xb8deff,1.66);
        key.position.set(-3,5,4);rim.position.set(2,3,-4);
        this.scene.add(key,rim);this.key=key;this.rim=rim;
        this.lighting();
        cvs.addEventListener('webglcontextlost',e=>{e.preventDefault();this.failed=true;cvs.hidden=true;});
        cvs.addEventListener('webglcontextrestored',()=>{this.failed=false;this.rescale();});
        this.rescale();
      }catch(err){this.failed=true;$('world').hidden=true;console.warn('改用离线棋子图层',String(err));}
    }
    lighting(){
      if(!this.key)return;
      const tones=({fire:[0xffe9c9,0xff9865],night:[0xe0efff,0x91ccff],snow:[0xf2f6ff,0xafd6ff],dawn:[0xfff0d1,0xffdb9f]})[this.weather]||[0xfff1da,0xb8deff];
      this.key.color.setHex(tones[0]);this.rim.color.setHex(tones[1]);
    }
    rescale(){
      const ratio=clamp(Math.max(1,(devicePixelRatio||1)*Math.min(innerWidth/1600,innerHeight/900)),1,1.8);
      const resolution=this.settings.quality==='high'?Math.max(1.2,ratio):1;
      for(const g of [this.g,this.fx]){
        g.canvas.width=Math.round(W*resolution);g.canvas.height=Math.round(H*resolution);
        g.setTransform(g.canvas.width/W,0,0,g.canvas.height/H,0,0);
      }
      if(this.renderer){
        const dpr=this.settings.quality==='high'?Math.max(1.26,ratio):.9;
        this.renderer.setPixelRatio(dpr);this.renderer.setSize(W,H,false);
      }
      $('world').hidden=!this.active3D();
    }
    active3D(){return this.renderer && !this.failed && this.settings.quality!=='lite';}
    release() {
      for(const v of this.actors.values())v.dispose();
      this.actors.clear();this.stand=[];this.rendered=[];this.flares=[];this.tape=null;
      if(this.renderer&&!this.failed)this.renderer.clear();
    }
    reconcile() {
      this.init3D();
      const group=this.tape?this.tape.list.concat(this.stand.map(k=>k.u)):this.stand.map(k=>k.u);
      const uids = new Set(group.map(u=>u.uid));
      for(const [uid,model] of this.actors)if(!uids.has(uid)){model.dispose();this.actors.delete(uid);}
      if(!this.active3D())return;
      for(const u of group){
        let obj=this.actors.get(u.uid);
        if(obj && obj.id!==u.id){obj.dispose();obj=null;}
        if(obj)continue;
        const rig=C.figure(u.id);rig.id=u.id;this.scene.add(rig.root);
        rig.mat=rig.root.children[0].material;
        this.actors.set(u.uid,rig);
      }
    }
    plan(p,foe,snap=false) {
      const previous=new Map(this.rendered.map(f=>[f.u.uid,f]));
      this.tape=null;this.stand=[];this.player=p;this.foe=foe;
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
    combat(tape) {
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
        const d=((x-f.x)/(f.size*.58))**2+((y-f.y+alt(f)*.47)/(f.size*.91))**2;
        if(d<best){unit=f.u;best=d;}
      }
      return unit;
    }
    ground(t,frames) {
      const g=this.g, moving=this.drag!==-1 || this.selected!==-1, grid=this.settings.grid;
      const chosen=this.drag!==-1?this.drag:this.selected;
      const u=chosen>=0?C.unitAt(this.player,chosen):null;
      const range=u?C.heroes[u.id].range:0;
      const pulse=.5+.5*Math.sin(t*4);
      g.save();g.lineJoin='round';
      if(!this.tape && (moving || grid || this.preview!==null || this.over!==-1)){
        const eligible=new Set(frames.filter(f=>!f.u.side && !f.bench).map(f=>f.u.slot));
        for(let i=0;i<56;i++){
          const p=points[i],j=i-28, enemy=j<0;
          if(enemy && !moving && !grid)continue;
          const hl=(!enemy && j===this.over);
          const own=(!enemy && j===chosen);
          const r=chosen>=0 && chosen<28 && range && C.distance(chosen+28,i)<=range;
          let fill=enemy?'#b34a4308':'#07425111',line=enemy?'#e9dbc822':'#cefff370',weight=1.25;
          if(!enemy && moving){fill=eligible.has(j)?'#00989956':'#0d788786';line='#78f6f5cc';weight=1.75;}
          if(r){fill=enemy?'#ed8d6047':'#2ffbc755';line=enemy?'#ffe1a9b0':'#a4ffcecc';}
          if(hl||own){
            fill=own?'#ffda784c':moving?'#4fffd99a':'#96fbeb48';line=own?'#ffe296':'#bafcff';weight=3.2;
            aura(g,p.x,p.y,p.rx*1.4,own?'#ffde81':'#98f8ed',.64,.6);
          }
          if(!moving && !grid && !hl)continue;
          hex(g,p.x,p.y,p.rx*.973,p.ry*.975);
          g.fillStyle=fill;g.fill();g.lineWidth=weight;g.strokeStyle=line;g.stroke();
          if((hl||own) && !enemy){
            hex(g,p.x,p.y,p.rx*.875,p.ry*.872);
            g.lineWidth=1;g.strokeStyle=line;g.stroke();
          }
        }
      }
      if (!this.tape) {
        const y=(points[22].y+points[29].y)/2;
        const edge=g.createLinearGradient(297,0,1303,0);
        edge.addColorStop(0,'#ffe29000');edge.addColorStop(.22,'#ffe7af9c');edge.addColorStop(.5,'#fff5c860');edge.addColorStop(.78,'#ffe7af9c');edge.addColorStop(1,'#ffe29000');
        g.setLineDash([5,6]);stroke(g,300,y,1300,y,edge,1.6);g.setLineDash([]);
        for (const x of [320,1280]){diamond(g,x,y,8,5,'#634523');diamond(g,x,y,6,3,'#ffe3ac');}
      }
      // Stepped bench in the lower stone apron.
      const grad=g.createLinearGradient(0,630,0,705);
      grad.addColorStop(0,'#142231bc');grad.addColorStop(1,'#041221f7');
      const path=(x,y,w,h,s)=>{
        g.beginPath();g.moveTo(x+s,y);g.lineTo(x+w-s,y);g.lineTo(x+w,y+h*.78);g.lineTo(x+w-8,y+h);g.lineTo(x+8,y+h);g.lineTo(x,y+h*.78);g.closePath();
      };
      path(290,627,1020,79,22);g.fillStyle=grad;g.fill();g.strokeStyle='#e5c187e3';g.lineWidth=1.6;g.stroke();
      const occupied=new Set(frames.filter(f=>f.bench).map(f=>f.u.slot));
      for(let i=0;i<9;i++){
        const d=point(i+28), hl=this.over===i+28,active=chosen===i+28,has=occupied.has(i+28);
        const c=hl?'#b8ffef':active?'#ffc565':has?'#ccaf75':'#95b6b9';
        path(d.x-53,634,106,64,8);
        g.lineWidth=(hl||active)?2:1.1;g.strokeStyle=alpha(c,hl||has||active?.98:.58);g.stroke();
        g.fillStyle=hl?'#46ded16e':active?'#b9894366':i%2?'#29455469':'#0c223080';g.fill();
        if(!has) {
          diamond(g,d.x,664,13,6.9,alpha(c,.4));
          diamond(g,d.x,664,10,5,'#122337');
          diamond(g,d.x,664,5,2.5,alpha(c,.8));
          stroke(g,d.x-34,664,d.x-17,664,alpha(c,.5),1);
          stroke(g,d.x+34,664,d.x+17,664,alpha(c,.5),1);
        }
      }
      for (const f of frames){
        const {u,x,y,size}=f, dying=clamp(f.dying),s=size*.52;
        g.save();g.globalAlpha=(f.lift>0?.58:1)*(1-dying);
        aura(g,x+8,y-4,s*1.56,'#06191f',.63,.43);
        ellipse(g,x-1,y,s*.82,s*.286,'#07152065');
        if(!f.bench && (!this.tape || f.dying<0)){
          const color=u.boss?'#ff9762':sides[u.side];
          if(u.boss){
            sigil(g,{x,y},s+10,t*.56,'#ff7b43',8);
            aura(g,x,y,s*1.54,'#fb5028',.32+.18*pulse,.44);
          }
          const focus=this.focus && (C.heroes[u.id].traits.includes(this.focus)||this.focus===u.id);
          const selected=u.slot!==undefined && (u.slot===chosen||u.slot===this.over);
          const recommend=!u.side && this.preview && C.fitItem(this.preview,u.id)>.87;
          if(focus||selected||recommend) {
            sigil(g,{x,y},s+6,t*.9,recommend?'#c2ff99':'#ffe5a1',6);
            aura(g,x,y,s*1.4,'#ffe483',.36+.18*pulse,.44);
          }
          ellipse(g,x,y,s,s*.415,alpha(color,.13),alpha('#082239',.64),4.2);
          ellipse(g,x,y,s,s*.415,null,alpha(color,.97),2.3);
          if (u.star>1||u.boss)ellipse(g,x,y,s+5,s*.415+2,null,tagColor(u.star),1.45);
          if(!this.tape){
            for(const m of [-1,1])diamond(g,x+m*s,y,5,3,selected?'#fff8b9':color);
          }
        }
        g.restore();
      }
      g.restore();
    }
    models(frames,time,dt) {
      const usd=this.active3D();
      if(usd)for(const obj of this.actors.values())obj.root.visible=false;
      for(const f of frames) {
        if(f.dying===1)continue;
        const {u,x,y,size,lift,yaw}=f;
        const selected=u.slot!==undefined && (u.slot===this.selected || u.slot===this.over);
        const fade=1-clamp((f.dying-.49)/.51), liftY=lift+(selected?5:0);
        if(usd) {
          const obj=this.actors.get(u.uid); if(!obj)continue;
          const {root,mat}=obj;
          root.visible=true;
          root.position.set(x-W/2,0,(y-H/2-liftY)/sinPitch);
          root.rotation.y=yaw;root.scale.setScalar(size);
          if(mat.transparent!==(fade<1)){mat.transparent=fade<1;mat.needsUpdate=true;}
          mat.opacity=fade;
          const highlight=f.hit*.52+(selected?.16:0);
          const flare=u.boss?.065+.03*Math.sin(time*3):0;
          mat.emissive.setRGB(highlight+flare,highlight*.78,highlight*.58+flare*.34);
          obj.pose({time,dt,walk:f.walk,attack:f.attack,cast:f.cast,hit:f.hit,dead:f.dying,seed:u.seed,win:f.win});
        }else{
          const back=Math.cos(yaw)<0,key=u.id+(back?'-back':'-front');
          const img=this.sprites[key] ||= getImage(asset('pawns/'+key+'.webp'));
          if(!img.naturalWidth)continue;
          const g=this.g,w=size*2.56;
          g.save();g.translate(x,y-liftY);
          if((Math.sin(yaw)<0)!==back)g.scale(-1,1);
          g.globalAlpha=fade;
          g.drawImage(img,-w*.5,-w*.76,w,w);g.restore();
        }
      }
      if(usd)this.renderer.render(this.scene,this.cam);
    }
    bars(g,frames,t) {
      const bars=[];
      for(const f of frames){
        if(f.dying>=0)continue;
        const {u,x,y,size,lift}=f;
        if(this.tape && u.shield>0 && !f.bench)bubble(g,x,y-size*.77-lift,size*.75,'#80dfff');
        if(f.stun>0) {
          for(let j=0;j<3;j++){
            const a=t*5+j*tau/3;
            star(g,x+Math.cos(a)*24,y-size*1.35+Math.sin(a)*7,8,'#ffed7e',5,a*.6,.55);
          }
        }
        const w=f.bench?56:u.boss?105:u.star===3?86:75;
        const clearance=(u.items.length&&this.settings.items!==false)||u.boss;
        let top= Math.max(clearance?88:66,Math.floor(y-alt(f)-lift-10));
        if(f.bench)top=607;
        const bottom=y-3;
        bars.push({f,x:Math.round(x),top,w,bottom,y});
      }
      // Headplates of diagonally adjacent fighters may meet. Nudge just enough
      // to leave both teams' health visible, without moving the model underneath.
      bars.sort((a,b)=>a.y-b.y);
      for(let i=0;i<bars.length;i++){
        const b=bars[i], {f,x,w}=b,{u}=f;
        for(let j=Math.max(0,i-6);j<i;j++){
          const a=bars[j];
          if(!f.bench&&!a.f.bench&&Math.abs(x-a.x)<w+8&&Math.abs(b.top-a.top)<22)b.top=a.top+23;
        }
        const top=b.top,l=x-Math.round(w/2);
        const hue=tagColor(u.star);
        if(!f.bench) {
          const green=!u.side;
          g.fillStyle='#020e19';g.fillRect(l-2,top-2,w+4,15);
          g.fillStyle=green?'#113e36':'#3b1b25';g.fillRect(l,top,w,7);
          if(f.trail>u.hp) {g.fillStyle='#fdd18e';g.fillRect(l,top,w*clamp(f.trail/u.maxHp),7);}
          const hp=Math.round(w*clamp(u.hp/u.maxHp));
          g.fillStyle=green?'#37d482':'#ea4d4c';g.fillRect(l,top,hp,7);
          g.fillStyle=green?'#98ffb9':'#ffaaa0';g.fillRect(l,top,hp,2);
          if(u.shield>0){
            const q=w*clamp(u.shield/u.maxHp);
            g.fillStyle='#c6f7ff';g.fillRect(l+Math.min(hp,w-q),top,q,7);
          }
          g.fillStyle='#0b192e88';
          const count=clamp(Math.floor(u.maxHp/135),4,14);
          for(let j=1;j<count;j++)g.fillRect(l+Math.round(j*w/count),top,1,7);
          g.fillStyle='#153059';g.fillRect(l,top+8,w,3);
          g.fillStyle='#55b4ff';g.fillRect(l,top+8,Math.round(w*clamp(u.mana/u.maxMana)),3);
        }
        const n=u.star || 1, yStar=f.bench?top+5:top+5;
        if (!f.bench) {
          g.fillStyle='#0a1827f5';g.fillRect(l-16-(n-1)*11,top-2,15+(n-1)*11,15);
        }
        for(let j=0;j<n;j++){
          const xs=f.bench?x+(j-(n-1)/2)*13:l-9-11*j;
          star(g,xs,yStar,8.6,'#132131',5,0,.48);
          star(g,xs,yStar,6.3,hue,5,0,.5);
        }
        if (u.boss)text(g,'首领',x,top-14,16,'#ffce83');
        if (this.settings.items!==false && u.items.length){
          const px=f.bench?17:18;
          u.items.forEach((id,j)=>{
            const a=this.items[id] ||= getImage(itemSrc(id));
            if(!a.naturalWidth)return;
            const xx=f.bench?Math.round(x+(j-u.items.length/2)*(px+2)):l+j*(px+2);
            const yy=f.bench?681:top-px-3;
            g.fillStyle='#061727';g.fillRect(xx-1,yy-1,px+2,px+2);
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
    draw(time,dt=0) {
      this.clock=time;
      const tape=this.tape,t=tape?tape.time:time;
      const frames=this.stand.map(k=>{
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
      this.ambience(t);
      this.ground(t,frames);
      this.models(frames,t,dt);
      if(tape) C.FX.drawFX(g,fx,tape,this.settings.quality!=='high');
      this.bars(fx,frames,t);
      if(tape)C.FX.combatText(fx,tape,this.settings.numbers);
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
