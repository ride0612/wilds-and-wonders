// Open the portable A/B review in a fresh offline Chrome profile.
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs');
const source=path.resolve(process.argv[2]||'release/Shuihu-Compare.html');
const out=path.resolve(__dirname,'../../.build/chess/compare-page');
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const p=await browser.newPage({offline:true,reducedMotion:'reduce',viewport:{width:1366,height:768}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('requestfailed',r=>errors.push(r.url().slice(0,100)));
    p.setDefaultTimeout(12000);
    const seeked=()=>p.waitForFunction(()=>!document.querySelector('video').seeking&&document.querySelector('video').readyState>=2);
    const check=async(label)=>{
      await p.waitForFunction(label=>document.querySelector('#time').textContent===label+' s',label);
      await seeked();
      assert(await p.evaluate(()=>document.querySelector('video').paused));
    };
    const shot=name=>p.screenshot({path:path.join(out,name+'.jpg'),quality:94,fullPage:true});
    await p.goto(pathToFileURL(source).href);
    await p.waitForSelector('#notice',{state:'hidden'});
    assert.deepEqual(await p.evaluate(()=>{
      const v=document.querySelector('video');return [v.videoWidth,v.videoHeight,v.duration,v.playbackRate];
    }),[1920,864,9.6,.5]);
    await check('6.15');
    for(const [i,t] of ['7.55','2.40','24.75','0.55'].entries()){
      if(i)await p.click('#clips button:nth-child('+(i+1)+')');
      await p.click('#impact');await check(t);
      if(i===0)await shot('side-by-side');
      await p.keyboard.press('ArrowRight');
      await check((Number(t)+1/60).toFixed(2));
      await p.keyboard.press('ArrowLeft');await check(t);
    }
    await p.click('#split');await p.click('#lang');
    assert.equal(await p.locator('#screen').getAttribute('width'),'960');
    await p.evaluate(()=>{const input=document.getElementById('sweep');input.value=386;input.dispatchEvent(new Event('input'));});
    assert.equal(await p.locator('#wipe-mark').evaluate(e=>e.style.left),'38.6%');
    await p.keyboard.press('1');await p.click('#impact');await check('7.55');
    await shot('compare-ja');
    await p.click('#lang');await p.click('#loop');await p.click('#speed');
    await p.evaluate(()=>document.querySelector('video').currentTime=2.29);await seeked();
    await p.click('#play');
    await p.waitForFunction(()=>{const v=document.querySelector('video');return !v.paused&&v.currentTime<1;});
    await p.click('#play');
    for(const [width,height] of [[844,390],[390,844],[1600,900]]){
      await p.setViewportSize({width,height});
      await p.click('#impact');await check('7.55');
      await shot('wipe-'+width);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    }
    await p.click('#together');assert.equal(await p.locator('#screen').getAttribute('width'),'1920');
    assert.deepEqual(errors,[]);console.log('4 paired clips, 8 frame steps, freeze, wipe, range, single loop, Japanese and 3 viewport widths passed');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
