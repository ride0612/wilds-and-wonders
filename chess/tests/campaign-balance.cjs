'use strict';
const assert = require('node:assert/strict');
for (const file of ['roster','rules','combat','league','story','campaign']) require('../src/'+file+'.js');
const C = globalThis.Folio;
const act = (g,...args) => {
  const r = C.campaignAct(g,...args);
  assert(r.ok,[g.seed,g.round,g.phase,...args,r.msg].join(' '));
  return r;
};
function read(g,index) {
  const line = C.lines(g)[g.campaign.cursor];
  return line.options ? act(g,'answer',index % line.options.length) : act(g,'skip');
}
function plan(g) {
  // Casual strategy: finish pairs, expand the team, equip suitable heroes.
  // No tactical lookahead, target manipulation or direct player edits.
  const p = g.players[0];
  const need = () => p.board.concat(p.bench).filter(Boolean).length < p.level;
  const buy = () => {
    for (let i=0;i<5;i++) {
      const id = p.shop[i];
      if (!id || !C.canFit(p,id) || p.gold < C.heroes[id].cost) continue;
      const n = C.owned(p,id);
      if (n === 1 || n === 2 || (!n && need())) act(g,'buy',i);
    }
  };
  buy();
  while (p.gold >= 4 && p.level < C.levelCap) act(g,'xp');
  buy();
  if (p.bench.some(Boolean) && p.board.filter(Boolean).length < p.level) act(g,'deploy');
  while (p.bag.length) {
    if (p.bag.length >= 2 && C.combine(...p.bag)) act(g,'combine',0,1);
    let best = -1, score = -1;
    p.board.forEach((u,i) => {
      if (!u) return;
      const r = C.equipPreview(p,0,i);
      if (!r.ok) return;
      const value = C.fitItem(r.item,u.id) + .2*u.star + .1*Number(r.combined);
      if (value > score) {score = value;best = i;}
    });
    if (best < 0) break;
    act(g,'equip',0,best);
  }
}
function run(seed,difficulty,style) {
  const g = C.newCampaign({seed,difficulty,gender:seed%2?'male':'female'});
  const stats = Array(12).fill(0);
  let attempts = 0, time = 0;
  while (g.phase !== 'end') {
    if (g.phase === 'story') {read(g,seed);continue;}
    if (style === 'basic') {
      if (g.choices.length) act(g,'pick',seed%g.choices.length);
      plan(g);
    } else {
      // Shared single-player policy uses the common shop/selection actions.
      require('./league-balance.cjs').play(g,style);
    }
    act(g,'start');
    assert(C.validCampaign(g),[g.seed,g.phase,g.round].join(' '));
    time += g.replay.time;
    act(g,'finish');
    assert(++attempts < 120,'stalled at '+g.round);
    if (!g.result.win) stats[g.round-1]++;
    act(g,'next');
  }
  assert(C.validCampaign(g) && g.rank === 1 && g.history.length === 12);
  return {stats,attempts,time};
}
if (require.main === module) {
  const n = Number(process.argv[2] || 24);
  for (const difficulty of ['easy','normal','hard']) for (const style of ['basic','grove','snow']) {
    const games = Array.from({length:n},(_,seed) => run(seed,difficulty,style));
    const attempts = games.reduce((s,g) => s+g.attempts,0);
    const retries = games[0].stats.map((_,i) => games.reduce((s,g) => s+g.stats[i],0));
    const clean = games.filter(g => g.attempts===12).length;
    const maxRetries = Math.max(...games.flatMap(g => g.stats));
    const seconds = +(games.reduce((s,g) => s+g.time,0) / attempts).toFixed(1);
    console.log(JSON.stringify({difficulty,style,n,clean,retries,maxRetries,seconds,
      meanRetries:+(attempts/n-12).toFixed(2)}));
    assert.equal(retries[0],0);
  }
}
module.exports = {read,act,plan,run};
