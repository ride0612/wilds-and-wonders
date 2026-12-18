// Same fixture, recorded camera and pixel crop in both versions. Pass the
// older build first. Output is private material for a side-by-side review.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const args=process.argv.slice(2),sources=args.filter(x=>!x.startsWith('--'));
assert(sources.length===2,'node chess/tests/action-compare.cjs older/index.html chess/index.html [--proof] [--out=folder]');
const dest=path.resolve(args.find(x=>x.startsWith('--out='))?.slice(6)||path.join(__dirname,'../../.build/chess/comparison'));
const proof=args.includes('--proof');
const shots=[
  {name:'雪花双戒',plate:'night',players:3,start:6.15,x:655,y:359,hit:7.55},
  {name:'雷击断招',plate:'fire',players:9,start:1,x:258,y:338,hit:2.35},
  {name:'风雪山神庙',plate:'snow',players:3,start:23.2,x:375,y:204,track:183,hit:24.75},
  {name:'轻功落步',plate:'dawn',players:3,start:0,x:670,y:91,pan:264,hit:.55},
  {name:'轻量双刀',plate:'court',players:3,start:6.15,x:655,y:359,hit:7.55,lite:true}
];
const fps=60,frames=144;
const expected={3:'ede6cfee4540bb43bc8cae6f29ec616418bb28311c70e68405fbaccc18d9f6e7',
  9:'def6f6e13efc6f88102b4ecf10a0ea7d571f11e447f69f1c4714e425232b49f7'};
const errors=[],versions=[];
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  try{
    for(const [version,source] of sources.entries()){
      const dir=path.join(dest,version?'after':'before');
      fs.mkdirSync(dir,{recursive:true});
      const p=await browser.newPage({offline:true,viewport:{width:1600,height:900},deviceScaleFactor:2,reducedMotion:'no-preference'});
      p.on('pageerror',e=>errors.push(e.message));
      p.on('requestfailed',r=>errors.push(r.url().slice(0,100)));
      p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,140));});
      await p.goto(pathToFileURL(path.resolve(source)).href);
      await p.waitForSelector('#splash',{state:'hidden'});
      versions.push(await p.evaluate(async()=>{
        const a=Folio.app;
        a.setting('motion',true);a.setting('muted',true);a.setting('quality','high');a.setting('arena','night');
        a.loop=()=>{};
        await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
        return document.querySelector('.version span').textContent;
      }));
      for(const [i,shot] of shots.entries()){
        const {replay,models,weather}=await p.evaluate(async s=>{
          const a=Folio.app,t=a.theatre,b=a.board;
          a.setting('quality',s.lite?'lite':'high');
          const bout=s.players===3?1:0;
          if(!t.active)t.enter(bout);
          else t.start(bout);
          t.tracking=0;t.seek(s.start);
          if(b.weather!==s.plate)await t.chooseScene(s.plate);
          await document.fonts.ready;
          await Promise.all([...document.images].map(i=>i.decode()));
          await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
          return {replay:b.tape.data,models:!!b.active3D(),weather:b.weather};
        },shot);
        assert.equal(models,!shot.lite,'Unexpected renderer');
        assert.equal(weather,shot.plate);
        assert.equal(createHash('sha256').update(JSON.stringify(replay)).digest('hex'),expected[shot.players]);
        if(shot.lite)await p.evaluate(async start=>{
          // Resolve each direction needed in the clip before a paused capture.
          const a=Folio.app,b=a.board;
          for(let k=0;k<=48;k++)a.theatre.seek(start+k/20);
          const poses=b.cels?[...b.cels.sheets.values()]:[];
          await Promise.all([...poses.map(s=>s.loading),...Object.values(b.sprites).map(i=>i.decode())]);
          if(poses.some(s=>!s.ready))throw Error('Lite poses missing');
          await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
        },shot.start);
        const {x,y}=shot,clip={x,y,width:480,height:432};
        const head=Math.round((shot.hit-shot.start)*fps);
        for(let j=0;j<frames;j++){
          if(proof&&j!==0&&j!==head&&j!==frames-1&&![15,24,42,69,111,129].includes(j))continue;
          const time=shot.start+j/fps;
          if(shot.pan){
            const q=Math.max(0,Math.min(1,(time-.145)/.46));
            clip.y=y+Math.round(shot.pan*q*q*(3-2*q));
          }
          if(shot.track){
            const q=Math.max(0,Math.min(1,(time-24.97)/.57));
            clip.x=x+Math.round(shot.track*q*q*(3-2*q));
          }
          const actual=await p.evaluate(t=>{
            const a=Folio.app;a.theatre.seek(t);
            return a.board.tape.time;
          },time);
          assert.equal(actual,time);
          const pathOut=path.join(dir,String(i*frames+j).padStart(4,'0')+'.jpg');
          await p.screenshot({path:pathOut,clip,type:'jpeg',quality:96});
        }
        console.log(versions.at(-1),i,shot.name);
      }
      await p.close();
    }
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(dest,'shots.json'),JSON.stringify({shots,fps,frames,expected,versions},null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
