'use strict';
// Fresh Chrome for every run. Measure opening from the lobby and from the
// 9v9 fixture separately. Includes frame zero / texture preparation in live,
// then counts rAF gaps for the first 4.15 replay seconds without screenshots.
// node chess/tests/action-open.cjs release/Shuihu-Offline.html final high 2
// Append --replay for the first direct 3v3 result-to-replay transition.
const path=require("path"),fs=require("fs"),{pathToFileURL}=require("url"),{chromium}=require("playwright"),assert=require('assert/strict');
async function once(src,quality,mode){
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
  const p=await b.newPage({offline:true,viewport:{width:1600,height:900}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(pathToFileURL(path.resolve(src)).href);await p.waitForSelector('#splash',{state:'hidden'});
  await p.evaluate(q=>{const a=Folio.app;a.save=()=>{};a.setting('muted',true);a.setting('quality',q);a.setting('motion',true);},quality);
  if(mode!=='demo'){
   const fixture=mode==='turn'?require('./crowd-fixture.cjs'):require('./three-v-three.cjs');
   const checkpoint=await p.evaluate(fixture.setup);
   if(mode==='replay')await p.evaluate(fixture.finish,checkpoint);
   await p.evaluate(()=>new Promise(ok=>{
    const a=Folio.app;let count=0;
    const step=()=>{
      if(++count>90||count>36&&(!a.board.cels||[...a.board.cels.sheets.values()].every(v=>v.ready)))ok();else requestAnimationFrame(step);
    };requestAnimationFrame(step);
   }));
  }
  const result=await p.evaluate(async mode=>{
   const a=Folio.app,b=a.board,loaf=[],timeline=[],slow=[],sheets=[];
   if(window.PerformanceObserver&&PerformanceObserver.supportedEntryTypes.includes("long-animation-frame")){
     new PerformanceObserver(entries=>{for(const l of entries.getEntries())loaf.push([Math.round(l.startTime),Math.round(l.duration),Math.round(l.renderStart-l.startTime),l.scripts.map(e=>[e.sourceFunctionName,Math.round(e.duration)])])}).observe({type:"long-animation-frame"});
   }
   const past=new Set();
   const now=performance.now();
   if(mode==='turn'){
     const rules=Folio._campaignRules,f=rules.random;
     try{rules.random=()=>20261218/4294967296;a.act('start');}finally{rules.random=f;}
   }else if(mode==='replay')a.replay();
   else a.theatre.enter(0);
   const enter=performance.now()-now;
   const t=b.tape;
   let loaded=null,live=null,last=null,first=null,all=null;
   await new Promise((ok,err)=>{
    const tick=r=>{
      if(!t)return err(Error('no tape'));
      const k=+t.time.toFixed(3),elapsed=+(performance.now()-now).toFixed(1);
      if(k>0&&!live)live=elapsed;
      if(b.cels){
       let ready=0;
       for(const [id,i] of b.cels.sheets){
        if(!i.ready)continue;
        ready++;
        if(!past.has(id)){sheets.push([k,elapsed,id]);past.add(id);}
       }
       if(!loaded&&ready===b.cels.sheets.size)loaded=elapsed;
       const countNeeded=mode==='replay'?6:18;
       if(k>0&&b.rendered.length>=countNeeded&&!all){
        const count=b.rendered.filter(f=>!!f.cel).length;
        if(first===null)first=count;
        if(count===countNeeded)all=elapsed;
       }
      }
      if(live&&last!=null){
        const d=+(r-last).toFixed(1);timeline.push([k,elapsed,d]);
        if(d>18)slow.push([k,elapsed,d]);
      }
      if(live)last=r;
      if(k>=4.15)return ok();
      if(elapsed>=20000)return err(Error('timeout'));
      requestAnimationFrame(tick);
    };requestAnimationFrame(tick);
   });
   const times=timeline.map(p=>p[2]).sort((x,y)=>x-y);
   return {version:document.querySelector('.version span').textContent,webgl:!!b.active3D(),
     enter:Math.round(enter),start:Math.round(now),live,loaded,first,all,slow,
     frames:times.length,p95:times[Math.floor(times.length*.95)],max:times.at(-1),
     replay:JSON.stringify(t.data),costs:{sheets,timeline,loaf}};
  },mode);
  assert.deepEqual(errors,[]);
  assert.equal(result.webgl,quality!=='lite','Rendering path');
  const hash=require('node:crypto').createHash('sha256').update(result.replay).digest('hex');
  assert.equal(hash,mode==='replay'?'ede6cfee4540bb43bc8cae6f29ec616418bb28311c70e68405fbaccc18d9f6e7':
    'def6f6e13efc6f88102b4ecf10a0ea7d571f11e447f69f1c4714e425232b49f7');
  delete result.replay;assert(result.frames>0&&result.live>0);
  return result;
 }finally{await b.close();}
}
(async()=>{
 const [, ,src=path.join(__dirname,'../index.html'),label="opening",quality="high",runs=2]=process.argv,rows=[];
 assert(['high','normal','lite'].includes(quality));
 assert(/^[a-zA-Z0-9_-]{1,60}$/.test(label)&&Number.isInteger(Number(runs))&&runs>=1&&runs<=8);
 const dest=path.resolve(__dirname,'../../.build/chess/v16/perf');
 fs.mkdirSync(dest,{recursive:true});
 const modes=process.argv.includes('--replay')?['replay']:['demo','turn'];
 for(let i=0;i<Number(runs);i++)for(const mode of modes){
  const {costs,...result}=await once(src,quality,mode);
  console.log(mode,i,JSON.stringify(result));rows.push({mode,i,...result,...costs});
  fs.writeFileSync(path.join(dest,'open-'+label+'.json'),JSON.stringify(rows));
 }
})().catch(e=>{console.error(e);process.exitCode=1});
