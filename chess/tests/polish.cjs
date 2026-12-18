/* Browser regressions for local planning, live stats, time scrubbing and persistence.
 * Optional first argument: packaged single HTML or Windows game/index.html. */
'use strict';
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const src=path.resolve(process.argv[2]||path.join(__dirname,'../index.html'));
const out=path.resolve(__dirname,'../../.build/chess/polish',process.argv[3]||'source');
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  const context=await browser.newContext({offline:true,hasTouch:true,viewport:{width:1440,height:810},reducedMotion:'reduce'});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.stack));
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
  page.setDefaultTimeout(8500);
  const btn=(k,i)=>page.locator('button[data-act="'+k+'"]'+(i==null?'':'[data-n="'+i+'"]')+':visible').first();
  const click=(k,i)=>btn(k,i).click();
  const key=k=>page.keyboard.press(k);
  const shot=async name=>{
    await page.evaluate(()=>Promise.all([...document.images].map(x=>x.decode().catch(()=>{}))));
    await page.screenshot({path:path.join(out,name+'.jpg'),quality:92});
  };
  const game=()=>page.evaluate(()=>JSON.stringify(Folio.app.game));
  const model=n=>page.evaluate(n=>{
    const a=Folio.app,r=document.querySelector('#stage').getBoundingClientRect(),q=Folio.space.point(n);
    return {x:r.left+q.x*a.scale,y:r.top+(q.y-35)*a.scale};
  },n);
  const point=async n=>{const {x,y}=await model(n);await page.mouse.move(x,y);};
  const hover=async (re,where)=>{
    const t=page.locator('#info');
    assert(await t.isVisible(),'missing tip '+where);
    assert.match(await t.innerText(),re,where);
    const r=await t.boundingBox(),size=page.viewportSize();
    assert(r.x>=0&&r.y>=0&&r.x+r.width<=size.width+1&&r.y+r.height<=size.height+1);
  };
  const canReach=async selector=>{
    const hidden=await page.locator(selector).evaluateAll(els=>els.filter(el=>{
      if(!el.getClientRects().length||el.disabled)return false;
      const r=el.getBoundingClientRect();
      return !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }).map(el=>el.outerHTML.slice(0,100)));
    assert.deepEqual(hidden,[],'controls blocked by overlap');
  };
  const checkReview=async()=>{
    const state=await page.evaluate(()=>{
      const a=Folio.app,t=a.board.tape;
      const ref=new Folio.Tape(a.game.replay).seek(t.time);
      const stats=tape=>tape.list.map(u=>[u.hp,u.mana,u.shield,u.stats]);
      return {same:JSON.stringify(stats(t))===JSON.stringify(stats(ref)),paused:a.paused,
        time:t.time,total:t.total,position:Number(document.getElementById('replaySeek').value),
        alive:[...document.querySelectorAll('.squad-icons button:not(.down)')].map(b=>Number(b.dataset.n)).sort((a,b)=>a-b),
        actual:t.list.map((u,i)=>u.hp>0?i:-1).filter(i=>i>=0)};
    });
    assert.deepEqual(state.alive,state.actual);assert(state.paused&&state.same);
    assert(Math.abs(state.time-state.position)<.011);return state;
  };
  try{
    await page.goto(pathToFileURL(src).href);
    const ready=async()=>{await page.waitForSelector('#splash',{state:'hidden'});await btn('solo').waitFor();};
    await ready();
    await click('settings');
    await page.click('[data-k=largeText]');
    await page.click('.settings-list [data-act="dismiss"]');
    await click('story');await click('go');
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.largeText),'on');
    await click('read-skip');
    await page.waitForTimeout(400);
    const first=await game();assert(await btn('undo').isDisabled());
    await btn('buy',3).hover();await hover(/上阵后[\s\S]*二龙[\s\S]*2 → 3[\s\S]*利息/,'shop');
    await shot('shop');await page.locator('.purse').hover();await hover(/平局.*失利/,'income');
    await key('1');await key('2');const merged=await game();
    assert.equal(JSON.parse(merged).players[0].board[3].star,2);
    await key('z');await click('undo');assert.equal(await game(),first);
    await key('1');await key('2');assert.equal(await game(),merged);
    await click('item',0);await point(23);await hover(/杨志.*装备[\s\S]*攻击/,'equip');
    await page.mouse.click(...Object.values(await model(23)));
    await btn('item',0).hover();await page.mouse.down();await point(23);
    await hover(/合成并装备[\s\S]*火鸦翎/,'combine on wearer');
    await shot('wear');await page.mouse.up();
    assert.deepEqual(JSON.parse(await game()).players[0].board[23].items,['firepen']);
    await point(23);await key('e');await key('z');await key('z');await key('z');
    assert.equal(await game(),merged);
    await key('4');await page.waitForTimeout(360);
    await point(28);await page.mouse.down();await point(25);
    await hover(/孙二娘[\s\S]*公孙胜[\s\S]*二龙[\s\S]*2 → 3/,'unit swap');
    await shot('swap');await key('Escape');await page.mouse.up();
    assert(await page.locator('#info').isHidden());await key('z');assert.equal(await game(),merged);
    await key('l');await key('d');const rolled=await game();
    assert(await btn('undo').isDisabled());await key('z');assert.equal(await game(),rolled);
    await key('f');const trained=await game();await page.reload();await ready();await click('story');
    assert.equal(await game(),trained);assert(await btn('undo').isDisabled());
    await click('start');await key('p');await page.waitForTimeout(380);
    const locked=await game();
    await canReach('.squad-icons button,.playback button,#reserve button');
    await click('fighter',0);assert(await page.locator('.unit-page').isVisible());await key('Escape');
    await click('battle-shop');assert(await page.locator('.shop-wrap').isVisible());
    assert(await btn('roll').isDisabled());await key('z');await click('battle-shop');assert.equal(await game(),locked);
    await shot('combat');
    await key('s');const report=await game();
    await click('report-side');await page.click('[data-act="report-stat"][data-k="taken"]');
    await click('replay');await key('p');
    assert.equal(await page.locator('#bag .item-list').count(),0);
    assert.match(await page.locator('.capacity').innerText(),/参战/);
    const mark=btn('review-mark');
    const time=Number(await mark.getAttribute('data-n'));
    await mark.click();assert.equal((await checkReview()).time,time);
    const track=page.locator('#replaySeek');
    const seek=async f=>{
      const r=await track.boundingBox();
      await page.mouse.click(r.x+Math.max(1,Math.min(r.width-1,r.width*f)),r.y+r.height/2);
      return checkReview();
    };
    let s=await seek(.81);assert(s.time>s.total*.8);
    await key('ArrowLeft');let back=await checkReview();assert(Math.abs(s.time-1-back.time)<.001);
    await click('review-step',1);assert(Math.abs((await checkReview()).time-s.time)<.001);
    await key('Space');
    await page.waitForFunction(t=>!Folio.app.paused&&Folio.app.board.tape.time>t,s.time);
    await key('p');
    assert((await checkReview()).time>s.time);
    await seek(.54);await page.mouse.move(2,2);await shot('replay');
    for(const size of [{width:844,height:390},{width:640,height:360}]){
      await page.setViewportSize(size);
      await canReach('#market button,#replaySeek');
      const r=await track.boundingBox();
      await page.touchscreen.tap(r.x+r.width*.28,r.y+r.height/2);
      s=await checkReview();assert(Math.abs(s.time/s.total-.28)<.05);
      await shot('review-'+size.width);
    }
    await seek(0);await key('ArrowLeft');assert.equal((await checkReview()).time,0);
    await seek(1);await key('ArrowRight');s=await checkReview();assert.equal(s.time,s.total);
    await key('s');assert.equal(await game(),report);
    assert.deepEqual(await page.evaluate(()=>[Folio.app.pages.current.side,Folio.app.pages.current.stat]),[1,'taken']);
    await click('replay');await key('s');assert.equal(await game(),report);
    await click('next');assert.equal(JSON.parse(await game()).phase,'story');
    assert.deepEqual(errors,[]);
    console.log('OK • planning, full undo, item and bond preview, save/reload, live panel, pointer, touch and keyboard review:',path.basename(src));
  }catch(e){console.error(errors);await shot('failed');throw e;}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
