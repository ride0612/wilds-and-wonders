'use strict';

// node chess/tools/prepare-heroes.cjs          stage & proof only
// node chess/tools/prepare-heroes.cjs --apply verify reviewed files, then replace the 24 WebPs
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const runtime = path.join(require('node:os').homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node');
const sharp = require(require.resolve('sharp', {paths: [__dirname, runtime]}));
const {prompts} = require('./heroes-prompts.json');
require('../src/roster.js');
const {heroes, ids, traitNames} = globalThis.Folio;
const build = path.resolve(__dirname, '../../.build/chess');
const source = path.join(build, 'shuihu/art');
const stage = path.join(build, 'heroes-water');
const proof = path.join(build, 'heroes-water.jpg');
const report = path.join(build, 'heroes-water.json');
const target = path.resolve(__dirname, '../art/heroes');
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
const raw = {width:720, height:480, channels:3};
const quality = 94;
const avatarScale = 1.22;
// Manually annotated pupil centres on the six reviewed PNGs (sheet coordinates).
// Measure both pupils against the circular clip after center cover and CSS zoom.
const pupils = [
  [368,233,449,221], [1120,157,1192,147], [418,663,476,649], [1149,649,1213,649],
  [408,100,458,107], [1133,123,1190,137], [398,635,457,646], [1097,626,1156,628],
  [403,176,469,180], [1131,158,1206,159], [294,677,358,666], [1050,671,1114,660],
  [447,158,514,158], [1145,154,1209,153], [452,666,516,658], [1178,724,1236,737],
  [379,169,442,187], [1121,126,1199,130], [455,708,531,698], [1158,653,1225,672],
  [384,149,448,140], [1140,169,1207,164], [423,684,487,680], [1121,674,1186,675],
];

function eyeMargin(id, rect) {
  const [x1,y1,x2,y2] = pupils[heroes[id].index];
  const x = rect.left + rect.width/2, y = rect.top + rect.height/2;
  const scale = Math.max(720/rect.width, 480/rect.height);
  const distance = Math.max(Math.hypot(x1-x,y1-y),Math.hypot(x2-x,y2-y));
  return +(25 - distance*scale*avatarScale*50/480).toFixed(2);
}

function checkOrder() {
  assert.equal(prompts.length, 6);
  assert.equal(new Set(ids).size, 24);
  assert.deepEqual(prompts.flatMap(p => p.ids), ids);
  for (const [i,p] of prompts.entries()) {
    assert.equal(p.file, 'heroes-' + i + '.png');
    assert.equal(p.ids.length, 4);
    for (const [j,id] of p.ids.entries()) {
      assert(/^[a-z]+$/.test(id));
      const h = heroes[id];
      assert(p.prompt.split('\n').at(j-4).includes(h.name + '（' + h.title + '）：' + h.art), id);
    }
  }
}

// Find the strongest continuous RGB discontinuity near the expected midpoint.
// Require agreement across both halves to avoid selecting a weapon or horizon.
function seam(data, span, length, dx, dy) {
  const peaks = [];
  for (const half of [0,1]) {
    let best = -1, at;
    for (let x = Math.floor(span*.45); x < span*.55; x++) {
      let sum = 0;
      for (let y = Math.floor(length*half/2)+8; y < length*(half+1)/2-8; y++) {
        const k = x*dx + y*dy;
        for (let c=0;c<3;c++) sum += Math.abs(data[k+c] - data[k+c-dx]);
      }
      if (sum > best) { at = x; best = sum; }
    }
    peaks.push(at);
  }
  assert(Math.abs(peaks[0]-peaks[1]) <= 3, 'Inspect inconsistent panel edges ' + peaks);
  return Math.round((peaks[0]+peaks[1])/2);
}

// Per-image PSNR as in FFmpeg vf_psnr. Also test luminance to catch detail loss.
function psnr(a,b) {
  assert.equal(a.length,b.length);
  let rgb = 0, y = 0;
  for (let i=0; i<a.length; i+=3) {
    const r=a[i]-b[i], g=a[i+1]-b[i+1], bl=a[i+2]-b[i+2];
    rgb += r*r + g*g + bl*bl;
    y += (.299*r + .587*g + .114*bl)**2;
  }
  const db = mse => +(10*Math.log10(255**2/mse)).toFixed(2);
  return {rgb:db(rgb/a.length), luma:db(y*3/a.length)};
}

async function makeCard(image, id, rect) {
  const margin = eyeMargin(id,rect);
  assert(margin >= 3, heroes[id].name+' avatar eye margin: '+margin+'px');
  const ref = await image.clone().extract(rect).resize(720,480,{fit:'cover',kernel:'lanczos3'}).raw().toBuffer();
  const bytes = await sharp(ref,{raw}).webp({quality,smartSubsample:true,effort:6}).toBuffer();
  const {data,info} = await sharp(bytes).raw().toBuffer({resolveWithObject:true});
  assert.deepEqual([info.width,info.height,info.channels],[720,480,3]);
  const scores = psnr(ref,data);
  assert(scores.rgb >= 29 && scores.luma >= 35, id + ' ' + JSON.stringify(scores));
  await fs.writeFile(path.join(stage,id+'.webp'), bytes);
  return {id,name:heroes[id].name,rect,quality,eyeMarginPx:margin,...scores,size:bytes.length,sha256:hash(bytes)};
}

async function render(p,atlas) {
  const image = sharp(atlas).removeAlpha();
  const {data,info:{width:w,height:h,channels}} = await image.clone().raw().toBuffer({resolveWithObject:true});
  assert(w>=1440 && h>=960 && channels===3, p.file);
  const x = seam(data,w,h,3,w*3);
  const y = seam(data,h,w,w*3,3);
  console.log(p.file, w,h,'split',x,y);
  const result = [];
  for (const [i,id] of p.ids.entries()) {
    const left=(i%2?x:0)+4, top=(i<2?0:y)+4;
    const width=(i%2?w:x)-4-left, height=(i<2?y:h)-4-top;
    assert(Math.abs(width/height-1.5)<.16, id+' aspect ratio');
    result.push(await makeCard(image,id,{left,top,width,height}));
  }
  return result;
}

// Proof the actual compressed image both as a full card and as a circular .face
// (square cover, centered, 1.22x CSS scale, 50px).
async function contact(cards) {
  const width=1728, height=2140, layers=[], labels=[];
  const title = (x,y,size,fill,text) => labels.push(
    `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}">${text}</text>`);
  title(30,52,34,'#f1d5a3','水浒传   /   梁山二十四将');
  title(1294,50,18,'#bfafa1','角色卡面  720 × 480　 ·　圆形头像  50 px');
  for (const [i,card] of cards.entries()) {
    const left=30+i%4*420, top=82+Math.floor(i/4)*342;
    const h=heroes[card.id], file=path.join(stage,h.id+'.webp');
    const input=await sharp(file).resize(408,272).png().toBuffer();
    layers.push({input,left,top});
    const mask=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50"><circle cx="25" cy="25" r="25" fill="white"/></svg>');
    const side=2*Math.round(240/avatarScale);
    const avatar=await sharp(file).extract({left:(720-side)/2,top:(480-side)/2,width:side,height:side})
      .resize(50,50).composite([{input:mask,blend:'dest-in'}]).png().toBuffer();
    layers.push({input:avatar,left,top:top+279});
    title(left+63,top+312,22,'#fff1da',h.name);
    title(left+142,top+311,17,h.color,h.title);
    title(left+243,top+311,16,'#cdb88c',traitNames[h.origin]+'  ·  '+traitNames[h.role]);
    title(left+365,top+311,15,'#cdb88c','#'+h.seat);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><g font-family="Microsoft YaHei, sans-serif">${labels.join('')}</g></svg>`;
  layers.push({input:Buffer.from(svg),left:0,top:0});
  await sharp({create:{width,height,channels:3,background:'#151b21'}})
    .composite(layers).jpeg({quality:94,chromaSubsampling:'4:4:4'}).toFile(proof);
}

async function main() {
  checkOrder();
  const sheets=await Promise.all(prompts.map(p=>fs.readFile(path.join(source,p.file))));
  const hashes=sheets.map(hash);
  assert.equal(new Set(hashes).size,6);
  if (process.argv[2]==='--apply') {
    const check=JSON.parse(await fs.readFile(report,'utf8'));
    assert.deepEqual(hashes,check.hashes);
    assert.equal(hash(await fs.readFile(proof)),check.proof);
    assert.deepEqual(check.cards.map(c=>c.id),ids);
    const batch=[];
    for (const card of check.cards) {
      const bytes=await fs.readFile(path.join(stage,card.id+'.webp'));
      assert.equal(hash(bytes),card.sha256,card.id);
      batch.push({file:path.join(target,card.id+'.webp'),bytes});
    }
    for (const {file,bytes} of batch) await fs.writeFile(file,bytes);
    for (const {file,bytes} of batch) assert(bytes.equals(await fs.readFile(file)),file);
    console.log('Verified 24 deployed cards.');
    return;
  }
  await fs.mkdir(stage,{recursive:true});
  const cards=[];
  for(const [i,p] of prompts.entries()) cards.push(...await render(p,sheets[i]));
  assert.equal(new Set(cards.map(c=>c.sha256)).size,24);
  await contact(cards);
  await fs.writeFile(report,JSON.stringify({hashes,cards,proof:hash(await fs.readFile(proof))},null,2)+'\n');
  console.table(cards.map(({name,rgb,luma,size})=>({name,rgb,luma,size})));
  console.log('Total bytes',cards.reduce((s,c)=>s+c.size,0),'Review',proof);
}
main().catch(error=>{ console.error(error); process.exitCode=1; });
