'use strict';
const fixture=require('./three-v-three.cjs');
// Browser regression for report attribution and short, local-only replays.
// node chess/tests/strike.cjs [path/to/index.html] [--3d]
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const args=process.argv.slice(2),model=args.includes('--3d');
const file=path.resolve(args.find(x=>!x.startsWith('--'))||path.join(__dirname,'../index.html'));
const out=path.resolve(__dirname,'../../.build/chess/strike',model?'models':'sprites');
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  const page=await browser.newPage({viewport:{width:1600,height:900},offline:true,reducedMotion:'reduce',hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('requestfailed',r=>errors.push(r.url().slice(0,100)));
  page.setDefaultTimeout(15000);
  const shot=async name=>{
    await page.mouse.move(1,1);
    await page.evaluate(()=>Promise.all([...document.images].map(el=>el.decode())));
    await page.screenshot({path:path.join(out,name+'.png')});
  };
  const click=k=>page.locator('[data-act="'+k+'"]:visible').first().click();
  const key=k=>page.keyboard.press(k);
  const state=()=>page.evaluate(()=>{
    const a=Folio.app;
    return [JSON.stringify(a.game),JSON.stringify(localStorage)];
  });
  const visible=async()=>assert.deepEqual(await page.evaluate(async()=>{
    // A viewport change is acknowledged before Chrome dispatches resize.
    // Wait for projection, layout and hit testing to share the new scale.
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    if(Math.abs(Folio.app.scale-Math.min(innerWidth/1600,innerHeight/900))>1e-5)return ['stale projection'];
    const bad=[];
    for(const b of document.querySelectorAll('#page button')){
      if(!b.getClientRects().length||b.disabled)continue;
      const {x,y,width,height}=b.getBoundingClientRect();
      if(!b.contains(document.elementFromPoint(x+width*.5,y+height*.5)))bad.push(b.dataset.act);
    }
    const p=document.querySelector('#page .page-body');
    if(p.scrollHeight>p.clientHeight+1||p.scrollWidth>p.clientWidth+1)bad.push('overflow');
    return bad;
  }),[]);
  try{
    await page.goto(pathToFileURL(file).href);await page.waitForSelector('#splash[hidden]',{state:'attached'});
    await page.evaluate(model=>{
      const a=Folio.app;a.setting('muted',true);a.setting('quality',model?'high':'lite');a.setting('speed',3);
      // Fixtures never touch the save slots, even in this temporary profile.
      a.save=()=>{};
    },model);
    for(const seed of [2,7]){
      await page.evaluate(seed=>{
        const C=Folio,g=C.newGame({seed});
        C.act(g,'start');C.act(g,'finish');C.app.enter(g);
      },seed);
      const rows=page.locator('.duels>div');
      assert.equal(await rows.count(),8);assert.match(await rows.first().textContent(),/我/);
      await visible();if(seed===2)await shot('meeting');
    }
    const checkpoint=await page.evaluate(fixture.setup);
    const data=await page.evaluate(fixture.finish,checkpoint);
    const digest=crypto.createHash('sha256').update(JSON.stringify(data.replay)).digest('hex');
    assert.equal(digest,'ede6cfee4540bb43bc8cae6f29ec616418bb28311c70e68405fbaccc18d9f6e7');
    assert.equal(data.models,model);
    // Distinguish simultaneous eliminations by event order, including a
    // projectile which reaches its target after the shooter has fallen.
    const edge=await page.evaluate(()=>{
      const C=Folio,r=C.app.game.replay;
      const moments=events=>C.BattleStrip.defeats(new C.Tape({...r,events}));
      const damage=(source,uid,amount,kind)=>({type:'damage',t:1,source,uid,amount,kind,blocked:2});
      const death=uid=>({type:'death',t:1,uid});
      return [moments([]).length,moments([
        damage('B8','A24',31,'skill'),damage('A24','B8',42,'attack'),
        death('A24'),death('B8')
      ]).map(m=>[m.index,m.to,m.from,m.amount,m.blocked,m.via])];
    });
    assert.deepEqual(edge,[0,[[0,'A24','B8',31,2,'雪花双戒'],[1,'B8','A24',42,2,'普攻']]]);
    const card=page.locator('#strikeCard'),report=await state();
    const first=await card.innerText();
    for(const token of ['首次击败','敌方','武松','雪花双戒','267','我方','燕青','7.55'])assert(first.includes(token),token);
    assert(!first.includes('536'));
    await visible();await shot('report');
    await card.locator('[data-dir="1"]').click();assert.notEqual(await card.innerText(),first);
    await card.locator('[data-dir="-1"]').click();assert.equal(await card.innerText(),first);
    await click('report-side');await page.click('[data-act="report-stat"][data-k="taken"]');
    await click('strike-watch');
    assert.equal(await page.locator('#speedValue').innerText(),'0.5×');
    await page.waitForFunction(()=>Folio.app.paused);
    const snap=()=>page.evaluate(()=>{
      const a=Folio.app;
      return [a.board.tape.time,a.paused,a.settings.speed,a.board.strike?.to||null,a.slow?.rate||null];
    });
    assert.deepEqual(await snap(),[7.55+.62,true,3,'A24',null]);
    assert.match(await page.locator('#moment').innerText(),/武松 击败 燕青/);
    await shot('end-of-clip');
    await page.locator('#reelList button').first().click();
    assert.deepEqual(await snap(),[7.55,true,3,'A24',null]);
    await shot('impact');
    await page.locator('#slowReview').click();await key('p');
    assert((await snap())[1]);await key('ArrowLeft');assert.deepEqual((await snap()).slice(1),[true,3,null,null]);
    await key('s');assert.deepEqual(await state(),report);
    assert.deepEqual(await page.evaluate(()=>[Folio.app.pages.current.side,Folio.app.pages.current.stat]),[1,'taken']);
    await page.setViewportSize({width:844,height:390});await visible();await shot('small');
    await card.locator('[data-dir="1"]').tap();
    const selected=await card.innerText();
    await card.locator('.strike-watch').tap();await key('s');
    assert.equal(await card.innerText(),selected);assert.deepEqual(await state(),report);
    await page.setViewportSize({width:640,height:360});await visible();
    await click('replay');await page.click('#slowReview');await key('t');
    assert.equal((await snap())[4],null);await key('s');assert.deepEqual(await state(),report);
    assert.deepEqual(errors,[]);
    console.log('OK • 8 visible duels, 3v3, isolated slow review, mouse/keyboard/touch, no save or speed changes',digest);
  }catch(e){console.error(errors);await shot('failed');throw e;}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
