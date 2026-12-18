/* 绝不认书 · 水浒卷。兵器、身法和招式均按回放时间绘制。 */
(function (C) {
  'use strict';
  const {mix,tau,clamp}=C.space;
  const pi=Math.PI;
  const alpha=(col,a)=> col+Math.round(clamp(a)*255).toString(16).padStart(2,'0');
  const rand=n=>{const x=Math.sin(n*97.157+324.27)*45761.625;return x-Math.floor(x);};
  function ellipse(g,x,y,w,h,fill,line,weight=1) {
    g.beginPath();g.ellipse(x,y,Math.abs(w),Math.abs(h),0,0,tau);
    if(fill){g.fillStyle=fill;g.fill();}
    if(line){g.lineWidth=weight;g.strokeStyle=line;g.stroke();}
  }
  function stroke(g,x,y,X,Y,color,w) {
    g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.lineWidth=w;g.strokeStyle=color;g.stroke();
  }
  function star(g,x,y,r,c,arms=4,ang=0,thin=.28) {
    g.beginPath();
    for(let i=0;i<arms*2;i++) {
      const a=ang+i*pi/arms-pi/2, radius=r*(i%2?thin:1);
      g.lineTo(x+Math.cos(a)*radius,y+Math.sin(a)*radius);
    }
    g.fillStyle=c;g.closePath();g.fill();
  }
  function aura(g,x,y,w,c,a=.65,squash=1) {
    if(w<.4 || a<=0)return;
    // Fold inherited opacity into the stops. Some canvas backends otherwise
    // launch an extra compositing pass on the first translucent gradient.
    const opacity=g.globalAlpha;
    a*=opacity;g.globalAlpha=1;
    const grad=g.createRadialGradient(x,y,0,x,y,w);
    grad.addColorStop(0,alpha(c,a));grad.addColorStop(.38,alpha(c,a*.48));grad.addColorStop(1,alpha(c,0));
    if(squash!==1) {g.save();g.translate(0,y);g.scale(1,squash);g.translate(0,-y);}
    g.fillStyle=grad;g.fillRect(x-w,y-w,w*2,w*2);
    if(squash!==1) g.restore();
    g.globalAlpha=opacity;
  }
  function text(g,s,x,y,size,c,weight=800,serif=false) {
    g.font=weight+' '+size+'px '+(serif?'"KaiTi","SimSun",serif':'"Microsoft YaHei",sans-serif');
    g.textAlign='center';g.textBaseline='middle';
    g.strokeStyle='#081827f2';g.lineWidth=Math.max(2.2,size*.16);g.lineJoin='round';g.strokeText(s,x,y+1);
    g.fillStyle=c;g.fillText(s,x,y);
  }
  function sparks(g,x,y,color,t,n,wide,seed,swirl=false) {
    if(t<=0 || t>=1)return;
    for(let i=0;i<n;i++){
      const a=tau*rand(seed+i*7)+(swirl?t*1.8:0), v=wide*(.36+.72*rand(i+seed*13));
      const r=v*(1-Math.pow(1-t,3)), px=x+r*Math.cos(a), py=y+r*.72*Math.sin(a)+(swirl?-t*wide:wide*(t*t-.63*t));
      const size=(1-t)*(2+rand(seed+i)*6);
      if(i%3===0)star(g,px,py,size*1.45,i%2?'#fffcd5':color,4,t);
      else stroke(g,px,py,px+Math.cos(a)*size*1.9,py+Math.sin(a)*size*1.9,i%2?color:'#fff2af',size*.43);
    }
  }
  function arc(g,x,y,r,angle,t,color,glowing=true) {
    if(t<0||t>=1)return;
    g.save();g.translate(x,y);g.rotate(angle);g.scale(1,.67);g.globalAlpha*=Math.sin(pi*Math.pow(t,.66));
    const a=-2.8+3.9*t,b=a+pi*(1.15-t*.55);
    // Tapered ink stroke stays close to the rim so the weapon stays visible.
    g.beginPath();g.arc(0,0,r,a,b);
    for(let j=11;j>=0;--j){
      const f=j/12,angle=mix(a,b,f),width=Math.sin(f*pi)*(.12+.12*f);
      g.lineTo(Math.cos(angle)*r*(1-width),Math.sin(angle)*r*(1-width));
    }
    g.closePath();g.fillStyle=alpha(color,.81);g.fill();
    g.beginPath();g.arc(0,0,r,a,b);
    if(glowing){g.strokeStyle=alpha(color,.27);g.lineWidth=12;g.stroke();}
    g.strokeStyle='#fff7d9';g.lineWidth=1+3*(1-t);g.stroke();
    g.beginPath();g.arc(0,0,r+6,a+.55,b+.12);g.strokeStyle=color;g.lineWidth=1.6;g.stroke();
    g.restore();
  }
  function beam(g,x,y,X,Y,color,w,core='#fff8dc') {
    stroke(g,x,y,X,Y,alpha(color,.19),w*3);
    stroke(g,x,y,X,Y,alpha(color,.84),w*1.23);
    stroke(g,x,y,X,Y,core,w*.46);
  }
  // Eight groups of broken and solid lines around the formation.
  function sigil(g,p,r,t,color,mode=8) {
    if(!p || r<=0)return;
    g.save();g.translate(p.x,p.y);g.scale(1,.49);g.rotate(t);
    ellipse(g,0,0,r,r,alpha(color,.10),alpha(color,.9),1.7);
    ellipse(g,0,0,r*.67,r*.67,null,'#fff2c889',1.1);
    // All eight groups share one colour. Batching these short dashes is
    // particularly useful when both teams cast at the same time.
    g.beginPath();
    for(let j=0;j<mode;j++){
      g.rotate(tau/mode);
      for(let k=0;k<3;k++){
        const d=r*(.74+.083*k),m=r*.14;
        g.moveTo(d,-m);
        if(!(j & (1<<k))){g.lineTo(d,-m*.3);g.moveTo(d,m*.3);}
        g.lineTo(d,m);
      }
    }
    g.lineWidth=1.9;g.strokeStyle=color;g.stroke();
    g.restore();
  }
  function aimPos(p) {return {x:p.x,y:p.y-p.size*.76-(p.lift||0)};}
  function poly(g,points,fill,edge,width=1) {
    g.beginPath();g.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
    g.closePath();g.fillStyle=fill;g.fill();
    if(edge){g.strokeStyle=edge;g.lineWidth=width;g.stroke();}
  }
  function pulse(g,p,c,t,radius,id) {
    if(t<0||t>1||!p)return;
    const r=radius*(.36+.64*(1-(1-t)**3));
    g.save();g.globalAlpha*=1-t*t;
    ellipse(g,p.x,p.y,r,r*.49,alpha(c,.14),alpha(c,.83),3*(1-t)+.8);
    ellipse(g,p.x,p.y,r*.87,r*.421,null,'#fff7d2',Math.max(.4,2*(1-t)));
    if(id==='shen')ellipse(g,p.x,p.y,r*.72,r*.35,null,c,1.2);
    g.restore();
  }

  function talisman(g,x,y,angle,s) {
    g.save();g.translate(x,y);g.rotate(angle);g.scale(s,s);
    poly(g,[-9,-18,9,-18,9,18,0,15,-9,18],'#ffdb6b','#903f19',1.6);
    g.strokeStyle='#b6331d';g.lineWidth=1;g.strokeRect(-6,-15,12,27);
    g.fillStyle='#b6331d';g.textAlign='center';g.textBaseline='middle';
    g.font='bold 11px "KaiTi","SimSun",serif';
    g.fillText('甲',0,-8);g.fillText('馬',0,5);
    g.restore();
  }
  function pennant(g,x,y,q) {
    g.save();g.translate(x,y);g.rotate(-.19);
    stroke(g,0,18,0,-32,'#553128',4);stroke(g,0,18,0,-32,'#ffcd66',1.6);
    const k=Math.sin(q*12)*5;
    poly(g,[0,-28,14,-24+k,33,-23,25,-14+k,33,-5,13,-6+k,0,-10],
      '#a22622','#ffd76d',2);
    poly(g,[5,-24,18,-18+k,5,-13],'#ffebad');
    g.restore();
  }
  function arrowhead(g,id,c) {
    const len=id==='moon'?24:40;
    stroke(g,-len,0,0,0,'#241923',5);
    stroke(g,-len,0,0,0,'#fff0b9',2.4);
    for(const d of [-1,1]){
      poly(g,[-len,0,-len-5,d*6,10-len,d*5,17-len,0],id==='rime'?'#edfbff':c,'#363140');
      stroke(g,9-len,0,2-len,5*d,c,1.5);
    }
    poly(g,[11,0,-6,-6,-3,0,-6,6],'#fffce3','#243443',1.5);
    poly(g,[8,0,-3,0,-5,4],c);
    stroke(g,-10,0,-7,0,'#b93429',4.8);
  }
  // The event clock is also the particle clock. A seek rebuilds the same
  // silhouettes without retaining the previous screen, particles or paths.
  // Design references: Three-VFX lifetime channels and tapered trails,
  // Anime-Speed-Lines radial masks. Drawn locally in Canvas, no GPU plugin.
  const contactTime=(dt,hit)=>Math.abs(dt-hit)<1e-6?0:dt-hit;
  const flightPhase=(t,travel)=>Math.abs(t+travel)<1e-6?0:1+t/travel;
  const easeOut=q=>1-(1-clamp(q))**3;
  const smooth=q=>{q=clamp(q);return q*q*(3-2*q)};
  const white='#fffbe5',ice='#e7fcff',ink='#112337';
  // A trimmed quadratic following the actual weapon or missile path. Draw
  // both banks as one blade to avoid the dots created by overlapping strokes.
  // The widening edge, narrow lip and dry filaments share the same tangent.
  const banks=new Float32Array(4*17);
  function ribbon(g,a,m,b,w,c,low,start=0,end=1,edge=white,bias=1){
    const lo=clamp(start),hi=clamp(end);
    if(hi-lo<.002||w<.04)return;
    const n=low?6:10;
    const ux=m.x-a.x,uy=m.y-a.y,vx=b.x-m.x-ux,vy=b.y-m.y-uy;
    for(let i=0;i<=n;i++){
      const t=i/n,u=mix(lo,hi,t),p=i*4;
      const x=a.x+(2*ux+vx*u)*u,y=a.y+(2*uy+vy*u)*u;
      const dx=ux+vx*u,dy=uy+vy*u;
      // Broad shoulder just before the tip, narrow trailing edge.
      const half=w*2*t*(1-t)*(.46+1.13*t)*bias/Math.max(.001,Math.sqrt(dx*dx+dy*dy));
      banks[p]=x;banks[p+1]=y;banks[p+2]=-dy*half;banks[p+3]=dx*half;
    }
    paintBanks(g,n,c,edge,w,low);
  }
  // Both the projectile and the skinned blade use the same tapered ink.
  // Keep the number of vertices stable as the stroke thins on recovery.
  function paintBanks(g,n,c,edge,w,low){
    const paint=(near,far,colour,first=0,last=n)=>{
      g.beginPath();
      let j=first*4;
      g.moveTo(banks[j]+banks[j+2]*near,banks[j+1]+banks[j+3]*near);
      for(j+=4;j<=last*4;j+=4)g.lineTo(banks[j]+banks[j+2]*near,banks[j+1]+banks[j+3]*near);
      for(j=last*4;j>=first*4;j-=4)g.lineTo(banks[j]+banks[j+2]*far,banks[j+1]+banks[j+3]*far);
      g.closePath();g.fillStyle=colour;g.fill();
    };
    // Translucent colour banks, then a finer ivory edge. The core begins
    // later than the outer veil so nearly spent tails do not turn opaque.
    if(!low){
      paint(-2.85,2.38,alpha(c,.095));
      paint(-1.79,1.64,alpha(c,.19));
    }
    paint(-1.09,1.11,alpha(ink,.34));
    paint(-.94,.96,alpha(c,.58));
    paint(-.51,.92,alpha(c,.84),low?0:1);
    paint(-.08,.64,edge,low?0:Math.floor(n*.18));
    if(!low&&w>4){
      const k=smooth((w-4)/3.5);
      paint(-1.78,-1.61,alpha(edge,.72*k),1,n-2);
      paint(1.46,1.62,alpha(c,.85*k),Math.floor(n*.3),n-1);
    }
  }
  function bent(a,b,k){
    return {x:(a.x+b.x)*.5-(b.y-a.y)*k,y:(a.y+b.y)*.5+(b.x-a.x)*k};
  }
  function quad(a,m,b,t){
    const i=1-t;
    return {x:i*i*a.x+2*i*t*m.x+t*t*b.x,y:i*i*a.y+2*i*t*m.y+t*t*b.y};
  }
  // An angular mask restricted to the direction of the blow. One filled
  // path per hue, tapered strokes leaving a gap around the struck figure.
  function impactRays(g,x,y,theta,c,q,r,seed,low){
    if(q<0||q>=1)return;
    g.save();g.translate(x,y);g.rotate(theta);g.globalAlpha*=(1-q)*(1-q*.62);
    const k=easeOut(q),count=low?5:10,bloom=.22+.78*smooth(q*6.8);
    for(let pass=0;pass<2;pass++){
      g.beginPath();
      for(let i=pass;i<count;i+=2){
        const p=rand(seed+i*9.4),z=rand(seed*.7+i*3.7),d=(i%3?0:pi);
        const angle=(p-.5)*(i%3?2.1:2.68)+d,cs=Math.cos(angle),sn=Math.sin(angle);
        const w=(low?1.38:2.03)*(1-q)*(.6+z)*bloom;
        const near=r*(.075+(.17+.47*z)*k),far=near+r*(.14+.33*p)*(1-q)*bloom;
        g.moveTo(near*cs,near*sn);
        g.lineTo((near+4)*cs-sn*w,(near+4)*sn+cs*w);
        g.lineTo(far*cs,far*sn);
        g.lineTo((near+4)*cs+sn*w,(near+4)*sn-cs*w);
        g.closePath();
      }
      g.fillStyle=pass?white:c;g.fill();
    }
    g.restore();
  }
  // A short reflection on metal, oriented along its cutting edge.
  function glint(g,x,y,c,w,theta){
    if(w<.2)return;
    g.save();g.translate(x,y);g.rotate(theta);
    g.scale(1,.55);star(g,0,0,w,c,4,0,.3);star(g,0,0,w*.83,white,4,0,.16);
    g.restore();
  }
  function blossom(g,x,y,r,spin,low){
    if(r<.4)return;
    g.save();g.translate(x,y);g.rotate(spin);
    // Yan Qing's plum hairpin. Five split petals keep the centre open.
    for(let i=0;i<5;i++){
      g.rotate(tau/5);
      g.beginPath();g.moveTo(0,-r*.23);
      g.bezierCurveTo(-r*.42,-r*.64,-r*.27,-r*1.04,0,-r*.83);
      g.bezierCurveTo(r*.27,-r*1.04,r*.42,-r*.64,0,-r*.23);
      g.fillStyle=i%2?'#f4ecff':'#e0d7ff';g.fill();
      if(!low)stroke(g,0,-r*.25,0,-r*.61,'#a590e9',r*.07);
    }
    ellipse(g,0,0,r*.17,r*.17,'#fff3a6');
    g.restore();
  }
  // Small particles trail a moving front. Their absolute age governs
  // distance, gravity, rotation and size even during reverse playback.
  function scatter(g,p,c,q,seed,kind,low,count=10,radius=84){
    if(q<0||q>=1)return;
    const snow=kind==='snow',flower=kind==='flower',hot=kind==='coal';
    const m=low?Math.ceil(count*.38):count;
    g.save();g.translate(p.x,p.y);
    const base=g.globalAlpha;
    for(let i=0;i<m;i++){
      const r=rand(seed+i*9),k=rand(seed*.73+i*3.2);
      const t=(q-r*.13)/(.59+k*.27);
      if(t<=0||t>=1)continue;
      const a=i*2.4+seed*.87+(snow?.82*t:flower?-.28*t:0),f=easeOut(t),w=radius*(.45+.7*k);
      const x=Math.cos(a)*f*w+(snow?27*t:0);
      const y=Math.sin(a)*f*w*.59+radius*(hot?-.33*t:snow?.31*t:.83*t*(t-.69));
      const scale=(1-.7*t)*(2+4*r);
      g.globalAlpha=base*clamp(t*11)*clamp((1-t)*2.3);
      if(flower){
        g.save();g.translate(x,y);g.rotate(a-3*t);
        g.scale(.25+Math.abs(Math.cos(t*5+i)),1);
        g.beginPath();g.moveTo(0,scale);g.quadraticCurveTo(-scale,-scale*.36,0,-scale*1.4);
        g.quadraticCurveTo(scale,-scale*.56,0,scale);
        g.fillStyle=i%2?'#ffedff':'#bba5ff';g.fill();g.restore();
      }else if(snow&&i%4===1)star(g,x,y,scale*1.45,ice,6,a,.24);
      else if(hot)poly(g,[x,y,x-scale,y+scale*.45,x+scale*.32,y-1.6*scale],i%2?c:'#ffdd7c');
      else stroke(g,x,y,x+scale*(snow?1.8:Math.cos(a)),y+scale*(snow?.65:Math.sin(a)),i%3?ice:c,.43*scale);
    }
    g.restore();
  }
  // A short gathering stroke flows inward. Do not brighten the whole board.
  function gather(g,p,c,q,seq,low){
    if(q<=0||q>=1)return;
    const e=smooth(q),r=5+28*(1-e);
    g.save();g.globalAlpha*=Math.sin(pi*q);
    if(!low)aura(g,p.x,p.y,17+20*e,c,.59);
    for(let i=0;i<(low?2:5);i++){
      const a=seq+i*tau/(low?2:5)+e*1.1,x=Math.cos(a),y=Math.sin(a);
      const d=r*(1.2+.5*rand(seq+i));
      poly(g,[p.x+x*d,p.y+y*d,p.x+x*r*.58-y*2,p.y+y*r*.58+x*2,p.x+x*r*.47,p.y+y*r*.47,p.x+x*r*.7+y,p.y+y*r*.7-x],i%2?c:white);
    }
    glint(g,p.x,p.y,c,5+16*e,.72+q);
    g.restore();
  }
  // Reconstruct the visible part of the parabolic path. The projectile
  // and both banks are evaluated on the same tangent at the same time.
  function flight(g,a,b,q,c,id,s,low,linger=0) {
    if(q<0 || q>1+linger || !Number.isFinite(q))return;
    const rock=id==='falcon',cannon=id==='ember',hook=id==='swift',moon=id==='moon';
    const arrow=moon||id==='arrow'||id==='rime',charged=s>1.1;
    const dx=b.x-a.x,dy=b.y-a.y,d=Math.sqrt(dx*dx+dy*dy),f=clamp(q);
    // Even a steep overhead shot must not flip its tangent on a short hop.
    const h=Math.min(.19*d,(rock?32:cannon?22:hook?37:id==='rime'?14:moon?7:10)*s);
    const m={x:(a.x+b.x)/2,y:(a.y+b.y)/2-2*h};
    const {x,y}=quad(a,m,b,f),theta=Math.atan2(dy-4*h*(1-2*f),dx);
    const fade=q>1?smooth((q-1)/linger):0;
    const trail=mix((rock?.06:moon?.17:.32)*f*f,1,fade);
    const reach=smooth(d/140),lift=smooth(q/.14);
    g.save();
    g.globalAlpha*=lift*(1-fade);
    if(hook) {
      g.beginPath();g.moveTo(a.x,a.y);g.quadraticCurveTo((x+a.x)/2,(y+a.y)/2+h,x,y);
      g.strokeStyle='#38293a';g.lineWidth=3;g.stroke();
      g.strokeStyle='#e4d9ff';g.lineWidth=1;g.stroke();
    }
    const size=(cannon?10:moon?7:5.4)*s*(1-fade*.8)*(.4+.6*smooth(f*3))*(.58+.42*reach);
    ribbon(g,a,m,b,size,c,low,trail,f,moon?'#fffaff':white);
    if(!low&&charged&&f>.07){
      const offset=(moon?16:11)*(.47+.53*reach);
      const d={x:m.x+Math.sin(theta)*offset,y:m.y-Math.cos(theta)*offset};
      ribbon(g,a,d,b,2.4*smooth((f-.07)*6),c,true,trail,f-.07,ice);
    }
    if(q>1){g.restore();return;}
    const arrival=1-smooth((q-.83)/.17);
    if(!low)aura(g,x,y,(arrow?13:17)*s,c,.63*arrival);
    if(moon&&charged&&!low){
      const v=quad(a,m,b,Math.max(0,f-.24));
      glint(g,v.x,v.y,c,8*arrival,theta+.36);
    }
    // The tip reaches the impact point. A point-blank bolt scales down
    // instead of spanning both characters or protruding past the victim.
    const scale=s*(arrow?.51+.33*reach:.76+.24*reach);
    g.translate(x,y);g.rotate(theta);g.scale(scale,scale);
    if(arrow)g.translate(-11,0);
    g.globalAlpha*=smooth(d/28)*arrival;
    if(rock) {
      g.rotate(q*8);
      poly(g,[-9,-5,-3,-9,6,-7,10,2,3,9,-8,6],'#393936','#ffe8a2',2);
      poly(g,[-8,-5,-3,-8,5,-6,0,1,-6,2],'#bab9a4');
      poly(g,[5,-6,9,2,3,7,0,1],'#797a76');
    } else if(cannon) {
      ellipse(g,0,0,8,8,'#1a1d27','#ffbb51',2);
      ellipse(g,2,-3,3,2,'#fff0b6');
      poly(g,[-7,-3,-27,-6,-20,-1,-33,4,-7,3],'#ff9e28');
    } else if(hook) {
      stroke(g,-12,0,7,0,'#eedaff',4);
      for(const sign of [-1,1]){
        g.beginPath();g.moveTo(5,0);g.bezierCurveTo(19,sign*4,4,sign*19,-6,sign*10);
        g.strokeStyle='#fbf2d9';g.lineWidth=2.6;g.stroke();
        poly(g,[-10,sign*6,-2,sign*8,-7,sign*14],'#f9daa4');
      }
    } else if(id==='lyra') {
      stroke(g,-27,0,9,0,'#ecfff4',2);
      stroke(g,-26,0,-19,0,'#eab950',4);
    } else if(id==='shen') talisman(g,0,0,1.4,.8);
    else if(arrow)arrowhead(g,id,c);
    else poly(g,[11,0,-3,-5,-16,0,-3,5],'#fff4c9',c,2);
    g.restore();
  }
  function cannonFlash(g,a,b,t,c,cast,low) {
    if(t<0||t>.28)return;
    const q=t/.28,k=clamp(q*2.6);
    g.save();g.translate(a.x,a.y);g.rotate(Math.atan2(b.y-a.y,b.x-a.x));
    const power=cast?1:.62;
    g.scale(power,power);
    if(k<1){
      g.save();g.globalAlpha*=1-smooth(k);
      aura(g,0,0,49,c,.83);
      poly(g,[0,0,21,-8,16,-19,38,-6,59,-14,44,1,54,9,30,7,21,15],c);
      poly(g,[0,0,28,-5,21,-1,54,0,22,5],white);
      g.restore();
    }
    if(!low){
      const a=g.globalAlpha;
      for(let i=0;i<5;i++){
        const x=4+easeOut(q)*(23+13*rand(i)),y=(i%2?-1:1)*24*q-16*q*q;
        const r=4+(6+4*rand(i))*q;
        g.globalAlpha=a*(1-q)*.65;
        ellipse(g,x,y,r,r*.87,i%2?'#e2c3a4':'#685558');
      }
    }
    g.restore();
  }
  // Opposed weapon strokes, with faceted steel whips and broad axe heads.
  function twin(g,b,id,q,c,low) {
    if(q<0||q>=1)return;
    const axe=id==='forge';
    for(const d of [-1,1]){
      g.save();g.translate(b.x,b.y);g.scale(d,1);
      const swing=1-(1-q)**3;
      g.globalAlpha*=clamp(q*7)*clamp((1-q)*2);
      g.translate(-32+66*swing,-47+swing*59);
      g.rotate(-.98+swing*2);
      if(axe) {
        stroke(g,0,-10,0,39,'#2d1915',8);stroke(g,0,-10,0,39,'#bc7040',4);
        poly(g,[-6,-14,9,-13,22,-24,28,-9,27,8,20,16,6,6,-6,6],'#272a31','#ffa756',2);
        poly(g,[22,-23,28,-9,27,8,20,16,16,11,19,-3],'#ffefcc');
        stroke(g,-4,-4,6,-4,c,4);
      } else {
        poly(g,[-5,18,-3,-40,0,-44,3,-40,5,18],'#485164','#d1e7ff',1.5);
        poly(g,[-4,15,-2,-40,0,-42,0,15],'#e2f3ff');
        stroke(g,-8,16,8,16,'#ffca80',4);
        stroke(g,0,20,0,34,'#c1864f',5);
      }
      g.restore();
    }
    if(!low)arc(g,b.x,b.y,64,-.9,q,c,false);
  }
  // Use the weapon's projected edge at release. During the follow-through
  // the grip retracts, so smoothly let the tail detach from the model.
  function muzzle(a,b,edges,q){
    const origin=edges?.[0]?.[1];
    if(!origin)return a;
    const d=Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)),reach=Math.min(74/d,.72);
    const w=smooth((q-.06)/.58);
    return {x:mix(origin.x,mix(a.x,b.x,reach),w),y:mix(origin.y,mix(a.y,b.y,reach),w)};
  }
  function sling(g,a,b,t,c,low,edges,seq,travel,wind){
    // The hairpin's petals tighten over the nock, then trace the shot.
    const q=clamp(1+(t+travel)/wind),p=edges?.[0]?.[1]||a;
    const dt=t+travel;
    if(dt<.078){
      g.save();g.globalAlpha*=.8*smooth(q*3)*(1-smooth(dt/.078));
      const aim={x:b.x,y:b.y+3};
      const size=20-10*q-4*smooth(dt/.078);
      if(!low){
        const m={x:(p.x+b.x)*.5,y:(p.y+b.y)*.5-21};
        g.globalAlpha*=.53;
        ribbon(g,p,m,aim,2,c,true,Math.max(0,q-.85),q,ice);
        g.globalAlpha/=.53;
      }
      for(let i=0;i<3;i++){
        const theta=i*tau/3-q*.6+Math.max(0,dt)*4;
        g.beginPath();g.arc(aim.x,aim.y,size,theta,theta+.92);
        g.lineWidth=1.42;g.strokeStyle='#f1eaff';g.stroke();
      }
      if(!low)blossom(g,p.x,p.y,5+q*5,-q,false);
      g.restore();
    }
    if(dt>0&&t<.11){
      const age=dt/(.11+travel),run=.44*easeOut(age);
      g.save();g.globalAlpha*=.88*smooth(dt/.045)*(1-smooth(age));
      g.translate(mix(p.x,b.x,run),mix(p.y,b.y,run));
      g.rotate(Math.atan2(b.y-p.y,b.x-p.x));
      const l=14+21*easeOut(age),h=7+13*age;
      ribbon(g,{x:4,y:-l},{x:-h,y:0},{x:4,y:l},5*(1-age),'#ae86fe',low,0,1,'#fffaff');
      g.restore();
    }
    if(t>=0&&t<.61){
      const q=t/.61;
      scatter(g,b,c,q,seq,'flower',low,low?10:13,73);
      if(q<.59){
        g.save();g.globalAlpha*=.85*clamp((.59-q)*3);
        blossom(g,b.x,b.y,10+15*easeOut(q*2),.1+q*1.4,low);
        g.restore();
      }
    }
  }
  // Read real edge positions in board space at fixed instants. Nothing is
  // emitted per frame: frames skipped at 2x, cuts, replays and direct seeks
  // use the same knots. Both hands share each pose. Only the newest knot
  // moves with the live tip; a recovering wrist cannot reel the stroke back.
  const knots=new Array(7),xk=new Float64Array(7),yk=new Float64Array(7);
  const vxk=new Float64Array(7),vyk=new Float64Array(7);
  function sweep(g,e,id,t,c,low,edges,project){
    if(!edges||project?.length<2)return false;
    const strong=e.type==='cast',heavy=id==='forge'||id==='tusk'||id==='knight';
    const span=strong?.184:.112,life=strong?.245:.164;
    if(t<=-span||t>=life)return true;
    const count=low?3:strong?5:4,progress=clamp(1+t/span);
    const head=progress*count,last=Math.floor(head);
    const age=clamp(t/life),tail=smooth((age-.02)/.98);
    const hit=e.t+e.hit;
    for(let i=0;i<=last;i++){
      knots[i]=project(e.uid,hit-(count-i)*span/count);
      if(!knots[i])return false;
    }
    const extra=t>0?.92*easeOut(age*1.62):head-last;
    const hi=last+extra,lo=(.08*progress+.92*tail)*hi;
    if(hi-lo<.001)return true;
    const power=smooth(progress*2.68)*(.46+.54*smooth((progress-.15)/.78))*(1-smooth(age));
    const many=edges.length;
    const n=low?7:strong?16:14;
    for(let hand=0;hand<many;hand++){
      if(low&&hand&&!strong)break;
      for(let i=0;i<=last;i++){
        const p=knots[i][hand]?.[1];
        if(!p)return false;
        xk[i]=p.x;yk[i]=p.y;
      }
      const tip=edges[hand][1];
      if(extra>0){
        if(t<=0){
          xk[last+1]=tip.x;yk[last+1]=tip.y;
        }else{
          // Momentum carries a short filament on the incoming tangent.
          // No post-hit animation sample can turn an old trail around.
          const dx=.78*(xk[last]-xk[last-1])+.34*(xk[last-1]-xk[last-2]);
          const dy=.78*(yk[last]-yk[last-1])+.34*(yk[last-1]-yk[last-2]);
          const run=extra*Math.min(1,(strong?34:22)/Math.max(.1,Math.sqrt(dx*dx+dy*dy)));
          xk[last+1]=xk[last]+run*dx;yk[last+1]=yk[last]+run*dy;
        }
      }
      // Time-weighted Hermite tangents keep the previous stroke stable
      // when a new fixed knot enters, even a fraction of a frame later.
      const end=extra>0?last+1:last;
      if(!end)continue;
      for(let i=0;i<=end;i++){
        const left=Math.max(0,i-1),right=Math.min(end,i+1);
        const h=(right===end?hi:right)-left;
        vxk[i]=(xk[right]-xk[left])/h;vyk[i]=(yk[right]-yk[left])/h;
      }
      let length=0;
      for(let i=0;i<=n;i++){
        const s=mix(lo,hi,i/n),j=Math.min(end-1,Math.floor(s)),k=j+1,p=i*4;
        const h=k===end?hi-j:1,f=(s-j)/h,a=f*f*(3-2*f);
        const l=h*f*(1-f)*(1-f),r=h*f*f*(f-1);
        const x=mix(xk[j],xk[k],a)+vxk[j]*l+vxk[k]*r;
        const y=mix(yk[j],yk[k],a)+vyk[j]*l+vyk[k]*r;
        if(i){
          const dx=x-banks[p-4],dy=y-banks[p-3];
          length+=Math.sqrt(dx*dx+dy*dy);
        }
        banks[p]=x;banks[p+1]=y;banks[p+2]=length;
      }
      const scale=(strong?heavy?19:15:heavy?10:8)*(hand?.79:1);
      const w=scale*(.53+.47*progress)*(1-.72*age)*smooth(length/68);
      const tint=id==='thorn'&&strong?(hand?'#ff8c51':'#ffca80'):c;
      const rim=id==='forge'?'#fff0af':id==='wolf'||id==='warden'||id==='tusk'?ice:white;
      g.save();g.globalAlpha*=power*(strong?.94:.83)*(hand?.88:1);
      if(w>.33){
        for(let i=0;i<=n;i++){
          const p=i*4,left=Math.max(0,p-4),right=Math.min(n*4,p+4);
          const dx=banks[right]-banks[left],dy=banks[right+1]-banks[left+1];
          const k=banks[p+2]/length;
          const gain=2*w*k*(1-k)*(.39+1.37*k)/Math.max(.001,Math.sqrt(dx*dx+dy*dy));
          banks[p+2]=-dy*gain;banks[p+3]=dx*gain;
        }
        paintBanks(g,n,tint,rim,w,low);
      }
      if(!low){
        const x=xk[end],y=yk[end],p=4*(n-2);
        const angle=Math.atan2(y-banks[p+1],x-banks[p]);
        const r=(strong?13:8.5)*(1-smooth(age*2.5));
        if(strong&&r>1)aura(g,x,y,2.15*r,tint,.48);
        glint(g,x,y,tint,r,angle);
      }
      g.restore();
    }
    return true;
  }
  // The inner edge starts at the guard. The brighter edge follows the
  // weapon, then continues through the contact towards the fading tip.
  function drawCut(g,a,b,t,c,low,edges,sign,strong=false,id=''){
    const wind=strong?.155:.102,life=strong?.32:.206;
    if(t< -wind||t>=life)return;
    const lg=Math.max(1,Math.hypot(b.x-a.x,b.y-a.y));
    const dx=(b.x-a.x)/lg,dy=(b.y-a.y)/lg;
    const offset=(run,side)=>({x:b.x+dx*run-dy*side,y:b.y+dy*run+dx*side});
    const [guard,tip]=edges||[offset(-lg*.76,12*sign),offset(-lg*.58,28*sign)];
    const glaze=smooth((t+wind)/(.67*wind)),strike=clamp(1+t/wind),fade=clamp(t/life);
    const advance=strike*strike,flow=easeOut(fade*1.49);
    const extent=strong?54:34;
    const p=offset(-lg*(strong?.66:.58),sign*extent*.39);
    // The cutting edge is brightest at contact. After that the trailing
    // light is no longer pulled back with the recovering arm.
    const tail={x:mix(guard.x,p.x,flow),y:mix(guard.y,p.y,flow)};
    const launch={x:mix(guard.x,tip.x,glaze),y:mix(guard.y,tip.y,glaze)};
    const end=offset(extent*.77,-sign*extent*.83);
    const head={x:mix(mix(launch.x,b.x,advance),end.x,flow),y:mix(mix(launch.y,b.y,advance),end.y,flow)};
    const curve=offset(-lg*.25,sign*extent*(strong?1.39:1.13));
    const bend=strong?easeOut(strike):strike;
    const mid={x:mix(launch.x,curve.x,bend),y:mix(launch.y,curve.y,bend)};
    const w=(strong?14:id==='knight'||id==='forge'?11:8)*(.28+.72*strike)*(1-fade*.86);
    g.save();g.globalAlpha*=glaze*clamp((1-fade)*1.85);
    if(strong&&!low)aura(g,head.x,head.y,39,c,.75*(1-fade));
    ribbon(g,tail,mid,head,w,c,low,smooth((fade-.12)/.87),1,white,sign);
    if(!low){
      glint(g,head.x,head.y,c,(strong?14:8)*(1-fade),Math.atan2(head.y-mid.y,head.x-mid.x));
      if(strong&&strike>.48){
        g.globalAlpha*=smooth((strike-.48)/.3);
        const brush=offset(-lg*.25,sign*extent*1.9);
        ribbon(g,tail,brush,head,5*(1-fade),c,true,clamp(fade),1,white,sign);
      }
    }
    g.restore();
  }
  function crossedBlades(g,a,b,t,c,low,edges,swept) {
    if(t<-.23||t>=.39)return;
    if(t<.075&&edges){
      const f=smooth((t+.23)/.19)*(1-smooth((t+.012)/.087));
      for(const [guard,tip] of edges){
        g.save();g.globalAlpha*=f;
        beam(g,guard.x,guard.y,tip.x,tip.y,c,2.8,white);
        if(!low)glint(g,tip.x,tip.y,c,10*f,t*7);
        g.restore();
      }
    }
    // Sprite mode has no joints and uses two mirrored analytical arcs.
    if(!swept)for(let i=0;i<2;i++){
      const sign=i===0?1:-1;
      drawCut(g,a,b,t*(i&&t<0?1.19:1),i?'#ff9d5c':'#ffc67c',low,edges?.[i],sign,true);
    }
    if(t<0)return;
    const age=t/.39,reach=easeOut(age*1.92),phi=Math.atan2(b.y-a.y,b.x-a.x);
    g.save();g.translate(b.x,b.y);g.rotate(phi);
    g.globalAlpha*=.94*(1-smooth(age))*smooth(age*11);
    for(const d of [-1,1]){
      const r=12+reach*(low?28:43);
      ribbon(g,{x:-r*.82,y:d*r*.72},{x:0,y:d*r*.1},{x:r*.88,y:-d*r*.84},(1-age)*11,c,low,age*.7,1,white);
    }
    g.restore();
  }
  function thrust(g,a,b,t,c,low,edge){
    if(t<-.11||t>.22)return;
    const [guard,tip]=edge||[a,b];
    const q=clamp(1+t/.11),fade=clamp(t/.22),slide=easeOut(fade);
    const theta=Math.atan2(b.y-a.y,b.x-a.x),dx=Math.cos(theta),dy=Math.sin(theta);
    g.save();g.globalAlpha*=q*clamp((1-fade)*2.1);
    const p={x:mix(guard.x,a.x,slide),y:mix(guard.y,a.y,slide)};
    const head={x:mix(tip.x,b.x,q*q)+dx*32*slide,y:mix(tip.y,b.y,q*q)+dy*32*slide};
    const m=bent(p,head,-.09);
    ribbon(g,p,m,head,10*(1-fade),c,low,fade,1,ice);
    if(!low){
      for(const side of [-1,1])ribbon(g,p,bent(p,head,side*.29),head,2.6*(1-fade),c,true,fade,.96,ice);
      glint(g,head.x,head.y,c,15*(1-fade),theta);
    }
    g.restore();
  }
  function lash(g,a,b,t,c,id,low,edges,seq){
    if(id==='wolf'||id==='warden'||id==='page'){
      thrust(g,a,b,t,c,low,edges?.[0]);return;
    }
    const twin=edges?.length===2||['forge','tusk','thorn','ash','swift'].includes(id);
    const sign=seq%2===0?1:-1;
    drawCut(g,a,b,t,c,low,edges?.[0],sign,false,id);
    if(twin&&!low)drawCut(g,a,b,t-.026,c,true,edges?.[1],-sign,false,id);
  }
  function staff(g,p,q) {
    if(q<0||q>1)return;
    const stamp=clamp(q*3);
    g.save();g.translate(p.x+29,p.y-36*(1-stamp));
    g.globalAlpha*=clamp(q*8)*clamp((1-q)*1.7);
    stroke(g,0,0,0,-96,'#492c21',8);
    stroke(g,-1,0,-1,-96,'#ffd170',3);
    stroke(g,-6,-84,6,-84,'#ffda84',5);
    g.beginPath();g.moveTo(-23,-118);g.bezierCurveTo(-24,-77,24,-77,23,-118);
    g.bezierCurveTo(14,-98,-14,-98,-23,-118);
    g.fillStyle='#fff4bc';g.strokeStyle='#a96a2d';g.lineWidth=2;g.fill();g.stroke();
    for(const d of [-1,1])ellipse(g,d*10,-87,5,9,null,'#ffc153',2);
    if(stamp>=1)ellipse(g,0,0,25*q,12*q,null,'#fff3b5',3);
    g.restore();
  }
  function crescent(g,r,start,len,w,c,edge,low){
    if(r<=.5||w<=.25||Math.abs(len)<.03)return;
    const end=start+len,n=low?9:16;
    g.beginPath();g.arc(0,0,r,start,end,len<0);
    for(let i=n-1;i>=0;i--){
      const k=i/n,a=start+len*k,d=r-w*4*k*(1-k)*(.6+.8*k);
      g.lineTo(Math.cos(a)*d,Math.sin(a)*d);
    }
    g.closePath();g.fillStyle=c;g.fill();
    g.beginPath();g.arc(0,0,r,start+len*.18,end,len<0);
    g.strokeStyle=edge;g.lineWidth=Math.min(w*.35,2.5);g.stroke();
    if(!low){
      g.beginPath();g.arc(0,0,r+5,start+len*.3,end-len*.15,len<0);
      g.strokeStyle=alpha(edge,.63);g.lineWidth=1.65;g.stroke();
    }
  }
  // A ridged brush with a bright frost rim and several streaks that
  // break out of the wake. The endpoint is the projected spear tip.
  function snowWake(g,theta,r,sweep,q,c,low){
    if(q<.004||r<4)return;
    g.save();g.rotate(theta);g.globalAlpha*=q;
    const n=low?11:20;
    const bank=(d,from,to,colour)=>{
      g.beginPath();
      for(let i=from;i<=to;i++){
        const f=i/n,v=sweep*f,k=f*(1-f);
        const radius=r+f*18+6*Math.sin(v*2.15)*f;
        const tooth=i%5===0?.36:i%3===0?.78:1;
        const w=radius-4*d*k*(.57+.43*tooth);
        const x=w*Math.cos(v),y=w*Math.sin(v);
        if(i===from)g.moveTo(x,y);else g.lineTo(x,y);
      }
      for(let i=to;i>=from;i--){
        const f=i/n,v=sweep*f,radius=r+f*18+6*Math.sin(v*2.15)*f;
        g.lineTo(radius*Math.cos(v),radius*Math.sin(v));
      }
      g.fillStyle=colour;g.closePath();g.fill();
    };
    bank(33,0,n,'#8bcbfd38');
    bank(18,0,n-1,'#92e8ff6e');
    if(!low)bank(10,0,n-3,'#caeeffa8');
    bank(4,0,n-1,'#f4ffff');
    if(!low){
      // Ice splinters peel from the wind along its changing tangent.
      for(let i=0;i<14;i++){
        const v=sweep*(.08+.84*rand(i+22));
        const u=rand(i*11),radius=r+26*rand(i+13)+11;
        const cs=Math.cos(v),sn=Math.sin(v);
        const x=radius*cs,y=radius*sn,z=(6+19*u)*q;
        poly(g,[x,y,x+sn*z-cs*2.8,y-cs*z-sn*2.8,x+sn*(z+9),y-cs*(z+9)],i%4===0?'#87c6ff':'#effbff');
      }
    }
    g.restore();
  }
  function windSnow(under,g,o,t,c,low,seq,edges,enemy,impact){
    if(t<-.27||t>.8)return;
    const a=aimPos(o),front=clamp((t+.23)/.29),fade=clamp(t/.78);
    const grip=edges?.[0]?.[0],tip=edges?.[0]?.[1];
    const facing=Math.atan2((enemy.y-a.y)/.64,enemy.x-a.x);
    const flow=easeOut(fade),w=clamp(front*2.8)*(1-smooth((t-.08)/.49));
    const phi=facing+2.7*(1-smooth(front))-flow*2.6;
    // The foot of the whirlwind is mostly transparent. Leave room under
    // the boots for the faction marker and the target's incoming hit.
    under.save();under.translate(o.x,o.y-3);under.scale(1,.49);
    if(!low)aura(under,0,0,141,'#56c0ff',.48*w);
    const radius=58+easeOut(front)*58+flow*33;
    under.globalAlpha*=w*.69;
    crescent(under,radius,phi,.44*pi,23,'#67b8ff77',ice,low);
    crescent(under,radius*.93,phi+pi,-1.67,14,'#c1f5ff88',ice,true);
    if(!low)crescent(under,radius*1.12,phi+1.81,1.16,9,'#8ae2ff84',ice,true);
    under.restore();
    if(t<.08&&tip){
      const charge=smooth((t+.27)/.18)*(1-smooth(t/.08));
      g.save();g.globalAlpha*=charge;
      beam(g,grip.x,grip.y,tip.x,tip.y,c,3,ice);
      if(!low){
        aura(g,tip.x,tip.y,43,'#75d2ff',.64);
        glint(g,tip.x,tip.y,c,16,t*12);
      }
      g.restore();
    }
    const leave=smooth(t/.122),swirl=flow*3.87;
    let lead=facing+(t<0?2.3*(1-smooth((t+.22)/.22)):-swirl),reach=94+25*front+19*flow;
    const end=impact?.[0]?.[1]||tip;
    if(end&&leave<1){
      const x=end.x-a.x,y=(end.y-a.y)/.64;
      const actual=Math.atan2(y,x);
      // Unwrap the shortest turn once, before adding the free spin.
      // Re-evaluating that turn against the spinning target can jump by 2π.
      const correction=Math.atan2(Math.sin(facing-actual),Math.cos(facing-actual));
      lead=actual+correction*leave-swirl*smooth(t/.066);
      reach=mix(Math.hypot(x,y),reach,leave);
    }
    const len=(.23+front*.79)*pi*(1-fade*.83);
    g.save();g.translate(a.x,a.y);g.scale(1,.64);
    snowWake(g,lead,reach,len,w,c,low);
    if(!low){
      g.globalAlpha*=w;
      crescent(g,reach-16,lead,.78,9,'#ff7254c9','#fff2c8',true);
      crescent(g,reach*.71,lead+len*.63,len*.44,6,'#d3eeffaa',ice,true);
    }
    g.restore();
    if(t>=-.17)scatter(g,a,c,(t+.17)/.97,seq,'snow',low,43,152);
  }
  function thunder(under,g,b,loc,t,c,low,seq) {
    if(t<-.2||t>=.45)return;
    // Each of the five strokes follows a stable, forked crack. Animate the
    // head and tail independently instead of re-rolling the path each frame.
    const age=clamp(t/.45),charge=clamp(1+t/.2),glow=1-smooth(age);
    const phi=seq*.26;
    g.save();
    g.globalAlpha*=glow;
    if(!low){
      aura(g,b.x,b.y-114,65,'#82afff',.54*charge*glow,.39);
      if(t>=0)aura(g,b.x,b.y,64,ice,.49*clamp(1-age*2));
    }
    const intensity=g.globalAlpha;
    for(let k=-2;k<=2;k++){
      const d=Math.abs(k),front=clamp(1+t/(.152-.029*d)),retreat=clamp((age-.08)/(.72+.073*d));
      if(front<=retreat)continue;
      g.globalAlpha=intensity*smooth(front*8)*(1-smooth((retreat-.83)/.17));
      const x=b.x+k*42,z=b.y-163+d*18;
      const width=1.3+(2-d)*1.32;
      const N=8;
      g.beginPath();
      let prevX=x,prevY=z;
      for(let j=1;j<=N;j++){
        const q=j/N,s=(j-1)/N;
        const px=mix(x,b.x+k*8,q)+(j===N?0:(rand(seq+17*k+j)-.5)*28);
        const py=mix(z,b.y+d*4,q);
        if(s<=front&&q>=retreat){
          const m=clamp((retreat-s)*N),n=clamp((front-s)*N);
          g.moveTo(mix(prevX,px,m),mix(prevY,py,m));g.lineTo(mix(prevX,px,n),mix(prevY,py,n));
          if(!low&&front>q&&j===4){
            // A fork grows out of the passing front and contracts before
            // the root dissolves. A whole branch never pops on in one frame.
            const dir=k<0?-1:1;
            const spread=smooth((front-q)*3.45)*(1-smooth((retreat-.16)/.34));
            g.lineTo(px+dir*21*spread,py+16*spread);
            g.lineTo(px+dir*17*spread,py+14*spread);
            g.lineTo(px+dir*37*spread,py+36*spread);
          }
        }
        prevX=px;prevY=py;
      }
      if(!low){g.lineWidth=width*4.2;g.strokeStyle='#4b7dff39';g.stroke();}
      g.lineWidth=width*2.14;g.strokeStyle='#74c7ffc2';g.stroke();
      g.lineWidth=width;g.strokeStyle=ice;g.stroke();
    }
    g.restore();
    if(t<0||low)return;
    under.save();under.globalAlpha*=glow;under.translate(loc.x,loc.y);under.scale(1,.53);
    for(let k=0;k<5;k++){
      const a=k*tau/5+phi,len=(50+43*rand(seq-k))*easeOut(age*4);
      const x=Math.cos(a)*len,y=Math.sin(a)*len;
      poly(under,[0,0,x*.48-y*.07,y*.48+x*.07,x*.32,y*.45,x,y,x*.57+y*.07,y*.57-x*.07],c);
    }
    under.restore();
  }
  function dragonLance(g,a,b,t,c,low,sign){
    if(t<-.205||t>.32)return;
    const q=clamp(1+t/.205),age=clamp(t/.32),phase=q*(.36+.64*q);
    const m=bent(a,b,.15*sign),p=quad(a,m,b,phase);
    const theta=Math.atan2(mix(m.y-a.y,b.y-m.y,phase),mix(m.x-a.x,b.x-m.x,phase));
    g.save();g.globalAlpha*=smooth(q*4)*(1-smooth(age));
    const start=easeOut(age)*.94;
    ribbon(g,a,m,b,15*(1-age),c,low,start,phase,white,sign);
    if(!low){
      const w=bent(a,b,-.08*sign);
      ribbon(g,a,w,b,4,c,true,start,phase,white,-sign);
      aura(g,p.x,p.y,31,'#ffba46',.68);
    }
    g.translate(p.x,p.y);g.rotate(theta);g.scale(1-age*.44,1-age*.44);
    // A horn, long jaw, comb and curling whisker give the crest a clear
    // silhouette even when the two travelling lances cross.
    poly(g,[-24,-13,-8,-10,-14,-18,4,-8,10,-3,21,-2,19,4,8,6,-6,4,-13,9,-9,0],
      '#b85d1f','#ffe4a1',1.4);
    poly(g,[-9,-9,6,-4,19,0,7,2,-11,-1,-22,4],white);
    poly(g,[-4,-7,6,-4,3,-2],'#852b1e');
    stroke(g,5,7,17,10,'#ffe9ac',1.8);
    if(!low){
      g.beginPath();g.moveTo(14,4);g.bezierCurveTo(7,21,-7,3,-16,16);
      g.strokeStyle='#ffeca8';g.lineWidth=1.35;g.stroke();
    }
    g.restore();
  }
  function surge(g,a,b,q,c,low) {
    g.save();g.globalAlpha*=smooth(q*9)*clamp((1-q)*2);
    const f=clamp(q*1.54);
    for(const d of [-1,1]){
      const x=mix(a.x,b.x,f),y=mix(a.y,b.y,f);
      g.beginPath();g.moveTo(a.x,a.y);
      g.quadraticCurveTo((a.x+x)/2+30*d,(a.y+y)/2-42*d,x,y);
      g.strokeStyle=alpha(c,.78);g.lineWidth=4;g.stroke();
      talisman(g,x+d*19,y+6*d,q*7*d,1.1);
    }
    const count=low?3:6;
    for(let j=0;j<count;j++){
      const angle=tau*j/count+q;
      const r=clamp((q-.32)*1.8)*110;
      if(r>0)talisman(g,b.x+r*Math.cos(angle),b.y+r*.56*Math.sin(angle),angle+.8,1.04);
    }
    g.restore();
  }
  function lasso(under,g,a,b,t,low,edges) {
    const q=smooth((t+.27)/.27),z=clamp(t/.5),rise=easeOut(z*1.6);
    const p=edges?.[0]?.[1]||a;
    const x=mix(p.x,b.x,q),y=mix(p.y,b.y,q)+22*rise;
    const r=10+61*q-32*rise;
    const spin=Math.atan2(b.y-a.y,b.x-a.x)+q*3.8+z*3;
    const angle=.34*(1-q)-.19*rise;
    const point=s=>{
      const u=s+spin;
      return {x:x+r*Math.cos(u),y:y+r*(.46*Math.sin(u)+angle*Math.cos(u))};
    };
    const start=point(0);
    function cord(ctx){
      ctx.strokeStyle='#721331';ctx.lineWidth=6;ctx.stroke();
      ctx.strokeStyle='#ff4445';ctx.lineWidth=4.2;ctx.stroke();
      ctx.strokeStyle='#ffe0a1';ctx.lineWidth=1.28;ctx.stroke();
    }
    // Split the loop at the silhouette. The lower arc closes across the
    // waist while the upper arc passes behind the target.
    for(const side of [0,1]){
      const ctx=side?g:under;
      ctx.save();ctx.globalAlpha*=smooth((t+.35)/.12)*(1-smooth((z-.36)/.64));
      ctx.beginPath();
      for(let j=0;j<=17;j++){
        const v=point((side?0:pi)+j*pi/17-spin);
        if(j===0)ctx.moveTo(v.x,v.y);else ctx.lineTo(v.x,v.y);
      }
      cord(ctx);ctx.restore();
    }
    g.save();g.globalAlpha*=smooth((t+.35)/.12)*(1-smooth(z*1.44));
    g.beginPath();g.moveTo(p.x,p.y);
    g.quadraticCurveTo((p.x+x)/2,(p.y+y)/2-51*(1-rise),start.x,start.y);
    cord(g);
    if(!low){
      g.translate(start.x,start.y);g.rotate(spin+pi*.5);
      poly(g,[0,0,-21,-7,-16,0,-28,7,-6,5],'#ff443f','#ffd680');
      ellipse(g,0,0,4,5,'#ffdc88');
    }
    g.restore();
  }
  function strategy(g,a,b,t,c,edges,low){
    if(t<-.24||t>=.29)return;
    const out=clamp(1+t/.24),q=out*(.28+.72*out);
    const age=clamp(t/.29),release=easeOut(age*.93);
    const p=edges?.[0]?.[1]||a;
    g.save();g.globalAlpha*=smooth(out*3.7)*(1-smooth(age));
    const strength=g.globalAlpha;
    const reach=Math.hypot(b.x-p.x,b.y-p.y);
    for(const sign of [-1,1]){
      const bend=sign*((1-q)*72+17+age*24)/Math.max(1,reach);
      const m=bent(p,b,bend);
      const width=low?18:15;
      const n=Math.max(1,reach/width);
      // The last link turns on the tangent of the curved shot. The brass
      // flashes once when the leading links pull the twin chains taut.
      for(let i=Math.floor(n*release);i<n*q;i++){
        const u=i/n,v=quad(p,m,b,u);
        g.globalAlpha=strength*smooth(n*q-i)*smooth(i+1-n*release);
        const theta=Math.atan2(mix(m.y-p.y,b.y-m.y,u),mix(m.x-p.x,b.x-m.x,u));
        g.beginPath();g.ellipse(v.x,v.y,width*.66,i%2?2.2:4.6,theta,0,tau);
        g.strokeStyle='#623019';g.lineWidth=4.8;g.stroke();
        g.strokeStyle=i%2?'#ffcb69':'#ffe9ac';g.lineWidth=2.4;g.stroke();
      }
      if(!low){
        // The leading flash stays at the far end. Retraction begins at
        // the fan independently, with a dimmer reflection on the last link.
        const v=quad(p,m,b,q);
        g.globalAlpha=strength;
        glint(g,v.x,v.y,c,12*(1-smooth(age*3)),sign*.55+q);
        if(release>0){
          const rear=quad(p,m,b,release);
          glint(g,rear.x,rear.y,c,7*smooth(age*9),sign*.55+release);
        }
      }
    }
    g.restore();
  }
  function heavyPair(under,g,b,loc,t,c,id,low,edges,seq,swept){
    if(t<-.22||t>=.52)return;
    const axe=id==='forge',phase=clamp(1+t/.18),age=clamp(t/.34);
    const f=phase*phase,fall=easeOut(age*1.55);
    if(age<1&&(!swept||(!low&&!axe&&age<.35)))for(let j=0;j<2;j++){
      const sign=j?-1:1,[guard,tip]=edges[j];
      const origin={x:b.x+sign*27,y:b.y-66};
      const start={x:mix(guard.x,origin.x,fall),y:mix(guard.y,origin.y,fall)};
      const end={x:b.x+sign*(axe?16:8),y:b.y+fall*36};
      const head={x:mix(tip.x,end.x,f),y:mix(tip.y,end.y,f)};
      const control={x:mix(tip.x,b.x+sign*(axe?58:32),phase),y:mix(tip.y,b.y-76,phase)};
      g.save();g.globalAlpha*=smooth((t+.22)/.13)*(1-age);
      const metal=axe?'#ffde77':'#ecfbff';
      if(!swept)ribbon(g,start,control,head,(axe?21:12)*(1-age),c,low,age*.87,1,metal,sign);
      else g.globalAlpha*=1-smooth(age/.35);
      if(!low&&!axe){
        // Facets repeat along each iron whip and slide off the tip on release.
        for(let k=0;k<5;k++){
          const q=age*.82+(1-age*.82)*(k+1)/6;
          const p=swept?{x:mix(guard.x,tip.x,q),y:mix(guard.y,tip.y,q)}:quad(start,control,head,q);
          const d=swept?tip.x-guard.x:mix(control.x-start.x,head.x-control.x,q);
          const h=swept?tip.y-guard.y:mix(control.y-start.y,head.y-control.y,q);
          glint(g,p.x,p.y,c,6,Math.atan2(h,d)+pi*.5);
        }
      }
      g.restore();
    }
    if(t<0)return;
    const q=t/.52;
    scatter(g,b,c,q,seq,axe?'coal':'steel',low,axe?23:14,87);
    under.save();under.translate(loc.x,loc.y);under.scale(1,.51);
    under.globalAlpha*=clamp(q*9)*(1-smooth(q));
    const r=easeOut(q*2.38);
    if(axe){
      for(let i=0;i<6;i++){
        under.rotate(tau/6);
        const d=(43+52*rand(seq+i))*r;
        poly(under,[11,0,d*.38,-6,d*.58,2,d,-3,d*.51,8,d*.38,1],'#592626');
        stroke(under,d*.37,-4,d*.49,2,'#ffb749',2.1);
      }
    }else for(let i=0;i<3;i++)crescent(under,31+39*r,i*tau/3+q,1.33,8,c,ice,low);
    under.restore();
  }
  function blast(under,g,b,point,q,c,low,seq) {
    if(q<0||q>=1)return;
    const r=easeOut(q*3),hot=1-smooth(q*1.76);
    under.save();under.translate(point.x,point.y);under.scale(1,.48);
    if(!low)aura(under,0,0,103,'#f46732',.53*hot);
    under.rotate(seq);under.globalAlpha*=(1-q);
    crescent(under,26+100*r,-1.63,2.36,16*hot,'#ff753ad6','#ffdb6a',low);
    crescent(under,30+91*r,1.83,1.59,12*hot,'#ffa75add',white,low);
    under.restore();
    g.save();g.translate(b.x,b.y);
    // Distinct pools of soot and hot gas. Lobes rise only after the iron
    // projectiles have separated, allowing the impact direction to read.
    const n=low?6:11;
    const a=g.globalAlpha;
    for(let j=0;j<n;j++){
      const angle=tau*(j+.3*rand(j+seq))/n;
      const k=rand(seq+j*7),reach=(35+58*k)*r;
      const dx=Math.cos(angle),dy=Math.sin(angle);
      const x=dx*reach,y=dy*reach*.56-46*q*q;
      if(!low){
        const radius=(7+14*k)*(1-.43*q);
        g.globalAlpha=a*clamp(q*8)*(1-q)*.76;
        ellipse(g,x,y,radius,radius*.86,'#482a2d');
        ellipse(g,x+6,y-5,radius*.72,radius*.64,'#7f5141');
        g.globalAlpha=a*hot;
        ellipse(g,x,y+radius*.24,radius*.88,radius*.59,'#ed5130');
        ellipse(g,x-dx*6,y-dy*5,radius*.6,radius*.44,'#ffd671');
      }
      g.globalAlpha=a*hot;
      poly(g,[x+dx*14,y+dy*14,x+dy*6,y-dx*6,x*.5,y*.5,x-dy*6,y+dx*6],j%3?'#ffab26':white);
    }
    g.globalAlpha=a*hot;
    aura(g,0,0,34+39*r,'#ff8027',.92);
    if(!low)impactRays(g,0,0,seq,white,q*1.73,111,seq,false);
    g.restore();
    scatter(g,b,c,q,seq,'coal',low,18,125);
  }
  function wave(g,point,c,q,low) {
    // A narrow curl and its foam peel away at different rates.
    const rise=easeOut(q*1.66);
    for(const d of [-1,1]){
      g.save();g.globalAlpha*=clamp((1-q)*1.8)*clamp(q*11);
      g.translate(point.x,point.y);g.scale(d,1);
      const a={x:-19,y:0},m={x:41+12*rise,y:7-8*rise},b={x:31+12*rise,y:-24-59*rise};
      ribbon(g,a,m,b,18*(1-.4*q),c,low,.44*q,1,ice);
      g.beginPath();g.moveTo(b.x,b.y);
      g.bezierCurveTo(b.x-3,b.y-15,b.x-21,b.y-12,b.x-17,b.y+1);
      g.bezierCurveTo(b.x-19,b.y-7,b.x-5,b.y-4,b.x-7,b.y+5);
      g.fillStyle='#e4ffff';g.fill();
      if(!low)for(let i=0;i<5;i++){
        const f=(i+1)/6;
        const x=b.x+Math.sin(i)*16*rise,y=b.y-38*f*rise*(1-q);
        ellipse(g,x,y,(1-f)*4,(1-f)*6,i%2?c:'#efffff');
      }
      g.restore();
    }
  }
  function blessing(under,g,end,tint,q,id,low,seq){
    const p=aimPos(end);
    const healer=id==='lyra'||id==='halo'||id==='sage';
    const rise=easeOut(q),alphaIn=clamp(q*10),alphaOut=1-smooth((q-.25)/.75);
    under.save();under.translate(end.x,end.y);under.scale(1,.49);
    under.globalAlpha*=alphaIn*alphaOut;
    if(!low)aura(under,0,0,66,tint,.53);
    if(healer){
      // Open a cup of leaves at the feet. Their tips point inward as
      // the healing lights lift clear of the ring.
      const petals=low?5:8;
      for(let i=0;i<petals;i++){
        under.rotate(tau/petals);
        const h=(25+33*rise)*(.84+.16*(i%2));
        under.beginPath();under.moveTo(17,0);
        under.quadraticCurveTo(35,15,h,0);
        under.quadraticCurveTo(31,-12,17,0);
        under.fillStyle=alpha(tint,.34);under.fill();
        if(!low)stroke(under,26,0,h,0,'#e4ffe7',1.3);
      }
    }else{
      for(let i=0;i<4;i++)crescent(under,44+9*rise,i*pi*.5+rise,1.32,7,tint,white,true);
    }
    under.restore();
    g.save();g.globalAlpha*=alphaIn*alphaOut;
    if(!low)aura(g,p.x,p.y,49,tint,.35);
    if(id==='warden')wave(g,end,tint,q,low);
    if(id==='fang')pennant(g,p.x+26,p.y-25*rise,q);
    if(id==='oak'){
      const n=low?6:12,d=42+6*rise;
      // Keep the prayer beads on a single rotating string and split the
      // front and back arcs across the character layer.
      under.save();under.globalAlpha*=alphaIn*alphaOut;
      for(let i=0;i<n;i++){
        const ang=rise*2.7+tau*i/n,y=Math.sin(ang);
        const ctx=y>0?g:under;
        const x=p.x+d*Math.cos(ang),z=end.y-11-61*rise+y*19;
        ellipse(ctx,x,z,3.7,3.7,'#88411b','#ffe389',1.44);
        if(!low)ellipse(ctx,x-1,z-1,1.35,1.35,white);
      }
      under.restore();
    }
    if(id==='halo'){
      const n=low?6:13;
      for(let i=0;i<n;i++){
        const x=p.x+32-rand(seq+i)*64,f=(q*1.69+i*.61)%1;
        const y=p.y-79+f*122;
        stroke(g,x,y,x-4,y+13,alpha('#fff2af',Math.sin(pi*f)),1.8);
      }
    }
    if(id==='sage'||id==='lyra'||id==='halo'){
      for(let i=0;i<(low?4:7);i++){
        const ang=q*3+i*2.4,v=rand(i+seq);
        const x=p.x+(28+19*v)*Math.cos(ang);
        const y=end.y-12-(90+17*v)*rise+18*Math.sin(ang);
        if(id==='sage')ellipse(g,x,y,3.6,5.6,'#ffe38d','#fff6c9');
        if(id==='lyra'){
          stroke(g,x,y,x+8,y-20,'#ecfff2',1.7);
          stroke(g,x+6,y-16,x+9,y-22,'#ffc359',3.2);
        }
        if(i%2===0){
          const w=5+3*v;
          stroke(g,x-w,y,x+w,y,ice,2.1);stroke(g,x,y-w,x,y+w,ice,2.1);
          if(!low)star(g,x,y,w*1.36,tint,4);
        }
      }
    }
    g.restore();
  }
  function bubble(g,x,y,r,c) {
    // A transparent last stop lets the same zero-radius gradient path as
    // aura() draw the shield. The narrow rim is still a separate ink line.
    const gradient=g.createRadialGradient(x,y,0,x,y,r);
    gradient.addColorStop(0,alpha(c,.025));gradient.addColorStop(.45,alpha(c,.025));
    gradient.addColorStop(.945,alpha(c,.17));gradient.addColorStop(.998,alpha(c,.49));
    gradient.addColorStop(1,alpha(c,0));
    g.fillStyle=gradient;g.fillRect(x-r,y-r,r*2,r*2);
    ellipse(g,x,y,r,r,null,alpha(c,.76),1.4);
    g.strokeStyle='#daf8ffb8';g.lineWidth=2;g.beginPath();g.arc(x,y,r-4,-2.68,-1.76);g.stroke();
  }
  // Once the projectile has left the hand, use its recorded release
  // position throughout flight, including the residual trail after impact.
  function sourceEdges(project,e,t,travel,cutAt){
    if(!project)return null;
    if(cutAt!=null)return project(e.uid,cutAt);
    if(travel>0&&t+travel>=-1e-6)return project(e.uid,e.t+e.hit-travel);
    return project(e.uid);
  }
  function castFX(under,g,tape,e,pos,id,c,seq,low,bladeEdges,dt,cutAt,aborted) {
    const t=contactTime(dt,e.hit),f=e.fx;
    const at=f==='heal'||f==='ward'?tape.time:e.t+Math.min(e.hit,dt);
    const targets=(e.targets||[e.target]).map(k=>tape.at(k,at)).filter(Boolean);
    const loc=targets[0]||pos,a=aimPos(pos),b=aimPos(loc);
    const q=clamp(dt/e.hit),travel=aborted?0:C.space.flightTime(e,id);
    const edges=sourceEdges(bladeEdges,e,t,travel,cutAt);
    const active=edges?.[0]?.[1]||a;
    if(t<0)gather(g,active,c,clamp(dt/Math.max(.01,e.hit-travel)),seq,low);
    if(t<.2){
      const warm=smooth(dt/.074);
      under.save();under.globalAlpha*=warm*(1-smooth(t/.2))*.75;
      sigil(under,pos,28+q*29,q*1.15,c);
      if(f==='burst')sigil(under,loc,(id==='shen'?133:86)+17*q,-q*.64,c);
      under.restore();
      if(!low && t<.09)aura(g,a.x,a.y,16+q*25,c,.34*warm*(1-smooth((t+.08)/.17)));
    }
    if(aborted)return;
    if(f==='heal'||f==='ward') {
      const tint=f==='heal'?'#83ffc2':c;
      if(id==='oak'&&!edges)staff(g,pos,dt/1.05);
      if(id==='fang' && dt<.83){
        g.save();g.globalAlpha*=smooth(dt/.085)*(1-smooth((dt-.69)/.14));
        pennant(g,a.x+17,a.y-14,q);g.restore();
      }
      if(id==='sage'&&!edges&&dt<.67){
        g.save();g.globalAlpha*=smooth(dt/.085)*clamp((.67-dt)*5);
        g.translate(a.x+24,a.y-13*q);g.rotate(q*.7);
        ellipse(g,0,0,13,15,'#428d85','#e2eed8',1.5);
        stroke(g,-7,-14,7,-14,'#ffecc3',5);
        poly(g,[-8,0,0,-8,8,0,0,8],'#b73324','#ffbf81');
        g.fillStyle='#ffecc3';g.textAlign='center';g.textBaseline='middle';
        g.font='bold 10px "KaiTi","SimSun",serif';g.fillText('酒',0,0);g.restore();
      }
      for(const end of targets){
        const v=aimPos(end);
        if(t<0 && (v.x!==a.x||v.y!==a.y))
          flight(g,muzzle(a,v,edges,q),v,q,tint,id,.85,low);
        if(t>=0&&t<.78)blessing(under,g,end,tint,t/.78,id,low,seq);
      }
      return;
    }
    if(f==='chain') {
      // The entire bounce sequence ends at the tape's single impact frame.
      const pass=flightPhase(t,Math.max(.15,e.travel))*targets.length;
      let from=active;
      targets.forEach((dst,i)=>{
        const to=aimPos(dst), phase=pass-i;
        if(phase>=0 && t<.16){
          flight(g,from,to,phase,c,id,1.42,low,targets.length-i+.7);
          if(phase>=1)ellipse(g,to.x,to.y,16,12,null,alpha(c,clamp(1-t/.16)),2);
        }
        from=to;
      });
    } else if(f==='volley'||f==='arrow'){
      if(id==='moon')sling(g,a,b,t,c,low,edges,seq,e.travel,e.hit-e.travel);
      if(t<.11)targets.forEach((dst,i)=>{
        const v=aimPos(dst), travel=Math.max(.15,e.travel),phase=flightPhase(t,travel);
        const source=id==='swift'?edges?.[i%2]?.[1]||active:active;
        flight(g,source,v,phase,c,id,1.32,low,.11/travel);
      });
    } else if(f==='ray' && t<.29) {
      const end=aimPos(targets.at(-1)||loc);
      if(id==='arrow'){
        flight(g,active,end,flightPhase(t,travel),c,id,1.29,low,.83);
      } else {
        strategy(g,a,b,t,c,t>0?bladeEdges?.(e.uid,e.t+e.hit):edges,low);
      }
    } else if(f==='strike'||f==='cleave') {
      const z=(t+.15)/.51;
      const swept=id!=='page'&&sweep(g,e,id,t,c,low,edges,bladeEdges);
      if(id==='thorn'){
        if(t>=-.23&&t<.39)crossedBlades(g,a,b,t,c,low,edges,swept);
      }else if(id==='forge'||id==='tusk'){
        if(edges?.length>=2)heavyPair(under,g,b,loc,t,c,id,low,edges,seq,swept);
        else twin(g,b,id,z,c,low);
      }else if(id==='veil'){
        if(!swept)drawCut(g,a,b,t,c,low,edges?.[0],-1,true,id);
        if(t>=0&&t<.51)wave(g,loc,c,t/.51,low);
        if(!edges)arc(g,b.x,b.y,61,-1.2,z,c,!low);
      } else if(id==='page'){
        for(const [i,end] of targets.entries()){
          const target=aimPos(end);
          dragonLance(g,muzzle(a,target,edges,1+t/.205),target,t,c,low,i===0?1:-1);
        }
      } else {
        const angle=Math.atan2(b.y-a.y,b.x-a.x);
        if(!swept){
          drawCut(g,a,b,t,c,low,edges?.[0],1,true,id);
          arc(g,b.x,b.y,86,angle-1,z,c,!low);
        }else if(t>0&&t<.32){
          const k=t/.32;
          under.save();under.translate(loc.x,loc.y);under.scale(1,.55);
          under.globalAlpha*=.82*smooth(k*6)*(1-smooth(k));
          crescent(under,42+74*easeOut(k),angle-2.3+k*1.84,2.84,17*(1-k),alpha(c,.66),ice,low);
          under.restore();
        }
      }
    } else if(f==='nova'||f==='burst'){
      const o=f==='nova'?pos:loc,center=aimPos(o);
      if(id==='ember'){
        cannonFlash(g,active,b,t+travel,c,true,low);
        flight(g,active,b,flightPhase(t,travel),c,id,1.38,low,.42);
      }
      if(id==='frost')thunder(under,g,b,loc,t,c,low,seq);
      if(id==='shen' && t<.36)surge(g,a,b,dt/(e.hit+.36),c,low);
      if(id==='ash' && t<.5)lasso(under,g,a,b,t,low,edges);
      if(id==='wolf')windSnow(under,g,o,t,c,low,seq,edges,b,t>0&&t<.13?bladeEdges?.(e.uid,e.t+e.hit):null);
      if(t<0 || t>=.76)return;
      const z=t/.76;
      if(id!=='wolf'&&id!=='ember'&&id!=='frost')pulse(under,o,c,z,id==='shen'||id==='lion'?156:110,id);
      if(id==='ember')blast(under,g,b,loc,z,c,low,seq);
      if(id==='lion'){
        arc(g,center.x,center.y,101,z*4,z,c,!low);
        for(let i=0;i<9;i++){
          const angle=i*tau/9,r=44+94*Math.sqrt(z);
          const x=o.x+Math.cos(angle)*r,y=o.y+Math.sin(angle)*r*.49;
          stroke(under,o.x,o.y,x,y,alpha('#462319',1-z),4);
          stroke(under,x,y,x+Math.cos(angle+.7)*32,y+Math.sin(angle+.7)*16,alpha(c,1-z),2);
        }
      }
      if(!low && id!=='wolf'&&id!=='ember')sparks(g,center.x,center.y,c,z,13,103,seq,true);
    }
  }
  function impact(under,g,tape,e,pos,seq,dt,low,crowded) {
    const source=tape.units.get(e.source),id=source?.id;
    const from=source&&aimPos(tape.at(source.uid,e.t)),p=aimPos(pos);
    const phi=from?Math.atan2(p.y-from.y,p.x-from.x):0;
    const skill=e.kind==='skill'&&source,guard=e.blocked>=e.amount;
    const hue=guard?'#8df5ff':skill?C.heroes[id].color:e.crit?'#ff9840':'#ffcc79';
    const heavy=skill||e.crit;
    const lifetime=crowded?.21:heavy?.41:.3;
    if(dt>=lifetime)return;
    const s=dt/lifetime;
    const offset=guard?32:skill?8:18;
    const x=p.x-Math.cos(phi)*offset,y=p.y-Math.sin(phi)*offset;
    const lead=1-smooth(s*3.15);
    if(!low&&heavy&&s<.76){
      const hot=skill&&id==='moon'?'#b287ff':hue;
      aura(under,pos.x,pos.y,60,hot,.41*(1-s/.76),.57);
      aura(g,x,y,34+8*lead,hot,.52*(1-s/.76));
    }
    if(guard){
      // A hit absorbed by a shield ripples on the near wall of the dome.
      // It is distinct from health damage even with floating text hidden.
      if(!crowded||heavy){
        g.save();g.translate(p.x,p.y);g.rotate(phi);g.globalAlpha*=1-s;
        const r=34+easeOut(s)*10;
        g.beginPath();g.arc(0,0,r,pi-.94,pi+.94);g.lineWidth=3.8*(1-s)+.5;
        g.strokeStyle=ice;g.stroke();
        if(!low)for(const side of [-1,1]){
          const a=pi+side*(.22+.7*s);
          glint(g,r*Math.cos(a),r*Math.sin(a),hue,8*(1-s),a);
        }
        g.restore();
      }
    }else if(!crowded||heavy){
      impactRays(g,x,y,phi,hue,s,heavy?(low?64:95):49,seq,low||!heavy);
    }
    if(lead>0){
      if(!low&&!heavy)aura(g,x,y,23,hue,.63*lead);
      glint(g,x,y,hue,(heavy?24:14)*lead,phi+(e.crit?.48:.13));
    }
    if(!low&&e.crit&&!guard){
      g.save();g.globalAlpha*=1-s;
      const k=(1-s)*13,stretch=easeOut(s)*35;
      for(const d of [-1,1]){
        const angle=phi+d*.54,cs=Math.cos(angle),sn=Math.sin(angle);
        glint(g,x+cs*stretch,y+sn*stretch,hue,k,angle);
      }
      g.restore();
    }
  }
  function paperFall(under,g,tape,e,pos,seq,dt,low) {
    const p=aimPos(pos),q=clamp(dt/.85);
    const tint=tape.units.get(e.uid).side?'#ff9a77':'#7ee7ed';
    // No second flash. Comet-like specks give way to turning paper cuts.
    if(!low)aura(under,pos.x,pos.y,63,tint,.54*(1-q),.45);
    sparks(g,p.x,p.y,'#f4d887',.11+.89*q,low?4:8,58,seq,true);
    if(low)return;
    g.save();g.translate(p.x,p.y);
    const base=g.globalAlpha;
    for(let i=0;i<9;i++){
      const r=rand(seq+i*.7),k=rand(seq*3+i*9),t=clamp((q-.07-r*.14)/.78);
      if(!t||t>=1)continue;
      const angle=seq+i*2.4+1.4*t;
      const x=Math.cos(angle)*(30+47*k*easeOut(t));
      const y=Math.sin(angle)*26-(62+39*r)*t+23*t*t;
      g.save();g.translate(x,y);g.rotate(angle+t*4);
      const w=1.3+2.8*k,h=4+4*r;
      g.globalAlpha=base*clamp(t*5)*clamp((1-t)*3);
      g.scale(.17+Math.abs(Math.cos(7*t+i*.8)),1);
      poly(g,[-w,-h,w,-h+2,w*.7,h,-w*.6,h-2],i%3?'#fff0c3':tint);
      poly(g,[-w,-h,-.6*w,h-2,w*.7,h],'#cb8b52');
      g.restore();
    }
    g.restore();
  }
  // Reduced-motion retains the attacker, flight direction and impact.
  // No orbiting particles, speed lines, snow, bursts or sweeping arcs.
  function quiet(under,g,tape,e,pos,color,dt){
    const a=aimPos(pos),b=aimPos(tape.at(e.target)||pos);
    const t=contactTime(dt,e.hit);
    if(e.type==='attack'||e.type==='cast'){
      if(t>.16)return;
      const cast=e.type==='cast';
      if(t<-.16&&!cast)return;
      g.save();g.globalAlpha*=.81*clamp(dt*11)*clamp(1-t/.16);
      if(a.x!==b.x||a.y!==b.y){
        if(t>=-.23)ribbon(g,a,bent(a,b,.07),b,cast?5:3,color,true);
      }
      if(cast)ellipse(under,pos.x,pos.y,39,18,null,alpha(color,.74),1.6);
      g.restore();
    }else if(e.type==='damage'&&dt<.17&&e.amount>0){
      g.save();g.globalAlpha*=1-dt/.17;
      star(g,a.x,a.y,e.crit?15:10,e.blocked?'#a4f9ff':white,4,.57);
      g.restore();
    }
  }
  function footwork(under,g,tape,e,pos,dt,color,seq,low){
    const jump=e.jump,age=dt-e.duration;
    if(age>.31)return;
    const dst=C.space.points[e.to];
    if(!dst)return;
    const dx=dst.x-pos.x,dy=dst.y-pos.y,theta=Math.atan2(dy,dx);
    if(jump&&age<0){
      const q=clamp(dt/e.duration);
      const p=aimPos(tape.at(e.uid)),a=aimPos(tape.at(e.uid,Math.max(e.t,tape.time-.164)));
      const m=aimPos(tape.at(e.uid,Math.max(e.t,tape.time-Math.min(.082,dt*.5))));
      const b={x:m.x*2-(a.x+p.x)*.5,y:m.y*2-(a.y+p.y)*.5};
      g.save();g.globalAlpha*=clamp(q*5)*clamp((1-q)*5)*.83;
      ribbon(g,a,b,p,13,color,low);
      if(!low){
        const dir=Math.atan2(p.y-a.y,p.x-a.x);
        for(const side of [-1,1]){
          const s=Math.sin(dir)*side,cs=Math.cos(dir)*side;
          const track={x:p.x-22*s,y:p.y+22*cs};
          ribbon(g,a,{x:b.x-s*38,y:b.y+cs*38},track,4,color,true);
        }
      }
      g.restore();
      if(q<.7)pulse(under,pos,color,q/.7,46);
    }
    // Carry the contracting marker through contact. The landing stroke
    // takes over as the last rim fades instead of popping off in one frame.
    if(jump&&dt>e.duration*.48&&age<.11){
      const z=smooth((dt/e.duration-.48)/.52),tail=smooth(age/.11);
      under.save();under.translate(dst.x,dst.y);under.scale(1,.48);
      under.globalAlpha*=z*(1-tail);
      for(let k=0;k<3;k++){
        const angle=theta+tau*k/3+z*.63+tail*.19;
        crescent(under,71-30*z+9*tail,angle,1.12,8,color,white,true);
      }
      under.restore();
    }
    // No per-frame emissions. Ground marks evaluate the recorded step,
    // even after a second movement has already started.
    if(age<-.025||age>=.31||(!jump&&low))return;
    const t=clamp((age+.025)/.335);
    const r=(jump?62:33)*easeOut(t);
    under.save();under.translate(dst.x,dst.y);under.scale(1,.53);
    under.rotate(theta);under.globalAlpha*=clamp(t*6)*(1-smooth(t));
    const hue=jump?color:'#f1e8c6';
    for(const sign of [-1,1]){
      under.save();under.scale(1,sign);
      crescent(under,21+r,1.05,1.39,jump?10:4,alpha(hue,.51),ice,true);
      under.restore();
    }
    if(jump)impactRays(under,0,0,pi,hue,t,112,seq,low);
    under.restore();
    if(jump&&!low)scatter(g,{x:dst.x,y:dst.y-14},hue,t,seq,'coal',true,17,77);
  }
  function drawFX(under,g,tape,low=false,bladeEdges,motion=true){
    const time=tape.time;
    g.save();under.save();g.lineCap='round';g.lineJoin='round';
    if(!motion){
      for(const {e,pos,color,cutAt} of tape.fx)if(cutAt==null)quiet(under,g,tape,e,pos,color,time-e.t);
      g.restore();under.restore();return;
    }
    // Tie budgets to a recorded event, never to the browser's frame rate.
    // This keeps the same trail shape through a burst, pause and seek.
    const plan=visualPlan(tape.data);
    for (const {e,pos,color,seq,cutAt,aborted} of tape.fx) {
      const dt=(cutAt??time)-e.t,compact=low||plan?.compact.has(e)&&(e.type!=='cast'||plan.hidden.has(e));
      if(e.type==='move'&&dt>=0)footwork(under,g,tape,e,pos,dt,color,seq,compact);
      if(dt<0 || (e.type!=='cast' && e.type!=='attack'))continue;
      const u=tape.units.get(e.uid);
      if(!u)continue;
      // Freeze a broken wind-up at the last valid blade position, then
      // dissolve it. A stun must not create a second, imaginary impact.
      if(cutAt!=null){
        if(time-cutAt>=.105)continue;
        const fade=1-smooth((time-cutAt)/.105);
        g.save();under.save();g.globalAlpha*=fade;under.globalAlpha*=fade;
      }
      const t=contactTime(dt,e.hit);
      if(e.type==='cast'){
        if(t<.83)castFX(under,g,tape,e,pos,u.id,color,seq,compact,bladeEdges,dt,cutAt,aborted);
      } else if(t<.29){
        const a=aimPos(pos),b=aimPos(tape.at(e.target,e.t+Math.min(dt,e.hit))||pos);
        const edges=sourceEdges(bladeEdges,e,t,e.travel,cutAt);
        if(e.travel>0) {
          const phase=flightPhase(t,e.travel),source=edges?.[0]?.[1]||a;
          if(u.id==='ember')cannonFlash(g,source,b,t+e.travel,color,false,compact);
          const since=t+e.travel;
          if(!compact&&since<.04)glint(g,source.x,source.y,color,8*smooth(dt/.16)*(1-smooth(since/.04)),t*8);
          flight(g,source,b,phase,color,u.id,.88,compact,.072/e.travel);
        } else if(!sweep(g,e,u.id,t,color,compact,edges,bladeEdges))lash(g,a,b,t,color,u.id,compact,edges,seq);
      }
      if(cutAt!=null){g.restore();under.restore();}
    }
    for(const {e,pos,seq} of tape.fx){
      const dt=time-e.t;
      if(dt<0)continue;
      const crowded=plan?.compact.has(e);
      if(e.type==='death'&&dt<.85)paperFall(under,g,tape,e,pos,seq,dt,low);
      if(e.type==='damage'&&e.amount>0&&dt<.41)
        impact(under,g,tape,e,pos,seq,dt,low||crowded,crowded);
    }
    g.restore();under.restore();
  }
  // Keep skill names below the round ribbon, then stagger hit numbers around
  // their target's shoulders rather than through the health bars.
  const banners=[[0,0],[0,-32],[52,0],[-52,0],[80,-28],[-80,-28],[0,-64],[98,8],[-98,8],[112,-38],[-112,-38],[0,32],[71,32],[-71,32],[0,64]];
  const shoulders=[[1,0],[-1,0],[1,-36],[-1,-36],[1,36],[-1,36],[1,-65],[-1,-65],[1.55,0],[-1.55,0],[0,-15],[0,21]];
  const outside=[[1,0],[1,-36],[1,36],[1.62,0],[1.62,-36],[1.62,36],...shoulders];
  function place(boxes,x,y,rx,ry,spots,dx=1) {
    let best=Infinity,px=x,py=y;
    for(const [sx,sy] of spots){
      const X=clamp(x+sx*dx,244+rx,1367-rx),Y=clamp(y+sy,66+ry,605-ry);
      let penalty=0;
      for(const b of boxes){
        const overlap=rx+b.rx-Math.abs(X-b.x);
        if(overlap>0)penalty+=overlap*Math.max(0,ry+b.ry-Math.abs(Y-b.y));
        if(penalty>=best)break;
      }
      if(penalty<best){px=X;py=Y;best=penalty;}
      if(!best)break;
    }
    return {x:px,y:py,rx,ry};
  }
  const numbered=e=>e.amount && (e.type==='damage'||e.type==='shield'||e.type==='heal'&&e.amount>=18);
  const amount=e=>(e.type==='damage'?'':'+')+Math.round(e.amount);
  const fontSize=e=>e.crit || e.kind==='skill'?23:17;
  const captionY=(pos,u)=>pos.y-pos.size*1.46-(u.items?.length||u.boss?54:34);
  // Reserve each label for its whole lifetime, so it never flickers
  // in and out as other attacks land. A typical 3v3 needs no filtering.
  // Only presentation is culled. Damage, recorded events and stats remain.
  const plans=new WeakMap();
  function visualPlan(replay){
    if(!replay||replay.fighters.length<10)return null;
    if(plans.has(replay))return plans.get(replay);
    const compact=new WeakSet(),hidden=new WeakSet();
    const labels=[],deaths=new Set(),side=new Map(replay.fighters.map(u=>[u.uid,u.side]));
    const n=Math.max(60,Math.ceil(replay.time*20)+64);
    const load=new Uint16Array(n);
    const stamp=t=>Math.max(0,Math.round(t*20));
    for(const e of replay.events){
      if(e.type==='death'){deaths.add(e.uid+'@'+e.t);continue;}
      const cast=e.type==='cast';
      if(!cast&&!numbered(e))continue;
      const a=stamp(e.t),b=a+(cast?17:16);
      labels.push({e,a,b,cast});
      for(let j=Math.max(0,a-6);j<=b;j++)load[j]+=cast?3:1;
    }
    for(const e of replay.events){
      if(load[stamp(e.t)]>=24)compact.add(e);
    }
    const banners=new Uint8Array(n),figures=new Uint8Array(n);
    const sides=[new Uint8Array(n),new Uint8Array(n)];
    const occupied=new Map();
    for(const row of labels){
      const {e,cast}=row;
      const finisher=e.type==='damage'&&deaths.has(e.uid+'@'+e.t);
      row.weight=cast?0:finisher?160:e.crit?97:e.kind==='skill'?76:e.type==='shield'?48:30;
      if(!cast)row.weight+=Math.min(40,e.amount/12);
    }
    labels.sort((a,b)=>b.weight-a.weight||a.e.t-b.e.t);
    for(const {e,a,b,cast} of labels){
      const counts=cast?banners:figures;
      const cap=cast?4:13;
      const group=cast?sides[side.get(e.uid)]:null;
      const row=cast?null:(occupied.get(e.uid)||new Uint8Array(n));
      let blocked=false;
      for(let j=a;j<=b;j++){
        if(counts[j]>=cap||group?.[j]>=3||row?.[j]>=2){blocked=true;break;}
      }
      if(blocked){hidden.add(e);continue;}
      if(row)occupied.set(e.uid,row);
      for(let j=a;j<=b;j++){
        ++counts[j];
        if(group)++group[j];else if(row)++row[j];
      }
    }
    const plan={compact,hidden};
    plans.set(replay,plan);return plan;
  }
  // A read-only pass through recorded events fixes each label at its impact
  // point. It never jumps to a different lane when an older label fades, and
  // a skip, rewind or different playback speed yields the identical layout.
  function captionLayout(replay,plates) {
    const reader=new C.Tape(replay),positions=new Map();
    let stamp=-1,active=[],boxes;
    const plan=visualPlan(replay);
    const labels=replay.events.filter(e=>(e.type==='cast'||numbered(e))&&!plan?.hidden.has(e));
    labels.sort((a,b)=>a.t-b.t || (b.type==='cast')-(a.type==='cast'));
    for(const e of labels){
      if(e.t!==stamp){
        stamp=e.t;
        reader.seek(stamp);
        active=active.filter(b=>b.end>stamp);
        boxes=active.slice();
        const frames=reader.list.map(u=>reader.frame(u)).sort((a,b)=>a.y-b.y);
        plates(frames,boxes);
        // Reserve the projected head as well as the narrower health strip.
        // Earlier skill labels should not mask the start of a fall either.
        for(const f of frames){
          if(f.dying>=.28||f.bench)continue;
          boxes.push({x:f.x,y:f.y-f.lift-f.size*1.06,rx:f.size*.34,ry:f.size*.32});
        }
      }
      const hit=reader.fx.findLast(z=>z.e===e);
      if(!hit)continue;
      const {pos,seq}=hit,cast=e.type==='cast';
      // Put simultaneous exchanges on the outside of the duel so
      // the strip between the combatants stays clear for the weapons.
      const base=fontSize(e),origin=e.type==='damage'?reader.at(e.source):null;
      const dx=origin?pos.x-origin.x:0;
      const side=e.type==='heal'?-1:e.type==='shield'?1:Math.abs(dx)>42?Math.sign(dx):seq%2?1:-1;
      const box=cast?
        place(boxes,pos.x,captionY(pos,reader.units.get(e.uid)),64,15,banners):
        place(boxes,pos.x,pos.y-pos.size*.86-(pos.lift||0),3+base*.32*amount(e).length,
          base*.5+10,Math.abs(dx)>42?outside:shoulders,side*pos.size*.6);
      box.end=e.t+(cast?.86:.83);
      boxes.push(box);active.push(box);positions.set(e,box);
    }
    return positions;
  }
  function combatText(g,tape,showNumbers,positions) {
    const t=tape.time;
    for(const {e,pos,color} of tape.fx) {
      const age=Math.max(0,t-e.t);
      if (e.type==='cast' && age<.86) {
        if(positions&&!positions.has(e))continue;
        const u=tape.units.get(e.uid);
        const {x,y}=positions?.get(e)||{x:pos.x,y:Math.max(23,captionY(pos,u))};
        g.save();
        g.globalAlpha=clamp((.86-age)*4)*clamp(age*18);
        // Reuse the ink, seal and gold of the battle HUD. Avoid a new
        // gradient texture and its first-frame GPU upload on every cast.
        poly(g,[x-70,y-8,x-60,y-13,x+65,y-13,x+69,y-7,x+65,y+10,x+55,y+13,x-65,y+13],'#051921df');
        stroke(g,x-46,y-13,x+57,y-13,'#e1cb826b',1);
        stroke(g,x-36,y+13,x+36,y+13,alpha(color,.85),1.1);
        g.fillStyle=u.side?'#a52d21':'#096258';g.fillRect(x-64,y-8,16,16);
        g.fillStyle='#ffe0ab';g.textAlign='center';g.textBaseline='middle';
        g.font='bold 13px "KaiTi","SimSun",serif';g.fillText(C.heroes[u.id].name[0],x-56,y);
        text(g,C.heroes[u.id].skill,x+3,y,19,'#fff3c5',800,true);
        g.restore();
      }
    }
    if(!showNumbers)return;
    for(const {e,pos} of tape.fx){
      const age=Math.max(0,t-e.t);
      if(age>.83 || !numbered(e)||positions&&!positions.has(e))continue;
      const heal=e.type==='heal',shield=e.type==='shield';
      const {x,y}=positions?.get(e)||{x:pos.x,y:pos.y-pos.size*.86};
      const size=fontSize(e)*(1+.24*(1-clamp(age*7))**2);
      g.save();g.globalAlpha=clamp((.83-age)/.32);
      text(g,amount(e),x,y+9-21*Math.sqrt(age),size,heal?'#8affb8':shield?'#adf6ff':e.crit?'#ffa343':e.kind==='skill'?'#a0e3ff':'#fff7cf',900,true);
      g.restore();
    }
  }
  C.FX={drawFX,combatText,captionLayout,alpha,rand,ellipse,stroke,star,aura,text,sparks,arc,sigil,bubble,pulse};
})(globalThis.Folio);
