'use strict';

// The same eight scripts run in a browser and in this offline UE helper.
// In a packaged game core/ is staged beside this file. Source checkouts
// can run the bridge directly before the staging step.
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const {randomBytes} = require('node:crypto');
const core = path.join(__dirname, 'core');
const source = fs.existsSync(core) ? core : path.resolve(__dirname, '../../../../src');
for (const name of ['roster', 'rules', 'combat', 'league', 'story', 'campaign', 'tape', 'planning']) {
  require(path.join(source, name + '.js'));
}
const C = globalThis.Folio;

// Match the two exhibitions in theatre.js. Positions here are the owner's
// slots. C.fight applies the opponent's rotation when creating the tape.
const bouts = {
  3: {
    name: '夜渡交锋', arena: 'night', highlight: 6.2,
    a: [[9, 'wolf'], [11, 'warden'], [24, 'moon']],
    b: [[12, 'oak'], [8, 'thorn'], [22, 'sage']]
  },
  9: {
    name: '火照连营', arena: 'fire', highlight: 1.38,
    a: [[1, 'wolf'], [3, 'warden'], [5, 'page'], [8, 'swift'], [15, 'frost'],
      [18, 'shen'], [21, 'rime'], [24, 'lyra'], [26, 'moon']],
    b: [[1, 'knight'], [3, 'lion', 'clock'], [5, 'oak', 'bell'], [12, 'thorn'],
      [16, 'solar', 'clock'], [18, 'ember', 'spring'], [21, 'halo', 'spring'],
      [23, 'sage'], [26, 'falcon', 'book']]
  }
};

function exhibition(count) {
  const seed = 20261218, match = bouts[count];
  const g = C.newCampaign({seed});
  for (const [p, team, side] of [[g.players[0], match.a, 'A'], [g.pve, match.b, 'B']]) {
    p.board.fill(null);
    p.bench.fill(null);
    p.level = count === 3 ? 6 : 9;
    for (const [slot, id, ...items] of team) p.board[slot] = {uid: side + slot, id, star: 2, items};
  }
  g.replay = C.fight(g.players[0], g.pve, seed, true);
  g.phase = 'combat';
  g.pve.name = match.name;
  return g;
}

// The wire format is unit-major so Unreal can seek to two neighbouring
// samples by index. We still advance just one tape in chronological order.
// The original simulation ticks at 20 Hz. A 60 Hz grid puts each health,
// shield, stun and death transition on an exact sample in the UE timeline.
const FPS = 60, CHANNELS = 26;

// combat.js visits pending jobs in start order. On a shared tick a stun or
// death cancels a later job, but a missile already released by an earlier
// job keeps flying. Tape records strictly earlier interruptions. Resolve ties
// for the UE effect cues only, leaving the replay, poses and outcome intact.
function simultaneousCuts(events) {
  const last = new Map(), cuts = new Map();
  let cause;
  events.forEach((e, index) => {
    if (e.type === 'attack' || e.type === 'cast') {
      last.set(e.uid, index);
    } else if (e.type === 'damage' && (e.kind === 'skill' || e.kind === 'attack')) {
      // Item damage, including a defender's counter, is still part of
      // this direct hit's job. It must not replace the original attacker.
      cause = e;
    } else if ((e.type === 'death' || e.type === 'stun') && cause?.t === e.t) {
      const victim = last.get(e.uid), action = events[victim];
      if (!action || Math.abs(action.t + action.hit - (action.travel || 0) - e.t) > 1e-6) return;
      const type = cause.kind === 'skill' ? 'cast' : 'attack';
      // The source may have queued another attack before its missile landed.
      for (let i = last.get(cause.source); i >= 0; --i) {
        const start = events[i];
        if (start.uid !== cause.source || start.type !== type || Math.abs(start.t + start.hit - e.t) > 1e-6) continue;
        if (i < victim) cuts.set(victim, e.t);
        break;
      }
    }
  });
  return cuts;
}

