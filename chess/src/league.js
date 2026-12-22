/* 绝不认书 · 水浒卷
 * The eight seats share one finite library. Shops and unclaimed draft copies
 * count against that library, even while the player is in a different phase.
 * No timers, wall clock or ambient randomness enter the saved simulation.
 */
(function (G) {
  'use strict';
  const C = G.Folio;
  const { ids, heroes } = C;
  const PLAYERS = 8, BOARD = 28, BENCH = 9, SHOP = 5, GEAR = 3;
  const START_HP = 70, START_GOLD = 10, LEVEL_CAP = 9, VERSION = 1;
  const XP = [0, 0, 0, 4, 8, 12, 20, 28, 40, 0];
  const STOCK = [0, 32, 24, 18, 13, 10];
  const ODDS = [
    [100, 0, 0, 0, 0], [100, 0, 0, 0, 0], [100, 0, 0, 0, 0],
    [75, 25, 0, 0, 0], [50, 35, 15, 0, 0], [38, 35, 24, 3, 0],
    [24, 34, 31, 10, 1], [18, 25, 32, 21, 4],
    [11, 20, 30, 29, 10], [6, 14, 25, 35, 20]
  ];
  const LEAGUE_NAMES = ['easy', 'normal', 'hard'];
  const slots = n => Array(n).fill(null);
  const integer = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
  const validIndex = (i, list) => integer(i, 0, list.length - 1);
  const isSlot = i => integer(i, 0, BOARD + BENCH - 1);
  const unitAt = (p, s) => !isSlot(s) ? null : s < BOARD ? p.board[s] : p.bench[s - BOARD];
  const setUnit = (p, s, u) => { if (s < BOARD) p.board[s] = u; else p.bench[s - BOARD] = u; };
  const squad = p => p.board.concat(p.bench).filter(Boolean);
  const copies = u => u.star === 3 ? 9 : u.star === 2 ? 3 : 1;
  const poolSize = id => ids.includes(id) ? STOCK[heroes[id].cost] : 0;
  const levelXp = level => XP[level] || 0;
  const odds = level => (ODDS[level] || ODDS[0]).slice();
  const price = u => {
    if (!u || !heroes[u.id]) return 0;
    const cost = heroes[u.id].cost;
    return cost * copies(u) - (u.star > 1 && cost > 1 ? 1 : 0);
  };
  const owned = (p, id) => {
    let n = 0;
    for (const u of p.board) if (u && u.id === id) n += copies(u);
    for (const u of p.bench) if (u && u.id === id) n += copies(u);
    return n;
  };
  const isPart = id => C.parts.includes(id);
  const ok = (msg = '', fields = {}) => ({ ok: true, msg, ...fields });
  const no = msg => ({ ok: false, msg });
  const pick = (g, list) => list[(random(g) * list.length) | 0];
  const scoreBest = (list, fn) => {
    let choice, best = -Infinity;
    for (const x of list) {
      const score = fn(x);
      if (score > best) { best = score; choice = x; }
    }
    return choice;
  };
  // A complete PRNG state is just one uint32, including for seed zero.
  function random(g) {
    let t = g.rng = (g.rng + 0x6d2b79f5) >>> 0;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  function shuffle(g, list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random(g) * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  function drawWeighted(g, list, fn) {
    let n = 0;
    for (const x of list) n += fn(x);
    if (!n) return null;
    let z = random(g) * n;
    for (const x of list) if ((z -= fn(x)) < 0) return x;
    return list[list.length - 1];
  }

  // Planning and economy ---------------------------------------------------
  function incomeInfo(p) {
    const base = 5;
    const interest = Math.min(5, Math.floor(p.gold / 10));
    const streak = Math.min(3, Math.floor(Math.abs(p.streak) / 2));
    const bonus = p.augments.reduce((sum, id) => sum + (C.augments[id].income || 0), 0);
    return { base, interest, streak, bonus, total: base + interest + streak + bonus };
  }
  function addXp(p, amount) {
    p.xp += amount;
    while (p.level < LEVEL_CAP && p.xp >= XP[p.level]) p.xp -= XP[p.level++];
    if (p.level === LEVEL_CAP) p.xp = 0;
  }
  function train(p) {
    if (p.level >= LEVEL_CAP) return no('已到最高等级');
    if (p.gold < 4) return no('购买经验需要 4 金币');
    const was = p.level;
    p.gold -= 4;
    addXp(p, 4);
    return ok(was < p.level ? '升至 ' + p.level + ' 级，可多上阵一位' : '经验 +4', { leveled: was < p.level });
  }
  function release(g, p) {
    for (const id of p.shop) if (id) g.pool[id]++;
    p.shop.fill(null);
  }
  const tierIds = ODDS[0].map((_, i) => ids.filter(id => heroes[id].cost === i + 1));
  const tierNumbers = [0, 1, 2, 3, 4];
  // Roll cost first, then sample proportionally to remaining copies.
  // Empty bags move their probability to the other available cost bands.
  function drawCard(g, weights, blocked) {
    const eligible = id => blocked.has(id) ? 0 : g.pool[id];
    let tier = drawWeighted(g, tierNumbers, t => weights[t] && tierIds[t].some(eligible) ? weights[t] : 0);
    if (tier == null) tier = tierNumbers.find(t => tierIds[t].some(eligible));
    if (tier == null) return null;
    const id = drawWeighted(g, tierIds[tier], eligible);
    if (id) g.pool[id]--;
    return id;
  }
  function refresh(g, p, free = false) {
    if (free && p.locked) { p.locked = false; return ok(); }
    if (!free && p.gold < 2) return no('刷新需要 2 金币');
    if (!free) p.gold -= 2;
    p.locked = false;
    release(g, p);
    const blocked = new Set(squad(p).filter(u => u.star === 3).map(u => u.id));
    for (let i = 0; i < SHOP; i++) p.shop[i] = drawCard(g, ODDS[p.level], blocked);
    return ok();
  }
  function makeUnit(g, id, star = 1) {
    return { uid: 'u' + (++g.serial), id, star, items: [] };
  }
  function canFit(p, id) {
    if (!poolSize(id) || owned(p, id) >= 9) return false;
    if (p.bench.includes(null)) return true;
    let ones = 0;
    for (const u of p.board) if (u && u.id === id && u.star === 1) ones++;
    for (const u of p.bench) if (u && u.id === id && u.star === 1) ones++;
    return ones >= 2;
  }
  // A transient 10th bench slot lets a purchase or draft complete a pair on a
  // full bench. Preserve a deployed piece's tile/uid. Stray components are
  // returned to the bag instead of silently crafting an unwanted item.
  function recruit(g, p, id) {
    const empty = p.bench.indexOf(null);
    const incoming = makeUnit(g, id);
    if (empty < 0) p.bench.push(incoming);
    else p.bench[empty] = incoming;
    let merged = null;
    for (let star = 1; star <= 2; star++) {
      const found = [];
      for (let s = 0; s < BOARD + p.bench.length; s++) {
        const u = s < BOARD ? p.board[s] : p.bench[s - BOARD];
        if (u && u.id === id && u.star === star) found.push({ u, s });
      }
      if (found.length < 3) break;
      found.sort((a, b) => Number(a.s >= BOARD) - Number(b.s >= BOARD)
        || b.u.items.length - a.u.items.length || a.s - b.s);
      const keeper = found[0].u;
      keeper.star++;
      const extra = [];
      for (const { u, s } of found.slice(1, 3)) {
        extra.push(...u.items);
        setUnit(p, s, null);
      }
      extra.sort((a, b) => Number(isPart(a)) - Number(isPart(b)));
      for (const item of extra) {
        if (keeper.items.length >= GEAR || isPart(item) && keeper.items.some(isPart)) p.bag.push(item);
        else keeper.items.push(item);
      }
      merged = keeper;
    }
    p.bench.length = BENCH;
    if (merged && merged.star === 3) {
      for (let i = 0; i < SHOP; i++) if (p.shop[i] === id) {
        p.shop[i] = null;
        g.pool[id]++;
      }
    }
    return merged;
  }
  function buy(g, p, index) {
    const id = validIndex(index, p.shop) && p.shop[index];
    if (!id) return no('该位置已售罄');
    const hero = heroes[id];
    if (p.gold < hero.cost) return no('招募' + hero.name + '需要 ' + hero.cost + ' 金币');
    if (!canFit(p, id)) return no('备战席已满，先上阵或出售一位');
    p.shop[index] = null;
    p.gold -= hero.cost;
    const merged = recruit(g, p, id);
    return ok(merged ? hero.name + '升至 ' + merged.star + ' 星' : '已招募' + hero.name, { merged, id });
  }
  function sell(g, p, slot) {
    const u = unitAt(p, slot);
    if (!u) return no('请先选择要出售的棋子');
    if (squad(p).length === 1) return no('至少保留一位棋子，请先招募新伙伴再出售');
    const gold = price(u);
    p.gold += gold;
    p.bag.push(...u.items);
    setUnit(p, slot, null);
    g.pool[u.id] += copies(u);
    return ok('出售' + heroes[u.id].name + '  +' + gold + ' 金币', { gold, returned: u.items.slice() });
  }
  function move(p, from, to) {
    const u = unitAt(p, from);
    if (!u || !isSlot(to)) return no('请选择己方棋格或备战席');
    if (from === to) return ok();
    const there = unitAt(p, to);
    if (!there && from >= BOARD && to < BOARD && p.board.filter(Boolean).length >= p.level)
      return no('上阵人数已满，拖到另一位棋子上可换位');
    setUnit(p, from, there);
    setUnit(p, to, u);
    return ok();
  }
  function checkEquip(p, bagIndex, slot) {
    if (!validIndex(bagIndex, p.bag)) return no('请先选择背包中的装备');
    const u = unitAt(p, slot);
    if (!u) return no('请把装备交给己方棋子');
    const item = p.bag[bagIndex];
    const match = isPart(item) ? u.items.findIndex(isPart) : -1;
    if (match >= 0) {
      const final = C.combine(item, u.items[match]);
      if (!final) return no('这两件装备不能合成');
      return ok('合成' + C.items[final].name, { item: final, combined: true, index: match });
    }
    if (u.items.length >= GEAR) return no('装备栏已满，可用散件合成已穿戴的散件');
    return ok('装备' + C.items[item].name, { item, combined: false, index: u.items.length });
  }
  function equipPreview(p, bagIndex, slot) {
    const result = checkEquip(p, bagIndex, slot);
    return result.ok ? result : { ...result, item: null, combined: false };
  }
  function equip(p, bagIndex, slot) {
    const preview = equipPreview(p, bagIndex, slot);
    if (!preview.ok) return preview;
    unitAt(p, slot).items[preview.index] = preview.item;
    p.bag.splice(bagIndex, 1);
    return preview;
  }
  function combineBag(p, a, b) {
    if (!validIndex(a, p.bag) || !validIndex(b, p.bag) || a === b) return no('需要两件不同位置的散件');
    const item = C.combine(p.bag[a], p.bag[b]);
    if (!item) return no('只能合成两件散件');
    const index = Math.min(a, b);
    p.bag[index] = item;
    p.bag.splice(Math.max(a, b), 1);
    return ok('合成' + C.items[item].name, { item, index, combined: true });
  }

  // Chapters and match-ups ------------------------------------------------
  // These are echo copies. Fighting or defeating them never touches a shop.
  // [row-major position from the front, identity, star, power, boss]
  const RIFTS = {
    1: ['十字坡夜袭', 'forge', [
      [8, 'forge', 1, .83], [12, 'tusk', 1, .74], [17, 'halo', 1, .68]
    ]],
    6: ['风雪山神庙', 'wolf', [
      [3, 'wolf', 2, .94, true], [1, 'tusk', 1, .96], [5, 'tusk', 1, .96],
      [22, 'frost', 1, 1], [26, 'rime', 1, .95]
    ]],
    11: ['水寨夺舟', 'lion', [
      [3, 'lion', 2, 1.35, true], [1, 'knight', 2, 1], [5, 'knight', 2, .95],
      [16, 'solar', 2, .97], [26, 'halo', 2, .92], [21, 'arrow', 2, .97]
    ]],
    16: ['寂蚀攻梁山', 'ash', [
      [2, 'warden', 2, 1.1], [4, 'wolf', 2, 1.1], [6, 'tusk', 2, 1],
      [7, 'forge', 2, 1.05], [16, 'ember', 2, 1.12], [25, 'falcon', 2, 1.06],
      [21, 'ash', 2, 1.36, true], [27, 'lyra', 2, 1]
    ]]
  };
  const AUGMENT_ROUNDS = [2, 7, 12], DRAFT_ROUNDS = [4, 9, 14, 19];
  function roundInfo(round) {
    const stage = Math.ceil(round / 5);
    const step = (round - 1) % 5 + 1;
    const type = RIFTS[round] ? 'pve' : AUGMENT_ROUNDS.includes(round) ? 'augment'
      : DRAFT_ROUNDS.includes(round) ? 'draft' : 'pvp';
    const name = type === 'pve' ? RIFTS[round][0] : type === 'augment' ? '强化抉择'
      : type === 'draft' ? '聚义选将' : round >= 22 ? '终局决胜' : '擂台会武';
    return { type, name, label: stage + '-' + step, stage, step };
  }
  function makePlayer(id, name, avatar) {
    return {
      id, name, avatar, gold: START_GOLD, level: 3, xp: 0, hp: START_HP,
      board: slots(BOARD), bench: slots(BENCH), shop: slots(SHOP), locked: false,
      bag: [], augments: [], rank: null, streak: 0, wins: 0, losses: 0,
      recent: [], ghosts: 0, lastDamage: 0
    };
  }
  function makeRift(g) {
    const [name, avatar, foes] = RIFTS[g.round];
    const p = makePlayer('pve', name, avatar);
    p.level = foes.length;
    p.gold = 0;
    for (const [slot, id, star, power, boss] of foes) {
      p.board[slot] = { ...makeUnit(g, id, star), power, boss: !!boss };
    }
    return p;
  }
  const alive = g => g.players.filter(p => p.hp > 0);
  const foe = g => g.opponent === 'pve' ? g.pve : g.players[g.opponent];
  function pairCost(g, a, b) {
    const penalty = (x, y) => [3000, 300, 30, 3][g.players[x].recent.indexOf(y)] || 0;
    return penalty(a, b) + penalty(b, a);
  }
  // Eight seats have only 105 perfect matchings. Find the one with the
  // fewest recent repeats. Odd lobbies rotate the one-sided "echo" duty.
  function matchmake(g, multiplayer) {
    const seats = shuffle(g, alive(g).map(p => p.id));
    if (g.pve) {
      g.opponent = 'pve';
      g.pairs = seats.map(a => ({ a, b: 'pve', ghost: false }));
      return;
    }
    const odd = seats.length % 2
      ? scoreBest(multiplayer ? seats : seats.filter(id => id !== 0), id => -g.players[id].ghosts) : null;
    if (odd !== null) seats.splice(seats.indexOf(odd), 1);
    let best = Infinity, match = [];
    const path = [];
    const search = (free, cost) => {
      if (cost >= best) return;
      if (!free.length) { best = cost; match = path.slice(); return; }
      const a = free[0];
      for (let i = 1; i < free.length; i++) {
        const b = free[i];
        path.push({ a: Math.min(a, b), b: Math.max(a, b), ghost: false });
        search(free.slice(1, i).concat(free.slice(i + 1)), cost + pairCost(g, a, b));
        path.pop();
      }
    };
    search(seats, 0);
    if (odd !== null) {
      const b = scoreBest(seats, id => -pairCost(g, id, odd));
      match.push({ a: odd, b, ghost: true });
      g.players[odd].ghosts++;
    }
    g.pairs = match;
    g.opponent = match.find(pair => pair.a === 0)?.b ?? null;
  }

  // Shared selection ------------------------------------------------------
  const economic = a => !!(a.gold || a.xp || a.income || a.components);
  function augmentPool(g, p, excluded, others) {
    const hasEconomy = others.some(id => economic(C.augments[id]));
    return Object.keys(C.augments).filter(id => {
      const a = C.augments[id];
      return !p.augments.includes(id) && !excluded.includes(id)
        && !(a.xp && p.level === LEVEL_CAP) && !(a.income && g.round > 7)
        && !(hasEconomy && economic(a));
    });
  }
  function drawAugments(g, p) {
    const choices = [];
    for (let i = 0; i < 3; i++) choices.push(pick(g, augmentPool(g, p, choices, choices)));
    return choices;
  }
  function gainAugment(g, p, id) {
    const a = C.augments[id];
    p.augments.push(id);
    if (a.gold) p.gold += a.gold;
    if (a.xp) addXp(p, a.xp);
    if (a.components) p.bag.push(...shuffle(g, C.parts.slice()).slice(0, a.components));
    return ok('已获得' + a.name, { augment: id });
  }
  function reroll(g, index, p = g.players[0], offer = g) {
    if (g.phase !== 'augment' || !validIndex(index, offer.choices)) return no('请选择一项强化');
    if (offer.rerolled[index]) return no('这一项已换过');
    const pool = augmentPool(g, p, offer.seen, offer.choices.filter((_, i) => i !== index));
    if (!pool.length) return no('没有其他可选强化');
    const id = offer.choices[index] = pick(g, pool);
    offer.rerolled[index] = true;
    offer.seen.push(id);
    return ok('新的强化 · ' + C.augments[id].name);
  }
  function takeDraft(g, p, index) {
    const card = g.choices.splice(index, 1)[0];
    const { id, item } = card;
    const hero = heroes[id];
    p.bag.push(item);
    g.draftTaken.push({ player: p.id, id, item });
    if (!canFit(p, id) || squad(p).some(u => u.id === id && u.star === 3)) {
      g.pool[id]++;
      p.gold += hero.cost;
      return ok(hero.name + '折为 ' + hero.cost + ' 金币，获得' + C.items[item].name,
        { id, item, gold: hero.cost, merged: null });
    }
    const merged = recruit(g, p, id);
    return ok(hero.name + (merged ? '升至 ' + merged.star + ' 星' : '入队') + '，获得' + C.items[item].name,
      { id, item, merged });
  }
  function dealDraft(g, band = DRAFT_ROUNDS.indexOf(g.round)) {
    const order = shuffle(g, alive(g)).sort((a, b) => a.hp - b.hp);
    g.draftOrder = order.map(p => p.id);
    g.draftTaken = [];
    const weights = [[20, 50, 30, 0, 0], [0, 20, 50, 30, 0],
      [0, 0, 25, 50, 25], [0, 0, 15, 40, 45]][band];
    const dealt = new Set();
    const shuffledParts = shuffle(g, C.parts.slice()).concat(shuffle(g, C.parts.slice()));
    for (let i = 0; i < 9; i++) {
      const id = drawCard(g, weights, dealt);
      if (!id) break;
      dealt.add(id);
      const item = band < 2 ? shuffledParts[i] : C.combine(shuffledParts[i], pick(g, C.parts));
      g.choices.push({ id, item });
    }
    g.phase = 'draft';
    return order;
  }
  function startDraft(g) {
    for (const p of dealDraft(g)) {
      if (!p.id) break;
      botDraft(g, p);
    }
  }
  function choose(g, index) {
    if (!validIndex(index, g.choices)) return no('请选择一个可用选项');
    const p = g.players[0];
    let answer;
    if (g.phase === 'augment') {
      answer = gainAugment(g, p, g.choices[index]);
    } else if (g.phase === 'draft') {
      answer = takeDraft(g, p, index);
      for (const id of g.draftOrder.slice(g.draftOrder.indexOf(0) + 1)) botDraft(g, g.players[id]);
      for (const card of g.choices) g.pool[card.id]++;
    } else return no('当前没有可选的奖励');
    g.choices = [];
    g.rerolled = [];
    g.seen = [];
    prepare(g);
    return answer;
  }

  // Squad construction ----------------------------------------------------
  const FRONT = new Set(['guard', 'duelist']);
  const front = u => FRONT.has(heroes[u.id].role);
  const linePower = u => (1 + .17 * (heroes[u.id].cost - 1)) * [0, 1, 1.68, 2.88][u.star]
    * (1 + u.items.reduce((s, id) => s + (isPart(id) ? .09 : .2), 0));
  const NOVICE = 0, VETERAN = 2;
  const skill = g => LEAGUE_NAMES.indexOf(g.difficulty);
  // Distinct linked units improve the whole team. A strong individual can
  // still replace an underpowered link. The quick-fill action uses this same
  // valuation, but never displaces anything the human has positioned.
  function squadValue(units, p, depth) {
    const seen = new Set(), counts = {};
    let value = 0, tanks = 0, carries = 0;
    for (const u of units) {
      const h = heroes[u.id];
      value += linePower(u) + (depth === VETERAN && u.star >= 2 ? .4 : 0);
      if (front(u)) tanks++;
      if (h.role !== 'healer' && h.role !== 'guard') carries++;
      if (seen.has(u.id)) { value -= depth === VETERAN ? .84 : .28; continue; }
      seen.add(u.id);
      for (const k of h.traits) counts[k] = (counts[k] || 0) + 1;
      if (p.focus && h.traits.some(k => p.focus.includes(k))) value += depth === NOVICE ? .24 : .08;
      if (depth === VETERAN && p.id && SYLLABI[p.id].includes(u.id)) value += .46;
    }
    const n = units.length;
    if (!tanks) value -= .7 * n;
    if (!carries) value -= .55 * n;
    value -= Math.max(0, Math.floor(n * .43) - tanks) * .56;
    value -= Math.max(0, tanks - Math.ceil(n * .65)) * .28;
    const chord = p.augments.includes('chorus');
    for (const k in counts) {
      if (counts[k] < 2) continue;
      const amount = [0, 0, .075, .145, .26][counts[k]] + (chord ? .025 : 0)
        + (depth === VETERAN && ['grove', 'snow', 'luna', 'ranger'].includes(k) ? .04 : 0);
      value += amount * n * (depth === NOVICE ? .55 : 1);
    }
    return value;
  }
  function chooseTeam(p, fixed, pool, depth) {
    const team = fixed.slice(), reserve = pool.slice();
    while (reserve.length && team.length < p.level) {
      const unit = scoreBest(reserve, u => squadValue(team.concat(u), p, depth));
      team.push(unit);
      reserve.splice(reserve.indexOf(unit), 1);
    }
    // Greedy insertion can miss links. Search improving exchanges, keeping
    // locked tiles untouched and never optimizing by selling an owned unit.
    const passes = depth === VETERAN ? 4 : depth;
    for (let pass = 0; pass < passes && reserve.length; pass++) {
      let best = squadValue(team, p, depth) + 1e-6, a = -1, b = -1;
      for (let i = fixed.length; i < team.length; i++) {
        const old = team[i];
        for (let j = 0; j < reserve.length; j++) {
          team[i] = reserve[j];
          const value = squadValue(team, p, depth);
          if (value > best) { a = i; b = j; best = value; }
        }
        team[i] = old;
      }
      if (a < 0) break;
      [team[a], reserve[b]] = [reserve[b], team[a]];
    }
    return { team, reserve };
  }
  const boardIndices = Array.from({ length: BOARD }, (_, i) => i);
  const column = s => s % 7;
  const row = s => Math.floor(s / 7);
  function scout(board) {
    let weight = 0, axis = 0;
    const jump = [];
    for (let i = 0; i < board.length; i++) if (board[i]) {
      const u = board[i], role = heroes[u.id].role;
      const mass = linePower(u) * (front(u) || role === 'healer' ? .4 : 1);
      weight += mass;
      axis += (6 - column(i)) * mass;
      if (role === 'rogue') jump.push(6 - column(i));
    }
    return { axis: weight ? axis / weight : 3, jump };
  }
  function bestTile(p, u, intel, depth, drift = 0) {
    const role = heroes[u.id].role;
    const melee = front(u), leap = role === 'rogue';
    const center = p.augments.includes('center'), margin = p.augments.includes('margin');
    const solo = p.augments.includes('solo'), back = p.augments.includes('back');
    const danger = intel && depth > NOVICE ? intel.jump : [];
    const axis = intel && depth > NOVICE ? intel.axis : 3;
    const goal = melee || leap ? axis : 3 + drift;
    const occupied = boardIndices.filter(s => p.board[s]);
    return scoreBest(boardIndices, s => {
      if (p.board[s]) return -Infinity;
      const x = column(s), y = row(s);
      let value = -Math.abs(y - (melee ? 0 : 3)) * (leap ? .26 : .86)
        - Math.abs(goal - x) * (leap ? .48 : .17);
      if (leap && y < 2) value -= .45;
      if (melee && y > 1) value -= 1.6;
      if (role === 'guard' && y === 0) value += .68;
      if (role === 'healer' && y === 2) value += .45;
      if (back && y >= 2) value += .7;
      if (margin && (x === 0 || x === 6)) value += 1.65;
      if (center && x >= 2 && x <= 4) value += 1.45;
      for (const col of danger) {
        if (!melee && !leap && Math.abs(x - col) <= 1)
          value += role === 'healer' ? .52 : -1.2;
      }
      for (const pos of occupied) {
        const dist = C.distance(s, pos);
        if (dist === 1) value -= solo ? 5 : .58;
        if (dist === 2) value += .08;
        if (!melee && !leap && front(p.board[pos]) && Math.abs(x - column(pos)) <= 1) value += .27;
      }
      return value;
    });
  }
  const orderLine = (a, b) => Number(front(b)) - Number(front(a)) || linePower(b) - linePower(a);
  function deploy(g, p, enemy = foe(g)) {
    const fixed = p.board.filter(Boolean);
    if (fixed.length >= p.level) return no('上阵人数已满');
    if (!p.bench.some(Boolean)) return no('备战席暂无棋子');
    const { team } = chooseTeam(p, fixed, p.bench.filter(Boolean), VETERAN);
    const fill = team.slice(fixed.length).sort(orderLine);
    const intel = scout(enemy.board);
    for (const u of fill) {
      const pos = bestTile(p, u, intel, VETERAN);
      p.board[pos] = u;
      p.bench[p.bench.indexOf(u)] = null;
    }
    return ok('已补位 ' + fill.length + ' 人', { deployed: fill.length });
  }

  // Rivals ----------------------------------------------------------------
  // All rivals draw, buy, combine, sell, pay and level through the same rules
  // as the player. They differ in timing, contested lines and how thoroughly
  // they search possible squads. Difficulty never multiplies combat stats.
  const RIVALS = [
    ['二龙山酒客','sage',   'roll',  ['grove', 'ranger'], ['oak', 'arrow', 'halo']],
    ['忠义堂掌旗','knight', 'tempo', ['sun', 'guard'],    ['forge', 'halo', 'knight']],
    ['清风寨弓手','rime',   'save',  ['snow', 'duelist'], ['tusk', 'frost', 'arrow']],
    ['雷火营炮手','ember',  'tempo', ['flame', 'mage'],   ['forge', 'frost', 'ember']],
    ['大名府浪子','moon',   'roll',  ['luna', 'rogue'],   ['veil', 'forge', 'moon']],
    ['登州店掌柜','fang',   'save',  ['fold', 'healer'],  ['oak', 'halo', 'sage']],
    ['石碣村渔郎','warden', 'flex',  ['guard', 'mage'],   ['oak', 'frost', 'veil']]
  ];
  // Preferred endgame links, not scripted lineups. Pairs and immediate
  // upgrades still take priority over chasing a missing piece indefinitely.
  const SYLLABI = [
    [],
    ['oak','arrow','sage','thorn','moon','rime','falcon','warden','lyra'],
    ['knight','halo','lion','solar','wolf','tusk','rime','frost','shen'],
    ['tusk','frost','wolf','rime','arrow','oak','warden','moon','falcon'],
    ['ember','forge','ash','falcon','frost','solar','shen','wolf','rime'],
    ['moon','warden','veil','lyra','ash','thorn','swift','falcon','lion'],
    ['oak','sage','arrow','thorn','fang','page','shen','swift','wolf'],
    ['oak','tusk','warden','lion','rime','moon','arrow','falcon','wolf']
  ];
  function botAugment(g, p) {
    const choices = drawAugments(g, p);
    const rated = id => {
      const a = C.augments[id];
      const weight = {
        front: .72, back: .78, solo: .89, center: .85, margin: .61, chorus: g.round > 5 ? .82 : .61,
        blank: .67, leech: .88, inkwell: .82, rush: .75, proof: .8, cipher: .78, finish: .71,
        oracle: .75, memory: p.level >= 6 ? .84 : .63, last: .72, fury: .75, bookmark: .86
      };
      if (skill(g) === VETERAN && ['solo','bookmark','back','cache','fury'].includes(id)) return 1;
      if (a.income) return g.round <= 2 ? 1 : .68;
      if (a.gold || a.xp) return (g.round < 10 || p.level < 7) && p.plan === 'tempo' ? .95 : .6;
      if (a.components) return .83;
      return weight[id] || .7;
    };
    const noise = [.96, .38, .21][skill(g)];
    if (skill(g) === VETERAN) {
      const seen = choices.slice();
      for (let i = 0; i < choices.length; i++) if (rated(choices[i]) < .87) {
        const other = choices.filter((_, j) => j !== i);
        choices[i] = pick(g, augmentPool(g, p, seen, other));
        seen.push(choices[i]);
      }
    }
    const chosen = scoreBest(choices, id => rated(id) + random(g) * noise);
    gainAugment(g, p, chosen);
  }
  function botDraft(g, p) {
    const units = squad(p);
    const chosen = scoreBest(g.choices, card => {
      const h = heroes[card.id], n = owned(p, card.id);
      const match = h.traits.filter(k => p.focus.includes(k)).length;
      const fit = units.reduce((v, u) => Math.max(v, C.fitItem(card.item, u.id)), 0);
      return h.cost + (n % 3 === 2 ? 5 : n === 1 ? 2 : 0) + match * 1.1
        + fit * 2 + random(g) * [5, 2.1, .9][skill(g)];
    });
    takeDraft(g, p, g.choices.indexOf(chosen));
  }
  function botGear(g, p) {
    const depth = skill(g);
    const units = p.board.filter(Boolean);
    const blank = p.augments.includes('blank');
    let budget = depth === NOVICE ? 1 : 8;
    while (budget-- && p.bag.length && units.length) {
      let choice = null, best = -Infinity;
      const evaluate = (i, j, item) => {
        for (const u of units) {
          const partial = u.items.find(isPart);
          const final = partial && isPart(item) ? C.combine(item, partial) : item;
          if (u.items.length === GEAR && final === item) continue;
          let value = C.fitItem(final, u.id) * 2.5 + linePower(u) * .48;
          if (isPart(final)) value -= 1.4;
          if (u.items.includes(final)) value -= .55;
          if (blank && u.items.length) value += .62;
          value += random(g) * [1.9, .53, .14][depth];
          if (value > best) { best = value; choice = { i, j, u }; }
        }
      };
      for (let i = 0; i < p.bag.length; i++) {
        const id = p.bag[i];
        evaluate(i, null, id);
        if (isPart(id)) for (let j = i + 1; j < p.bag.length; j++) {
          const combined = C.combine(id, p.bag[j]);
          if (combined) evaluate(i, j, combined);
        }
      }
      if (!choice) break;
      const { i, j, u } = choice;
      if (j != null) combineBag(p, i, j);
      equip(p, i, p.board.indexOf(u));
    }
  }

  function arrange(p, intel, depth) {
    const { team, reserve } = chooseTeam(p, [], squad(p), depth);
    p.board.fill(null);
    p.bench.fill(null);
    const drift = (p.id % 3 - 1) * 1.5;
    for (const u of team.sort(orderLine)) p.board[bestTile(p, u, intel, depth, drift)] = u;
    reserve.forEach((u, i) => { p.bench[i] = u; });
  }
  // Value the next copy differently for a pair, a completed upgrade and a
  // long chase. Avoid tying up the entire bench in contested triples.
  function demand(g, p, id, field, depth) {
    const h = heroes[id], n = owned(p, id);
    const active = field.some(u => u.id === id);
    const affinity = h.traits.filter(k => p.focus.includes(k)).length
      + (depth === VETERAN && SYLLABI[p.id].includes(id) ? 2 : 0);
    const links = h.traits.filter(k => field.some(u => u.id !== id && heroes[u.id].traits.includes(k))).length;
    // A copy in this shop is already reserved. Check guaranteed upgrades
    // before estimating whether more copies can be drawn from the pool.
    if (n % 3 === 2) return n === 8 ? 16 : active ? 11 : 8;
    if (n >= 3 && (!active || g.pool[id] < 8 - n || (p.plan !== 'roll' && n === 3 && g.round > 9)))
      return -1;
    if (n) return (active ? 5.4 : 3.35) + affinity + (n % 3 ? 1 : -2.5)
      + (depth === VETERAN && n === 1 && links === 2 ? 1.65 : 0);
    const needTank = field.filter(front).length < Math.max(1, Math.floor(p.level * .4));
    const missing = field.length < p.level;
    return (missing ? 4 : 0) + affinity * 1.15 + links * (depth ? 1 : .45)
      + (needTank && FRONT.has(h.role) ? 1.5 : 0) + h.cost * .62;
  }
  function botShop(g, p, intel) {
    const d = skill(g), pace = p.plan === 'tempo', chase = p.plan === 'roll';
    const urgent = p.hp <= [10, 18, 24][d] || g.round >= 18;
    const reserve = urgent ? 0 : Math.min([18, 36, 48][d],
      Math.max(0, (g.round - (pace ? 4 : 2)) * (p.plan === 'save' ? 6 : 4)));
    const target = Math.min(d === VETERAN && !pace && g.round < 17 ? 8 : LEVEL_CAP, 3 + Math.floor(
      (g.round + (pace ? 2 : chase ? -1 : 0) + (d === VETERAN && !chase ? 2 : 0)) / [3.6, 3, 2.6][d]));
    const canTrain = () => p.level < target &&
      p.gold - 4 >= (urgent ? 3 : Math.floor(reserve * .6) + 2);
    while (canTrain() && p.gold >= 4 * Math.ceil((levelXp(p.level) - p.xp) / 4) + 2) train(p);

    // Free up weak speculative singles that never made the starting team.
    arrange(p, intel, d);
    const trim = limit => {
      const field = p.board.filter(Boolean);
      const bench = p.bench.filter(Boolean);
      const completesPair = id => owned(p, id) % 3 === 2;
      // The normal buy loop can free space by merging even at capacity.
      if (bench.length === BENCH && p.shop.some(id => id && p.gold >= heroes[id].cost && completesPair(id))) return;
      while (bench.length > limit) {
        const discard = scoreBest(bench, u => -linePower(u) - .3 * demand(g, p, u.id, field, d)
          - (field.some(v => v.id === u.id) ? 2 : 0));
        // Leave a pair intact for purchase or shop lock even when broke.
        if (p.shop.includes(discard.id) && completesPair(discard.id)) break;
        sell(g, p, BOARD + p.bench.indexOf(discard));
        bench.splice(bench.indexOf(discard), 1);
      }
    };
    trim(urgent ? 3 : 5);
    const rounds = urgent ? [2, 6, 10][d] : (chase ? 1 : 0) + [0, 1, 3][d];
    for (let roll = 0; roll <= rounds; roll++) {
      if (roll && (p.gold < (d === VETERAN && p.level >= 8 ? reserve / 2 : reserve) + 5 || (!urgent && !chase && g.round < 5)
        || (d === VETERAN && !chase && p.level < target && !urgent))) break;
      if (roll) refresh(g, p);
      while (true) {
        const field = p.board.filter(Boolean);
        let best = -Infinity, index = -1;
        for (let i = 0; i < SHOP; i++) {
          const id = p.shop[i];
          if (!id || !canFit(p, id) || heroes[id].cost > p.gold) continue;
          const rating = demand(g, p, id, field, d);
          const fill = field.length < p.level;
          const threshold = fill ? 0 : 3.65 + Math.max(0, g.round - 6) * .105;
          const floor = fill || rating >= 8 ? 0 : rating >= 6 ? reserve * .65 : reserve;
          if (p.gold - heroes[id].cost < floor) continue;
          const score = rating + (random(g) - .5) * [3, 1.2, .4][d];
          if (score > best && score >= threshold) { best = score; index = i; }
        }
        if (index < 0 || !buy(g, p, index).ok) break;
        if (field.length < p.level) arrange(p, intel, d);
      }
      if (roll < rounds && !p.bench.includes(null)) {
        arrange(p, intel, d);
        trim(6);
      }
    }
    while (canTrain()) train(p);
    arrange(p, intel, d);
    const field = p.board.filter(Boolean);
    p.locked = p.shop.some(id => id && demand(g, p, id, field, d) >= 8);
    botGear(g, p);
  }

  function prepare(g, isBot = p => p.id) {
    // Scout the same snapshot for every seat, independent of shopping order.
    const intel = [];
    for (const { a, b, ghost } of g.pairs) {
      intel[a] = scout((b === 'pve' ? g.pve : g.players[b]).board);
      if (!ghost && b !== 'pve') intel[b] = scout(g.players[a].board);
    }
    for (const p of shuffle(g, alive(g).filter(isBot))) botShop(g, p, intel[p.id]);
    g.phase = 'prepare';
  }
  function dealRound(g, humans) {
    g.replay = g.result = null;
    g.draftTaken = [];
    g.draftOrder = [];
    g.pve = RIFTS[g.round] ? makeRift(g) : null;
    matchmake(g, !!humans);
    // Return all unlocked offers before dealing. No first seat advantage in
    // accessing copies which would otherwise still be in an expired shop.
    const seats = shuffle(g, alive(g));
    for (const p of seats) if (!p.locked) release(g, p);
    for (const p of seats) {
      if (g.round === 1 && (humans ? humans.has(p.id) : !p.id)) {
        p.shop = ['oak', 'oak', 'arrow', 'sage', 'frost'];
        for (const id of p.shop) g.pool[id]--;
      } else refresh(g, p, true);
    }
    return seats;
  }
  function beginRound(g) {
    const seats = dealRound(g);
    if (AUGMENT_ROUNDS.includes(g.round)) {
      for (const p of seats) if (p.id) botAugment(g, p);
      g.phase = 'augment';
      g.choices = drawAugments(g, g.players[0]);
      g.rerolled = [false, false, false];
      g.seen = g.choices.slice();
    } else if (DRAFT_ROUNDS.includes(g.round)) startDraft(g);
    else prepare(g);
  }
  function makeLeague({ seed = 1, difficulty = 'normal' } = {}, count = 1, solo = false) {
    const g = {
      version: VERSION, seed: seed >>> 0, rng: seed >>> 0, serial: 0,
      difficulty: LEAGUE_NAMES.includes(difficulty) ? difficulty : 'normal',
      round: 1, phase: 'prepare', rank: null, history: [], pairs: [], pending: [],
      choices: [], seen: [], rerolled: [], draftTaken: [], draftOrder: [],
      opponent: 'pve', pve: null, replay: null, result: null,
      players: [makePlayer(0, '我', 'arrow')],
      pool: Object.fromEntries(ids.map(id => [id, poolSize(id)]))
    };
    for (const [name, avatar, plan, focus] of solo ? [] : RIVALS) {
      const p = makePlayer(g.players.length, name, avatar);
      g.players.push({ ...p, plan, focus: focus.slice() });
    }
    for (const p of g.players) {
      const lineup = p.id >= count ? RIVALS[p.id - 1][4] : ['oak', 'arrow', 'frost'];
      lineup.forEach((id, i) => {
        p.board[[3, 23, 25][i]] = makeUnit(g, id);
        g.pool[id]--;
      });
      p.bag = p.id >= count ? shuffle(g, C.parts.slice()).slice(0, 2) : ['ink', 'quill'];
    }
    return g;
  }
  function newGame(options) {
    const g = makeLeague(options);
    beginRound(g);
    return g;
  }

  // Battle and settlement -------------------------------------------------
  // At 22+ every real duel eliminates at least one seat. With 8 survivors
  // even the slowest possible lobby ends by round 25 (one odd echo).
  function wound(round, survivors) {
    if (RIFTS[round]) return 2 + Math.floor(round / 5) * 2;
    if (round >= 22) return START_HP;
    const base = [3, 5, 8, 12, 17][Math.floor((round - 1) / 5)];
    return base + Math.ceil(survivors * .75);
  }
  function outcome(g, p, opponent, win, draw, damage, dealt) {
    const pve = opponent === 'pve';
    const streak = pve ? p.streak : draw ? 0
      : win ? Math.max(0, p.streak) + 1 : Math.min(0, p.streak) - 1;
    const passive = incomeInfo({ ...p, streak });
    const loot = pve ? shuffle(g, C.parts.slice()).slice(0, win ? 2 : 1) : [];
    return {
      player: p.id, enemy: opponent, opponent: (pve ? g.pve : g.players[opponent]).name,
      win, draw, damage, dealt, loot, income: passive.total, xp: Math.min(2,
        XP.slice(p.level, LEVEL_CAP).reduce((a, b) => a + b, 0) - p.xp), streak
    };
  }
  function start(g) {
    if (typeof C.fight !== 'function') return no('战斗模块尚未加载');
    if (!g.players[0].board.some(Boolean)) {
      const fill = deploy(g, g.players[0]);
      if (!fill.ok) return fill;
    }
    simulate(g, pair => pair.a === 0, (_, battle) => { g.replay = battle; });
    return ok();
  }
  // One roll per match, even for a duel watched from both sides.
  function simulate(g, record, save) {
    for (const pair of g.pairs) {
      const { a, b, ghost } = pair;
      const left = g.players[a], right = b === 'pve' ? g.pve : g.players[b];
      const seed = Math.floor(random(g) * 4294967296);
      const watch = record(pair);
      const battle = C.fight(left, right, seed, watch);
      const { winner, survivors } = battle;
      const draw = winner === -1;
      const damage = winner === 0 ? 0 : wound(g.round, survivors[1]);
      const dealt = winner === 1 || ghost || b === 'pve' ? 0 : wound(g.round, survivors[0]);
      Object.assign(pair, { seed, winner, damage, dealt });
      if (watch) save(pair, battle);
      g.pending.push(outcome(g, left, b, winner === 0, draw, damage, dealt));
      if (!ghost && b !== 'pve')
        g.pending.push(outcome(g, right, a, winner === 1, draw, dealt, damage));
    }
    g.phase = 'combat';
  }
  function settle(g) {
    const before = alive(g);
    const eliminated = [];
    for (const row of g.pending) {
      const p = g.players[row.player];
      if (row.enemy !== 'pve') {
        p.recent = [row.enemy, ...p.recent.slice(0, 3)];
      }
      if (row.win) p.wins++;
      else if (!row.draw) p.losses++;
      p.streak = row.streak;
      p.gold += row.income;
      addXp(p, row.xp);
      p.bag.push(...row.loot);
      p.lastDamage = row.damage;
      p.hp -= row.damage;
      if (p.hp <= 0) eliminated.push(p);
    }
    // Simultaneous knockouts: least overkill, higher starting HP, more
    // wins, then seeded lottery. Assign unique ranks even on a mutual KO.
    shuffle(g, eliminated).sort((a, b) => a.hp - b.hp || a.lastDamage - b.lastDamage || a.wins - b.wins);
    let rank = before.length;
    for (const p of eliminated) {
      p.hp = 0;
      p.rank = rank--;
      release(g, p);
      for (const u of squad(p)) g.pool[u.id] += copies(u);
      // Keep the last formation as a read-only snapshot for the scoreboard.
    }
    if (rank === 1) alive(g)[0].rank = 1;
    return eliminated.map(p => p.id);
  }
  function finish(g) {
    const knockedOut = settle(g);
    g.rank = g.players[0].rank;
    g.result = { ...g.pending.find(row => !row.player), knockedOut };
    g.history.push({ round: g.round, ...g.result, hp: g.players[0].hp,
      pairs: g.pairs.map(pair => ({...pair})) });
    g.pending = [];
    g.phase = 'result';
    return ok();
  }
  function act(g, action, arg, arg2) {
    const p = g.players[0];
    if (action === 'pick') return choose(g, arg);
    if (action === 'reroll') return reroll(g, arg);
    if (action === 'finish' && g.phase === 'combat') return finish(g);
    if (action === 'next' && g.phase === 'result') {
      if (g.rank !== null) g.phase = 'end';
      else { g.round++; beginRound(g); }
      return ok();
    }
    if (g.phase !== 'prepare') return no('当前阶段无法执行此操作');
    if (action === 'start') return start(g);
    return planning(g, p, action, arg, arg2);
  }
  function planning(g, p, action, arg, arg2, enemy) {
    switch (action) {
      case 'buy': return buy(g, p, arg);
      case 'roll': return refresh(g, p);
      case 'lock':
        p.locked = !p.locked;
        return ok(p.locked ? '商店已锁定至下回合' : '商店已解锁');
      case 'xp': return train(p);
      case 'sell': return sell(g, p, arg);
      case 'move': return move(p, arg, arg2);
      case 'deploy': return deploy(g, p, enemy);
      case 'equip': return equip(p, arg, arg2);
      case 'combine': return combineBag(p, arg, arg2);
      default: return no('无法识别该操作');
    }
  }

  // Defensive save loading ------------------------------------------------
  const array = (v, n) => Array.isArray(v) && v.length === n;
  const bool = v => typeof v === 'boolean';
  const seat = id => integer(id, 0, PLAYERS - 1);
  const uint = n => integer(n, 0, 0xffffffff);
  const distinct = list => new Set(list).size === list.length;
  const itemId = id => typeof id === 'string' && Object.hasOwn(C.items, id);
  const augmentId = id => typeof id === 'string' && Object.hasOwn(C.augments, id);
  const itemList = (v, max) => Array.isArray(v) && v.length <= max && v.every(itemId);
  const seatList = (v, max) => Array.isArray(v) && v.length <= max && v.every(seat);

  function validRoster(g) {
    const remaining = Object.fromEntries(ids.map(id => [id, poolSize(id)]));
    const uids = new Set(), ranks = new Set();
    if (!array(g.players, PLAYERS) || !g.pool || Object.keys(g.pool).length !== ids.length) return false;
    for (let i = 0; i <= PLAYERS; i++) {
      const rift = i === PLAYERS;
      if (rift && !g.pve) break;
      const p = rift ? g.pve : g.players[i];
      if (p.id !== (rift ? 'pve' : i) || !ids.includes(p.avatar) ||
          typeof p.name !== 'string' || p.name.length > 40 ||
          !integer(p.hp, 0, START_HP) || !integer(p.level, 3, LEVEL_CAP) ||
          !integer(p.xp, 0, Math.max(0, levelXp(p.level) - 1)) ||
          !integer(p.gold, 0, 1000) || !integer(p.streak, -g.round, g.round) ||
          !integer(p.wins, 0, g.round) || !integer(p.losses, 0, g.round - p.wins) ||
          !seatList(p.recent, 4) || !integer(p.ghosts, 0, g.round) ||
          !array(p.board, BOARD) || !array(p.bench, BENCH) || !array(p.shop, SHOP) ||
          !bool(p.locked) || !squad(p).length || p.board.filter(Boolean).length > p.level ||
          !itemList(p.bag, 60) || !Array.isArray(p.augments) || p.augments.length > 3 ||
          !distinct(p.augments) || !p.augments.every(augmentId)) return false;
      if (i && !rift && (!array(p.focus, 2) || !p.focus.every(k => Object.hasOwn(C.traits, k))
        || !['save','tempo','roll','flex'].includes(p.plan) || !p.board.some(Boolean))) return false;
      if (rift) {
        // Version 1 saves made before the wider opening formation retain
        // their original three tiles, including a combat already in progress.
        const roster = RIFTS[g.round][2];
        const oldOpening = g.round === 1 && p.board[2]?.id === 'forge';
        if (p.level !== roster.length || p.bench.some(Boolean) || p.augments.length ||
          !roster.every(([s,id,star,power,boss], i) => {
            const u = p.board[oldOpening ? [2,4,18][i] : s];
            return u && u.id === id && u.star === star && u.power === power && u.boss === !!boss && !u.items.length;
          })) return false;
      }
      if (p.rank !== null) {
        if (!integer(p.rank, 1, PLAYERS) || ranks.has(p.rank) || (p.hp && p.rank !== 1)) return false;
        ranks.add(p.rank);
      } else if (!p.hp) return false;
      for (const id of p.shop) if (id !== null) {
        if (!p.hp || !ids.includes(id) || rift) return false;
        remaining[id]--;
      }
      const counts = {};
      for (const u of [...p.board, ...p.bench]) if (u !== null) {
        if (!ids.includes(u.id) || !integer(u.star, 1, 3) ||
            typeof u.uid !== 'string' || !/^u[1-9]\d*$/.test(u.uid) || Number(u.uid.slice(1)) > g.serial ||
            uids.has(u.uid) || !itemList(u.items, GEAR) || u.items.filter(isPart).length > 1) return false;
        uids.add(u.uid);
        if (rift) {
          if (!Number.isFinite(u.power) || u.power <= 0 || u.power > 3) return false;
        } else {
          if (u.power !== undefined || u.boss !== undefined) return false;
          const k = u.id + u.star;
          counts[k] = (counts[k] || 0) + 1;
          if (counts[k] > 2 || owned(p, u.id) > 9) return false;
          if (p.hp) remaining[u.id] -= copies(u);
        }
      }
    }
    const n = alive(g).length;
    for (let i = Math.max(1, n + 1); i <= PLAYERS; i++) if (!ranks.has(i)) return false;
    if ((n <= 1) !== ranks.has(1) || g.players[0].rank !== g.rank) return false;
    if (g.phase === 'draft') for (const card of g.choices) remaining[card.id]--;
    return ids.every(id => integer(g.pool[id], 0, poolSize(id)) && g.pool[id] === remaining[id]);
  }
  function validSelection(g) {
    const type = roundInfo(g.round).type;
    if (!Array.isArray(g.choices) || !Array.isArray(g.seen) || !Array.isArray(g.rerolled)
        || !seatList(g.draftOrder, PLAYERS) || !distinct(g.draftOrder)
        || !Array.isArray(g.draftTaken) || g.draftTaken.length > PLAYERS) return false;
    const offer = card => ids.includes(card.id) && itemId(card.item);
    if (type === 'draft') {
      if (!g.draftOrder.includes(0) || !g.draftTaken.every((c, i) => offer(c) && c.player === g.draftOrder[i]))
        return false;
      if (g.phase === 'draft') {
        if (g.draftOrder.indexOf(0) !== g.draftTaken.length || !g.choices.every(offer)
            || g.choices.length + g.draftTaken.length !== 9
            || !distinct(g.choices.concat(g.draftTaken).map(c => c.id))) return false;
      } else if (g.draftTaken.length !== g.draftOrder.length) return false;
    } else if (g.draftOrder.length || g.draftTaken.length || g.phase === 'draft') return false;
    if (g.phase === 'augment') {
      return type === 'augment' && array(g.choices, 3) && distinct(g.choices)
        && array(g.rerolled, 3) && g.rerolled.every(bool)
        && g.seen.length === 3 + g.rerolled.filter(Boolean).length && distinct(g.seen)
        && g.seen.every(id => augmentId(id) && !g.players[0].augments.includes(id))
        && g.choices.every(id => g.seen.includes(id));
    }
    return !g.rerolled.length && !g.seen.length && (g.phase === 'draft' || !g.choices.length);
  }
  function validReplay(g) {
    const r = g.replay;
    if (!r || !integer(r.winner, -1, 1) || !Number.isFinite(r.time) || r.time < 0 || r.time > 120
        || !array(r.survivors, 2) || !r.survivors.every(n => integer(n, 0, LEVEL_CAP))
        || !Array.isArray(r.events) || !r.events.length || r.events.length > 50000) return false;
    const sides = [g.players[0], foe(g)];
    const expected = sides.flatMap(p => p.board.filter(Boolean).map(u => u.uid));
    const seen = new Set();
    if (!array(r.fighters, expected.length)) return false;
    for (const u of r.fighters) {
      if (!integer(u.side, 0, 1) || !integer(u.cell, 0, 55) || seen.has(u.uid)) return false;
      const original = sides[u.side].board[u.side ? 27 - u.cell : u.cell - 28];
      if (!original || original.uid !== u.uid || original.id !== u.id || original.star !== u.star
          || !itemList(u.items, GEAR) || u.items.join() !== original.items.join()
          || !integer(u.maxHp, 1, 1000000) || u.hp !== u.maxHp || !integer(u.maxMana, 1, 10000)
          || !integer(u.mana, 0, u.maxMana) || !integer(u.shield, 0, 1000000)
          || !['damage','taken','heal','kills','casts','shield'].every(k =>
            integer(r.stats[u.uid][k], 0, 1e9))) return false;
      seen.add(u.uid);
    }
    const remaining = sides.map(p => p.board.filter(Boolean).length);
    const actors = new Map(r.fighters.map(u => [u.uid, {
      ...u, damage: 0, taken: 0, heal: 0, casts: 0, shieldTotal: u.shield
    }]));
    const deaths = new Set();
    const seconds = n => Number.isFinite(n) && n >= 0 && n <= 120;
    let last = 0;
    for (const e of r.events) {
      if (!Number.isFinite(e.t) || e.t < last || e.t > r.time || typeof e.type !== 'string'
          || (e.type === 'overtime' ? e.uid !== undefined : !seen.has(e.uid))
          || (e.target != null && !seen.has(e.target)) || (e.source != null && !seen.has(e.source))
          || (e.targets && (!Array.isArray(e.targets) || !e.targets.every(uid => seen.has(uid))))) return false;
      const actor = actors.get(e.uid);
      switch (e.type) {
        case 'overtime': break;
        case 'death':
          if (deaths.has(e.uid)) return false;
          deaths.add(e.uid);
          remaining[actor.side]--;
          break;
        case 'damage': case 'heal': case 'shield':
          if (!seen.has(e.source) || !integer(e.amount, 1, 1e8) || typeof e.kind !== 'string') return false;
          if (e.type === 'damage') {
            if (!integer(e.blocked, 0, e.amount) || (e.crit !== undefined && !bool(e.crit))) return false;
            actor.taken += e.amount;
            actors.get(e.source).damage += e.amount;
          } else if (e.type === 'heal') actors.get(e.source).heal += e.amount;
          else actors.get(e.source).shieldTotal += e.amount;
          break;
        case 'move':
          if (e.from !== actor.cell || !integer(e.to, 0, 55) || e.from === e.to
              || (e.jump !== undefined && !bool(e.jump))
              || !seconds(e.duration) || !e.duration) return false;
          actor.cell = e.to;
          break;
        case 'attack': case 'cast':
          if (!seen.has(e.target) || !seconds(e.duration) || !e.duration
              || !seconds(e.hit) || !seconds(e.travel) || e.hit < e.travel
              || !Array.isArray(e.targets) || e.targets[0] !== e.target || typeof e.fx !== 'string') return false;
          if (e.type === 'cast') actor.casts++;
          break;
        case 'state':
          if (!integer(e.hp, 0, actor.maxHp) || !integer(e.mana, 0, actor.maxMana)
              || !integer(e.shield, 0, 1e8) || !seconds(e.stun)) return false;
          break;
        case 'stun':
          if (!seconds(e.duration) || !seen.has(e.source)) return false;
          break;
        default: return false;
      }
      last = e.t;
    }
    for (const [uid, u] of actors) {
      const s = r.stats[uid];
      if (s.damage !== u.damage || s.taken !== u.taken || s.heal !== u.heal ||
          s.casts !== u.casts || s.shield !== u.shieldTotal) return false;
    }
    return r.survivors.every((n,i) => n === remaining[i])
      && r.winner === (remaining[0] && !remaining[1] ? 0 : remaining[1] && !remaining[0] ? 1 : -1);
  }
  function validRow(row) {
    return seat(row.player) && (row.enemy === 'pve' || seat(row.enemy)) && typeof row.opponent === 'string'
      && bool(row.win) && bool(row.draw) && !(row.win && row.draw)
      && integer(row.income, 5, 15) && integer(row.xp, 0, 2) && integer(row.streak, -25, 25)
      && itemList(row.loot, 2) && integer(row.damage, 0, START_HP) && integer(row.dealt, 0, START_HP);
  }
  function validMatches(g, done) {
    const combat = g.phase === 'combat';
    if (!Array.isArray(g.pairs) || !g.pairs.length || g.pairs.length > PLAYERS
        || !Array.isArray(g.pending) || !g.pending.every(validRow)) return false;
    const participants = alive(g).map(p => p.id);
    if (done) {
      if (!validRow(g.result) || !seatList(g.result.knockedOut, PLAYERS)) return false;
      participants.push(...g.result.knockedOut);
    } else if (g.result !== null) return false;
    if (!distinct(participants) || !array(g.pending, combat ? participants.length : 0)) return false;
    const waiting = new Set(participants);
    for (const pair of g.pairs) {
      const { a, b, ghost, winner, damage, dealt } = pair;
      if (!waiting.delete(a) || !bool(ghost) || a === b ||
          (g.pve ? b !== 'pve' || ghost : ghost ? !participants.includes(b) : !waiting.delete(b))) return false;
      if (!a && (b !== g.opponent || ghost)) return false;
      if (combat || done) {
        if (!uint(pair.seed) || !integer(winner, -1, 1) || (!a && g.replay.winner !== winner)) return false;
        const check = (id, enemy, side, taken, given) => {
          if (done && id) return true;
          const row = done ? g.result : g.pending.find(x => x.player === id);
          return row && row.player === id && row.enemy === enemy && row.win === (winner === side)
            && row.draw === (winner === -1) && row.damage === taken && row.dealt === given;
        };
        if (!check(a, b, 0, damage, dealt) || (!ghost && !g.pve && !check(b, a, 1, dealt, damage))) return false;
        if (!a && (damage !== (winner === 0 ? 0 : wound(g.round, g.replay.survivors[1]))
            || dealt !== (winner === 1 || g.pve ? 0 : wound(g.round, g.replay.survivors[0])))) return false;
      }
    }
    for (const row of g.pending) {
      const p = g.players[row.player];
      if (row.income !== incomeInfo({...p, streak: row.streak}).total ||
          row.loot.length !== (g.pve ? row.win ? 2 : 1 : 0) || !row.loot.every(isPart)) return false;
    }
    return !waiting.size && g.pairs.some(pair => !pair.a);
  }
  function validGame(g) {
    try {
      if (!g || g.version !== VERSION || !uint(g.seed) || !uint(g.rng) || !uint(g.serial)
          || !LEAGUE_NAMES.includes(g.difficulty) || !integer(g.round, 1, 25)
          || !['prepare','draft','augment','combat','result','end'].includes(g.phase)) return false;
      const done = g.phase === 'result' || g.phase === 'end';
      if ((g.rank !== null && !done) || (g.phase === 'end' && g.rank === null)
          || (RIFTS[g.round] ? !g.pve || g.opponent !== 'pve' : g.pve !== null || !integer(g.opponent, 1, 7))
          || !array(g.history, g.round - (done ? 0 : 1))
          || !g.history.every((row, i) => row.round === i + 1 && validRow(row)
            && seatList(row.knockedOut, PLAYERS) && Array.isArray(row.pairs))) return false;
      return validSelection(g) && validRoster(g) && validMatches(g, done)
        && (done || g.phase === 'combat' ? validReplay(g) : g.replay === null);
    } catch {
      return false;
    }
  }

  Object.assign(C, {
    newGame, act, validGame, foe, roundInfo, levelXp, odds, price, owned, poolSize,
    unitAt, canFit, equipPreview, incomeInfo, income: p => incomeInfo(p).total,
    levelCap: LEVEL_CAP, maxHp: START_HP
  });
  // Campaign shares the same economy, battle replay checks and shop ledger.
  C._campaignRules = {solo: options => makeLeague(options, 1, true), makePlayer,
    drawAugments, dealDraft, refresh, addXp, shuffle, random, validReplay};
  // The optional Node room owns its clock and seat state. Do not add room
  // logic, callbacks, or server-only properties to browser games or saves.
  if (typeof module !== 'undefined' && module.exports) module.exports = {
    makeLeague, dealRound, prepare, drawAugments, gainAugment, reroll, botAugment,
    dealDraft, takeDraft, botDraft, botShop, scout, planning, deploy, simulate, settle
  };
})(globalThis);
