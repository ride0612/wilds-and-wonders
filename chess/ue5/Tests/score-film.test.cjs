'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const tool = path.resolve(__dirname, '../Tools/score-film.cjs');
const {score, schedule, inspectFrames, boardPan, positionReader} = require(tool);

function film(...shots) {
  let frames = 0;
  shots = shots.map(([mode, count, time = 0, speed = 1, hero, pose]) => {
    const start = frames;
    frames += count;
    return {mode, start, count, time, speed, hero, pose};
  });
  return {fps: 60, width: 1600, height: 900, frames, shots};
}

test('board stereo clamps the edges, honours the centre and reads unit-major pose samples', () => {
  assert.deepEqual([-1e6, 0, 400, 800, 1200, 1600, 1e6, NaN].map(boardPan),
    [-.68, -.68, -.34, 0, .34, .68, .68, 0]);
  const actors = [{uid: 'B'}, {uid: 'A'}];
  const raw = Buffer.alloc(2 * 3 * 26 * 4);
  [0, 800, 1600, 1500, 1250, 600].forEach((x, i) => {
    raw.writeFloatLE(x, i * 26 * 4);
    raw.writeFloatLE(9999, (i * 26 + 1) * 4);
  });
  const tape = {count: 3, fps: 60, channels: 26, frames: raw.toString('base64')};
  const x = positionReader(actors, tape);
  assert.equal(x('A', .5 / 60), 1375);
  assert.equal(x('B', 1.5 / 60), 1200);
  assert.equal(x('B', 1.0001 / 60), 800);
  assert.equal(x('A', 100), 600);
  assert.equal(x('B', -1), 0);
  assert.throws(() => positionReader(actors, {...tape, channels: 25}), /layout/);
  assert.throws(() => positionReader(actors, {...tape, frames: ''}), /Truncated/);
  assert.throws(() => x('unknown', 0), /actor/);
});

test('3v3 half speed separates arrow launch from its impact, without pitching down', () => {
  const result = schedule(film(['duel', 146, 2.7, .5]));
  assert.equal(result.replays.duel.replaySha256, 'ede6cfee4540bb43bc8cae6f29ec616418bb28311c70e68405fbaccc18d9f6e7');
  const shoot = result.cues.find(c => c.hero === 'moon' && c.type === 'cast');
  const hit = result.cues.find(c => c.source === shoot.uid && c.uid === shoot.target && c.time === 3.4);
  assert.deepEqual([shoot.frame, shoot.sample, shoot.pitch, shoot.gain, shoot.time], [66, 52800, 1.057, .43, 3.25]);
  assert.deepEqual([hit.frame, hit.sample, hit.key], [84, 67200, 'hit']);
  assert.ok(result.cues.every(c => c.key !== 'gong'));
});

test('a flying bolt starts on the shooter’s right and lands on a different fighter on the left', () => {
  const {cues} = schedule(film(['duel', 60, 23.833, .5]));
  const launch = cues.find(c => c.index === 628), impact = cues.find(c => c.index === 643);
  assert.deepEqual([launch.key, launch.frame, impact.frame], ['bolt', 9, 45]);
  assert.equal(launch.target, impact.uid);
  assert.equal(impact.source, launch.uid);
  assert.ok(launch.boardX > 800 && launch.pan > .2);
  assert.ok(impact.boardX < 800 && impact.pan < -.1);
});

test('the pan follows the displayed pose after an edit at a fractional playback speed', () => {
  const {exhibition} = require('../Content/Folio/Rules/server.cjs');
  const take = film(['home', 9], ['army', 1000, .12345, .73]);
  const hit = schedule(take).cues.find(c => c.index === 974);
  assert.deepEqual([hit.hero, hit.type, hit.frame, hit.sample], ['wolf', 'damage', 961, 961 * 800]);
  const tape = new globalThis.Folio.Tape(exhibition(9).replay);
  const at = frame => {
    tape.seek(frame / 60);
    return tape.motionAt(tape.units.get(hit.uid)).x;
  };
  // The simulation hit is at 11.7 s (sample 702). The displayed pose is
  // 0.367 of the way to the next sample, during Lin Chong's recoil.
  const first = at(702), next = at(703);
  assert.ok(Math.abs(hit.boardX - first) > 1);
  assert.ok(Math.abs(hit.boardX - (first + .367 * (next - first))) < .001);
  assert.equal(hit.pan, boardPan(hit.boardX));
});

