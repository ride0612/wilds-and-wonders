// node chess/ue5/Tools/export-audio.cjs [--check]
// Bake the project's original Web Audio scores into mono 24 kHz S16LE.
// Chrome and Playwright are only needed when rebuilding the clips.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const sr = 24000;
const out = path.resolve(__dirname, '../Content/Folio/Audio');
const src = path.resolve(__dirname, '../../src/audio.js');
// As in chess/tests/audio.cjs, expose the charts inside an isolated renderer.
const code = fs.readFileSync(src, 'utf8').replace('})(globalThis);',
  'Object.assign(Folio, {plans,score,effect});})(globalThis);');
const charts = {};
vm.runInNewContext(code, charts);
const music = ['menu', 'prepare', 'combat'];
// name, original cue, duration incl. tail, peak short-window RMS target.
const cues = [
  ['click', 'click', .30, .092], ['buy', 'buy', .78, .126],
  ['deploy', 'move', .44, .116], ['star', 'merge', 1.94, .158],
  ['roll', 'roll', .64, .110], ['cast', 'cast', .90, .136],
  ['blade', 'slash', .35, .116], ['arrow', 'arrow', .38, .115],
  ['hit', 'clash', .55, .124], ['crit', 'crit', .71, .173],
  ['heal', 'heal', 1.06, .110], ['shield', 'shield', .83, .117],
  ['death', 'death', .92, .145], ['win', 'win', 2.04, .167],
  ['lose', 'loss', 1.88, .148], ['strike', 'strike', .76, .151],
  ['cannon', 'cannon', 1.06, .174], ['thunder', 'thunder', .92, .154],
  ['guard', 'guard', .48, .115], ['gong', 'gong', 2.42, .132],
  ['volley', 'volley', .44, .119], ['bolt', 'bolt', .50, .106]
];
const clips = music.map(name => {
  const {bars, bpm, beats} = charts.Folio.plans[name];
  return {name, count: Math.round(sr * 60 * beats * bars.length / bpm), loop: true, level: .072};
}).concat(cues.map(([name, cue, duration, level]) =>
  ({name, cue, count: Math.round(sr * duration), loop: false, level})));

async function render({sr, clip}) {
  const {name, cue, count, loop, level} = clip;
  const plan = Folio.plans[name];
  const period = loop ? 60 * plan.beats / plan.bpm : 0;
  // Prime the real reverb, low-cut filter and sustained strings with four
  // bars from the end. Render an exact integer number of samples per loop.
  const pre = Math.round(sr * (loop ? period * 4 : .12));
  const ctx = new OfflineAudioContext(2, pre + count, sr);
  window.AudioContext = function () { return ctx; };
  window.requestIdleCallback = undefined;
  Object.defineProperties(ctx, {resume: {value() {}}, close: {value() {}}});
  const sound = new Folio.Sound();
  sound._pump = () => {};
  sound.mix({music: 1, effects: 1});
  sound.unlock();
  clearInterval(sound._pulse);
  if (!sound._master) throw Error('Audio initialization failed');
  sound._master.gain.cancelScheduledValues(0);
  sound._master.gain.value = 1;
  const bus = {node: loop ? sound._music : sound._effects};
  const play = start => (type, at, ...args) => sound._play(bus, start / sr + at, type, ...args);
  if (loop) {
    for (let i = -4; i < plan.bars.length; i++) {
      const bar = i < 0 ? i + plan.bars.length : i;
      const start = pre + Math.round(bar * period * sr) - (i < 0 ? count : 0);
      Folio.score(name, bar, play(Math.max(0, start)));
    }
  } else Folio.effect(cue, play(pre), 0);
  const result = await ctx.startRendering();
  sound.dispose();
  const left = result.getChannelData(0), right = result.getChannelData(1);
  const mono = j => .5 * (left[j] + right[j]);
  const samples = new Float32Array(count);
  let peak = 0, power = 0, rms50 = 0, block = 0;
  const fade = Math.round(sr * (loop ? .07 : .048));
  for (let i = 0; i < count; i++) {
    let x = mono(pre + i);
    if (i >= count - fade) {
      // Blend toward the audio immediately preceding sample 0. The beat
      // grid stays unchanged. One-shots instead release to digital silence.
      const a = .5 + .5 * Math.cos(Math.PI * (count - i - 1) / (fade - 1));
      x += ((loop ? mono(pre + i - count) : 0) - x) * a;
    }
    if (!loop && i < 24) x *= i / 24;
    if (!Number.isFinite(x)) throw Error('Nonfinite sample in ' + name);
    samples[i] = x;
    peak = Math.max(peak, Math.abs(x));
    power += x * x;
    block += x * x;
    if ((i + 1) % (sr / 20) === 0) {
      rms50 = Math.max(rms50, Math.sqrt(block / (sr / 20)));
      block = 0;
    }
  }
  if (peak <= .001) throw Error('Silent source ' + name);
  const gain = Math.min((loop ? .46 : .72) / peak, level / (loop ? Math.sqrt(power / count) : rms50));
  const raw = new Uint8Array(count * 2);
  const view = new DataView(raw.buffer);
  for (let i = 0; i < count; i++) view.setInt16(i * 2, Math.round(samples[i] * 32767 * gain), true);
  let base64 = '';
  for (let i = 0; i < raw.length; i += 24576) {
    base64 += btoa(String.fromCharCode(...raw.subarray(i, i + 24576)));
  }
  return base64;
}

