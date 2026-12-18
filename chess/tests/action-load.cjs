'use strict';
// Browser QA, never loaded by the game. In the project root run e.g.
// node chess/tests/action-load.cjs old.html new.html --shots --trials=2
// --scene=trio|crowd|both --quality=high|normal|lite --gpu=auto|software
// --label=run1 --grid=72 --track. Pass a folder containing index.html or a single
// HTML build. Results are in .build/chess/v15/perf/<label>. Identical replays
// are required. --audit checks two identical sweeps after all timed samples,
// including first fade, wiped actors and rewind. It never changes the live loop.
// --from-start plays each entire tape at 1x, including the victory animation
// and natural return to the report. Default runs focus on the first knockout.
// Live: production animation loop, one screenshot-free wall-time run per trial.
// Grid: separate 24 Hz tape samples, one draw per rAF while paused. Neither
// measures GPU completion or the monitor's displayed frame rate.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {pathToFileURL}=require('node:url');
const args=process.argv.slice(2),files=args.filter(a=>!a.startsWith('--'));
if(!files.length)files.push(path.join(__dirname,'../index.html'));
for(const [i,file] of files.entries())if(fs.statSync(file).isDirectory())files[i]=path.join(file,'index.html');
const flag=(k,v)=>args.find(a=>a.startsWith('--'+k+'='))?.split('=')[1]??v;
const name=flag('label','action-load'),quality=flag('quality','high'),gpu=flag('gpu','auto');
const scene=flag('scene','both'),shots=args.includes('--shots'),track=args.includes('--track');
const full=args.includes('--from-start'),audit=args.includes('--audit');
const grid=Number(flag('grid',72)),trials=Number(flag('trials',1));
assert(/^[a-zA-Z0-9_-]{1,60}$/.test(name)&&['high','normal','lite'].includes(quality));
assert(['both','trio','crowd'].includes(scene)&&['auto','software'].includes(gpu));
assert(!track||quality!=='lite','--track needs a skinned WebGL rig');
assert(Number.isInteger(trials)&&trials>=1&&trials<=8);
assert(Number.isInteger(grid)&&grid>=0&&grid<=360);
const out=path.resolve(__dirname,'../../.build/chess/v15/perf',name);
fs.mkdirSync(out,{recursive:true});
const scenes={
  trio:{fixture:require('./three-v-three.cjs'),n:3,from:5.6,to:9.25,gridFrom:6,
    shots:[5.85,7.20,7.54,7.55,7.72,7.93,8.64],first:[7.55,'A24'],
    digest:'ede6cfee4540bb43bc8cae6f29ec616418bb28311c70e68405fbaccc18d9f6e7'},
  crowd:{fixture:require('./crowd-fixture.cjs'),n:9,from:.05,to:4.1,gridFrom:.75,
    shots:[.27,1.75,2.16,2.43,2.60,2.76,3.26,4.1],first:[2.6,'B12'],
    digest:'def6f6e13efc6f88102b4ecf10a0ea7d571f11e447f69f1c4714e425232b49f7'}
};
const ms=x=>Math.round(x*1000)/1000;
function distribution(xs){
  if(!xs.length)return null;
  assert(xs.every(Number.isFinite));
  const sorted=[...xs].sort((a,b)=>a-b),pct=p=>ms(sorted[Math.ceil(p*xs.length)-1]);
  return {n:xs.length,mean:ms(xs.reduce((a,b)=>a+b,0)/xs.length),p50:pct(.5),p95:pct(.95),
    p99:pct(.99),max:pct(1),over20:xs.filter(x=>x>20).length,
    over33:xs.filter(x=>x>1000/30+.1).length,over50:xs.filter(x=>x>50).length};
}
function describe(rows,live){
  const keys=['submit','models','fx','labels','bars','ground','ambient','hud','caption'];
  const summary={};
  for(const k of keys)summary[k]=distribution(rows.map(r=>r[k]||0));
  if(live){
    const between=key=>rows.slice(1).map((r,i)=>r[key]-rows[i][key]);
    summary.raf=distribution(between('raf'));summary.wall=distribution(between('wall'));
    summary.coverage=[rows[0].t,rows.at(-1).t];
    summary.hitches=rows.flatMap((r,i)=>{
      if(!i)return [];
      const last=rows[i-1],gap=r.raf-last.raf;
      return gap>20?[{after:last.t,interval:ms(gap),precedingSubmit:last.submit}]:[];
    });
  }
  summary.programs=[...new Set(rows.map(r=>r.programs).filter(Number.isFinite))];
  summary.maxTriangles=Math.max(...rows.map(r=>r.triangles||0));
  summary.slowest=[...rows].sort((a,b)=>b.submit-a.submit).slice(0,3);
  return summary;
}
function install(quality){
  const a=Folio.app,b=a.board;
  a.setting('muted',true);a.setting('timed',false);a.setting('motion',true);
  a.setting('quality',quality);a.setting('speed',1);
  const probe=window.actionProbe={rows:[],phase:'cold',frame:null,hud:0,hidden:false};
  const dt=t=>Math.round((performance.now()-t)*1000)/1000;
  const wrap=(obj,key,metric)=>{
    const original=obj[key];if(typeof original!=='function')return;
    obj[key]=function(...args){
      const f=probe.frame;if(!f)return original.apply(this,args);
      const now=performance.now();
      try{return original.apply(this,args);}
      finally{f[metric]=(f[metric]||0)+dt(now);}
    };
  };
  for(const [k,n] of [['models','models'],['ambience','ambient'],['ground','ground'],['bars','bars']])wrap(b,k,n);
  for(const [k,n] of [['drawFX','fx'],['combatText','labels'],['captionLayout','caption']])wrap(Folio.FX,k,n);
  const live=a.hud.live;
  a.hud.live=function(...args){
    const start=performance.now();
    try{return live.apply(this,args);}finally{probe.hud=dt(start);}
  };
  const draw=b.draw;
  b.draw=function(...args){
    // finish() draws the terminal pose without a delta before opening the report.
    const terminal=b.tape&&b.tape.time>=b.tape.total;
    if(!probe.phase||(probe.phase==='live'&&(a.paused||!a.review||!(args[1]>0||terminal))))return draw.apply(this,args);
    const f=probe.frame={t:+(b.tape?.time??-1).toFixed(5),raf:a.frame,wall:performance.now(),
      hud:probe.phase==='grid'||terminal?0:probe.hud};
    probe.hud=0;
    if(document.hidden)probe.hidden=true;
    const now=performance.now();
    try{return draw.apply(this,args);}
    finally{
      f.submit=dt(now);
      const info=b.renderer?.info;
      if(info){f.programs=info.programs?.length;f.calls=info.render.calls;f.triangles=info.render.triangles;}
      probe.rows.push(f);probe.frame=null;
    }
  };
}
function device(){
  const a=Folio.app,b=a.board,gl=b.renderer?.getContext(),ext=gl?.getExtension('WEBGL_debug_renderer_info');
  const renderer=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null;
  const backend=!b.active3D()?'2D':!renderer?'unknown':
    /SwiftShader|llvmpipe|Microsoft Basic Render|WARP|software/i.test(renderer)?'software':
    /NVIDIA|AMD|Radeon|Intel|Apple|Adreno|Mali|GeForce/i.test(renderer)?'hardware-reported':'unknown';
  return {version:document.querySelector('.version')?.innerText,renderer,backend,quality:a.settings.quality,
    viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,layers:['world','ground','magic'].map(id=>{
      const c=document.getElementById(id);return [id,c.width,c.height];})};
}
async function measure({from,to,gridFrom,count,full}){
  const a=Folio.app,b=a.board,probe=window.actionProbe;
  const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  probe.phase=null;
  if(count){
    // Position the tape in the same state for every fixed-step comparison.
    a.seekReview(gridFrom);await tick();
    probe.rows=[];
    for(let i=0;i<count;i++){
      await tick();
      const t=gridFrom+i/24;b.tape.seek(t);
      probe.phase='grid';b.draw(t,1/24);probe.phase=null;
    }
  }else{
    const tape=b.tape;
    a.seekReview(from);await tick();
    const start=performance.now();probe.rows=[];probe.phase='live';
    a.frame=start;a.pause();
    while(tape.time<to){
      if(!a.review||a.paused)throw Error('Unexpected stop before end of replay');
      if(performance.now()-start>45000)throw Error('Replay stalled');
      await tick();
    }
    probe.phase=null;
    if(probe.rows.length)probe.rows[0].startDelay=probe.rows[0].wall-start;
    if(full){
      if(probe.hidden||a.review||a.pages.current?.type!=='result'||tape.index!==tape.data.events.length)
        throw Error('Replay did not reach its natural result');
      return probe.rows;
    }
    a.pause();
  }
  if(probe.hidden||!a.review||!a.paused)throw Error('Fixture lost focus or closed');
  return probe.rows;
}
// This optional pass is isolated from live timings, joint sampling and screenshots.
// Inspect actual renderer calls, not scene.children, which retains fallen actors.
async function inspectBoard({shots,death}){
  const a=Folio.app,b=a.board,gl=b.active3D()?b.renderer:null,original=a.settings.arena;
  if(!a.paused||!a.review||window.actionProbe.phase)throw Error('Expected a paused review after timing');
  const oldRender=gl?.render,oldShadows=b.shadows;
  const materials=new Set(),geometries=new Set();
  const frames=[];
  let current=null;
  if(gl)gl.render=function(...args){
    const result=oldRender.apply(this,args);
    if(current){
      current.passes++;
      current.calls+=gl.info.render.calls;
      current.triangles+=gl.info.render.triangles;
    }
    return result;
  };
  b.shadows=function(...args){
    if(!current)return oldShadows.apply(this,args);
    const start=performance.now();
    try{return oldShadows.apply(this,args);}
    finally{current.shadows+=performance.now()-start;current.groundPasses++;}
  };
  try{
    const times=[...new Set([0,...shots,death+.20,death+.405,death+.78,death+1.2,
      b.tape.total*.55,b.tape.total-.2,b.tape.total])].sort((x,y)=>x-y);
    times.push(0);
    for(let pass=1;pass<=2;pass++){
      for(const [i,time] of times.entries()){
        await new Promise(done=>requestAnimationFrame(done));
        if(document.hidden||!a.review||!a.paused)throw Error('Audit lost the review');
        // The setting may redraw a paused board. Keep that refresh separate
        // from the following draw and compare resource counts across courts.
        const arena=['night','snow','fire','dawn','court'][i%5];
        a.setting('arena',arena);
        if(b.weather!==arena)throw Error('Weather not applied: '+arena);
        current={pass,time,arena,shadows:0,groundPasses:0,passes:0,calls:0,triangles:0};
        a.seekReview(time);
        const f=current;current=null;
        f.shadows=Math.round(f.shadows*1000)/1000;
        if(f.groundPasses!==1)throw Error('Expected a single shadow layer at '+time);
        const visible=b.rendered.filter(item=>item.dying!==1);
        f.visible=visible.length;
        if(gl){
          if(f.passes!==1||f.calls!==f.visible)throw Error('Not one draw per visible actor: '+JSON.stringify(f));
          for(const {u} of visible){
            const rig=b.actors.get(u.uid);
            if(!rig?.root.visible)throw Error('Missing mesh '+u.uid+' at '+time);
            const mesh=rig.root.children[0];
            materials.add(mesh.material);geometries.add(mesh.geometry);
          }
          f.programs=gl.info.programs.length;
          f.textures=gl.info.memory.textures;
          f.geometries=gl.info.memory.geometries;
          f.seenMaterials=materials.size;
          f.seenGeometries=geometries.size;
        }else if(b.actors.size)throw Error('2D path retained WebGL meshes');
        frames.push(f);
      }
    }
    return frames;
  }finally{
    if(gl)gl.render=oldRender;
    b.shadows=oldShadows;
    a.setting('arena',original);
  }
}
function auditSummary(rows,models,actors){
  const max=(group,k)=>Math.max(...group.map(f=>f[k]));
  const groups=[1,2].map(id=>rows.filter(r=>r.pass===id));
  assert.equal(groups[0].length,groups[1].length);
  assert.equal(max(rows,'visible'),actors);
  assert(rows.some(r=>r.visible<actors),'Retirement was not sampled');
  assert.equal(new Set(rows.map(r=>r.arena)).size,5);
  const counts=['time','arena','visible','calls','triangles'];
  for(const [i,f] of groups[0].entries())for(const k of counts)
    assert.equal(groups[1][i][k],f[k],'Rewind mismatch: '+k+' at '+f.time);
  const keys=['programs','textures','geometries','seenMaterials','seenGeometries'];
  const peaks=models?groups.map(group=>Object.fromEntries(keys.map(k=>[k,max(group,k)]))):null;
  if(models){
    assert.deepEqual(peaks[1],peaks[0],'Resource counts grew or changed after rewind');
    assert.equal(peaks[1].seenMaterials,actors,'Unexpected material churn while switching scenes');
    assert(peaks[1].seenGeometries<=actors,'Unexpected mesh churn while switching scenes');
    assert.equal(peaks[1].programs,1,'A new shader was compiled for weather or fading');
  }
  return {samples:rows.length,maxCalls:max(rows,'calls'),maxVisible:max(rows,'visible'),peaks,
    shadows:distribution(rows.map(r=>r.shadows)),
    note:'Two paused sweeps of the same replay. Renderer counts are live objects, not memory bytes. Seen counts identify unique objects. Shadows include ground markers and measure synchronous submission only.'};
}
// Handkit's track command demonstrates following named sites at a fixed cadence.
// https://github.com/Ayushmaniar/3d-accurate-hands/tree/main/crates/handkit-cli
// Here the sites come from our own skinned board actors, including the weapons.
// This diagnostic pass is separate from timing. Motion is deliberately sampled
// more often than the contact sheets so a single-frame hand snap isn't hidden.
async function joints(from){
  const a=Folio.app,b=a.board,vec=new THREE.Vector3();
  const round=v=>{
    if(!Number.isFinite(v))throw Error('Invalid joint coordinate');
    return Math.round(v*1e4)/1e4;
  };
  const rigs=b.tape.list.map(u=>{
    const rig=b.actors.get(u.uid),bones=['palmR','palmL','footR','footL','head'];
    return {uid:u.uid,rig,joints:bones.map(n=>[n,rig.root.getObjectByName(n)])};
  });
  function read(t){
    a.seekReview(t);
    const points={};
    for(const {uid,rig,joints} of rigs){
      if(!rig.root.visible)continue;
      const site=points[uid]={};
      for(const [name,bone] of joints){
        vec.setFromMatrixPosition(bone.matrixWorld).project(b.cam);
        site[name]=[round((1+vec.x)*800),round((1-vec.y)*364)];
      }
      for(const [i,[guard,tip]] of (b.bladeEdges(uid)||[]).entries()){
        site['guard'+i]=[round(guard.x),round(guard.y)];
        site['tip'+i]=[round(tip.x),round(tip.y)];
      }
    }
    return points;
  }
  const frames=[];
  for(let i=0;i<=180;i++){
    const t=from+i/60;
    frames.push({t,points:read(t)});
    if(i%4===3)await new Promise(r=>requestAnimationFrame(r));
  }
  for(const i of [100,45,0,160,30,179]){
    const f=frames[i];
    if(JSON.stringify(read(f.t))!==JSON.stringify(f.points))throw Error('Rig differs on rewind at '+f.t);
  }
  return frames;
}
function trackSummary(frames){
  const peak={};let samples=0;
  for(let i=1;i<frames.length;i++){
    const f=frames[i],prev=frames[i-1].points;
    for(const [uid,sites] of Object.entries(f.points))for(const [name,p] of Object.entries(sites)){
      const old=prev[uid]?.[name];if(!old)continue;
      const family=name.replace(/[LR0-9]+$/,'');
      const delta=Math.hypot(p[0]-old[0],p[1]-old[1]);
      if(!peak[family]||peak[family].px<delta)peak[family]={uid,name,t:f.t,px:delta};
      samples++;
    }
  }
  for(const p of Object.values(peak)){p.px=ms(p.px);p.t=ms(p.t);}
  return {samples,frames:frames.length,step:1/60,largestStep:peak};
}
async function run(browser,file,index,key){
  const spec=scenes[key],tag=String(index+1)+'-'+key;
  const ctx=await browser.newContext({offline:true,viewport:{width:1600,height:900},deviceScaleFactor:1,
    reducedMotion:'no-preference'});
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('requestfailed',r=>errors.push(r.url().slice(0,100)));
  const settle=()=>p.evaluate(async()=>{
    await document.fonts.ready;
    await Promise.all([...document.images].map(i=>i.decode()));
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  });
  try{
    await p.goto(pathToFileURL(path.resolve(file)).href);
    await p.waitForSelector('#splash',{state:'hidden'});
    await p.evaluate(install,quality);
    const cp=await p.evaluate(spec.fixture.setup);
    await settle();
    const {replay,models}=await p.evaluate(spec.fixture.finish,cp);
    const hash=crypto.createHash('sha256').update(JSON.stringify(replay)).digest('hex');
    assert.equal(hash,spec.digest,'reference replay changed');
    for(const side of [0,1])assert.equal(replay.fighters.filter(u=>u.side===side).length,spec.n);
    const first=replay.events.find(e=>e.type==='death');
    assert.deepEqual([first.t,first.uid],spec.first);
    const casts=replay.events.filter(e=>e.type==='cast');
    const burst=casts.filter(e=>e.t>=1.75&&e.t<=2.35);
    if(key==='crowd'){
      assert.equal(new Set(burst.map(e=>e.uid)).size,14);
      assert.equal(new Set(burst.map(e=>e.fx)).size,9);
    }
    const env=await p.evaluate(device);
    assert.equal(models,quality!=='lite','Requested rendering path unavailable');
    if(gpu==='software'&&models)assert.equal(env.backend,'software');
    const source=path.relative(path.resolve(__dirname,'../..'),path.resolve(file));
    const report={tag,source,browser:browser.version(),env,replay:{hash,seconds:replay.time,
      fighters:replay.fighters.length,events:replay.events.length,casts:casts.length,first},
      metadata:'Timings in milliseconds, tape positions in seconds. RAF and wall are live callback intervals. Submit is synchronous board.draw including nested passes. HUD is separate. No display FPS or GPU completion inferred.',trials:[]};
    const rows={cold:await p.evaluate(()=>{
      const before=actionProbe.rows;actionProbe.phase=null;
      Folio.app.replay();Folio.app.seekReview(0);return before;
    }),live:[]};
    report.cold=describe(rows.cold,false);
    await settle();
    const playback=full?{from:0,to:await p.evaluate(()=>Folio.app.board.tape.total),full}:
      {from:spec.from,to:spec.to,full};
    report.playback=playback;
    for(let i=0;i<trials;i++){
      const live=await p.evaluate(measure,playback);
      assert(live.length>=3);assert(live.at(-1).t>=playback.to-.00001);
      if(full){
        await settle();
        await p.evaluate(()=>{Folio.app.replay();Folio.app.seekReview(0);});
        await settle();
      }
      rows.live.push(live);
      const d=describe(live,true);d.firstCallbackDelay=ms(live[0].startDelay);
      const firstFade=live.filter(f=>f.t>=first.t+.38&&f.t<=first.t+.54);
      d.firstFade=firstFade.length?{submit:distribution(firstFade.map(r=>r.submit)),
        models:distribution(firstFade.map(r=>r.models))}:null;
      report.trials.push(d);
    }
    if(grid){
      rows.grid=await p.evaluate(measure,{gridFrom:spec.gridFrom,count:grid});
      assert.equal(rows.grid.length,grid);
      report.grid={from:spec.gridFrom,step:1/24,...describe(rows.grid,false)};
    }
    if(track){
      const frames=await p.evaluate(joints,spec.gridFrom);
      report.track=trackSummary(frames);
      fs.writeFileSync(path.join(out,tag+'-joints.json'),JSON.stringify(frames));
    }
    if(shots){
      const pixels=[],boardHashes=[];
      for(const t of [...spec.shots,spec.shots[2]]){
        await p.evaluate(t=>Folio.app.seekReview(t),t);
        await settle();
        const filename=tag+'-'+t.toFixed(2)+(pixels.length===spec.shots.length?'-rewind':'')+'.png';
        const png=await p.screenshot({path:path.join(out,filename)});
        if(t===spec.shots[2]){
          // Hash the pixels from the exact retained pair. A second, clipped
          // screenshot can invalidate raster tiles or sample a later UI tick.
          const rgb=await require('sharp')(png).extract({left:245,top:64,width:1110,height:553})
            .removeAlpha().raw().toBuffer();
          boardHashes.push(crypto.createHash('sha256').update(rgb).digest('hex'));
        }
        pixels.push(filename);
      }
      report.shots=pixels;
      report.rewind={time:spec.shots[2],format:'RGB8',rect:[245,64,1110,553],boardHashes,identical:boardHashes[0]===boardHashes[1]};
    }
    if(audit){
      rows.audit=await p.evaluate(inspectBoard,{shots:spec.shots,death:first.t});
      report.audit=auditSummary(rows.audit,models,replay.fighters.length);
    }
    const after=await p.evaluate(()=>JSON.stringify(Folio.app.game.replay));
    assert.equal(crypto.createHash('sha256').update(after).digest('hex'),hash);
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(out,tag+'-samples.json'),JSON.stringify(rows));
    fs.writeFileSync(path.join(out,tag+'.json'),JSON.stringify(report,null,2)+'\n');
    const compact=s=>[s.p50,s.p95,s.max];
    console.log(JSON.stringify({tag,backend:env.backend,version:env.version,hash:hash.slice(0,12),
      coldSlowest:report.cold.submit.max,playback,rewind:report.rewind?.identical,
      live:report.trials.map(t=>({frames:t.submit.n,raf:compact(t.raf),over20:t.raf.over20,
        over33:t.raf.over33,startDelay:t.firstCallbackDelay,submit:compact(t.submit),slowestAt:t.slowest[0].t,
        programs:t.programs,fadeMax:t.firstFade?.models.max})),
      grid:report.grid&&{submit:compact(report.grid.submit),fx:compact(report.grid.fx),models:compact(report.grid.models)},
      audit:report.audit&&{samples:report.audit.samples,maxCalls:report.audit.maxCalls,
        peak:report.audit.peaks?.[1],shadows:compact(report.audit.shadows)}}));
    return report;
  }finally{await ctx.close();}
}
(async()=>{
  const opts=gpu==='software'?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:[];
  const reports=[];
  for(const key of Object.keys(scenes)){
    if(scene!=='both'&&scene!==key)continue;
    for(const [index,file] of files.entries()){
      // A fresh browser for every build AND scene. Reusing a browser process
      // would silently warm GPU raster caches for the second build.
      const browser=await chromium.launch({channel:'chrome',headless:true,args:opts});
      try{reports.push(await run(browser,file,index,key));}
      finally{await browser.close();}
    }
    const same=reports.filter(r=>r.tag.endsWith('-'+key));
    for(const r of same.slice(1)){
      assert.equal(r.env.backend,same[0].env.backend,'Incomparable rendering paths');
      assert.equal(r.env.renderer,same[0].env.renderer,'Different renderers');
      assert.equal(r.replay.hash,same[0].replay.hash,'Mismatched combat events');
    }
  }
  console.log('Verified',reports.length,'runs. Reports in',out);
})().catch(e=>{console.error(e);process.exitCode=1;});