function battle(g) {
  const tape = new C.Tape(g.replay);
  const count = Math.ceil(tape.total * FPS) + 1;
  const buffer = new Float32Array(tape.list.length * count * CHANNELS);
  for (let j = 0; j < count; j++) {
    tape.seek(j / FPS);
    for (let i = 0; i < tape.list.length; i++) {
      const u = tape.list[i], f = tape.motionAt(u);
      let k = (i * count + j) * CHANNELS;
      buffer[k++] = f.x;
      buffer[k++] = f.y;
      buffer[k++] = f.size;
      buffer[k++] = f.lift;
      buffer[k++] = f.yaw;
      buffer[k++] = f.walk;
      buffer[k++] = f.stridePhase ?? 0;
      buffer[k++] = f.attack;
      buffer[k++] = f.poseCast ?? f.cast;
      buffer[k++] = f.hitImpulse;
      buffer[k++] = f.hitLag;
      buffer[k++] = f.hitSide;
      buffer[k++] = f.hitBack;
      buffer[k++] = f.dying;
      buffer[k++] = f.win;
      buffer[k++] = f.actionWeight;
      buffer[k++] = f.chain;
      buffer[k++] = f.exchange;
      buffer[k++] = f.cutPhase;
      buffer[k++] = f.turn;
      buffer[k++] = f.land;
      buffer[k++] = f.air;
      buffer[k++] = u.hp;
      buffer[k++] = u.mana;
      buffer[k++] = u.shield;
      buffer[k++] = Math.max(0, u.stunUntil - tape.time);
    }
  }
  const {winner, time, events, survivors} = g.replay;
  // Look up interruption and visual release timing in the original motion
  // planner. Keep the source events intact for reproducible battle checks.
  const cues = [], ties = simultaneousCuts(events);
  events.forEach((e, index) => {
    const clip = tape.movePlan.actions.get(e);
    if (!clip) return;
    // Yang Zhi and Ling Zhen start their visual flight 135 ms early.
    // Suppress that lead on cancellation, just like a normal interrupted cast.
    const tie = clip.cut == null ? ties.get(index) : undefined;
    cues.push({index, type: e.type, uid: e.uid, target: e.target, fx: e.fx,
      release: tie ?? e.t + clip.visual, impact: e.t + e.hit, cut: clip.cut ?? tie ?? -1});
  });
  const bytes = Buffer.from(buffer.buffer);
  if (require('node:os').endianness() !== 'LE') bytes.swap32();
  return {fps: FPS, count, channels: CHANNELS, total: tape.total, time, winner, survivors,
    events, cues, kills: kills(tape), frames: bytes.toString('base64')};
}

// As in battle-strip.js, associate a death with the latest hit *on this
// victim*. Damage and other deaths can share a simulation tick.
function kills(tape) {
  const hits = new Map(), marks = [];
  for (const e of tape.data.events) {
    if (e.type === 'damage') hits.set(e.uid, e);
    if (e.type !== 'death') continue;
    const hit = hits.get(e.uid);
    const actor = tape.units.get(e.source || hit?.source), victim = tape.units.get(e.uid);
    if (!actor || !victim) continue;
    const h = C.heroes[actor.id];
    const mark = {time: e.t, from: actor.uid, to: victim.uid, side: actor.side,
      hero: h.name, target: C.heroes[victim.id].name, skill: '', amount: 0};
    if (hit?.t === e.t && hit.source === actor.uid) {
      mark.skill = {skill: h.skill, attack: '普攻', item: '装备', trait: '羁绊'}[hit.kind] || '伤害';
      mark.amount = hit.amount;
      mark.blocked = hit.blocked || 0;
      mark.crit = !!hit.crit;
    }
    marks.push(mark);
  }
  return marks;
}

function report(g) {
  const tape = new C.Tape(g.replay);
  tape.seek(tape.total);
  const stats = tape.list.map(({uid, id, side, star, stats}) =>
    ({uid, id, name: C.heroes[id].name, side, star, ...stats}));
  return {...g.result, time: tape.data.time, total: tape.total, kills: kills(tape), stats};
}

