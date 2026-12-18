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
    await p.waitForSelector('canvas[data-still="wolf-snow"]');
    await p.click('#change');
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
    await p.click('#change');
    const still=key=>p.waitForFunction(key=>document.querySelector('canvas').dataset.still===key,key);
    await still('wolf-snow');
    assert.equal(await p.locator('#pick option').count(),24);
    await shot('portrait-1600');
    const pair=name=>p.locator('#viewer').screenshot({path:path.join(out,name+'.png')});
    await pair('wolf-snow');
    await p.locator('#pick').selectOption('moon');
    await still('moon-snow');
    await p.click('#palette button:nth-child(3)');await still('moon-night');
    await pair('moon-night');
    await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowLeft');await still('moon-night');
    await p.keyboard.press('5');await still('moon-fire');
    assert.equal(await p.locator('#game').getAttribute('href'),'Shuihu-Offline.html#model-moon-fire');
    await p.click('#split');await p.click('#lang');await shot('portrait-ja');
    const change=async value=>p.evaluate(v=>{
      const input=document.getElementById('sweep');input.value=v;input.dispatchEvent(new Event('input'));
      const c=document.querySelector('canvas'),g=c.getContext('2d');
      return Array.from(g.getImageData(320,250,320,360).data).reduce((a,b)=>a+b,0);
    },value);
    assert.notEqual(await change(0),await change(1000));
    await change(415);
    for(const [width,height] of [[844,390],[390,844],[1366,768],[320,720],[700,380]]){
      await p.setViewportSize({width,height});
      await shot('portraits-'+width);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow at '+width);
    }
    await p.click('#lang');await p.click('#together');
    const count=await p.evaluate(async()=>{
      const c=document.querySelector('canvas'),g=c.getContext('2d');
      const labels=new Set();
      for(let h=0;h<entries.length;h++)for(let w=0;w<plates.length;w++){
        await choose(h,w);
        if(!portrait||!portrait.every(im=>im.naturalWidth===960&&im.naturalHeight===864))throw Error('Missing pair '+h+' '+w);
        if(c.dataset.still!==entries[h].id+'-'+plates[w])throw Error('Mismatched controls');
        labels.add(c.dataset.still);
        const x=g.getImageData(280,210,400,430).data,y=g.getImageData(1240,210,400,430).data;
        let different=0;
        for(let i=0;i<x.length;i+=16)if(Math.abs(x[i]-y[i])+Math.abs(x[i+1]-y[i+1])+Math.abs(x[i+2]-y[i+2])>24)different++;
        if(different<500)throw Error('Empty image '+c.dataset.still);
      }
      return labels.size;
    });
    assert.equal(count,120);
    await p.click('#forward');await still('halo-fire');
    await p.click('#back');await still('swift-fire');
    await p.click('#change');await p.click('#impact');await check('7.55');
    const deep=await browser.newPage({offline:true});
    await deep.goto(pathToFileURL(source).href+'#wolf-night');
    await deep.waitForSelector('canvas[data-still="wolf-night"]');
    assert(await deep.evaluate(()=>document.querySelector('video').paused));
    await deep.click('#change');await deep.click('#impact');
    await deep.waitForFunction(()=>document.querySelector('#time').textContent==='7.55 s');
    await deep.close();
    assert.deepEqual(errors,[]);console.log('4 paired clips, 8 frame steps, freeze, wipe, range, single loop, Japanese, 120 portrait pairs and narrow viewports passed');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
