// node chess/tests/figures-adult.cjs [--render]
// Build and inspect the two adult studies independently of the live Cast,
// relief maps and game saves. Run from the repository root.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const hash=data=>require('node:crypto').createHash('sha256').update(data).digest('hex');
const source=path.resolve(__dirname,'..'),out=path.resolve(source,'../.build/chess/figures-adult');
const stage=path.join(out,'study'),base=path.join(stage,'chess');
const runtime=path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node');
if(fs.existsSync(runtime))process.env.NODE_PATH=[process.env.NODE_PATH,path.join(runtime,'node_modules')].filter(Boolean).join(path.delimiter);
const sheets={
  wolf:'0058b400a1c1bcfe6cc4f9a2da4a356695460f5eb7a9b807418b7647e75afde0',
  moon:'768d471189e80f60cb672ed03886b80508f9e32d6399ba8a520793518bd6369d'
};
const pilots=Object.keys(sheets);
for(const id of pilots)assert.equal(hash(fs.readFileSync(path.join(source,'ue5/Art/Turnarounds',id+'.png'))),
  sheets[id],id+' recheck front, profile and rear references');
require('../tools/views.cjs')();
const run=(name,...args)=>cp.execFileSync(process.execPath,[path.join(base,name),...args],{cwd:stage,stdio:'inherit'});
const file=name=>path.join(base,name);
const read=name=>fs.readFileSync(path.join(source,name),'utf8');
// The project's baker normally writes every hero into one file. Keep the
// study in a private directory so a partial bake cannot erase anyone else.
for(const name of ['vendor/three.js','src/figures.js','src/patina.js','src/stone.js','src/roster.js',
  'src/turns.js','tools/views.cjs','tools/relief.cjs','tools/export-models.cjs','tests/figures-render.cjs',
  'tests/portrait-form.cjs','tests/figures.cjs','tests/export-models.cjs','tests/portrait-review.cjs','tests/three-v-three.cjs']){
  fs.mkdirSync(path.dirname(file(name)),{recursive:true});
  fs.copyFileSync(path.join(source,name),file(name));
}
fs.cpSync(path.join(source,'art/turns'),file('art/turns'),{recursive:true});
fs.appendFileSync(file('src/roster.js'),'\nglobalThis.Folio.adultFigures=true;\n');
run('tools/relief.cjs','--pilot',...pilots);
const F=globalThis.Folio;
require(file('src/relief.js'));
const maps=Object.fromEntries(Object.entries(F.relief).map(([k,v])=>['adult/'+k,v]));
delete require.cache[require.resolve(file('src/relief.js'))];
const enable='\nObject.assign(globalThis.Folio.relief,'+JSON.stringify(maps)+');\nglobalThis.Folio.adultFigures=true;\n';
fs.writeFileSync(file('src/relief.js'),read('src/relief.js')+enable);
fs.writeFileSync(path.join(out,'adult.js'),enable);
fs.copyFileSync(path.join(source,'tests/figures-adult.html'),path.join(out,'review.html'));
fs.writeFileSync(path.join(out,'index.html'),read('index.html')
  .replace('<head>','<head><base href="../../../chess/">')
  .replace('<script src="src/figures.js">','<script src="../.build/chess/figures-adult/adult.js"></script>\n  <script src="src/figures.js">'));

