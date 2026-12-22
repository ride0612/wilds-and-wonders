// Project-owned source art and local rules. No downloads or external requests.
const path = require('node:path'), fs = require('node:fs');
const sharp = require('sharp');
const base = path.resolve(__dirname, '..'), src=path.resolve(base,'..');
const out = path.join(base,'Content','Folio'), rule=path.join(out,'Rules','core');
const runtime=path.join(out,'Runtime');
const dir=d=>fs.mkdirSync(d,{recursive:true});
const archive=path.join(base,'Saved','Studio');
dir(archive); dir(rule); dir(runtime);
for (const key of ['roster','rules','combat','league','story','campaign','tape','planning']) {
  fs.copyFileSync(path.join(src,'src',key+'.js'),path.join(rule,key+'.js'));
}
const distro=[process.env.SHUIHU_NODE,path.resolve(src,'../release/Shuihu-Windows-x64/game/lan/runtime'),path.dirname(process.execPath)].find(d=>d && fs.existsSync(path.join(d,'node.exe')) && fs.existsSync(path.join(d,'LICENSE.txt')));
if (distro) for (const file of ['node.exe','LICENSE.txt']) {
  fs.copyFileSync(path.join(distro,file), path.join(runtime,file));
} else if (!fs.existsSync(path.join(runtime,'node.exe'))) console.warn('Supply a Node Windows distribution via SHUIHU_NODE before packaging.');
async function run(){
  let count=0;
  for (const d of ['','heroes','items','speakers','story','epilogue']) {
    const root=path.join(src,'art',d);
    for(const f of fs.readdirSync(root)) {
      if(!/\.webp$/.test(f))continue;
      const input=path.join(root,f);
      const court=!d && /^(court|night|fire|snow|dawn)\.webp$/.test(f);
      const output=path.join(court?archive:path.join(out,'Art',d),path.basename(f,'.webp')+'.png');
      dir(path.dirname(output));
      if(fs.existsSync(output)&&fs.statSync(output).mtimeMs>=fs.statSync(input).mtimeMs)continue;
      await sharp(input).png({compressionLevel:5}).toFile(output);
      count++;
    }
  }
  console.log('Updated art files:',count,' Local runtime:',!!distro);
}
run().catch(e=>{console.error(e);process.exitCode=1});
