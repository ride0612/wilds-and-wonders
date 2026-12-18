// node chess/tests/audio.cjs [--preview] with Playwright and installed Chrome.
// Uses the Web Audio renderer for both the mix and the interaction checks.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = path.resolve(__dirname, '../src/audio.js');
const build = path.resolve(__dirname, '../../.build/chess');
const scenes = ['menu', 'story', 'prepare', 'combat', 'finale', 'victory', 'defeat'];
const water = ['paper','drum','gong','wind','oar','rain','bamboo','bamboo-cut'];
const cues = ('hover click error start buy roll xp lock sell move equip merge legendary pick open win loss ' +
  'slash arrow bolt cast heal shield crit death clash guard strike cannon thunder volley').split(' ');

function unavailable() {
  const sound = new Folio.Sound();
  sound.mix({ music: -2, effects: 3, muted: false });
  sound.pause(true);
  sound.unlock();
  sound.pause(false);
  for (const scene of scenes) sound.scene(scene);
  for (const cue of cues.concat(water)) sound.sfx(cue);
  sound.dispose();
  sound.dispose();
  sound.unlock();
}
require(src);
unavailable();
globalThis.AudioContext = class { constructor() { throw new Error('Audio unavailable'); } };
unavailable();
delete globalThis.AudioContext;

// Read the private chart in an isolated test scope without enlarging the game API.
const context = {};
require('node:vm').runInNewContext(fs.readFileSync(src, 'utf8').replace(
  '})(globalThis);', 'Object.assign(G,{plans,tones,score,instruments,effect});})(globalThis);'), context);
for(const [cue,intervals] of [['bamboo',[0,.49,.68]],['bamboo-cut',[0,.49]]]){
  const hits=[];
  context.effect(cue,(kind,at,n,len)=>hits.push({kind,at,n,len}),0);
  assert(hits.every(h=>h.kind==='wood'));
  assert.deepEqual(hits.map(x=>x.at),intervals);
  assert(hits[0].len>2*hits[1].len);
}
const tests = { water:water.length*4, transitions:70, cues:cues.length*2, stress:10, rush:14 };
for (const scene of scenes) {
  const { bpm, beats, bass, bars, mode } = context.plans[scene];
  assert.equal(bars.length,bass.length);
  assert.equal(bars.length % 8,0);
  assert.equal(context.tones[bars.at(-1)[0]], mode === '宫' ? 62 : 59);
  for (const [j,bar] of bars.entries()) {
    assert.equal(bar.length,2*beats,scene + ' ' + bar);
    for (const token of bar) assert(token in context.tones || '.-'.includes(token),bar);
    const chart = [];
    context.score(scene,j,(type,at,n,len,gain,pan) => {
      assert(at >= 0 && at < beats*60/bpm && len > 0 && gain > 0 && Math.abs(pan)<=1);
      if (type in context.instruments) assert([2,4,6,9,11].includes(n%12), scene + ' pitch ' + n);
      chart.push([type,at,n,len,gain,pan]);
    });
    const repeat = [];
    context.score(scene,j+bars.length,(...args) => repeat.push(args.slice(0,6)));
    assert.deepEqual(chart, repeat);
  }
  tests[scene] = Math.ceil((bars.length+1)*60*beats/bpm);
}

