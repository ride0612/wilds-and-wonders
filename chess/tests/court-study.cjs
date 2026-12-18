// Check rendered pixels, not only active tab labels. Chrome runs offline in
// a fresh context, never in the player's profile. The background remains a
// separate layer, so a change to one cannot pass as a change to the other.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{createHash}=require('node:crypto'),{chromium}=require('playwright');
const url=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../index.html'))).href;
const maps=['court','dawn','night','snow','fire'];
const ink=fs.readFileSync(path.resolve(__dirname,'../src/stone.js'),'utf8');
const sums=JSON.parse(ink.split('\n')[1].slice(3));
for(const name of maps){
  const art=fs.readFileSync(path.resolve(__dirname,'../art/'+name+'.webp'));
  assert.equal(createHash('sha256').update(art).digest('hex'),sums[name],'Stale probe data on '+name);
}
require('../vendor/three.js');
require('../src/roster.js');
require('../src/stone.js');
require('../src/patina.js');
const L=Folio.CourtLight;
const mat=L.material();
let total=0;
for(const name of maps){
  const grid=Folio.stone[name];
  for(let j=0;j<8;j++)for(let i=0;i<11;i++){
    const x=800+(i-5)*(82+j*2.5),y=186+56*j;
    const probe=grid[j].slice(6*i,6*i+6);
    const lit=L.dress(mat,name,x,y);
    assert.equal(lit.name,name);
    const source=new THREE.Color(parseInt(probe,16));
    const values=L.sample(name,x,y,[]);
    assert(values.every((value,k)=>Math.abs(value-source.toArray()[k])<1e-5));
    const left=L.sample(name,x-.0001,y-.0001,[]),right=L.sample(name,x+.0001,y+.0001,[]);
    assert(left.every((value,k)=>Math.abs(value-right[k])<.00001));
    assert(Math.abs(lit.light.length()-1)<1e-6);
    for(const c of [lit.sun,lit.sky,lit.floor,lit.accent])assert(c.toArray().every(v=>v>0&&v<3));
    total++;
  }
  assert.equal(L.dress(mat,name,440,661,true).name,'court');
}
mat.dispose();
assert(L.direction('fire',400).x<0&&L.direction('fire',1200).x>0);
assert.equal(L.direction('fire',800).x,0);
function sampleHero(){
  const g=Folio.app.pages.gallery,s=g.study;
  g.age=.77;g.frame(.77,0);
  const render=g.renderer,gl=render.getContext();
  const {drawingBufferWidth:w,drawingBufferHeight:h}=gl;
  const data=new Uint8Array(w*h*4);
  gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
  let n=0,r=0,green=0,b=0;
  for(let i=0;i<data.length;i+=4)if(data[i+3]===255){
    n++;r+=data[i];green+=data[i+1];b+=data[i+2];
  }
  const c=document.createElement('canvas');c.width=200;c.height=91;
  const a=c.getContext('2d');
  a.drawImage(s.g.canvas,0,0,200,91);
  const pixels=a.getImageData(0,0,200,91).data;
  let shadow=0,border=0;
  for(let i=3;i<pixels.length;i+=4)if(pixels[i]>5)shadow++;
  const geo=g.rig.root.children[0].geometry;
  for(const button of document.querySelectorAll('.study-plates button')){
    const image=button.querySelector('img').getBoundingClientRect(),box=button.getBoundingClientRect();
    const range=document.createRange();range.selectNodeContents(button.lastChild);
    const text=range.getBoundingClientRect();
    if(image.top<box.top-1||image.bottom>text.top+1||text.bottom>box.bottom+1||box.width<21)border++;
  }
  return {id:g.currentId,name:s.weather,tone:s.mat.terrain.name,carved:geo.userData.carved,shadow,border,
    pixels:n,mean:[r/n,green/n,b/n].map(v=>Math.round(v*100)/100),
    programs:render.info.programs.length,geometries:render.info.memory.geometries,textures:render.info.memory.textures,
    calls:render.info.render.calls,hand:g.rig.root.getObjectByName('palmR').matrixWorld.elements.slice()};
}
(async()=>{
  const errors=[],browser=await chromium.launch({headless:true,channel:'chrome',args:['--enable-unsafe-swiftshader']});
  try{
    for(const [width,height] of [[1600,900],[844,390]]){
      const p=await browser.newPage({viewport:{width,height},offline:true});
      p.on('pageerror',e=>errors.push(e.message));
      p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,150));});
      p.on('requestfailed',r=>errors.push(r.url().slice(0,100)));
      p.setDefaultTimeout(10000);
      const button=(k,v)=>p.locator('#stage button[data-act="'+k+'"]'+(v?'[data-k="'+v+'"]':'')+':visible').first();
      const hit=(k,v)=>button(k,v).click();
      const ready=name=>p.waitForFunction(name=>{
        const g=Folio.app.pages.gallery;
        return g.study?.weather===name&&g.study?.mat.terrain.name===name;
      },name);
      const snap=()=>p.evaluate(()=>[Folio.app.settings.arena,Folio.app.board.weather,JSON.stringify(localStorage)]);
      await p.goto(url);
      await p.waitForSelector('#splash',{state:'hidden'});
      await hit('codex');await hit('codex-hero','wolf');await hit('watch-art','model');
      const before=await snap();
      await hit('model-focus','field');
      await p.evaluate(()=>document.fonts.ready);
      const probes=[];
      for(const name of maps){
        await hit('model-scene',name);await ready(name);
        const item=await p.evaluate(sampleHero);
        assert(item.name===name&&item.tone===name&&item.pixels>30000&&item.shadow>30&&item.carved&&!item.border,JSON.stringify(item));
        assert(item.calls===1&&item.geometries===1&&item.programs===1,JSON.stringify(item));
        assert(item.mean.every(v=>v>20&&v<215));
        assert.equal(item.hand.length,16);
        if(probes.length)assert.deepEqual(item.hand,probes[0].hand);
        probes.push(item);
      }
      assert.equal(new Set(probes.map(q=>q.mean.join())).size,5);
      const [,dawn,night,snow,fire]=probes;
      assert(fire.mean[0]/fire.mean[2]>night.mean[0]/night.mean[2]);
      assert(dawn.mean[0]/dawn.mean[2]>snow.mean[0]/snow.mean[2]);
      await p.evaluate(async()=>{
        const g=Folio.app.pages.gallery;
        await Promise.all(['dawn','night','snow'].map(k=>g.scenery(k)));
      });
      await ready('snow');
      await hit('model-focus','near');
      assert.equal(await p.evaluate(()=>Folio.app.pages.gallery.rig.root.children[0].material.terrain.name),'portrait');
      await hit('model-focus','full');await hit('model-focus','field');await ready('snow');
      for(const k of ['walk','attack','cast','win','idle']){
        await hit('model-motion',k);assert.equal(await p.evaluate(()=>Folio.app.pages.gallery.mode),k);
      }
      await hit('model-spin','back');
      assert.equal(await p.evaluate(()=>Folio.app.pages.gallery.yaw),Math.PI);
      const area=await p.locator('#model-holder').boundingBox(),x=area.x+area.width/2,y=area.y+area.height/2;
      await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+60,y+40,{steps:4});await p.mouse.up();
      assert(Math.abs(await p.evaluate(()=>Folio.app.pages.gallery.yaw)-Math.PI)>.2);
      await hit('model-spin','front');
      const seen=new Set();
      for(let i=0;i<24;i++){
        await p.keyboard.press('ArrowRight');await ready('snow');
        const q=await p.evaluate(sampleHero);
        assert(q.pixels>21000&&q.shadow>25&&q.carved&&!q.border&&q.geometries===1&&q.textures<=4,JSON.stringify(q));
        seen.add(q.id);
      }
      assert.equal(seen.size,24);
      assert.deepEqual(await snap(),before);
      const lost=await p.evaluate(()=>{
        const g=Folio.app.pages.gallery;
        const ext=g.renderer.getContext().getExtension('WEBGL_lose_context');
        ext?.loseContext();return !!ext;
      });
      if(lost){
        await p.waitForSelector('#model-holder .no-gpu');
        await p.keyboard.press('ArrowRight');await ready('snow');
      }
      await p.keyboard.press('Escape');
      assert(await p.evaluate(()=>!Folio.app.pages.gallery.rig&&!Folio.app.pages.gallery.study));
      await p.close();
      console.log(width,seen.size,'heroes, context loss',lost,'mean RGB',JSON.stringify(probes.map(q=>q.mean)));
    }
    const deep=await browser.newPage({offline:true,viewport:{width:1280,height:720}});
    deep.setDefaultTimeout(12000);
    deep.on('pageerror',e=>errors.push(e.message));
    for(const target of ['wolf-snow','ash-fire','moon-night','missing-night','moon-auto','wolf-constructor']){
      const [who,plate]=target.split('-');
      const ok=Folio.ids.includes(who)&&maps.includes(plate);
      await deep.goto(url+'#model-'+target);await deep.reload();
      await deep.waitForSelector('#splash',{state:'hidden'});
      if(ok){
        await deep.waitForSelector('[data-act="model-scene"][data-k="'+plate+'"][aria-pressed="true"]');
        assert.equal(await deep.evaluate(()=>Folio.app.pages.current.id),who);
        await deep.keyboard.press('Escape');
        assert.equal(await deep.evaluate(()=>Folio.app.pages.current?.type),'codex');
        await deep.keyboard.press('Escape');
      }
      assert(await deep.evaluate(()=>!Folio.app.game&&!Folio.app.pages.current));
    }
    await deep.close();
    assert.deepEqual(errors,[]);
    console.log(total,'exact samples, continuous light, local gallery, all climates and poses passed');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
