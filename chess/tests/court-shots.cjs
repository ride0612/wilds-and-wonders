// Reproduce screenshots of the shipping game. Output is review material.
// No player profiles and no hardware-dependent framerate assertions.
'use strict';
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const out=path.resolve(process.argv[3]||path.join(__dirname,'../../.build/chess/v15/screens'));
const url=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../index.html'))).href;
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  const p=await b.newPage({viewport:{width:1600,height:900},offline:true,reducedMotion:'no-preference'}),errors=[];
  p.on('pageerror',e=>errors.push(e.stack));
  p.on('requestfailed',r=>errors.push(r.url().slice(0,130)));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180));});
  p.setDefaultTimeout(12000);
  const shot=async name=>{
    await p.mouse.move(3,7);
    await p.evaluate(async()=>{
      await Promise.all([...document.images].map(i=>i.decode()));
      await document.fonts.ready;
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    });
    await p.waitForTimeout(260);
    await p.screenshot({path:path.join(out,name+'.jpg'),type:'jpeg',quality:94});
    console.log(name);
  };
  try{
    await p.goto(url);await p.waitForSelector('#splash',{state:'hidden'});
    await p.evaluate(async()=>{
      const a=Folio.app;a.setting('quality','high');a.setting('motion',true);
      a.loop=()=>{};a.save=()=>{};
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    });
    await p.waitForTimeout(600);await shot('title');
    for(const [id,focus,name] of [['wolf','field','study'],['wolf','near','wolf'],['moon','near','moon'],['frost','full','gallery'],['oak','compare','art']]){
      await p.evaluate(async({id,focus})=>{
        const a=Folio.app;
        a.pages.close();a.pages.open(focus==='compare'?'compare':'model',{id});
        if(focus==='compare')return;
        const g=a.pages.gallery;
        if(!g.rig.root.children[0].geometry.userData.carved)throw Error(id+' missing relief');
        g.focus(focus);
        if(focus==='field')await g.scenery('snow');
        g.age=1.75;g.frame(g.age,0);
      },{id,focus});
      await shot(name);
    }
    await p.evaluate(()=>{const a=Folio.app;a.pages.close();a.theatre.enter(0);});
    assert(await p.evaluate(()=>!!Folio.app.board.active3D()));
    for(const [bout,time,track,actor,plate,label] of [
      [0,2.4,1,null,'fire','fire'],[0,2.0,1,null,'night','thunder'],
      [1,7.55,2,null,'night','duel'],[1,24.75,1,'A9','snow','snowcut']]){
      await p.evaluate(async({bout,time,track,actor,plate})=>{
        const a=Folio.app,t=a.theatre;
        if(t.which!==bout)t.start(bout);
        t.lock=null;t.tracking=track;t.still=true;t.seek(time,true);
        if(actor)t.follow(actor);
        if(!await t.chooseScene(plate))throw Error('No '+plate);
        t.draw();t.sync(true);
      },{bout,time,track,actor,plate});
      await shot(label);
    }
    await p.evaluate(()=>Folio.app.theatre.close());
    await p.evaluate(()=>{const a=Folio.app;a.start('story','female','normal',77);a.act('skip');});
    await shot('first');
    for(const [group,plate] of [[3,'night'],[9,'snow']]){
      const fixture=require(group===3?'./three-v-three.cjs':'./crowd-fixture.cjs');
      await p.evaluate(k=>{const a=Folio.app;a.home();a.setting('arena',k);},plate);
      const data=await p.evaluate(fixture.setup);
      if(group===9)await shot('snow');
      await p.evaluate(fixture.finish,data);
      if(group===3)await shot('last-hit');
      await p.evaluate(group=>{
        const a=Folio.app;
        if(group===9)a.setting('arena','fire');
        a.replay();a.pause();a.seekReview(group===3?7.55:2.4);a.hud.live(true);
      },group);
      if(group===3)await p.locator('#reelList button').first().click();
      await shot(group===3?'replay':'strike');
    }
    await p.evaluate(()=>{
      const C=Folio,a=C.app,g=C.newGame({seed:2});
      a.home();a.setting('arena','auto');
      for(let i=0;i<80&&g.phase!=='draft';i++){
        const action={prepare:'start',combat:'finish',result:'next',augment:'pick'}[g.phase];
        if(!action||!C.act(g,action,0).ok)throw Error('Unexpected round '+g.phase);
      }
      if(g.phase!=='draft')throw Error('Missing draft');
      a.enter(g);
    });
    await shot('draft');
    assert.deepEqual(errors,[]);
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