test('9v9 uses the pre-impact cannon cue, retracts the interrupted strike and keeps the voice limits', () => {
  const {replays, cues, dropped} = schedule(film(['army', 1093]));
  assert.equal(replays.army.replaySha256, 'def6f6e13efc6f88102b4ecf10a0ea7d571f11e447f69f1c4714e425232b49f7');
  assert.deepEqual(cues.filter(c => c.key === 'thunder').map(c => c.frame), [141, 627]);
  const cannon = cues.find(c => c.key === 'cannon');
  assert.deepEqual([cannon.time, cannon.frame, cannon.gain], [2.415, 145, .3526]);
  assert.ok(![...cues, ...dropped].some(c => c.index === 148));
  assert.ok(cues.some(c => c.key === 'shield' && c.type === 'damage'));
  assert.equal(cues.filter(c => c.key === 'gong').length, 1);
  assert.ok(dropped.some(c => c.reason === 'frame-limit'));
  assert.ok(dropped.some(c => c.reason === 'cooldown'));
  const keyTime = new Map(), voiceEnd = new Map(), counts = new Map();
  for (const c of cues) {
    assert.ok(c.voice >= 1 && c.voice <= 16);
    assert.ok(c.sample - (keyTime.get(c.key) ?? -Infinity) >= 48000 * .062);
    assert.ok(c.sample >= (voiceEnd.get(c.voice) ?? 0));
    keyTime.set(c.key, c.sample);
    voiceEnd.set(c.voice, c.until);
    counts.set(c.frame, (counts.get(c.frame) || 0) + 1);
    assert.ok(counts.get(c.frame) <= 3);
  }
});

test('a continuous shot split is sample-identical, a jump cuts the tail, a still frame never retriggers', () => {
  const one = score(film(['duel', 180, 2.7]));
  const two = score(film(['duel', 33, 2.7], ['duel', 147, 3.25]));
  assert.equal(one.report.wav.sha256, two.report.wav.sha256);
  const change = schedule(film(['duel', 33, 2.7], ['duel', 16, 3.25, .5],
    ['duel', 12, 7.4, 0], ['home', 12]));
  assert.equal(change.cues.filter(c => c.time === 3.25 && c.hero === 'moon').length, 1);
  assert.ok(change.cues.every(c => c.until <= 49 * 800 && c.frame < 49));
  assert.deepEqual(change.music.map(m => m.key), ['combat', 'menu']);
});

test('study attack and cast use their distinct beat and period even across cycles', () => {
  const {cues} = schedule(film(['study', 180, 0, 1, 'wolf', 2], ['study', 324, 0, .5, 'moon', 3],
    ['study', 100, 0, 1, 'frost', 4]));
  assert.deepEqual(cues.map(c => [c.key, c.frame]),
    [['blade', 33], ['blade', 117], ['cast', 273], ['cast', 489]]);
});

test('isolated left and right cues have the expected channel energy after removing the centred score', () => {
  for (const [mode, count, time, speed, side] of [['duel', 14, 1.3, .5, 1], ['army', 11, 1.825, .4, -1]]) {
    const played = score(film([mode, count, time, speed]));
    const music = score(film([mode, count, time, 0]));
    assert.equal(played.report.cues.length, 1);
    const [cue] = played.report.cues;
    assert.equal(Math.sign(cue.pan), side);
    let left = 0, right = 0;
    for (let n = 0; n < played.report.wav.samples; n++) {
      const l = 44 + n * 4, r = l + 2;
      assert.equal(music.wav.readInt16LE(l), music.wav.readInt16LE(r));
      if (n < cue.sample) assert.equal(played.wav.readInt16LE(l), played.wav.readInt16LE(r));
      // Remove the centred background after undoing the independent mastering gains.
      const bg = music.wav.readInt16LE(l) / music.report.wav.gain;
      left += (played.wav.readInt16LE(l) / played.report.wav.gain - bg) ** 2;
      right += (played.wav.readInt16LE(r) / played.report.wav.gain - bg) ** 2;
    }
    assert.ok(left > 0 && right > 0);
    assert.ok(Math.abs((right - left) / (right + left) - cue.pan) < .001);
  }
});

