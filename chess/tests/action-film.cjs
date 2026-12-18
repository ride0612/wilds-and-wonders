// Capture production HTML in an offline Chrome profile at 60 samples/sec.
// node chess/tests/action-film.cjs [index.html] [--proof] [--out=folder]
// No interpolation, compositing, external sounds or modified character poses.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const args=process.argv.slice(2),proof=args.includes('--proof'),audioOnly=args.includes('--sound');
const source=path.resolve(args.find(x=>!x.startsWith('--'))||path.join(__dirname,'../index.html'));
const out=path.resolve(args.find(x=>x.startsWith('--out='))?.slice(6)||path.join(__dirname,'../../.build/chess/film'));
fs.mkdirSync(out,{recursive:true});
const fps=60;
const expected=['def6f6e13efc6f88102b4ecf10a0ea7d571f11e447f69f1c4714e425232b49f7',
  'ede6cfee4540bb43bc8cae6f29ec616418bb28311c70e68405fbaccc18d9f6e7'];
// Bout, in, out, in-game playback speed, camera (0 wide, 1 group,
// 2 event, UID actor, HUD regular battle review), and optional court.
// All times use replay seconds. Change the light only on a film cut.
const cuts=[
  [1,0,1.4,0.5,'B8','dawn'],
  [1,1.4,3.9,1,1,'night'],
  [1,5.2,6.6,1,'A24'],
  [1,6.6,8.3,0.5,2],
  [0,0.1,1.65,1,'HUD','fire'],
  [0,1.65,3.1,0.5,'B12','fire'],
  [0,3.1,4.92,1,'B16'],
  [0,5.45,6.95,0.5,'A1','court'],
  [0,7.3,8.9,1,1],
  [1,23.85,25.5,0.5,'A9','snow'],
  [0,9.9,11.3,0.5,'A15','fire'],
  [0,11.3,13.4,1,1],
  [0,13.4,15.1,1,2,'dawn'],
  [0,15.1,18.22,1,1],
  [0,18.22,19.05,1,1]
];
const length=cut=>Math.round((cut[2]-cut[1])*fps/cut[3]);
const frames=cuts.reduce((n,c)=>n+length(c),0);
const pad=n=>String(n).padStart(5,'0');
async function setScene([bout,start,end,rate,view,plate]){
  const a=Folio.app,t=a.theatre;
  if(view!=='HUD'){
    if(!t.demo)t.enter(bout);
    if(t.which!==bout)t.start(bout);
    t.lock=null;t.tracking=typeof view==='number'?view:1;
    // Select a locked shot on the cut, before resuming playback. A click
    // while playing normally eases between shots for up to 880 ms.
    t.seek(start,false);t.rate=rate;
    if(typeof view==='string')t.follow(view);
    if(plate&&(!await t.chooseScene(plate)||a.board.weather!==plate))throw Error('Scene '+plate+' unavailable');
    t.draw();
  }
  return a.board.tape.data;
}
function frame({time,hud}){
  const a=Folio.app,t=a.theatre,b=a.board;
  b.tape.seek(time);
  if(hud){a.hud.live(true);b.draw(a.clock);}
  else{
    t.end=b.tape.time>=b.tape.total;
    t.still=t.end;t.draw();
  }
  return b.lens;
}
// OfflineAudioContext uses the same sound bank, voice limits, stereo placement,
// room response and score scheduler. Only the audio clock itself is virtual.
async function soundtrack({list,data,cameras,frames,fps}){
  const sr=48000, samples=sr*frames/fps;
  const render=new OfflineAudioContext(2,samples,sr);
  let time=0,pulse;
  Object.defineProperties(render,{currentTime:{get:()=>time},resume:{value:()=>{}},close:{value:()=>{}}});
  window.AudioContext=function(){return render;};
  window.setInterval=fn=>{pulse=fn;return 0;};
  const sound=new Folio.Sound();
  sound.mix({music:.4,effects:.63,muted:false});sound.scene('combat');sound.unlock();
  if(!pulse)throw Error('Cannot render Web Audio');
  const cues={},bus={sfx(name,pan){cues[name]=(cues[name]||0)+1;sound.sfx(name,pan);}};
  let i=0,tape,prev;
  for(const [bout,start,end,rate,view] of list){
    if(!tape||prev!==bout||Math.abs(start-tape.time)>.026){
      tape=new Folio.Tape(data[bout]);
      if(start>0)tape.seek(start-.00001);
    }
    prev=bout;
    const n=Math.round((end-start)*fps/rate);
    for(let k=0;k<n;k++,i++){
      time=i/fps;
      if(i%5===0)pulse();
      const done=tape.time>=tape.total;
      tape.seek(start+k*rate/fps,(e,u,pos)=>Folio.combatCue(bus,e,u,pos,cameras[i]));
      if(!done&&tape.time>=tape.total&&tape.data.winner>=0)bus.sfx(tape.data.winner===0?'win':'loss');
    }
  }
  if(i!==frames)throw Error('Audio and video length differ');
  const buffer=await render.startRendering(),channels=[buffer.getChannelData(0),buffer.getChannelData(1)];
  let peak=0,power=0,diff=0;
  for(let j=0;j<samples;j++){
    const x=channels[0][j],y=channels[1][j];
    peak=Math.max(peak,Math.abs(x),Math.abs(y));power+=x*x+y*y;diff+=(x-y)**2;
  }
  const rms=Math.sqrt(power/(samples*2)),stereo=Math.sqrt(diff/samples);
  if(!(peak>0&&rms>.002&&peak<=.96&&stereo>.002))throw Error('Bad stereo mix');
  const pcm=new Int16Array(samples*2),gain=Math.min(3,.87/peak);
  for(let j=0;j<samples;j++){
    const v=Math.min(1,j/(sr*.016),(samples-1-j)/(sr*.42))*gain*32767;
    pcm[2*j]=Math.round(channels[0][j]*v);pcm[2*j+1]=Math.round(channels[1][j]*v);
  }
  const bytes=new Uint8Array(pcm.buffer);
  let s='';
  for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return {base64:btoa(s),rms,peak,stereo,gain,sr,samples,cues};
}
function wave(bytes,rate){
  const b=Buffer.alloc(44);b.write('RIFF');b.write('WAVEfmt ',8);b.write('data',36);
  for(const [at,val] of [[4,bytes.length+36],[16,16],[24,rate],[28,rate*4],[40,bytes.length]])b.writeUInt32LE(val,at);
  for(const [at,val] of [[20,1],[22,2],[32,4],[34,16]])b.writeUInt16LE(val,at);
  return Buffer.concat([b,bytes]);
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  const p=await browser.newPage({offline:true,viewport:{width:1920,height:1080},reducedMotion:'no-preference'});
  const errors=[],data=[],cameras=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('requestfailed',r=>errors.push(r.url().slice(0,120)));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180));});
  const settle=()=>p.evaluate(async()=>{
    await document.fonts.ready;
    await Promise.all([...document.images].map(i=>i.decode()));
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  });
  const shot=name=>p.screenshot({type:'jpeg',quality:96,path:path.join(out,name+'.jpg')});
  try{
    await p.goto(pathToFileURL(source).href);await p.waitForSelector('#splash',{state:'hidden'});
    await p.evaluate(async()=>{
      const a=Folio.app;
      a.setting('motion',true);a.setting('quality','high');a.setting('timed',false);
      // No input gesture, so Chrome has not unlocked any realtime audio.
      // Replace RAF advancement only. All frames read the production tape.
      a.loop=()=>{};
      await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
    });
    await settle();if(proof)await shot('title');
    let count=0,mode='home';
    for(const [ci,cut] of cuts.entries()){
      const [bout,start,end,speed,view]=cut,hud=view==='HUD';
      const n=length(cut);
      if(hud){
        const fixture=require(bout?'./three-v-three.cjs':'./crowd-fixture.cjs');
        await p.evaluate(plate=>{Folio.app.home();Folio.app.setting('arena',plate);},cut[5]);
        const saved=await p.evaluate(fixture.setup);await p.evaluate(fixture.finish,saved);
        await p.evaluate(()=>Folio.app.replay());
      }else if(mode==='HUD')await p.evaluate(()=>Folio.app.home());
      mode=hud?'HUD':'theatre';
      const replay=await p.evaluate(setScene,cut);
      assert.equal(createHash('sha256').update(JSON.stringify(replay)).digest('hex'),expected[bout]);
      data[bout]=replay;
      assert(await p.evaluate(()=>!!Folio.app.board.active3D()));
      await settle();
      const ids=proof?new Set([0,Math.floor(n*.33),Math.floor(n*.6),n-1]):null;
      for(let k=0;k<n;k++,count++){
        if(proof&&!ids.has(k))continue;
        const time=start+k*speed/fps;
        if(!audioOnly){
          cameras[count]=await p.evaluate(frame,{time,hud});
          await shot(proof?'cut-'+String(ci).padStart(2,'0')+'-'+time.toFixed(3):'frame-'+pad(count));
        }
      }
      console.log(ci,view,start,end,count,'/',frames);
    }
    assert.equal(count,frames);assert.deepEqual(errors,[]);
    if(proof)return;
    const report=path.join(out,'timeline.json');
    const lenses=audioOnly?JSON.parse(fs.readFileSync(report)).cameras:cameras;
    assert.equal(lenses.length,count);
    const {base64,...stats}=await p.evaluate(soundtrack,{list:cuts,data,cameras:lenses,frames,fps});
    const bytes=Buffer.from(base64,'base64');assert.equal(bytes.length,stats.samples*4);
    fs.writeFileSync(path.join(out,'audio.wav'),wave(bytes,stats.sr));
    fs.writeFileSync(report,JSON.stringify({frames,fps,duration:frames/fps,cuts,stats,cameras:lenses}));
    assert.deepEqual(errors,[]);
    console.log('Captured',frames,'at',fps,'fps, seconds',frames/fps,stats);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
