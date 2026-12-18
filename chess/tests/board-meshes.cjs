'use strict';
// Mesh lifetime tests, including actual GPU context loss and sprite fallback.
// Usage: node chess/tests/board-meshes.cjs [path/to/offline.html]
const assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
require('../vendor/three.js');require('../src/roster.js');require('../src/figures.js');
const C=globalThis.Folio;
const pool=new C.BoardMeshes(1100000),retired=new Set(),built=new Set();
function spawn(id,detail=false){
  const rig=C.figure(id,{pool,detail}),mesh=rig.root.children[0],g=mesh.geometry;
  if(!built.has(g)){
    built.add(g);
    g.addEventListener('dispose',()=>{assert(!retired.has(g));retired.add(g);});
  }
  assert(!retired.has(g));
  return {rig,mesh,g};
}
const one=spawn('wolf'),other=spawn('wolf');
assert.equal(one.g,other.g);
assert.notEqual(one.mesh.material,other.mesh.material);
assert.notEqual(one.mesh.skeleton,other.mesh.skeleton);
one.rig.pose({cast:.45});
one.rig.dispose();assert.equal(pool.idle.size,0);
other.rig.dispose();assert.equal(pool.idle.size,1);
const again=spawn('wolf');
assert.equal(one.g,again.g);
assert.notEqual(one.mesh.skeleton,again.mesh.skeleton);
assert.notEqual(one.mesh.material,again.mesh.material);
assert.equal(pool.bytes,0);
const portrait=spawn('wolf',true);
portrait.rig.dispose();
assert(retired.has(portrait.g),'a gallery exhibit never enters the board reserve');
for(const id of C.ids){
  const v=spawn(id);
  v.rig.pose({cast:.5});v.rig.dispose();v.rig.dispose();
  assert(pool.bytes>=0&&pool.bytes<=pool.limit);
  assert(!retired.has(again.g));
}
assert(retired.size>10);
again.rig.dispose();pool.clear();pool.clear();
assert.deepEqual([pool.bytes,pool.live.size,pool.idle.size,retired.size],[0,0,0,built.size]);

const src=path.resolve(process.argv[2]||path.join(__dirname,'../index.html'));
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:960,height:540},offline:true,reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(src).href);await page.waitForSelector('#splash',{state:'hidden'});
    const stats=await page.evaluate(()=>{
      const C=Folio,a=C.app,b=a.board,g=C.newGame({seed:8}),team=g.players[0],distinct=new Set(),geos=new Set();
      a.setting('quality','normal');a.setting('muted',true);a.save=()=>{};
      a.enter(g);
      const formations=[['wolf','thorn','oak','frost','moon','arrow'],['forge','halo','thorn','swift','knight','sage'],['warden','lyra','tusk','lion','solar','moon']];
      const opponents=formations.map((k,i)=>{
        const who=g.players[i+1];who.board.fill(null);k.forEach((id,n)=>who.board[n]={id,uid:'enemy-'+i+'-'+n,star:2,items:[]});return who;
      });
      const collect=()=>{
        for(const model of b.actors.values()){
          distinct.add(model.id);
          geos.add(model.root.children[0].geometry.uuid);
        }
      };
      collect();
      for(let i=0;i<6;i++)for(const other of [...opponents,g.pve]){
        b.plan(team,other,true);collect();
      }
      const peak=b.pool.bytes;
      a.setting('quality','lite');
      const left=[b.pool.bytes,b.pool.live.size,b.pool.idle.size,b.actors.size];
      a.setting('quality','high');
      a.act('start');a.pause();
      const gl=b.renderer.getContext();
      const ext=gl.getExtension('WEBGL_lose_context');
      const result={peak,left,distinct:distinct.size,built:geos.size,ext:!!ext,snapshot:JSON.stringify(a.game)};
      if(ext){
        window.restore=()=>ext.restoreContext();
        ext.loseContext();
      }
      return result;
    });
    assert(stats.peak>0);assert.equal(stats.built,stats.distinct);
    assert.deepEqual(stats.left,[0,0,0,0]);
    assert(stats.ext,'WebGL context loss must be testable on the test host');
    await page.waitForFunction(()=>Folio.app.board.failed&&!Folio.app.board.actors.size);
    await page.waitForFunction(()=>Object.values(Folio.app.board.sprites).some(img=>img.naturalWidth));
    await page.evaluate(()=>window.restore());
    await page.waitForFunction(()=>{
      const b=Folio.app.board;
      return b.active3D()&&b.actors.size>0&&!document.querySelector('#world').hidden;
    });
    assert.equal(await page.evaluate(()=>JSON.stringify(Folio.app.game)),stats.snapshot);
    const after=await page.evaluate(()=>{
      const a=Folio.app,b=a.board;a.home();
      return [b.pool.bytes,b.pool.live.size,b.pool.idle.size,b.actors.size,b.renderer.info.memory.geometries];
    });
    assert.deepEqual(after,[0,0,0,0,0]);assert.deepEqual(errors,[]);
    console.log('OK •',stats.built,'meshes for',stats.distinct,'unique heroes over 24 formation changes, 2D, WebGL recovery, zero retained meshes.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
