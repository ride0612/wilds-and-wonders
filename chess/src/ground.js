/* Actors and ground share the same camera-independent board coordinates.
 * Project a small set of articulated volumes into a single low-resolution
 * mask. Bilinear upsampling softens their silhouettes without extra skinning,
 * scene renders or readbacks. A separate contact stamp follows each sole. */
(function(C){
  'use strict';
  const {clamp,tau}=C.space;
  const hands=['L','R'],signs=[-1,1];
  const pigments={
    night:['#06132b',.39,.16],fire:['#170f20',.41,.17],court:['#1b2430',.39,.08],
    dawn:['#2a2335',.39,.11],snow:['#182039',.29,.14]
  };
  const byte=Array.from({length:256},(_,i)=>i.toString(16).padStart(2,'0'));
  function surface(w,h){
    const c=document.createElement('canvas');c.width=w;c.height=h;
    return c.getContext('2d');
  }
  function round(g,x,y,r){
    g.moveTo(x+r,y);g.ellipse(x,y,r,r*.689,0,0,tau);
  }
  // Wind the spans and rounded joints in the same direction. Their union
  // takes a single fill, so a crossing spear won't leave a dark seam.
  function span(g,a,b,r){
    const dx=b.x-a.x,dy=(b.y-a.y)/.689,k=r/Math.max(.0001,Math.sqrt(dx*dx+dy*dy));
    const u=-dy*k,v=dx*k*.689;
    g.moveTo(a.x+u,a.y+v);g.lineTo(a.x-u,a.y-v);
    g.lineTo(b.x-u,b.y-v);g.lineTo(b.x+u,b.y+v);g.closePath();
  }
  function socket(rig){
    const mesh=rig.root.children[0],j={};
    let breadth=1;
    for(const b of mesh.skeleton.bones){
      j[b.name]=b.matrixWorld.elements;
      if(b.name==='upperArmL')breadth=b.position.x/.222;
    }
    return {j,unit:mesh.scale.x,breadth};
  }
  class ShadowField{
    constructor(w,h,pitch){
      this.w=w;this.h=h;this.pitch=pitch;this.up=Math.sqrt(1-pitch*pitch);
      this.scale=1;this.cx=w*.5;this.cy=h*.5;
      const a=this.mask=surface(Math.round(w/3.75),Math.round(h/3.75));
      a.scale(a.canvas.width/w,a.canvas.height/h);
      a.imageSmoothingQuality='medium';
      this.penumbra=surface(Math.round(a.canvas.width*.5),Math.round(a.canvas.height*.5));
      const c=surface(64,64),r=c.createRadialGradient(32,32,0,32,32,32);
      r.addColorStop(0,'#050e1aff');r.addColorStop(.42,'#071020ad');r.addColorStop(.72,'#0a18283d');r.addColorStop(1,'#101b2800');
      c.fillStyle=r;c.fillRect(0,0,64,64);this.stamp=c.canvas;
      this.points=[];
    }
    wash(x,y,dx,dy,shade,strength){
      const ink=this.mask.createLinearGradient(x,y,x+dx,y+dy);
      // Keep a single type of gradient paint. Multiplying globalAlpha on
      // the first leap or fade can force a new GPU pipeline mid-hit.
      ink.addColorStop(0,shade+byte[Math.round(strength*255)]);
      ink.addColorStop(1,shade+byte[Math.round(strength*191)]);
      return ink;
    }
    prepare(g){
      // The gradient path, downsample and canvas copies may each need a
      // driver program. Prime the same passes once while the cover is up.
      // Only transparent corner texels ever reach the visible canvas.
      const a=this.mask,p=this.penumbra;
      a.fillStyle=this.wash(50,50,85,50,pigments.night[0],.88);
      a.beginPath();round(a,70,64,22);round(a,84,80,35);a.fill();
      p.drawImage(a.canvas,0,0,p.canvas.width,p.canvas.height);
      g.save();g.globalAlpha=.35;
      for(const layer of [p.canvas,a.canvas,this.stamp])g.drawImage(layer,0,0,1,1,0,0,1,1);
      g.restore();
      a.clearRect(0,0,this.w,this.h);p.clearRect(0,0,p.canvas.width,p.canvas.height);
    }
    // The board moves a lifted root away from the camera. Recover
    // its height and its unshifted ground position for the light projection.
    point(m,x=0,y=0,z=0){
      const v=this.points[this.i]||={};this.i++;
      const h=(m[13]+m[1]*x+m[5]*y+m[9]*z)*this.scale+this.above;
      v.px=this.cx+(m[12]+m[0]*x+m[4]*y+m[8]*z)*this.scale;
      v.py=this.cy+(m[14]+m[2]*x+m[6]*y+m[10]*z)*this.pitch*this.scale+this.lift;
      v.h=Math.max(0,h);
      v.x=v.px+v.h*this.dx;v.y=v.py+v.h*this.dy;
      return v;
    }
    ink(g,x,y,w,h,depth){
      g.globalAlpha=depth;
      g.drawImage(this.stamp,x-w,y-h,w*2,h*2);
    }
    boot(g,m,s,opacity){
      const heel=this.point(m,0,-.09,-.046),toe=this.point(m,0,-.089,.121);
      const k=opacity/(1+(heel.h+toe.h)*.12);
      const x=(heel.px+toe.px)*.5,y=(heel.py+toe.py)*.5;
      this.ink(g,x,y+1,s*.221,s*.139,k*.89);
      this.ink(g,heel.px,heel.py+.6,s*.166,s*.099,k*.92);
      this.ink(g,toe.px,toe.py+.82,s*.175,s*.103,k*.94);
      return this.point(m,0,-.03,.04);
    }
    // Trail sockets mark the leading edge. Include the portions behind
    // the grip too, especially polearms and the wings of a crossbow.
    weapon(a,edge,id,s){
      const m=edge.hand.matrixWorld.elements,t=edge.tip,p=edge.guard;
      const b=this.point(m,t.x,t.y,t.z),u=this.point(m,p.x,p.y,p.z);
      if(edge.hand.name==='shaft'){
        const base=this.point(m,0,id==='oak'?-.69:-.84);
        if(id==='lion'){span(a,base,b,s*.041);return;}
        const crest=this.point(m,0,t.y-.28);
        span(a,base,crest,s*.034);round(a,crest.x,crest.y,s*.063);
        if(id==='oak'){
          for(const d of signs){
            const mid=this.point(m,.196*d,.79);
            span(a,crest,mid,s*.059);span(a,mid,this.point(m,.263*d,t.y),s*.037);
          }
        }else{
          span(a,crest,b,s*(id==='knight'?.103:.049));
          if(id==='page'||id==='warden')for(const d of signs){
            const mid=this.point(m,.137*d,t.y-.31);
            span(a,crest,mid,s*.028);span(a,mid,this.point(m,.146*d,t.y-.104),s*.034);
          }
        }
      }else if(id==='moon'||id==='arrow'||id==='rime'){
        const cross=id==='moon';
        const bow=cross?this.point(m,0,.103,.146):this.point(m);
        span(a,cross?this.point(m,0,.103,-.241):u,b,s*(cross?.055:.023));
        for(const d of signs){
          const mid=cross?this.point(m,d*.19,.103,.14):this.point(m,0,d*.31,.017);
          const limb=cross?this.point(m,d*.349,.103,-.003):this.point(m,0,d*.611,-.133);
          span(a,bow,mid,s*.036);span(a,mid,limb,s*.026);
          span(a,limb,u,s*.011);
        }
      }else if(id==='forge'){
        const axe=this.point(m,0,.333);
        span(a,this.point(m,0,-.2),axe,s*.037);span(a,axe,b,s*.145);
      }else if(id==='solar'){
        const fan=this.point(m,0,.304);
        span(a,u,fan,s*.095);span(a,fan,b,s*.146);
        span(a,this.point(m,-.318,.259),this.point(m,.318,.259),s*.104);
      }else if(id==='halo'){
        const flag=this.point(m,-.345,.561);
        span(a,this.point(m,0,-.286),b,s*.028);
        span(a,this.point(m,0,.498),flag,s*.146);
      }else span(a,u,b,s*(id==='ember'?.128:.052));
    }
    actor(g,rig,f,opacity){
      const {j,unit,breadth}=rig.shadow||=socket(rig);
      const s=unit*f.size,a=this.mask;
      this.i=0;
      if(f.bench){
        this.boot(g,j.footR,s,opacity);this.boot(g,j.footL,s,opacity);
        return;
      }
      const hip=this.point(j.hips),head=this.point(j.head,0,.043),chest=this.point(j.spine,0,.262);
      const torso=s*.2*breadth;
      a.beginPath();
      span(a,hip,chest,torso);span(a,chest,head,torso*.83);
      round(a,hip.x,hip.y,torso*1.07);round(a,chest.x,chest.y,torso);
      round(a,head.x,head.y,s*.211);
      const fabric=this.point(j.hem,0,-.412,-.049);
      span(a,hip,fabric,torso);round(a,fabric.x,fabric.y,torso*1.16);
      if(f.u.id==='wolf'){
        // Project the woven brim's tilted plane. Keep positive winding
        // even if the hat tips below the lamp during a fall.
        const o=this.point(j.head,0,.108),e=this.point(j.head,.377,.092,.009),v=this.point(j.head,.011,.206,.388);
        const a0=e.x-o.x,a1=e.y-o.y,b0=v.x-o.x,b1=v.y-o.y;
        const d=a0*b1-a1*b0>0?1:-1;
        a.moveTo(e.x,e.y);
        for(let n=1;n<20;n++){
          const x=Math.cos(n*tau/20),z=d*Math.sin(n*tau/20);
          a.lineTo(o.x+a0*x+b0*z,o.y+a1*x+b1*z);
        }
        a.closePath();
      }else if(f.u.id==='moon'){
        const cap=this.point(j.head,0,.257,-.037);
        span(a,head,cap,s*.092);round(a,cap.x,cap.y,s*.101);
      }
      const bicep=s*.125*breadth;
      for(const hand of hands){
        const knee=this.point(j['shin'+hand]);
        const heel=this.boot(g,j['foot'+hand],s,opacity);
        span(a,hip,knee,bicep);span(a,knee,heel,s*.095);
        round(a,knee.x,knee.y,bicep);round(a,heel.x,heel.y,s*.118);
        const heelEdge=this.point(j['foot'+hand],0,-.09,-.069);
        span(a,heelEdge,heel,s*.092);
        const arm=this.point(j['upperArm'+hand]),elbow=this.point(j['forearm'+hand]),grip=this.point(j['palm'+hand]);
        span(a,chest,arm,bicep);span(a,arm,elbow,bicep);span(a,elbow,grip,s*.091);
        round(a,arm.x,arm.y,bicep);round(a,elbow.x,elbow.y,s*.103);round(a,grip.x,grip.y,s*.075);
      }
      const id=f.u.id;
      if(id==='sage'||id==='lyra'){
        const jug=this.point(j.palmL,0,id==='sage'?-.31:-.211);
        round(a,jug.x,jug.y,s*(id==='sage'?.173:.124));
      }
      for(const edge of rig.edges||[])this.weapon(a,edge,id,s);
      a.fill();
      if(f.dying>0){
        const k=clamp(1-head.h/(s*.64))*opacity;
        this.ink(g,head.px,head.py,s*.37,s*.21,k*.74);
        this.ink(g,chest.px,chest.py,s*.38,s*.22,k*.89);
      }
    }
    sprite(g,b,f,opacity){
      const a=this.mask,{u,x,y,size,yaw}=f;
      const back=Math.cos(yaw)<0,key=u.id+(back?'-back':'-front');
      const img=b.sprites[key];
      if(!f.cel&&(!img?.complete||!img.naturalWidth))return;
      const k=opacity/(1+this.above*.1);
      this.ink(g,x,y,size*.412,size*.153,k*.84);
      for(const d of signs)this.ink(g,x+d*size*.184,y+1,size*.2,size*.115,k*.7);
      if(f.bench)return;
      const w=size*2.56,sign=(f.cel?C.Cels.flipped(f):(Math.sin(yaw)<0)!==back)?-1:1;
      a.save();
      a.translate(x+this.above*this.dx,y+this.above*this.dy);
      a.transform(sign,0,-this.dx/this.up,-this.dy/this.up,0,0);
      if(f.cel)C.Cels.draw(a,f);
      else a.drawImage(img,-w*.5,-w*.76,w,w);
      a.restore();
    }
    static seal(g,x,y,s,color,mark,stars,lit){
      // Leave the upper half clear so the soles and spear shadows touch
      // the same painted stone. Two inlaid crescents carry the team tint.
      const h=s*.448,gap=stars*3.9/s;
      g.beginPath();
      for(const sign of signs){
        const a=sign>0?-.25:Math.PI*.5+gap,b=sign>0?Math.PI*.5-gap:Math.PI+.25;
        g.moveTo(x+s*Math.cos(a),y+h*Math.sin(a));
        g.ellipse(x,y,s,h,0,a,b);
      }
      g.strokeStyle='#0921328c';g.lineWidth=3.65;g.stroke();
      g.lineWidth=lit?2.7:1.95;g.strokeStyle=lit?color:C.FX.alpha(color,.84);g.stroke();
      const y0=y+h,top=lit?'#fff3b9':stars>1?mark:color;
      g.beginPath();
      for(let i=0;i<stars;i++){
        const p=x+(i-(stars-1)*.5)*7.75;
        g.moveTo(p-3.55,y0);g.lineTo(p,y0-2.66);g.lineTo(p+3.55,y0);g.lineTo(p,y0+2.66);g.closePath();
      }
      g.strokeStyle='#122134bc';g.lineWidth=1.35;g.stroke();
      g.fillStyle=top;g.fill();
    }
    draw(g,b,frames,chosen){
      const a=this.mask,[shade,density,glaze]=pigments[b.weather]||pigments.court;
      const skin=b.active3D(),fine=b.settings.quality==='high';
      a.clearRect(0,0,this.w,this.h);
      a.fillStyle=shade;
      g.save();
      for(const f of frames){
        if(f.dying>=1)continue;
        const {u,x,y,size}=f;
        const d=C.CourtLight.direction(b.weather,x);
        const selected=u.slot!==undefined&&(u.slot===chosen||u.slot===b.over);
        this.lift=f.lift+(selected?5:0);this.above=this.lift/this.up;
        this.dx=-d.x*.91;this.dy=-d.z*this.pitch*.91;
        const air=this.above/size,fade=1-clamp((f.dying-.49)/.51);
        const opacity=fade/(1+air*1.6);
        const rig=skin?b.actors.get(u.uid):null;
        const strength=fade/(1+air*.7);
        a.globalAlpha=skin?1:strength;
        if(skin&&!f.bench){
          const n=size*1.71+this.above;
          a.fillStyle=this.wash(x,y,n*this.dx,n*this.dy,shade,strength);
        }
        this.ink(g,x,y+1,size*.683,size*.302,opacity*.55);
        if(!f.bench&&fine){
          // Rough wet stone catches a short wash of cloth and sky colour.
          g.globalAlpha=1;
          C.FX.aura(g,x,y+size*.34,size*.43,u.boss?'#ff915a':C.heroes[u.id].color,glaze*opacity,.51);
        }
        if(rig?.root.visible)this.actor(g,rig,f,fade);
        else if(!skin)this.sprite(g,b,f,fade);
      }
      if(!skin){
        a.globalAlpha=1;a.globalCompositeOperation='source-in';a.fillRect(0,0,this.w,this.h);
        a.globalCompositeOperation='source-over';
      }
      g.beginPath();g.moveTo(345,151);g.lineTo(1255,151);g.lineTo(1418,619);g.lineTo(182,619);g.closePath();g.clip();
      const p=this.penumbra;
      if(fine){
        p.clearRect(0,0,p.canvas.width,p.canvas.height);
        p.drawImage(a.canvas,0,0,p.canvas.width,p.canvas.height);
        g.globalAlpha=density*.43;
        g.drawImage(p.canvas,0,0,this.w,this.h);
      }
      g.globalAlpha=density*(fine?.66:1);
      g.drawImage(a.canvas,0,0,this.w,this.h);
      g.restore();
    }
  }
  C.ShadowField=ShadowField;
})(globalThis.Folio);
