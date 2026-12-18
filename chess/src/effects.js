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
    const grad=g.createRadialGradient(x,y,0,x,y,w);
    grad.addColorStop(0,alpha(c,a));grad.addColorStop(.38,alpha(c,a*.48));grad.addColorStop(1,alpha(c,0));
    if(squash!==1) {g.save();g.translate(0,y);g.scale(1,squash);g.translate(0,-y);}
    g.fillStyle=grad;g.fillRect(x-w,y-w,w*2,w*2);
    if(squash!==1) g.restore();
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
    if(glowing){g.shadowColor=color;g.shadowBlur=6;}
    g.beginPath();g.arc(0,0,r,a,b);g.strokeStyle='#fff7d9';g.lineWidth=1+3*(1-t);g.stroke();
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
    for(let j=0;j<mode;j++){
      g.rotate(tau/mode);
      for(let k=0;k<3;k++){
        const d=r*(.74+.083*k),m=r*.14;
        if(j & (1<<k))stroke(g,d,-m,d,m,color,1.9);
        else {
          stroke(g,d,-m,d,-m*.3,color,1.9);
          stroke(g,d,m*.3,d,m,color,1.9);
        }
      }
    }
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
  // Tangent-aligned missiles. Every trail is reconstructed from tape time,
  // including the path between Zhang Qing's successive locked targets.
  function flight(g,a,b,q,c,id,s,low,linger=0) {
    if(q<0 || q>1+linger)return;
    const rock=id==='falcon', cannon=id==='ember', hook=id==='swift';
    const h=(rock?32:cannon?22:hook?37:id==='rime'?14:id==='moon'?3:10)*s;
    const dx=b.x-a.x,dy=b.y-a.y, f=clamp(q), steps=low?4:8;
    const x=a.x+dx*f,y=a.y+dy*f-4*h*f*(1-f);
    g.save();
    if(q>1)g.globalAlpha*=1-(q-1)/linger;
    if(hook) {
      g.beginPath();g.moveTo(a.x,a.y);g.quadraticCurveTo((x+a.x)/2,(y+a.y)/2+h,x,y);
      g.strokeStyle='#38293a';g.lineWidth=3;g.stroke();
      g.strokeStyle='#e4d9ff';g.lineWidth=1;g.stroke();
    }
    let X=x,Y=y;
    for(let i=1;i<=steps;i++){
      const u=Math.max(0,f-(rock?1:.56)*i/steps), px=a.x+dx*u,py=a.y+dy*u-4*h*u*(1-u);
      stroke(g,X,Y,px,py,alpha(c,.82*(1-i/(steps+1))),s*(steps+1-i)*7/steps);
      if(!low)stroke(g,X,Y,px,py,alpha('#fffbe2',.85*(1-i/(steps+1))),s*1.9);
      X=px;Y=py;
      if(!u)break;
    }
    if(q>1){g.restore();return;}
    if(!low)aura(g,x,y,19*s,c,.69);
    g.translate(x,y);g.rotate(Math.atan2(dy-4*h*(1-2*f),dx));g.scale(s,s);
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
    else if(id==='arrow'||id==='rime'||id==='moon')arrowhead(g,id,c);
    else poly(g,[11,0,-3,-5,-16,0,-3,5],'#fff4c9',c,2);
    g.restore();
  }
  function cannonFlash(g,a,b,t,c,cast,low) {
    if(t<0||t>.26)return;
    const q=t/.26;
    g.save();g.translate(a.x,a.y);g.rotate(Math.atan2(b.y-a.y,b.x-a.x));
    g.globalAlpha*=1-q*q;
    if(cast){
      g.translate(-8*Math.sin(pi*q),0);
      poly(g,[-10,-9,21,-7,21,7,-10,9],'#6d3921','#eeb970',2);
      stroke(g,-6,-6,19,-4,'#ffd187',2);
      stroke(g,19,-9,19,9,'#ffca79',5);
    }
    if(q<.54) {
      aura(g,23,0,cast?41:23,c,.86);
      poly(g,[21,0,41,-12,37,-4,64,0,36,5,43,13],'#fff6b0');
    }
    if(!low)for(let k=0;k<4;k++){
      const r=(5+q*9)*(cast?1:.65);
      ellipse(g,25+q*30+k*4,Math.sin(k*7)*18*q-q*8,r,r*.9,'#dfc8ad66');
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
  // Wu Song's two blades start at his wrists, cross at the hit and
  // taper beyond the target. No previous-frame buffer is needed for seeking.
  function crossedBlades(g,a,b,t,c,low,edges) {
    if(t<-.22||t>=.23)return;
    const length=Math.hypot(b.x-a.x,b.y-a.y)||1;
    const x=(b.x-a.x)/length,y=(b.y-a.y)/length;
    const target=(run,side)=>({x:b.x+x*run-y*side,y:b.y+y*run+x*side});
    const ink='#34283d',silver='#fff9e8';
    for(let i=0;i<2;i++){
      const sign=i===0?1:-1;
      const [guard,tip]=edges?.[i]||[target(-length*.79,sign*16),target(-length*.44,sign*28)];
      const end=target(23,-sign*22);
      const q=clamp((t+.22-i*.026)/.12);
      const swing=clamp((t+.096-i*.016)/(.096-i*.016));
      const follow=clamp(t/.087);
      const fade=clamp((.23-t)/.16);
      g.save();g.globalAlpha*=q*fade;
      const edge={x:mix(guard.x,tip.x,q),y:mix(guard.y,tip.y,q)};
      const head={x:mix(mix(edge.x,b.x,swing),end.x,follow),y:mix(mix(edge.y,b.y,swing),end.y,follow)};
      const center=target(-length*.31,sign*34);
      const control={x:mix(edge.x,center.x,swing*.84),y:mix(edge.y,center.y,swing*.84)};
      const strokeWidth=2+4*swing*fade;
      g.beginPath();g.moveTo(guard.x,guard.y);
      g.quadraticCurveTo(control.x,control.y,head.x,head.y);
      g.strokeStyle=alpha(ink,.67);g.lineWidth=strokeWidth+3;g.stroke();
      g.strokeStyle=c;g.lineWidth=strokeWidth+1;g.stroke();
      g.strokeStyle=silver;g.lineWidth=strokeWidth*.48;g.stroke();
      if(!low){
        star(g,head.x,head.y,(5+6*swing)*fade,silver,4,sign*.37);
        stroke(g,guard.x,guard.y,edge.x,edge.y,alpha('#d3eeff',.78),1.8);
      }
      g.restore();
    }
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
  function windSnow(g,o,q,c,low,seq) {
    const a=aimPos(o),ang=q*5.6-.65;
    arc(g,a.x,a.y,95,ang,q,c,!low);
    g.save();g.globalAlpha*=clamp((1-q)*2);
    g.translate(a.x,a.y);g.scale(1,.66);g.rotate(ang);
    stroke(g,-49,0,82,0,'#382929',6);stroke(g,-49,-1,82,-1,'#ffe0ab',2);
    poly(g,[59,0,23,-16,37,-4,21,6],'#cf3425');
    poly(g,[104,0,75,-8,67,0,75,8],'#e6ffff','#5c93bc',1.5);
    g.restore();
    for(let i=0;i<(low?15:42);i++){
      const x=a.x+(rand(seq+i)-.5)*154+71*(q-.5);
      const y=a.y+rand(i*9+seq)*112-90+q*52;
      const r=1+rand(i+8)*3;
      stroke(g,x,y,x+r*2,y+r,'#f9ffff',r*(1-q)+.2);
      if(i%6===0)star(g,x,y,(1-q)*8,'#e5ffff',6,ang,.24);
    }
  }
  function thunder(g,b,q,c,low,seq) {
    if(q<0||q>=1)return;
    g.save();g.globalAlpha*=1-q;
    for(let k=-2;k<=2;k++){
      const f=clamp(q*4-.44*Math.abs(k));
      let x=b.x+k*48,y=b.y-151+Math.abs(k)*17;
      for(let j=1;j<=7;j++){
        const n=rand(seq+17*k+Math.floor(q*6)*71+j);
        const X=j===7?b.x+k*9:mix(b.x+48*k,b.x+k*9,j/7)+(n-.5)*33;
        const Y=mix(b.y-151+Math.abs(k)*17,b.y,j/7);
        if(j<=7*f+1) {
          if(low)stroke(g,x,y,X,Y,c,k?2:4);
          else beam(g,x,y,X,Y,c,k?3:6);
        }
        x=X;y=Y;
      }
    }
    g.restore();
  }
  function surge(g,a,b,q,c,low) {
    g.save();g.globalAlpha*=clamp((1-q)*2);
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
  function lasso(g,a,b,q) {
    g.save();g.globalAlpha*=clamp(2-2*q);
    const f=clamp(q*2.3),r=24+64*Math.sin(pi*q);
    const x=mix(a.x,b.x,f),y=mix(a.y,b.y,f);
    g.beginPath();g.moveTo(a.x,a.y);g.quadraticCurveTo(x-58,y-91,x+r*Math.cos(q*pi*.7),y+r*Math.sin(q*pi*.7));
    g.ellipse(x,y,r,r*.52,q*pi*.7,0,tau);
    g.strokeStyle='#b71928';g.lineWidth=6;g.stroke();
    g.strokeStyle='#ffb496';g.lineWidth=1.7;g.stroke();
    g.restore();
  }
  function blast(g,b,q,c,low,seq) {
    const n=low?5:11;
    for(let j=0;j<n;j++){
      const angle=tau*j/n;
      const r=(43+66*rand(j+seq))*(1-(1-q)**3);
      const x=b.x+Math.cos(angle)*r, y=b.y+Math.sin(angle)*r*.68-29*q;
      if(!low)ellipse(g,x,y,(12+q*14),(13+q*11),alpha('#4d3a30',.54*(1-q)));
      if(q<.78){
        stroke(g,x,y,x-18*(1-q)*Math.cos(angle),y-15*(1-q)*Math.sin(angle),c,7*(1-q));
        ellipse(g,x,y,5*(1-q),5*(1-q),'#fff2ae');
      }
    }
    aura(g,b.x,b.y,60*(1-q),'#ff9c2e',.89*(1-q));
  }
  function wave(g,point,c,q) {
    for(const d of [-1,1]){
      g.save();g.globalAlpha*=1-q;g.translate(point.x,point.y);g.scale(d,1);
      g.beginPath();g.moveTo(-7,0);g.quadraticCurveTo(19,0,36,-22-q*33);
      g.quadraticCurveTo(54,-43-q*33,62,-24-q*28);
      g.quadraticCurveTo(44,-39-q*25,48,0);
      g.fillStyle=alpha(c,.74);g.fill();g.lineWidth=2;g.strokeStyle='#e1ffff';g.stroke();
      g.restore();
    }
  }
  function bubble(g,x,y,r,c) {
    const gradient=g.createRadialGradient(x,y,r*.45,x,y,r);
    gradient.addColorStop(0,alpha(c,.025));gradient.addColorStop(.9,alpha(c,.17));gradient.addColorStop(1,alpha(c,.49));
    ellipse(g,x,y,r,r,gradient,alpha(c,.76),1.4);
    g.strokeStyle='#daf8ffb8';g.lineWidth=2;g.beginPath();g.arc(x,y,r-4,-2.68,-1.76);g.stroke();
  }
  function castFX(under,g,tape,e,pos,id,c,seq,low,bladeEdges) {
    const dt=tape.time-e.t,t=dt-e.hit, f=e.fx;
    const targets=(e.targets||[e.target]).map(k=>tape.at(k)).filter(Boolean);
    const loc=targets[0]||pos,a=aimPos(pos),b=aimPos(loc);
    const q=clamp(dt/e.hit);
    if(t<.21){
      under.save();under.globalAlpha*=clamp(1-t*5)*.85;
      sigil(under,pos,28+q*29,q*1.15,c);
      if(f==='burst')sigil(under,loc,(id==='shen'?133:86)+17*q,-q*.64,c);
      under.restore();
      if(!low && t<0)aura(g,a.x,a.y,16+q*25,c,.46);
    }
    if(f==='heal'||f==='ward') {
      const tint=f==='heal'?'#83ffc2':c;
      if(id==='oak')staff(g,pos,dt/1.05);
      if(id==='fang' && dt<.83)pennant(g,a.x+17,a.y-14,q);
      if(id==='sage' && dt<.67){
        g.save();g.globalAlpha*=clamp((.67-dt)*5);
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
          flight(g,a,v,q,tint,id,.85,low);
        if(t<0 || t>=.78)continue;
        const z=t/.78;
        g.save();g.globalAlpha*=1-z;
        aura(g,v.x,v.y,54,tint,.54);
        pulse(under,end,tint,z,49);
        if(id==='warden')wave(g,end,tint,z);
        if(id==='fang')pennant(g,v.x-26,v.y-24*z,z);
        if(id==='oak'){
          for(let i=0;i<12;i++){
            const ang=z*2+tau*i/12;
            ellipse(g,v.x+43*Math.cos(ang),v.y+18*Math.sin(ang)-23*z,4,4,'#733829','#ffe38c',1.5);
          }
        }
        if(id==='halo') {
          for(let i=0;i<11;i++){
            const x=v.x+31-rand(i)*62,y=v.y-64+((z*206+i*37)%106);
            stroke(g,x,y,x-3,y+13,'#ffe8ad',2);
          }
        }
        if(id==='sage'||id==='lyra'){
          for(let i=0;i<6;i++){
            const ang=dt*4+i*tau/6,x=v.x+33*Math.cos(ang),y=end.y-11-z*78+12*Math.sin(ang);
            if(id==='sage')ellipse(g,x,y,3,5,'#ffe38d','#fff6c9');
            else stroke(g,x,y,x+8,y-19,'#ecfff2',2);
            if(i%2===0)star(g,x,y,8,tint,4);
          }
        }
        g.restore();
      }
      return;
    }
    if(f==='chain') {
      // The entire bounce sequence ends at the tape's single impact frame.
      const pass=(t/Math.max(.15,e.travel)+1)*targets.length;
      let from=a;
      targets.forEach((dst,i)=>{
        const to=aimPos(dst), phase=pass-i;
        if(phase>=0 && t<.16){
          flight(g,from,to,phase,c,id,1.42,low,targets.length-i+.7);
          if(phase>=1)ellipse(g,to.x,to.y,16,12,null,alpha(c,clamp(1-t/.16)),2);
        }
        from=to;
      });
    } else if(f==='volley'||f==='arrow'){
      if(t<=0)targets.forEach((dst,i)=>{
        const v=aimPos(dst),phase=1+t/Math.max(.15,e.travel);
        flight(g,a,v,phase,c,id,1.32,low);
        if(!low && id==='rime' && phase>.07){
          const d=(i%2?1:-1)*7;
          stroke(g,v.x+d,v.y-3,v.x+d,v.y+3,alpha(c,phase),1.5);
        }
      });
      if(id==='moon' && t<.21){
        g.save();g.globalAlpha*=1-clamp(t/.21);
        const r=35-19*q;
        ellipse(g,b.x,b.y,r,r,null,c,2);
        for(const d of [-1,1])stroke(g,b.x+r*d,b.y,b.x+(r+9)*d,b.y,'#fffdeb',2);
        g.restore();
      }
    } else if(f==='ray' && t<.29) {
      const end=aimPos(targets.at(-1)||loc);
      if(id==='arrow'){
        flight(g,a,end,(t+.23)/.23,c,id,1.34,low,1.2);
      } else {
        const angle=Math.atan2(b.y-a.y,b.x-a.x),len=Math.hypot(b.x-a.x,b.y-a.y);
        g.save();g.translate(a.x,a.y);g.rotate(angle);
        g.globalAlpha*=clamp(1-t/.29);
        const stretch=len*clamp(1+t/.22);
        for(const d of [-1,1])for(let x=0;x<stretch;x+=14){
          const y=d*(7+6*Math.sin(x*.04+dt*20)*(1-q));
          ellipse(g,x,y,9,(x/14)%2?2:5,null,'#633917',4);
          ellipse(g,x,y,9,(x/14)%2?2:5,null,'#ffdc87',2);
        }
        g.restore();
      }
    } else if(f==='strike'||f==='cleave') {
      const z=(t+.15)/.51;
      if(id==='thorn'){
        if(t>=-.22&&t<.23)crossedBlades(g,a,b,t,c,low,bladeEdges?.(e.uid));
      }else if(id==='forge'||id==='tusk')twin(g,b,id,z,c,low);
      else if(id==='veil'){
        if(t>=0&&t<.51)wave(g,loc,c,t/.51);
        arc(g,b.x,b.y,61,-1.2,z,c,!low);
      } else if(id==='page'){
        if(z>=0 && z<1)for(const end of targets){
          const v=aimPos(end);
          g.save();g.globalAlpha*=Math.sin(Math.sqrt(z)*pi);
          beam(g,a.x,a.y,v.x,v.y,c,6);
          g.translate(v.x,v.y);g.rotate(Math.atan2(v.y-a.y,v.x-a.x));
          poly(g,[-29,0,10,-14,2,-5,25,0,2,5,10,14],'#fff1cb',c,2);
          g.restore();
        }
      } else {
        const angle=Math.atan2(b.y-a.y,b.x-a.x);
        arc(g,b.x,b.y,86,angle-1,z,c,!low);
        arc(g,b.x,b.y,72,angle-1,z-.12,'#fff4bf',false);
      }
    } else if(f==='nova'||f==='burst'){
      const o=f==='nova'?pos:loc,center=aimPos(o);
      if(id==='ember'){
        cannonFlash(g,a,b,t+.24,c,true,low);
        flight(g,a,b,1+t/.24,c,id,1.45,low);
      }
      if(id==='frost')thunder(g,b,(t+.13)/.47,c,low,seq);
      if(id==='shen' && t<.36)surge(g,a,b,dt/(e.hit+.36),c,low);
      if(id==='ash' && t<.5)lasso(g,a,b,dt/(e.hit+.5));
      if(t<0 || t>=.76)return;
      const z=t/.76;
      pulse(under,o,c,z,id==='shen'||id==='lion'?156:110,id);
      if(id==='wolf')windSnow(g,o,z,c,low,seq);
      if(id==='ember')blast(g,b,z,c,low,seq);
      if(id==='lion'){
        arc(g,center.x,center.y,101,z*4,z,c,!low);
        for(let i=0;i<9;i++){
          const angle=i*tau/9,r=44+94*Math.sqrt(z);
          const x=o.x+Math.cos(angle)*r,y=o.y+Math.sin(angle)*r*.49;
          stroke(under,o.x,o.y,x,y,alpha('#462319',1-z),4);
          stroke(under,x,y,x+Math.cos(angle+.7)*32,y+Math.sin(angle+.7)*16,alpha(c,1-z),2);
        }
      }
      if(!low && id!=='wolf')sparks(g,center.x,center.y,c,z,13,103,seq,true);
    }
  }
  function drawFX(under,g,tape,low=false,bladeEdges){
    const time=tape.time;
    g.save();under.save();g.lineCap='round';g.lineJoin='round';
    for (const {e,pos,color,seq} of tape.fx) {
      const dt=time-e.t;
      if(e.jump && dt>=0 && dt<e.duration) {
        const z=dt/e.duration;
        let last=aimPos(tape.at(e.uid));
        for(let i=1;i<=(low?3:7);i++){
          const prev=aimPos(tape.at(e.uid,Math.max(e.t,time-i*.017)));
          stroke(g,last.x,last.y,prev.x,prev.y,alpha(color,.78-i*.09),9-i);
          last=prev;
        }
        pulse(under,pos,color,z,48);
      }
      if(dt<0 || (e.type!=='cast' && e.type!=='attack'))continue;
      const u=tape.units.get(e.uid);
      if(!u)continue;
      const t=dt-e.hit;
      if(e.type==='cast'){
        if(t<.83)castFX(under,g,tape,e,pos,u.id,color,seq,low,bladeEdges);
      } else if(t<.29){
        const a=aimPos(pos),b=aimPos(tape.at(e.target)||pos);
        if(e.travel>0) {
          if(u.id==='ember')cannonFlash(g,a,b,t+e.travel,color,false,low);
          flight(g,a,b,1+t/e.travel,color,u.id,.88,low);
        } else {
          const angle=Math.atan2(b.y-a.y,b.x-a.x);
          const z=(t+.12)/.34;
          arc(g,mix(a.x,b.x,.71),mix(a.y,b.y,.71),39,angle-.94,z,color,false);
          if(['forge','tusk','thorn','ash'].includes(u.id))
            arc(g,b.x,b.y,32,angle+1.3,z-.12,color,false);
        }
      }
    }
    for(const {e,pos,seq} of tape.fx) {
      if(e.type!=='death' && e.type!=='damage')continue;
      const dt=time-e.t, a=aimPos(pos);
      if(e.type==='death' && dt<.85) {
        const h=clamp(dt/.85);
        // Start the paper scatter away from the face. Leave the silhouette
        // and weapon visible through the first part of the fall.
        sparks(g,a.x,a.y,'#f4d887',.11+.89*h,9,62,seq,true);
        pulse(under,pos,tape.units.get(e.uid).side?'#ff9a77':'#7ee7ed',h,47);
        if(!low)for(let i=0;i<6;i++){
          const k=rand(i+seq), x=a.x+(k-.5)*(32+85*h),y=a.y-h*(52+78*rand(seq+i*8));
          g.save();g.translate(x,y);g.rotate(k*8+dt*3);
          g.fillStyle=alpha('#fff1ce',clamp(h*6)*(1-h));g.fillRect(-3,-5,6,10);g.restore();
        }
      }
      if(e.type==='damage' && dt<.37 && e.amount>0) {
        const source=tape.units.get(e.source);
        const c=e.kind==='skill' && source?C.heroes[source.id].color:e.crit?'#ff9b40':'#ffca73';
        if(!low && dt<.21 && e.kind==='skill' && source &&
            ['rime','arrow','moon'].includes(source.id)){
          const v=aimPos(tape.at(e.source));
          g.save();g.translate(a.x,a.y);g.rotate(Math.atan2(a.y-v.y,a.x-v.x));
          g.globalAlpha*=1-dt/.21;arrowhead(g,source.id,c);g.restore();
        }
        sparks(g,a.x,a.y,c,dt/.37,low?4:e.crit?14:8,e.crit?78:46,seq);
        if(dt<.14){
          const from=source&&aimPos(tape.at(source.uid)),theta=from?Math.atan2(from.y-a.y,from.x-a.x):0;
          const x=a.x+Math.cos(theta)*17,y=a.y+Math.sin(theta)*16;
          aura(g,x,y,19,c,.5);star(g,x,y,(1-dt/.14)*15,'#fffbe3',4,theta);
        }
      }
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
  // A read-only pass through recorded events fixes each label at its impact
  // point. It never jumps to a different lane when an older label fades, and
  // a skip, rewind or different playback speed yields the identical layout.
  function captionLayout(replay,plates) {
    const reader=new C.Tape(replay),positions=new Map();
    let stamp=-1,active=[],boxes;
    const labels=replay.events.filter(e=>e.type==='cast'||numbered(e));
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
        const u=tape.units.get(e.uid);
        const {x,y}=positions?.get(e)||{x:pos.x,y:Math.max(23,captionY(pos,u))};
        g.save();
        g.globalAlpha=clamp((.86-age)*4)*clamp(age*18);
        const grad=g.createLinearGradient(x-74,0,x+74,0);
        grad.addColorStop(0,'#03141d00');grad.addColorStop(.28,'#03141ddd');grad.addColorStop(.72,'#03141ddd');grad.addColorStop(1,'#03141d00');
        g.fillStyle=grad;g.fillRect(x-74,y-14,148,28);
        stroke(g,x-36,y+13,x+36,y+13,alpha(color,.85),1);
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
      if(age>.83 || !numbered(e))continue;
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
