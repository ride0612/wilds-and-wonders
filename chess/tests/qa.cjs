'use strict';
// node chess/tests/qa.cjs [seeds-per-plan=4] [first-seed=0] [difficulty=all] [plan=all]
// Use 50+ seeds per plan for a balance sample. No files unless --report is given.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const sources = ['roster','rules','combat','league','tape'].map(f => require.resolve('../src/' + f + '.js'));
const files = [...sources, __filename, ...['player', 'checks', 'edges'].map(f => require.resolve('./qa-' + f + '.cjs'))];
const hash = value => createHash('sha256').update(value).digest('hex').slice(0,16);
const versions = () => Object.fromEntries(files.map(f => [path.basename(f), hash(fs.readFileSync(f))]));
const revision = versions();
for (const f of sources) require(f);
const C = globalThis.Folio;
const bot = require('./qa-player.cjs');
const qa = require('./qa-checks.cjs');
const edges = require('./qa-edges.cjs');

function simulate(seed, difficulty, plan, audit) {
  let g = C.newGame({seed, difficulty});
  const stock = qa.supply(g), trace = [], checkpoints = [], rounds = [];
  const act = (...args) => {
    assert(trace.length < 4000, 'action limit');
    trace.push(args);
    const result = C.act(g, ...args);
    assert(result.ok, args.join(' ') + ' rejected: ' + result.msg);
    return result;
  };
  function load() {
    const json = JSON.stringify(g);
    g = JSON.parse(json);
    assert(C.validGame(g), 'save rejected at ' + g.phase);
    checkpoints.push([trace.length, hash(json)]);
  }
  try {
    assert.equal(g.seed, seed);
    assert.equal(g.difficulty, difficulty);
    while (g.phase !== 'end') {
      assert.equal(g.round, rounds.length + 1);
      assert(g.round <= 25, 'did not terminate by league cap');
      if (g.phase === 'augment' || g.phase === 'draft') {
        const phase = g.phase;
        assert.equal(C.roundInfo(g.round).type, phase);
        qa.table(g, stock);
        if (audit) load();
        const p = g.players[0], old = p.augments.length, bag = p.bag.slice();
        const offers = g.choices;
        assert(offers.length);
        bot.rewards(phase, p, offers, plan, (...args) => {
          const choice = offers[args[1]];
          const owned = phase === 'draft' && C.owned(p, choice.id);
          const cash = p.gold;
          act(...args);
          if (args[0] === 'reroll') {
            assert(g.rerolled[args[1]] && offers[args[1]] !== choice);
          } else if (phase === 'augment') {
            assert.equal(p.augments[old], choice);
          } else {
            assert.deepEqual(p.bag.slice(0, bag.length + 1), bag.concat(choice.item));
            const converted = C.owned(p, choice.id) === owned;
            assert.equal(p.gold, cash + (converted ? C.heroes[choice.id].cost : 0));
            if (converted) assert(owned === 9 || !p.bench.includes(null));
            else assert.equal(C.owned(p, choice.id), owned + 1);
          }
        });
      }
      assert.equal(g.phase, 'prepare');
      assert.equal(g.replay, null);
      assert.equal(g.result, null);
      if (audit) load();
      const player = g.players[0], before = qa.components(player);
      bot.play(player, g.round, plan, act);
      assert.deepEqual(qa.components(player), before, 'equipment lost during planning');
      assert.equal(player.board.filter(Boolean).length,
        Math.min(player.level, player.board.concat(player.bench).filter(Boolean).length));
      const locked = player.locked && player.shop.slice();
      qa.table(g, stock);
      if (audit) load();
      act('start');
      assert.equal(g.phase, 'combat');
      if (audit) load();
      qa.replay(g);
      const resume = audit && qa.pause(g);
      qa.settle(g, act);
      qa.table(g, stock);
      if (audit) {
        load();
        resume(g);
      }
      const {result, replay, round} = g;
      rounds.push({round, enemy: g.opponent, winner: replay.winner, seconds: replay.time,
        events: replay.events.length, hp: g.players[0].hp, damage: result.damage,
        ghost: g.pairs.some(pair => pair.ghost), outs: result.knockedOut.length});
      const ended = g.rank !== null;
      act('next');
      assert.equal(g.phase === 'end', ended);
      if (!ended) {
        assert.equal(g.round, round + 1);
        const type = C.roundInfo(g.round).type;
        assert.equal(g.phase, ['draft','augment'].includes(type) ? type : 'prepare');
        if (locked) {
          assert.deepEqual(g.players[0].shop, locked);
          assert.equal(g.players[0].locked, false);
        }
      }
    }
    load();
    assert(g.rank >= 1 && g.rank <= 8);
    const p = g.players[0];
    assert.equal(p.augments.length, [2,7,12].filter(n => n <= g.round).length);
    if (audit) {
      // Same inputs, no deserialization. Compare entire states (including
      // pending payments, RNG, timelines and shops) at each checkpoint.
      const live = C.newGame({seed, difficulty});
      let i = 0;
      for (const [at, digest] of checkpoints) {
        while (i < at) assert(C.act(live, ...trace[i++]).ok);
        assert.equal(hash(JSON.stringify(live)), digest,
          'resume diverged at ' + [live.round, live.phase, at]);
      }
    }
    return {seed, difficulty, plan, rank: g.rank, battles: g.round, hp: p.hp,
      level: p.level, augments: p.augments, team: p.board.filter(Boolean).map(u => u.id + u.star),
      digest: checkpoints.at(-1)[1], actions: trace.length, checkpoints: checkpoints.length,
      rounds, trace: g.rank === 1 ? trace : undefined};
  } catch (error) {
    console.error({seed, difficulty, plan, round:g.round, phase:g.phase, lastActions:trace.slice(-10)});
    throw error;
  }
}

