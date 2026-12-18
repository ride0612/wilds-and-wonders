/* Disposable browser profile. Optional arguments: path to the one-file build
 * and --shots to save an illustrated walkthrough outside the source tree. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const {play}=require('./league-balance.cjs');
require('../src/story.js');
require('../src/campaign.js');
const C=globalThis.Folio,args=process.argv.slice(2);
const file=path.resolve(args.find(arg=>arg!=='--shots')||path.join(__dirname,'../index.html'));
const output=path.resolve(__dirname,'../../.build/chess/next-story');
const prefix='bushufu.shuihu.v1.';

function campaign(companion,seed,gender){
  const g=C.newCampaign({seed,gender,difficulty:'easy'}),snap={};
  const act=(...args)=>assert(C.campaignAct(g,...args).ok,args.join(' '));
  for(let j=0;g.phase!=='end'&&j<450;j++){
    if(g.phase==='story'){
      const c=g.campaign,row=C.lines(g)[c.cursor];
      const id=row.key||row[2];
      if(['patch','breach','signal','companion'].includes(id))snap[id]=structuredClone(g);
      if(row.options)act('answer',row.key==='companion'?row.options.findIndex(o=>o.value===companion):seed%2);
      else act('line');
    }else{
      play(g,'grove');act('start');act('finish');act('next');
    }
  }
  assert.equal(g.phase,'end');
  snap.end=g;
  for(const state of Object.values(snap))assert(C.validCampaign(state));
  return snap;
}

(async()=>{
  const wolf=campaign('wolf',322,'female'),oak=campaign('oak',323,'male'),moon=campaign('moon',324,'female');
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const page=await browser.newPage({viewport:{width:1366,height:768},hasTouch:true,reducedMotion:'reduce'});
  const errors=[];
  page.setDefaultTimeout(10000);
  page.on('pageerror',e=>errors.push(e.stack));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))});
  const b=(key,more='')=>page.locator(`[data-act="${key}"]${more}:visible`).first();
  const row=(part,n)=>b('read-revisit',`[data-k="${part}"][data-n="${n}"]`);
  const key=k=>page.keyboard.press(k);
  const words=()=>page.locator('#archive-speech').innerText();
  const onLog=async()=>assert.equal(await page.locator('.chron-log:visible').count(),1);
  const boot=()=>page.waitForSelector('#splash',{state:'hidden'});
  const snap=async tag=>{
    if(!args.includes('--shots'))return;
    fs.mkdirSync(output,{recursive:true});
    await page.mouse.move(0,0);
    await page.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.all(Array.from(document.querySelectorAll('#page img:not([loading=lazy])'),img=>img.decode()));
    });
    await page.waitForTimeout(200);
    await page.screenshot({path:path.join(output,tag+'.png')});
  };
  const start=async()=>page.evaluate(()=>{
    const a=Folio.app;
    window.check=()=>JSON.stringify([a.game,a.slots,a.profile,Object.entries(localStorage).sort()]);
    window.snapshot=window.check();
    window.calls=[];window.voices=[];
    const persist=a.persist.bind(a),sfx=a.audio.sfx.bind(a);
    a.persist=(...args)=>{calls.push(args[0]);return persist(...args)};
    a.audio.sfx=(name,...args)=>{if(name.startsWith('bamboo'))voices.push(name);return sfx(name,...args)};
    window.restore=()=>{a.persist=persist;a.audio.sfx=sfx};
  });
  const stop=async()=>{
    const result=await page.evaluate(()=>{
      const a=Folio.app;
      restore();
      return {same:snapshot===check(),writes:calls,mute:a.audio._options.muted===a.settings.muted,
        font:document.documentElement.dataset.largeText===(a.settings.largeText?'on':'off')};
    });
    assert.deepEqual(result,{same:true,writes:[],mute:true,font:true});
  };
  const fit=async()=>{
    const rects=await page.evaluate(()=>{
      const q=s=>document.querySelector(s),r=s=>q(s).getBoundingClientRect();
      const controls=r('#archive-script .read-controls'),more=r('#archive-script .line-more'),copy=r('#archive-speech');
      const pane=q('#page .page-body');
      return {body:pane.scrollHeight-pane.clientHeight,right:more.left-controls.right,bottom:controls.top-copy.bottom,
        font:parseFloat(getComputedStyle(q('#archive-speech')).fontSize)*Folio.app.scale};
    });
    assert(rects.body<2&&rects.right>0&&rects.bottom>0,JSON.stringify(rects));
    return rects.font;
  };
  try{
    await page.goto(pathToFileURL(file).href);await boot();
    await page.evaluate(g=>{
      const a=Folio.app;
      a.setting('quality','lite');a.setting('motion',false);a.setting('muted',true);a.enter(g);
    },wolf.patch);
    await start();
    await b('chapter').click();await b('read-section','[data-n="3"]').click();
    await onLog();
    await snap('chapter-pending');
    assert((await row('3.intro',9).innerText()).includes('尚未选择'));
    assert.equal(await row('3.intro',10).count(),0);
    assert.equal(await row('3.outro',0).count(),0);
    await page.evaluate(()=>{
      for(const [i,k] of [[10,'3.intro'],[0,'3.outro'],[0,'4.intro'],[0,'12.ending'],[-1,'1.intro']]){
        Folio.app.story.action('read-revisit',i,k);
        if(Folio.app.pages.current.type!=='log')throw Error('Unread scene '+k+' '+i);
      }
    });
    await row('3.intro',9).focus();await key('Enter');
    assert((await words()).includes('尚未选择'));
    assert.equal(await page.locator('#page [data-act=read-answer]').count(),0);
    assert(await page.locator('#chronicle').evaluate(el=>el.inert));
    await key('1');await key('2');await key('a');
    assert.equal(await page.evaluate(()=>Folio.app.pages.current.auto),false);
    await key('Escape');await onLog();
    assert(await row('3.intro',9).evaluate(el=>el===document.activeElement));
    await key('Escape');await key('Escape');await stop();
    await b('read-answer','[data-n="1"]').click();
    const chosen=await page.evaluate(()=>Folio.app.game.campaign.choices.patch);
    assert.equal(chosen,'coat');
    await start();await key('l');await row('3.intro',9).tap();
    assert((await words()).includes('剪开我换下的外套'));
    assert.equal(await page.locator('#toast>div:not(.bad):visible').count(),0);
    await key('1');await key('ArrowRight');
    assert((await words()).includes('学生证'));
    await b('read-revisit-next').tap();
    await onLog();await key('Escape');await stop();

    await page.setViewportSize({width:844,height:390});
    await page.evaluate(g=>{
      const a=Folio.app;
      a.enter(g);a.story.action('read-auto');
    },wolf.signal);
    await b('chapter').tap();await b('read-section','[data-n="1"]').tap();
    const clock=await page.evaluate(()=>{
      const s=Folio.app.story;
      return JSON.stringify([s.age,s.signal,s.auto,s.index,s.lastBG]);
    });
    await start();
    await row('1.intro',5).scrollIntoViewIfNeeded();await snap('chapter-phone');
    const top=await page.locator('.chron-log').evaluate(el=>el.scrollTop);
    await row('1.intro',5).tap();
    assert((await words()).includes('芦花'));
    assert(await page.evaluate(()=>Folio.app.pages.current.lastBG===Folio.V.asset('story/breach.webp')));
    const small=await fit();
    await b('read-revisit-size').tap();assert(await fit()>small);
    await snap('breach-phone');
    await key('ArrowLeft');
    assert.equal(await page.locator('#archive-actor img').count(),1);
    await snap('portrait-phone');
    await key('l');await onLog();
    assert(Math.abs(await page.locator('.chron-log').evaluate(el=>el.scrollTop)-top)<1);
    await row('6.outro',6).tap();
    assert((await words()).includes('少了一拍'));
    await page.evaluate(()=>{window.voices=[]});
    await key('m');
    const voices=await page.evaluate(()=>{
      const a=Folio.app;
      for(let i=0;i<3;i++)a.story.revisitFrame(a.pages.current,1.15);
      return window.voices;
    });
    assert.deepEqual(voices,['bamboo','bamboo','bamboo-cut']);
    await b('read-revisit-size').tap();
    assert(await fit()>small);await snap('signal-phone');
    await b('read-revisit-cue').tap();await key('ArrowLeft');
    assert.equal(await page.evaluate(()=>Folio.app.pages.current.signal),null);
    await key('a');
    await page.evaluate(()=>{const a=Folio.app;a.story.revisitFrame(a.pages.current,90)});
    assert.deepEqual(await page.evaluate(()=>{
      const c=Folio.app.pages.current;return [c.auto,c.index];
    }),[false,6]);
    await b('dismiss').tap();await onLog();
    assert.equal(await page.evaluate(()=>{
      const s=Folio.app.story;
      return JSON.stringify([s.age,s.signal,s.auto,s.index,s.lastBG]);
    }),clock);
    await stop();
    await page.evaluate(()=>{
      const a=Folio.app;a.pages.close();a.story.action('read-auto');a.home();
    });

    // Archive an independent route for each companion. The active slots use
    // a different protagonist and must survive the viewer and a full reload.
    await page.evaluate(ends=>{
      const a=Folio.app;
      for(const g of ends){a.enter(g);a.home()}
      a.start('solo','male','normal',840);a.home();
      a.start('story','male','normal',841);a.home();
      a.setting('largeText',true);
    },[wolf.end,oak.end,moon.end]);
    const old=await page.evaluate(key=>[localStorage.getItem(key+'story'),localStorage.getItem(key+'solo')],prefix);
    await page.reload();await boot();
    await page.setViewportSize({width:1600,height:900});
    await start();await b('records').click();await b('journal').click();
    for(const [id,index,caption,patch] of [['wolf',16,'葱白','铺板'],['oak',18,'栏杆','外套'],['moon',20,'五分钟','铺板']]){
      await b('journal',`[data-k="${id}"]`).click();await b('memories').click();
      await row('12.ending',index).scrollIntoViewIfNeeded();
      if(id==='wolf')await snap('journal-wolf');
      await row('12.ending',index).click();
      assert((await words()).includes(caption));
      assert(await page.evaluate(id=>Folio.app.pages.current.lastBG===Folio.V.asset('epilogue/'+id+'.webp'),id));
      assert.equal(await page.locator('#archive-actor img').count(),0);
      await fit();await snap('still-'+id);
      await key('Home');assert.equal(await page.evaluate(()=>Folio.app.pages.current.index),0);
      await key('End');await key('Space');await onLog();
      await b('memory','[data-n="2"]').click();
      await row('3.intro',9).click();assert((await words()).includes(patch));
      await key('Escape');await onLog();
      await b('memory','[data-n="0"]').click();await row('1.intro',2).click();
      assert(await page.evaluate(id=>document.querySelector('#archive-actor img').getAttribute('src')===Folio.V.asset('story/'+(id==='oak'?'male':'female')+'.webp'),id));
      await key('Escape');await key('Escape');
    }
    await stop();
    assert.equal(await page.evaluate(()=>Folio.app.audio._name),'menu');
    await page.reload();await boot();
    assert.deepEqual(await page.evaluate(key=>[localStorage.getItem(key+'story'),localStorage.getItem(key+'solo')],prefix),old);
    assert.deepEqual(errors,[]);
    console.log('Revisit OK: read boundaries, 3 endings, ambient timing, touch, keyboard, preferences and both saves');
  }catch(error){
    if(args.includes('--shots'))await snap('failure');
    console.error(errors);throw error;
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
