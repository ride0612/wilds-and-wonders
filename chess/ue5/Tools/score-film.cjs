'use strict';

/*
 * Reproduce a -JuyiFilm take without touching a player slot or an audio device.
 *   node chess/ue5/Tools/score-film.cjs chess/ue5/Saved/Proof/Film --verify
 *   node --test chess/ue5/Tests/score-film.test.cjs
 *
 * Supply a folder or film.json. Run without --verify to score just the edit.
 * --verify also checks frame00000.png onwards, sizes, chunks and checksums.
 * Inspect repeated frame indices in score.json against pauses in the edit.
 * Repeated frames are hints, not a judgement of animation quality.
 * score.wav is exactly round(frames * 48000 / fps) stereo sample frames.
 * This is a reconstruction from the game's cues and source PCM, not a
 * recording of the UE output device. No microphone, network or ffmpeg needed.
 */
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {crc32} = require('node:zlib');
const {Session} = require('../Content/Folio/Rules/server.cjs');

const RATE = 48000, SOURCE = 24000;
const audio = path.resolve(__dirname, '../Content/Folio/Audio');
const digest = data => createHash('sha256').update(data).digest('hex');
const clean = n => +n.toFixed(8);
const check = (ok, reason) => { if (!ok) throw Error(reason); };
const positive = n => Number.isSafeInteger(n) && n > 0;
const teams = new Map([['duel', 3], ['army', 9]]);

function validate(film) {
  const {fps, frames, width, height, shots} = film;
  check(Number.isFinite(fps) && fps >= 1 && fps <= 240, 'Invalid fps');
  check(positive(frames) && frames / fps <= 600, 'Invalid frames or edit longer than ten minutes');
  check(positive(width) && positive(height), 'Invalid frame dimensions');
  check(Array.isArray(shots) && shots.length, 'Missing shots');
  let expected = 0;
  for (const s of shots) {
    check(s.start === expected && positive(s.count), 'Shot sequence must cover frame ' + expected);
    check(['duel', 'army', 'study', 'home'].includes(s.mode), 'Unknown shot mode ' + s.mode);
    check(Number.isFinite(s.time) && s.time >= 0 && s.time < 86400, 'Invalid shot time at ' + expected);
    check(Number.isFinite(s.speed) && s.speed >= 0 && s.speed <= 8, 'Invalid shot speed at ' + expected);
    if (s.mode === 'study') {
      check(globalThis.Folio.ids.includes(s.hero), 'Unknown study hero ' + s.hero);
      check(Number.isInteger(s.pose) && s.pose >= 0 && s.pose <= 5, 'Invalid study pose');
    }
    expected += s.count;
  }
  check(expected === frames, 'Shot count does not match frames');
}

// The same exhibition command as the UE client. The scratch slot is always
// empty, even when score-film is run from an existing player's Saved directory.
function fixture(mode) {
  const root = path.resolve(__dirname, '../../../.build/chess/ue5/rules');
  fs.mkdirSync(root, {recursive: true});
  const dir = fs.mkdtempSync(path.join(root, 'score-'));
  try {
    const game = new Session(dir);
    const {ok, seed, actors, battle} = game.request({action: 'exhibit', n: teams.get(mode)});
    check(ok && battle, 'Unable to reconstruct ' + mode);
    const info = {seed, actors: actors.length, total: battle.total, finalBlow: battle.time,
      replaySha256: digest(JSON.stringify(game.game.replay)), cuesSha256: digest(JSON.stringify(battle.cues))};
    return {info, sounds: fightSounds(actors, battle), boardX: positionReader(actors, battle)};
  } finally {
    fs.rmdirSync(dir);
  }
}

// FScene::Frame reads a unit-major grid of 26 little-endian floats. The
// first float is the actor's animated X in board space, before camera motion.
function positionReader(actors, battle) {
  const {count, channels, fps} = battle;
  check(channels === 26 && positive(count) && positive(fps), 'Invalid battle pose layout');
  const data = Buffer.from(battle.frames, 'base64'), stride = channels * 4;
  check(data.length === actors.length * count * stride, 'Truncated battle poses');
  const slots = new Map(actors.map((a, i) => [a.uid, i]));
  return (uid, time) => {
    const slot = slots.get(uid);
    check(slot !== undefined && Number.isFinite(time), 'Invalid actor or sample time');
    let pos = Math.max(0, Math.min(count - 1, Math.fround(Math.fround(time) * fps)));
    if (Math.abs(pos - Math.round(pos)) < .00025) pos = Math.round(pos);
    const n = Math.floor(pos), at = (slot * count + n) * stride;
    const x = data.readFloatLE(at), next = n + 1 < count ? data.readFloatLE(at + stride) : x;
    return Math.fround(x + (next - x) * (pos - n));
  };
}

