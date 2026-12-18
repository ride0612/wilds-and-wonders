'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
// Verify local links between the three media assets with networking disabled.
const src=pathToFileURL(path.resolve(process.argv[2]||'release/Shuihu-Compare.html')).href;
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const p=await browser.newPage({offline:true,reducedMotion:'reduce',viewport:{width:1366,height:768}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('requestfailed',r=>{if(!r.failure()?.errorText?.includes('ABORTED'))errors.push(r.url().slice(0,100)+' '+r.failure()?.errorText)});
    p.setDefaultTimeout(20000);
    const open=async()=>{await p.goto(src+'#album');await p.waitForSelector('canvas[data-still="wolf-snow"]');};
    for(const [id,key,number] of [['wolf','snow',4],['moon','night',3],['ash','fire',5]]){
      await open();
      await p.locator('#pick').selectOption(id);
      await p.click('#palette button:nth-child('+number+')');
      await p.waitForSelector('canvas[data-still="'+id+'-'+key+'"]');
      await p.click('#game');
      await p.waitForSelector('[data-act="model-scene"][data-k="'+key+'"][aria-pressed="true"]');
      await p.click('[data-act="model-motion"][data-k="cast"]');
      await p.waitForFunction(key=>Folio.app.pages.gallery.study?.mat.terrain.name===key,key);
      const status=await p.evaluate(()=>{const a=Folio.app,g=a.pages.gallery;
        return [g.currentId,g.study.weather,g.mode,!!a.game,g.rig.root.children[0].geometry.userData.carved];
      });
      assert.deepEqual(status,[id,key,'cast',false,true]);
      console.log(id,key,'linked to a live, playable model');
    }
    for(const [i,num] of [[1,3],[2,9]]){
      await open();await p.click('#change');
      await p.click('#clips button:nth-child('+i+')');
      await p.waitForSelector('#game[href*="show-'+num+'"]');
      await p.click('#game');
      await p.waitForSelector('#theatre',{state:'visible'});
      const state=await p.evaluate(()=>[Folio.app.theatre.which,Folio.app.theatre.paused,location.hash]);
      console.log({num,state});
      assert.deepEqual(state,[num===3?1:0,true,'#show-'+num]);
    }
    await open();await p.click('nav a[href$=".mp4"]');await p.waitForSelector('video');
    await p.waitForFunction(()=>document.querySelector('video').duration>30);
    const meta=await p.evaluate(async()=>{
      const v=document.querySelector('video');
      v.muted=true;await v.play();
      const hits=[];
      for(const t of [3.05,19.67,22.77,34.6]){
        await new Promise(done=>{v.addEventListener('seeked',done,{once:true});v.currentTime=t;});
        const frame=await new Promise(done=>v.requestVideoFrameCallback((_,f)=>done(f.mediaTime)));hits.push(frame);
      }
      v.pause();return [v.videoWidth,v.videoHeight,v.duration,v.getVideoPlaybackQuality().totalVideoFrames,hits];
    });
    console.log(meta,errors);assert.equal(meta[0],1920);assert.equal(meta[1],1080);assert(Math.abs(meta[2]-34.82)<.03);
    assert(meta[3]>=4);assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