function inspect({name, count, loop}, raw) {
  assert.equal(raw.length, count * 2, name + ' length');
  let peak = 0, power = 0, dc = 0, block = 0, quiet = Infinity;
  for (let i = 0; i < count; i++) {
    const x = raw.readInt16LE(2 * i) / 32767;
    dc += x;
    power += x * x;
    block += x * x;
    peak = Math.max(peak, Math.abs(x));
    if ((i + 1) % sr === 0) {
      quiet = Math.min(quiet, Math.sqrt(block / sr));
      block = 0;
    }
  }
  const rms = Math.sqrt(power / count);
  const seam = Math.abs(raw.readInt16LE(0) - raw.readInt16LE(raw.length - 2)) / 32767;
  assert.ok(peak > .05 && peak < .73 && rms > .004, name + ' level');
  assert.ok(Math.abs(dc / count) < .003, name + ' DC');
  if (loop) assert.ok(quiet > .002 && seam < .02, name + ' loop');
  else assert.equal(seam, 0, name + ' edges');
  console.log(name.padEnd(9), (count / sr).toFixed(6), 's  peak', peak.toFixed(3),
    'rms', rms.toFixed(4), 'seam', seam.toFixed(5));
}

// Web Audio can sum independent voices in a different order between runs.
// Avoid churning whole binary tracks over one unit of 16-bit quantisation.
function samePcm(file, raw) {
  if (!fs.existsSync(file)) return false;
  const old = fs.readFileSync(file);
  if (old.length !== raw.length) return false;
  for (let i = 0; i < raw.length; i += 2) {
    if (Math.abs(old.readInt16LE(i) - raw.readInt16LE(i)) > 1) return false;
  }
  return true;
}

async function run() {
  if (process.argv.includes('--check')) {
    for (const clip of clips) inspect(clip, fs.readFileSync(path.join(out, clip.name + '.pcm')));
    return;
  }
  const runtime = path.join(os.homedir(), '.cache', 'codex-runtimes',
    'codex-primary-runtime', 'dependencies', 'node');
  const {chromium} = require(process.env.SHUIHU_PLAYWRIGHT ||
    require.resolve('playwright', {paths: [__dirname, runtime]}));
  const chrome = process.env.SHUIHU_CHROME;
  const browser = await chromium.launch({
    ...(chrome ? {executablePath: chrome} : {channel: 'chrome'}),
    headless: true, args: ['--mute-audio']
  });
  try {
    const page = await browser.newPage({offline: true});
    await page.addScriptTag({content: code});
    const baked = [];
    for (const clip of clips) {
      const raw = Buffer.from(await page.evaluate(render, {sr, clip}), 'base64');
      inspect(clip, raw);
      baked.push([clip.name, raw]);
    }
    fs.mkdirSync(out, {recursive: true});
    for (const [name, raw] of baked) {
      const file = path.join(out, name + '.pcm');
      if (!samePcm(file, raw)) fs.writeFileSync(file, raw);
    }
  } finally {
    await browser.close();
  }
}
run().catch(err => { console.error(err); process.exitCode = 1; });
