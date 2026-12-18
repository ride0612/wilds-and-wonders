// Filming table for the review page. Both builds supply their own court,
// rig, skin, light, ground treatment and shader. A calibration pass bounds every skinned
// vertex in both builds before choosing a shared lens for each hero. Five
// moments from a standardized rehearsal use the actual playback code.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const args=process.argv.slice(2),sources=args.filter(x=>!x.startsWith('--'));
assert(sources.length===2,'node chess/tests/compare-portraits.cjs older/index.html chess/index.html [--proof] [--out=folder]');
const dest=path.resolve(args.find(x=>x.startsWith('--out='))?.slice(6)||path.join(__dirname,'../../.build/chess/comparison'));
const proof=args.includes('--proof'),plates=['court','dawn','night','snow','fire'];
const times=[.15,.41666667,.65,1,1.71666667];
const {setup}=require('./three-v-three.cjs');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const versions=[],errors=[],album={plates,versions,times,entries:[],lenses:{}};
fs.mkdirSync(dest,{recursive:true});
async function take({id,name,time,lens}){
  const a=Folio.app,b=a.board;
  if(!b.active3D())throw Error('WebGL2 is required');
  if(b.weather!==name){b.weather=name;b.lighting();}
  const owner=a.game.players[0];
  if(b.stand.length!==1||b.stand[0].u.id!==id){
    owner.board.fill(null);owner.bench.fill(null);
    owner.board[9]={id,star:1,items:[],uid:'A9'};
    b.plan(owner,null,true);b.showcase=true;b.reconcile();b.over=-1;b.focus=null;
  }
  const actor=b.stand[0],rig=b.actors.get(actor.u.uid);
  if(!rig.detail||rig.id!==id||rig.root.children[0].geometry.userData.carved===false)throw Error('Missing detailed model or stale relief '+id);
  const u={...actor.u,cell:17},uid=u.uid,fx=Folio.heroes[id].fx;
  const target={...u,uid:'other',cell:32,side:1};
  const record={fighters:[u,target],time:3,winner:-1,events:[
    {type:'move',uid,t:0,duration:.30,from:17,to:24},
    {type:'attack',uid,t:.30,duration:.35,hit:.20,travel:0,target:target.uid},
    {type:'cast',uid,t:.65,duration:.60,hit:.35,travel:0,target:target.uid,fx},
    {type:'damage',uid,t:1.65,source:target.uid,kind:'skill',amount:Math.round(u.hp*.2),blocked:0}
  ]};
  const tape=new Folio.Tape(record);tape.seek(time);
  const f={...tape.frame(tape.units.get(uid)),x:800,y:466,size:90,yaw:.26};
  // Recenter the same pose without changing its bones or local joint speeds.
  b.setLens(lens?{...lens,zoom:lens.zoom/1.2}:null);b.radiance.sample(null,'high',true);
  if(!lens){
    b.models([f],time,0,-1);
    let l=Infinity,t=Infinity,r=-Infinity,bottom=-Infinity;
    const sin=Math.sin(37*Math.PI/180),cos=Math.cos(37*Math.PI/180);
    const point=new THREE.Vector3(),m=rig.root.children[0];
    for(let i=0;i<m.geometry.attributes.position.count;i++){
      m.getVertexPosition(i,point).applyMatrix4(m.matrixWorld);
      const x=800+point.x,y=364+point.z*sin-point.y*cos;
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);bottom=Math.max(bottom,y);
    }
    return [l,t,r,bottom];
  }
  const view=document.createElement('canvas');view.width=960;view.height=864;
  const g=view.getContext('2d'),plate=new Image();
  plate.src=window.photoPlates[name]||Folio.V.asset(name+'.webp');
  await plate.decode();
  g.translate(480-lens.x*lens.zoom,432-lens.y*lens.zoom);
  g.scale(lens.zoom,lens.zoom);
  g.drawImage(plate,0,-29,1600,800);
  // This context does not preserve its back buffer. Draw and copy it
  // synchronously after the asynchronous plate decode.
  b.models([f],time,0,-1);
  b.shadows(g,[f],-1,null,null,0,time);
  const gl=b.renderer.domElement,sx=gl.width/1600,sy=gl.height/728;
  g.resetTransform();g.drawImage(gl,400*sx,4*sy,800*sx,720*sy,0,0,960,864);
  return view.toDataURL('image/webp',.93).split(',')[1];
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  try{
    const pages=[],bounds={};
    for(const [v,source] of sources.entries()){
      const dir=path.join(dest,v?'new':'old');
      fs.mkdirSync(dir,{recursive:true});
      const p=await browser.newPage({offline:true,viewport:{width:1600,height:900},deviceScaleFactor:2});
      p.on('pageerror',e=>errors.push(e.message));
      p.on('requestfailed',r=>errors.push(r.url().slice(0,100)));
      p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180));});
      await p.goto(pathToFileURL(path.resolve(source)).href);
      await p.waitForSelector('#splash',{state:'hidden'});
      const {version,records}=await p.evaluate(async()=>{
        const C=Folio,a=C.app;
        a.setting('quality','high');a.setting('muted',true);a.loop=()=>{};
        await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
        const records=C.ids.map(id=>{const {seat,title,name}=C.heroes[id];return {id,seat,title,name};}).sort((a,b)=>a.seat-b.seat);
        return {version:document.querySelector('.version span').textContent,records};
      });
      versions.push(version);
      if(v)assert.deepEqual(records,album.entries);else album.entries=records;
      assert.equal(records.length,24);
      await p.evaluate(setup);
      // Local file: images taint a 2D export in Chrome. Pass the exact board
      // bytes as data URLs. In a single-file release the Blob URLs work as-is.
      const backgrounds={};
      for(const key of plates){
        const asset=path.resolve(path.dirname(source),'art',key+'.webp');
        if(fs.existsSync(asset))backgrounds[key]='data:image/webp;base64,'+fs.readFileSync(asset).toString('base64');
      }
      await p.evaluate(data=>{window.photoPlates=data;},backgrounds);
      pages.push({p,dir,version});
      for(const {id} of records){
        if(proof&&!['wolf','moon','sage','oak','solar','knight','ash','thorn','forge'].includes(id))continue;
        for(const [i,name] of plates.entries()){
          const box=await p.evaluate(take,{id,name,time:times[i]});
          assert(box.every(Number.isFinite),id);
          (bounds[id]??=[]).push(box);
        }
      }
    }
    for(const [id,boxes] of Object.entries(bounds)){
      const [l,t,r,b]=[0,1,2,3].map(i=>(i<2?Math.min:Math.max)(...boxes.map(box=>box[i])));
      const zoom=Math.min(4.22,852/(r-l),714/(b-t));
      album.lenses[id]={x:(l+r)/2,y:(t+b)/2+12/zoom,zoom};
    }
    for(const [v,{p,dir,version}] of pages.entries()){
      for(const [id,lens] of Object.entries(album.lenses)){
        for(const [i,name] of plates.entries()){
          const file=id+'-'+name+'.webp',bytes=Buffer.from(await p.evaluate(take,{id,name,time:times[i],lens}),'base64');
          assert.equal(bytes.toString('ascii',8,12),'WEBP');
          if(v)assert.notEqual(sha(bytes),sha(fs.readFileSync(path.join(dest,'old',file))));
          fs.writeFileSync(path.join(dir,file),bytes);
        }
        console.log(version,id);
      }
      await p.close();
    }
    assert.deepEqual(errors,[]);
    if(!proof)fs.writeFileSync(path.join(dest,'album.json'),JSON.stringify(album,null,2));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
