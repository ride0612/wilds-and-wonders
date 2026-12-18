/* Short, local pools of bounced light. One analytic field per frame is
 * shared by the painted court and all skinned rigs, in board coordinates.
 * Re-evaluating a tape at t never depends on its previous playback speed. */
(function(C){
  'use strict';
  const {clamp,ease}=C.space;
  const hues=new Map();
  function pigment(color){
    let rgb=hues.get(color);
    if(!rgb){
      const n=parseInt(color.slice(1),16);
      rgb=[n>>16,(n>>8)&255,n&255].map(k=>Math.pow(k/255,2.05));
      hues.set(color,rgb);
    }
    return rgb;
  }
  // Attach two uniforms to the painted surface shader. Each figure receives
  // one combined key, regardless of how many skills overlap in a crowd.
  function bind(rig){
    const material=rig.mat;
    const original=material.onBeforeCompile;
    const key=rig.lightKey=new THREE.Vector3(),dir=rig.lightDir=new THREE.Vector3();
    material.onBeforeCompile=(shader,renderer)=>{
      original(shader,renderer);
      shader.uniforms.riverKey={value:key};
      shader.uniforms.riverRay={value:dir};
      shader.fragmentShader='uniform vec3 riverKey,riverRay;\n'+shader.fragmentShader
        .replace('#include <opaque_fragment>',`
          float riverFace = max(0.0, dot(normal,riverRay));
          float riverRim = 1.0 - clamp(dot(normal,normalize(vViewPosition)),0.0,1.0);
          float riverLight = riverFace * (0.29+riverRim*riverRim*1.22);
          outgoingLight += riverKey * riverLight * (vec3(.31+.29*vLacquer.x)+diffuseColor.rgb*.91);
          #include <opaque_fragment>`);
    };
    material.customProgramCacheKey=()=> 'water-margin-board-v3';
  }
  const hitHue=(e,source)=>e.kind==='skill'&&source?C.heroes[source.id].color:e.crit?'#ffc76d':'#ffd396';
  class Radiance{
    constructor(){this.pools=[];this.count=0;}
    add(x,y,hue,power,radius){
      if(power<.008)return;
      const p=this.pools[this.count]||={};
      ++this.count;
      p.x=x;p.y=y;p.color=hue;p.rgb=pigment(hue);p.amount=power;p.radius=radius;p.scale=1/(radius*radius);
    }
    sample(tape,quality,motion){
      this.count=0;
      if(!tape||!motion||quality==='lite')return;
      const budget=quality==='high'?1:.67;
      for(const {e,pos,color,cutAt} of tape.fx){
        const dt=(cutAt??tape.time)-e.t;
        if(dt<0||dt>1)continue;
        const x=pos.x,y=pos.y-(pos.lift||0);
        if(e.type==='cast'||e.type==='attack'){
          const cast=e.type==='cast',wind=e.hit-e.travel;
          if(!cast&&quality!=='high'||dt>wind+.17)continue;
          const aim=tape.at(e.target)||pos;
          let dx=aim.x-pos.x,dy=aim.y-pos.y;
          const scale=Math.min(.44,53/Math.max(10,Math.hypot(dx,dy*1.66)));
          dx*=scale;dy*=scale;
          const q=ease(clamp(dt/wind)),tail=1-ease(clamp(cutAt==null?(dt-wind)/.17:(tape.time-cutAt)/.105));
          this.add(x+dx*q,y+dy*q,cast?color:'#ffdfab',(cast?.94:.24)*q*q*tail*budget,cast?161:93);
        }else if(e.type==='damage'){
          const big=e.crit||e.kind==='skill',duration=big?.33:.175;
          if(dt>=duration)continue;
          const src=tape.units.get(e.source),from=tape.at(e.source)||pos;
          const q=Math.min(.39,36/Math.max(12,Math.hypot(x-from.x,(y-from.y)*1.66)));
          const energy=(1-dt/duration)**2*budget*(big?1.23:.52);
          this.add(x+(from.x-x)*q,y+(from.y-y)*q,hitHue(e,src),energy,big?177:107);
        }else if((e.type==='heal'||e.type==='shield')&&dt<.52&&e.t>.02){
          this.add(x,y-10,e.type==='heal'?'#56ffc7':'#6fcaff',.49*budget*(1-ease(dt/.52)),136);
        }else if(e.type==='move'&&e.jump){
          const q=(dt-e.duration)/.29;
          if(q>=0&&q<1){
            const dst=C.space.points[e.to];
            this.add(dst.x,dst.y,color,.51*(1-q)**2,143);
          }
        }
      }
    }
    ground(g){
      if(!this.count)return;
      // Soft colour in the stone, not a full-screen exposure flash.
      for(let i=0;i<this.count;i++){
        const p=this.pools[i];
        if(p.amount<.09)continue;
        C.FX.aura(g,p.x,p.y-5,p.radius*.89,p.color,Math.min(.33,p.amount*.29),.54);
      }
    }
    illuminate(rig,f){
      const key=rig.lightKey,dir=rig.lightDir;
      if(!this.count||f.bench){key.set(0,0,0);return;}
      let r=0,g=0,b=0,x=0,y=0,z=0;
      for(let i=0;i<this.count;i++){
        const p=this.pools[i],dx=p.x-f.x,dy=p.y-f.y+f.lift;
        const q=1-(dx*dx+dy*dy*2.75)*p.scale;
        if(q<=0)continue;
        const k=p.amount*q*q;
        r+=k*p.rgb[0];g+=k*p.rgb[1];b+=k*p.rgb[2];
        // Project the light direction into the same camera basis as the rig.
        x+=dx*k;y+=(22-dy)*k;z+=(25+dy*1.33)*k;
      }
      const a=1.48/(1+(r+g+b)*.25);
      key.set(r*a,g*a,b*a);dir.set(x,y,z).normalize();
    }
  }
  C.BattleLight={bind,Radiance};
})(globalThis.Folio);
