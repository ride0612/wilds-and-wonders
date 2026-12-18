'use strict';
// Two independent windows in one throwaway, offline browser context.
// Optional second argument is a frozen copy of the previous release.
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const url=f=>pathToFileURL(path.resolve(f)).href;
const src=url(process.argv[2]||path.join(__dirname,'../index.html')),prefix='bushufu.shuihu.v1.';
const out=path.resolve(__dirname,'../../.build/chess/save-checks');
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const errors=[];
  const ctx=await browser.newContext({offline:true,viewport:{width:1366,height:768},reducedMotion:'reduce'});
  const ready=p=>p.waitForSelector('#splash',{state:'hidden'});
  const open=async (where=src)=>{
    const p=await ctx.newPage();p.setDefaultTimeout(8000);
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(where);await ready(p);return p;
  };
  const click=(p,k)=>p.locator('[data-act="'+k+'"]:visible').first().click();
  const storage=(p,k='story')=>p.evaluate(k=>localStorage.getItem(k),prefix+k);
  const write=(p,k,v)=>p.evaluate(([k,v])=>v==null?localStorage.removeItem(k):localStorage.setItem(k,v),[prefix+k,v]);
  const cursor=async p=>JSON.parse(await storage(p)).campaign.cursor;
  // Here we expect a stale cursor to be refused before it advances. Two truly
  // concurrent Right presses would write identical text. Distinct, simultaneous
  // writes with delayed storage events are exercised in progress-race.cjs.
  const visible=async (p,other,k='story')=>p.waitForFunction(([key,v])=>localStorage.getItem(key)===v,[prefix+k,await storage(other,k)]);
  const snap=async(p,label)=>{
    await p.locator('#page').evaluate(el=>Promise.allSettled(el.getAnimations().map(animation=>animation.finished)));
    await p.screenshot({path:path.join(out,label+'.png')});
  };
  const reload=async p=>{await p.reload();await ready(p);};
  try{
    const a=await open();
    if(process.argv[3]){
      const old=await open(url(process.argv[3]));
      const saves=await old.evaluate(()=>{
        const C=Folio,solo=C.newGame({seed:73}),story=C.newCampaign({seed:74,gender:'male'});
        for(const g of [story,solo]){
          const act=g.campaign?C.campaignAct:C.act;
          if(g.campaign)act(g,'skip');
          act(g,'buy',1);act(g,'start');act(g,'finish');
        }
        return {story,solo};
      });
      for(const [k,g] of Object.entries(saves)){
        assert.equal(g.phase,'result');
        const source=JSON.stringify(g);
        await write(a,k,source);await reload(a);await click(a,k);
        assert.equal(await a.evaluate(()=>JSON.stringify(Folio.app.game)),source);
        await click(a,'replay');await a.keyboard.press('s');
        assert.equal(await storage(a,k),source,'old result and payout unchanged');
        await click(a,'next');await a.evaluate(()=>Folio.app.home());
        await write(a,k,null);await write(a,k+'.backup',null);
      }
      await old.close();await reload(a);
    }
    await a.evaluate(()=>{
      const a=Folio.app;a.setting('muted',true);a.setting('quality','lite');
      a.start('story','female','normal',7);a.act('line');
    });
    const b=await open();await click(b,'story');
    assert.equal(await cursor(a),1);await a.keyboard.press('ArrowRight');await a.keyboard.press('ArrowRight');
    assert.equal(await cursor(a),3);
    const current=await storage(a);
    await b.evaluate(()=>{window.dispatchEvent(new Event('pagehide'));Folio.app.home();});
    assert.equal(await storage(a),current,'passive return must not rewind');
    await click(b,'story');
    assert.equal(await b.evaluate(()=>Folio.app.game.campaign.cursor),3);
    await a.keyboard.press('ArrowRight');await visible(b,a);await b.keyboard.press('ArrowRight');
    await b.waitForSelector('.view-conflict');await snap(b,'conflict');
    assert.equal(await cursor(a),4);assert.equal(await b.evaluate(()=>Folio.app.game.campaign.cursor),3);
    await a.keyboard.press('ArrowRight');await visible(b,a);await click(b,'slot-keep');
    assert.equal(await cursor(a),5,'confirming a stale comparison is harmless');
    await click(b,'slot-lobby');assert.equal(await cursor(b),5);await click(b,'story');
    assert.equal(await b.evaluate(()=>Folio.app.game.campaign.cursor),5);
    await a.keyboard.press('ArrowRight');await visible(b,a);await b.keyboard.press('ArrowRight');
    await click(b,'slot-keep');await visible(a,b);assert.equal(await cursor(a),5);
    await a.evaluate(()=>Folio.app.home());await b.evaluate(()=>Folio.app.home());
    const active=await storage(a);assert.equal(await storage(a,'story.backup'),active);
    const broken='{"phase":"story","campaign":';
    await write(a,'story',broken);await reload(a);await click(a,'story');
    assert.deepEqual(await a.evaluate(()=>Folio.app.corrupt),['story']);
    await a.waitForSelector('[data-act=slot-recover]');
    await snap(a,'recovery');await a.keyboard.press('Escape');
    assert.equal(await storage(a),broken,'dismissing recovery must not replace the corrupt bytes');
    await click(a,'story');await click(a,'slot-recover');
    assert.equal(await storage(a),active);
    await a.evaluate(()=>Folio.app.home());
    const other=await storage(a);
    await write(a,'solo','null');await reload(a);await click(a,'solo');
    assert.match(await a.locator('.notice').innerText(),/无法读取/);
    assert.equal(await a.locator('[data-act=slot-recover]').count(),0);
    await click(a,'go');const original=await storage(a,'solo');
    assert.equal(await storage(a,'solo.backup'),original);
    await reload(b);await click(b,'solo');
    await a.keyboard.press('1');const bought=await storage(a,'solo');
    assert.notEqual(bought,original);
    await b.keyboard.press('d');await b.waitForSelector('.view-conflict');
    await click(b,'slot-lobby');assert.equal(await storage(a,'solo'),bought);
    await a.keyboard.press('Space');await a.keyboard.press('s');
    assert.equal(await storage(a,'solo.backup'),bought,'do not duplicate the recording');
    await a.evaluate(()=>Folio.app.home());await write(a,'solo',broken);
    await reload(a);await click(a,'solo');await click(a,'slot-recover');
    assert.equal(await storage(a,'solo'),bought);assert.equal(await storage(a),other);
    await a.evaluate(()=>Folio.app.home());
    await write(a,'solo',null);await reload(a);
    assert.equal(await a.evaluate(()=>Folio.app.slots.solo),null,'deletion is deliberate');
    const profile=JSON.parse(await storage(a,'profile'));
    profile.margins={comb0:3};profile.journal={oak:{gender:'male',at:600,choices:{patch:'board',voice:'echo',tow:'boat',companion:'oak'}}};
    profile.history=[{key:'solo.one',at:600,mode:'solo',difficulty:'normal',rank:2,round:17,wins:10,losses:7,board:[]}];
    await write(a,'profile',JSON.stringify(profile));
    await b.evaluate(()=>{Folio.app.profile.margins.comb0=4;Folio.app.setting('music',.2);});
    // Storage notifications may arrive after the next renderer has written.
    await a.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).margins.comb0===7,prefix+'profile');
    const merged=JSON.parse(await storage(b,'profile'));
    assert.equal(merged.margins.comb0,7);assert.deepEqual(merged.journal,profile.journal);assert.deepEqual(merged.history,profile.history);
    await b.close();
    await a.evaluate(()=>{
      const original=Storage.prototype.setItem;
      window.restoreSpace=()=>{Storage.prototype.setItem=original;};
      Storage.prototype.setItem=function(k,v){
        if(k.endsWith('.solo'))throw new DOMException('test','QuotaExceededError');
        original.call(this,k,v);
      };
      const a=Folio.app;a.start('solo',null,'normal',8);a.act('buy',1);a.home();
    });
    assert.match(await a.locator('#toast').innerText(),/只留在此窗口/);
    assert(await a.evaluate(()=>!!Folio.app.slots.solo));assert.equal(await storage(a,'solo'),null);
    // When space runs out in one tab and a second tab saves while the first
    // is in the lobby, both versions must still be reachable without reloading.
    const peer=await open();
    await peer.evaluate(()=>Folio.app.start('solo',null,'normal',9));
    const disk=await storage(peer,'solo');
    await visible(a,peer,'solo');
    await click(a,'solo');
    const conflict=()=>a.evaluate(()=>Folio.app.pages.current?.type);
    assert.equal(await conflict(),'conflict','allow a choice between the local-only and disk copies');
    await click(a,'slot-lobby');assert.equal(await storage(a,'solo'),disk);
    assert.equal(await a.evaluate(()=>Folio.app.progress.unsaved.size),0);
    await click(a,'solo');assert.equal(await a.evaluate(()=>Folio.app.game.seed),9);
    await a.keyboard.press('1');await a.evaluate(()=>Folio.app.home());
    const pending=await a.evaluate(()=>JSON.stringify(Folio.app.slots.solo));
    assert.notEqual(pending,disk);
    await peer.keyboard.press('2');const otherSave=await storage(peer,'solo');
    assert.notEqual(otherSave,disk);assert.notEqual(otherSave,pending);
    await visible(a,peer,'solo');
    await click(a,'solo');assert.equal(await conflict(),'conflict');
    await click(a,'slot-keep');
    assert.equal(await storage(a,'solo'),otherSave,'failed retry leaves disk copy intact');
    assert.equal(await conflict(),'conflict');
    assert.match(await a.locator('#toast').innerText(),/写入失败/);
    await a.evaluate(()=>window.restoreSpace());
    await click(a,'slot-keep');assert.equal(await storage(a,'solo'),pending);
    assert.equal(await a.evaluate(()=>Folio.app.progress.unsaved.size),0);
    await peer.close();
    assert.deepEqual(errors,[]);
    console.log('OK • both slots, stale home / pagehide / conflict / newer revision / explicit overwrite / checkpoint / corruption / quota / archives'+(process.argv[3]?' / prior release results':''));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