function boardPan(x) {
  return Number.isFinite(x) ? Math.max(-1, Math.min(1, (x - 800) / 800)) * .68 : 0;
}

function castKey(id, fx) {
  if (fx === 'ward') return 'guard';
  if (fx === 'heal') return 'heal';
  if (id === 'ember') return 'cannon';
  if (id === 'frost') return 'thunder';
  if (fx === 'volley') return 'volley';
  return fx === 'strike' || fx === 'cleave' ? 'strike' : 'cast';
}

// Mirror FScene::Fight. Visit in tape order (including indices of state
// events), so simultaneous releases compete for the same three voice starts.
function fightSounds(actors, battle) {
  const ids = new Map(actors.map(a => [a.uid, a.id]));
  const cues = new Map(battle.cues.map(c => [c.index, c]));
  const sounds = [];
  battle.events.forEach((e, index) => {
    if (!ids.has(e.uid)) return;
    let key, gain, pitch = 1, time = e.t;
    const hero = ids.get(e.uid);
    if (e.type === 'cast' || e.type === 'attack') {
      const cue = cues.get(index);
      check(cue && cue.uid === e.uid, 'Missing action cue at event ' + index);
      time = cue.release;
      if (!ids.has(e.target) || cue.cut >= 0 || time > battle.time + .0001) return;
      const cast = e.type === 'cast';
      key = cast ? castKey(hero, e.fx) : e.fx === 'bolt' || e.fx === 'arrow' ? e.fx : 'blade';
      gain = cast ? .43 : .25;
      pitch = .965 + .023 * (index % 5);
    } else if (e.type === 'damage') {
      key = e.amount > 0 && e.blocked >= e.amount ? 'shield' : e.crit ? 'crit' : 'hit';
      gain = e.crit || e.kind === 'skill' ? .38 : .24;
      pitch = .96 + .022 * (index % 5);
    } else if ((e.type === 'shield' || e.type === 'heal') && e.kind === 'skill') {
      key = e.type;
      gain = .25;
    } else if (e.type === 'death') {
      key = 'death';
      gain = .36;
    } else return;
    sounds.push({index, type: e.type, time, hero, uid: e.uid, source: e.source, target: e.target,
      key, gain: clean(gain * (ids.size > 10 ? .82 : 1)), pitch: clean(pitch)});
  });
  return sounds;
}

// A cut starts a new clock. Adjacent shots of the same action can instead
// change speed on the next frame, preserving the crossing and active tails.
function schedule(film) {
  validate(film);
  const {fps, shots} = film;
  const sample = f => Math.round(f * RATE / fps);
  const fixtures = new Map(), replays = {}, music = [], cues = [], dropped = [];
  const voices = new Array(16), last = new Map();
  let voice = 0, previous;
  for (const [shot, s] of shots.entries()) {
    const end = s.start + s.count;
    const battle = teams.has(s.mode);
    const next = previous && previous.time + previous.count * previous.speed / fps;
    const continuous = previous && previous.mode === s.mode &&
      (s.mode !== 'study' || previous.hero === s.hero && previous.pose === s.pose) &&
      Math.abs(next - s.time) < 1e-5;
    const track = battle ? 'combat' : 'menu';
    if (music.at(-1)?.key === track) music.at(-1).end = sample(end);
    else music.push({key: track, start: sample(s.start), end: sample(end), gain: .42});
    if (!continuous) {
      last.clear();
      voices.fill(undefined);
      voice = 0;
    }
    const byFrame = new Map();
    const queue = sound => {
      const local = Math.ceil((sound.time - s.time - 1e-6) * fps / s.speed);
      const first = continuous ? next - previous.speed / fps : s.time;
      if (continuous ? sound.time <= first + 1e-6 : sound.time < first - 1e-6) return;
      const frame = s.start + Math.max(0, local);
      if (frame >= end) return;
      if (!byFrame.has(frame)) byFrame.set(frame, []);
      // Use the pose on the displayed frame that crosses the event. For a
      // release uid is the attacker. At impact uid is the affected fighter.
      const poseTime = s.time + (frame - s.start) * s.speed / fps;
      const x = sound.uid === undefined ? 800 : fixtures.get(s.mode).boardX(sound.uid, poseTime);
      byFrame.get(frame).push({...sound, shot, frame, sample: sample(frame), boardX: x, pan: boardPan(x)});
    };
    if (battle) {
      if (!fixtures.has(s.mode)) fixtures.set(s.mode, fixture(s.mode));
      const {info, sounds} = fixtures.get(s.mode);
      replays[s.mode] = info;
      check(s.time <= info.total + .0001, 'Shot starts after ' + s.mode + ' replay');
      if (s.speed > 0) {
        if (!continuous && s.time === 0) queue({type: 'entry', time: 0, key: 'gong', gain: .35, pitch: 1});
        sounds.forEach(queue);
      }
    } else if (s.mode === 'study' && s.speed > 0 && [2, 3].includes(s.pose)) {
      const cast = s.pose === 3;
      const period = cast ? 1.8 : 1.4, beat = cast ? .77 : .96 * 4 / 7;
      for (let i = Math.max(0, Math.floor(s.time / period) - 1); i * period < s.time + s.speed * s.count / fps; i++) {
        queue({type: 'study', hero: s.hero, time: clean(i * period + beat),
          key: cast ? 'cast' : 'blade', gain: .36, pitch: 1});
      }
    }
    for (const frame of [...byFrame.keys()].sort((a, b) => a - b)) {
      const group = byFrame.get(frame);
      for (const [order, item] of group.entries()) {
        const {key, sample: at} = item;
        // FScene applies the per-frame limit before FSound's wall-clock gate.
        if (order >= 3 || at - (last.get(key) ?? -Infinity) < .062 * RATE) {
          dropped.push({...item, reason: order >= 3 ? 'frame-limit' : 'cooldown'});
          continue;
        }
        last.set(key, at);
        if (voices[voice]) voices[voice].until = at;
        item.voice = voice + 1;
        voices[voice] = item;
        voice = (voice + 1) % voices.length;
        cues.push(item);
      }
    }
    for (const active of voices) if (active) active.until = sample(end);
    previous = s;
  }
  return {replays, music, cues, dropped};
}

