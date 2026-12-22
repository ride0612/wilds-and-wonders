'use strict';

// Run with Node's built-in test runner. No browser, editor, network, or
// player save is involved. Each run uses its own isolated test directory.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const server = path.resolve(__dirname, '../Content/Folio/Rules/server.cjs');
const {Session} = require(server);
const C = globalThis.Folio;
const root = path.resolve(__dirname, '../../../.build/chess/ue5/rules');
fs.mkdirSync(root, {recursive: true});
const tmp = () => fs.mkdtempSync(path.join(root, 'test-'));
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function driver(dir = tmp()) {
  const session = new Session(dir);
  function send(action, n, m, id, seed) {
    const reply = session.request({action, n, m, id, seed});
    assert.equal(reply.ok, true, [action, n, m, id, reply.phase, reply.round, reply.msg].join(' '));
    return reply;
  }
  function refuse(action, n, m, id) {
    const before = JSON.stringify(session.game);
    const reply = session.request({action, n, m, id});
    assert.equal(reply.ok, false, action);
    assert.ok(reply.msg);
    assert.equal(JSON.stringify(session.game), before);
    return reply;
  }
  return {dir, session, send, refuse};
}

test('line protocol handles CRLF, malformed JSON, escaped Chinese and large replies', () => {
  const dir = tmp();
  const input = ['{"action":"home"}', '{', '{"action":"new","id":"story","seed":0}',
    '{"action":"skip"}', '{"action":"buy","n":"2"}', '{"action":"start"}',
    '{"action":"exhibit","n":9}'].join('\r\n') + '\r\n';
  const run = spawnSync(process.execPath, [server, dir], {
    windowsHide: true, input, encoding: 'utf8', timeout: 15000, maxBuffer: 8 * 1024 * 1024
  });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stderr, '');
  assert.doesNotMatch(run.stdout, /[^\x20-\x7e\n]/);
  const lines = run.stdout.trimEnd().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(lines.map(v => v.ok), [true, false, true, true, false, true, true]);
  assert.equal(lines[0].points.length, 65);
  assert.equal(lines[0].heroes.oak.name, '鲁智深');
  assert.deepEqual(lines[0].heroIds, C.ids);
  assert.deepEqual(lines[0].itemIds, C.itemIds);
  assert.equal(lines[2].seed, 0);
  assert.equal(lines[2].story.text, C.story.chapters[0].intro[0][1]);
  assert.equal(lines[6].actors.length, 18);
  const session = driver(dir);
  const restored = session.send('load', -1, -1, 'story');
  assert.equal(restored.phase, 'combat');
  assert.deepEqual(restored.battle, lines[5].battle);
  const result = session.send('finish');
  session.refuse('finish');
  const file = path.join(dir, 'folio-story.json'), before = fs.readFileSync(file, 'utf8');
  const replay = session.send('replay');
  assert.equal(replay.review, true);
  assert.deepEqual(replay.battle, restored.battle);
  assert.deepEqual(session.send('finish').result, result.result);
  assert.equal(fs.readFileSync(file, 'utf8'), before);
});

test('planning, upgrades, equipment and undo mirror the browser action history', () => {
  const {session, send, refuse} = driver();
  const history = new C.PlanHistory(), g = C.newCampaign({seed: 25});
  send('new', 1, 0, 'story', 25);
  function act(...args) {
    const expected = history.act(g, ...args);
    const v = expected.ok ? send(...args) : refuse(...args);
    assert.equal(v.msg, expected.msg);
    assert.equal(v.undo, !!history.last);
    assert.deepEqual(session.game, g);
    return v;
  }
  act('skip');
  act('buy', 0);
  const merged = act('buy', 1).actors.find(a => !a.side && a.slot === 3);
  assert.equal(merged.star, 2);
  assert.equal(merged.price, 3);
  act('buy', 1);
  act('undo');
  act('buy', 1);
  const combined = act('combine', 0, 1).bag[0].id;
  assert.equal(combined, C.combine('ink', 'quill'));
  act('undo');
  act('equip', 0, 3);
  assert.deepEqual(act('equip', 0, 3).actors[0].items, [combined]);
  assert.equal(act('sell', 3).bag[0].id, combined);
  act('undo');
  assert.equal(act('buy', 2).benchCount, 1);
  assert.equal(act('move', 28, 0).ok, false);
  assert.equal(act('xp').fieldLimit, 4);
  assert.equal(act('move', 28, 0).fieldCount, 4);
  act('move', 0, 28);
  assert.equal(act('deploy').fieldCount, 4);
  assert.equal(act('lock').locked, true);
  assert.equal(act('roll').undo, false);
  assert.equal(act('undo').ok, false);
  act('start');
  act('finish');
  act('next');
});

