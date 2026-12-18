/* Verify the reviewed concept drawings before making, rendering or exporting
 * a mesh. --record <id> writes a review record for just that drawing, after
 * it has been checked visually. Recording uses Sharp, checking uses Node only. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
require('../src/roster.js');
const C=globalThis.Folio;
const file=path.join(__dirname,'../src/turns.js');
if(fs.existsSync(file))require(file);
const sheets=C.turns||{};
const read=id=>fs.readFileSync(path.join(__dirname,'../art/turns',id+'.webp'));
const hash=buf=>crypto.createHash('sha256').update(buf).digest('hex');
function verify(ids=C.ids) {
  const unique=new Set();
  for(const id of ids){
    const hero=C.heroes[id],s=sheets[id];
    assert(hero&&s&&s.name===hero.name,'请先绘制并核对正、侧、背三视图，记录后才能制作模型。缺少 '+id);
    assert.equal(hash(read(id)),s.sha256,hero.name+'的造型原画已改动，需要重新核对');
    assert(!unique.has(s.sha256),hero.name+'的造型与另一角色重复');
    unique.add(s.sha256);
    assert(s.cuts[0]>20&&s.cuts[0]<45&&s.cuts[1]>55&&s.cuts[1]<80,hero.name+'视角分区需要核对');
  }
  return true;
}
async function record(ids){
  const sharp=require('sharp');
  for(const id of ids){
    assert(C.ids.includes(id),'未知的角色 '+id);
    const buf=read(id),{data,info}=await sharp(buf).removeAlpha().raw().toBuffer({resolveWithObject:true});
    const {width:w,height:h,channels}=info;
    assert(channels===3&&w>=1400&&h>=700&&w/h>1.7,'请提供横向高清三视图');
    // Find the two blank gutters between front, profile and back. The source
    // stays intact. These are CSS viewport boundaries, not three new pictures.
    const ink=Array.from({length:w},(_,x)=>{
      let total=0;
      for(let y=0;y<h;y++){
        const i=3*(y*w+x);
        if(data[i]<208||data[i+1]<201||data[i+2]<188)total++;
      }
      return total;
    });
    function gap(center){
      let start=Math.round(center-w*.085),p=start;
      for(let x=start+1;x<center+w*.085;x++){
        if(ink[x]+Math.abs(x-center)*.015<ink[p]+Math.abs(p-center)*.015)p=x;
      }
      assert(ink[p]<h*.01,id+' 视图互相重叠');
      let a=p,b=p;
      while(ink[a-1]<=ink[p]+1)a--;
      while(ink[b+1]<=ink[p]+1)b++;
      return +((a+b)*50/w).toFixed(2);
    }
    const cuts=[gap(w/3),gap(2*w/3)];
    const x=[0,...cuts.map(v=>Math.round(w*v/100)),w];
    for(let i=0;i<3;i++){
      const area=ink.slice(x[i],x[i+1]).reduce((n,k)=>n+k,0);
      assert(area>h*(x[i+1]-x[i])*.1,id+' 第 '+(i+1)+' 个视角未检测到完整造型');
    }
    sheets[id]={name:C.heroes[id].name,cuts,ratio:+(w/h).toFixed(5),sha256:hash(buf)};
  }
  verify(ids);
  fs.writeFileSync(file,"/* 已核对的原画和正、侧、背分界线。由 tools/views.cjs 记录。 */\nglobalThis.Folio.turns={\n"+
    C.ids.filter(id=>sheets[id]).map(id=>'  '+id+':'+JSON.stringify(sheets[id])).join(',\n')+'\n};\n');
  console.log('已登记 '+ids.length+' 套三视图');
}
module.exports=verify;
if(require.main===module){
  if(process.argv[2]==='--record'&&process.argv[3])record(process.argv.slice(3)).catch(e=>{console.error(e);process.exitCode=1});
  else {verify();console.log('通过 '+C.ids.length+' 套正、侧、背原画校验');}
}