function actor(p, slot, side, fighter) {
  const u = C.unitAt(p, slot), h = C.heroes[u.id];
  const s = C.stats(u, p), point = C.space.point(slot, side);
  const hp = fighter?.hp ?? s.hp;
  return {
    uid: u.uid, id: u.id, name: h.name, title: h.title, color: h.color, star: u.star,
    side, cell: point.cell, slot, x: point.x, y: point.y, rx: point.rx, ry: point.ry,
    size: point.size * C.space.scale(u), seed: C.space.seed(u.uid),
    boss: !!u.boss, power: u.power ?? 1, items: u.items, price: C.price(u), cost: h.cost,
    origin: h.origin, role: h.role, skill: h.skill, desc: C.skillText(u, p), fx: h.fx,
    hp, maxHp: fighter?.maxHp ?? hp, shield: fighter?.shield ?? s.shield,
    mana: fighter?.mana ?? s.startMana, maxMana: fighter?.maxMana ?? s.mana,
    atk: s.atk, speed: s.speed, armor: s.armor, range: s.range
  };
}

function actors(g, combat) {
  const a = g.players[0], b = C.foe(g);
  if (combat) return g.replay.fighters.map(f => f.side
    ? actor(b, 27 - f.cell, 1, f) : actor(a, f.cell - 28, 0, f));
  const out = [];
  a.board.concat(a.bench).forEach((u, i) => { if (u) out.push(actor(a, i, 0)); });
  b.board.forEach((u, i) => { if (u) out.push(actor(b, i, 1)); });
  return out;
}

// Scene art and labels follow story-ui.js. C.lines alone decides which
// dialogue exists on this branch. Never include future choice lines.
const locations = {
  breach: '临江市 · 旧书店', signal: '芦洲 · 旧栈桥', shop: '临江市 · 旧书店',
  lab: '临江市 · 折页计划研究所', inn: '南山 · 朱贵酒店', wharf: '芦洲 · 栈桥',
  shore: '梁山泊 · 芦洲', dawn: '梁山泊 · 南山渡口', battle: '芦洲 · 南汊',
  home: '临江市 · 家中', snow: '雪夜幻景', hall: '梁山 · 忠义堂'
};
const keepsakes = {wolf: [16, 17], oak: [18], moon: [20, 21]};
const speakerName = id => ({n: '旁白', me: '我', qing: '方晴', lan: '沈岚'}[id] || C.heroes[id]?.name || '');
function story(g) {
  const chapter = C.story.chapters[g.round - 1], c = g.campaign;
  const script = C.lines(g), index = c.cursor, step = script[index];
  const speaker = step.options ? 'n' : step[0];
  const ending = c.scene === 'ending', companion = c.choices.companion;
  const epilogue = ending && keepsakes[companion]?.includes(index) ? companion : '';
  const person = epilogue ? 'n' : speaker === 'me' ? c.gender : speaker;
  let bg = chapter.bg;
  for (let i = 0; i <= index; i++) if (script[i][2]) bg = script[i][2];
  const history = script.slice(0, index + 1).map(line => {
    if (!line.options) return {name: speakerName(line[0]), text: line[1]};
    const choice = line.options.find(o => o.value === c.choices[line.key]);
    return choice ? {name: '我的抉择', text: line.prompt + '　' + choice.text}
      : {name: '抉择', text: line.prompt};
  });
  return {
    scene: c.scene, index, total: script.length, history, speaker, name: speakerName(speaker), person,
    title: ending ? '尾声　·　' + speakerName(companion) + '同行' : chapter.title,
    bg, epilogue, location: epilogue === 'moon' ? '临江市 · 研究所车场' :
      bg === chapter.bg ? chapter.location : locations[bg],
    text: step.options ? step.prompt : step[1], key: step.key || '',
    options: (step.options || []).map(o => ({text: o.text, reward: o.reward || '',
      rewardName: C.items[o.reward]?.name || ''}))
  };
}