async function render({ name, duration, cues, water, scenes, preview }) {
  const rush = name === 'rush';
  const sr = rush ? 48000 : 24000, render = new OfflineAudioContext(2, sr * duration, sr);
  let time = 0, starts = 0, pulse;
  // Advance the application clock while queueing the native graph offline.
  Object.defineProperties(render, {
    currentTime: { get: () => time },
    resume: { value: () => {} },
    close: { value: () => {} }
  });
  const make = render.createBufferSource.bind(render);
  render.createBufferSource = () => { starts++; return make(); };
  window.AudioContext = function () { return render; };
  window.setInterval = fn => { pulse = fn; return 0; };
  const sound = new Folio.Sound();
  const fx = name === 'water' ? water : name === 'cues' ? cues : null;
  const spacing = name === 'water' ? 4 : 2;
  if (fx) sound.mix({ music: 0, effects: 1 });
  if (name === 'stress' || rush) sound.mix({ music: 1, effects: 1 });
  sound.scene(name === 'stress' ? 'finale' : name);
  sound.unlock();
  if (!pulse) throw new Error('Web Audio initialization failed');
  let peakBatch = 0;
  const times = [];
  for (let tick = 0; tick < duration * 10; tick++) {
    time = tick / 10;
    const prev = starts, t0 = performance.now();
    pulse();
    if (starts > prev) times.push(performance.now()-t0);
    if (fx && tick % (spacing*10) === 0) {
      const i = tick / (spacing*10);
      sound.sfx(fx[i], i % 2 ? .76 : -.76);
    }
    if (rush && tick % 10 === 0) {
      const target = scenes[(tick/10)%scenes.length];
      const switchAt = performance.now();
      sound.scene(target);
      times.push(performance.now()-switchAt);
      const active = sound._track;
      sound.scene(target);
      sound.scene('unknown');
      if (active.name !== target || sound._track !== active) throw new Error('Scene restarted');
    }
    if (name === 'stress' || rush) {
      if (tick === 70) sound.mix({ muted: true });
      if (tick === 80) sound.mix({ muted: false });
      const before = starts;
      for (let j = 0; j < 30; j++) {
        if (rush) sound.sfx(cues[tick % 17], j%2 ? -2 : 2);
        for (const cue of cues.slice(17)) sound.sfx(cue, j % 3 - 1);
        for (const cue of water) sound.sfx(cue, j % 3 - 1);
        sound.sfx(cues[tick % 17]);
      }
      peakBatch = Math.max(peakBatch, starts - before);
    }
    if (name === 'transitions' && tick % 100 === 0) {
      sound.scene(scenes[tick/100]);
      sound.sfx(['paper','wind','buy','drum','gong','win','loss'][tick/100]);
    }
    if (name === 'transitions' && tick === 132) sound.sfx('oar',-.5);
    if (name === 'transitions' && tick === 166) sound.sfx('rain',.3);
  }
  const bytes = [...sound._bank.values()].reduce((sum,b) => sum + b.buffer.length*4,0);
  const t1 = performance.now();
  const result = await render.startRendering();
  const renderMs = performance.now()-t1;
  sound.dispose();
  const l = result.getChannelData(0), r = result.getChannelData(1);
  let peak = 0, energy = 0, quiet = Infinity, jump = 0, mutePeak = 0;
  const chunks = [];
  for (let i = 0; i < l.length; i += sr / 2) {
    let el = 0, er = 0;
    for (let j = i; j < i + sr / 2; j++) {
      const max = Math.max(Math.abs(l[j]), Math.abs(r[j]));
      peak = Math.max(peak, max);
      if (j > sr * 7.3 && j < sr * 7.95) mutePeak = Math.max(mutePeak, max);
      if (j) jump = Math.max(jump, Math.abs(l[j] - l[j-1]), Math.abs(r[j] - r[j-1]));
      el += l[j] ** 2;
      er += r[j] ** 2;
    }
    energy += el + er;
    quiet = Math.min(quiet, Math.sqrt((el + er) / sr));
    chunks.push([el, er]);
  }
  const onsetMs = [];
  const effects = fx ? fx.map((cue, i) => {
    const [a, b] = chunks[i * spacing * 2];
    if (a + b < .02 || (i % 2 ? b : a) < 2 * (i % 2 ? a : b)) throw new Error('Missing or misplaced ' + cue);
    if (name === 'water') {
      const first = i * spacing * sr;
      let j = first;
      while (j < first + sr / 2 && Math.max(Math.abs(l[j]),Math.abs(r[j])) < .004) j++;
      onsetMs.push(Math.round((j-first)*1000/sr));
    }
    return cue;
  }) : [];
  // Per-channel DC offset and peak-to-RMS crest, plus a short window RMS peak.
  const stats = [l,r].map(channel => {
    let sum=0, squares=0, high=0, block=0, max=0;
    for (let i=0; i<channel.length; i++) {
      const x=channel[i];
      sum+=x; squares+=x*x; block+=x*x; high=Math.max(high,Math.abs(x));
      if ((i+1)%(sr/20)===0) { max=Math.max(max,block); block=0; }
    }
    return { dc:sum/channel.length, crest:high/Math.sqrt(squares/channel.length),
      maxRmsDb:10*Math.log10(max/(sr/20)) };
  });
  let wav = '';
  if (preview && (name === 'transitions' || fx)) {
    const frames = l.length, bytes = new Uint8Array(44 + frames * 4), view = new DataView(bytes.buffer);
    function label(offset, s) { bytes.set(new TextEncoder().encode(s), offset); }
    label(0, 'RIFF'); label(8, 'WAVEfmt '); label(36, 'data');
    for (const [at, value] of [[4,bytes.length-8],[16,16],[24,sr],[28,sr*4],[40,frames*4]]) view.setUint32(at,value,true);
    for (const [at, value] of [[20,1],[22,2],[32,4],[34,16]]) view.setUint16(at,value,true);
    for (let i = 0; i < frames; i++) {
      view.setInt16(44 + i * 4, l[i] * 32767, true);
      view.setInt16(46 + i * 4, r[i] * 32767, true);
    }
    for (let i = 0; i < bytes.length; i += 24576) wav += btoa(String.fromCharCode(...bytes.subarray(i,i+24576)));
  }
  times.sort((a,b)=>a-b);
  return { name, sr, duration, starts, peak, jump, rms: Math.sqrt(energy / (2*l.length)), quiet, mutePeak, peakBatch, effects,
    stats, onsetMs, bytes, renderMs, maxPumpMs:times.at(-1), medianPumpMs:times[times.length>>1], wav };
}

