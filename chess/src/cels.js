/* Lite renderer. Every cel is baked from the same skinned figure as the
 * 3D board. No skeletons, GL contexts or timers are needed during playback. */
(function(C){
  'use strict';
  const clamp=x=>Math.min(1,Math.max(0,x)),tau=Math.PI*2;
  const density=68,poses=[{time:0}],tracks={};
  function sequence(key,phases,pose){
    tracks[key]=phases.map(p=>{
      const options=pose(p);
      return [p,options?poses.push(options)-1:0];
    });
  }
  const grid=n=>Array.from({length:n+1},(_,i)=>i/n);
  sequence('idle',grid(4),p=>p>0&&p<1?{time:p*2.38}:null);
  sequence('run',grid(10),p=>({walk:.97,stridePhase:tau*p}));
  sequence('jump',grid(4),p=>({air:1,walk:.46,stridePhase:1.29+1.54*p}));
  sequence('land',grid(2),p=>p?{land:p}:null);
  // Sampling is denser through the sweep. Always capture the actual key
  // at .45, when the projectile, muzzle flash or blade leaves the hand.
  for(const kind of ['attack','cast']){
    const keys=kind==='attack'?[0,.085,.162,.224,.274,.315,.35,.382,.416,.45,.488,.533,.59,.645,.701,.756,.817,.89,1]:
      [0,.067,.127,.181,.227,.268,.304,.336,.367,.394,.419,.435,.45,.475,.51,.55,.598,.647,.701,.76,.824,.889,.95,1];
    sequence(kind,keys,p=>p>0&&p<1?{[kind]:p}:null);
  }
  sequence('hurt',grid(3),p=>p?{hit:p}:null);
  sequence('fall',[0,.074,.142,.229,.31,.416,.51,.61,.71,.8,.895,1],p=>p?{dead:p}:null);
  sequence('victory',grid(6),p=>({win:1,time:p*tau/8}));
  function sample(kind,k) {
    const list=tracks[kind];let i=1;
    while(i<list.length-1&&k>list[i][0])i++;
    const [x,a]=list[i-1],[y,b]=list[i];
    return {a,b,q:clamp((k-x)/(y-x))};
  }
  const wrap=x=>x-Math.floor(x);
  const nearest=p=>p.q<.5?p.a:p.b;
  function choose(f,t){
    const phase=f.poseCast??f.cast;
    const u=phase>=0?phase:f.attack;
    const hit=f.hitImpulse??f.hit,rest=sample('idle',wrap(t/2.38+f.u.seed));
    let p=rest;
    if(f.win>0){
      p=sample('victory',wrap(t*8/tau+f.u.seed));
      if(f.win<1)p={a:0,b:nearest(p),q:f.win};
    }else if(u>=0){
      p=sample(phase>=0?'cast':'attack',u);
      if(f.actionWeight<1)p={a:nearest(sample('hurt',hit)),b:nearest(p),q:f.actionWeight};
    }else if(f.land>.03){
      p=sample('land',f.land);
    }else if(f.air>.03){
      p=sample('jump',clamp((f.stridePhase-1.29)/1.54));
      if(f.air<1)p={a:0,b:nearest(p),q:f.air};
    }else if(f.walk>.025){
      p=sample('run',wrap(f.stridePhase/tau));
      if(f.walk<.94)p={a:0,b:nearest(p),q:f.walk/.94};
    }else if(hit>.025){
      p=sample('hurt',hit);
    }
    if(f.dying>=0){
      const fall=sample('fall',f.dying);
      p=f.dying<.1?{a:nearest(p),b:nearest(fall),q:f.dying*10}:fall;
    }
    // Keep the leading edge legible instead of holding two blades on screen.
    const t0=clamp((p.q-.24)/.52);
    p.q=t0*t0*(3-2*t0);
    return p;
  }
  const boundary=Math.cos(61*Math.PI/180);
  function key(id,yaw){
    const c=Math.cos(yaw);
    return id+(c>boundary?'-front':c<-boundary?'-back':'-side');
  }
  const flipped=f=>Math.sin(f.yaw)<0;
  const width=384,ox=192,oy=222;
  const glaze={night:['#88bcf528','#14456440'],fire:['#ff9d4e36','#63262342'],
    snow:['#acc9ff2d','#31476436'],dawn:['#ffe2a41e','#68623c24']};
  function shade(slot,weather) {
    if(slot.weather!==weather){
      slot.weather=weather;slot.wash=null;
      if(glaze[weather]){
        const g=slot.ctx.createLinearGradient(0,oy-1.63*density,0,oy);
        g.addColorStop(0,glaze[weather][0]);g.addColorStop(.55,'#ffffff00');
        g.addColorStop(1,glaze[weather][1]);slot.wash=g;
      }
    }
    if(slot.wash){
      slot.ctx.globalCompositeOperation='source-atop';
      slot.ctx.fillStyle=slot.wash;slot.ctx.fillRect(0,0,width,width);
      slot.ctx.globalCompositeOperation='source-over';
    }
  }
  const crops=new Map();
  function crop(id){
    if(crops.has(id))return crops.get(id);
    let l=width,r=0,t=width,b=0;
    for(const side of ['-front','-side','-back']){
      for(const [,,w,h,x,y] of C.sheets[id+side]){
        l=Math.min(l,x);r=Math.max(r,x+w);t=Math.min(t,y);b=Math.max(b,y+h);
      }
    }
    const bounds={x:l-1,y:t-1,w:r-l+2,h:b-t+2};
    crops.set(id,bounds);return bounds;
  }
  function layer(id) {
    const canvas=document.createElement('canvas');
    // Keep a fixed origin through a turn. Only allocate the union of
    // painted pixels, not the much larger authoring render target.
    const {x,y,w,h}=crop(id);
    canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d');
    ctx.translate(-x-ox,-y-oy);
    return {canvas,ctx};
  }
  function stamp(g,img,rect,alpha){
    if(!alpha)return;
    const [x,y,w,h,dx,dy]=rect;
    g.globalAlpha=alpha;
    g.drawImage(img,x,y,w,h,ox+dx,oy+dy,w,h);
  }
  async function decode(url) {
    // Packaged play uses either an embedded Blob or WebView2's local
    // HTTPS origin. Decode compressed bytes away from the drawing task.
    if(typeof createImageBitmap==='function'&&
       (url.startsWith('blob:')||location.protocol==='https:'||location.protocol==='http:')){
      try{
        const response=await fetch(url);
        if(response.ok)return await createImageBitmap(await response.blob());
      }catch{} // Old WebViews and local content restrictions.
    }
    const img=new Image();img.decoding='async';img.src=url;
    await img.decode();
    try{return await createImageBitmap(img);}catch{return img;}
  }
  class Studio {
    constructor(){
      this.sheets=new Map();this.slots=new Map();
    }
    request(board,id){
      if(this.sheets.has(id))return this.sheets.get(id);
      const item={ready:false};
      this.sheets.set(id,item);
      item.loading=decode(C.V.asset('cels/'+id+'.webp')).then(image=>{
        if(board.cels!==this||this.sheets.get(id)!==item){image.close?.();return;}
        item.image=image;item.ready=true;
        // Planning still uses the small standing pawns.
        if(board.tape)board.invalidate();
      }).catch(()=>{item.failed=true;}); // Keep the standing pawn available.
      return item;
    }
    dispose(){
      for(const v of this.sheets.values())v.image?.close?.();
      this.sheets.clear();this.slots.clear();this.schedule=null;
    }
    prime(board){
      // Retain decoded poses for returning units. During planning request
      // only the facing used by each team's first step, never the bench.
      const tape=board.tape,party=tape?tape.list:board.stand.filter(f=>!f.bench).map(f=>f.u);
      const ids=new Set(party.map(u=>u.id));
      this.slots.clear();
      for(const [id,item] of this.sheets)if(!ids.has(id.split('-')[0])){
        item.image?.close?.();this.sheets.delete(id);
      }
      const demand=new Map();
      const add=(k,t)=>{
        if(C.sheets[k]&&!this.sheets.has(k))demand.set(k,Math.min(t,demand.get(k)??Infinity));
      };
      for(const u of party){
        if(!tape){add(u.id+(u.side===0?'-back':'-front'),0);continue;}
        const tr=tape.movePlan.tracks.get(u.uid);
        add(key(u.id,tr.initial),0);
        // Include the intermediate sideways facing during a long turn.
        for(const turn of tr.turns){
          if(turn.t>tr.death)break;
          add(key(u.id,turn.from+turn.delta),turn.t);
          if(Math.abs(turn.delta)>.64)add(key(u.id,turn.from+turn.delta*.5),turn.t);
        }
      }
      this.schedule=[...demand].sort((a,b)=>b[1]-a[1]);
      this.prefetch(board,0);
    }
    prefetch(board,t){
      while(this.schedule?.length&&this.schedule.at(-1)[1]<=t+1.1){
        this.request(board,this.schedule.pop()[0]);
      }
    }
    prepare(board,frames,time) {
      this.prefetch(board,time);
      for(const f of frames){
        if(f.bench||f.dying===1)continue;
        const id=key(f.u.id,f.yaw),sheet=C.sheets?.[id];
        if(!sheet)continue;
        const src=this.request(board,id);
        if(!src.ready)continue;
        let slot=this.slots.get(f.u.uid);
        if(!slot){slot=layer(f.u.id);this.slots.set(f.u.uid,slot);}
        const {a,b,q}=choose(f,time);
        const g=slot.ctx;
        f.cel=slot.canvas;
        if(slot.id===id&&slot.a===a&&slot.b===b&&slot.q===q&&slot.weather===board.weather)continue;
        slot.id=id;slot.a=a;slot.b=b;slot.q=q;
        g.clearRect(0,0,width,width);
        const image=src.image;
        stamp(g,image,sheet[a],1-q);
        if(q){
          if(q!==1)g.globalCompositeOperation='lighter';
          stamp(g,image,sheet[b],q);
          g.globalCompositeOperation='source-over';
        }
        g.globalAlpha=1;shade(slot,board.weather);
      }
    }
    project(f,time){
      const id=key(f.u.id,f.yaw),sheet=C.sheets?.[id];
      if(!this.slots.has(f.u.uid)||!sheet)return null;
      const {a,b,q}=choose(f,time),A=sheet[a],B=sheet[b];
      const s=f.size/(16*density),sx=flipped(f)?-s:s;
      const n=i=>A[i]+(B[i]-A[i])*q;
      const p=i=>({x:f.x+sx*n(i),y:f.y-f.lift+s*n(i+1)});
      const edges=[];
      for(let i=6;i+3<A.length;i+=4)edges.push([p(i),p(i+2)]);
      return edges.length?edges:null;
    }
  }
  function draw(ctx,f){
    const s=f.size/density;
    const {x,y,w,h}=crop(f.u.id);
    ctx.drawImage(f.cel,x*s,y*s,w*s,h*s);
  }
  C.Cels={density,poses,tracks,choose,Studio,draw,flipped,key,width,ox,oy};
})(globalThis.Folio);
