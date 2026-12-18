'use strict';
// Verify actual lightweight/GL-loss frames, their projected weapons and clocks.
// Optional --out=dir records clean 1600 × 900 game views for inspection.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const args=process.argv.slice(2);
const src=path.resolve(args.find(x=>!x.startsWith('--'))||path.join(__dirname,'../index.html'));
const out=args.find(x=>x.startsWith('--out='))?.slice(6);
if(out)fs.mkdirSync(out,{recursive:true});
function directions(){
  const C=Folio,tape=C.app.board.tape;
  const totals={poses:0,oldError:0,error:0,oldTurns:0,turns:0,oldPeak:0,peak:0};
  const step=(a,b)=>Math.abs(180-Math.abs(Math.abs(a-b)-180));
  for(const u of tape.list){
    let prior=null;
    for(let i=0;i<=tape.total*60;i++){
      const f=tape.motionAt(u,i/60);
      if(f.dying>=0)break;
      const sign=C.Cels.flipped(f)?-1:1;
      const old=(Math.cos(f.yaw)<0?148:32)*sign;
      const key=C.Cels.key(u.id,f.yaw),yaw=sign*({front:32,side:90,back:148})[key.split('-').at(-1)];
      const target=Math.atan2(Math.sin(f.yaw),Math.cos(f.yaw))*180/Math.PI;
      totals.oldError+=step(old,target);totals.error+=step(yaw,target);totals.poses++;
      if(!C.sheets[key])throw Error('View '+key+' unavailable');
      if(prior){
        const before=step(prior.old,old),next=step(prior.yaw,yaw);
        if(before>100)totals.oldTurns++;
        if(next>100)totals.turns++;
        totals.oldPeak=Math.max(totals.oldPeak,before);
        totals.peak=Math.max(totals.peak,next);
      }
      prior={old,yaw};
    }
  }
  for(const k of ['oldError','error'])totals[k]=Number((totals[k]/totals.poses).toFixed(3));
  return totals;
}
// Delay compressed textures until after a real paused seek. The pawn should
// show immediately and be replaced without a user click or another draw call.
async function delayedDecode(){
  const a=Folio.app,b=a.board,stage=a.theatre,create=window.createImageBitmap;
  let release;
  const ready=new Promise(ok=>{release=ok;});
  const settle=()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
  window.createImageBitmap=async(...args)=>{await ready;return create.apply(window,args);};
  try{
    stage.enter(1);stage.seek(.55);
    const t=b.tape.time;
    const sheets=[...b.cels.sheets.values()];
    if(!sheets.length)throw Error('No pending sheets');
    await Promise.all(Object.values(b.sprites).map(img=>img.decode()));
    await settle();
    const missing=()=>b.rendered.filter(f=>f.dying!==1&&!f.cel).length;
    if(missing()!==6||sheets.some(s=>s.ready))throw Error('Expected six fallback pawns');
    const before=b.rendered;
    release();await Promise.all(sheets.map(s=>s.loading));await settle();
    if(b.tape.time!==t||!stage.still||missing()||b.rendered===before)
      throw Error('Delayed decode failed to replace the six pawns while paused');
    return [t,b.rendered.length,sheets.length];
  }finally{release();window.createImageBitmap=create;stage.close();}
}
function readiness(){
  const b=Folio.app.board;
  return b.cels?.sheets.size>0&&[...b.cels.sheets.values()].every(s=>s.ready);
}
function frame(){
  const C=Folio,a=C.app,b=a.board,t=b.tape.time;
  a.theatre.draw();
  const visible=b.rendered.filter(f=>!f.bench&&f.dying!==1);
  let checked=0;
  const poses=visible.map(f=>{
    const {u}=f,s=b.cels.slots.get(u.uid);
    if(!s||s.canvas!==f.cel)throw Error('Missing animation '+u.id);
    const view=C.sheets[s.id];
    if(!view||!view[s.a]||!view[s.b]||!(s.q>=0&&s.q<=1))throw Error('Bad pose '+u.id);
    const edges=b.bladeEdges(u.uid),past=b.bladeEdges(u.uid,t);
    if(JSON.stringify(past)!==JSON.stringify(edges))throw Error('Current edge differs from seek');
    const expected=Math.cos(f.yaw);
    if(s.id!==u.id+(expected>Math.cos(61*Math.PI/180)?'-front':expected<-Math.cos(61*Math.PI/180)?'-back':'-side'))throw Error('Wrong direction');
    const h=Math.sin(f.yaw)<0?-1:1;
    const xyz=i=>(view[s.a][i]*(1-s.q)+view[s.b][i]*s.q)*f.size/(16*C.Cels.density);
    for(const [j,p] of (edges||[]).flat().entries()){
      const i=6+j*2;
      if(Math.abs(p.x-f.x-h*xyz(i))>1e-5||Math.abs(p.y-f.y+f.lift-xyz(i+1))>1e-5)throw Error('Tip outside cel');
      checked++;
    }
    return [u.uid,s.id,s.a,s.b,s.q,edges,s.weather];
  });
  if(!poses.length||b.actors.size||b.active3D())throw Error('Expected 2D actors only');
  return {poses,checked};
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  const errors=[];
  try{
    const p=await browser.newPage({offline:true,viewport:{width:1600,height:900}});
    p.on('pageerror',e=>errors.push(e.message));
    p.on('requestfailed',r=>errors.push(r.url().slice(0,90)));
    await p.goto(pathToFileURL(src).href);
    await p.waitForSelector('#splash',{state:'hidden'});
    const profile=await p.evaluate(()=>{
      const a=Folio.app;a.save=()=>{};a.loop=()=>{};
      a.setting('motion',true);a.setting('quality','lite');a.setting('muted',true);
      a.theatre.enter(1);a.theatre.seek(0);
      return JSON.stringify(localStorage);
    });
    for(const [n,times] of [[1,[0,.3,.55,.73,.94,1.05,1.4,1.99,6.62,7.22,7.46,7.55,7.68,7.9,8.08,24.75]],
      [0,[0,.2,.55,1,1.35,2.14,2.35,2.40,2.58,2.6,2.78,3.02,4.1,5.67,6.17]]]){
      if(n===0)await p.evaluate(()=>Folio.app.theatre.start(0));
      const headings=await p.evaluate(directions);
      assert(headings.oldTurns>0&&headings.turns===0&&headings.peak<=64);
      assert(headings.error<headings.oldError);
      console.log('At 60 Hz on the same tape, two angles vs. three',headings);
      const states=new Map(),kinds=new Set();
      let guards=0;
      for(const time of times){
        await p.evaluate(t=>Folio.app.theatre.seek(t),time);
        await p.waitForFunction(readiness);
        const snap=await p.evaluate(frame);
        guards+=snap.checked;states.set(time,snap);
        for(const [uid,id,a,b,q] of snap.poses)kinds.add([id,a,b,q].join('/'));
        if(out)await p.screenshot({type:'jpeg',quality:96,path:path.join(out,'lite-'+(n?3:9)+'-'+time.toFixed(2)+'.jpg')});
      }
      assert(guards>=2*times.length);
      assert(kinds.size>times.length*2);
      for(const time of times.slice().reverse()){
        await p.evaluate(t=>Folio.app.theatre.seek(t),time);
        assert.deepEqual(await p.evaluate(frame),states.get(time),'Rewind at '+time);
      }
      if(n===1){
        // The theatre's close camera changes projection only. The six
        // fighters must keep the same cel poses and weapon coordinates.
        await p.evaluate(()=>{const t=Folio.app.theatre;t.tracking=2;t.seek(7.55);});
        await p.waitForFunction(readiness);
        assert.deepEqual(await p.evaluate(frame),states.get(7.55),'Duel close-up');
        assert(await p.evaluate(()=>Folio.app.board.lens?.zoom>1.3));
        if(out)await p.screenshot({type:'jpeg',quality:96,path:path.join(out,'lite-close.jpg')});
        await p.evaluate(()=>{Folio.app.theatre.tracking=1;});
      }
      const resource=await p.evaluate(()=>{
        const b=Folio.app.board,s=[...b.cels.sheets.values()];
        return {sheets:s.length,slots:b.cels.slots.size,decodedMB:(s.reduce((n,i)=>n+i.image.width*i.image.height,0)*4/1048576).toFixed(1)};
      });
      assert.equal(resource.slots,n===1?6:18);
      console.log(n?3:9,'per side,',states.size,'times x2,',guards,'registered endpoints,',kinds.size,'sampled poses',resource);
    }
    assert.equal(await p.evaluate(()=>{
      const a=Folio.app;a.theatre.close();
      if(a.board.cels||a.board.tape)throw Error('Temporary canvas retained after leaving');
      return JSON.stringify(localStorage);
    }),profile);
    console.log('Paused decode from fallback',await p.evaluate(delayedDecode));
    assert.equal(await p.evaluate(()=>JSON.stringify(localStorage)),profile);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
