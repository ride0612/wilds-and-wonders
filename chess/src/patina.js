/* Characters are lit in the space of the painted terrace. During a replay
 * the only inputs are the chosen plate, the actor's location and its pose.
 * No screen-space grain, camera exposure changes or full-screen filter. */
(function(G){
  'use strict';
  const C=G.Folio=G.Folio||{},T=G.THREE;
  const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
  const mix=(x,y,t)=>x+(y-x)*t;
  // The direction points from the stone towards its source. +Z is downstage.
  const skies={
    court:   {x:-.55,z:-.38,key:0xffdeab,sky:0xb5cbde,bounce:0xc4bc9e,accent:0xffcc83,flux:1.44,fill:.72,rim:.38,reference:.245},
    night:   {x: .42,z:-.39,key:0xb8e5ff,sky:0x91afd6,bounce:0x79c4c4,accent:0xffaf55,flux:1.06,fill:.58,rim:.48,reference:.147},
    snow:    {x:-.32,z:-.28,key:0xe0eeff,sky:0xbbc8e2,bounce:0xb9cadb,accent:0xffbf86,flux:1.17,fill:.76,rim:.28,reference:.164},
    fire:    {x:   0,z:-.52,key:0xffbb69,sky:0x9cafc3,bounce:0x729e97,accent:0xff7924,flux:1.33,fill:.55,rim:.70,reference:.078},
    dawn:    {x:-.18,z:-.74,key:0xffdea3,sky:0xdacfd0,bounce:0xb6cdbe,accent:0xffb965,flux:1.55,fill:.75,rim:.51,reference:.345},
    portrait:{x:-.76,z: .62,key:0xffdeb3,sky:0xbbcadc,bounce:0x92b0b5,accent:0xffce88,flux:1.32,fill:.72,rim:.56,reference:.19}
  };
  const direction=(name,x=800)=>name==='fire'?{x:.72*clamp((x-800)/385,-1,1),z:-.52}:skies[name]||skies.court;
  const plates=new Map();
  const linear=c=>c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);
  function sample(name,x,y,out){
    const rows=C.stone?.[name];
    if(!rows){out[0]=out[1]=out[2]=.18;return out;}
    let pixels=plates.get(name);
    if(!pixels){
      pixels=Float32Array.from(rows.join('').match(/../g),s=>linear(parseInt(s,16)/255));
      plates.set(name,pixels);
    }
    const v=clamp((y-186)/56,0,7),u=clamp((x-800)/(82+v*2.5)+5,0,10);
    const i=Math.min(9,Math.floor(u)),j=Math.min(6,Math.floor(v)),ix=(11*j+i)*3;
    for(let c=0;c<3;c++){
      const k=ix+c;
      out[c]=mix(mix(pixels[k],pixels[k+3],u-i),mix(pixels[k+33],pixels[k+36],u-i),v-j);
    }
    return out;
  }
  // Transfer the broad shadows to the vertex paint as well. Standard glTF
  // viewers can show the same fold depth without the game's custom shader.
  function carve(entry,id,detail){
    const geo=entry.g,attr=geo.attributes,n=attr.position.count;
    const key=detail?id+'/exhibit':id;
    const raw=C.relief?.[key]?.[1],map=raw&&atob(raw);
    const good=map?.length===n;
    const paint=attr.color.array,mask=attr.shelter.array;
    for(let i=0;i<n;i++){
      const b=good?map.charCodeAt(i):0,ao=(b&31)/31,cover=(b>>5)/7;
      const k=i*3,r=paint[k],g=paint[k+1],blue=paint[k+2];
      const skin=mask[i*2+1]/255;
      const lum=.235*r+.69*g+.075*blue;
      const saturation=Math.max(r,g,blue)-Math.min(r,g,blue);
      const red=clamp((r-2.7*g)*1.35)*(1-skin);
      const muted=.026+clamp(saturation)*.053+red*.028;
      const fold=1-.52*ao-.075*cover;
      paint[k]=mix(r,lum,muted)*fold*(1-red*.12-skin*.035);
      paint[k+1]=mix(g,lum,muted)*fold;
      paint[k+2]=mix(blue,lum,muted)*fold*(1+skin*.17+ao*.11);
      mask[i*2]=Math.round(255*cover);
    }
    geo.userData.carved=good;
  }

  // A seamless tile with large pigment pools, broken strokes and dry fibres.
  // Projected in the bind pose so the surface travels with the skinned cloth.
  let tile;
  function paper(){
    if(tile)return tile;
    const n=128,pixels=new Uint8Array(n*n*4);
    let seed=57767;
    const roll=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
    function noise(w,h){
      const cells=Float32Array.from({length:w*h},roll);
      return (u,v)=>{
        u*=w;v*=h;
        const x=Math.floor(u),y=Math.floor(v);
        const a=x&(w-1),b=(x+1)&(w-1),m=(y&(h-1))*w,p=((y+1)&(h-1))*w;
        const r=u-x,s=v-y;
        return mix(mix(cells[m+a],cells[m+b],r),mix(cells[p+a],cells[p+b],r),s);
      };
    }
    const coarse=noise(8,8),ink=noise(32,16),edge=noise(32,8),silk=noise(128,16),fibre=noise(128,64);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const u=i/n,v=j/n,base=coarse(u,v);
      const q=u+.087*(base-.5),fine=ink(q,v);
      const bristle=silk(q+.013*fine,v),dab=edge(q,v+.04*fine);
      const mid=fibre(q,v),pin=roll();
      const k=4*(n*j+i);
      pixels[k]=255*clamp(.48*base+.32*fine+.20*pin);
      pixels[k+1]=255*clamp(.62*dab+.38*bristle);
      pixels[k+2]=255*clamp(.2*bristle+.53*mid+.27*pin);
      pixels[k+3]=255*clamp(.5*pin+.5*fine);
    }
    tile=new T.DataTexture(pixels,n,n,T.RGBAFormat);
    tile.name='Folio • cloth and mineral wash';
    tile.wrapS=tile.wrapT=T.RepeatWrapping;
    tile.generateMipmaps=true;tile.minFilter=T.LinearMipmapLinearFilter;tile.magFilter=T.LinearFilter;
    tile.needsUpdate=true;
    return tile;
  }
  const colors=new Map();
  function swatch(c){
    if(!colors.has(c))colors.set(c,new T.Color(c));
    return colors.get(c);
  }
  // One set of uniforms per actor. Moving through a light patch changes its
  // fill continuously even when a camera is following that actor.
  function dress(mat,weather,x=800,y=389,bench=false){
    const p=mat.terrain;if(!p)return;
    const name=bench?'court':skies[weather]?weather:'court';
    if(p.name===name&&p.x===x&&p.y===y&&p.bench===bench)return p;
    p.name=name;p.x=x;p.y=y;p.bench=bench;
    const scene=skies[name],d=direction(name,x);
    const local=sample(name,x,y,p.sample);
    const Y=local[0]*.21+local[1]*.71+local[2]*.08;
    const warmth=clamp((local[0]-local[2])*.97);
    const t=bench||name==='portrait'?1:clamp(Math.sqrt(Y/scene.reference),.72,1.32);
    const side=clamp((x-800)/390,-1,1);
    const edge=name==='fire'?Math.abs(side):Math.abs(side)*.36;
    p.light.set(d.x,1,d.z).normalize();
    p.sun.copy(swatch(scene.key)).multiplyScalar(scene.flux*t);
    p.sky.copy(swatch(scene.sky)).multiplyScalar(scene.fill*(.68+.32*t));
    p.floor.copy(swatch(scene.bounce));
    if(name!=='portrait'&&!bench){
      const factor=.52/Math.max(.11,Y);
      p.floor.r=.58*p.floor.r+.42*local[0]*factor;
      p.floor.g=.58*p.floor.g+.42*local[1]*factor;
      p.floor.b=.58*p.floor.b+.42*local[2]*factor;
    }
    p.accent.copy(swatch(scene.accent)).multiplyScalar(scene.rim*(.68+edge*.65+warmth));
    p.lantern.set(name==='portrait'?1:side*1.28,.43,-.72).normalize();
    p.levels.set(name==='portrait'?1:0,name==='night'?.28:name==='fire'?.42:0,
      bench?.025:name==='portrait'?0:clamp((610-y)/445)*.028,name==='snow'?.15:0);
    return p;
  }
  const shared=`
    varying vec2 vLacquer, vShelter;
    varying vec3 vBind, vGrain;
  `;
  const fragment=`
    uniform float opacity;
    uniform vec3 emissive;
    uniform sampler2D fibreMap;
    uniform vec3 sunDirection, sunColor, diffuseSky, floorColor, sideSource, sideColor;
    uniform vec4 ambience;
    varying vec3 vViewPosition;
    #include <common>
    #include <color_pars_fragment>
    #include <normal_pars_fragment>
    vec4 strokes(){
      vec3 w=vGrain*vGrain; w*=w;
      w/=max(.00001,dot(w,vec3(1.)));
      vec3 q=vBind*1.86;
      return texture2D(fibreMap,q.zy)*w.x+texture2D(fibreMap,q.xz)*w.y+
             texture2D(fibreMap,q.xy)*w.z;
    }
    void main(){
      vec4 diffuseColor=vec4(vColor,opacity);
      vec3 normal=normalize(vNormal);
      vec3 eye=vec3(0.,0.,1.);
      vec3 N=normalize(normal*mat3(viewMatrix));
      vec3 V=eye*mat3(viewMatrix);
      float profile=1.-clamp(normal.z,0.,1.);
      float metal=smoothstep(.18,.85,vLacquer.x);
      float skin=vShelter.y;
      float cover=vShelter.x;
      float dry=(1.-metal*.78)*(1.-.76*skin);
      float pale=clamp(max(max(vColor.r,vColor.g),vColor.b),0.,1.);
      vec4 mark=strokes()-.5;
      float pigment=dot(mark,vec4(.43,.37,.32,.18))*dry;
      float raw=dot(N,sunDirection);
      float nl=raw+(.092*mark.g+.057*mark.b)*dry;
      float beam=.66*smoothstep(-.12,.76,nl)+.34*smoothstep(.12,.31,nl);
      float sky=clamp(.53+.47*N.y,0.,1.);
      float foot=smoothstep(.01,.46,vBind.y);
      float wash=.83+.17*foot;
      float top=smoothstep(.05,1.6,vBind.y);
      float glow=pow(clamp(dot(N,sideSource)*.62+.38,0.,1.),2.);
      vec3 ground=floorColor*(.26+.17*(1.-top));
      vec3 fill=mix(ground,diffuseSky,sky)+vec3(.114,.109,.112);
      vec3 upper=sunColor*beam*(.92-cover*.58);
      vec3 warm=sideColor*glow;
      vec3 ink=vColor*(1.+pigment)*(.86+.16*top);
      float face=skin*clamp(.48+.63*normal.z,0.,1.);
      float brow=face*smoothstep(1.2,1.4,vBind.y);
      // Retain the warm halftone under a dark brim, with a narrow cool
      // skylight across the upright planes of the nose and cheek.
      fill+=vec3(.147,.104,.080)*face;
      fill+=brow*vec3(.21,.145,.10)*(.8+ambience.y-ambience.x*.66);
      float glaze=smoothstep(.18,.78,dot(N,vec3(-.64,.22,.67))+.075*mark.r);
      fill+=vec3(.07,.087,.11)*glaze*(1.-ambience.x*.45);
      fill+=ambience.w*vec3(.19,.24,.31)*top;
      vec3 body=(fill*(1.-cover*.20)+upper+warm*.50)*ink;
      body+=vec3(.024,.006,.003)*face*(1.-beam);
      float rim=profile*profile;
      float lit=clamp(nl,0.,1.);
      vec3 rimTint=sunColor*lit*lit*.68+warm*1.14;
      body*=1.-profile*profile*profile*(.48-metal*.22);
      body+=rimTint*(rim+.20*profile)*(.25+.43*pale+.33*metal)*(1.-cover*.66);
      // The cool edge is directional and restricted to the upper contour.
      // It makes a dark ponytail readable against the blue gate at night.
      float skim=smoothstep(.42,.92,profile-.26*mark.g);
      float halo=smoothstep(.14,.67,raw+.24*N.y)*(1.-cover*.82);
      body+=sunColor*skim*halo*top*(.063+.20*ambience.y+.11*metal);
      // Forged surfaces have a narrower reflection than silk. Use the sky
      // and stone hues on opposite bevels instead of a white plastic lobe.
      vec3 h=normalize(sunDirection+V);
      float spec=clamp(dot(N,h),0.,1.);
      float streak=smoothstep(.84,.98,spec+.022*mark.r);
      float polish=clamp(dot(N,normalize(sideSource+V)),0.,1.);
      vec3 glint=sunColor*streak+sideColor*smoothstep(.87,.997,polish);
      vec3 bevel=mix(floorColor,diffuseSky,smoothstep(.08,.58,N.y));
      body=mix(body,body*(.66+.53*lit)+bevel*.12*(.34+pale),metal);
      float line=smoothstep(.28,.33,N.y+.09*mark.b)*(1.-smoothstep(.33,.5,N.y+.09*mark.b));
      body+=line*metal*(sunColor*.12+bevel*.08)*(.49+.7*pale);
      body+=glint*(.008+.028*skin+.29*metal+.028*vLacquer.x)*(.98-.74*cover);
      body+=floorColor*(.013+.035*(1.-foot))*(1.-sky)*(.68+.32*top);
      body*=wash;
      body+=ink*(vLacquer.y*.8);
      body=mix(body,floorColor,ambience.z);
      // A short, continuous shoulder retains colour in snow and polished gold.
      vec3 excess=max(body-.69,vec3(0.));
      vec3 outgoingLight=body-excess+excess/(1.+excess*3.2)+emissive;
      #include <opaque_fragment>
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <premultiplied_alpha_fragment>
    }
  `;
  function material(){
    const mat=new T.MeshPhongMaterial({vertexColors:true});
    const p=mat.terrain={light:new T.Vector3(),sun:new T.Color(),sky:new T.Color(),
      floor:new T.Color(),lantern:new T.Vector3(),accent:new T.Color(),levels:new T.Vector4(),sample:[0,0,0]};
    dress(mat,'portrait');
    mat.onBeforeCompile=shader=>{
      const values={fibreMap:paper(),sunDirection:p.light,sunColor:p.sun,diffuseSky:p.sky,
        floorColor:p.floor,sideSource:p.lantern,sideColor:p.accent,ambience:p.levels};
      for(const [name,value] of Object.entries(values))shader.uniforms[name]={value};
      shader.vertexShader=shared+'attribute vec2 lacquer,shelter;\n'+shader.vertexShader
        .replace('#include <color_vertex>',`#include <color_vertex>
        vLacquer=lacquer;vShelter=shelter;vBind=position;vGrain=normal;`);
      shader.fragmentShader=shared+fragment;
    };
    mat.customProgramCacheKey=()=> 'liangshan-pigment-1';
    return mat;
  }
  // A reduced two-tone wash for the pre-rendered pawns. Do this once per
  // loaded sprite and plate, never in the per-frame draw loop. The original
  // alpha, including soft hair tips and the crossbow string, is the mask.
  const dyes={
    night:['#9adeff','#a4c3e6','#779baf','#bdefff19','#06213b16'],
    fire: ['#ffbe86','#f0beaf','#9db4b4','#ff8d362b','#111b3219'],
    snow: ['#dce7ff','#cad9f8','#adbfda','#e0f0ff18','#5a6d8818'],
    dawn: ['#ffe3b2','#ffe1cb','#d3dabe','#ffcb7519','#68817d12']
  };
  function sprite(image,name,cache){
    const colors=dyes[name];
    if(!colors||!image.complete||!image.naturalWidth||!image.naturalHeight||!cache)return image;
    let lit=cache.get(image);
    if(lit)return lit;
    lit=document.createElement('canvas');
    const w=lit.width=lit.height=Math.min(image.naturalWidth,256);
    const g=lit.getContext('2d');
    if(!g)return image;
    g.drawImage(image,0,0,w,w);
    const tint=g.createLinearGradient(0,w*.10,0,w*.78);
    tint.addColorStop(0,colors[0]);tint.addColorStop(.52,colors[1]);tint.addColorStop(1,colors[2]);
    g.globalCompositeOperation='multiply';
    g.fillStyle=tint;g.fillRect(0,0,w,w);
    g.globalCompositeOperation='destination-in';
    g.drawImage(image,0,0,w,w);
    const bounce=g.createLinearGradient(0,w*.11,0,w*.76);
    bounce.addColorStop(0,colors[3]);bounce.addColorStop(.46,'#ffffff00');bounce.addColorStop(1,colors[4]);
    g.globalCompositeOperation='source-atop';
    g.fillStyle=bounce;g.fillRect(0,0,w,w);
    cache.set(image,lit);
    return lit;
  }
  // Upload the shared mip chain once, while the driver prepares the first
  // program. The tile never depends on the selected hero, view or weather.
  function prepare(renderer){
    if(!T)return;
    const cloth=paper();
    if(renderer)renderer.initTexture(cloth);
  }
  C.CourtLight={direction,sample,dress,material,carve,sprite,prepare};
})(globalThis);
