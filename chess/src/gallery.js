/* 图鉴 uses the actual battle rig. A single isolated renderer is reused across all
 * heroes to avoid recreating WebGL contexts when the player turns a page. */
(function(C){
  'use strict';
  const {$,esc,ico,asset,picture,item,colors,stars,cost,statGrid,plate,traitLabel}=C.V;
  const heroIds=C.ids.slice().sort((a,b)=>C.heroes[a].cost-C.heroes[b].cost||C.heroes[a].seat-C.heroes[b].seat);
  const plates={court:'枫庭',dawn:'破晓',night:'月夜',snow:'风雪',fire:'火船'};
  const pitch=37*Math.PI/180;
  // Preview the real rig on the very same court, using the board's camera
  // angle and shadow projector. Nothing here opens a match or a save slot.
  class Study {
    constructor(rig,id,host){
      this.host=host;
      this.shadow=new C.ShadowField(1600,728,Math.sin(pitch));
      const view=document.createElement('canvas');
      view.width=1600;view.height=728;
      this.g=view.getContext('2d');
      host.append(view);
      this.actors=new Map([[id,rig]]);
      this.over=-1;this.settings={quality:'high'};
      this.units=[{u:{uid:id,id,star:1},x:848,y:0,size:1,lift:0,dying:-1}];
      this.mat=rig.root.children[0].material;
    }
    active3D(){return true;}
    async select(name){
      if(!Object.hasOwn(plates,name))return;
      this.request=name;
      const image=new Image();image.src=asset(name+'.webp');
      try{await image.decode();}catch{return;}
      if(this.request!==name||!this.host.isConnected)return;
      this.host.style.backgroundImage='url("'+image.src+'")';
      this.weather=name;
      for(const b of this.host.parentElement.querySelectorAll('[data-act="model-scene"]')){
        b.setAttribute('aria-pressed',String(b.dataset.k===name));
      }
    }
    shade(cam,center){
      const field=this.shadow,f=this.units[0];
      f.size=field.scale=728*cam.zoom/(cam.top-cam.bottom);
      field.cx=f.x;field.cy=f.y=364+center.y*field.up*f.size;
      C.CourtLight.dress(this.mat,this.weather||this.request,f.x,f.y);
    }
    draw(){
      this.g.clearRect(0,0,1600,728);
      this.shadow.draw(this.g,this,this.units,-1);
    }
  }
  const viewBtn=(type,label,current)=>`<button data-act="watch-art" data-k="${type}" class="${type===current?'active':''}">${ico(type==='turns'?'book':'grid',19)} ${label}</button>`;
  const matches=(id,f)=>!f||f==='all'||C.heroes[id].traits.includes(f)||String(C.heroes[id].cost)===f;
  const pick=(k,active=false)=>`<button data-act="role" data-k="${k}" aria-pressed="${active}" class="${active?'on':''}">${k==='all'?'全部':traitLabel(k,17)}</button>`;
  class Gallery{
    constructor(a){this.a=a;this.rig=null;this.renderer=null;}
    cycle(c,step){
      const ids=heroIds.filter(id=>matches(id,c.filter));
      c.id=ids[(ids.indexOf(c.id)+step+ids.length)%ids.length];
    }
    index(c){
      c.filter??='all';c.star??=1;
      const a=this.a,ids=heroIds.filter(id=>matches(id,c.filter));
      if(!ids.includes(c.id))c.id=ids[0];
      const id=c.id,h=C.heroes[id],record=C.annals[id],unit={id,star:c.star,items:[]};
      const pin=a.favorite(id);
      const advised=C.itemIds.filter(k=>C.items[k].parts.length).sort((x,y)=>C.fitItem(y,id)-C.fitItem(x,id)).slice(0,3);
      return `<div class="hero-book">
        <div class="book-left">
          <div class="book-filters">${['all',...Object.keys(C.traits)].map(k=>pick(k,c.filter===k)).join('')}</div>
          <div class="portrait-grid">${ids.map(k=>{
            const z=C.heroes[k];
            return `<button data-act="codex-hero" data-k="${k}" style="--tier:${colors[z.cost]}" class="hero-tile ${id===k?'chosen':''}" aria-pressed="${id===k}">
              ${picture(k)}<div class="swatch">${cost(z.cost,15)}</div>${a.favorite(k)?ico('pin',20):''}
              <div class="tile-name">${z.name}</div></button>`;
          }).join('')}</div>
          <p class="book-caption">${ico('pin',17)} 标记后，商店里相应的好汉会带有图钉。<span>${ids.length} / ${C.ids.length} 位</span></p>
        </div>
        <div class="hero-file" style="--tier:${colors[h.cost]}">
          <div class="codex-art">${picture(id)}
            <div class="art-caption"><small>${record.star}　·　第 ${h.seat} 席</small>
            <h2>${h.name} <small>${h.title}</small></h2>${plate(h)}</div>
            <button data-act="pin" data-k="${id}" class="pin-button ${pin?'on':''}" aria-label="标记${h.name}">${ico('pin',17)} ${pin?'已标记':'标记'}</button>
          </div>
          <div class="page-tools">${viewBtn('turns','三视图')+viewBtn('model','实机模型')}
          <div class="promotion">${[1,2,3].map(n=>`<button data-act="quality-star" data-n="${n}" aria-label="${n}星" class="${n===c.star?'on':''}">${stars(n,13)}</button>`).join('')}</div></div>
          <div class="unit-ability"><h3>${ico('spark',18)} ${h.skill}</h3>
            <p>${C.skillText(unit)}</p></div>${statGrid(unit)}
          <div class="advised">推荐装备 ${advised.map(k=>item(k,35)).join('')}</div>
          <div class="annal"><p>${esc(record.intro)}</p><small>据《水浒传》第 ${record.chapter} 回</small></div>
        </div></div>`;
    }
    compare(c){
      const id=c.id,s=C.turns[id],labels=['正面','侧面','背面'],i=c.angle||0;
      const edges=[0,...s.cuts,100];
      const sheet=asset('turns/'+id+'.webp');
      const figure=(j,size)=>{
        const start=edges[j],end=edges[j+1],w=s.ratio*size;
        return `<span class="paper-frame" style="width:${w*(end-start)*.01}px;height:${size}px"><img style="width:${w}px;left:${-w*start*.01}px" src="${sheet}" alt="${s.name}造型原画${labels[j]}"></span>`;
      };
      return `<div class="compare-sheet">
        <div class="compare-art"><h3>造型原画</h3>${figure(i,502)}</div>
        <div class="compare-rig"><h3>实机棋子</h3>
          <span class="rig-frame"><img style="left:${-i*100}%" src="${asset('rigs/'+id+'.webp')}" alt="${s.name}实机模型${labels[i]}"></span>
        </div>
        <div class="view-angles">${labels.map((text,j)=>`<button data-act="compare-view" data-n="${j}" aria-pressed="${i===j}">
          <span>${figure(j,122)}</span><b>${text}</b></button>`).join('')}</div>
      </div><div class="compare-foot"><span>造型由三视图定稿，棋子以战斗姿态展示。</span>
          <span><kbd>←</kbd> <kbd>→</kbd> 切换好汉</span></div>`;
    }
    preview(c){
      const id=c.id,h=C.heroes[id],turns=c.type==='turns';
      const prev=`<button data-act="cycle" data-n="-1" aria-label="上一位">${ico('back',22)} 上一位</button>`;
      const next=`<button data-act="cycle" data-n="1" aria-label="下一位">下一位 ${ico('arrow',22)}</button>`;
      return `<div class="art-views">
        <div class="view-picker">${prev}<div>${viewBtn('turns','三视图',c.type)+viewBtn('compare','造型对照',c.type)+viewBtn('model','实机模型',c.type)}</div>${next}</div>
        ${c.type==='compare'?this.compare(c):turns?`<img class="turnaround" alt="${h.name}的正面、侧面及背面造型" src="${asset('turns/'+id+'.webp')}">
          <div class="turn-labels"><span>正　面</span><span>侧　面</span><span>背　面</span></div>`:
          `<div class="model-stage">
            <div class="study-floor" aria-hidden="true"></div>
            <div id="model-holder"></div>
            <div class="model-bio">${picture(id)}<span>${C.annals[id].star}</span>
              <h2>${h.name}</h2><p class="studio-bio">${esc(h.art)}。</p>
              <div class="study-bio">
                <b>${esc(h.skill)}</b><p>${esc(C.annals[id].entrance||C.annals[id].intro)}</p>
                <div class="study-plates" role="group" aria-label="试阵场景"></div>
              </div>
              <small>拖动棋子旋转视角</small></div>
            <div class="pose-select">${Object.entries({idle:'待机',walk:'走动',attack:'普攻',cast:'招式',win:'胜利'}).map(([k,v])=>
              `<button data-act="model-motion" data-k="${k}" class="${k==='idle'?'active':''}">${v}</button>`).join('')}</div>
          </div><div class="model-control">${Object.entries({front:'正面',side:'侧面',back:'背面',spin:'自动旋转'}).map(([k,v])=>
            `<button data-act="model-spin" data-k="${k}">${ico(k==='spin'?'roll':'scout',16)} ${v}</button>`).join('')}
            <span class="lens-divider" aria-hidden="true"></span>
            <button data-act="model-focus" data-k="full">全身</button>
            <button data-act="model-focus" data-k="near">近看</button>
            <button data-act="model-focus" data-k="field">${ico('grid',17)} 上阵</button></div>`}
      </div>`;
    }
    mount(c){
      this.currentId=c.id;
      const host=$('model-holder');
      try{
        const T=globalThis.THREE;
        if(!this.renderer){
          const canvas=document.createElement('canvas');
          const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance'});
          if(!context)throw Error('no WebGL2');
          const gl=new T.WebGLRenderer({canvas,context,antialias:true,alpha:true});
          gl.setPixelRatio(Math.min(2,Math.max(1.35,devicePixelRatio)));
          gl.setClearColor(0,0);gl.outputColorSpace=T.SRGBColorSpace;
          this.renderer=gl;
          let hold=null;
          canvas.addEventListener('pointerdown',e=>{
            if(!e.isPrimary)return;
            canvas.setPointerCapture(e.pointerId);
            hold={x:e.clientX,y:e.clientY,side:this.yaw,angle:this.angle};
            this.spin=false;this.highlight('model-spin','');
          });
          canvas.addEventListener('pointermove',e=>{
            if(!hold||!e.isPrimary)return;
            this.yaw=hold.side+(e.clientX-hold.x)/this.a.scale*.012;
            if(!this.field)this.angle=C.space.clamp(hold.angle+(e.clientY-hold.y)/this.a.scale*.005,-.08,.84);
          });
          canvas.addEventListener('lostpointercapture',()=>{hold=null});
          canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.stop();this.renderer=null;this.staticPreview(c);});
        }
        const w=host.clientWidth||780,h=host.clientHeight||555,v=1.16;
        this.renderer.setSize(w,h,false);host.append(this.renderer.domElement);
        this.scene=new T.Scene();
        this.cam=new T.OrthographicCamera(-v*w/h,v*w/h,v,-v,.01,20);
        this.rig=C.figure(c.id,{detail:true});
        this.pivot=new T.Vector3();
        this.head=this.rig.root.getObjectByName('head');
        this.unit=this.rig.root.children[0].scale.x;
        this.focus(c.field?'field':c.near?'near':'full');
        this.scene.add(this.rig.root);
        this.yaw=.24;this.angle=.11;this.spin=false;this.mode='idle';this.age=0;
        if(c.angle)this.orient(['front','side','back'][c.angle]);
        this.frame(0,0);
      }catch(error){
        this.stop();this.staticPreview(c);
      }
    }
    staticPreview(c){
      const host=$('model-holder');if(!host)return;
      host.parentElement.classList.remove('on-court','near');
      host.innerHTML=`<div class="no-gpu"><div><img class="proof" src="${asset('rigs/'+(this.currentId||c.id)+'.webp')}" alt="正面、侧面和背面"></div>当前设备不支持 WebGL 2，已显示实机棋子预渲染图。</div>`;
      document.querySelector('.model-bio small')?.setAttribute('hidden','');
      for(const x of document.querySelectorAll('.pose-select,.model-control'))x.hidden=true;
    }
    stop(){
      this.study=null;this.field=false;
      if(!this.rig)return;
      this.rig.dispose();this.rig=this.scene=this.cam=this.pivot=this.head=null;
      this.renderer?.domElement.remove();
    }
    highlight(k,v){
      for(const b of document.querySelectorAll(`[data-act="${k}"]`))b.classList.toggle('active',b.dataset.k===v);
    }
    focus(k){
      if(!this.rig)return;
      const cur=this.a.pages.current,stage=$('model-holder').parentElement;
      const near=cur.near=k==='near';
      this.field=cur.field=k==='field';
      this.cam.zoom=near?1.16/(.618*this.unit):this.field?.9:1;
      this.cam.updateProjectionMatrix();
      stage.classList.toggle('near',near);
      stage.classList.toggle('on-court',this.field);
      if(this.field&&!this.study){
        this.study=new Study(this.rig,cur.id,stage.querySelector('.study-floor'));
        stage.querySelector('.study-plates').innerHTML=Object.entries(plates).map(([name,text])=>
          `<button data-act="model-scene" data-k="${name}" aria-pressed="false"><img src="${asset(name+'.webp')}" alt="">${text}</button>`).join('');
        this.scenery(cur.plate||this.a.board.weather||(cur.id==='wolf'?'snow':'night'));
      }
      if(!this.field)C.CourtLight.dress(this.rig.root.children[0].material,'portrait');
      this.highlight('model-focus',k);
      for(const b of document.querySelectorAll('[data-act="model-focus"]'))b.setAttribute('aria-pressed',String(b.dataset.k===k));
    }
    scenery(k){
      if(!this.field||!this.study||!Object.hasOwn(plates,k))return;
      this.a.pages.current.plate=k;
      return this.study.select(k);
    }
    motion(k){this.mode=k;this.age=0;this.highlight('model-motion',k);}
    orient(k){
      this.spin=k==='spin'&&!this.spin;
      if(k!=='spin')this.a.pages.current.angle=['front','side','back'].indexOf(k);
      if(k!=='spin'){this.yaw=({front:0,side:-Math.PI/2,back:Math.PI})[k];this.angle=.025;}
      this.highlight('model-spin',k==='spin'&&!this.spin?'':k);
    }
    frame(now,dt){
      if(!this.rig)return;
      this.age+=dt;
      if(this.spin)this.yaw+=dt*.72;
      const a=this.field?pitch:this.angle,m=this.mode,t=this.age;
      const progress=(d,gap)=>(t%(d+gap))>d?-1:(t%(d+gap))/d;
      const root=this.rig.root;
      root.rotation.y=this.yaw;
      this.rig.pose({time:t,dt,walk:m==='walk'?1:0,attack:m==='attack'?progress(.75,.45):-1,
        cast:m==='cast'?progress(1.3,.7):-1,win:m==='win'?1:0});
      const center=this.pivot.set(0,this.field?.624:.84,0);
      if(this.a.pages.current.near){
        // Track the head through a full turn. Leave the movement of the
        // shoulders visible, even when the hero lunges or draws a bow.
        this.head.getWorldPosition(center);
        center.y-=.054*this.unit;
      }
      this.cam.position.set(center.x,center.y+Math.sin(a)*4,center.z+Math.cos(a)*4);
      this.cam.lookAt(center);
      if(this.field)this.study.shade(this.cam,center);
      this.renderer.render(this.scene,this.cam);
      if(this.field)this.study.draw();
    }
  }
  C.Gallery=Gallery;
})(globalThis.Folio);
