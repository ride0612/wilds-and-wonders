'use strict';

// Run from any directory with node chess/tests/annals.cjs. These fixtures
// follow the stone tablet in chapter 71, independently of shop/roster order.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = file => fs.readFileSync(require.resolve('../src/' + file + '.js'), 'utf8');
const roster = new vm.Script(read('roster'), {filename:'roster.js'});
const annals = new vm.Script(read('annals'), {filename:'annals.js'});

// Seat, stable ID, name, tablet title, star, scene chapter, scene details,
// two distinguishing details from the game's art brief (not an inventory
// of weapons wielded in the selected scene).
const reference = [
  [1, 'halo', '宋江', '呼保义', '天魁星', 18, /何涛.*茶.*东溪村/, /矮.*黝黑.*令旗/],
  [2, 'lion', '卢俊义', '玉麒麟', '天罡星', 68, /朴刀.*史文恭.*寨主/, /高大.*棍/],
  [3, 'solar', '吴用', '智多星', '天机星', 16, /黄泥冈.*白胜.*瓢.*药/, /须.*铜链/],
  [4, 'frost', '公孙胜', '入云龙', '天闲星', 54, /高唐州.*松纹.*白纸/, /道士.*松纹.*剑/],
  [5, 'knight', '关胜', '大刀', '天勇星', 64, /宋江.*交椅.*小卒/, /凤眼.*重枣.*青龙偃月刀/],
  [6, 'wolf', '林冲', '豹子头', '天雄星', 10, /雪.*山神庙.*石头.*陆谦/, /环眼.*虎须.*(?:蛇矛|花枪)/],
  [8, 'tusk', '呼延灼', '双鞭', '天威星', 57, /连环马.*钩镰枪.*乌骓/, /甲.*(?:双|各执).*钢鞭/],
  [9, 'rime', '花荣', '小李广', '天英星', 35, /晁盖.*绒绦.*雁.*第三只/, /细腰.*猿臂.*弓/],
  [13, 'oak', '鲁智深', '花和尚', '天孤星', 3, /鲁达.*金翠莲.*两个时辰.*郑屠/, /光头.*纹身.*水磨禅杖/],
  [14, 'thorn', '武松', '行者', '天伤星', 23, /景阳冈.*哨棒.*虎/, /箍.*珠.*雪花镔铁戒刀/],
  [16, 'falcon', '张清', '没羽箭', '天捷星', 70, /石子.*徐宁.*皇甫端/, /锦[袋囊].*飞石.*枪/],
  [17, 'arrow', '杨志', '青面兽', '天暗星', 13, /周谨.*第三箭.*左肩/, /青.*记.*弓.*宝刀/],
  [20, 'shen', '戴宗', '神行太保', '天速星', 53, /李逵.*牛肉.*甲马.*炊饼/, /信.*腿.*甲马/],
  [22, 'forge', '李逵', '黑旋风', '天杀星', 43, /沂岭.*娘.*香炉.*朴刀/, /黝黑.*双.*板斧/],
  [23, 'page', '史进', '九纹龙', '天微星', 2, /棒.*王进.*凳子.*拜/, /青龙.*三尖两刃刀/],
  [30, 'veil', '张顺', '浪里白跳', '天损星', 38, /李逵.*浔阳江.*戴宗.*上岸/, /白皙.*(?:短刃|尖刀)/],
  [31, 'warden', '阮小七', '活阎罗', '天败星', 120, /方腊.*龙袍.*石碣村.*打鱼/, /眼.*须.*(?:鱼叉|渔叉|桨)/],
  [36, 'moon', '燕青', '浪子', '天巧星', 62, /弩箭.*卢俊义.*背/, /簪.*花绣.*川弩/],
  [52, 'ember', '凌振', '轰天雷', '地轴星', 55, /三炮.*鸭嘴滩.*阮小二/, /炮手.*火炮/],
  [56, 'lyra', '安道全', '神医', '地灵星', 65, /宋江.*艾焙.*疮口/, /医.*药.*针/],
  [59, 'ash', '扈三娘', '一丈青', '地慧星', 48, /日月刀.*王矮虎.*马鞍/, /日月刀.*红[锦绵]套索/],
  [101, 'fang', '顾大嫂', '母大虫', '地阴星', 49, /病危.*孙立.*解珍、解宝/, /眉.*双刀/],
  [103, 'sage', '孙二娘', '母夜叉', '地壮星', 31, /张青.*膏药.*武松.*度牒/, /花.*钗.*酒坛/],
  [107, 'swift', '时迁', '鼓上蚤', '地贼星', 56, /梁上.*徐宁.*皮匣.*鼠/, /瘦小.*(?:绳|钩索|芦管)/]
];
// Song Jiang's other names in ch.18, Zhang Shun's in ch.38 and ch.71.
const aliases = {halo:['及时雨','黑宋江','孝义黑三郎'], veil:['浪里白条']};

