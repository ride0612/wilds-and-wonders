'use strict';
// node chess/tests/progress-race.cjs [release/Shuihu-Offline.html]
// Temporary offline profile only. First case runs the real key path with
// no interception. Then freeze one renderer's cached reads + storage events
// so the same late-delivery branch is exercised on a fast or a slow machine.
const {chromium}=require('playwright'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const src=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../index.html'))).href;
const key='bushufu.shuihu.v1.solo';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--disable-webgl']});
 try{
  const ctx=await browser.newContext({offline:true,viewport:{width:1024,height:576},reducedMotion:'reduce'});
  ctx.setDefaultTimeout(5500);
  const a=await ctx.newPage(),b=await ctx.newPage(),errors=[];
  for(const p of [a,b])p.on('pageerror',e=>errors.push(e.message));
  await a.addInitScript(key=>{
   let held=null;
   window.holdEvents=()=>{held=[];};
   window.heldCount=()=>held?.length||0;
   window.deliver=()=>{
    const batch=held;held=null;
    for(const e of batch)window.dispatchEvent(new StorageEvent('storage',e));
   };
   window.addEventListener('storage',e=>{
    if(!held||e.key!==key)return;
    held.push({key:e.key,oldValue:e.oldValue,newValue:e.newValue,url:e.url,storageArea:localStorage});
    e.stopImmediatePropagation();
   },true);
  },key);
  await b.addInitScript(key=>{
   const get=Storage.prototype.getItem,set=Storage.prototype.setItem;
   const keys=new Set([key,key+'.backup']);
   let held=false,cache,events=[];
   window.freeze=()=>{
    cache=new Map([...keys].map(k=>[k,get.call(localStorage,k)]));
    held=true;events=[];
   };
   window.queued=()=>events.filter(e=>e.key===key).length;
   window.thaw=()=>{
    held=false;
    for(const e of events)window.dispatchEvent(new StorageEvent('storage',e));
    events=[];
   };
   window.addEventListener('storage',e=>{
    if(!held||!keys.has(e.key))return;
    events.push({key:e.key,oldValue:e.oldValue,newValue:e.newValue,url:e.url,storageArea:localStorage});
    e.stopImmediatePropagation();
   },true);
   Storage.prototype.getItem=function(k){return held&&keys.has(k)?cache.get(k):get.call(this,k);};
   Storage.prototype.setItem=function(k,v){
    if(k===key&&window.failWrites)throw new DOMException('quota probe','QuotaExceededError');
    set.call(this,k,v);if(held&&keys.has(k))cache.set(k,v);
   };
  },key);
  await Promise.all([a,b].map(async p=>{
   await p.goto(src);await p.waitForSelector('#splash',{state:'hidden'});
   await p.evaluate(()=>{const a=Folio.app;a.setting('muted',true);a.setting('quality','lite');});
  }));
  const read=(p,k=key)=>p.evaluate(k=>localStorage.getItem(k),k);
  const local=p=>p.evaluate(()=>JSON.stringify(Folio.app.game));
  const click=(p,k)=>p.locator('[data-act="'+k+'"]:visible').first().click();
  const sync=(p,raw)=>p.waitForFunction(({key,raw})=>localStorage.getItem(key)===raw&&
    localStorage.getItem(key+'.backup')===raw,{key,raw});
  const conflict=p=>p.waitForSelector('.view-conflict');
  const initial=await a.evaluate(key=>{Folio.app.start('solo',null,'normal',8);return localStorage.getItem(key);},key);
  await sync(b,initial);
  await b.evaluate(()=>{const a=Folio.app;a.progress.refresh();a.enter(a.slots.solo);});
  const fresh=async()=>{
   await Promise.all([a,b].map(p=>p.evaluate(()=>{
    const a=Folio.app;
    if(a.pages.current?.type==='conflict')a.progress.resolve(false);
    else a.home();
   })));
   await a.evaluate(({key,initial})=>{localStorage.setItem(key,initial);localStorage.setItem(key+'.backup',initial);},{key,initial});
   await Promise.all([a,b].map(p=>sync(p,initial)));
   await Promise.all([a,b].map(p=>p.evaluate(()=>{const a=Folio.app;a.progress.refresh();a.enter(a.slots.solo);})));
   for(const p of [a,b])assert.equal(await local(p),initial);
  };
  await a.keyboard.press('1');
  const bought=await read(a);
  assert.notEqual(bought,initial);
  await b.keyboard.press('d');await conflict(b);await click(b,'slot-lobby');
  await sync(a,bought);console.log('OK real 1/d; lobby preserved A');
  async function race(two=false,holdFirst=false){
   await fresh();await b.evaluate(()=>freeze());
   if(holdFirst)await a.evaluate(()=>holdEvents());
   await a.keyboard.press('1');if(two)await a.keyboard.press('2');
   const first=await local(a);assert.equal(await read(a),first);
   await b.waitForFunction(n=>queued()===n,two?2:1);
   assert.equal(await read(b),initial);
   await b.keyboard.press('d');if(two)await b.keyboard.press('d');
   const last=await local(b);assert.equal(await read(b),last);
   assert.notEqual(last,first);assert.notEqual(last,initial);
   await b.evaluate(()=>thaw());
   await conflict(b);
   assert.equal(await b.evaluate(()=>Folio.app.pages.current?.type),'conflict','Late sibling save not detected');
   await sync(a,first);await sync(b,first);
   assert.equal(await local(b),last,'later branch still available');
   assert.match(await b.locator('.view-conflict').textContent(),/当前进度只保留在此窗口/);
   assert(await b.evaluate(()=>Folio.app.progress.unsaved.has('solo')));
   return {first,last};
  }
  {
   const {first}=await race();
   await b.evaluate(()=>dispatchEvent(new Event('pagehide')));
   await click(b,'slot-lobby');await sync(a,first);
   await click(b,'solo');assert.equal(await local(b),first);
   console.log('OK delayed 1/d; pagehide and lobby');
  }
  {
   const {last}=await race();
   await b.evaluate(()=>window.failWrites=true);
   await click(b,'slot-keep');await conflict(b);
   assert.equal(await read(b),bought);assert.equal(await local(b),last);
   await b.evaluate(()=>window.failWrites=false);
   await click(b,'slot-keep');await sync(a,last);
   assert.equal(await b.evaluate(()=>Folio.app.progress.unsaved.size),0);
   console.log('OK delayed 1/d; quota failure, retry and explicit keep');
  }
  {
   const {last}=await race(false,true);
   await a.waitForFunction(()=>heldCount()===2);
   await a.keyboard.press('2');const revised=await read(a);
   assert.notEqual(revised,bought);await sync(b,revised);
   await a.evaluate(()=>deliver());
   await a.waitForFunction(()=>!Folio.app.progress.recent.solo?.pending);
   assert.equal(await read(a),revised);
   assert.equal(await read(a,key+'.backup'),revised);
   await click(b,'slot-keep');await conflict(b);
   assert.equal(await read(b),revised);assert.equal(await local(b),last);
   await click(b,'slot-lobby');await sync(a,revised);
   console.log('OK later peer action requires fresh confirmation');
  }
  {
   const {first}=await race(true);
   await click(b,'slot-lobby');await sync(a,first);
   console.log('OK two queued actions on each branch');
  }
  await fresh();await b.evaluate(()=>freeze());
  await a.keyboard.press('1');await b.waitForFunction(()=>queued()===1);
  await b.keyboard.press('d');
  const later=await a.evaluate(({key,initial})=>{
   const g=JSON.parse(initial);Folio.act(g,'buy',3);Folio.act(g,'buy',2);
   const raw=JSON.stringify(g);localStorage.setItem(key,raw);localStorage.setItem(key+'.backup',raw);return raw;
  },{key,initial});
  await b.waitForFunction(()=>queued()===2);
  await b.evaluate(()=>thaw());
  await b.waitForFunction(()=>!Folio.app.progress.recent.solo?.pending);
  await sync(b,later);assert.equal(await read(a),later);
  console.log('OK unrelated newer revision is never overwritten');
  await fresh();await b.evaluate(()=>freeze());
  await a.keyboard.press('1');await a.keyboard.press('Space');
  const battle=await read(a);
  assert.ok(JSON.parse(battle).replay);
  await b.waitForFunction(()=>queued()===2);
  await b.keyboard.press('d');await b.evaluate(()=>thaw());await conflict(b);
  assert.equal(await read(b),battle);
  assert.equal(await read(b,key+'.backup'),bought,'latest preparation before battle stays recoverable');
  await click(b,'slot-lobby');await a.waitForFunction(({key,battle})=>localStorage.getItem(key)===battle,{key,battle});
  assert.equal(await read(a,key+'.backup'),bought);
  console.log('OK queued purchase and combat retain the last preparation checkpoint');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message,e.stack?.split('\n')[1]);process.exitCode=1;});
