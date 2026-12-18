'use strict';
// Run with NODE_PATH providing playwright. All state belongs to an offline,
// disposable Chrome profile. The test never opens a player's WebView2 data.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),path=require('node:path'),{pathToFileURL}=require('node:url');
const source=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../index.html'))).href;
const digest=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const hashes=['def6f6e13efc6f88102b4ecf10a0ea7d571f11e447f69f1c4714e425232b49f7',
  'ede6cfee4540bb43bc8cae6f29ec616418bb28311c70e68405fbaccc18d9f6e7'];

// Reproject the underside of each moving boot with the live camera. Even
// during a leap the contact stamp must stay on the floor underneath it.
function contacts(){
  const a=Folio.app,t=a.theatre,b=a.board,field=b.shadowField;
  const current=field.actor,ink=field.ink,stamps=[];
  let boots=0,jumps=0,fallen=0,err=0;
  field.ink=function(...args){stamps.push([args[1],args[2]]);return ink.apply(this,args);};
  field.actor=function(g,rig,f,opacity){
    stamps.length=0;current.call(this,g,rig,f,opacity);
    if(f.bench)return;
    if(f.lift>20)jumps++;
    if(f.dying>0)fallen++;
    const l=b.lens;
    for(const side of ['L','R']){
      const foot=rig.root.getObjectByName('foot'+side);
      const ground=new THREE.Vector3(0,-.09,-.046).applyMatrix4(foot.matrixWorld);
      ground.y=0;ground.project(b.cam);
      const x=l.x+ground.x*800/l.zoom,y=l.y-ground.y*364/l.zoom+f.lift;
      err=Math.max(err,Math.min(...stamps.map(([u,v])=>Math.hypot(x-u,y-v))));
      boots++;
    }
  };
  try{
    for(const at of t.which?[0,.38,7.47,7.93,8.07,24.75,25.2,29.3]:[0,.57,2.35,2.6,2.96,3.2,10.6]){
      t.seek(at);
      if(b.renderer.info.render.calls>b.actors.size)throw Error('Unexpected extra world draw');
    }
    // A fresh 3D mask is origin-clean, independent of the camera. After
    // local fallback images have been drawn, compare joints instead of
    // attempting to read pixels from a potentially tainted file:// canvas.
    const uid=t.tape.list.find(u=>u.id==='wolf').uid;
    function signature(){
      const rig=b.actors.get(uid),m=rig.edges[0].hand.matrixWorld.elements;
      const mat=Array.from(m,n=>Math.round(n*1e5));
      const boot=rig.root.getObjectByName('footR').matrixWorld.elements;
      return mat.concat(Array.from(boot,n=>Math.round(n*1e5)));
    }
    // Reading the live mask directly can switch Chrome's draw backend
    // halfway through a run, changing antialiasing on unchanged silhouettes.
    const scratch=document.createElement('canvas');
    scratch.width=field.mask.canvas.width;scratch.height=field.mask.canvas.height;
    const buffer=scratch.getContext('2d',{willReadFrequently:true});
    function snapshot(){
      if(t.which!==0)return null;
      const {width,height}=scratch;
      buffer.clearRect(0,0,width,height);
      buffer.drawImage(field.mask.canvas,0,0);
      return buffer.getImageData(0,0,width,height).data;
    }
    function difference(a,b){
      let mass=0,error=0;
      for(let i=3;i<a.length;i+=4){mass+=a[i];error+=Math.abs(a[i]-b[i]);}
      return error/mass;
    }
    t.tracking=0;t.seek(1.93);const first=signature(),mask=snapshot();
    t.tracking=2;t.seek(.14);
    if(String(first)===String(signature()))throw Error('Static caster');
    const action=mask?difference(mask,snapshot()):null;
    t.follow(uid);t.seek(1.93);
    if(String(first)!==String(signature()))throw Error('Different pose on rewind');
    const rewind=mask?difference(mask,snapshot()):null;
    t.follow(null);
    return {boots,jumps,fallen,err,action,rewind};
  }finally{delete field.ink;delete field.actor;}
}
function projections(){
  const a=Folio.app,b=a.board,t=a.theatre;
  t.seek(0);
  // A private mask isolates each caster from neighbours and effects.
  const surface=document.createElement('canvas');
  surface.width=1600;surface.height=728;
  const g=surface.getContext('2d'),field=new Folio.ShadowField(1600,728,Math.sin(37*Math.PI/180));
  const m=field.mask,{width:w,height:h}=m.canvas;
  const copy=document.createElement('canvas');copy.width=w;copy.height=h;
  const buffer=copy.getContext('2d',{willReadFrequently:true});
  const shade=(weather,id='wolf')=>{
    const f=b.rendered.find(q=>q.u.id===id);
    const api={weather,settings:b.settings,active3D:()=>true,actors:b.actors,over:-1};
    field.draw(g,api,[f],-1);
    buffer.clearRect(0,0,w,h);buffer.drawImage(m.canvas,0,0);
    const bytes=buffer.getImageData(0,0,w,h).data;
    let mass=0,x=0,y=0;
    for(let i=0;i<w*h;i++){
      const alpha=bytes[i*4+3];mass+=alpha;
      x+=(i%w+.5)*alpha;y+=(Math.floor(i/w)+.5)*alpha;
    }
    return {x:x*1600/(w*mass)-f.x,y:y*728/(h*mass)-f.y,mass};
  };
  // Hold every joint still. The gradient in the mask must follow the
  // opacity of the actor without requiring a new paint mode on its first fade.
  const hero=b.rendered.find(f=>f.u.id==='wolf');
  const old=hero.dying,oldLift=hero.lift;
  try{
    hero.lift=0;hero.dying=-1;
    const full=shade('snow').mass;
    for(const opacity of [.95,.75,.5,.25,.05]){
      hero.dying=.49+(1-opacity)*.51;
      const ratio=shade('snow').mass/full;
      if(Math.abs(ratio-opacity)>.012||m.globalAlpha!==1)throw Error('Projection fade '+ratio+' vs '+opacity);
    }
  }finally{hero.dying=old;hero.lift=oldLift;}
  const result={};
  for(const name of ['night','court','snow','fire','dawn'])result[name]=shade(name);
  result.right=shade('fire','moon');
  return result;
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  const errors=[];
  try{
    const p=await browser.newPage({viewport:{width:1366,height:768},offline:true});
    p.setDefaultTimeout(20000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('requestfailed',r=>errors.push(r.url().slice(0,100)));
    await p.goto(source);await p.waitForSelector('#splash',{state:'hidden'});
    await p.evaluate(()=>{const a=Folio.app;a.setting('muted',true);a.setting('motion',true);a.setting('quality','high');});
    const profile=await p.evaluate(()=>JSON.stringify(localStorage));
    await p.click('[data-act=exhibition]');
    const signs=await p.evaluate(projections);
    for(const v of Object.values(signs))assert(v.mass>1000&&v.y>0,JSON.stringify(signs));
    assert(signs.night.x<0&&signs.court.x>0&&signs.snow.x>0&&signs.dawn.y>signs.snow.y,JSON.stringify(signs));
    assert(signs.fire.x>0&&signs.right.x<0,'Opposite banks should cast towards centre');
    for(const i of [0,1]){
      if(i)await p.click('[data-film=bout1]');
      const replay=()=>p.evaluate(()=>Folio.app.board.tape.data);
      assert.equal(digest(await replay()),hashes[i]);
      const result=await p.evaluate(contacts);
      assert(result.err<1&&result.boots>50&&result.fallen>0&&result.jumps>0,JSON.stringify(result));
      if(i===0)assert(result.action>.1&&result.rewind<.005,JSON.stringify(result));
      console.log(i?'3v3':'9v9',result);
      if(i)continue;
      const state=await p.evaluate(()=>{
        const a=Folio.app,b=a.board;
        a.theatre.seek(2.35);
        const ext=b.renderer.getContext().getExtension('WEBGL_lose_context');
        if(!ext)throw Error('WebGL loss extension unavailable');
        const record=[b.actors.size,b.tape.time,b.bladeEdges('A1')];
        window.recover=()=>ext.restoreContext();ext.loseContext();return record;
      });
      await p.waitForFunction(()=>{
        const b=Folio.app.board;
        return b.failed&&!b.actors.size&&Object.values(b.sprites).filter(i=>i.naturalWidth).length>=18;
      });
      const stamps=await p.evaluate(()=>{
        const b=Folio.app.board,f=b.shadowField;
        const draw=f.sprite;
        let n=0;
        f.sprite=function(...args){n++;return draw.apply(this,args);};
        try{Folio.app.theatre.draw();return n;}finally{delete f.sprite;}
      });
      assert.equal(stamps,18);
      await p.evaluate(()=>window.recover());
      await p.waitForFunction(()=>{
        const b=Folio.app.board;
        return b.active3D()&&b.actors.size===18&&!document.getElementById('world').hidden;
      });
      const after=await p.evaluate(()=>{
        const b=Folio.app.board;
        return [b.actors.size,b.tape.time,b.bladeEdges('A1')];
      });
      assert.deepEqual(after,state);
      assert.equal(digest(await replay()),hashes[i]);
    }
    assert.equal(await p.evaluate(()=>JSON.stringify(localStorage)),profile);
    const q=await browser.newPage({offline:true,viewport:{width:844,height:390},hasTouch:true,reducedMotion:'reduce'});
    q.on('pageerror',e=>errors.push(e.message));
    await q.goto(source);await q.waitForSelector('#splash',{state:'hidden'});
    await q.evaluate(()=>{const a=Folio.app;a.save=()=>{};a.setting('quality','lite');a.setting('muted',true);});
    await q.evaluate(require('./three-v-three.cjs').setup);
    await q.waitForFunction(()=>Object.values(Folio.app.board.sprites).filter(i=>i.complete&&i.naturalWidth).length>=6);
    const layers=await q.evaluate(()=>{
      const a=Folio.app,b=a.board;
      const first=b.shadowField,draw=first.draw,weather=[];
      first.draw=function(...args){weather.push(b.weather);return draw.apply(this,args);};
      try{
        b.still=null;
        for(const w of ['night','night','court','court','fire']){a.setting('arena',w);b.draw(0);}
        return {weather,models:b.actors.size};
      }finally{delete first.draw;}
    });
    assert.deepEqual(layers,{weather:['night','court','fire'],models:0});
    assert.deepEqual(errors,[]);
    console.log('Five light directions, current-frame foot contact, rewind, 9v9 WebGL loss/recovery and 2D arena cache passed.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
