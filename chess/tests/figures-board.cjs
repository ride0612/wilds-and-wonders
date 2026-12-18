// Verify actual transparent exports at the presentation scale from tape.js.
'use strict';
const {join,resolve}=require('node:path');
const {homedir}=require('node:os');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const root=resolve(__dirname,'../../.build/chess');
const runtime=join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node');
const sharp=require(require.resolve('sharp',{paths:[__dirname,runtime]}));
require('../src/roster.js');
const draft=process.argv.includes('--draft');
const path=join(root,draft?'figures-draft':'figures');
(async()=>{
  const overlays=[],silhouettes=[], hashes=new Set();
  for(const [i,id] of Folio.ids.entries()){
    if(draft&&!fs.existsSync(join(path,id+'-back.png')))continue;
    for(const [j,v] of ['front','back'].entries()){
      const file=join(path,id+'-'+v+'.png');
      const {width,height,channels}=await sharp(file).metadata();
      assert(width===384&&height===384&&channels===4,id+' dimensions');
      hashes.add(require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex'));
      const mask=await sharp(file).resize(164).extractChannel(3).raw().toBuffer();
      const pixels=mask.reduce((n,x)=>n+(x>=96),0);
      assert(pixels>1130,id+' sparse '+v+' '+pixels);
      const silhouette=await sharp({create:{width:164,height:164,channels:3,background:'#202331'}}).joinChannel(mask,{raw:{width:164,height:164,channels:1}}).png().toBuffer();
      silhouettes.push({input:silhouette,left:(i%4*2+j)*164,top:Math.floor(i/4)*146});
      if((i<12?0:1)!==j)continue;
      const row=Math.floor(i/6),step=120+row*6;
      const x=Math.round(800+(i%6-2.5)*step),y=256+row*114;
      const size=Math.round(step*.647*2.56);
      const input=await sharp(file).resize(size).png().toBuffer();
      const shadow=Buffer.from('<svg width="128" height="46"><ellipse cx="64" cy="23" rx="47" ry="15" fill="#141c23" opacity=".37"/></svg>');
      overlays.push({input:shadow,left:x-64,top:y-23},{input,left:x-Math.round(size*.5),top:y-Math.round(size*.76)});
    }
    if(!draft){
      const {width,height}=await sharp(join(path,id+'-turn.png')).metadata();
      assert(width===2304&&height===768,id+' turn size');
    }
  }
  if(!draft)assert.equal(hashes.size,48);
  await sharp({create:{width:1312,height:894,channels:3,background:'#ede3ce'}}).composite(silhouettes).png().toFile(path+'-silhouettes.png');
  await sharp(join(root,'shuihu/art/liangshan.png')).resize(1600,800).composite(overlays).png().toFile(path+'-board.png');
  console.log('PASS',hashes.size,'distinct RGBA sprites, both views at 164px, board scale and anchors');
})().catch(err=>{console.error(err);process.exitCode=1;});
