/* 水浒卷 · 梁山夜渡。单人战役只保留一支队伍，伪身不占牌池。 */
(function (C) {
  'use strict';
  const LAST = 12, AUGMENT = [2,5,8], DRAFT = [4,7,10];
  const ok = (msg = '', fields = {}) => ({ok:true,msg,...fields});
  const no = msg => ({ok:false,msg});
  const int = (x,a,b) => Number.isSafeInteger(x) && x >= a && x <= b;
  const chapter = g => C.story.chapters[g.round - 1];
  const hero = g => g.players[0];
  const rules = () => C._campaignRules;
  const owns = (obj,k) => Object.prototype.hasOwnProperty.call(obj,k);

  // Choices stay in the transcript. Expanding their selected lines in place
  // keeps every preceding cursor stable, even for nested decisions.
  function expand(source, state, output = []) {
    for (const line of source || []) {
      if (Array.isArray(line)) output.push(line);
      else if (line.when) {
        const value = line.when === 'gender' ? state.gender : state.choices[line.when];
        if (value === line.eq) expand(line.lines,state,output);
      } else if (line.options) {
        output.push(line);
        const selected = line.options.find(o => o.value === state.choices[line.key]);
        if (selected) expand(selected.lines,state,output);
      }
    }
    return output;
  }
  function lines(g) {
    const c = g.campaign;
    if (!c.scene) return [];
    return expand(c.scene === 'ending' ? C.story.endings[c.choices.companion] : chapter(g)[c.scene],c);
  }
  function scene(g,name) {
    g.phase = 'story';
    g.campaign.scene = name;
    g.campaign.cursor = 0;
  }
  function leave(g) {
    const c = g.campaign, last = c.scene;
    c.scene = null;
    c.cursor = 0;
    if (last === 'intro') {
      if (AUGMENT.includes(g.round)) {
        g.phase = 'augment';
        g.choices = rules().drawAugments(g,hero(g));
        g.seen = g.choices.slice();
        g.rerolled = [false,false,false];
      } else if (DRAFT.includes(g.round)) {
        rules().dealDraft(g,DRAFT.indexOf(g.round));
      } else g.phase = 'prepare';
    } else if (last === 'outro') {
      if (g.round === LAST) scene(g,'ending');
      else {
        g.round++;
        c.retries = 0;
        begin(g,false);
      }
    } else {
      g.phase = 'end';
      g.rank = hero(g).rank = 1;
    }
  }
  function reward(g,id) {
    const p = hero(g);
    if (C.parts.includes(id)) {
      p.bag.push(id);
      return ok('获得' + C.items[id].name,{reward:id,item:id});
    }
    if (id === 'gold' || (id === 'xp' && p.level === C.levelCap)) {
      p.gold += 6;
      return ok('获得 6 金币',{reward:'gold',gold:6});
    }
    if (id === 'xp') {
      const xp = xpGain(p,6);
      rules().addXp(p,xp);
      return ok('经验 +' + xp,{reward:id,xp});
    }
    return ok();
  }
  function read(g,action,index) {
    const c = g.campaign, script = lines(g), current = script[c.cursor];
    if (action === 'answer') {
      if (!current?.options || owns(c.choices,current.key) || !int(index,0,current.options.length-1))
        return no('请选择当前的选项');
      const option = current.options[index];
      c.choices[current.key] = option.value;
      const response = reward(g,option.reward);
      c.cursor++;
      if (c.cursor >= lines(g).length) leave(g);
      return response;
    }
    if (action !== 'line' && action !== 'skip') return no('请先读完当前剧情');
    if (current?.options) return no('请先作出选择');
    c.cursor++;
    if (action === 'skip') while (c.cursor < script.length && !script[c.cursor].options) c.cursor++;
    if (c.cursor >= script.length) leave(g);
    return ok();
  }

  // Choreographed in roster order. Stagger the ranks to keep faces and
  // weapons legible at the default camera angle. Each third leader is a boss.
  const lanes = [
    [8,12], [8,12,17], [17,15,19], [8,10,17,12],
    [9,11,7,13], [17,8,14,12,20], [10,8,12,19,7],
    [17,8,12,14,20,24], [17,15,19,7,10,13],
    [16,19,0,6,9,11,3], [17,14,20,22,26,9,11],
    [17,21,8,10,12,23,25,27]
  ];
  const strength = [.78,.9,1.23,1.02,1.11,1.25,1.16,1.14,1.32,1.25,1.16,1.36];
  const promoted = [0,0,0,1,1,3,3,4,6,6,7,8];
  function formation(g) {
    const {foes,title} = chapter(g), r = g.round;
    const p = rules().makePlayer('pve',title,foes[0]);
    p.level = foes.length;
    p.gold = 0;
    const scale = {easy:.8,normal:1,hard:1.21}[g.difficulty];
    const relief = Math.max(.18, Math.pow(.85,g.campaign.retries));
    foes.forEach((id,i) => {
      const boss = !i && r % 3 === 0;
      const slot = lanes[r-1][i];
      const star = i < promoted[r-1] ? 2 : 1;
      const boost = !boss ? 1 : r === LAST ? 1.55 : 1.32;
      const power = +(strength[r-1]*scale*boost*relief).toFixed(4);
      p.board[slot] = {id,uid:'c'+r+'e'+i,star,items:[],power,boss};
    });
    return p;
  }
  function begin(g,retry) {
    const p = hero(g);
    g.pve = formation(g);
    g.pairs = [{a:0,b:'pve',ghost:false}];
    g.result = g.replay = null;
    if (!retry) {
      g.draftTaken = [];
      g.draftOrder = [];
    }
    if (!retry && g.round === 1) {
      p.shop = ['oak','oak','arrow','sage','frost'];
      for (const id of p.shop) g.pool[id]--;
    } else rules().refresh(g,p,true);
    if (retry) g.phase = 'prepare';
    else scene(g,'intro');
  }
  function newCampaign({seed=1,difficulty='normal',gender='male'} = {}) {
    const g = rules().solo({seed,difficulty});
    g.campaign = {gender:gender === 'female' ? 'female' : 'male',scene:null,cursor:0,choices:{},retries:0};
    begin(g,false);
    return g;
  }
  function xpGain(p,amount) {
    let remaining = -p.xp;
    for (let level = p.level; level < C.levelCap; level++) remaining += C.levelXp(level);
    return Math.min(amount,remaining);
  }
  function outcome(g,seed) {
    const p = hero(g), win = g.replay.winner === 0, draw = g.replay.winner === -1;
    const boss = g.round % 3 === 0;
    const streak = win ? Math.max(0,p.streak)+1 : 0;
    const damage = win ? 0 : Math.min(p.hp-1,boss ? 8 : 4);
    // Retries restore a minimum purchasing budget and weaken this encounter.
    // No farming repeat drops, experience or compounding interest on losses.
    const income = win ? C.income({...p,streak}) + (boss ? 5 : 2) : Math.max(0,8-p.gold);
    const xp = win ? xpGain(p,boss ? 6 : 4) : 0;
    const loot = win ? rules().shuffle({rng:seed},C.parts.slice()).slice(0,boss ? 2 : 1) : [];
    return {player:0,enemy:'pve',opponent:g.pve.name,win,draw,damage,dealt:0,
      income,xp,loot,streak,knockedOut:[]};
  }
  function start(g) {
    const p = hero(g);
    if (!p.board.some(Boolean)) {
      const r = C.act(g,'deploy');
      if (!r.ok) return r;
    }
    const seed = Math.floor(rules().random(g)*4294967296);
    g.replay = C.fight(p,g.pve,seed,true);
    const row = outcome(g,seed);
    g.pending = [row];
    Object.assign(g.pairs[0],{seed,winner:g.replay.winner,damage:row.damage,dealt:0});
    g.phase = 'combat';
    return ok();
  }
  function finish(g) {
    const p = hero(g), r = g.pending[0];
    p.gold += r.income;
    rules().addXp(p,r.xp);
    p.bag.push(...r.loot);
    p.streak = r.streak;
    p.lastDamage = r.damage;
    p.hp -= r.damage;
    if (r.win) p.wins++;
    else if (!r.draw) p.losses++;
    g.history.push({...r,round:g.round,hp:p.hp,pairs:g.pairs});
    g.pending = [];
    g.result = r;
    g.phase = 'result';
    return ok();
  }
  function campaignAct(g,action,arg,arg2) {
    if (g.phase === 'story') return read(g,action,arg);
    if (g.phase === 'prepare') {
      if (action === 'start') return start(g);
      return C.act(g,action,arg,arg2);
    }
    if (g.phase === 'augment' || g.phase === 'draft') return C.act(g,action,arg,arg2);
    if (g.phase === 'combat' && action === 'finish') return finish(g);
    if (g.phase === 'result' && action === 'next') {
      if (g.result.win) scene(g,'outro');
      else {
        g.campaign.retries++;
        g.history.pop();
        begin(g,true);
        return ok('已重整队伍，本关敌军战力降低');
      }
      return ok();
    }
    return no('当前阶段无法执行此操作');
  }

  // Validate only decisions actually reached by this cursor. A forged later
  // choice must never bypass its prompt or award a second copy of an item.
  function validPath(g) {
    const c = g.campaign, chosen = c.choices;
    if (!['male','female'].includes(c.gender) || !int(c.retries,0,1e8) ||
        !chosen || typeof chosen !== 'object' || Array.isArray(chosen) ||
        ![null,'intro','outro','ending'].includes(c.scene) ||
        (g.phase === 'story') !== (c.scene !== null) || (!c.scene && c.cursor !== 0) ||
        (c.scene === 'intro' && c.retries) ||
        ((c.scene === 'ending' || g.phase === 'end') && g.round !== LAST)) return false;
    const visited = new Set();
    function completed(script,partial) {
      const list = expand(script,c);
      const end = partial ? c.cursor : list.length;
      if (partial && !int(end,0,list.length-1)) return false;
      for (let i=0;i<end;i++) {
        const line = list[i];
        if (!line.options) continue;
        if (!owns(chosen,line.key) || !line.options.some(o => o.value === chosen[line.key])) return false;
        visited.add(line.key);
      }
      return true;
    }
    for (let i=1;i<=g.round;i++) {
      const part = C.story.chapters[i-1], current = i === g.round;
      if (!completed(part.intro,current && c.scene === 'intro')) return false;
      if (!current || c.scene === 'outro' || c.scene === 'ending' || g.phase === 'end') {
        if (!completed(part.outro,current && c.scene === 'outro')) return false;
      }
    }
    if (c.scene === 'ending' || g.phase === 'end') {
      const ending = C.story.endings[chosen.companion];
      if (!Array.isArray(ending) || !completed(ending,c.scene === 'ending')) return false;
    }
    return visited.size === Object.keys(chosen).length;
  }
  const list = (v,n) => Array.isArray(v) && v.length === n;
  const unique = v => new Set(v).size === v.length;
  const item = id => typeof id === 'string' && owns(C.items,id);
  const augment = id => typeof id === 'string' && owns(C.augments,id);
  const offer = card => C.ids.includes(card.id) && item(card.item);
  function validRoster(g) {
    const p = hero(g), c = g.campaign;
    const rank = g.phase === 'end' ? 1 : null;
    if (!list(g.players,1) || p.id !== 0 || g.rank !== rank || p.rank !== rank ||
        !C.ids.includes(p.avatar) || typeof p.name !== 'string' ||
        !int(p.hp,1,C.maxHp) || !int(p.gold,0,1e6) || !int(p.level,3,C.levelCap) ||
        !int(p.xp,0,Math.max(0,C.levelXp(p.level)-1)) || !int(p.streak,0,LAST) ||
        !int(p.losses,0,1e8) || !list(p.board,28) || !list(p.bench,9) || !list(p.shop,5) ||
        p.board.filter(Boolean).length > p.level || typeof p.locked !== 'boolean' ||
        !Array.isArray(p.bag) || p.bag.length > 100 || !p.bag.every(item) ||
        !Array.isArray(p.augments) || !unique(p.augments) || !p.augments.every(augment)) return false;
    const taken = r => r < g.round || (r === g.round && c.scene !== 'intro' &&
      !['augment','draft'].includes(g.phase));
    if (p.augments.length !== AUGMENT.filter(taken).length) return false;
    const stock = Object.fromEntries(C.ids.map(id => [id,C.poolSize(id)]));
    for (const id of p.shop) if (id !== null) {
      if (!C.ids.includes(id)) return false;
      stock[id]--;
    }
    const uids = new Set(), duplicates = {};
    for (const u of [...p.board,...p.bench]) if (u !== null) {
      if (!C.ids.includes(u.id) || !int(u.star,1,3) || typeof u.uid !== 'string' ||
          !/^u[1-9]\d*$/.test(u.uid) || +u.uid.slice(1) > g.serial || uids.has(u.uid) ||
          u.boss !== undefined || u.power !== undefined || !Array.isArray(u.items) ||
          u.items.length > 3 || !u.items.every(item) || u.items.filter(id => C.parts.includes(id)).length > 1 ||
          C.owned(p,u.id) > 9) return false;
      uids.add(u.uid);
      stock[u.id] -= 3 ** (u.star-1);
      const key = u.id + u.star;
      duplicates[key] = (duplicates[key] || 0)+1;
      if (duplicates[key] > 2) return false;
    }
    if (!uids.size || !Array.isArray(g.choices) || !Array.isArray(g.seen) ||
        !Array.isArray(g.rerolled)) return false;
    if (g.phase === 'augment') {
      if (!AUGMENT.includes(g.round) || c.retries || !list(g.choices,3) || !unique(g.choices) ||
          !list(g.rerolled,3) || !g.rerolled.every(b => typeof b === 'boolean') ||
          !list(g.seen,3+g.rerolled.filter(Boolean).length) || !unique(g.seen) ||
          !g.seen.every(id => augment(id) && !p.augments.includes(id)) ||
          !g.choices.every(id => g.seen.includes(id))) return false;
    } else if (g.seen.length || g.rerolled.length) return false;
    const drafting = DRAFT.includes(g.round) && c.scene !== 'intro';
    if (!list(g.draftOrder,drafting ? 1 : 0) || (drafting && g.draftOrder[0] !== 0) ||
        !list(g.draftTaken,drafting && taken(g.round) ? 1 : 0) ||
        !g.draftTaken.every(card => card.player === 0 && offer(card))) return false;
    if (g.phase === 'draft') {
      if (!drafting || c.retries || !list(g.choices,9) || !g.choices.every(offer) ||
          !unique(g.choices.map(card => card.id))) return false;
      for (const card of g.choices) stock[card.id]--;
    } else if (g.phase !== 'augment' && g.choices.length) return false;
    return Object.keys(g.pool).length === C.ids.length &&
      C.ids.every(id => stock[id] >= 0 && g.pool[id] === stock[id]);
  }
  function validBattle(g) {
    const p = hero(g), c = g.campaign, combat = g.phase === 'combat';
    const done = ['result','end'].includes(g.phase) || ['outro','ending'].includes(c.scene);
    const expected = formation(g), enemy = g.pve;
    if (!list(g.pairs,1) || !list(g.pending,combat ? 1 : 0) || g.opponent !== 'pve' ||
        enemy.id !== 'pve' || enemy.name !== expected.name || enemy.avatar !== expected.avatar ||
        !list(enemy.board,28) || !list(enemy.augments,0) || enemy.level !== expected.level ||
        !list(enemy.bench,9) || enemy.bench.some(Boolean) ||
        !expected.board.every((u,i) => {
          const v = enemy.board[i];
          return u ? v.uid === u.uid && v.id === u.id && v.power === u.power && v.boss === u.boss &&
            v.star === u.star && list(v.items,0) : v === null;
        })) return false;
    const pair = g.pairs[0];
    if (pair.a !== 0 || pair.b !== 'pve' || pair.ghost !== false ||
        !list(g.history,g.round - (done ? 0 : 1)) || !g.history.every((r,i) => {
          const duel = r.pairs?.[0];
          return r.round === i+1 && r.player === 0 && r.enemy === 'pve' &&
            (r.win === true || (g.phase === 'result' && i+1 === g.round && r.win === false)) &&
            r.opponent === C.story.chapters[i].title && int(r.hp,1,C.maxHp) &&
            int(r.income,0,30) && int(r.xp,0,6) && int(r.damage,0,8) && r.dealt === 0 &&
            int(r.streak,0,r.round) && typeof r.draw === 'boolean' && !(r.win && r.draw) &&
            list(r.loot,r.win ? r.round%3===0 ? 2 : 1 : 0) && r.loot.every(item) &&
            list(r.pairs,1) && list(r.knockedOut,0) && duel.a === 0 && duel.b === 'pve' &&
            int(duel.seed,0,0xffffffff) && duel.winner === (r.win ? 0 : r.draw ? -1 : 1) &&
            duel.damage === r.damage && duel.dealt === 0;
        }) ||
        p.wins !== g.history.filter(r => r.win).length) return false;
    if (!done && g.result !== null) return false;
    if (!done && !combat) return g.replay === null && pair.seed === undefined;
    if (!int(pair.seed,0,0xffffffff) || !rules().validReplay(g) || pair.winner !== g.replay.winner) return false;
    for (const f of g.replay.fighters) {
      const unit = f.side ? enemy.board[27-f.cell] : p.board[f.cell-28];
      if (f.power !== (unit.power ?? 1) || f.boss !== !!unit.boss) return false;
    }
    const row = combat ? g.pending[0] : g.result;
    if (row.player !== 0 || row.enemy !== 'pve' || row.opponent !== enemy.name ||
        row.win !== (pair.winner === 0) || row.draw !== (pair.winner === -1) ||
        !int(row.income,0,30) || !int(row.xp,0,6) || !int(row.damage,0,8) || row.dealt !== 0 ||
        pair.damage !== row.damage || pair.dealt !== 0 || !list(row.knockedOut,0) ||
        !list(row.loot,row.win ? g.round%3===0 ? 2 : 1 : 0) || !row.loot.every(item)) return false;
    const expectedRow = combat ? outcome(g,pair.seed) : g.history[g.round-1];
    if (done && (expectedRow.hp !== p.hp || expectedRow.pairs[0].seed !== pair.seed ||
        p.streak !== row.streak || p.lastDamage !== row.damage)) return false;
    return ['win','draw','income','xp','streak','damage','dealt'].every(k => row[k] === expectedRow[k]) &&
      row.loot.join() === expectedRow.loot.join() && (!done || g.phase === 'result' || row.win);
  }
  function validCampaign(g) {
    try {
      return !!g && g.version === 1 && int(g.round,1,LAST) && int(g.seed,0,0xffffffff) &&
        int(g.rng,0,0xffffffff) && int(g.serial,3,0xffffffff) &&
        ['easy','normal','hard'].includes(g.difficulty) &&
        ['story','prepare','draft','augment','combat','result','end'].includes(g.phase) &&
        validPath(g) && validRoster(g) && validBattle(g);
    } catch { return false; }
  }
  Object.assign(C,{newCampaign,campaignAct,validCampaign,lines});
})(globalThis.Folio);