test('two slots survive restarts, a stale writer and a truncated save', () => {
  const a = driver(), dir = a.dir;
  a.send('new', 2, 1, 'story', 7);
  a.send('line');
  const b = driver(dir);
  b.send('load', -1, -1, 'story');
  a.send('line');
  assert.match(b.refuse('line').msg, /另一窗口/);
  assert.equal(b.send('load', -1, -1, 'story').story.person, 'female');
  a.send('new', 0, 0, 'solo', 19);
  const saves = a.send('home').saves;
  assert.deepEqual(saves, {story: true, solo: true});
  const file = path.join(dir, 'folio-story.json');
  fs.writeFileSync(file, '{"version":');
  const c = driver(dir);
  assert.equal(c.send('home').saveInfo.story.recovered, true);
  const saved = c.send('load', -1, -1, 'story');
  assert.equal(saved.story.index, 1);
  assert.equal(saved.story.name, '方晴');
  c.send('line');
  assert.ok(C.validCampaign(JSON.parse(fs.readFileSync(file, 'utf8'))));
  const solo = c.send('load', -1, -1, 'solo');
  assert.equal(solo.players.length, 8);
  assert.equal(solo.seed, 19);
  c.refuse('load', -1, -1, '../story');
});

test('a transient Windows backup lock retries without losing a purchase or overwriting a newer save', () => {
  const {send, refuse, dir} = driver();
  send('new', 1, 1, 'story', 9);
  send('skip');
  const file = path.join(dir, 'folio-story.json'), rename = fs.renameSync;
  const held = () => Object.assign(new Error('temporarily locked'), {code: 'EPERM', syscall: 'rename'});
  try {
    let attempts = 0;
    fs.renameSync = (from, to) => {
      if (to === file + '.bak' && ++attempts <= 2) throw held();
      return rename(from, to);
    };
    const v = send('buy', 0);
    assert.ok(attempts >= 3);
    assert.equal(v.gold, 9);
    assert.equal(v.benchCount, 1);
    const other = driver(dir);
    other.send('load', -1, -1, 'story');
    fs.renameSync = (from, to) => {
      if (to === file) {
        fs.renameSync = rename;
        other.send('buy', 1);
        throw held();
      }
      return rename(from, to);
    };
    assert.match(refuse('roll').msg, /另一窗口/);
    assert.equal(send('load', -1, -1, 'story').actors[0].star, 2);
    assert.ok(!fs.readdirSync(dir).some(name => name.endsWith('.tmp')));
  } finally {
    fs.renameSync = rename;
  }
});

