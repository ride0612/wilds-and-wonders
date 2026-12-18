// Turn the paired render into one self-contained, silent review page.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=path.resolve(process.argv[2]||path.join(__dirname,'../../.build/chess/comparison'));
const meta=JSON.parse(fs.readFileSync(path.join(dir,'shots.json'),'utf8'));
const video=fs.readFileSync(path.join(dir,'Duel.mp4'));
assert.equal(video.toString('ascii',4,8),'ftyp');
assert.deepEqual(meta.versions,['1.5.0','1.6.0']);
assert.equal(meta.shots.length,5);
assert.equal(meta.fps,60);
assert.equal(meta.frames,144);
const album=JSON.parse(fs.readFileSync(path.join(dir,'album.json'),'utf8'));
assert.deepEqual(album.versions,meta.versions);
assert.deepEqual(album.plates,['court','dawn','night','snow','fire']);
require('../src/roster.js');
const C=globalThis.Folio;
assert.deepEqual(album.entries.map(r=>r.id).sort(),[...C.ids].sort());
const pairs=[];
for(const {id} of album.entries)for(const plate of album.plates){
  const file=id+'-'+plate+'.webp';
  const data=['old','new'].map(ver=>{
    const bytes=fs.readFileSync(path.join(dir,ver,file));
    assert.equal(bytes.toString('ascii',8,12),'WEBP');
    assert(bytes.length>5000,'Empty plate '+file);
    return bytes.toString('base64');
  });
  assert.notEqual(data[0],data[1]);
  pairs.push(data);
}
async function pack(){
  const sharp=require('sharp');
  album.tiles=await Promise.all(album.plates.map(async name=>{
    const image=await sharp(path.join(__dirname,'../art',name+'.webp'))
      .resize(152,76,{fit:'fill'}).extract({top:0,left:15,width:106,height:76})
      .webp({quality:93}).toBuffer();
    return image.toString('base64');
  }));
  meta.album=album;
  const base=fs.readFileSync(path.join(__dirname,'compare.html'),'utf8');
  const crest=fs.readFileSync(path.join(__dirname,'../art/crest.svg'));
  const html=base.replace('@@CREST@@',()=>crest.toString('base64'))
    .replace('@@DATA@@',()=>JSON.stringify(meta).replaceAll('<','\\u003c'))
    .replace('@@PAIRS@@',()=>JSON.stringify(pairs))
    .replace('@@FILM@@',()=>video.toString('base64'));
  assert(!html.includes('@@'));
  fs.writeFileSync(path.join(dir,'Shuihu-Compare.html'),html);
  console.log('Packed',pairs.length,'portrait pairs and',meta.shots.length,'synchronized clips at',meta.fps,'fps,',Buffer.byteLength(html),'bytes');
}
pack().catch(e=>{console.error(e);process.exitCode=1;});