const catalog = {
  heroIds: C.ids, itemIds: C.itemIds, parts: C.parts, traitNames: C.traitNames,
  heroes: Object.fromEntries(C.ids.map(id => {
    const {art, ...hero} = C.heroes[id];
    return [id, hero];
  })),
  traits: C.traits, items: C.items, augments: C.augments
};
const modes = ['story', 'solo'];
const difficulties = ['easy', 'normal', 'hard'];
const storyArenas = ['', 'night', 'dawn', 'court', 'court', 'court', 'night',
  'snow', 'night', 'fire', 'fire', 'night', 'dawn'];
const soloArenas = ['court', 'snow', 'night', 'fire', 'dawn'];

function choices(g) {
  if (g.phase === 'augment') return g.choices.map((id, i) =>
    ({...C.augments[id], item: '', rerolled: !!g.rerolled[i]}));
  if (g.phase === 'draft') return g.choices.map(({id, item}) => ({
    id, name: C.heroes[id].name, cost: C.heroes[id].cost, color: C.heroes[id].color,
    desc: C.items[item].name + '　' + C.items[item].desc, item, rerolled: false
  }));
  return [];
}

function view(g, mode, review, undo) {
  const p = g.players[0], foe = C.foe(g), r = g.round;
  const phase = review ? 'combat' : g.phase;
  const ch = mode === 'story' && C.story.chapters[r - 1];
  const match = mode === 'theatre' && bouts[p.board.filter(Boolean).length];
  const round = C.roundInfo(r);
  const arena = match ? match.arena : ch ? storyArenas[r] : soloArenas[Math.min(4, round.stage - 1)];
  const out = {
    mode, phase, review, round: r, arena, title: match?.name || ch?.title || round.name,
    label: ch ? '第 ' + r + ' 回' : match ? match.name : round.label, objective: ch?.objective || '',
    opponent: foe.name, opponentHp: foe.hp, difficulty: g.difficulty, seed: g.seed,
    gender: ch ? g.campaign.gender : '', retries: ch ? g.campaign.retries : 0,
    companion: ch ? g.campaign.choices.companion || '' : '', highlight: match?.highlight || 0,
    gold: p.gold, hp: p.hp, maxHp: C.maxHp, level: p.level, maxLevel: C.levelCap,
    xp: p.xp, needXp: C.levelXp(p.level), streak: p.streak, wins: p.wins, losses: p.losses,
    rank: p.rank ?? 0, locked: p.locked, undo: !!undo, undoLabel: undo || '',
    fieldCount: p.board.filter(Boolean).length, fieldLimit: p.level, benchCount: p.bench.filter(Boolean).length,
    rollCost: 2, xpCost: 4, xpGain: 4, freeReroll: false, odds: C.odds(p.level), income: C.projection(g),
    actors: actors(g, phase === 'combat'),
    shop: p.shop.map(id => id ? {
      ...catalog.heroes[id], owned: C.owned(p, id), remaining: g.pool[id],
      canBuy: C.canFit(p, id) && p.gold >= C.heroes[id].cost
    } : {id: '', name: '', owned: 0, cost: 0, canBuy: false}),
    bag: p.bag.map(id => C.items[id]), perks: p.augments,
    bonds: C.bonds(p.board).map(b => {
      const t = C.traits[b.id];
      return {...b, name: t.name, tiers: t.tiers, desc: t.effects[Math.max(0, b.tier - 1)]};
    }),
    players: g.players.map(({id, name, avatar, hp, level, rank, wins, losses, streak}) =>
      ({id, name, avatar, hp, level, rank: rank ?? 0, wins, losses, streak, foe: id === foe.id})),
    choices: choices(g)
  };
  if (phase === 'story') out.story = story(g);
  if (phase === 'combat') out.battle = battle(g);
  if (phase === 'result' || phase === 'end') out.result = report(g);
  return out;
}

class RequestError extends Error {}
function check(value, msg) {
  if (!value) throw new RequestError(msg);
}