(async () => {
  const runtime = path.join(require('node:os').homedir(), '.cache', 'codex-runtimes',
    'codex-primary-runtime', 'dependencies', 'node');
  const { chromium } = require(require.resolve('playwright', { paths: [__dirname, runtime] }));
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  const preview = process.argv.includes('--preview');
  const errors = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', e => errors.push(String(e)));
    page.on('request', req => errors.push(req.url()));
    page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
    await page.addScriptTag({ path: src });
    await page.evaluate(() => {
      window.s = new Folio.Sound();
      s.scene('prepare');
      s.mix({music: .35, effects: .65, muted: false});
      document.body.innerHTML = '<button>Play</button>';
      document.querySelector('button').onclick = () => {
        const t = performance.now();
        s.unlock();
        window.elapsed = performance.now() - t;
        window.ctx = s._ctx;
        s.unlock();
        s.sfx('click');
      };
    });
    await page.waitForFunction(() => s._idle === undefined, null, {timeout:4000});
    assert(await page.evaluate(() => s._ctx === null && s._bank.size >= 10));
    await page.click('button');
    await page.waitForFunction(() => ctx && ctx.state === 'running' && ctx.currentTime > .2, null, {timeout:5000});
    console.log('Unlock ms', await page.evaluate(() => elapsed));
    assert(await page.evaluate(() => ctx === s._ctx && s._track.name === 'prepare'));
    await page.evaluate(() => {
      s.scene('combat'); s.scene('combat'); s.pause(true); s.pause(false);
      Object.defineProperty(document, 'hidden', {configurable:true, value:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForFunction(() => ctx.state === 'suspended', null, {timeout:3000});
    await page.evaluate(() => {
      s.pause(true);
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
      s.scene('finale');
    });
    assert(await page.evaluate(() => ctx.state === 'suspended'));
    await page.evaluate(() => s.pause(false));
    await page.waitForFunction(() => ctx.state === 'running' && s._track.name === 'finale');
    await page.evaluate(() => { s.dispose(); s.dispose(); s.unlock(); });
    await page.waitForFunction(() => ctx.state === 'closed' && !s._ctx);

    const report = {unlockMs: await page.evaluate(() => elapsed), results:[]};
    for (const [name,duration] of Object.entries(tests)) {
      const {wav,...r} = await page.evaluate(render, {name,duration,cues,water,scenes,preview});
      report.results.push(r);
      console.log(name, 'sources',r.starts,'peak',r.peak.toFixed(4),'rms',r.rms.toFixed(4),'quiet',r.quiet.toFixed(5),'jump',r.jump.toFixed(4));
      assert(r.peak > .02 && r.peak < .951 && r.rms > .003, JSON.stringify(r));
      assert(r.stats.every(s=>Math.abs(s.dc)<.002 && s.crest > 1 && s.maxRmsDb < 0),JSON.stringify(r));
      assert(r.bytes < 24*1024*1024 && r.renderMs < duration*1000 && Number.isFinite(r.maxPumpMs),JSON.stringify(r));
      if (name === 'water') {
        assert.deepEqual(r.effects,water);
        assert(r.onsetMs.every(ms=>ms >= 6 && ms <= 55),JSON.stringify(r));
      }
      else if (name === 'cues') assert.deepEqual(r.effects,cues);
      else if (name === 'stress' || name === 'rush') assert(r.peakBatch <= 30 && r.mutePeak < .00001, JSON.stringify(r));
      else assert(r.quiet > .0002, JSON.stringify(r));
      if (wav) {
        fs.mkdirSync(build, {recursive:true});
        const label = name === 'water' ? 'foley' : name;
        fs.writeFileSync(path.join(build,'audio-water-' + label + '.wav'),Buffer.from(wav,'base64'));
      }
    }
    assert.deepEqual(errors, []);
    if (preview) fs.writeFileSync(path.join(build,'audio-water-test.json'),JSON.stringify(report,null,2));
    console.log('Passed complete loops, cues, panning, transitions, stress, mute, lifecycle, silent fallback and no requests.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
