/* Build a single HTML file playable from file:// without a server.
 * Optional --icon creates a multi-resolution Windows .ico with Sharp. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
require('./views.cjs')();
// An edited mesh may have the same vertex count as its predecessor. Validate
// its topology and bind positions before embedding the baked paint masks.
require('node:child_process').execFileSync(process.execPath,[path.join(__dirname,'relief.cjs'),'--check'],{stdio:'inherit'});
require('node:child_process').execFileSync(process.execPath,[path.join(__dirname,'cels.cjs'),'--check'],{stdio:'inherit'});
const source=path.resolve(__dirname,'..'),root=path.resolve(source,'..');
const build=path.join(root,'.build/chess'),release=path.join(root,'release');
const dir=s=>path.join(source,s),read=s=>fs.readFileSync(dir(s),'utf8');
// The lobby is also the version a player can read in a screenshot. Fail
// before replacing the package if the WebView host and the lobby disagree.
const version=read('index.html').match(/class="version">[^<]*<span>(\d+\.\d+\.\d+)<\/span>/)?.[1];
assert(version,'The lobby needs a full release number');
assert(read('native/Program.cs').includes('AssemblyVersion("'+version+'.0")'),'Windows version differs from '+version);
assert(read('native/app.manifest').includes('assemblyIdentity version="'+version+'.0"'),'Manifest differs from '+version);
for(const d of [build,release])fs.mkdirSync(d,{recursive:true});
const names=fs.readdirSync(dir('art'),{recursive:true}).map(x=>x.replaceAll('\\','/'))
    .filter(x=>/\.(svg|webp)$/.test(x)).sort();
const mime=f=>f.endsWith('.svg')?'image/svg+xml':'image/webp';
const b64=f=>fs.readFileSync(dir('art/'+f)).toString('base64');
const data=f=>'data:'+mime(f)+';base64,'+b64(f);
require('../src/roster.js');require('../src/rules.js');
const C=globalThis.Folio;
for(const id of C.ids)for(const k of ['heroes/ID','turns/ID','speakers/ID','rigs/ID','pawns/ID-front','pawns/ID-back','cels/ID-front','cels/ID-side','cels/ID-back'])
  assert(names.includes(k.replace('ID',id)+'.webp'),'Missing '+id+' '+k);
for(const id of C.itemIds)assert(names.includes('items/'+id+'.webp'),id);
for(const id of ['wolf','oak','moon'])assert(names.includes('epilogue/'+id+'.webp'),id);
for(const id of ['battle','breach','signal','dawn','female','hall','home','inn','lab','lan','male','qing','shop','shore','snow','wharf'])
  assert(names.includes('story/'+id+'.webp'),id);
for(const id of ['court','dawn','fire','library','night','snow','title'])assert(names.includes(id+'.webp'),id);
assert(names.includes('crest.svg'));
function html(){
  // One inert payload per picture. Create and retain a URL only when the image
  // is first used, so the 3D gallery does not need to decode all 24 sheets.
  let payload=names.map((name,i)=>'<script type="application/octet-stream" id="packed-'+i+'">'+b64(name)+'</script>').join('\n');
  payload+='\n<script>\n('+String(function loadPictures(names){
    const cache=window.FOLIO_ASSETS=Object.create(null);
    names.forEach((file,i)=>{
      let url;
      Object.defineProperty(cache,file,{enumerable:true,get(){
        if(url)return url;
        const el=document.getElementById('packed-'+i);
        // Decode straight into bytes when available. Older WebViews can fill
        // a preallocated buffer without creating a string iterator per byte.
        let bytes;
        if(typeof Uint8Array.fromBase64==='function')bytes=Uint8Array.fromBase64(el.textContent);
        else{
          const s=atob(el.textContent);bytes=new Uint8Array(s.length);
          for(let j=0;j<s.length;j++)bytes[j]=s.charCodeAt(j);
        }
        url=URL.createObjectURL(new Blob([bytes],{type:file.endsWith('.svg')?'image/svg+xml':'image/webp'}));
        el.remove();return url;
      }});
    });
  })+')('+JSON.stringify(names)+');\n</script>';
  const inlined=read('index.html')
    .replace('href="art/crest.svg"',()=>('href="'+data('crest.svg')+'"'))
    .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,file)=>'<style>\n'+read(file)
      .replace(/url\(["']?art\/([\w./-]+)["']?\)/g,(s,x)=>'url("'+data(x)+'")')+'\n</style>')
    .replace(/<script src="([^"]+)"><\/script>/g,(_,file)=>
      (file==='vendor/three.js'?'<!--\n'+read('vendor/THREE-LICENSE.txt')+'\n-->\n'+payload+'\n':'')+
      '<script>\n'+read(file).replace(/<\/script/ig,'<\\/script')+'\n</script>');
  assert(inlined.includes('packed-0'));
  assert(!/<script src=|<link rel="stylesheet"/.test(inlined));
  const target=path.join(release,'Shuihu-Offline.html');
  fs.writeFileSync(target,inlined);
  console.log(path.basename(target),version,fs.statSync(target).size,'bytes,',names.length,'images');
}
async function icon(){
  const sharp=require('sharp');
  const sizes=[16,24,32,48,64,128,256];
  const frames=await Promise.all(sizes.map(n=>sharp(dir('art/crest.svg'),{density:256}).resize(n,n).png().toBuffer()));
  const table=Buffer.alloc(6+16*sizes.length);
  table.writeUInt16LE(1,2);table.writeUInt16LE(sizes.length,4);
  let start=table.length;
  frames.forEach((frame,i)=>{
    const k=6+16*i;table[k]=table[k+1]=sizes[i]%256;
    table.writeUInt16LE(1,k+4);table.writeUInt16LE(32,k+6);
    table.writeUInt32LE(frame.length,k+8);table.writeUInt32LE(start,k+12);
    start+=frame.length;
  });
  fs.writeFileSync(path.join(build,'Shuihu.ico'),Buffer.concat([table,...frames]));
}
html();
if(process.argv.includes('--icon'))icon().catch(e=>{console.error(e);process.exitCode=1});