test('resume through opening, first report, outro, next chapter, augment and second battle', () => {
  let d = driver();
  function resume(v) {
    d.send('home');
    const reopened = spawnSync(process.execPath, [server, d.dir], {
      windowsHide: true, input: '{"action":"load","id":"story"}\n',
      encoding: 'utf8', timeout: 15000, maxBuffer: 8 * 1024 * 1024
    });
    assert.equal(reopened.status, 0, reopened.stderr);
    d = driver(d.dir);
    const loaded = d.send('load', -1, -1, 'story');
    assert.deepEqual(JSON.parse(reopened.stdout), JSON.parse(JSON.stringify(loaded)));
    assert.equal(loaded.phase, v.phase);
    assert.equal(loaded.round, v.round);
    assert.equal(loaded.gold, v.gold);
    assert.equal(loaded.wins, v.wins);
    for (const key of ['actors', 'story', 'choices', 'bag', 'result', 'battle']) {
      assert.deepEqual(loaded[key], v[key], key);
    }
    return loaded;
  }
  const first = resume(d.send('new', 0, 0, 'story', 20261218));
  assert.equal(first.story.scene, 'intro');
  d.send('skip');
  d.send('buy', 0);
  resume(d.send('move', 3, 17));
  const combat = resume(d.send('start'));
  assert.equal(combat.battle.fps, 60);
  assert.equal(combat.battle.time, 7.05);
  const report = resume(d.send('finish'));
  assert.equal(report.wins, 1);
  assert.deepEqual(d.send('replay', 980).battle, combat.battle);
  assert.deepEqual(d.send('finish'), report);
  const outro = resume(d.send('next'));
  assert.equal(outro.story.scene, 'outro');
  const intro = resume(d.send('skip'));
  assert.equal(intro.round, 2);
  assert.equal(intro.story.scene, 'intro');
  assert.equal(intro.gold, report.gold);
  const augment = resume(d.send('skip'));
  assert.equal(augment.phase, 'augment');
  const prep = resume(d.send('pick', 0));
  assert.equal(prep.perks[0], augment.choices[0].id);
  resume(d.send('start'));
  const second = resume(d.send('finish'));
  assert.equal(second.wins, 2);
  assert.equal(d.session.game.history.length, 2);
});

// Independent golden recordings are the ones checked by chess/tests/action-film.cjs.
const digests = {
  3: 'ede6cfee4540bb43bc8cae6f29ec616418bb28311c70e68405fbaccc18d9f6e7',
  9: 'def6f6e13efc6f88102b4ecf10a0ea7d571f11e447f69f1c4714e425232b49f7'
};
const channels = ['x', 'y', 'size', 'lift', 'yaw', 'walk', 'stridePhase', 'attack', 'cast',
  'hit', 'hitLag', 'hitSide', 'hitBack', 'dead', 'win', 'actionWeight', 'chain', 'exchange',
  'cutPhase', 'turn', 'land', 'air', 'hp', 'mana', 'shield', 'stun'];
