// Stage the missing Water Margin tracks beside the native build, never in it.
// node chess/tests/audio-native.cjs --bake     (local Chrome, offline)
// node chess/tests/audio-native.cjs --check    (Node only)
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const {createHash} = require('node:crypto');
const read = file => fs.readFileSync(file, 'utf8');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const root = path.resolve(__dirname, '..');
const native = path.join(root, 'ue5/Content/Folio/Audio');
const output = path.resolve(root, '../.build/chess/audio-native');
const audio = path.join(output, 'Audio');
const exporter = path.join(root, 'ue5/Tools/export-audio.cjs');
const source = path.join(root, 'src/audio.js');

// The production exporter is a CLI. Load its declarations only, without
// calling run() or giving the renderer write access to the project's Audio/.
const tool = read(exporter);
const end = tool.indexOf('async function run()');
assert(end > 0, 'Review native exporter entry point before baking');
const api = vm.runInNewContext(tool.slice(0,end) +
  '\n({sr, code, clips, render, inspect, samePcm, plans:charts.Folio.plans})', {
  __dirname: path.dirname(exporter), console,
  require(key) {
    if (key === 'node:fs') return {readFileSync:fs.readFileSync, existsSync:fs.existsSync};
    assert(['node:assert/strict','node:path','node:vm','node:os'].includes(key), key);
    return require(key);
  }
}, {filename:exporter});
const {sr, code, clips, render, inspect, samePcm, plans} = api;
assert.equal(sr,24000);
const chart = {};
vm.runInNewContext(read(source).replace('})(globalThis);',
  'G.effects = Object.keys(gaps);})(globalThis);'),chart);
const existing = new Set(clips.map(c => c.cue || c.name));
// Duration includes release. The third column is the loudest 50 ms RMS,
// with low levels for atmosphere beneath the narration and short UI cues.
const settings = [
  ['paper', .62, .075], ['drum', 1.36, .156], ['wind', 3.65, .041],
  ['oar', 1.83, .074], ['rain', 3.82, .036],
  ['bamboo', 1.08, .103], ['bamboo-cut', .91, .103],
  ['hover', .27, .038], ['error', .62, .095], ['start', 1.67, .148],
  ['xp', .91, .114], ['lock', .48, .10], ['sell', .68, .101],
  ['equip', 1.08, .119], ['legendary', 2.57, .161], ['pick', 1.19, .113],
  ['open', 1.14, .089]
];
const additions = Object.entries(plans).filter(([name])=>!existing.has(name))
  .map(([name,p])=>({name,loop:true,count:Math.round(sr*60*p.beats*p.bars.length/p.bpm),
    level:name==='story' ? .060 : .072}))
  .concat(settings.filter(([key])=>!existing.has(key))
    .map(([name,seconds,level])=>({name,cue:name,count:Math.round(sr*seconds),loop:false,level})));
const all = [...clips,...additions];
assert.equal(new Set(all.map(c=>c.name)).size,all.length,'Native key collision');
assert.deepEqual(all.map(c=>c.cue||c.name).sort(),
  Object.keys(plans).concat(chart.effects).sort(),'Unmapped music or effect');
const fileFor = c => path.join(existing.has(c.cue||c.name) ? native : audio,c.name+'.pcm');
const sample = (raw,i) => raw.readInt16LE(2*i) / 32767;

function measure(clip,raw) {
  inspect(clip,raw);
  const {name,count,loop}=clip;
  let peak=0,sum=0,maxBlock=0,block=0,first=-1;
  for(let i=0;i<count;i++){
    const x=sample(raw,i);
    if(first<0 && Math.abs(x)>.004) first=i;
    peak=Math.max(peak,Math.abs(x));
    sum+=x*x;
    block+=x*x;
    if((i+1)%(sr/20)===0){maxBlock=Math.max(maxBlock,block);block=0;}
  }
  const rms=Math.sqrt(sum/count), rms50=Math.sqrt(maxBlock/(sr/20));
  const seam=Math.abs(sample(raw,0)-sample(raw,count-1));
  if(loop){
    assert(Math.abs(rms-clip.level)<.005,name+' music balance');
    // Test the actual join and its slope at the two adjacent samples.
    const delta=sample(raw,0)-sample(raw,count-1);
    assert(Math.abs(delta-(sample(raw,1)-sample(raw,0)))<.013,name+' loop start');
    assert(Math.abs(delta-(sample(raw,count-1)-sample(raw,count-2)))<.013,name+' loop end');
  } else {
    assert.equal(sample(raw,0),0,name);
    assert.equal(sample(raw,count-1),0,name);
    assert(first>=0 && first<sr*.09,name+' delayed onset');
  }
  return {name,source:clip.cue||name,loop,count,seconds:count/sr,peak,rms,rms50,seam,
    onsetMs:first*1000/sr,sha256:digest(raw)};
}

