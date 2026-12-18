'use strict';
// The host supplies monotonic millisecond timestamps. No I/O or autonomous
// timers here: a recorded command stream is enough to reproduce the match.
require('../src/roster.js');
require('../src/rules.js');
require('../src/combat.js');
const L = require('../src/league.js');
const C = globalThis.Folio;
const copy = value => JSON.parse(JSON.stringify(value));
const ok = (msg = '') => ({ok:true, msg});
const no = msg => ({ok:false, msg});
const flip = winner => winner === -1 ? -1 : 1 - winner;
const AUGMENT_MS = 30000, PICK_MS = 12000, BATTLE_MS = 42000, RESULT_MS = 20000;

function mirror(replay) {
  // Rotate the odd-r world 180 degrees. Actor ids, timestamps, event order,
  // damage sources and all target lists belong to the same canonical fight.
  return {
    ...replay, winner:flip(replay.winner), survivors:replay.survivors.slice().reverse(),
    fighters:replay.fighters.map(u => ({...u, side:1-u.side, cell:55-u.cell})),
    events:replay.events.map(e => e.type === 'move' ? {...e, from:55-e.from, to:55-e.to} : e)
  };
}

function createTable({seed = 1, difficulty = 'normal', names, now = 0, prepSeconds = 60}) {
  if (!Array.isArray(names) || names.length < 1 || names.length > 8 ||
      ![...names].every(name => typeof name === 'string' && name.trim() && [...name].length <= 8))
    throw new RangeError('好友房需要 1 至 8 名玩家');
  if (![45,60,90].includes(prepSeconds) || !Number.isSafeInteger(now) || now < 0)
    throw new RangeError('无效的对局时间');

  const g = L.makeLeague({seed,difficulty}, names.length);
  const seats = names.map((name, id) => {
    const p = g.players[id];
    p.name = name;
    // Supply all seats, including the host, with a fallback bot personality.
    if (!id) Object.assign(p, {plan:'flex', focus:['grove','ranger']});
    return {id, history:[], dropped:false, final:null};
  });
  const live = new Set(seats.map(s => s.id));
  const active = () => seats.filter(s => live.has(s.id));
  let revision = 1, clock = now, deadline = -1, before = null;
  const currentPick = () => g.draftOrder[g.draftTaken.length];
  const enemy = s => s.opponent === 'pve' ? g.pve : g.players[s.opponent];
  const isWaiting = s => s.ready || (s.phase === 'draft' && s.id !== currentPick());

  function stage(phase, at, duration) {
    g.phase = phase;
    deadline = at + duration;
    for (const s of active()) Object.assign(s, {phase,ready:false,until:deadline});
  }
  function begin(at) {
    before = null;
    const order = L.dealRound(g, live);
    for (const s of active()) {
      const duel = g.pairs.find(m => m.a === s.id || (!m.ghost && m.b === s.id));
      Object.assign(s, {opponent:duel.a === s.id ? duel.b : duel.a, replay:null,
        result:null, choices:[], rerolled:[], seen:[], edited:false});
    }
    switch (C.roundInfo(g.round).type) {
      case 'augment':
        stage('augment',at,AUGMENT_MS);
        for (const p of order) {
          if (!live.has(p.id)) L.botAugment(g,p);
          else {
            const choices = L.drawAugments(g,p);
            Object.assign(seats[p.id], {choices,seen:choices.slice(),rerolled:[false,false,false]});
          }
        }
        break;
      case 'draft':
        L.dealDraft(g);
        advanceDraft(at);
        break;
      default: prepare(at);
    }
  }
  function prepare(at) {
    L.prepare(g, p => !live.has(p.id));
    stage('prepare',at,prepSeconds * 1000);
    for (const s of active()) {
      s.choices = [];
      s.rerolled = [];
      s.seen = [];
    }
  }
  function advanceDraft(at) {
    while (g.draftTaken.length < g.draftOrder.length) {
      const id = currentPick();
      if (live.has(id)) {
        stage('draft',at,PICK_MS);
        return;
      }
      L.botDraft(g,g.players[id]);
    }
    for (const card of g.choices) g.pool[card.id]++;
    g.choices = [];
    prepare(at);
  }
  function autoAugment(s) {
    const p = g.players[s.id];
    const preferred = ['salary','cache','bookmark','back','fury','leech','rush','center'];
    const id = preferred.find(k => s.choices.includes(k)) || s.choices[0];
    L.gainAugment(g,p,id);
    s.ready = true;
  }
  function lock(s, auto) {
    const p = g.players[s.id];
    // If a human has edited the board, preserve those decisions. Unattended
    // seats can shop and level instead of losing every remaining battle.
    if (auto && !s.edited) L.botShop(g,p,L.scout(enemy(s).board));
    if (auto || !p.board.some(Boolean)) L.deploy(g,p,enemy(s));
    s.ready = true;
  }
  function fight(at) {
    // Combat and result can be visible at the same time on different devices.
    // Keep the pre-settlement roster until each viewer finishes their replay.
    before = copy({players:g.players, pool:g.pool, pairs:g.pairs});
    L.simulate(g, ({a,b,ghost}) => live.has(a) || (!ghost && live.has(b)), ({a,b,ghost}, replay) => {
      if (live.has(a)) seats[a].replay = replay;
      if (!ghost && live.has(b)) seats[b].replay = mirror(replay);
    });
    const knockedOut = L.settle(g);
    for (const row of g.pending) if (live.has(row.player))
      seats[row.player].result = {...row,knockedOut};
    g.pending = [];
    stage('combat',at,BATTLE_MS);
  }
  function finish(s,at) {
    const p = g.players[s.id];
    s.history.push({...s.result, round:g.round, hp:p.hp, pairs:g.pairs});
    if (p.rank !== null) {
      s.phase = 'end';
      s.until = -1;
      live.delete(s.id);
      s.final = copy(snapshot(s));
    } else {
      s.phase = 'result';
      s.until = at + RESULT_MS;
    }
  }
  function progress(at) {
    if (!live.size || !active().every(s => s.ready)) return;
    if (g.phase === 'augment') prepare(at);
    else if (g.phase === 'prepare') fight(at);
    else if (g.phase === 'combat') {
      g.round++;
      begin(at);
    }
  }
  function advance(time) {
    if (!Number.isSafeInteger(time) || time < clock) return;
    clock = time;
    // Consume elapsed deadlines in order, anchored to the original deadline.
    // A delayed poll and many short polls produce the same actions and seeds.
    while (live.size) {
      const at = g.phase === 'combat'
        ? Math.min(...active().filter(s => !s.ready).map(s => s.until)) : deadline;
      if (at > clock) break;
      if (g.phase === 'draft') {
        L.botDraft(g,g.players[currentPick()]);
        advanceDraft(at);
      } else {
        for (const s of active()) {
          if (s.ready || s.until > at) continue;
          if (s.phase === 'augment') autoAugment(s);
          else if (s.phase === 'prepare') lock(s,true);
          else if (s.phase === 'combat') finish(s,at);
          else s.ready = true;
        }
        progress(at);
      }
      revision++;
    }
  }
  function apply(s,action,arg,arg2) {
    const p = g.players[s.id];
    if (isWaiting(s)) return no('正在等待其他玩家');
    if (s.phase === 'prepare') {
      if (action === 'start') {
        lock(s,false);
        return ok('已准备');
      }
      const r = L.planning(g,p,action,arg,arg2,enemy(s));
      if (r.ok) s.edited = true;
      return r;
    }
    if (s.phase === 'augment' && action === 'reroll') return L.reroll(g,arg,p,s);
    if (action === 'pick' && (s.phase === 'augment' || s.phase === 'draft')) {
      const choices = s.phase === 'draft' ? g.choices : s.choices;
      if (!Number.isInteger(arg) || arg < 0 || arg >= choices.length) return no('请选择一个可用选项');
      if (s.phase === 'augment') {
        s.ready = true;
        return L.gainAugment(g,p,choices[arg]);
      }
      const r = L.takeDraft(g,p,arg);
      advanceDraft(clock);
      return r;
    }
    if (s.phase === 'combat' && action === 'finish') {
      finish(s,clock);
      return ok();
    }
    if (s.phase === 'result' && action === 'next') {
      s.ready = true;
      return ok();
    }
    return no('当前阶段无法执行此操作');
  }
  function act(id,action,arg,arg2,time = clock) {
    if (!Number.isSafeInteger(time) || time < clock) return no('操作已过期');
    const s = live.has(id) && seats[id];
    const round = g.round, phase = s && s.phase, waiting = s && isWaiting(s);
    advance(time);
    if (!live.has(id)) return no('此席位已结束对局');
    // A peer's result timeout does not invalidate a still-playing seat.
    if (round !== g.round || phase !== s.phase || waiting !== isWaiting(s))
      return no('对局已推进，请查看最新状态');
    const result = apply(s,action,arg,arg2);
    if (result.ok) {
      progress(clock);
      revision++;
    }
    return copy(result);
  }
  function drop(id,time = clock) {
    advance(time);
    const s = Number.isInteger(id) && seats[id];
    if (!s || s.dropped) return no('无效席位');
    s.dropped = true;
    revision++;
    if (!live.delete(id) || !live.size) return ok();
    if (s.phase === 'draft' && currentPick() === id) advanceDraft(clock);
    else if (s.phase === 'augment' && !s.ready) autoAugment(s);
    else if (s.phase === 'prepare' && !s.ready) lock(s,true);
    progress(clock);
    return ok('已由电脑接管');
  }

  function net(s) {
    if (s.phase === 'end') return {waiting:false, deadline:-1, ready:0, total:0, note:'对局结束'};
    const waiting = isWaiting(s);
    let ready = active().filter(v => v.ready).length;
    let note = '';
    let until = s.until;
    if (s.phase === 'draft') {
      ready = active().filter(v => g.draftTaken.some(c => c.player === v.id)).length;
      note = waiting ? '等待' + g.players[currentPick()].name + '选秀' : '轮到你选秀';
    } else if (s.phase === 'combat') {
      ready = active().filter(v => v.phase !== 'combat').length;
      note = '战斗回放中';
    } else if (waiting) {
      note = s.phase === 'augment' ? '已选择强化，等待其他玩家' :
        s.phase === 'result' ? '等待其他玩家查看战报' : '已准备，等待其他玩家';
      if (s.phase === 'result') until = Math.max(...active().filter(v => !v.ready).map(v => v.until));
    }
    return {waiting, deadline:until, ready, total:live.size, note};
  }

  function snapshot(s) {
    const local = id => id === s.id ? 0 : id === 0 ? s.id : id;
    const combat = s.phase === 'combat';
    const board = combat ? before : g;
    const pairs = list => list.map(m => {
      // Keep the local regular duel on the left. An echo's borrowed side
      // doesn't fight a second real duel or receive another reward.
      const reverse = !m.ghost && m.b === s.id;
      const pair = {a:local(reverse ? m.b : m.a), b:local(reverse ? m.a : m.b), ghost:m.ghost};
      if (m.winner !== undefined) Object.assign(pair, {
        winner:reverse ? flip(m.winner) : m.winner,
        damage:reverse ? m.dealt : m.damage, dealt:reverse ? m.damage : m.dealt
      });
      return pair;
    });
    const result = r => ({...r, player:0, enemy:local(r.enemy), knockedOut:r.knockedOut.map(local)});
    const players = board.players.map((_,id) => {
      const p = board.players[local(id)];
      const visible = {...p, id, recent:p.recent.map(local), human:!!seats[p.id] && !seats[p.id].dropped};
      if (id) Object.assign(visible,{shop:Array(5).fill(null), locked:false, bag:[]});
      return visible;
    });
    return {
      version:g.version, difficulty:g.difficulty, round:g.round, phase:s.phase,
      players, rank:players[0].rank, opponent:local(s.opponent), pve:g.pve, pool:board.pool,
      choices:s.phase === 'draft' ? g.choices : s.choices, rerolled:s.rerolled, seen:[],
      draftOrder:g.draftOrder.map(local), draftTaken:g.draftTaken.map(c => ({...c,player:local(c.player)})),
      pairs:pairs(board.pairs), pending:[], replay:s.replay,
      result:!combat && s.result ? result(s.result) : null,
      history:s.history.map(r => ({...result(r),pairs:pairs(r.pairs)})), net:net(s)
    };
  }
  function view(id) {
    const s = Number.isInteger(id) && seats[id];
    if (!s || s.dropped) return null;
    // No consumer can mutate the authoritative state by retaining a reference.
    if (!s.final) return copy(snapshot(s));
    // Retain the last battle and associated formations after elimination.
    // The standings can still change as the remaining seats play on.
    const last = copy(s.final);
    for (const p of last.players) {
      const seat = p.id === 0 ? id : p.id === id ? 0 : p.id;
      const {rank,hp,wins,losses} = g.players[seat];
      Object.assign(p,{rank,hp,wins,losses});
    }
    return last;
  }
  begin(clock);
  return {act, advance, drop, view, get revision() {return revision;}, get done() {return !live.size;}};
}
module.exports = {createTable};