// Speed changes when sounds start, never pitch or background playback rate.
// The centre has unity gain on each side, matching the mono score. Panning
// preserves mean channel power, as in FSound after mono upmix compensation.
function score(film) {
  const plan = schedule(film);
  const samples = Math.round(film.frames * RATE / film.fps);
  const mix = new Float32Array(samples * 2), cache = new Map(), sources = {};
  function load(key) {
    if (cache.has(key)) return cache.get(key);
    const data = fs.readFileSync(path.join(audio, key + '.pcm'));
    check(data.length > 0 && !(data.length % 2), 'Malformed PCM for ' + key);
    const pcm = new Float32Array(data.length / 2);
    for (let n = 0; n < pcm.length; ++n) pcm[n] = data.readInt16LE(n * 2) / 32768;
    sources[key] = {samples: pcm.length, sha256: digest(data)};
    cache.set(key, pcm);
    return pcm;
  }
  // A short equal-power crossfade hides discontinuities when a cut changes
  // tracks. A continuous battle track never restarts at a camera cut.
  for (const [index, track] of plan.music.entries()) {
    const {key, start, end, gain} = track, data = load(key);
    const tail = index + 1 < plan.music.length ? plan.music[index + 1].end - end : 0;
    const out = Math.min(Math.round(.060 * RATE), tail);
    const fade = index ? Math.min(Math.round(.060 * RATE), end - start) : 0;
    for (let n = start; n < end + out; ++n) {
      let level = gain;
      if (n < start + fade) level *= Math.sin((n - start) / fade * Math.PI / 2);
      if (n >= end) level *= Math.cos((n - end) / out * Math.PI / 2);
      const t = (n - start) * SOURCE / RATE;
      const i = Math.floor(t) % data.length;
      const y = data[i], z = data[(i + 1) % data.length];
      const value = (y + (z - y) * (t - Math.floor(t))) * level;
      mix[2 * n] += value;
      mix[2 * n + 1] += value;
    }
  }
  for (const item of plan.cues) {
    const {key, gain, pitch, sample, until, pan} = item;
    const left = Math.sqrt(1 - pan), right = Math.sqrt(1 + pan);
    const data = load(key), step = SOURCE / RATE * pitch;
    const length = Math.min(until - sample, Math.ceil(data.length / step));
    item.samples = length;
    delete item.until;
    const fade = Math.min(Math.round(.014 * RATE), length / 2);
    for (let i = 0; i < length; ++i) {
      const t = i * step, at = Math.floor(t), f = t - at;
      const y = data[at], z = data[at + 1] ?? 0;
      const taper = Math.min(1, (length - i - 1) / fade);
      const value = (y + (z - y) * f) * gain * taper;
      const offset = (sample + i) * 2;
      mix[offset] += value * left;
      mix[offset + 1] += value * right;
    }
  }

  // Avoid limiter pumping on volleys. One gain value applies to the whole
  // film. Preserve headroom for AAC encoding and fade the final cut to zero.
  let peak = 0, energy = 0;
  for (let n = 0; n < samples; ++n) {
    const fade = Math.min(1, n / (.012 * RATE), (samples - n - 1) / Math.min(samples / 4, .18 * RATE));
    const left = mix[2 * n] *= fade;
    const right = mix[2 * n + 1] *= fade;
    peak = Math.max(peak, Math.abs(left), Math.abs(right));
    energy += (left * left + right * right) / 2;
  }
  check(energy > 0, 'Rendered audio is silent');
  const gain = Math.min(.88 / peak, .084 / Math.sqrt(energy / samples));
  const wav = Buffer.alloc(44 + samples * 4);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples * 4, 40);
  let pcmPeak = 0;
  const channelEnergy = [0, 0];
  for (let n = 0; n < mix.length; ++n) {
    const value = Math.round(mix[n] * gain * 32767);
    pcmPeak = Math.max(pcmPeak, Math.abs(value));
    channelEnergy[n % 2] += value * value;
    wav.writeInt16LE(value, 44 + n * 2);
  }
  const channelRms = channelEnergy.map(e => clean(Math.sqrt(e / samples) / 32768));
  const rms = Math.sqrt((channelEnergy[0] + channelEnergy[1]) / (2 * samples)) / 32768;
  const report = {film, sourceRate: SOURCE, sources, ...plan,
    wav: {rate: RATE, channels: 2, bits: 16, samples, seconds: samples / RATE,
      gain: clean(gain), peak: clean(pcmPeak / 32768), rms: clean(rms), channelRms,
      sha256: digest(wav)}};
  return {wav, report};
}

