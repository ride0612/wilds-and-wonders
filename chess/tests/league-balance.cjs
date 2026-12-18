'use strict';
// Run directly with Node. Policies only see the human shop, board, inventory
// and choices. No privileged economy, pool information or battle predictions.
const assert = require('node:assert/strict');
for (const script of ['roster','rules','combat','league']) require('../src/' + script);
const C = globalThis.Folio;
const plans = {
  grove: ['oak','arrow','sage','thorn','warden','moon','rime','falcon','lyra'],
  snow: ['frost','tusk','rime','wolf','arrow','oak','falcon','moon','warden'],
  fill: []
};
const units = p => p.board.concat(p.bench).filter(Boolean);
const slot = (p, u) => p.board.concat(p.bench).indexOf(u);
const quality = u => (u.star - 1) * 1.5 + C.heroes[u.id].cost * .34 + u.items.length * .24;
const best = (xs, fn) => xs.slice().sort((a, b) => fn(b) - fn(a))[0];
const indices = xs => xs.map((_, i) => i);
const front = u => ['guard','duelist'].includes(C.heroes[u.id].role);
const act = (g, ...args) => {
  const r = C.act(g, ...args);
  assert(r.ok, [g.seed, g.round, g.phase, ...args, r.msg].join(' '));
  return r;
};
function dress(g, p) {
  while (p.bag.length) {
    if (p.bag.length > 1 && C.combine(...p.bag)) act(g, 'combine', 0, 1);
    const choices = p.board.filter(u => u && C.equipPreview(p, 0, slot(p, u)).ok);
    if (!choices.length) break;
    const u = best(choices, v => C.fitItem(C.equipPreview(p, 0, slot(p, v)).item, v.id) + quality(v) / 8);
    act(g, 'equip', 0, slot(p, u));
  }
}
function play(g, plan) {
  const p = g.players[0], target = plans[plan], casual = plan === 'fill';
  const cost = id => C.heroes[id].cost;
  const rate = id => {
    const n = C.owned(p, id);
    if (n % 3 === 2) return 20;
    if (n === 1) return 9;
    if (n >= 3) return n < 9 && p.level < 7 && target.includes(id) && cost(id) === 1 ? 3 : 0;
    if (units(p).length < p.level) return 5 + Number(target.includes(id)) + cost(id) / 5;
    return target.includes(id) ? 4 + cost(id) / 5 : 0;
  };
  if (g.phase === 'augment') {
    const favorites = ['salary','solo','cache','back','bookmark','rush','chorus','leech','fury','center'];
    const v = id => favorites.includes(id) ? 15 - favorites.indexOf(id) : 0;
    if (!casual) for (let i = 0; i < 3; i++) if (!v(g.choices[i])) act(g, 'reroll', i);
    act(g, 'pick', casual ? 0 : best([0,1,2], i => v(g.choices[i])));
  }
  if (g.phase === 'draft') act(g, 'pick', casual ? 0 :
    best(indices(g.choices), i => rate(g.choices[i].id) + cost(g.choices[i].id)));
  const shop = () => {
    while (true) {
      const options = indices(p.shop).filter(i => p.shop[i] && p.gold >= cost(p.shop[i]) && rate(p.shop[i]));
      if (!options.length) break;
      const i = best(options, i => rate(p.shop[i]));
      if (!C.canFit(p, p.shop[i])) {
        const drop = best(p.bench, u => -quality(u) - Number(target.includes(u.id)));
        if (rate(p.shop[i]) <= 5) break;
        act(g, 'sell', slot(p, drop));
      }
      act(g, 'buy', i);
    }
  };
  shop();
  const budget = g.round >= 15 || p.hp < 24 ? 0 : Math.min(40, g.round * 4);
  while (p.level < C.levelCap && p.gold >= 4 &&
    (casual || p.gold >= budget + 4 || p.level <= 3 + Math.floor(g.round / 3))) act(g, 'xp');
  shop();
  if (!casual) for (let n = 0; p.gold >= budget + 5 && n < 15; n++) {
    act(g, 'roll');
    shop();
  }
  if (p.board.filter(Boolean).length < p.level && p.bench.some(Boolean)) act(g, 'deploy');
  if (!casual) {
    // Prefer the planned constellation, but keep a front line in transitions.
    const value = u => quality(u) + (target.includes(u.id) ? 1.7 : 0);
    const all = units(p).sort((a,b) => value(b) - value(a));
    const one = all.filter((u,i) => all.findIndex(v => v.id === u.id) === i);
    const core = one.filter(front).slice(0, Math.ceil(p.level / 3));
    const team = core.concat(one.filter(u => !core.includes(u))).slice(0, p.level);
    for (const u of team) if (p.bench.includes(u)) {
      const pos = p.board.findIndex(v => v && !team.includes(v));
      act(g, 'move', slot(p,u), pos);
    }
    const melee = [2,4,0,6,10,8,12,7,13], ranged = [23,25,21,27,17,15,19,14,20];
    for (const u of team) act(g, 'move', slot(p,u), (front(u) ? melee : ranged).shift());
  }
  dress(g, p);
}
function simulate(seed, difficulty, plan) {
  const g = C.newGame({seed, difficulty});
  const times = [];
  let echoes = 0, draws = 0, opener = 0, stars = 0, links = 0, bots = 0;
  while (g.phase !== 'end') {
    assert(C.validGame(g), [seed, difficulty, plan, g.round, g.phase].join(' '));
    play(g, plan);
    if (g.round === 12) for (const bot of g.players.slice(1).filter(p => p.hp)) {
      bots++;
      stars += bot.board.filter(u => u && u.star >= 2).length;
      links += C.bonds(bot.board).filter(b => b.tier).length;
    }
    act(g, 'start');
    times.push(g.replay.time);
    echoes += g.pairs.filter(pair => pair.ghost).length;
    act(g, 'finish');
    assert(C.validGame(g), [seed, difficulty, plan, g.round, g.phase].join(' '));
    draws += Number(g.result.draw);
    if (g.round === 1) opener = Number(g.result.win);
    act(g, 'next');
  }
  assert(g.rank && g.round <= 25 && C.validGame(g));
  return {seed, rank:g.rank, rounds:g.round, times, draws, echoes, opener, stars, links, bots};
}
function sample(n = 32) {
  const summaries = [];
  for (const difficulty of ['easy','normal','hard']) for (const plan of Object.keys(plans)) {
    const games = Array.from({length:n}, (_, i) => simulate(i, difficulty, plan));
    const times = games.flatMap(g => g.times);
    const sum = key => games.reduce((s, g) => s + g[key], 0);
    const round = x => +x.toFixed(2);
    const percent = filter => round(games.filter(filter).length / n * 100);
    const row = {difficulty, plan, n, first:percent(g => g.rank === 1), top4:percent(g => g.rank <= 4),
      rank:round(sum('rank') / n), rounds:round(sum('rounds') / n),
      in12to23:percent(g => g.rounds >= 12 && g.rounds <= 23),
      seconds:round(times.reduce((a,b) => a+b, 0) / times.length),
      opener:percent(g => g.opener), draws:sum('draws'), echoes:sum('echoes'),
      stars12:round(sum('stars') / sum('bots')), bonds12:round(sum('links') / sum('bots'))};
    console.log(JSON.stringify(row));
    summaries.push(row);
  }
  if (n >= 32) {
    assert(summaries.every(row => row.in12to23 >= 85 && row.opener >= 95));
    assert(summaries.filter(row => row.difficulty === 'normal' && row.first > 0).length >= 2);
    assert(summaries.every(row => row.stars12 > 2 && row.bonds12 > 1));
  }
}
if (require.main === module) sample(Number(process.argv[2] || 32));
module.exports = {play, simulate};
