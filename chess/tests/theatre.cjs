// Run via node chess/tests/theatre.cjs [HTML]. All reads and writes happen
// inside disposable browser profiles with no connection to a player's saves.
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),{pathToFileURL}=require('node:url'),path=require('node:path');
const fixture=require('./three-v-three.cjs');
const url=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../index.html'))).href;
const expected=['def6f6e13efc6f88102b4ecf10a0ea7d571f11e447f69f1c4714e425232b49f7',
  'ede6cfee4540bb43bc8cae6f29ec616418bb28311c70e68405fbaccc18d9f6e7'];
const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function coverage(){
  const a=Folio.app,t=a.theatre,b=a.board,copy=new Folio.Tape(t.tape.data);
  let checked=0,clipped=0;
  t.tracking=1;
  for(let i=0;i<=copy.total*30;i++){
    copy.seek(i/30);
    const l=t.camera(copy.time);
    for(const u of copy.list){
      if(u.deathAt>=0)continue;
      const f=copy.frame(u),x=800+(f.x-l.x)*l.zoom,y=364+(f.y-f.lift-l.y)*l.zoom;
      const top=y-1.58*f.size*l.zoom;
      checked++;
      if(![x,y,top,l.zoom].every(Number.isFinite)||x<0||x>1600||top<0||y>728)clipped++;
    }
  }
  // Same point in the virtual board after inverting every lens, even on a
  // paused, newly resized canvas. Test both weapons and the regular grip.
  const id=copy.list.find(u=>u.id==='thorn').uid,blade=[];
  for(let i=0;i<3;i++){
    t.tracking=i;t.seek(t.which?7.54:2.43);
    blade.push(b.bladeEdges(id).flat().flatMap(p=>[p.x,p.y]));
  }
  return {checked,clipped,blade,details:[...b.actors.values()].filter(r=>r.detail).length,fx:b.radiance.count};
}
function sample(){
  const a=Folio.app,t=a.theatre,b=a.board;
  return {clock:t.tape?.time,paused:t.paused,speed:t.speed,lens:b.lens,lock:t.lock?.uid,
    active:t.active,demo:t.demo,clean:t.clean,tracking:t.tracking,muted:t.muted,mixer:a.audio._options.muted,
    review:a.review,stage:b.stageView===t,game:a.game?.phase};
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  const errors=[];
  function watch(p){
    p.on('pageerror',e=>errors.push(e.stack));
    p.on('requestfailed',r=>errors.push(r.url().slice(0,100)));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300));});
    p.setDefaultTimeout(15000);
  }
  try{
    const p=await browser.newPage({offline:true,viewport:{width:1600,height:900},reducedMotion:'no-preference'});
    watch(p);
    const key=s=>p.keyboard.press(s),click=k=>p.click('[data-film="'+k+'"]');
    const state=()=>p.evaluate(sample);
    const saves=()=>p.evaluate(()=>JSON.stringify(localStorage));
    const replay=async()=>sha(await p.evaluate(()=>Folio.app.board.tape.data));
    await p.goto(url);await p.waitForSelector('#splash',{state:'hidden'});
    await p.evaluate(()=>{const a=Folio.app;a.setting('motion',true);a.setting('muted',true);a.setting('quality','high');});
    const baseline=await saves();
    await p.click('[data-act=exhibition]');
    for(const i of [0,1]){
      if(i)await click('bout1');
      await p.evaluate(()=>Folio.app.theatre.seek(0));
      assert.equal(await replay(),expected[i]);
      const result=await p.evaluate(coverage);
      assert.equal(result.clipped,0,JSON.stringify(result));
      assert.equal(result.details,i?6:0);
      assert(result.fx>0);
      assert.equal(result.blade[0].length,8);
      result.blade.forEach(pair=>pair.forEach((x,j)=>assert(Math.abs(x-result.blade[0][j])<1e-4)));
      await key('h');assert.equal((await state()).clean,false);await key('h');
      await key('m');assert.equal((await state()).mixer,false);await key('m');
      const now=await state();
      await key('.');assert(Math.abs((await state()).clock-now.clock-1/60)<1e-6);
      await key(',');assert(Math.abs((await state()).clock-now.clock)<1e-6);
      // Send a real click at the centre of a visible fighter in a zoomed view.
      const unit=await p.evaluate(()=>{
        const a=Folio.app,t=a.theatre,b=a.board;t.tracking=1;t.seek(.02);
        const r=document.getElementById('field').getBoundingClientRect(),l=b.lens;
        for(const f of b.rendered){
          const cy=f.y-f.lift-f.size*.72;
          if(b.hitFighter(f.x,cy)?.uid!==f.u.uid)continue;
          return {uid:f.u.uid,x:r.left+r.width*(.5+(f.x-l.x)*l.zoom/1600),y:r.top+r.height*(.5+(cy-l.y)*l.zoom/728)};
        }
      });
      await p.mouse.click(unit.x,unit.y);
      assert.equal((await state()).lock,unit.uid);
      await key('ArrowRight');const pinned=await state();
      await key('ArrowLeft');await key('ArrowRight');assert.deepEqual((await state()).lens,pinned.lens);
      await key('c');assert.equal((await state()).lock,undefined);
      await key(']');assert((await state()).lock);await key('c');
      await click('special');
      await p.waitForFunction(()=>Folio.app.theatre.still);
      const end=await state();assert.equal(end.speed,1);assert.equal(end.tracking,i?2:1);
      assert(Math.abs(end.clock-(i?8.17:3.46))<1e-6);
      assert.equal(await replay(),expected[i]);
      console.log(i?'3v3':'9v9',result.checked,'actor samples in frame, matched blade projections, stop',end.clock);
    }
    await p.evaluate(()=>Folio.app.theatre.seek(999));
    await key('Space');assert((await state()).clock<1);
    await key('Escape');
    assert.equal((await state()).lens,null);
    assert.equal(await saves(),baseline);
    assert(await p.evaluate(()=>!Folio.app.game&&!Folio.app.board.tape&&document.activeElement.dataset.act==='exhibition'));
    await p.evaluate(fixture.setup);
    await p.evaluate(()=>{const a=Folio.app;a.act('start');a.pause();});
    const match=await p.evaluate(()=>JSON.stringify(Folio.app.game));
    const start=(await state()).clock;
    await key('v');assert.equal((await state()).stage,true);
    assert(await p.isDisabled('#filmSeek'));
    for(const k of ['r','ArrowRight','.','c','h','m','t'])await key(k);
    assert.equal((await state()).clock,start);
    assert.equal((await state()).mixer,false);
    await key('v');assert.equal((await state()).mixer,true);assert.equal((await state()).active,false);
    assert.equal(await p.evaluate(()=>JSON.stringify(Folio.app.game)),match);
    await p.click('[data-act=watch-live]');
    await click('special');
    assert.equal((await state()).active,false);
    assert.equal((await state()).game,'result');
    await p.evaluate(()=>Folio.app.home());
    const plan=await p.evaluate(fixture.setup);
    await p.evaluate(fixture.finish,plan);
    await p.evaluate(()=>{const a=Folio.app;a.replay();a.seekReview(7.55);});
    await key('v');assert(await p.isEnabled('#filmSeek'));assert.equal(await replay(),expected[1]);
    await click('special');await p.waitForFunction(()=>Folio.app.paused);
    assert(Math.abs((await state()).clock-8.17)<1e-6);
    await key('Escape');assert.equal((await state()).review,true);
    assert.equal((await state()).lens,null);
    await p.close();
    const q=await browser.newPage({offline:true,viewport:{width:844,height:390},reducedMotion:'reduce',hasTouch:true});
    watch(q);
    await q.addInitScript(()=>localStorage.setItem('bushufu.shuihu.v1.profile',JSON.stringify({settings:{quality:'lite',muted:true}})));
    await q.goto(url+'#show-3');await q.waitForSelector('#theatre',{state:'visible'});
    assert.equal((await q.evaluate(sample)).tracking,0);
    assert.equal((await q.evaluate(sample)).paused,true);
    await q.evaluate(()=>Folio.app.theatre.seek(7.55));
    assert(await q.evaluate(()=>!Folio.app.board.radiance.count&&!Folio.app.board.active3D()));
    for(const [width,height] of [[1024,768],[844,390],[640,360]]){
      await q.setViewportSize({width,height});
      await q.waitForFunction(()=>Math.abs(Folio.app.scale-Math.min(innerWidth/1600,innerHeight/900))<1e-5);
      assert.deepEqual(await q.evaluate(()=>{
        const bad=[];
        for(const b of document.querySelectorAll('#theatre button,#filmSeek')){
          const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
          if(!b.contains(document.elementFromPoint(x,y))||r.height<23.95||r.left<0||r.right>innerWidth+.5)bad.push(b.dataset.film||b.id);
        }
        return bad;
      }),[]);
    }
    await q.tap('[data-film=back]');await q.tap('[data-act=exhibition]');assert.equal((await q.evaluate(sample)).demo,true);
    await q.tap('[data-film=back]');
    assert.deepEqual(errors,[]);
    console.log('Live, review, deep link, no-save exhibition, audio isolation, touch and reduced motion passed.');
  }catch(e){console.error(errors);throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
