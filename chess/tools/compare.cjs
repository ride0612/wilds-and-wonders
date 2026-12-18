// Turn the paired render into one self-contained, silent review page.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=path.resolve(process.argv[2]||path.join(__dirname,'../../.build/chess/comparison'));
const meta=JSON.parse(fs.readFileSync(path.join(dir,'shots.json'),'utf8'));
const video=fs.readFileSync(path.join(dir,'Duel.mp4'));
assert.equal(video.toString('ascii',4,8),'ftyp');
assert.deepEqual(meta.versions,['1.3.0','1.4.0']);
assert.equal(meta.shots.length,4);
assert.equal(meta.fps,60);
assert.equal(meta.frames,144);
const base=fs.readFileSync(path.join(__dirname,'compare.html'),'utf8');
const crest=fs.readFileSync(path.join(__dirname,'../art/crest.svg'));
const html=base.replace('@@CREST@@',()=>crest.toString('base64'))
  .replace('@@DATA@@',()=>JSON.stringify(meta).replaceAll('<','\\u003c'))
  .replace('@@FILM@@',()=>video.toString('base64'));
assert(!html.includes('@@'));
fs.writeFileSync(path.join(dir,'Shuihu-Compare.html'),html);
console.log('Packed',meta.shots.length,'synchronized clips at',meta.fps,'fps,',Buffer.byteLength(html),'bytes');