run('tests/figures.cjs');
run('tests/figures.cjs','--detail');
run('tests/portrait-form.cjs');
const T=require(file('vendor/three.js'));
require(file('src/roster.js'));
require(file('src/figures.js'));
const {exportModel}=require(file('tools/export-models.cjs'));
const models=path.join(stage,'.build/chess/models');
fs.mkdirSync(models,{recursive:true});
for(const id of pilots){
  for(const detail of [false,true]){
    const actor=F.figure(id,{adult:true,detail}),old=F.figure(id,{adult:false,detail});
    const mesh=actor.root.children[0],g=mesh.geometry,a=g.attributes;
    assert(g.userData.carved&&old.root.children[0].geometry.userData.carved);
    assert.notEqual(g,old.root.children[0].geometry);
    const bones=mesh.skeleton.bones;
    const bind=name=>new T.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[
      bones.findIndex(b=>b.name===name)].clone().invert());
    // Isolate the painted skin surface of the cranium. A box around
    // the head bone would count the headdress, flowers, beard and plume.
    const face=new T.Box3(),idx=bones.findIndex(b=>b.name==='head');
    for(let i=0;i<a.position.count;i++)if(a.skinIndex.getX(i)===idx&&a.shelter.getY(i)>.95)
      face.expandByPoint(new T.Vector3().fromBufferAttribute(a.position,i));
    const heads=face.max.y/(face.max.y-face.min.y);
    const shoulder=bind('upperArmL').distanceTo(bind('upperArmR'));
    console.log(id,detail?'portrait':'board',heads.toFixed(2),'heads, shoulder span',shoulder.toFixed(3));
    assert(heads>=6.95&&heads<=7.65);
    assert(shoulder>.28&&shoulder<.36);
    for(const key of ['attack','cast']){
      for(let i=0;i<=100;i++){
        actor.pose({[key]:i/100});
        actor.root.updateMatrixWorld(true);
        if(id==='moon'){
          const bolt=mesh.getObjectByName('bolt'),lock=mesh.getObjectByName('catch');
          assert(Math.abs(lock.position.y-actor.edges[0].guard.y)<1e-6);
          if(i<=40||i>=88)assert(lock.position.distanceTo(bolt.position)<1e-6);
          if(i>=45&&i<=70)assert(bolt.scale.x<.003&&Math.abs(lock.position.z)<.003);
        }
      }
    }
    actor.dispose();old.dispose();
  }
  fs.writeFileSync(path.join(models,id+'.glb'),exportModel(id));
}
// Limit only the readback process to the two files in the isolated pack.
const selected=path.join(stage,'models.cjs');
fs.writeFileSync(selected,"require('./chess/src/roster.js');globalThis.Folio.ids="+JSON.stringify(pilots)+";\n");
cp.execFileSync(process.execPath,['--require',selected,file('tests/export-models.cjs')],{cwd:stage,stdio:'inherit'});
if(process.argv.includes('--render')){
  for(const args of [[],['--turns'],['--gallery']])run('tests/figures-render.cjs',...args,...pilots);
  run('tests/portrait-review.cjs',path.join(out,'index.html'));
  const replay=fs.readFileSync(path.join(stage,'.build/chess/portrait-review/replay.json'));
  assert.equal(hash(replay),'ede6cfee4540bb43bc8cae6f29ec616418bb28311c70e68405fbaccc18d9f6e7');
  review().catch(e=>{console.error(e);process.exitCode=1});
}

async function review(){
  const {chromium}=require(require.resolve('playwright',{paths:[__dirname,runtime]}));
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900},offline:true}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    await page.goto(require('node:url').pathToFileURL(path.join(out,'review.html')).href);
    await page.locator('#pause').click();
    for(const [name,button] of [['portrait','半身'],['face','面部'],['full','全身'],['profile','侧面'],['back','背面']]){
      await page.getByRole('button',{name:button,exact:true}).click();
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      await page.screenshot({path:path.join(out,name+'.png')});
    }
    await page.getByRole('button',{name:'正面'}).click();
    for(const button of ['行走','普攻','绝技','胜利','倒地']){
      await page.getByRole('button',{name:button}).click();
      await page.locator('input').fill(button==='倒地'?'1000':'450');
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      if(button==='绝技')await page.screenshot({path:path.join(out,'strike.png')});
    }
    await page.mouse.move(300,410);await page.mouse.down();
    await page.mouse.move(444,410);await page.mouse.up();
    assert.equal(await page.locator('#facing [aria-pressed=true]').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS offline study views');
  }finally{await browser.close()}
}
