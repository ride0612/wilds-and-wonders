/* Play a real campaign in an isolated profile, then check every branch
 * against the same reader without touching a player's profile. */
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {play}=require('./league-balance.cjs');
require('../src/story.js');require('../src/campaign.js');
const C=globalThis.Folio;
const file=path.resolve(process.argv[2]||path.join(__dirname,'../index.html'));
function checkpoints(){
  const out=[],g=C.newCampaign({seed:312,difficulty:'easy',gender:'female'});
  const act=(...args)=>assert(C.campaignAct(g,...args).ok,args.join(' '));
  for(let i=0;i<300&&g.phase!=='end';i++){
    if(g.phase==='story'){
      const c=g.campaign,line=C.lines(g)[c.cursor];
      if(c.scene==='intro'&&c.cursor===0&&g.round===out.length*3+1){
        assert(C.validCampaign(g));out.push(structuredClone(g));
      }
      act(line.options?'answer':'skip',0);
    }else{
      play(g,'grove');act('start');act('finish');act('next');
    }
  }
  assert.equal(g.phase,'end');assert.equal(out.length,4);out.push(g);
  return out;
}
(async()=>{
  const games=checkpoints();
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:640,height:360},hasTouch:true,reducedMotion:'reduce'});
    page.setDefaultTimeout(10000);
    const errors=[];page.on('pageerror',e=>errors.push(e.stack));
    const boot=()=>page.locator('#splash').waitFor({state:'hidden'});
    const btn=(key,n)=>page.locator('[data-act="'+key+'"]'+(n==null?'':'[data-n="'+n+'"]')+':visible').first();
    const tap=(key,n)=>btn(key,n).tap();
    const key=k=>page.keyboard.press(k);
    const snapshot=()=>page.evaluate(()=>{
      const g=Folio.app.game,source=JSON.stringify(g);
      if(g.phase!=='end'&&(!Folio.validCampaign(g)||localStorage.getItem('bushufu.shuihu.v1.story')!==source))throw Error('Campaign drift');
      return source;
    });
    const fits=async()=>assert(await page.evaluate(()=>{
      const q=s=>document.querySelector(s),sheet=q('.mi-sheet'),panel=q('#page').getBoundingClientRect();
      return sheet.scrollHeight<=sheet.clientHeight+1&&panel.left>=0&&panel.right<=innerWidth+1
        &&[...q('.mi-diptych').querySelectorAll('button')].every(b=>b.clientWidth+1>=b.scrollWidth);
    }),'Paper layout');
    await page.goto(pathToFileURL(file).href);await boot();
    await page.evaluate(()=>{
      const a=Folio.app;a.setting('muted',true);a.setting('largeText',true);a.setting('quality','lite');
    });
    for(const [i,g] of games.entries()){
      await page.evaluate(game=>Folio.app.enter(game),g);
      const before=await snapshot();
      if(i<4)await tap('chapter');
      if(!i){
        assert.equal(await btn('margins').count(),0);await key('Escape');continue;
      }
      await tap('margins');await fits();
      assert(await btn('margin-page',i).isDisabled());
      if(i===1){
        await tap('margin-find',1);await page.reload();await boot();await tap('story');
        await tap('chapter');await tap('margins');
        assert.equal(await page.locator('.mi-pin.found').count(),1);
      }
      if(i%2)for(let n=0;n<3;n++)await tap('margin-find',n);
      else for(const n of ['1','2','3'])await key(n);
      const correct=[1,2,0,1][i-1];
      await tap('margin-guess',(correct+1)%3);await fits();
      assert(await page.locator('.mi-hint').innerText());
      await key(String(correct+1));await fits();
      await tap('margin-play');
      if(i===3)assert.equal(await page.locator('.mi-turned .mi-official:visible').count(),1);
      await tap('margin-review');await tap('margin-guess',correct);
      if(i===4){
        await key('ArrowRight');await fits();
        assert(await page.locator('.mi-letter').isVisible());
        await key('Escape');await tap('journal');await tap('margins');
        assert(await page.locator('.mi-letter').isVisible());
      }
      await key('Escape');
      assert.equal(await page.locator('.slip-link .unread-slips:visible').count(),0);
      if(i<4)await key('Escape');
      assert.equal(await snapshot(),before);
    }
    const stats=await page.evaluate(()=>{
      const M=Folio.Margins,check=(ok,label)=>{if(!ok)throw Error(label)};
      const profile={margins:M.load({comb1:31,fish1:-1,curtain24:7,bamboo0:8,other:1}),journal:{}};
      check(!Object.keys(profile.margins).length,'Bad profile');
      const app={profile,persist(k){check(k==='profile','Unexpected write')},audio:{sfx(){}},
        pages:{open(type,data){this.current={type,...data}},repaint(){}}};
      const act=(k,n,id)=>M.action(app,k,n,id);
      let routes=0;
      for(const patch of ['board','coat'])for(const voice of ['stairs','echo'])for(const tow of ['boat','hemp'])
        for(const companion of ['wolf','oak','moon']){
          const choices={patch,voice,tow,companion};
          profile.journal[companion]={choices};
          app.pages.current=null;act('margins',null,companion);
          act('margin-page',4);check(app.pages.current.index!==4,'Early letter');
          for(const [i,a] of [1,2,0,1].entries()){
            act('margin-page',i);
            for(let j=0;j<3;j++)act('margin-find',j);
            act('margin-guess',a);
          }
          act('margin-page',4);
          check(M.status(app,companion).read===4&&M.show(app,app.pages.current).includes('mi-letter'),'Missing letter');
          profile.margins=M.load(JSON.parse(JSON.stringify(profile.margins)));
          routes++;
        }
      return {routes,tokens:Object.keys(profile.margins).length};
    });
    assert.deepEqual(stats,{routes:24,tokens:30});assert.deepEqual(errors,[]);
    console.log('渡口拾遗 OK',stats);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