const average = xs => +(xs.reduce((a,b) => a+b, 0) / xs.length).toFixed(2);
function summarize(rows) {
  const rounds = rows.flatMap(r => r.rounds);
  const fights = rounds.filter(r => r.enemy !== 'pve');
  const battles = rows.map(r => r.battles);
  return {games: rows.length, first: rows.filter(r => r.rank === 1).length,
    top4: rows.filter(r => r.rank <= 4).length, avgRank: average(rows.map(r => r.rank)),
    avgBattles: average(battles), min: Math.min(...battles), max: Math.max(...battles),
    avgPvPSeconds: average(fights.map(r => r.seconds)),
    wins: rows.filter(r => r.rank === 1).map(r => r.seed)};
}

const cli = process.argv.slice(2);
const [n = '4', first = '0', mode = 'all', style = 'all'] = cli.filter(a => a !== '--report');
const count = Number(n), start = Number(first);
assert(Number.isSafeInteger(count) && count > 0 && Number.isSafeInteger(start) &&
       start >= 0 && start + count <= 2 ** 32, 'bad seed range');
const select = (list, name) => {
  assert(name === 'all' || list.includes(name), 'invalid filter ' + name);
  return name === 'all' ? list : [name];
};
const results = [], summaries = {}, samples = {};
const diagnostics = edges();
for (const difficulty of select(['easy','normal','hard'], mode)) {
  for (const plan of select(Object.keys(bot.plans), style)) {
    const key = difficulty + '/' + plan, group = [];
    for (let seed = start; seed < start + count; seed++) {
      const row = simulate(seed, difficulty, plan, seed === start);
      if (row.trace && !samples[key]) {
        const fresh = C.newGame({seed, difficulty});
        for (const action of row.trace) assert(C.act(fresh, ...action).ok);
        assert.equal(fresh.phase, 'end');
        assert.equal(fresh.rank, 1);
        assert.equal(hash(JSON.stringify(fresh)), row.digest, 'winner could not be reproduced');
        samples[key] = {seed, difficulty, plan, digest: row.digest, trace: row.trace};
      }
      delete row.trace;
      group.push(row);
      results.push(row);
    }
    summaries[key] = summarize(group);
    console.log(key, JSON.stringify(summaries[key]));
  }
}
const rounds = results.flatMap(r => r.rounds);
const totals = {games: results.length, battles: rounds.length, events: rounds.reduce((n,r) => n+r.events,0),
  draws: rounds.filter(r => r.winner === -1).length, ghosts: rounds.filter(r => r.ghost).length,
  simultaneous: rounds.filter(r => r.outs > 1).length, checkpoints: results.reduce((n,r) => n+r.checkpoints,0)};
console.log({totals, diagnostics});
assert.deepEqual(versions(), revision, 'sources changed during test, rerun');
if (cli.includes('--report')) {
  const out = path.resolve(__dirname, '../../.build/chess/qa-results.json');
  fs.mkdirSync(path.dirname(out), {recursive:true});
  fs.writeFileSync(out, JSON.stringify({revision, node: process.version, cli, diagnostics, totals, summaries, samples, results}) + '\n');
}
if (diagnostics.failures.length) process.exitCode = 1;