function valid(mode, g) {
  return !!g && !g.net && (mode === 'story' ? C.validCampaign(g) : !g.campaign && C.validGame(g));
}
function readFile(file) {
  try { return fs.readFileSync(file, 'utf8'); }
  catch (e) { if (e.code !== 'ENOENT') throw e; }
  return null;
}
function parseSave(mode, text) {
  try {
    const g = JSON.parse(text);
    if (valid(mode, g)) return g;
  } catch {}
  return null;
}
// A newly written save may briefly be held open by another Windows process.
// Only the isolated helper waits, for at most 124 ms per locked operation.
const delay = new Int32Array(new SharedArrayBuffer(4));
const changed = '另一窗口已更新进度，请返回大厅重新载入';
function retryLocked(operation) {
  for (let ms = 4; ; ms *= 2) {
    try { return operation(); }
    catch (err) {
      if (ms > 64 || !['EPERM', 'EBUSY', 'EACCES'].includes(err.code)) throw err;
      Atomics.wait(delay, 0, 0, ms);
    }
  }
}
function replaceFile(file, raw, expected) {
  const tmp = file + '.' + process.pid + '.tmp';
  try {
    retryLocked(() => fs.writeFileSync(tmp, raw, 'utf8'));
    retryLocked(() => {
      if (expected !== undefined) check(readFile(file) === expected, changed);
      fs.renameSync(tmp, file);
    });
  } catch (err) {
    // The primary file remains untouched on an unsuccessful replacement.
    try { fs.unlinkSync(tmp); } catch {}
    throw err;
  }
}

// Only the two fixed slot names can resolve under the directory provided by
// UE. A finished or missing primary never reactivates a stale backup.
class Slot {
  constructor(root, mode) {
    this.mode = mode;
    this.file = path.join(root, 'folio-' + mode + '.json');
    this.refresh();
  }
  refresh() {
    this.raw = retryLocked(() => readFile(this.file));
    this.game = parseSave(this.mode, this.raw);
    this.recovered = false;
    if (this.raw !== null && !this.game) {
      this.game = parseSave(this.mode, retryLocked(() => readFile(this.file + '.bak')));
      this.recovered = !!this.game;
    }
  }
  info() {
    const g = this.game;
    if (!g || g.phase === 'end') return {available: false, corrupt: !g && this.raw !== null};
    return {available: true, recovered: this.recovered, round: g.round, hp: g.players[0].hp,
      phase: g.phase, difficulty: g.difficulty, gender: g.campaign?.gender || ''};
  }
  write(g) {
    check(valid(this.mode, g), '棋局未通过校验，已保留上一步进度');
    const raw = JSON.stringify(g);
    check(retryLocked(() => readFile(this.file)) === this.raw, changed);
    if (this.raw !== raw) {
      if (this.game && !this.recovered) replaceFile(this.file + '.bak', this.raw);
      replaceFile(this.file, raw, this.raw);
    }
    this.game = g;
    this.raw = raw;
    this.recovered = false;
  }
}

