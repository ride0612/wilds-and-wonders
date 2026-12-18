'use strict';
// Exercise two offline windows with the same local profile. A storage notification
// can arrive after the next write, including while a tab is in the background.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const file=path.resolve(process.argv[2]||path.join(__dirname,'../index.html'));
const key='bushufu.shuihu.v1.profile';
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const ctx=await browser.newContext({offline:true,reducedMotion:'reduce'});
    const errors=[];
    const open=async ()=>{
      const p=await ctx.newPage();
      p.on('pageerror',e=>errors.push(e.message));
      await p.goto(pathToFileURL(file).href);
      await p.waitForSelector('#splash',{state:'hidden'});
      await p.evaluate(k=>{
        window.notifications=0;
        window.addEventListener('storage',e=>{if(e.key===k)window.notifications++});
      },key);
      return p;
    };
    const a=await open(),b=await open();
    // Deliver two revisions in the same task, as if the last writer had read
    // the old state before the first one committed. Both unlocks must survive.
    await a.evaluate(k=>{
      const profile=structuredClone(Folio.app.profile);
      profile.margins={fish0:2};profile.settings.music=.7;
      profile.journal={oak:{at:300,gender:'female',choices:{patch:'coat',voice:'echo',tow:'boat',companion:'oak'}}};
      profile.history=[{key:'solo.oak',at:310,mode:'solo',difficulty:'easy',rank:2,round:17,wins:9,losses:8,board:[]}];
      localStorage.setItem(k,JSON.stringify(profile));
      profile.margins={fish0:4};profile.settings.music=.2;profile.pins=['wolf'];
      profile.journal={};profile.history=[];
      localStorage.setItem(k,JSON.stringify(profile));
    },key);
    const wait=async (p,token,expect)=>p.waitForFunction(([k,t,x])=>{
      const saved=JSON.parse(localStorage.getItem(k));
      return saved?.margins[t]===x&&Folio.app.profile.margins[t]===x;
    },[key,token,expect],{timeout:4500});
    await Promise.all([a,b].map(p=>wait(p,'fish0',6)));
    const snapshot=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    const combined=await snapshot(a);
    assert.deepEqual(combined.pins,['wolf']);assert.equal(combined.settings.music,.2);
    assert.equal(combined.journal.oak.at,300);assert.equal(combined.history[0].key,'solo.oak');
    // Race real updates. Each one contributes a different clue to a new route.
    for(let i=0;i<12;i++){
      const token='curtain'+i;
      await Promise.all([a,b].map((p,n)=>p.evaluate(([t,m])=>{
        const a=Folio.app;
        a.profile.margins[t]=(a.profile.margins[t]||0)|m;
        a.persist('profile',a.profile);
      },[token,n+1])));
      await Promise.all([a,b].map(p=>wait(p,token,3)));
    }
    const read=async()=>Promise.all([a,b].map(p=>p.evaluate(()=>window.notifications)));
    await b.waitForFunction(()=>window.notifications>=2);
    const events=await read();
    assert(events.every(n=>n<100),'unexpected feedback loop');
    const archived=await snapshot(a);assert.deepEqual(archived,await snapshot(b));
    assert.equal(archived.history.length,1);assert.equal(archived.margins.fish0,6);
    assert.equal(archived.journal.oak.at,300);
    for(let i=0;i<12;i++)assert.equal(archived.margins['curtain'+i],3);
    await a.reload();await a.waitForSelector('#splash',{state:'hidden'});
    assert.deepEqual(await snapshot(a),archived);
    assert.deepEqual(await a.evaluate(()=>Folio.app.profile.margins),archived.margins);
    assert.equal(await b.evaluate(()=>window.notifications),events[1]);
    assert.deepEqual(errors,[]);
    console.log('OK • queued updates, 12 simultaneous pairs, settings, history, routes, clues, reload. Events',events);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
