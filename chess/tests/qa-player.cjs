'use strict';

// Policy sees the human seat, current choices and round only. No pool, RNG,
// future shops or trial combats. Every change must go through the UI actions.
const C = globalThis.Folio;
const plans = {
  grove: ['oak', 'arrow', 'sage', 'thorn', 'moon', 'warden', 'rime', 'falcon', 'lyra'],
  snow: ['frost', 'tusk', 'rime', 'wolf', 'ember', 'solar', 'shen', 'lion', 'arrow']
};
const units = p => p.board.concat(p.bench).filter(Boolean);
const slot = (p, u) => p.board.concat(p.bench).indexOf(u);
const cost = id => C.heroes[id].cost;
const front = u => ['guard', 'duelist'].includes(C.heroes[u.id].role);
const score = u => 1.1 * (u.star - 1) + .28 * cost(u.id) + .26 * u.items.length;
const part = id => C.parts.includes(id);
const best = (xs, value) => xs.map((x, i) => ({ x, i, value: value(x) }))
  .sort((a, b) => b.value - a.value)[0];

function purchaseValue(p, plan, id) {
  const owned = units(p).filter(u => u.id === id);
  const copies = owned.reduce((n, u) => n + 3 ** (u.star - 1), 0);
  const target = plans[plan].includes(id);
  if (copies >= 9 || (copies >= 3 && !(target && cost(id) <= 2 && p.level < 7))) return 0;
  if (copies % 3 === 2) return 15;
  if (target) return copies >= 3 ? 3 : 6 + Number(copies === 1) + cost(id) / 4;
  if (owned.length && p.board.includes(owned[0])) return 4;
  if (cost(id) >= 4 && !owned.length) return 2;
  if (units(p).length < p.level && !owned.length) return 1;
  return 0;
}

function rewards(phase, p, choices, plan, act) {
  if (phase === 'draft') {
    const pick = best(choices, c => purchaseValue(p, plan, c.id) + cost(c.id));
    act('pick', pick.i);
    return;
  }
  const weights = {
    solo: 14, center: 9, leech: 11, back: 10, rush: 10, fury: 9, bookmark: 10,
    oracle: 8, proof: 9, chorus: 10, salary: p.level < 6 ? 13 : 9,
    cash: 8, wisdom: 9, cache: 8, inkwell: 9, front: 7, finish: 8
  };
  const rate = id => weights[id] || 5;
  for (let i = 0; i < choices.length; i++) {
    const top = best(choices, rate);
    if (top.value < 12 && top.i !== i) act('reroll', i);
  }
  act('pick', best(choices, rate).i);
}

function formation(p, plan, act) {
  const value = team => {
    const traits = {};
    const unique = new Set(team.map(u => u.id));
    for (const id of unique) for (const k of C.heroes[id].traits) traits[k] = (traits[k] || 0) + 1;
    const links = Object.values(traits).reduce((n, k) => n + [0, 0, .52, 1.06, 2.2][k], 0);
    const tanks = team.filter(front).length;
    return team.reduce((n, u) => n + score(u) + (plans[plan].includes(u.id) ? .22 : 0), 0)
      + links * team.length / 6 + unique.size * .55 - Math.abs(tanks - Math.ceil(team.length / 3)) * .66;
  };
  let team = units(p).sort((a, b) => score(b) - score(a)).slice(0, p.level);
  // Try single substitutions until the next one would break a stronger link.
  for (let i = 0; i < p.level; i++) {
    const reserve = units(p).filter(u => !team.includes(u));
    const swap = best(team.flatMap(u => reserve.map(v => team.map(t => t === u ? v : t))), value);
    if (!swap || swap.value <= value(team) + 1e-6) break;
    team = swap.x;
  }
  for (const u of team) if (p.bench.includes(u)) {
    const s = p.board.findIndex(v => v && !team.includes(v));
    act('move', slot(p, u), s < 0 ? p.board.indexOf(null) : s);
  }
  const spread = p.augments.includes('solo');
  const line = spread ? [2, 4, 0, 6] : [3, 2, 4, 1, 5, 0, 6];
  const melee = [...line, 10, 8, 12, 7, 13];
  const ranged = [...line.map(x => x + 21), 17, 15, 19, 14, 20];
  for (const u of team.sort((a,b) => score(b) - score(a))) {
    const tile = (front(u) ? melee : ranged).shift();
    if (tile !== slot(p, u)) act('move', slot(p, u), tile);
  }
}

function gear(p, act) {
  while (p.bag.length) {
    const options = [];
    for (const u of p.board.filter(Boolean)) {
      const component = u.items.find(part);
      for (let i = 0; i < p.bag.length; i++) {
        const auto = component && part(p.bag[i]) && C.combine(component, p.bag[i]);
        if (!auto && u.items.length >= 3) continue;
        options.push({u, i, item: auto || p.bag[i]});
        for (let j = i + 1; j < p.bag.length; j++) {
          const item = C.combine(p.bag[i], p.bag[j]);
          if (item && u.items.length < 3) options.push({u, i, j, item});
        }
      }
    }
    const pick = best(options, ({u, item}) => C.fitItem(item, u.id) + score(u) / 6
      + (part(item) ? 0 : 1) - (u.items.includes(item) ? .2 : 0));
    if (!pick) break;
    const {u, i, j} = pick.x;
    if (j != null) act('combine', j, i);
    act('equip', i, slot(p, u));
  }
}

function play(p, round, plan, act) {
  const panic = p.hp <= 22 || round >= 16;
  const target = Math.min(9, 4 + Math.floor((round + 1) / 3));
  const reserve = panic ? 0 : Math.min(50, (round - 1) * 6);
  function shop() {
    for (let i = 0; i < 5; i++) {
      const offer = best(p.shop, id => id && cost(id) <= p.gold ? purchaseValue(p, plan, id) : 0);
      if (!offer.value) break;
      const ones = units(p).filter(u => u.id === offer.x && u.star === 1);
      if (!p.bench.includes(null) && ones.length < 2) {
        const drop = best(p.bench, u => (plans[plan].includes(u.id) ? 0 : 5) - score(u));
        if (drop.value < 0 || offer.value < 5) break;
        act('sell', slot(p, drop.x));
      }
      act('buy', offer.i);
    }
  }
  shop();
  while (p.level < 9 && p.gold >= 4 &&
         (p.gold >= reserve + 4 || (p.level < target && p.gold >= C.levelXp(p.level) - p.xp))) {
    act('xp');
  }
  if (p.board.filter(Boolean).length < p.level && p.bench.some(Boolean)) act('deploy');
  shop();
  const floor = panic ? 0 : p.level >= 8 ? Math.max(10, 50 - (round - 10) * 8) : reserve;
  for (let i = 0; i < 40 && p.gold >= floor + 4; i++) {
    act('roll');
    shop();
  }
  formation(p, plan, act);
  gear(p, act);
  if (!p.locked && p.shop.some(id => id && purchaseValue(p, plan, id) >= 7 && cost(id) > p.gold)) act('lock');
}

module.exports = {plans, play, rewards};