for (const n of [3, 9]) test('fixed ' + n + 'v' + n + ' event digest, all frames, kills and replay', () => {
  const {session, dir, send, refuse} = driver();
  refuse('exhibit', 5);
  const {actors, battle} = send('exhibit', n);
  const replay = session.game.replay, tape = new C.Tape(replay);
  assert.equal(hash(replay), digests[n]);
  assert.deepEqual(battle.events, replay.events);
  assert.equal(battle.channels, channels.length);
  assert.equal(battle.fps, 60);
  assert.equal(battle.count, Math.ceil(tape.total * battle.fps) + 1);
  assert.equal(battle.total, tape.total);
  const bytes = Buffer.from(battle.frames, 'base64');
  assert.equal(bytes.length, n * 2 * battle.count * channels.length * 4);
  assert.deepEqual(actors.map(a => a.uid), replay.fighters.map(f => f.uid));
  for (const a of actors) {
    assert.equal(a.cell, a.side ? 27 - a.slot : a.slot + 28);
    assert.equal(a.seed, C.space.seed(a.uid));
  }
  for (let j = 0; j < battle.count; j++) {
    tape.seek(j / battle.fps);
    for (const [i, u] of tape.list.entries()) {
      const f = tape.frame(u);
      const expected = {...f, cast: f.poseCast ?? f.cast, hit: f.hitImpulse, dead: f.dying,
        hp: u.hp, mana: u.mana, shield: u.shield, stridePhase: f.stridePhase ?? 0};
      const offset = (i * battle.count + j) * channels.length;
      for (const [k, key] of channels.entries()) {
        const value = bytes.readFloatLE((offset + k) * 4);
        assert.ok(Number.isFinite(value));
        assert.equal(value, Math.fround(expected[key]), [u.uid, j, key].join(' '));
      }
    }
  }
  const stateAtTick = new Map();
  for (const e of replay.events) {
    const frame = Math.round(e.t * battle.fps);
    assert.equal(frame / battle.fps, e.t);
    if (e.type === 'state') stateAtTick.set(e.uid + '/' + frame, {e, frame});
  }
  for (const {e, frame} of stateAtTick.values()) {
    const i = actors.findIndex(a => a.uid === e.uid);
    assert.ok(i >= 0);
    const offset = (i * battle.count + frame) * channels.length;
    for (const key of ['hp', 'mana', 'shield', 'stun']) {
      const value = bytes.readFloatLE((offset + channels.indexOf(key)) * 4);
      assert.ok(Math.abs(value - e[key]) < .00001, key + ' @ ' + e.t + 's');
    }
  }
  assert.equal(battle.cues.length, tape.movePlan.actions.size);
  if (n === 9) assert.ok(battle.cues.some(c => c.cut >= 0));
  for (const cue of battle.cues) {
    const e = replay.events[cue.index];
    assert.equal(cue.uid, e.uid);
    assert.equal(cue.impact, e.t + e.hit);
    assert.equal(cue.release, e.t + tape.movePlan.actions.get(e).visual);
  }
  const report = send('finish').result;
  assert.deepEqual(report.kills, battle.kills);
  assert.equal(report.kills.length, replay.events.filter(e => e.type === 'death').length);
  for (const row of report.stats) {
    for (const [key, value] of Object.entries(replay.stats[row.uid])) assert.equal(row[key], value);
    assert.equal(row.kills, report.kills.filter(k => k.from === row.uid).length);
  }
  assert.deepEqual(send('replay').battle, battle);
  assert.deepEqual(send('finish').result, report);
  assert.equal(send('next').phase, 'home');
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('same-tick launch order suppresses cancelled shots and preserves airborne hits', () => {
  // Exercise the real pending queue. The six units share the listed items.
  // No events are injected and no combat or cast timing is overridden.
  function fixture(seed, ids, items, uid, start, type = 'cast') {
    const g = C.newCampaign({seed});
    for (const [side, p] of [g.players[0], g.pve].entries()) {
      p.board.fill(null);
      p.bench.fill(null);
      p.level = 3;
      [1, 3, 5].forEach((slot, i) => {
        p.board[slot] = {id: ids[side * 3 + i], uid: (side ? 'B' : 'A') + slot, star: 1, items: items.slice()};
      });
    }
    g.replay = C.fight(g.players[0], g.pve, seed, true);
    g.phase = 'combat';
    const {events} = g.replay, before = hash(g.replay);
    const {session} = driver();
    session.enter('theatre', g);
    const {battle} = session.reply(true, '');
    assert.equal(hash(g.replay), before);
    assert.deepEqual(battle.events, events);
    const index = events.findIndex(e => e.type === type && e.uid === uid && e.t === start);
    assert.ok(index >= 0);
    const cue = battle.cues.find(c => c.index === index);
    const stop = events.find(e => e.uid === uid && ['stun', 'death'].includes(e.type) &&
      Math.abs(e.t - (cue.impact - events[index].travel)) < 1e-6);
    assert.ok(stop);
    const hit = events.find(e => e.type === 'damage' && e.source === uid &&
      e.kind === (type === 'cast' ? 'skill' : 'attack') && Math.abs(e.t - cue.impact) < 1e-6);
    return {cue, stop, hit};
  }
  const later = fixture(843605, ['frost', 'falcon', 'swift', 'tusk', 'page', 'moon'],
    ['lantern', 'arc'], 'B5', 3.1);
  assert.equal(later.stop.type, 'stun');
  assert.equal(later.cue.cut, 3.45);
  assert.equal(later.cue.release, 3.45);
  assert.equal(later.hit, undefined);
  const earlier = fixture(848671, ['rime', 'moon', 'swift', 'solar', 'veil', 'page'],
    ['spring'], 'A3', 1);
  assert.equal(earlier.stop.type, 'death');
  assert.equal(earlier.cue.cut, -1);
  assert.equal(earlier.cue.release, 1.35);
  assert.equal(earlier.hit.t, 1.5);
  assert.equal(earlier.hit.amount, 227);
  for (const {cue, stop, hit} of [
    fixture(846002, ['arrow', 'moon', 'wolf', 'page', 'warden', 'frost'], ['clock'], 'A1', 2.15),
    fixture(846869, ['moon', 'ash', 'rime', 'sage', 'ember', 'forge'], ['lantern', 'arc'], 'B3', 3.3),
    fixture(843486, ['forge', 'halo', 'page', 'veil', 'shen', 'thorn'], ['clock', 'spring'], 'B1', 4.35, 'attack')
  ]) {
    assert.equal(cue.cut, stop.t);
    assert.equal(cue.release, stop.t);
    assert.equal(hit, undefined);
  }
  const melee = fixture(844268, ['wolf', 'lion', 'tusk', 'fang', 'lyra', 'knight'], ['clock'], 'B5', 28.5, 'attack');
  assert.equal(melee.cue.cut, -1);
  assert.equal(melee.hit.t, melee.stop.t);
});

test('losing an encounter restores the budget and reduces only the next attempt', () => {
  const {send, refuse} = driver();
  send('new', 2, 0, 'story', 25);
  send('skip');
  send('sell', 3);
  send('sell', 23);
  refuse('sell', 25);
  for (const op of ['xp', 'xp', 'roll', 'roll']) send(op);
  const empty = send('move', 25, 28);
  assert.equal(empty.gold, 0);
  assert.equal(empty.fieldCount, 0);
  const combat = send('start');
  assert.equal(combat.fieldCount, 1);
  const first = combat.actors.find(a => a.side);
  const loss = send('finish');
  assert.equal(loss.result.win, false);
  assert.equal(loss.result.loot.length, 0);
  const retry = send('next');
  assert.equal(retry.round, 1);
  assert.equal(retry.retries, 1);
  assert.equal(retry.gold, 8);
  assert.ok(retry.actors.find(a => a.uid === first.uid).power < first.power);
});

// Use only the HUD-facing data to buy, deploy and equip the party.
function prepare(v, send) {
  const buy = () => {
    for (let i = 0; i < 5; i++) {
      const h = v.shop[i];
      if (h.canBuy && (h.owned === 1 || h.owned === 2 ||
          (!h.owned && v.fieldCount + v.benchCount < v.fieldLimit))) v = send('buy', i);
    }
  };
  buy();
  while (v.gold >= v.xpCost && v.level < v.maxLevel) v = send('xp');
  buy();
  if (v.fieldCount < v.fieldLimit && v.benchCount) v = send('deploy');
  while (v.bag.length) {
    if (v.bag.length >= 2 && C.combine(v.bag[0].id, v.bag[1].id)) v = send('combine', 0, 1);
    const a = v.actors.find(a => !a.side && a.slot < 28 && a.items.length < 3);
    if (!a) break;
    v = send('equip', 0, a.slot);
  }
}

for (const [i, companion] of ['wolf', 'oak', 'moon'].entries()) {
  test('twelve chapters with all four decisions and ' + companion + ' epilogue', () => {
    const {session, send, refuse, dir} = driver();
    const decisions = [];
    let v = send('new', i, i % 2, 'story', 20261218 + i);
    let turns = 0, keepsake = false;
    while (v.phase !== 'end') {
      assert.ok(++turns < 200);
      switch (v.phase) {
        case 'story': {
          const s = v.story;
          assert.equal(s.history.length, s.index + 1);
          assert.equal(s.history.at(-1).text, s.text);
          if (s.options.length) {
            decisions.push(s.key);
            assert.equal(s.history.at(-1).name, '抉择');
            refuse('skip');
            refuse('line');
            refuse('answer', s.options.length);
            const k = i % s.options.length, item = s.options[k].reward;
            v = send('answer', k);
            if (v.phase === 'story' && v.story.scene === s.scene) {
              assert.deepEqual(v.story.history[s.index], {
                name: '我的抉择', text: s.text + '　' + s.options[k].text
              });
            }
            if (item) assert.equal(v.bag.at(-1).id, item);
            refuse('answer', k);
          } else if (s.scene === 'ending') {
            if (s.epilogue) {
              assert.equal(s.epilogue, companion);
              assert.equal(s.person, 'n');
              keepsake = true;
            }
            v = send('line');
          } else v = send('skip');
          break;
        }
        case 'augment':
          assert.equal(send('reroll', 0).choices[0].rerolled, true);
          refuse('reroll', 0);
          v = send('pick', i);
          break;
        case 'draft':
          assert.ok(v.choices.every(c => v.items[c.item]));
          v = send('pick', i);
          break;
        case 'prepare':
          prepare(v, send);
          send('start');
          send('finish');
          v = send('next');
          break;
        default: assert.fail(v.phase);
      }
    }
    assert.equal(keepsake, true);
    assert.equal(v.companion, companion);
    assert.deepEqual(decisions, ['patch', 'voice', 'tow', 'companion']);
    assert.equal(v.rank, 1);
    assert.equal(v.round, 12);
    assert.equal(session.game.history.length, 12);
    assert.ok(C.validCampaign(session.game));
    assert.equal(driver(dir).send('home').saves.story, false);
  });
}

test('staged rule sources match the originals when staged', () => {
  const staged = path.join(path.dirname(server), 'core');
  if (!fs.existsSync(staged)) return;
  for (const name of ['roster', 'rules', 'combat', 'league', 'story', 'campaign', 'tape', 'planning']) {
    const filename = name + '.js';
    assert.deepEqual(fs.readFileSync(path.join(staged, filename)),
      fs.readFileSync(path.resolve(__dirname, '../../src', filename)), name);
  }
});

test('eight seats reach the same final ranking as the reference league player', () => {
  // Record commands from the project's independent reference policy and play
  // those commands back through UE's interface. No roster or RNG edits.
  const {simulate} = require('../../tests/league-balance.cjs');
  const original = C.act, steps = [];
  let expected;
  try {
    C.act = (g, action, n, m) => {
      const r = original(g, action, n, m);
      const replay = action === 'start' ? hash(g.replay) : '';
      steps.push({action, n, m, replay, phase: g.phase, round: g.round});
      return r;
    };
    expected = simulate(0, 'easy', 'grove');
  } finally {
    C.act = original;
  }
  const {send, session, dir} = driver();
  let v = send('new', 0, 0, 'solo', 0);
  for (const step of steps) {
    v = send(step.action, step.n, step.m);
    assert.equal(v.phase, step.phase);
    assert.equal(v.round, step.round);
    assert.equal(v.players.length, 8);
    if (step.replay) assert.equal(hash(session.game.replay), step.replay);
  }
  assert.equal(v.phase, 'end');
  assert.equal(v.round, expected.rounds);
  assert.equal(v.rank, 1);
  assert.equal(v.rank, expected.rank);
  assert.ok(C.validGame(session.game));
  assert.equal(driver(dir).send('home').saves.solo, false);
});

test('eliminated player can finish the league and review without settling twice', () => {
  const {send} = driver();
  let v = send('new', 2, 0, 'solo', 19);
  for (let r = 1; r <= 25 && v.phase !== 'end'; r++) {
    if (v.choices.length) send('pick', 0);
    send('start');
    send('finish');
    v = send('next');
  }
  assert.equal(v.phase, 'end');
  assert.equal(v.hp, 0);
  assert.ok(v.rank > 1 && v.rank <= 8);
  assert.equal(send('replay').review, true);
  assert.deepEqual(send('finish'), v);
});
