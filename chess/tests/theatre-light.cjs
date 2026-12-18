// node chess/tests/theatre-light.cjs [offline.html] [--out=folder]
// The exhibition, player and save slots live in fresh offline browser profiles.
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),{pathToFileURL}=require('node:url');
const path=require('node:path'),fs=require('node:fs');
const fixture=require('./three-v-three.cjs');
const args=process.argv.slice(2),out=args.find(x=>x.startsWith('--out='))?.slice(6);
const src=pathToFileURL(path.resolve(args.find(x=>!x.startsWith('--'))||path.join(__dirname,'../index.html'))).href;
if(out)fs.mkdirSync(out,{recursive:true});
const skies=['court','dawn','night','snow','fire'];
const expected=['def6f6e13efc6f88102b4ecf10a0ea7d571f11e447f69f1c4714e425232b49f7',
  'ede6cfee4540bb43bc8cae6f29ec616418bb28311c70e68405fbaccc18d9f6e7'];
const digest=raw=>createHash('sha256').update(JSON.stringify(raw)).digest('hex');
function playback(){
  const a=Folio.app,b=a.board,t=a.theatre,id=t.lock?.uid;
  return {which:t.which,frame:t.tape.time,elapsed:a.clock,stopped:t.paused,speed:t.speed,cut:t.stopAt,
    lock:id,lens:b.lens,tracking:t.tracking,muted:a.audio._options.muted,clean:t.clean,
    blades:id&&b.active3D()?b.bladeEdges(id):null,call:t.call.innerText,
    pixels:b.rendered.map(f=>[f.x,f.y,f.lift,f.yaw,f.attack,f.cast])};
}
function inspectLight(){
  const a=Folio.app,b=a.board,t=a.theatre,plate=b.weather;
  const url=new URL(Folio.V.asset(plate+'.webp'),location.href).href;
  const background=getComputedStyle(document.getElementById('court')).backgroundImage;
  if(!background.includes(url))throw Error('Backdrop mismatch for '+plate);
  const btn=t.controls.scenery;
  if(btn.hasAttribute('aria-busy')||btn.getAttribute('aria-expanded')!=='false')throw Error('Unsettled scene');
  if(!b.active3D())return {};
  // Read only the transparent 3D layer, not the changing backdrop. This
  // separates material changes from the cast shadow and the painted plate.
  t.draw();
  const gl=b.renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
  const f=b.rendered.find(f=>f.u.uid===t.lock.uid),l=b.lens;
  const x=Math.round(w*(.5+(f.x-l.x)*l.zoom/1600));
  const y=Math.round(h*(.5-(f.y-l.y-f.lift-f.size*.8)*l.zoom/728));
  const paint=new Uint8Array(96*96*4);
  gl.readPixels(x-48,y-48,96,96,gl.RGBA,gl.UNSIGNED_BYTE,paint);
  if(!paint.some(v=>v))throw Error('No model at the tracked position');
  const hash=buf=>buf.reduce((h,b)=>Math.imul(h^b,16777619),2166136261)>>>0;
  const mask=b.shadowField.mask;
  const shadow=mask.getImageData(0,0,mask.canvas.width,mask.canvas.height).data;
  // Ignore pigment while checking that the projected geometry also changes.
  const silhouette=shadow.filter((_,i)=>i%4===3);
  return {ink:hash(paint),silhouette:hash(silhouette)};
}
function tapTargets(){
  const bad=[];
  for(const b of document.querySelectorAll('.film-head button')){
    const r=b.getBoundingClientRect();
    if(!r.width)continue;
    const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
    if(!b.contains(hit)||r.height<23.95||r.width<23.95||r.left<0||r.right>innerWidth+.5)bad.push(b.dataset.film);
  }
  const header=document.querySelector('.film-head').getBoundingClientRect();
  if(header.bottom>document.getElementById('field').getBoundingClientRect().top+.5)bad.push('covers stage');
  return bad;
}
async function outOfOrder(){
  const a=Folio.app,t=a.theatre,b=a.board,slots=[];
  const decode=HTMLImageElement.prototype.decode;
  // Delay only our explicit requests. Resolve them in reverse order, then
  // finish one across a bout change and another after exiting the theatre.
  HTMLImageElement.prototype.decode=function(){
    return new Promise((ok,bad)=>slots.push({ok,bad}));
  };
  const events=[];
  try{
    const first=t.chooseScene('court'),second=t.chooseScene('snow');
    events.push(b.weather);
    slots[1].ok();events.push(await second,b.weather);
    slots[0].ok();events.push(await first,b.weather);
    const failed=t.chooseScene('night');
    slots[2].bad(Error('test decode failed'));events.push(await failed,b.weather);
    const third=t.chooseScene('court');
    t.command('bout0');
    slots[3].ok();events.push(await third,b.weather);
    const fourth=t.chooseScene('night');
    t.close();
    slots[4].ok();events.push(await fourth,t.active);
    return events;
  }finally{HTMLImageElement.prototype.decode=decode;}
}
async function checkFirstPaint(page,label){
  // A WebP header can supply naturalWidth before pixels exist. A cached
  // wash without those pixels becomes an opaque rectangle for the bout.
  await page.evaluate(async()=>{
    const b=Folio.app.board;
    // A paused seek starts independent loads for both the animated sheets
    // and their fallback pawns. Wait for decode and the *automatic* repaint.
    // Do not draw over the first image before measuring it.
    await Promise.all([...Object.values(b.sprites).map(img=>img.decode()),
      ...[...b.cels.sheets.values()].map(sheet=>sheet.loading)]);
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    const visible=b.rendered.filter(f=>!f.bench&&f.dying!==1);
    if(!visible.length||visible.some(f=>!f.cel))throw Error('Paused frame missing a decoded actor');
  });
  // Fractional zoom may resample the CSS stone background between two
  // screenshots, even while the canvases stay still. Verify the full field,
  // then measure the two actual gameplay layers before compositing.
  const field=page.locator('#field');
  // File-backed images can make canvas readback unavailable. Photograph
  // each visible layer over the same backing at the player's resolution.
  const layers=async()=>{
    const sky=await page.evaluate(()=>{
      const court=document.getElementById('court');
      return [court.style.transform,getComputedStyle(court).backgroundImage];
    });
    const solo=async id=>(await field.screenshot({style:
      `#field{background:#123345!important}#field>:not(#${id}){visibility:hidden!important}`
    })).toString('base64');
    return [await solo('ground'),await solo('magic'),...sky];
  };
  const first=await layers();
  const capture=async pass=>{
    const png=await field.screenshot();
    if(out)fs.writeFileSync(path.join(out,'paint-'+label+'-'+pass+'.png'),png);
    return png.toString('base64');
  };
  const initial=await capture('initial');
  await page.evaluate(()=>{const a=Folio.app;a.board.lighting();a.theatre.draw();});
  const next=await layers();
  assert.deepEqual(next.slice(2),first.slice(2),'Court or camera changed on redraw');
  const refresh=await capture('refresh');
  const compare=shots=>page.evaluate(async shots=>{
    const [a,b]=await Promise.all(shots.map(async src=>{
      const img=new Image();img.src='data:image/png;base64,'+src;await img.decode();
      const g=new OffscreenCanvas(img.width,img.height).getContext('2d');
      g.drawImage(img,0,0);
      return g.getImageData(0,0,img.width,img.height).data;
    }));
    let error=0,large=0;
    for(let i=0;i<a.length;i++){
      const d=Math.abs(a[i]-b[i]);error+=d;if(d>8)large++;
    }
    return {mean:error/a.length,drift:large/a.length};
  },shots);
  const all=await compare([initial,refresh]);
  const actors=await compare([first[0],next[0]]);
  const effects=await compare([first[1],next[1]]);
  console.log(label,'paused full field, actors, effects',all,actors,effects);
  assert(all.mean<1,'Full field average colour drift '+all.mean);
  assert(actors.drift<.001,'cold start and fully loaded 2D colours differ by '+actors.drift);
  assert(effects.drift<.001,'Effects changed on redraw '+effects.drift);
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  const errors=[];
  try{
    for(const lite of [false,true]){
      const p=await browser.newPage({offline:true,hasTouch:lite,reducedMotion:lite?'reduce':'no-preference',
        viewport:lite?{width:844,height:390}:{width:1600,height:900}});
      p.setDefaultTimeout(12000);
      p.on('pageerror',e=>errors.push(e.message));
      p.on('requestfailed',r=>errors.push(r.url().slice(0,140)));
      p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240));});
      const hit=k=>p[lite?'tap':'click']('[data-film="'+k+'"]');
      const key=k=>p.keyboard.press(k);
      const shot=async s=>{
        if(!out)return;
        await p.mouse.move(0,0);
        await p.evaluate(async()=>{await Promise.all([...document.querySelectorAll('.film-scenes img')].map(i=>i.decode()));
          await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));});
        await p.screenshot({path:path.join(out,(lite?'touch':'desktop')+'-'+s+'.png')});
      };
      const saved=()=>p.evaluate(()=>({slots:JSON.stringify(localStorage),arena:Folio.app.settings.arena,
        sky:Folio.app.board.weather,art:document.documentElement.style.getPropertyValue('--court')}));
      const settled=id=>p.waitForFunction(id=>Folio.app.board.weather===id&&!Folio.app.theatre.pendingScene,id);
      await p.goto(src);await p.waitForSelector('#splash',{state:'hidden'});
      await p.evaluate(lite=>{
        const a=Folio.app;
        a.setting('quality',lite?'lite':'high');a.setting('arena','dawn');a.setting('muted',true);
      },lite);
      const start=await saved();
      await p.click('[data-act=exhibition]');
      for(const i of [0,1]){
        if(i)await hit('bout1');
        assert.equal(await p.evaluate(()=>Folio.app.board.weather),i?'night':'fire');
        await p.evaluate(i=>{const t=Folio.app.theatre;t.seek(i?4.7:1.38);t.follow(i?'A9':'B12');},i);
        const label=i?'3v3':'9v9';
        if(lite)await checkFirstPaint(p,label);
        assert.equal(await p.evaluate(()=>!!Folio.app.board.active3D()),!lite);
        const before=await p.evaluate(playback);
        assert.equal(before.stopped,true);assert.equal(before.lock,i?'A9':'B12');
        if(!lite)assert.equal(before.blades.length,i?1:2);
        assert.deepEqual(await p.evaluate(tapTargets),[]);
        const inks=[],shadows=[];
        for(const sky of skies){
          await hit('scenery');
          assert.equal(await p.locator('.film-scenes [aria-pressed]').count(),5);
          assert.deepEqual(await p.evaluate(tapTargets),[]);
          if(sky==='court')await shot(label+'-menu');
          await hit('scene-'+sky);await settled(sky);
          const proof=await p.evaluate(inspectLight);
          inks.push(proof.ink);shadows.push(proof.silhouette);
          assert.deepEqual(await p.evaluate(playback),before);
          await shot(label+'-'+sky);
        }
        if(!lite){
          assert.equal(new Set(inks).size,5,'material response to the five courts');
          assert.equal(new Set(shadows).size,5,'five different projections');
        }
        await key('l');await settled('court');
        await hit('scenery');await key('ArrowRight');await key('Enter');await settled('dawn');
        await hit('scenery');await key('Escape');
        assert.equal(await p.locator('.film-scenes').count(),0);
        assert.deepEqual(await p.evaluate(playback),before);
        assert(await p.evaluate(async()=>{
          const t=Folio.app.theatre,tape=t.tape;
          t.command('special');
          const {stopAt,lock,rate}=t,from=tape.time;
          if(!await t.chooseScene('night'))return false;
          return t.tape===tape&&tape.time>=from&&!t.paused&&t.lock===lock&&t.stopAt===stopAt&&t.rate===rate;
        }),'changing the light should keep a slow-motion clip running');
        await key('p');await key('l');await settled('snow');
        await hit('scenery');await key('ArrowLeft');await key('ArrowLeft');await key('Space');await settled('dawn');
        assert.equal((await p.evaluate(playback)).stopped,true);
        assert.equal(digest(await p.evaluate(()=>Folio.app.board.tape.data)),expected[i]);
        console.log(lite?'2D':'3D',label,'5 scenes, same actor, time, controls, camera and battle');
      }
      if(lite){
        await p.setViewportSize({width:640,height:360});await hit('scenery');
        assert.deepEqual(await p.evaluate(tapTargets),[]);
        await hit('sceneExit');await hit('back');
      }else{
        assert.deepEqual(await p.evaluate(outOfOrder),['dawn',true,'snow',false,'snow',false,'snow',false,'fire',false,false]);
      }
      assert.deepEqual(await saved(),start);
      await p.evaluate(fixture.setup);
      assert.equal(await p.evaluate(()=>Folio.app.board.weather),'dawn');
      await p.evaluate(()=>{const a=Folio.app;a.act('start');a.pause();});
      await key('v');await key('l');
      assert.equal(await p.locator('[data-film=scenery]').count(),0);
      assert.equal(await p.evaluate(()=>Folio.app.theatre.chooseScene('snow')),false);
      assert.equal(await p.evaluate(()=>Folio.app.board.weather),'dawn');
      await p.close();
    }
    assert.deepEqual(errors,[]);
    console.log('Scene decode order, failure, exit, save and live-match isolation passed.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
