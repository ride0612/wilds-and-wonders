/* 绝不认书 · 水浒卷。招式名取自好汉名册，图鉴和战斗共用数值。 */
(function (C) {
  'use strict';

  const {heroes} = C;
  const spells = {};
  // hp, attack, attacks/second, range, armor, max & opening mana, signature spell.
  // Spell numbers are indexed by {n} in the description. The same values feed combat.
  function hero(id, hp, atk, speed, range, armor, mana, startMana, fx, values, text) {
    Object.assign(heroes[id], {hp, atk, speed, range, armor, mana, startMana, skill:heroes[id].signature, fx});
    spells[id] = {fx, values, text};
  }
  hero('oak',    925, 48, .76, 1, 40, 85, 40, 'ward', [200,100],
    '禅杖顿地，自身获得 {0} 护盾，离自己最近的两名友军各获得 {1} 护盾。');
  hero('arrow',  585, 72, 1,   4, 15, 70, 20, 'ray', [225,115],
    '一箭穿阵，对目标造成 {0} 伤害，再对其身后两格内箭路上最近的敌人造成 {1} 伤害。');
  hero('sage',   670, 45, .9,  4, 20, 70, 25, 'heal', [255,125],
    '开坛行酒，为生命比例最低的友军回复 {0} 生命，另为与其相邻的友军各回复 {1} 生命。');
  hero('thorn',  775, 77, .98, 1, 27, 70, 20, 'strike', [245,135],
    '双刀交斩，造成 {0} 伤害。目标随后 5 秒获得的治疗与护盾减半。自身回复 {1} 生命。');
  hero('knight', 930, 68, .87, 1, 34, 75, 30, 'cleave', [250,125],
    '横扫偃月刀，对目标造成 {0} 伤害，对与其相邻的敌人各造成 {1} 伤害。');
  hero('solar',  695, 55, .9,  4, 21, 75, 30, 'ray', [270],
    '双链齐出，直取最远的敌人，对其及沿途敌人各造成 {0} 伤害。');
  hero('lion',  1130, 68, .78, 1, 48,100, 50, 'nova', [150,265],
    '盘棍震地，对自身两格内的敌人各造成 {0} 伤害并眩晕 1.2 秒。自身获得 {1} 护盾。');
  hero('halo',   620, 44, .9,  4, 18, 70, 25, 'heal', [180,110],
    '举旗唤雨，为生命比例最低的友军回复 {0} 生命，并为其添上 {1} 护盾。');
  hero('frost',  585, 47, .85, 4, 15, 75, 25, 'burst', [155],
    '引五雷落阵，对目标及与其相邻的敌人各造成 {0} 伤害，主目标眩晕 1.2 秒。');
  hero('tusk',  1020, 55, .76, 1, 45, 85, 40, 'strike', [165,180],
    '抡起八棱双鞭，对目标造成 {0} 伤害并使其眩晕 1.5 秒。自身获得 {1} 护盾。');
  hero('rime',   690, 79, 1.05,4, 18, 75, 20, 'volley', [155],
    '连发雁翎箭，对最近的三名敌人各造成 {0} 伤害，并使其护甲降低 15，持续 4 秒。');
  hero('wolf',  1080, 87, .95, 1, 38, 70, 15, 'nova', [225],
    '迎雪回身扫矛，对相邻敌人各造成 {0} 伤害，自身回复本次总伤害 30% 的生命。');
  hero('ember',  625, 54, .86, 4, 18, 80, 25, 'burst', [285,195],
    '短炮轰阵，对目标造成 {0} 伤害，迸出的铁丸对与其相邻的敌人各造成 {1} 伤害。');
  hero('forge',  830, 62, .88, 1, 30, 75, 25, 'strike', [200],
    '抡起双板斧，劈出 {0} 伤害。每次出招使自身攻速提高 18%，本场最多叠 3 层。');
  hero('falcon', 755, 89, 1.04,5, 22, 75, 20, 'chain', [250,190,145],
    '飞石在敌阵中弹跳，依次对至多三名敌人造成 {0}、{1}、{2} 伤害。');
  hero('ash',    955,105, 1,   1, 33, 80, 25, 'burst', [275],
    '甩出红绵套索，对目标及与其相邻的敌人各造成 {0} 伤害。主目标低于半血时，对其伤害翻倍。');
  hero('moon',   640, 76, 1,   4, 16, 70, 20, 'arrow', [270],
    '以川弩追射生命比例最低的敌人，造成 {0} 伤害。若击败目标，返还 30 法力。');
  hero('warden',1070, 55, .8,  1, 46, 90, 45, 'ward', [245],
    '挥叉截浪，自身与另一名生命比例最低的友军各获得 {0} 护盾，护甲提高 15，持续 4 秒。');
  hero('veil',   650, 69, .96, 1, 19, 65, 15, 'strike', [200,110],
    '潜水突袭，对目标造成 {0} 伤害。若目标低于半血，补上一刀，额外造成 {1} 伤害。');
  hero('lyra',   765, 55, .9,  4, 23, 85, 35, 'heal', [175],
    '飞针行气，为生命比例最低的三名友军各回复 {0} 生命，并使其攻速提高 25%，持续 4 秒。');
  hero('fang',   720, 56, .94, 4, 22, 80, 30, 'ward', [235,160],
    '举旗接应，为生命比例最低的两名友军依次添上 {0}、{1} 护盾，第一人另回复 18 法力。');
  hero('shen',   840, 65, .9,  4, 26,100, 50, 'burst', [255],
    '催动甲马，选取周围两格内敌人最多的目标。范围内敌人各受 {0} 伤害，主目标眩晕 1.5 秒。');
  hero('swift',  725, 73, 1.03,1, 24, 75, 25, 'volley', [210,150],
    '双钩分击，对目标造成 {0} 伤害，再对其余敌人中生命比例最低者造成 {1} 伤害。');
  hero('page',  1090, 96, .95, 1, 42, 95, 45, 'cleave', [290,180],
    '挥三尖两刃刀，对目标及其余敌人中攻击最高者各造成 {0} 伤害。自身获得 {1} 护盾。');

  C.traits = {};
  function trait(id, values, label) {
    C.traits[id] = {
      id, name: C.traitNames[id], tiers:[2,3,4],
      members:C.ids.filter(key => heroes[key].traits.includes(id)),
      values:[0, ...values], effects:values.map(label)
    };
  }
  trait('grove',  [1,1.8,3], n => '全队每秒回复 '+n+'% 最大生命');
  trait('sun',    [10,17,26],n => '全队开场获得相当于最大生命 '+n+'% 的护盾');
  trait('snow',   [12,21,32],n => '全队普攻降低目标 '+n+'% 攻速，持续 2 秒');
  trait('flame',  [40,75,115],n=> '友军每命中 3 次普攻，追加相当于 '+n+'% 攻击的伤害');
  trait('luna',   [14,26,40],n => '全队暴击率 +'+n+'%，伤害技能可暴击');
  trait('fold',   [15,26,40],n => '全队开场法力 +'+n);
  trait('guard',  [8,15,24], n => '全队护甲 +'+n+'，铁壁加成翻倍');
  trait('ranger', [8,15,23], n => '全队攻速 +'+n+'%，神射加成翻倍');
  trait('mage',   [12,22,34],n => '全队技能强度 +'+n+'%，奇谋加成翻倍');
  trait('healer', [4,7,10],  n => '援护好汉出招时，其余友军各回复 '+n+' 法力');
  trait('duelist',[7,13,21], n => '全队生命 +'+n+'%，猛将加成翻倍');
  trait('rogue',  [6,11,17], n => '全队伤害吸血 +'+n+'%，奇袭加成翻倍');
  C.traits.rogue.note = '奇袭固有能力：开战时跃向敌方后排，优先袭击对位敌人。';

  // Ignore duplicate copies even if their stars differ.
  C.bonds = function (board) {
    const counts = {}, seen = new Set();
    for (const u of board || []) {
      if (!u || seen.has(u.id) || !heroes[u.id]) continue;
      seen.add(u.id);
      for (const key of heroes[u.id].traits) counts[key] = (counts[key] || 0) + 1;
    }
    return Object.keys(counts).map(id => ({
      id, count:counts[id], tier:Math.max(0,counts[id]-1)
    })).sort((a,b) => b.count-a.count);
  };

  C.items = {};
  C.itemIds = [];
  C.parts = ['ink','quill','prism','leaf','plate','drop'];
  const recipe = new Map();
  const roles = ['guard','ranger','mage','healer','duelist','rogue'];
  const attributes = {atk:'攻击',speed:'攻速',spell:'技能强度',hp:'生命',armor:'护甲',mp:'初始法力',
    crit:'暴击率',vamp:'伤害吸血',mitigation:'减伤',tenacity:'眩晕抗性'};
  // Suitability is an advisory score from 0…9 by role. It never gates equipping.
  function item(id,name,color,mods,suit,effect='') {
    const index = C.itemIds.length, parts = [];
    if (index >= 6) {
      let offset = index-6, i = 0;
      while (offset >= 6-i) { offset -= 6-i; ++i; }
      parts.push(C.parts[i], C.parts[i+offset]);
      recipe.set(parts[0]+'+'+parts[1],id);
      recipe.set(parts[1]+'+'+parts[0],id);
    }
    const base = Object.keys(mods).map(k =>
      attributes[k]+' +'+mods[k]+(k==='armor'||k==='mp'?'':'%')).join('，');
    C.itemIds.push(id);
    C.items[id] = {id,name,color,parts,index,mods,suit,desc:base+'。'+effect};
  }
  item('ink',     '朱砂墨',   '#fa6868',{atk:12},                 '293289');
  item('quill',   '翠羽笔',   '#64e4bd',{speed:12},               '397788');
  item('prism',   '紫玉髓',     '#bc92ff',{spell:15},               '739967');
  item('leaf',    '还魂叶',   '#a4e86b',{hp:12},                  '933486');
  item('plate',   '镔铁团牌',   '#e3e3ec',{armor:16},               '932386');
  item('drop',    '寒潭露',     '#55cfff',{mp:15},                  '649967');

  item('twin',    '判官双笔',   '#ff7f79',{atk:28,crit:20},         '293289');
  item('firepen', '火鸦翎', '#ffa54f',{atk:12,speed:12},        '293289','每普攻命中 3 次，追加相当于 80% 攻击的伤害。');
  item('eclipse', '烛龙目',   '#e48afa',{atk:12,spell:15,vamp:15},'578299');
  item('fruit',   '丹砂榴',   '#eb6278',{atk:12,hp:12},           '453298','低于半血时，普攻伤害提高 35%。');
  item('crest',   '狻猊牌',   '#e98a66',{atk:12,armor:16},        '743298','首次降至半血以下时，获得 25% 最大生命的护盾。');
  item('seal',    '惊雷符',   '#fb6d7b',{atk:12,mp:15},           '397778','普攻命中额外回复 4 法力。');
  item('wings',   '青鸾双翅', '#51e9d8',{speed:25},               '398788','每次普攻命中再加 4% 攻速，最多 7 层。');
  item('arc',     '雷公叉',   '#c785fd',{speed:12,spell:15},      '489857','每普攻命中 3 次，对最近的两名敌人各造成 80 点伤害，随星级和技能强度提升。');
  item('boots',   '追风靴',   '#7ed390',{speed:22,hp:12},         '666699','开场 8 秒内免疫眩晕。');
  item('fan',     '金骨扇',   '#ffd380',{speed:12,armor:16},      '585489','普攻降低目标 18 护甲，持续 4 秒。同名效果只刷新时间。');
  item('clock',   '七星沙漏',   '#73ddfa',{speed:12,mp:15},         '779976','每次出招返还 12 法力。');
  item('crown',   '紫霞冠',   '#c681ff',{spell:45},               '759967');
  item('staff',   '回春杖',   '#7cddbe',{spell:15,hp:12},         '978966','每 4 秒治疗生命比例最低的友军，数值为自身最大生命的 8%。');
  item('lantern', '引魂灯',   '#b3a1ff',{spell:15,armor:16},      '933387','每承受 5 次普攻，对相邻敌人各造成 110 点伤害，随星级和技能强度提升。');
  item('book',    '玄女天书',   '#9593ff',{spell:15,mp:15},         '759967','每次出招后，技能强度提高 15%，最多 3 层。');
  item('heart',   '长生藤心',   '#92eb78',{hp:36},                  '932386','每秒回复 1% 最大生命。');
  item('jade',    '碧鳞甲',   '#54eaa9',{hp:12,armor:24,mitigation:7},'922287');
  item('chalice', '莲花盏',   '#8dffc8',{hp:12,mp:15},            '848976','首次出招时，全队获得各自最大生命 8% 的护盾。');
  item('citadel', '金汤关',   '#ffdb85',{armor:46,tenacity:40},   '922287');
  item('bell',    '寒铁铃',   '#87daff',{armor:16,mp:15},         '934478','受到普攻时额外回复 3 法力，并使攻击者攻速降低 20%，持续 2 秒，同名减速不叠加。');
  item('spring',  '玉泉壶',   '#71c9ff',{mp:30},                 '669966','每秒回复 4 法力。');
  C.combine = (a,b) => recipe.get(a+'+'+b) || null;
  C.fitItem = function (itemId, heroId) {
    const item = C.items[itemId], h = heroes[heroId];
    return item && h ? Number(item.suit[roles.indexOf(h.role)])/9 : 0;
  };

  C.augments = {};
  function augment(id,name,desc,color,mods={}) {
    C.augments[id] = {id,name,desc,color,...mods};
  }
  augment('front',  '横枪守隘', '开战时位于前两排的友军获得 25 护甲。', '#97c6ff');
  augment('back',   '高台伏兵', '开战时位于后两排的友军获得 18% 攻击和 18% 技能强度。','#86e7cf');
  augment('solo',   '独闯虎穴', '开战时没有相邻友军的好汉获得 20% 生命和 22% 攻速。','#ffd487');
  augment('margin', '两翼奇兵', '开战时位于最左列或最右列的友军获得 30% 暴击率，技能可暴击。','#ef98c9');
  augment('center', '中军大纛', '开战时位于中间三列的友军获得 25% 最大生命的护盾。','#7de6e1');
  augment('chorus', '八方聚义', '每激活一条羁绊，全队伤害提高 3%，最多提高 21%。','#fbd180');
  augment('blank',  '赤膊上阵', '没有携带装备的友军获得 18% 生命和 15% 攻速。','#d4e4ff');
  augment('finish', '乘胜追击', '对生命低于 40% 的敌人，伤害提高 35%。','#ff7782');
  augment('leech',  '以战养战', '全队造成伤害时，回复相当于伤害 12% 的生命。','#ff937c');
  augment('inkwell','吐纳归元', '全队每秒回复 2 法力。','#71ddff');
  augment('fury',   '擂鼓助威', '每过 4 秒，全队攻速提高 7%，最多 5 层。','#ffd071');
  augment('bookmark','护心铜镜','每名好汉首次降至半血以下时，获得 20% 最大生命的护盾。','#a9d4ff');
  augment('memory', '同袍之义', '每当一名友军倒下，其他友军回复各自最大生命的 5%。','#91ebae');
  augment('last',   '背水一战', '仅剩两名或更少友军时，幸存者伤害提高 25%，获得 20% 伤害吸血。','#d9a5ff');
  augment('rush',   '先声夺人', '开战后前 8 秒，全队获得 30% 攻速。','#ffb47b');
  augment('cipher', '穿甲破胄', '全队造成伤害时无视 16 点护甲。','#fa977c');
  augment('proof',  '金钟罩', '全队获得 10 护甲，并在前 8 秒免疫眩晕。','#a6deff');
  augment('oracle', '百步穿杨', '全队暴击率提高 16%，伤害技能可暴击。','#d4a6ff');
  augment('cash',   '开仓散财', '立即获得 12 金币。','#ffda76',{gold:12});
  augment('wisdom', '熟读兵书', '立即获得 14 经验。','#87b5ff',{xp:14});
  augment('salary', '水寨分金', '从本回合起，每回合额外获得 2 金币。','#ffda76',{income:2});
  augment('cache',  '截获辎重', '立即获得 3 件随机散件。','#9ee88c',{components:3});

  // Pointy top hexes on an odd-r offset grid. Mirrored boards preserve distance.
  const dist = [], neighbors = [], xy = [];
  for (let i=0; i<56; ++i) {
    const r = Math.floor(i/7), q = i%7 - Math.floor(r/2);
    xy.push({r,q,x:q+r/2,y:r*Math.sqrt(.75)});
  }
  for (const a of xy) {
    const row = xy.map(b => Math.max(Math.abs(a.r-b.r),Math.abs(a.q-b.q),Math.abs(a.q+a.r-b.q-b.r)));
    dist.push(row);
    neighbors.push(row.map((d,k) => d===1?k:-1).filter(k => k>=0));
  }
  C.distance = (a,b) => dist[a][b];

  function context(p) {
    const board = p.board || [], levels = {}, perks = new Set(p.augments || []);
    let active = 0;
    for (const bond of C.bonds(board)) {
      if (bond.tier) {
        levels[bond.id] = C.traits[bond.id].values[bond.tier];
        ++active;
      }
    }
    return {board,levels,perks,active};
  }
  function calculate(unit,ctx,slot) {
    const h = heroes[unit.id], star = unit.star || 1, power = unit.power ?? 1;
    const counts = {}, bonus = {};
    for (const id of unit.items || []) {
      const entry = C.items[id];
      if (!entry) continue;
      counts[id] = (counts[id] || 0)+1;
      for (const k in entry.mods) bonus[k] = (bonus[k] || 0)+entry.mods[k];
    }
    const {levels,perks,active,board} = ctx;
    const level = id => (levels[id] || 0)*(id===h.role ? 2 : 1);
    const back = slot>=14 && perks.has('back');
    const front = slot<14 && perks.has('front');
    const margin = (slot%7===0 || slot%7===6) && perks.has('margin');
    const center = (slot%7>=2 && slot%7<=4) && perks.has('center');
    const solo = perks.has('solo') && !neighbors[slot].some(n => board[n]);
    const blank = perks.has('blank') && !unit.items?.length;
    const hp = Math.max(1, Math.round(h.hp*[0,1,1.72,2.94][star]*power *
      (1+((bonus.hp||0)+level('duelist')+(solo?20:0)+(blank?18:0))/100)));
    const atk = Math.max(1, Math.round(h.atk*[0,1,1.55,2.53][star]*power *
      (1+((bonus.atk||0)+(back?18:0))/100)));
    const speed = +(h.speed*(1+((bonus.speed||0)+level('ranger')+
      (solo?22:0)+(blank?15:0)+(perks.has('rush')?30:0))/100)).toFixed(3);
    const armor = h.armor+(bonus.armor||0)+level('guard')+(front?25:0)+(perks.has('proof')?10:0);
    const startMana = Math.min(h.mana,h.startMana+(bonus.mp||0)+level('fold'));
    const spell = 100+(bonus.spell||0)+level('mage')+(back?18:0);
    const scale = [0,1,1.68,2.87][star]*power;
    const crit = Math.min(100,20+(bonus.crit||0)+level('luna')+(margin?30:0)+(perks.has('oracle')?16:0));
    const vamp = (bonus.vamp||0)+level('rogue')+(perks.has('leech')?12:0);
    const shield = Math.round(hp*(level('sun')+(center?25:0))/100);
    return {hp,atk,armor,speed,range:h.range,mana:h.mana,startMana,spell,scale,crit,vamp,shield,
      canCrit:!!(levels.luna||margin||perks.has('oracle')), counts,
      tenacity:Math.min(100,bonus.tenacity||0), mitigation:bonus.mitigation||0,
      regen:level('grove')+(counts.heart||0), mpRegen:(perks.has('inkwell')?2:0)+4*(counts.spring||0),
      pierce:perks.has('cipher')?16:0, damageBoost:perks.has('chorus')?Math.min(21,3*active):0};
  }
  C.stats = function(unit, p={}) {
    const slot = (p.board || []).findIndex(u => u===unit || (u && unit.uid!=null && u.uid===unit.uid));
    return slot>=0 ? calculate(unit,context(p),slot) : calculate(unit,context({}),0);
  };
  function skillValues(id,stats,extra=0) {
    return spells[id].values.map(n => Math.round(n*stats.scale*(stats.spell+extra)/100));
  }
  C.skillText = function (unit,p) {
    const values = skillValues(unit.id,C.stats(unit,p));
    return spells[unit.id].text.replace(/\{(\d+)\}/g,(_,i) => values[i]);
  };
  for (const h of Object.values(heroes)) h.desc = C.skillText({id:h.id});
  // Private shared helpers avoid recomputing the same team auras for every fighter.
  C._battleRules = {context,calculate,skillValues,dist,neighbors,xy};
})(globalThis.Folio);