function audit({ids, heroes, annals}) {
  const keys = reference.map(row => row[1]).sort();
  assert.equal(keys.length, 24);
  assert.deepEqual([...ids].sort(), keys, 'roster ids');
  assert.deepEqual(Object.keys(heroes).sort(), keys, 'hero keys');
  assert.deepEqual(Object.keys(annals).sort(), keys, 'annals keys');
  for (const [seat, id, name, tablet, star, chapter, scene, art] of reference) {
    const h = heroes[id], a = annals[id], tag = id + '/' + name + ' ';
    assert.equal(h.id, id, tag + 'id');
    assert.equal(h.name, name, tag + 'name');
    assert.equal(h.seat, seat, tag + 'seat');
    assert([tablet, ...(aliases[id] || [])].includes(h.title), tag + 'title');
    assert.match(h.art, art, tag + 'art');
    assert.deepEqual(Object.keys(a).sort(), ['chapter','entrance','intro','star'], tag + 'shape');
    assert.equal(a.star, star, tag + 'star');
    assert.equal(a.chapter, chapter, tag + 'chapter');
    assert.match(a.intro, /^(?:[\p{Script=Han}，、‘’“”]+[。！？]){1,2}$/u, tag + 'sentences');
    assert(a.intro.match(/\p{Script=Han}/gu).length >= 40 && [...a.intro].length <= 70, tag + 'length');
    assert(a.intro.includes(name), tag + 'subject');
    assert.match(a.intro, scene, tag + 'scene');
  }
}

// Exercise browser classic scripts with no Node globals, DOM or loader.
const ctx = vm.createContext({});
roster.runInContext(ctx);
const old = ctx.Folio;
const previous = JSON.stringify(old);
annals.runInContext(ctx);
assert.equal(ctx.Folio, old);
const {annals: data, ...rest} = ctx.Folio;
assert.equal(JSON.stringify(rest), previous, 'annals changed roster');
audit(ctx.Folio);
const reverse = vm.createContext({});
annals.runInContext(reverse);
roster.runInContext(reverse);
audit(reverse.Folio);
assert.equal(JSON.stringify(reverse.Folio.annals), JSON.stringify(data));

// Each corrupt fixture must fail for the intended reason.
const defects = [
  [/annals keys/, c => delete c.annals.ash],
  [/name/, c => c.heroes.falcon.name = '张青'],
  [/title/, c => c.heroes.veil.title = '浪子'],
  [/seat/, c => c.heroes.arrow.seat = 16],
  [/star/, c => c.annals.oak.star = '天伤星'],
  [/chapter/, c => c.annals.warden.chapter = 119],
  [/art/, c => c.heroes.moon.art = c.heroes.rime.art],
  [/subject/, c => c.annals.sage.intro = c.annals.thorn.intro],
  [/scene/, c => c.annals.arrow.intro = c.annals.arrow.intro.replace('左肩', '右肩')],
  [/length/, c => c.annals.ember.intro = '凌振架炮。'],
  [/length/, c => c.annals.ember.intro = '炮'.repeat(71) + '。'],
  [/sentences/, c => c.annals.ember.intro += '又一炮。']
];
for (const [reason, corrupt] of defects) {
  const copy = JSON.parse(JSON.stringify(ctx.Folio));
  corrupt(copy);
  assert.throws(() => audit(copy), reason);
}
const lengths = Object.values(data).map(a => [...a.intro].length);
console.log('水浒卷小传通过', {heroes:lengths.length, characters:[Math.min(...lengths),Math.max(...lengths)],
  scriptOrders:2, rejectedDefects:defects.length});
