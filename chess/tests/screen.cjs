/* Visual and interaction review of an actual build. Requires local Playwright + Chrome. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const base=path.resolve(__dirname,'..'),file=path.resolve(process.argv[2]||path.join(base,'index.html'));
const dst=path.resolve(__dirname,'../../.build/chess/preview');
fs.mkdirSync(dst,{recursive:true});
const lite=process.argv.includes('--lite'),w=Number(process.env.BOARD_SCREEN||1600);
async function launch(){
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  const page=await browser.newPage({viewport:{width:w,height:Math.round(w*9/16)}});
  page.setDefaultTimeout(7000);
  const errors=new Set(),log=m=>{if(!errors.has(m)){console.error(m);errors.add(m)}};
  page.on('pageerror',e=>log(e.stack));
  page.on('console',m=>{if(m.type()==='error')log(m.text().slice(0,400))});
  page.on('requestfailed',r=>log(r.url().slice(0,200)+' '+r.failure().errorText));
  const snap=async(name,delay=250)=>{
    await page.mouse.move(1,1);
    await page.waitForTimeout(delay);
    await page.evaluate(async()=>{await Promise.all([...document.images].map(x=>x.decode().catch(()=>{})))});
    const scroll=await page.evaluate(()=>[...document.querySelectorAll('#page .page-body,#page .hero-book,#page .lead,.offer,.battle-btn,.entry,#market .card-base,.line-panel,.mission-copy,.talker,.tag-row,.tt-tiers,.tt-head')].filter(x=>x.offsetWidth>0&&(x.scrollWidth>x.clientWidth+3||x.scrollHeight>x.clientHeight+3)).map(x=>[x.className,x.scrollWidth-x.clientWidth,x.scrollHeight-x.clientHeight]));
    console.log(name,scroll.length?JSON.stringify(scroll):'');
    await page.screenshot({path:path.join(dst,name+'.png')});
  };
  const sel=(k,attr='')=>page.locator(`[data-act="${k}"]${attr}:visible`).first();
  const click=(k,attr='')=>sel(k,attr).click();
  const esc=()=>page.keyboard.press('Escape');
  try{
    if(lite)await page.addInitScript(()=>localStorage.setItem('bushufu.shuihu.v1.profile',JSON.stringify({settings:{quality:'lite',motion:false}})));
    await page.goto(pathToFileURL(file).href);
    if(!await page.evaluate(()=>!!window.Folio?.app))throw Error(await page.locator('#splash').innerText());
    await page.waitForSelector('#splash',{state:'hidden'});
    await snap('title',720);
    await click('story');await snap('new-story');await click('go');await snap('intro',640);
    await click('read-next');await snap('qing');await click('read-next');await snap('lead');
    await click('read-log');await snap('log');await esc();await click('read-skip');await snap('prepare',500);
    await click('buy','[data-n="0"]');await click('buy','[data-n="1"]');
    await click('item','[data-n="0"]');
    const spot=await page.evaluate(()=>Folio.space.point(23));
    await page.mouse.click(spot.x*w/1600,(spot.y-42)*w/1600);
    await snap('bought',400);
    await click('start');await click('pause');await snap('combat');await click('skip');await snap('report');
    await click('replay');await click('skip');await click('next');await click('read-skip');
    await click('read-skip');await snap('aug');await click('reroll');await click('pick');
    await click('home');await snap('saved');
    await click('solo');await snap('new-solo');await click('go');await snap('league',480);
    await click('codex');await snap('codex');
    await click('watch-art','[data-k="turns"]');await snap('turn');
    await click('watch-art','[data-k="model"]');await snap('model');
    await click('cycle','[data-n="1"]');await snap('model-2');
    await esc();
    for(const k of ['traits','recipes','perks']){await click('book-tab','[data-k="'+k+'"]');await snap(k);}
    await esc();
    for(const k of ['guide','settings','rounds','opponent']){await click(k);await snap(k);await esc();}
    await click('home');await click('room');await snap('room');await esc();
    console.log(await page.evaluate(()=>({gl:!!Folio.app.board.active3D(),bag:Folio.app.slots.story.players[0].bag,slots:Object.keys(Folio.app.slots)})));
    assert.equal(errors.size,0);
  }catch(err){await page.screenshot({path:path.join(dst,'stalled.png')}).catch(()=>{});throw err;}
  finally{await browser.close()}
}
launch().catch(e=>{console.error(e);process.exitCode=1});
