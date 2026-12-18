'use strict';
// A developer-only, isolated visual check. Run from the project root with
// node chess/tests/portrait-review.cjs [path-to-offline-html] [--frames].
// A fresh, offline browser context has no access to the player's profile.
const {chromium}=require('playwright');
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto');
const assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const source=path.resolve(process.argv.slice(2).find(x=>!x.startsWith('--'))||path.join(__dirname,'../index.html'));
const out=path.resolve(__dirname,'../../.build/chess/portrait-review'),movie=process.argv.includes('--frames');
const full={width:1600,height:900},pilots=['wolf','moon'];
require('../tools/views.cjs')(pilots);
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const ctx=await browser.newContext({offline:true,viewport:full,reducedMotion:'reduce'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('requestfailed',req=>errors.push(req.url().slice(0,150)));
    page.setDefaultTimeout(18000);
    const settle=()=>page.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.all(Array.from(document.images,i=>i.decode()));
      await new Promise(r=>requestAnimationFrame(r));
    });
    const shot=(name,clip)=>page.screenshot({path:path.join(out,name+'.png'),clip});
    const frame=f=>page.screenshot({type:'jpeg',quality:96,path:path.join(out,'frame-'+String(f).padStart(4,'0')+'.jpg')});
    await page.goto(pathToFileURL(source).href);
    await page.waitForSelector('#splash',{state:'hidden'});
    const checkpoint=await page.evaluate(()=>{
      const C=Folio,a=C.app,g=C.newCampaign({seed:20261218}),p=g.players[0],e=g.pve;
      g.phase='prepare';g.campaign.scene=null;
      p.board.fill(null);e.board.fill(null);p.bench.fill(null);
      p.shop=['wolf','moon','oak','sage','thorn'];p.gold=19;p.level=e.level=6;
      for(const [player,team] of [[p,[['wolf',9],['warden',11],['moon',24]]],[e,[['oak',12],['thorn',8],['sage',22]]]]){
        for(const [id,n] of team)player.board[n]={uid:(player===p?'A':'B')+n,id,star:2,items:[]};
      }
      a.setting('muted',true);a.setting('seconds',0);a.setting('quality','high');
      // A fixture must never be persisted, even in the temporary profile.
      a.save=()=>{};a.enter(g);a.hud.clearTip();
      document.getElementById('toast').replaceChildren();
      return {g,seed:20261218};
    });
    fs.writeFileSync(path.join(out,'checkpoint.json'),JSON.stringify(checkpoint));
    await settle();await page.waitForTimeout(520);
    await shot('plan');
    const card=id=>page.locator('.offer[data-hero="'+id+'"]');
    const scale=106/(await card('wolf').boundingBox()).width;
    await page.setViewportSize({width:Math.round(full.width*scale),height:Math.round(full.height*scale)});
    await settle();
    for(const id of pilots){
      const box=await card(id).boundingBox();
      assert(Math.abs(box.width-106)<.5,'Review at 106 CSS px');
      const label=await card(id).innerText();
      for(const word of id==='wolf'?['林冲','4','风雪','猛将']:['燕青','2','夜渡','神射'])assert(label.includes(word),label);
      await shot(id+'-offer',box);
    }
    await page.setViewportSize(full);
    for(const [i,id] of pilots.entries()){
      await page.evaluate(id=>{
        const a=Folio.app;
        a.pages.open('model',{id});
        const gallery=a.pages.gallery,draw=gallery.frame.bind(gallery);
        if(!gallery.rig)throw Error('No live model');
        // Sample the original gallery at fixed times, independently of the
        // machine's rendering throughput. Motion and joints are not mocked.
        gallery.frame=()=>{};
        window.drawPortrait=f=>{
          const near=f<42,mode=near?'idle':f<84?'walk':f<111?'attack':'cast';
          if(gallery.mode!==mode)gallery.motion(mode);
          if(Boolean(a.pages.current.near)!==near)gallery.focus(near?'near':'full');
          gallery.age=(f-({idle:0,walk:42,attack:84,cast:111})[mode])/24;
          gallery.angle=near?.06:.1;
          gallery.yaw=near?-.6+.95*(.5-.5*Math.cos(Math.PI*f/41)):
            f<84?-.64+.27*(1-Math.cos(Math.PI*(f-42)/41)):
            f<111?-.1-.35*(1-Math.cos(Math.PI*(f-84)/26)):-.8+.52*(1-Math.cos(Math.PI*(f-111)/44));
          draw(0,0);
        };
      },id);
      await settle();
      const states={25:'near',62:'walk',92:'attack',125:'cast'};
      for(let f=0;f<156;f++){
        if(!movie&&!states[f])continue;
        await page.evaluate(f=>window.drawPortrait(f),f);
        if(states[f])await shot(id+'-'+states[f]);
        if(movie)await frame(156*i+f);
      }
      await page.evaluate(()=>{
        delete window.drawPortrait;delete Folio.app.pages.gallery.frame;
        Folio.app.pages.close();
      });
    }
    const replay=await page.evaluate(({g,seed})=>{
      const C=Folio,a=C.app;
      if(!a.board.active3D())throw Error('Expected a live WebGL board');
      const fight=({players,pve})=>C.fight(players[0],pve,seed,true);
      const original=fight(a.game),check=fight(structuredClone(g));
      if(JSON.stringify(original)!==JSON.stringify(check))throw Error('Restored battle differs');
      a.game.replay=original;a.game.phase='combat';a.replay();a.seekReview(0);a.hud.live(true);
      return original;
    },checkpoint);
    const first=replay.events.find(e=>e.type==='death');
    const hit=replay.events.findLast(e=>e.type==='damage'&&e.uid===first.uid&&e.t===first.t);
    const cast=replay.events.findLast(e=>e.type==='cast'&&e.uid===hit.source&&e.target===first.uid&&e.t<first.t);
    assert.deepEqual([cast.t,hit.source,first.t,first.uid],[7.2,'B8',7.55,'A24']);
    const digest=crypto.createHash('sha256').update(JSON.stringify(replay)).digest('hex');
    console.log('One 3v3 fixture, replay SHA256',digest);
    fs.writeFileSync(path.join(out,'replay.json'),JSON.stringify(replay));
    const seek=t=>page.evaluate(t=>Folio.app.seekReview(t),t);
    await settle();
    await page.locator('#reelList button').first().click();
    await page.mouse.move(1,1);
    assert.equal(await page.locator('#playHead').innerText(),'7.55 秒');
    assert.match(await page.locator('#moment').textContent(),/武松 击败 燕青/);
    const blades=()=>page.evaluate(()=>Folio.app.board.bladeEdges('B8'));
    const impact=await blades();
    assert.equal(impact.length,2);
    for(const [guard,tip] of impact)assert(Math.hypot(guard.x-tip.x,guard.y-tip.y)>18,'blade projection');
    await seek(0);await seek(first.t);
    assert.deepEqual(await blades(),impact,'weapon anchors on rewind');
    for(const t of [0,.75,4.5,cast.t,first.t-.01,first.t,first.t+.38,first.t+1.09]){
      await seek(t);
      assert.equal(await page.locator('.side-0 .squad-top span').innerText(),(t<first.t?'3':'2')+' / 3');
      await shot('battle-'+t.toFixed(2));
    }
    if(movie)for(let f=0;f<216;f++){await seek(f/24);await frame(312+f)}
    await seek(0);
    assert.equal(await page.locator('.side-0 .squad-top span').innerText(),'3 / 3');
    assert.equal(await page.evaluate(()=>localStorage.getItem('bushufu.shuihu.v1.story')),null);
    assert.deepEqual(errors,[]);
    console.log('Review images in',out,movie?'(+528 frames at 24 Hz)':'');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
