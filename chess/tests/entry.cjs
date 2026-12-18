/* Check the original lobby hand-off and that both saves survive a round trip. */
'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const out=path.resolve(__dirname,'../../.build/chess/preview');
fs.mkdirSync(out,{recursive:true});
const root=path.resolve(process.argv[2]||path.join(__dirname,'../..'));
const url=pathToFileURL(path.join(root,'index.html')).href;
const tag=process.argv[3]||'entry';
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  const p=await browser.newPage({viewport:{width:1366,height:768}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8000);
  const snap=name=>p.screenshot({path:path.join(out,tag+'-'+name+'.png')});
  try{
    await p.goto(url);await p.waitForTimeout(660);
    if(await p.locator('#protagonist-dialog').isVisible()){
      await p.click('#protagonist-female');await p.click('#protagonist-confirm');
    }
    await p.waitForSelector('.shuihu-entry');
    for(const width of [1366,768,450]){
      await p.setViewportSize({width,height:width===1366?768:800});
      const occupied=await p.locator('.shuihu-entry').evaluate(el=>{
        const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
        return r.left<0||r.right>innerWidth||!el.contains(document.elementFromPoint(x,y));
      });
      assert(!occupied,'inaccessible link '+width);
    }
    await p.setViewportSize({width:1366,height:768});
    await snap('old');await p.click('.shuihu-entry');
    await p.waitForSelector('#splash',{state:'hidden'});await snap('new');
    await p.click('[data-act="solo"]');await p.click('[data-act="go"]');
    const seed=await p.evaluate(()=>Folio.app.game.seed);
    await p.click('#mast [data-act="home"]');await p.click('.fold-return');await p.waitForURL(url);
    assert(!await p.locator('#protagonist-dialog').isVisible());
    await p.click('.shuihu-entry');await p.waitForSelector('#splash',{state:'hidden'});
    assert.equal(await p.evaluate(()=>Folio.app.slots.solo.seed),seed);
    assert.deepEqual(errors,[]);console.log('Original lobby and save round trip OK');
  }catch(e){console.error(errors);await snap('problem');throw e}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