// The bridge signal is two full calls and one interrupted call. Verify that
// rendering and normalization preserve all eight attacks and the missing ninth.
function signalCheck(bank) {
  const full=bank.get('bamboo'), cut=bank.get('bamboo-cut');
  const hits=[];
  for(const [j,raw] of [full,full,cut].entries()){
    for(const t of [0,.49,.68]){
      let peak=0;
      for(let i=0;i<sr*.06;i++)peak=Math.max(peak,Math.abs(sample(raw,Math.round(sr*t)+i)));
      if(peak>.05)hits.push(Math.round((j*1.12+t)*1000));
      else assert(peak<.02,'Unexpected tail masking the broken reply');
    }
  }
  assert.deepEqual(hits,[0,490,680,1120,1610,1800,2240,2730]);
  return hits;
}

function preview(bank) {
  // Demonstration only. Each twelve-second section has a short edge fade.
  const duration=48, data=new Float32Array(sr*duration);
  function mix(key,at,gain,length=Infinity) {
    const raw=bank.get(key), start=Math.round(at*sr);
    const count=Math.min(raw.length/2,sr*length,data.length-start);
    for(let i=0;i<count;i++){
      const edge=Number.isFinite(length)?Math.min(1,i/(sr*.16),(count-i)/(sr*.55)):1;
      data[start+i]+=sample(raw,i)*gain*edge;
    }
  }
  ['story','finale','victory','defeat'].forEach((key,i)=>mix(key,12*i,.42,12));
  mix('paper',.12,.36);mix('rain',.38,.28);mix('oar',4.5,.33);
  mix('bamboo',7,.42);mix('bamboo',8.12,.42);mix('bamboo-cut',9.24,.42);
  mix('drum',12.2,.34);mix('wind',36.4,.32);
  const wav=Buffer.alloc(44+2*data.length);
  wav.write('RIFF'); wav.write('WAVEfmt ',8); wav.write('data',36);
  for(const [i,x] of [[4,wav.length-8],[16,16],[24,sr],[28,2*sr],[40,wav.length-44]])wav.writeUInt32LE(x,i);
  for(const [i,x] of [[20,1],[22,1],[32,2],[34,16]])wav.writeUInt16LE(x,i);
  for(let i=0;i<data.length;i++){
    assert(Math.abs(data[i])<.94,'Demo overload');
    wav.writeInt16LE(Math.round(32767*data[i]),44+i*2);
  }
  return wav;
}

async function bake() {
  const runtime=path.join(os.homedir(),'.cache','codex-runtimes','codex-primary-runtime','dependencies','node');
  const {chromium}=require(require.resolve('playwright',{paths:[__dirname,runtime]}));
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
  const baked=new Map(),errors=[];
  try{
    const page=await browser.newPage({offline:true});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>errors.push(r.url()));
    await page.addScriptTag({content:code});
    for(const clip of additions){
      const raw=Buffer.from(await page.evaluate(render,{sr,clip}),'base64');
      measure(clip,raw);
      baked.set(clip,raw);
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
  fs.mkdirSync(audio,{recursive:true});
  for(const [clip,raw] of baked){
    const file=fileFor(clip);
    assert.equal(path.dirname(file),audio);
    if(!samePcm(file,raw))fs.writeFileSync(file,raw);
  }
}

async function main() {
  const report=path.join(output,'manifest.json'), demo=path.join(output,'preview.wav');
  const check=process.argv.includes('--check');
  const write=process.argv.includes('--bake') || (!check && !fs.existsSync(report));
  assert(!(write&&check),'Choose --bake or --check');
  if(write)await bake();
  assert.deepEqual(fs.readdirSync(audio).filter(f=>f.endsWith('.pcm')).sort(),
    additions.map(c=>c.name+'.pcm').sort(),'Staging must contain only the missing keys');
  const bank=new Map(), manifest={sampleRate:sr,channels:1,format:'s16le',
    audioSource:digest(read(source)),nativeExporter:digest(tool),staged:[],installed:[]};
  for(const clip of all){
    const raw=fs.readFileSync(fileFor(clip));
    bank.set(clip.name,raw);
    const info=measure(clip,raw);
    (existing.has(info.source)?manifest.installed:manifest.staged).push(info);
  }
  manifest.signalMs=signalCheck(bank);
  const wav=preview(bank);
  manifest.preview=digest(wav);
  if(write){
    fs.writeFileSync(demo,wav);
    fs.writeFileSync(report,JSON.stringify(manifest,null,2)+'\n');
  } else {
    assert.deepEqual(JSON.parse(read(report)),manifest,'Native inputs or staged PCM changed');
    assert.equal(digest(fs.readFileSync(demo)),manifest.preview);
  }
  console.log('Validated',clips.length,'installed +',additions.length,'staged, signal',manifest.signalMs);
}
main().catch(e=>{console.error(e);process.exitCode=1;});
