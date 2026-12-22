// node chess/ue5/Tools/turnarounds.cjs --record wolf moon  (review first)
// node chess/ue5/Tools/turnarounds.cjs [--all] [--stage] [--check-png] [id ...]
// Source PNGs stay intact. The optional in-game copies are lossless.
// Pixel geometry can flag cropping, overlap and alignment, not pose or handedness.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const sharp = require('sharp');
require('../../src/roster.js');

const {ids:roster,heroes} = globalThis.Folio;
const root = path.resolve(__dirname,'..');
const source = path.join(root,'Art','Turnarounds');
const index = path.join(root,'Art','turnarounds.json');
const output = path.join(root,'Content','Folio','Art','turns');
const hash = buf => createHash('sha256').update(buf).digest('hex');
const round = n => Number(n.toFixed(7));
const spread = ns => Math.max(...ns)-Math.min(...ns);
const clamp = (v,a,b) => Math.max(a,Math.min(v,b));
const labels = ['正面','侧面','背面'];

function checkId(id) {
  assert(roster.includes(id),'未知的好汉 '+id);
}

async function measure(id,buf) {
  checkId(id);
  const name=heroes[id].name;
  const image=sharp(buf,{limitInputPixels:32e6});
  const meta=await image.metadata();
  assert(meta.format==='png' && (!meta.pages || meta.pages===1),name+' 需要单幅 PNG');
  const w=meta.width,h=meta.height;
  assert(w>=1200 && h>=700 && w/h>=1.3 && w/h<=3,name+' 需要横向高清三视图，收到 '+w+'×'+h);
  const data=await image.flatten({background:'#fff'}).toColourspace('srgb').raw().toBuffer();
  assert.equal(data.length,w*h*3);
  // Sample the outside strips independently of the figure or weapon colours.
  const border=[[],[],[]];
  for(let y=0;y<h;y+=4) for(let x=0;x<w*.025;x+=4) {
    for(const col of [x,w-1-x]) for(let k=0;k<3;++k) border[k].push(data[3*(y*w+col)+k]);
  }
  const paper=border.map(a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)]);
  assert(Math.min(...paper)>155,name+' 需要浅色素底，请检查边缘是否被人物或场景填满');
  const ink=new Uint8Array(w*h),cols=new Uint32Array(w);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const p=y*w+x,i=p*3;
    const depth=Math.max(paper[0]-data[i],paper[1]-data[i+1],paper[2]-data[i+2]);
    // A diffuse ground shadow may extend into both margins, unlike a boot.
    if(depth<(y>h*.90?82:40))continue;
    ink[p]=depth;cols[x]++;
  }

  // A usable gutter is a run of fully empty columns, not just one pale pixel.
  // Each interval in this file is [start,end) in source PNG pixels.
  const gutters=[1,2].map(n=>{
    const center=w*n/3;
    let best=null;
    for(let x=Math.floor(center-w*.105);x<center+w*.105;) {
      if(cols[x]){x++;continue;}
      const a=x;
      while(x<w && !cols[x])x++;
      const score=x-a-.4*Math.abs((a+x)*.5-center);
      if(!best || score>best.score)best={a,b:x,score};
    }
    assert(best && best.b-best.a>=Math.max(8,w*.007),
      name+' '+labels[n-1]+'与'+labels[n]+'之间没有足够空白，请核对轮廓和持物');
    return [best.a,best.b];
  });
  const edges=[0,...gutters.map(([a,b])=>Math.round((a+b)/2)),w];
  const views=labels.map((label,n)=>{
    const a=edges[n],b=edges[n+1],span=b-a;
    const check=(ok,msg)=>assert(ok,name+' '+label+' '+msg);
    let left=a,right=b;
    while(left<right && !cols[left])left++;
    while(right>left && !cols[right-1])right--;
    const area=cols.subarray(a,b).reduce((s,c)=>s+c,0);
    check(area>h*span*.09 && right-left>span*.24,'没有检测到完整的人物');
    check(left>1 && right<w-1,'左右边缘疑似截断');
    // Estimate the torso axis before looking for headgear. A spear point may
    // be taller than the figure, and its ferrule may be lower than the sole.
    let mass=0,weighted=0,top=h,bottom=0;
    for(let y=0;y<h;y++) for(let x=left;x<right;x++) {
      if(!ink[y*w+x])continue;
      if(y<top)top=y;
      if(y>=bottom)bottom=y+1;
      if(y>h*.25 && y<h*.64){mass++;weighted+=x;}
    }
    check(mass>.03*h*span,'躯干区域缺失');
    check(top>0 && bottom<h,'头顶、兵器或脚底疑似被截断');
    const axis=weighted/mass;
    let head=h,foot=-1,feetRows=0;
    for(let y=top;y<bottom;y++) {
      let run=0,widest=0;
      const lower=y>h*.68;
      const radius=span*(lower?.39:.21);
      for(let x=Math.max(left,Math.floor(axis-radius));x<Math.min(right,axis+radius);x++) {
        run=ink[y*w+x]>=(lower?92:48)?run+1:0;
        if(run>widest)widest=run;
      }
      if(!lower && widest>=span*.018 && y<head)head=y;
      if(lower && widest>=span*.045){foot=y;feetRows++;}
    }
    check(head<h*.25 && foot>h*.77 && feetRows>h*.055,'头饰或鞋靴的轮廓不完整');
    const height=foot-head+1;
    check(height>=h*.66,'人物相对画布过小');
    return {view:['front','side','back'][n],bounds:[left,top,right,bottom],
      head,foot,height,fill:round(area/(h*span))};
  });
  const footSpread=spread(views.map(v=>v.foot));
  const heightSpread=spread(views.map(v=>v.height));
  assert(footSpread<=h*.035,name+' 三视图脚底相差 '+footSpread+' 像素，请复核站姿');
  assert(heightSpread<=h*.075,name+' 三视图身高相差 '+heightSpread+' 像素，请复核比例');
  // Give the three panels a common scale and keep whole weapons in frame.
  // UV windows may share blank paper but never include a neighbouring figure.
  const room=views.map((_,i)=>[i?views[i-1].bounds[2]+2:0,i<2?views[i+1].bounds[0]-2:w]);
  const widest=Math.max(...views.map(v=>v.bounds[2]-v.bounds[0]));
  const common=Math.min(widest+Math.round(w*.035),...room.map(([a,b])=>b-a));
  for(const [i,v] of views.entries()) {
    const [lo,hi]=room[i];
    const [l,,r]=v.bounds;
    const size=Math.max(r-l,common);
    const start=clamp(Math.round((l+r-size)/2),lo,hi-size);
    assert(start<=l && start+size>=r,name+' 分区会截断'+labels[i]);
    v.uv=[round(start/w),0,round(size/w),1];
    v.ratio=round(size/h);
  }
  return {name,key:'turns/'+id,width:w,height:h,ratio:round(w/h),
    sha256:hash(buf),cuts:edges.slice(1,3).map(x=>round(x*100/w)),
    gutters,footSpread,heightSpread,views};
}