test('WAV has exact duration, centred study and music, stereo battles, headroom and stable hashes', () => {
  const take = film(['home', 37], ['study', 128, .1, 1, 'moon', 3],
    ['duel', 90, 2.7, .5], ['army', 120, 9.8], ['home', 54]);
  take.fps = 59.94;
  const {wav, report} = score(take);
  const samples = Math.round(take.frames * 48000 / take.fps);
  assert.equal(wav.length, 44 + samples * 4);
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.toString('ascii', 8, 16), 'WAVEfmt ');
  assert.equal(wav.readUInt32LE(4), wav.length - 8);
  assert.equal(wav.readUInt32LE(40), wav.length - 44);
  assert.equal(wav.readUInt16LE(22), 2);
  assert.equal(wav.readUInt32LE(24), 48000);
  assert.equal(wav.readUInt16LE(34), 16);
  assert.equal(wav.readInt32LE(44), 0);
  assert.equal(wav.readInt32LE(wav.length - 4), 0);
  let peak = 0, differences = 0;
  const first = Math.round(take.shots[2].start * 48000 / take.fps);
  const last = Math.round(take.shots[4].start * 48000 / take.fps);
  for (let i = 44; i < wav.length; i += 4) {
    const l = wav.readInt16LE(i), r = wav.readInt16LE(i + 2);
    const sample = (i - 44) / 4;
    if (sample < first || sample >= last) assert.equal(l, r);
    else if (l !== r) differences++;
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
  }
  assert.ok(differences > 24000);
  assert.ok(report.wav.channelRms.every(v => v > .05 && v < .1));
  assert.ok(report.wav.rms <= .08401);
  assert.ok(peak > 1000 && peak <= 28836);
  assert.equal(report.wav.sha256, createHash('sha256').update(wav).digest('hex'));
  assert.equal(report.wav.sha256, score(take).report.wav.sha256);
  assert.ok(report.sources.cast && report.sources.menu && report.sources.combat);
});

test('bad edit points and unknown heroes fail before scoring', () => {
  const bad = film(['home', 60], ['duel', 30]);
  bad.shots[1].start = 61;
  assert.throws(() => schedule(bad), /sequence/);
  assert.throws(() => schedule(film(['unknown', 60])), /mode/);
  assert.throws(() => schedule(film(['study', 60, 0, 1, 'unknown', 3])), /hero/);
  assert.throws(() => schedule(film(['duel', 60, 0, -1])), /speed/);
  assert.throws(() => schedule(film(['army', 60, 25])), /replay/);
});

test('CLI accepts a BOM and verifies frame count, repeated images, dimensions and per-chunk CRC', () => {
  const root = path.resolve(__dirname, '../../../.build/chess/ue5/rules');
  fs.mkdirSync(root, {recursive: true});
  const dir = fs.mkdtempSync(path.join(root, 'film-test-'));
  const input = {...film(['home', 2]), width: 1, height: 1};
  const file = path.join(dir, 'film.json');
  fs.writeFileSync(file, '\uFEFF' + JSON.stringify(input));
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  fs.writeFileSync(path.join(dir, 'frame00000.png'), png);
  assert.throws(() => inspectFrames(dir, input), /found 1/);
  fs.writeFileSync(path.join(dir, 'frame00001.png'), png);
  const run = (...args) => spawnSync(process.execPath, [tool, ...args],
    {windowsHide: true, encoding: 'utf8', timeout: 15000});
  const manifest = run(file);
  assert.equal(manifest.status, 0, manifest.stderr);
  const checked = run(dir, '--verify');
  assert.equal(checked.status, 0, checked.stderr);
  const report = JSON.parse(fs.readFileSync(path.join(dir, 'score.json')));
  assert.deepEqual(report.images.repeated, [1]);
  assert.equal(report.wav.sha256, JSON.parse(manifest.stdout).sha256);
  assert.throws(() => inspectFrames(dir, {...input, width: 2}), /dimensions/);
  png[42] ^= 1;
  fs.writeFileSync(path.join(dir, 'frame00001.png'), png);
  assert.throws(() => inspectFrames(dir, input), /CRC failure/);
  assert.equal(run(dir, '--verify').status, 1);
});
