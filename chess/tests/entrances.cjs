'use strict';
// Run with Node for a text audit. Append --ui [index.html] for the real gallery.
const assert = require('node:assert/strict');
for (const file of ['roster', 'annals', 'turns']) require('../src/' + file + '.js');
const {heroes, ids, annals, turns} = globalThis.Folio;

// Details shared by the live figure and the approved concept. Some weapons
// differ from those in the book scene, e.g. Lu Junyi uses a staff here.
const detail = {
  oak:/禅杖/, arrow:/弓/, sage:/酒坛/, thorn:/戒刀/, knight:/刀/, solar:/扇/,
  lion:/棍/, halo:/令旗/, frost:/黄符/, tusk:/钢鞭/, rime:/箭/, wolf:/蛇矛/,
  ember:/火炮/, forge:/板斧/, falcon:/石/, ash:/红绵/, moon:/川弩/, warden:/鱼叉/,
  veil:/短[刀刃]/, lyra:/针/, fang:/旗/, shen:/甲马/, swift:/钩索/, page:/三尖两刃刀/
};
assert.deepEqual(Object.keys(detail).sort(), [...ids].sort());
const seen = new Set();
const lengths = ids.map(id => {
  const {name, art} = heroes[id], {entrance, intro} = annals[id];
  assert.equal(turns[id].name, name, id);
  assert.equal(typeof entrance, 'string', name);
  assert.deepEqual(ids.filter(key => entrance.includes(heroes[key].name)), [id], name);
  assert.match(art, detail[id], name);
  assert.match(entrance, detail[id], name);
  assert.match(entrance, /^(?:[\p{Script=Han}，、。？！]|「[\p{Script=Han}，、。？！]+」)+$/u, name);
  assert.match(entrance, /[。？！]」?$/u, name);
  assert.doesNotMatch(entrance, /第.{1,6}回|原文|原著|水浒传/, name);
  const count = entrance.match(/\p{Script=Han}/gu).length;
  assert(count >= 26 && count <= 45, name + ' ' + count);
  assert(!intro.includes(entrance), name);
  for (const clause of entrance.split(/[「」，、。？！]/).filter(s => s.length >= 6)) {
    assert(!seen.has(clause), name + ' 重复句段 ' + clause);
    seen.add(clause);
  }
  return count;
});
console.log('上阵小段', {heroes:ids.length, han:[Math.min(...lengths),Math.max(...lengths)]});

async function checkGallery() {
  const fs = require('node:fs'), path = require('node:path');
  const {pathToFileURL} = require('node:url'), {chromium} = require('playwright');
  const url = pathToFileURL(path.resolve(process.argv[3] || path.join(__dirname, '../index.html'))).href;
  const out = path.resolve(__dirname, '../../.build/chess/v15/entrances');
  fs.mkdirSync(out, {recursive:true});
  const results = [], errors = [];
  const browser = await chromium.launch({channel:'chrome', headless:true, args:['--enable-unsafe-swiftshader']});
  try {
    for (const [width, height] of [[1600,900], [844,390]]) {
      const p = await browser.newPage({offline:true, viewport:{width,height}});
      p.on('pageerror', e => errors.push(e.message));
      p.on('requestfailed', r => errors.push(r.url().slice(0,160)));
      p.setDefaultTimeout(10000);
      const hit = (action, id) => p.locator('#stage button[data-act="' + action + '"]' +
        (id ? '[data-k="' + id + '"]' : '') + ':visible').first().click();
      await p.goto(url);
      await p.waitForSelector('#splash', {state:'hidden'});
      await hit('codex');
      for (const id of ['halo', 'wolf']) {
        await hit('codex-hero', id);
        assert.equal(await p.locator('.annal p').innerText(), annals[id].intro);
        assert.equal(await p.locator('.annal small').innerText(), '据《水浒传》第 ' + annals[id].chapter + ' 回');
      }
      await hit('watch-art', 'model');
      await hit('model-focus', 'field');
      const visited = new Set();
      const scenes = ['court', 'dawn', 'night', 'fire', 'snow'];
      for (let i=0; i<ids.length; i++) {
        if (i) await p.keyboard.press('ArrowRight');
        const scene = scenes[i % scenes.length];
        await hit('model-scene', scene);
        await p.locator('[data-act="model-scene"][data-k="' + scene + '"][aria-pressed="true"]').waitFor();
        const info = await p.evaluate(async () => {
          const one = selector => document.querySelector(selector);
          const text = one('.study-bio p'), picture = one('.model-bio > img');
          const id = Folio.app.pages.current.id;
          await Promise.all([picture.decode(), document.fonts.ready]);
          const range = new Range();
          range.selectNodeContents(text);
          const rects = [...range.getClientRects()], box = text.getBoundingClientRect();
          const visible = rects.length > 0 && rects.every(r => r.width > 0 &&
            r.left >= Math.max(0, box.left) - 1 && r.right <= Math.min(innerWidth, box.right) + 1 &&
            r.top >= Math.max(0, box.top) - 1 && r.bottom <= Math.min(innerHeight, box.bottom) + 1);
          return {id, name:one('.model-bio h2').innerText, star:one('.model-bio > span').innerText,
            skill:one('.study-bio b').innerText, entrance:text.innerText,
            portrait:picture.src === new URL(Folio.V.heroSrc(id), document.baseURI).href,
            lines:rects.length, visible:visible && box.bottom <= one('.study-plates').getBoundingClientRect().top &&
              one('.model-bio').getBoundingClientRect().bottom <= one('.model-stage').getBoundingClientRect().bottom};
        });
        const {id} = info;
        assert.equal(info.name, heroes[id].name);
        assert.equal(info.star, annals[id].star);
        assert.equal(info.skill, heroes[id].signature);
        assert.equal(info.entrance, annals[id].entrance);
        assert(info.portrait && info.visible && info.lines <= 3, JSON.stringify(info));
        visited.add(id);
        results.push({width,height,scene,...info});
        await p.mouse.move(1,1);
        await p.screenshot({path:path.join(out,id + '-' + width + '.jpg'), quality:92});
      }
      assert.equal(visited.size, ids.length);
      await hit('model-focus', 'full');
      assert.equal(await p.locator('.study-bio p').isVisible(), false);
      await p.close();
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(out, 'gallery.json'), JSON.stringify(results, null, 2));
    console.log('上阵实机', {samples:results.length, maxLines:Math.max(...results.map(x => x.lines))});
  } finally {
    await browser.close();
  }
}
if (process.argv[2] === '--ui') checkGallery().catch(error => {console.error(error); process.exitCode=1;});