async function pack(buf) {
  // Re-encode without resizing the artwork, changing its palette or trimming.
  const png=await sharp(buf).png({compressionLevel:9,adaptiveFiltering:true}).toBuffer();
  const before=await sharp(buf).ensureAlpha().raw().toBuffer();
  const after=await sharp(png).ensureAlpha().raw().toBuffer();
  assert(before.equals(after),'PNG 重压缩后像素发生变化');
  return png.length<buf.length?png:buf;
}

function writeIfChanged(file,buffer) {
  if(fs.existsSync(file) && fs.readFileSync(file).equals(buffer))return;
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const temp=file+'.'+process.pid+'.tmp';
  try {
    fs.writeFileSync(temp,buffer,{flag:'wx'});
    fs.renameSync(temp,file);
  } finally {
    if(fs.existsSync(temp))fs.unlinkSync(temp);
  }
}

async function run(argv=[]) {
  const flags=new Set(argv.filter(v=>v.startsWith('--')));
  for(const flag of flags)assert(['--record','--all','--stage','--check-png'].includes(flag),'未知参数 '+flag);
  const record=flags.has('--record'),stage=record||flags.has('--stage');
  const listed=argv.filter(v=>!v.startsWith('--'));
  assert(!(listed.length && flags.has('--all')),'--all 不能与指定角色并用');
  assert(!record || listed.length || flags.has('--all'),'请指定已看过原画的好汉，例如 --record wolf moon');
  const book=fs.existsSync(index)?JSON.parse(fs.readFileSync(index,'utf8')):{};
  Object.keys(book).forEach(checkId);
  const ids=flags.has('--all')?roster:listed.length?listed:roster.filter(id=>book[id]);
  assert(ids.length,'没有已登记的三视图');
  assert.equal(new Set(ids).size,ids.length,'本次角色参数重复');
  const pending=[];
  for(const id of ids) {
    checkId(id);
    const buf=fs.readFileSync(path.join(source,id+'.png'));
    if(!record) {
      assert(book[id],heroes[id].name+' 尚未登记');
      assert.equal(book[id].sha256,hash(buf),heroes[id].name+' 原稿已改动，请先复核后再登记');
    }
    const entry=await measure(id,buf);
    if(record)book[id]=entry;
    else assert.deepEqual(entry,book[id],entry.name+' 的校验记录与三视图不一致');
    const dest=path.join(output,id+'.png');
    if(stage)pending.push([dest,await pack(buf)]);
    else if(flags.has('--check-png')) {
      const a=await sharp(buf).ensureAlpha().raw().toBuffer();
      const b=await sharp(dest).ensureAlpha().raw().toBuffer();
      assert(a.equals(b),entry.name+' 的游戏图与原稿不符，请运行 --stage');
    }
    console.log(id,entry.name,'空白宽',entry.gutters.map(([a,b])=>b-a).join('/'),
      '脚底',entry.views.map(v=>v.foot).join('/'),'身高',entry.views.map(v=>v.height).join('/'));
  }
  const seen=new Map();
  for(const [id,row] of Object.entries(book)) {
    assert(!seen.has(row.sha256),id+' 与 '+seen.get(row.sha256)+' 使用了同一原稿');
    seen.set(row.sha256,id);
  }
  // Finish every measurement and duplicate check before writing any batch.
  for(const [file,png] of pending)writeIfChanged(file,png);
  if(record) {
    const sorted=Object.fromEntries(roster.filter(id=>book[id]).map(id=>[id,book[id]]));
    writeIfChanged(index,Buffer.from(JSON.stringify(sorted,null,2)+'\n'));
  }
  console.log('已核验 '+ids.length+' 份，登记 '+Object.keys(book).length+'/'+roster.length+'，游戏图 '+pending.length+' 份');
  return book;
}

module.exports={measure,run};
if(require.main===module)run(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