function inspectFrames(folder, {frames, width, height}) {
  check(typeof crc32 === 'function', '--verify requires Node.js 22.2 or later');
  const files = fs.readdirSync(folder).filter(name => /^frame\d+\.png$/i.test(name));
  check(files.length === frames, 'Expected ' + frames + ' PNGs, found ' + files.length);
  const sequence = createHash('sha256'), repeated = [];
  let previous;
  for (let i = 0; i < frames; ++i) {
    const name = 'frame' + String(i).padStart(5, '0') + '.png';
    const data = fs.readFileSync(path.join(folder, name));
    check(data.length >= 45 && data.toString('hex', 0, 8) === '89504e470d0a1a0a', name + ' not a PNG');
    let offset = 8, pixels = 0, end = false;
    while (offset + 12 <= data.length) {
      const size = data.readUInt32BE(offset);
      const type = data.toString('ascii', offset + 4, offset + 8);
      const crc = offset + 8 + size;
      check(crc + 4 <= data.length, name + ' truncated chunk ' + type);
      check(crc32(data.subarray(offset + 4, crc)) === data.readUInt32BE(crc), name + ' CRC failure ' + type);
      if (offset === 8) {
        check(type === 'IHDR' && size === 13, name + ' invalid PNG header');
        check(data.readUInt32BE(16) === width && data.readUInt32BE(20) === height, name + ' wrong dimensions');
      }
      if (type === 'IDAT') pixels += size;
      offset = crc + 4;
      if (type === 'IEND') { end = size === 0; break; }
    }
    check(end && pixels > 0 && offset === data.length, name + ' invalid or incomplete image');
    const hash = digest(data);
    if (hash === previous) repeated.push(i);
    sequence.update(hash);
    previous = hash;
  }
  return {frames, width, height, repeated, sha256OfHexDigests: sequence.digest('hex')};
}

function main(args) {
  const inputs = args.filter(arg => arg !== '--verify');
  check(inputs.length === 1, 'Usage: node score-film.cjs <Film directory or film.json> [--verify]');
  const file = path.resolve(inputs[0]);
  const manifest = fs.statSync(file).isDirectory() ? path.join(file, 'film.json') : file;
  check(path.basename(manifest).toLowerCase() === 'film.json', 'Expected film.json');
  const folder = path.dirname(manifest);
  const film = JSON.parse(fs.readFileSync(manifest, 'utf8').replace(/^\uFEFF/, ''));
  const {wav, report} = score(film);
  if (args.includes('--verify')) report.images = inspectFrames(folder, film);
  fs.writeFileSync(path.join(folder, 'score.wav'), wav);
  fs.writeFileSync(path.join(folder, 'score.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({folder, ...report.wav, cues: report.cues.length, dropped: report.dropped.length,
    checked: report.images?.frames ?? 0, repeated: report.images?.repeated.length}));
}

if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
} else {
  module.exports = {score, schedule, inspectFrames, boardPan, positionReader};
}