class Session {
  constructor(root) {
    check(typeof root === 'string' && root.length > 0, '未指定本机存档目录');
    fs.mkdirSync(root, {recursive: true});
    this.slots = Object.fromEntries(modes.map(mode => [mode, new Slot(root, mode)]));
    this.enter('', null);
  }
  enter(mode, game) {
    this.mode = mode;
    this.game = game;
    this.review = false;
    this.history = new C.PlanHistory();
  }
  home() {
    for (const slot of Object.values(this.slots)) slot.refresh();
    this.enter('', null);
  }
  apply({action, n = -1, m = -1, id = '', seed}) {
    check(typeof action === 'string' && Number.isSafeInteger(n) && Number.isSafeInteger(m),
      '无法识别该操作');
    if (action === 'home') {
      this.home();
      return '';
    }
    if (action === 'exhibit') {
      check(n === 3 || n === 9, '请选择三对三或九对九');
      this.enter('theatre', exhibition(n));
      return '';
    }
    if (action === 'new' || action === 'load') {
      check(modes.includes(id), '请选择梁山夜渡或八人会武');
      const slot = this.slots[id];
      if (action === 'load') {
        slot.refresh();
        check(slot.info().available, '没有可继续的进度');
        this.enter(id, slot.game);
        return slot.recovered ? '已从上一份有效存档恢复' : '';
      }
      check(seed === undefined || (Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff),
        '请使用有效的棋局种子');
      const options = {difficulty: difficulties[n] || 'normal', gender: m === 1 ? 'female' : 'male',
        seed: seed ?? randomBytes(4).readUInt32LE()};
      const g = id === 'story' ? C.newCampaign(options) : C.newGame(options);
      slot.write(g);
      this.enter(id, g);
      return '';
    }
    const g = this.game;
    check(g, '请先开始对局');
    if (action === 'replay') {
      check(g.replay && (g.phase === 'result' || g.phase === 'end'), '尚无可回放的战报');
      this.review = true;
      return '';
    }
    if (this.review) {
      check(action === 'finish', '请先退出回放');
      this.review = false;
      return '';
    }
    if (this.mode === 'theatre') {
      if (action === 'finish' && g.phase === 'combat') {
        const {winner} = g.replay;
        g.phase = 'result';
        g.result = {win: winner === 0, draw: winner === -1, opponent: g.pve.name,
          damage: 0, dealt: 0, income: 0, xp: 0, loot: [], knockedOut: []};
      } else if (action === 'next' && g.phase === 'result') this.home();
      else throw new RequestError('演武场仅供观战');
      return '';
    }
    // Keep failed actions and file-system failures out of both the live
    // game and the undo stack. Use the web planner's exact RNG boundaries.
    const candidate = structuredClone(g), history = new C.PlanHistory();
    if (this.history.game === g) {
      history.game = candidate;
      history.steps = this.history.steps.slice();
    }
    const result = history.act(candidate, action, n, m);
    check(result.ok, result.msg);
    this.slots[this.mode].write(candidate);
    this.game = candidate;
    this.history = history;
    return result.msg;
  }
  reply(ok, msg) {
    const saveInfo = {story: this.slots.story.info(), solo: this.slots.solo.info()};
    const saves = {story: saveInfo.story.available, solo: saveInfo.solo.available};
    const state = this.game ? view(this.game, this.mode, this.review, this.history.last)
      : {mode: '', phase: 'home', actors: [], points: C.space.points};
    return {ok, msg, saves, saveInfo, ...catalog, ...state};
  }
  request(input) {
    try {
      check(input && typeof input === 'object' && !Array.isArray(input), '请求应为 JSON 对象');
      const msg = this.apply(input);
      return this.reply(true, msg || '');
    } catch (e) {
      if (e instanceof RequestError) return this.reply(false, e.message);
      if (e.syscall) return this.reply(false, '无法读写进度，已保留当前棋局 (' + e.code + ')');
      throw e;
    }
  }
}

// UE's Windows text pipe may split a UTF-8 character across two reads.
// Escaping each UTF-16 code unit also preserves surrogate pairs in JSON.
function wire(reply) {
  return JSON.stringify(reply).replace(/[^\x20-\x7e]/g, ch =>
    '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0')) + '\n';
}
async function main() {
  const lines = readline.createInterface({input: process.stdin, crlfDelay: Infinity, terminal: false});
  let session;
  for await (const line of lines) {
    let reply;
    try {
      session ??= new Session(process.argv[2]);
      let input;
      try { input = JSON.parse(line.trim()); } catch {}
      reply = session.request(input);
    } catch (e) {
      const msg = e instanceof RequestError ? e.message :
        e.syscall ? '无法打开存档目录 (' + e.code + ')' : '无法读取当前棋局，请返回大厅重新载入';
      reply = {ok: false, msg, phase: 'home', mode: '', actors: [], saves: {story: false, solo: false}};
    }
    if (!process.stdout.write(wire(reply))) await require('node:events').once(process.stdout, 'drain');
  }
}
if (require.main === module) {
  process.stdout.on('error', err => { if (err.code === 'EPIPE') process.exit(0); else throw err; });
  main();
} else {
  module.exports = {Session, exhibition, wire};
}
