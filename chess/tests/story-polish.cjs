/* Current campaign saves are authoritative. The reader may revisit lines,
 * including settled decisions, without mutating or resettling a single one.
 * Run with Node and an optional path to the packaged offline HTML. */
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {play}=require('./league-balance.cjs');
require('../src/story.js');
require('../src/campaign.js');
const C=globalThis.Folio;
const file=path.resolve(process.argv[2]||path.join(__dirname,'../index.html'));

const panels={};
function checkpoints(){
  const g=C.newCampaign({seed:139,difficulty:'easy',gender:'female'}),out=[];
  const act=(...args)=>assert(C.campaignAct(g,...args).ok,args.join(' '));
  for(let i=0;i<500&&g.phase!=='end';i++){
    if(g.phase==='story'){
      const c=g.campaign,line=C.lines(g)[c.cursor];
      if(['breach','signal'].includes(line[2]))panels[line[2]]=structuredClone(g);
      if(line.options||g.round===1&&c.scene==='outro'&&c.cursor===2){
        assert(C.validCampaign(g));out.push(structuredClone(g));
      }
      act(line.options?'answer':'line',0);
    }else{
      play(g,'grove');act('start');act('finish');act('next');
    }
  }
  assert.equal(out.length,5);
  return out;
}

(async()=>{
  const [longLine,...decisions]=checkpoints();
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const errors=[];
  try{
    const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,reducedMotion:'reduce'});
    page.on('pageerror',e=>errors.push(e.stack));
    page.setDefaultTimeout(8000);
    const boot=()=>page.locator('#splash').waitFor({state:'hidden'});
    const button=(action,n)=>page.locator('[data-act="'+action+'"]'+(n==null?'':'[data-n="'+n+'"]')+':visible').first();
    const press=key=>page.keyboard.press(key);
    const saved=()=>page.evaluate(()=>{
      const g=Folio.app.game;
      if(!Folio.validCampaign(g))throw Error('Invalid save');
      const serialized=JSON.stringify(g);
      if(serialized!==localStorage.getItem('bushufu.shuihu.v1.story'))throw Error('Save drift');
      return serialized;
    });
    const dimensions=()=>page.evaluate(()=>{
      const q=s=>document.querySelector(s),rect=s=>q(s).getBoundingClientRect();
      const px=s=>parseFloat(getComputedStyle(q(s)).fontSize)*Folio.app.scale;
      return {font:px('#speech'),clear:rect('#speech').bottom<rect('.read-controls').top
        &&rect('.line-more').left>rect('.read-controls').right,hit:rect('[data-act=read-prev]').height};
    });
    await page.goto(pathToFileURL(file).href);await boot();
    await page.evaluate(g=>{
      const a=Folio.app;a.setting('quality','lite');a.setting('muted',true);a.enter(g);
    },longLine);
    const first=await saved(),normal=await dimensions();
    assert(normal.clear&&normal.font>=16&&normal.hit>=30,JSON.stringify(normal));
    await button('read-size').tap();
    const large=await dimensions();
    assert(large.clear&&large.font>normal.font,JSON.stringify(large));
    await press('a');await press('ArrowLeft');
    assert.equal(await page.evaluate(()=>Folio.app.story.auto),false);
    await button('read-prev').tap();
    assert(await button('read-prev').isDisabled());
    await press('ArrowRight');
    assert.equal(await saved(),first);
    await page.reload();await boot();await button('story').tap();
    assert.deepEqual(await dimensions(),large);
    assert.equal(await saved(),first);
    assert.equal(await button('read-current').count(),0);
    for(const [i,g] of decisions.entries()){
      const step=C.lines(g)[g.campaign.cursor],option=step.options[0];
      await page.setViewportSize(i%2?{width:1366,height:768}:{width:640,height:360});
      await page.evaluate(game=>{
        const a=Folio.app;game.campaign.cursor--;
        if(!Folio.validCampaign(game))throw Error('Invalid checkpoint');
        a.enter(game);a.story.action('read-auto');a.story.frame(60);
      },g);
      assert.equal(await page.evaluate(()=>Folio.app.story.auto),false);
      const atChoice=await saved();
      assert.equal(await page.locator('#choice-prompt').innerText(),step.prompt);
      assert(await button('read-skip').isDisabled());
      assert(await button('read-auto').isDisabled());
      assert(await page.evaluate(()=>{
        const box=s=>document.querySelector(s).getBoundingClientRect();
        return box('.choice-hint').bottom<box('.read-controls').top
          &&box('.prompt').top>box('.story-rail').bottom
          &&[...document.querySelectorAll('.decide-list button')].every(b=>b.scrollWidth<=b.clientWidth+1);
      }));
      for(const [j,o] of step.options.entries())if(o.reward){
        const text=await button('read-answer',j).innerText();
        assert(text.includes(C.items[o.reward].desc.replace(/。$/,'')),text);
      }
      await press('ArrowLeft');await press('1');await press('a');
      assert.equal(await saved(),atChoice);
      await button('read-current').tap();await button('chapter').tap();
      if(g.round<12)assert(await button('read-section',g.round+1).isDisabled());
      await button('read-section',g.round-1).tap();
      const diff=await page.evaluate(round=>{
        const log=document.querySelector('.chron-log');
        const header=log.querySelector('[data-round="'+round+'"]');
        return header.getBoundingClientRect().top-log.getBoundingClientRect().top;
      },g.round-1);
      assert(Math.abs(diff)<1,'Chapter navigation '+diff);
      const transcript=await page.locator('.chron-log').innerText();
      assert(transcript.includes(step.prompt)&&!transcript.includes(option.text));
      await press('Escape');await press('Escape');
      assert.equal(await saved(),atChoice);
      if(i%2)await press('1');else await button('read-answer',0).tap();
      const after=await saved(),chosen=JSON.parse(after);
      assert.equal(chosen.campaign.choices[step.key],option.value);
      if(option.reward)assert.deepEqual(chosen.players[0].bag,[...g.players[0].bag,option.reward]);
      await press('ArrowLeft');
      assert((await page.locator('#speech').innerText()).includes(option.text));
      assert.equal(await button('read-answer').count(),0);
      await press('2');await press('l');
      assert((await page.locator('.chron-log').innerText()).includes(option.text));
      await press('Escape');await press('Space');
      assert.equal(await saved(),after);
    }
    // Inspect real panels at the same save coordinates used by 1.1.
    // Previous/current must switch artwork without settling a second time.
    await page.setViewportSize({width:1600,height:900});
    for(const name of ['breach','signal']){
      const g=panels[name],line=C.lines(g)[g.campaign.cursor];
      const sounds=await page.evaluate(async ({g,name})=>{
        const a=Folio.app,voices=[],audio=a.audio.sfx;
        a.audio.sfx=s=>{if(s.startsWith('bamboo'))voices.push(s)};
        try{
          a.enter(g);
          if(a.story.lastBG!==Folio.V.asset('story/'+name+'.webp'))throw Error('Wrong panel '+name);
          for(let i=0;i<30;i++)a.story.frame(.1);
          const photo=new Image();photo.src=a.story.lastBG;
          await photo.decode();
          if(!photo.naturalWidth)throw Error('Missing artwork '+name);
          return voices;
        }finally{a.audio.sfx=audio}
      },{g,name});
      assert.deepEqual(sounds,name==='signal'?['bamboo','bamboo','bamboo-cut']:[]);
      assert.equal(await page.locator('#speech').innerText(),line[1]);
      const atPanel=await saved();
      if(process.env.FOLIO_PREVIEW){
        const dir=path.resolve(__dirname,'../../.build/chess/preview');
        require('node:fs').mkdirSync(dir,{recursive:true});
        await page.evaluate(()=>document.fonts.ready);
        await page.screenshot({path:path.join(dir,name+'.png')});
      }
      await press('ArrowLeft');
      assert.equal(await page.evaluate(()=>Folio.app.story.signal),null);
      assert.equal(await saved(),atPanel);
      await press('ArrowRight');
      assert.equal(await saved(),atPanel);
      await page.reload();await boot();await button('story').tap();
      assert.equal(await saved(),atPanel);
      assert(await page.evaluate(k=>Folio.app.story.lastBG===Folio.V.asset('story/'+k+'.webp'),name));
    }
    assert.deepEqual(errors,[]);
    console.log('Reader OK: 4 decisions, auto-stop, chapter navigation, rewind, save reload, landscape touch and desktop',normal,large);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
