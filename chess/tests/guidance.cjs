/* node chess/tests/guidance.cjs [path/to/index.html] [--3d]
 * Real clicks / taps in fresh, offline contexts. Save and restore go through
 * the normal page. Extra hand checks run only on an in-memory copy. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(require.resolve('playwright',{paths:[__dirname,
  path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')]}));
const input=process.argv.slice(2).find(s=>!s.startsWith('--'))||path.join(__dirname,'../index.html');
const real=process.argv.includes('--3d');
const out=path.resolve(__dirname,'../../.build/chess/next-first',real?'3d':'lite');
fs.mkdirSync(out,{recursive:true});
const url=pathToFileURL(path.resolve(input)).href;

async function play(browser,width,height,touch){
  const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,
    offline:true,serviceWorkers:'block',reducedMotion:'reduce'});
  const errors=[];
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.stack));
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
  const act=(id,n)=>'button[data-act="'+id+'"]'+(n==null?'':'[data-n="'+n+'"]');
  const press=selector=>page.locator(selector+':visible').first()[touch?'tap':'click']();
  const click=(id,n)=>press(act(id,n));
  const ready=()=>page.waitForSelector('#splash',{state:'hidden'});
  const snap=async name=>{
    if(!touch)await page.mouse.move(0,0);
    if(name==='ready')await page.waitForFunction(()=>Folio.app.board.stand.every(f=>!f.transition));
    await page.evaluate(()=>Promise.all([...document.images].map(im=>im.decode().catch(()=>{}))));
    await page.screenshot({path:path.join(out,width+'-'+name+'.png')});
  };
  const game=()=>page.evaluate(()=>JSON.stringify(Folio.app.game));
  const hit=async selector=>{
    const b=await page.locator(selector).boundingBox();
    assert(b,selector);
    const [x,y]=[b.x+b.width/2,b.y+b.height/2];
    if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
  };
  const check=async (expected,text,marked)=>{
    const s=await page.evaluate(()=>{
      const h=document.querySelector('#hint'),pick=sel=>document.querySelector(sel);
      const r=el=>el.getBoundingClientRect(),a=Folio.app;
      const bad=[...document.querySelectorAll('.guide-focus,#hint button')].filter(el=>{
        const b=r(el);
        return !el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))||el.disabled;
      }).map(el=>el.outerHTML.slice(0,100));
      const note=h.querySelector('span');
      return {cue:h.dataset.cue,text:h.innerText,focus:[...document.querySelectorAll('.guide-focus')].map(
        el=>el.dataset.act+(el.dataset.n??'')),bad,
        size:note&&parseFloat(getComputedStyle(note).fontSize)*a.scale,
        width:note&&r(note).width,lines:note&&Math.round(r(note).height/(parseFloat(getComputedStyle(note).lineHeight)*a.scale)),
        overlap:r(h).right>r(pick('#ribbon')).left||r(h).bottom>r(pick('#traits')).top,
        keys:h.innerText+' '+pick('.under-btn').innerText};
    });
    assert.equal(s.cue,expected,JSON.stringify(s));
    assert.deepEqual(s.focus,marked);assert.deepEqual(s.bad,[]);
    assert.match(s.text,text);assert(!s.overlap,JSON.stringify(s));
    assert(s.size>=10&&s.lines===1,JSON.stringify(s));
    if(touch)assert.doesNotMatch(s.keys,/右键|按空格|按 Q|键盘/);
  };
  const name=()=>page.locator('#guideName').innerText();
  try{
    await page.goto(url);await ready();
    if(!real){
      await click('settings');await press('[data-k=quality][data-v=lite]');await click('dismiss');
    }
    await click('story');await press('[data-act=difficulty][data-k=easy]');await click('go');
    await click('read-skip');await page.waitForFunction(()=>Folio.app.board.rendered.length>0);
    assert.equal(await page.evaluate(()=>!!Folio.app.board.active3D()),real,'Unexpected rendering mode');
    await check('buy',/鲁智深/,['buy0','buy1']);await snap('shop');
    const initial=await game();
    await click('hideHints');
    assert.equal(await page.locator('.guide-focus,#hint:visible').count(),0);
    await click('settings');await press('[data-k=guidance]');await click('dismiss');
    assert.equal(await game(),initial);
    if(!touch){
      // Stale suggestions can arise after selling a starter, a shop reroll,
      // a full bench or not having enough gold for the entire upgrade.
      const checks=await page.evaluate(()=>{
        const C=Folio,copy=structuredClone(C.app.game),p=copy.players[0],before=JSON.stringify(copy);
        const a={game:copy,p,settings:{guidance:true},canPlan:true,selected:-1,bagIndex:-1};
        const show=()=>C.Guidance.next(a);
        const noBuy=()=>show()?.action!=='buy';
        const q=[show().indices.join(',')==='0,1',before===JSON.stringify(copy)];
        p.gold=1;q.push(noBuy());p.gold=10;
        p.bench.fill(p.board[25]);q.push(noBuy());
        p.bench[0]=p.board[3];q.push(show().action==='buy');
        p.bench.fill(null);p.shop=['arrow',null,'arrow',null,null];
        q.push(show().indices.join(',')==='0,2');p.shop.fill(null);q.push(noBuy());
        p.bag=['firepen'];p.board[23]=null;q.push(show().slot!==23);
        p.board.forEach(u=>{if(u)u.items=['twin','twin','twin'];});
        q.push(show().slot==null);a.canPlan=false;
        q.push(!show());copy.net={waiting:true,note:'等待确认'};q.push(show().text==='等待确认'&&!show().action);
        return q;
      });
      assert(checks.every(Boolean),JSON.stringify(checks));
    }
    // Deliberately start with the bag, then rewind to try the other order.
    await click('item',1);await check('item',/朱砂墨/,['item0']);
    await click('item',0);await check('item',/杨志/,['item0']);
    await click('undo');assert.equal(await game(),initial);
    await click('buy',1);await check('buy',/2 \/ 3/,['buy0']);
    const mid=await game();
    await page.reload();await ready();await click('story');
    assert.equal(await game(),mid);await check('buy',/鲁智深/,['buy0']);
    await click('buy',0);await check('item',/朱砂墨/,['item0']);
    assert.equal(JSON.parse(await game()).players[0].board[3].star,2);
    await snap('craft');
    // Component first on the hero still supports crafting on the wearer.
    await click('item',0);await hit(act('slot',23));
    await check('item',/翠羽笔/,['item0']);
    await click('item',0);await check('wear',/合成并装备/,[]);
    await hit('#guideName');await check('start',/开始战斗/,['start']);
    await click('undo');await click('undo');
    await click('item',0);await check('item',/翠羽笔/,['item1']);await snap('second');
    await click('item',1);await check('item',/火鸦翎.*杨志/,['item0']);
    assert.equal(await name(),'杨志');
    await click('item',0);await check('wear',/杨志/,[]);await snap('equip');
    await hit('#guideName');await check('start',/开始战斗/,['start']);
    assert.deepEqual(JSON.parse(await game()).players[0].board[23].items,['firepen']);
    await click('undo');await check('item',/杨志/,['item0']);
    if(!touch){
      await page.locator(act('item',0)).hover();await page.mouse.down();
      await page.mouse.move(width*.29,height*.61,{steps:4});
      assert(await page.locator('#guideName').isVisible(),'target hidden during equipment drag');
      await page.keyboard.press('Escape');await page.mouse.up();
    }
    // When the name would cover a nearby piece, give the target cell instead.
    await hit(act('slot',23));await hit(act('slot',4));
    await page.waitForFunction(()=>Folio.app.board.stand.every(f=>!f.transition));
    await click('item',0);await check('wear',/第1排第5格的杨志/,[]);
    assert.equal(await page.locator('#guideName').count(),0);
    await snap('packed');await hit(act('slot',4));
    assert.deepEqual(JSON.parse(await game()).players[0].board[4].items,['firepen']);
    await click('undo');await click('undo');
    await page.waitForFunction(()=>Folio.app.board.stand.every(f=>!f.transition));
    // Move the target to the other side. The name must track the hero.
    await hit(act('slot',23));await check('',touch?/长按/:/右键/,[]);
    await hit(act('slot',25));await page.waitForTimeout(430);
    await click('item',0);await hit('#guideName');
    assert.deepEqual(JSON.parse(await game()).players[0].board[25].items,['firepen']);
    await click('xp');await click('buy',3);await check('deploy',/自动补位/,['deploy']);
    await click('deploy');await check('start',/开始战斗/,['start']);await snap('ready');
    await click('start');assert.equal(await page.locator('#guideName,.guide-focus,#hint:visible').count(),0);
    await click('skip');await click('next');
    for(let k=0;k<4&&await page.locator(act('read-skip')).isVisible();k++)await click('read-skip');
    await click('pick',0);await check('',/同名好汉/,[]);
    assert.deepEqual(errors,[]);
    console.log(width+'×'+height,touch?'tap':'mouse',real?'3D enabled':'2D','OK');
  }catch(error){
    console.error(width,errors);await snap('failure');throw error;
  }finally{await page.close();}
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-background-networking']});
  try{for(const [w,h,t] of [[1600,900,false],[844,390,true],[640,360,true]])await play(browser,w,h,t);}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
