'use strict';
// node chess/tests/story-script.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const code = fs.readFileSync(require.resolve('../src/story.js'), 'utf8');
const box = {};
vm.runInNewContext(code, box, {filename:'story.js'});
assert.equal(box.Folio.story.title, '梁山夜渡');

const {play} = require('./league-balance.cjs');
const C = globalThis.Folio;
require('../src/story.js');
require('../src/campaign.js');
assert.equal(globalThis.Folio, C);
const {chapters, endings} = C.story;
assert.equal(chapters.length, 12);
const names = {
  oak:'鲁智深', arrow:'杨志', sage:'孙二娘', thorn:'武松', knight:'关胜', solar:'吴用',
  lion:'卢俊义', halo:'宋江', frost:'公孙胜', tusk:'呼延灼', rime:'花荣', wolf:'林冲',
  ember:'凌振', forge:'李逵', falcon:'张清', ash:'扈三娘', moon:'燕青', warden:'阮小七',
  veil:'张顺', lyra:'安道全', fang:'顾大嫂', shen:'戴宗', swift:'时迁', page:'史进'
};
const visitors = ['wolf','oak','moon'];
assert.deepEqual(Object.keys(endings).sort(), [...visitors].sort());
for (const [k,name] of Object.entries(names)) assert.equal(C.heroes[k].name,name,k);
const speakers = new Set([...Object.keys(names),'n','me','lan','qing']);
const backgrounds = new Set('shop lab shore inn hall snow wharf battle dawn home breach signal'.split(' '));
const seen = new Set(), prompts = new Map(), callbacks = new Set(), all = new Set();
const bosses = {3:'shen',6:'moon',9:'ember',12:'halo'};
let longest = 0, chars = 0;
function chinese(s) {
  assert.equal(typeof s,'string');
  assert(/\p{Script=Han}/u.test(s) && s === s.trim() && !/[\r\n]/.test(s), s);
  assert([...s].length <= 76,s);
}
function inspect(script,round,plain=false) {
  assert(Array.isArray(script) && script.length);
  for (const l of script) {
    if (Array.isArray(l)) {
      const [id,s,bg] = l;
      assert(speakers.has(id) && (l.length === 2 || (l.length === 3 && backgrounds.has(bg))),String(l));
      chinese(s);
      const size = [...s].length;
      longest = Math.max(longest,size);
      chars += size;
      all.add(l);
      if (round < 12) seen.add(id);
      continue;
    }
    assert(!plain);
    if (l.when) {
      const previous = prompts.get(l.when);
      assert(previous && previous.round < round && previous.values.includes(l.eq),JSON.stringify(l));
      callbacks.add(l.when+'/'+l.eq);
      inspect(l.lines,round,true);
      continue;
    }
    assert(round<=chapters.length,'Endings cannot add a decision');
    chinese(l.prompt);
    assert(/^[a-z]+$/i.test(l.key) && !prompts.has(l.key));
    const values = l.options.map(o=>o.value);
    assert(values.length >= 2 && values.length === new Set(values).size);
    prompts.set(l.key,{round,values});
    for (const o of l.options) {
      chinese(o.text);
      assert(/^[a-z]+$/i.test(o.value));
      if (l.key !== 'companion') assert([...C.parts,'gold','xp'].includes(o.reward),o.text);
      inspect(o.lines,round,true);
    }
  }
}
chapters.forEach((chapter,i)=>{
  for (const k of ['title','location','objective']) chinese(chapter[k]);
  assert(backgrounds.has(chapter.bg));
  const ids = chapter.foes;
  assert.equal(ids.length,[2,3,3,4,4,5,5,6,6,7,7,8][i]);
  assert.equal(new Set(ids).size,ids.length);
  for (const id of ids) assert(Object.hasOwn(names,id),id);
  if (bosses[i+1]) assert.equal(ids[0],bosses[i+1]);
  inspect(chapter.intro,i+1);
  inspect(chapter.outro,i+1);
});
assert.deepEqual(seen,speakers);
assert.equal(chapters.at(-1).outro.at(-1).key,'companion');
assert.deepEqual(prompts.get('companion').values,visitors);
assert(prompts.size >= 4);
let paths = [{}];
for (const [key,{values}] of prompts) {
  if (key !== 'companion') for (const value of values) assert(callbacks.has(key+'/'+value),value);
  paths = paths.flatMap(p=>values.map(v=>({...p,[key]:v})));
}
function resolved(script,choices){
  return script.flatMap(l=>l.when?(choices[l.when]===l.eq?l.lines:[]):[l]);
}
// Version 1.1 saved a scene and a line index. Keep these coordinates valid
// across every branch, including the three paintings shown over the text.
const sceneSizes = [[9,13],[9,10],[12,10],[10,9],[9,11],[14,7],
  [11,9],[13,10],[11,6],[10,8],[11,19],[10,14]];
