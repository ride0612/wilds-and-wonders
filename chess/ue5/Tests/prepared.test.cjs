'use strict';

// Run after preparation, or via Prepare.ps1 -CheckOnly. Use the build host's
// sharp installation. The player's local rules process has no npm dependencies.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const project = path.resolve(__dirname, '..');
const sharp = require(require.resolve('sharp', {paths: [path.join(project, 'Tools')]}));
const folio = path.join(project, 'Content', 'Folio');
const read = (...parts) => fs.readFileSync(path.join(folio, ...parts));
require('../Content/Folio/Rules/server.cjs');
const {ids, itemIds, story} = globalThis.Folio;

test('both rig sets contain a matching adult mesh for every roster slot', () => {
  assert.equal(ids.length, 24);
  for (const [index, id] of ids.entries()) {
    for (const detail of [false, true]) {
      const name = 'Cast/' + (detail ? 'Detail/' : '') + id + '.cast';
      const data = read(name);
      const tag = detail ? 'FL06' : 'FL05';
      assert.equal(data.toString('ascii', 0, 4), tag, name + ' must be ' + tag + '. Rebuild both rig sets.');
      assert.equal(data.toString('ascii', 4, 5 + id.length), id + '\0', name);
      assert.equal(data[12], index, name + ' roster index');
      const joints = data[14], sockets = data[15];
      const vertices = data.readUInt32LE(16), indices = data.readUInt32LE(20);
      const scale = data.readFloatLE(24);
      // These are the limits in the runtime decoder in ShuihuCast.cpp.
      assert(joints >= 19 && sockets >= 1 && sockets <= 2, name + ' rig');
      assert(vertices > 0 && vertices <= (detail ? 262144 : 65535), name + ' vertex count');
      assert(indices > 0 && indices <= (detail ? 1572864 : 210000) && indices % 3 === 0, name + ' triangles');
      assert(scale > .1 && scale < 4, name + ' scale');
      // FL05/06 use 26 bytes per joint, 25 per socket and 38 per vertex.
      assert.equal(data.length, 28 + joints * 26 + sockets * 25 + vertices * 38 + indices * (detail ? 4 : 2),
        name + ' byte count');
    }
  }
});

// The shipped Noto Sans SC cut uses one BMP format 4 character map. Expand
// its segments once, excluding mappings to the font's missing-glyph slot.
function fontCoverage(font) {
  const word = offset => font.readUInt16BE(offset);
  const long = offset => font.readUInt32BE(offset);
  let sum = 0;
  for (let p = 0; p < font.length; p += 4) sum = (sum + long(p)) >>> 0;
  assert.equal(sum, 0xb1b0afba, 'Shuihu.ttf checksum');
  const tables = {};
  for (let i = 0; i < word(4); i++) {
    const p = 12 + i * 16;
    tables[font.toString('ascii', p, p + 4)] = long(p + 8);
  }
  const {cmap, maxp} = tables;
  assert(cmap && maxp, 'Shuihu.ttf is missing the Unicode map or glyph count');
  const count = word(maxp + 4);
  for (let i = 0; i < word(cmap + 2); i++) {
    const p = cmap + 4 + i * 8;
    const base = cmap + long(p + 4);
    if (word(base) !== 4 || (word(p) !== 0 && !(word(p) === 3 && word(p + 2) === 1))) continue;
    const span = word(base + 6);
    const points = new Set();
    for (let j = 0; j < span; j += 2) {
      const last = base + 14 + j, start = last + span + 2;
      const ptr = start + 2 * span, off = word(ptr), delta = word(start + span);
      const a = word(start), b = word(last);
      for (let cp = a; cp <= b; cp++) {
        const glyph = off ? word(ptr + off + 2 * (cp - a)) : cp;
        const mapped = (glyph + delta) & 65535;
        if (glyph && mapped && mapped < count) points.add(cp);
      }
    }
    return points;
  }
  assert.fail('Expected the BMP map of the Noto Sans SC subset in Shuihu.ttf');
}

test('the bundled font covers game text, including the local campaign and replay controls', () => {
  assert.match(read('Fonts/OFL.txt').toString(), /SIL OPEN FONT LICENSE Version 1\.1/i);
  const map = fontCoverage(read('Fonts/Shuihu.ttf'));
  const missing = new Set();
  for (const dir of [path.join(project, 'Source/Shuihu'), path.join(folio, 'Rules'), path.join(folio, 'Rules/core')]) {
    for (const name of fs.readdirSync(dir).filter(n => /\.(h|cpp|inl|cjs|js)$/.test(n))) {
      const source = fs.readFileSync(path.join(dir, name), 'utf8');
      // Include UI literals and story text, excluding comments and line breaks.
      const strings = source.match(/\bTEXT\("(?:\\.|[^"\\])*"\)|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g) || [];
      for (const text of strings) {
        for (const ch of text) if (ch.charCodeAt(0) >= 32 && !map.has(ch.codePointAt(0))) missing.add(ch);
      }
    }
  }
  assert.equal([...missing].join(''), '', 'Rebuild Shuihu.ttf with subset-font.py to include all UI characters');
});

test('the packaged PNGs decode to the original cards, illustrations and backgrounds', async () => {
  const keys = ['library', 'title'];
  for (const id of ids) keys.push('heroes/' + id, 'speakers/' + id);
  for (const id of itemIds) keys.push('items/' + id);
  for (const id of Object.keys(story.endings)) keys.push('epilogue/' + id);
  const art = path.resolve(project, '../art');
  // Derive backgrounds from the script. A missing source image must also
  // fail a clean build, even if nothing was exported for it.
  const scenes = new Set(['male', 'female', 'lan', 'qing']);
  for (const chapter of story.chapters) scenes.add(chapter.bg);
  const scripts = story.chapters.flatMap(c => [c.intro, c.outro]).concat(Object.values(story.endings));
  for (const line of scripts.flat().flatMap(step => step.lines || [step])) {
    if (line[2]) scenes.add(line[2]);
  }
  for (const scene of scenes) keys.push('story/' + scene);
  for (const key of keys) {
    const source = sharp(path.join(art, key + '.webp'));
    const target = sharp(path.join(folio, 'Art', key + '.png'));
    const a = await source.ensureAlpha().raw().toBuffer({resolveWithObject: true});
    const b = await target.ensureAlpha().raw().toBuffer({resolveWithObject: true});
    assert(a.info.width === b.info.width && a.info.height === b.info.height && a.data.equals(b.data),
      key + '.png is stale. Regenerate it with stage-content.cjs.');
  }
});