const decisionSlots = {
  patch:[3,'intro',9,'board:plate','coat:leaf'],
  voice:[6,'intro',9,'echo:prism','stairs:quill'],
  tow:[9,'intro',8,'boat:drop','hemp:ink'],
  companion:[12,'outro',12,'wolf:','oak:','moon:']
};
const paintings = {
  wolf:[23,[16,'葱白'],[17,'第二锅水']],
  oak:[24,[18,'自己扶着栏杆']],
  moon:[25,[20,'五分钟'],[21,'昨天听着你喊']]
};
// These lines are quoted on the native closing screen. The return of
// the borrowed case must also be clear without the optional side stories.
const closingQuotes = {
  wolf:'昨日在朋友家里吃面。',
  oak:'空船一渡，照给八文。',
  moon:'须问我家主人，那枝箭到底是谁拔的。'
};
assert.deepEqual([...prompts.keys()],Object.keys(decisionSlots));
for (const [id,script] of Object.entries(endings)) {
  inspect(script,13);
  assert.equal(script[0][0],id);
  const routes = new Set();
  for(const choices of paths.filter(p=>p.companion===id)){
    const lines=resolved(script,choices);
    const [length,...frames]=paintings[id];
    assert.equal(lines.length,length);
    assert(lines.at(-1)[1].includes(closingQuotes[id]), id+' closing quote');
    const closing = lines.slice(-2).map(l=>l[1]).join('');
    assert.match(closing,/船匣.*(?:递还钱嫂|钱嫂接过)/,id+' return to the ferrywoman');
    for(const [frame,caption] of frames)assert(lines[frame][1].includes(caption),id+' frame '+frame);
    for (const bg of ['lab','home']) assert(lines.some(l=>l[2]===bg));
    const inTown = lines.slice(lines.findIndex(l=>l[2]==='lab'));
    assert.deepEqual(new Set(inTown.map(l=>l[0])),new Set(['me','qing','lan','n',id]));
    routes.add(lines.map(l=>l[1]).join('\n'));
  }
  assert.equal(routes.size,8,id+' must remember all three decisions');
}

// Independent expected transcript, compared one line at a time to campaign.js.
const reached = new Set(), lengths = [];
function transcript(choices) {
  const expected = [];
  for (const [i,ch] of chapters.entries()) {
    for (const [j,scene] of ['intro','outro'].entries()) {
      const start=expected.length;
      for (const l of ch[scene]) {
        if (l.when) {
          if (choices[l.when] === l.eq) expected.push(...l.lines);
        } else {
          expected.push(l);
          if (l.options) {
            assert.deepEqual([i+1,scene,expected.length-start-1,
              ...l.options.map(o=>o.value+':'+(o.reward||''))],decisionSlots[l.key]);
            expected.push(...l.options.find(o=>o.value===choices[l.key]).lines);
          }
        }
      }
      assert.equal(expected.length-start,sceneSizes[i][j],ch.title+' '+scene);
    }
  }
  return expected.concat(resolved(endings[choices.companion],choices));
}
function run(choices,gender,seed) {
  const expected = transcript(choices);
  lengths.push(expected.length-prompts.size);
  let g = C.newCampaign({seed,gender,difficulty:'easy'}), i=0, battles=0;
  const go = (...args)=>{
    const r = C.campaignAct(g,...args);
    assert(r.ok,[seed,g.round,...args,r.msg].join(' '));
    return r;
  };
  while (g.phase !== 'end') {
    if (g.phase === 'story') {
      const l = C.lines(g)[g.campaign.cursor];
      assert(l && l === expected[i++], [seed,g.round,g.campaign.scene,i].join(' '));
      if (!l.options) {
        reached.add(l);
        go('line');
        continue;
      }
      for (const action of ['line','skip','answer']) assert.equal(C.campaignAct(g,action,-1).ok,false);
      const forged = JSON.parse(JSON.stringify(g));
      forged.campaign.choices[l.key] = choices[l.key];
      assert.equal(C.validCampaign(forged),false,'premature '+l.key);
      const index = l.options.findIndex(o=>o.value===choices[l.key]);
      const before = g.players[0].bag.slice();
      const reward = l.options[index].reward;
      assert.equal(go('answer',index).reward,reward);
      if (C.parts.includes(reward)) assert.deepEqual(g.players[0].bag,[...before,reward]);
      assert.equal(C.campaignAct(g,'answer',index).ok,false);
      g = JSON.parse(JSON.stringify(g));
      assert(C.validCampaign(g),l.key);
    } else {
      assert(++battles <= 120, 'stalled in round '+g.round);
      assert.deepEqual(g.pve.board.filter(u=>u?.boss).map(u=>u.id),bosses[g.round]?[bosses[g.round]]:[]);
      play(g,'grove');
      go('start');
      go('finish');
      go('next');
    }
  }
  assert.equal(i,expected.length);
  assert.deepEqual(g.campaign.choices,choices);
  assert.equal(g.history.length,12);
  assert(C.validCampaign(g) && g.rank===1);
}
for (const gender of ['male','female']) paths.forEach((p,i)=>run(p,gender,i+1));
assert.equal(reached.size,all.size);
console.log('梁山夜渡 OK', {scripts:all.size, chars, longest, paths:paths.length,
  campaigns:lengths.length, linesPerRun:[Math.min(...lengths),Math.max(...lengths)]});
