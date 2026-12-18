'use strict';

// Import only the 27 equipment icons from .build/chess/art/items-0..2.png.
// Hero sheets and environment art are prepared separately. Never rewrite them here.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const runtime = path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node');
const sharp = require(require.resolve('sharp', {paths: [__dirname, runtime]}));
require('../src/roster.js');
require('../src/rules.js');
const C = globalThis.Folio;
const build = path.resolve(__dirname, '../../.build/chess');
const out = path.resolve(__dirname, '../art');

// Freeze the order of the painted originals so a roster change cannot relabel them.
const items = [
  'ink quill prism leaf plate drop twin firepen eclipse',
  'fruit crest seal wings arc boots fan clock crown',
  'staff lantern book heart jade chalice citadel bell spring'
];
assert.deepEqual(items.join(' ').split(' '), C.itemIds);

// Measured boundaries, right and bottom exclusive. The lower two rows vary
// considerably in height. Trim spare background where the silhouette allows.
const itemRows = [[0,417,835,1254], [0,391,783,1254], [0,418,799,1254]];
const trim = { // extra left, top, right, bottom
  boots: [21,0,5,0], arc: [12,0,14,0], fan: [0,23,0,3],
  clock: [0,0,0,53], crown: [0,0,0,53], chalice: [18,0,19,0],
  heart: [10,0,10,0], spring: [0,0,0,12]
};

async function original(name, w, h) {
  const source = sharp(path.join(build, 'art', name + '.png'));
  const {width, height} = await source.metadata();
  assert.deepEqual([width, height], [w, h], name + ' original changed');
  return source;
}

async function save(pipeline, stem, width, height) {
  const file = path.join(out, stem + '.webp');
  const rgb = {width, height, channels: 3};
  const pixels = await pipeline.removeAlpha().raw().toBuffer();
  assert.equal(pixels.length, width * height * 3, stem);
  // Lossless RGB avoids chroma subsampling around saturated magic and fine lines.
  await sharp(pixels, {raw: rgb}).webp({lossless: true, effort: 5}).toFile(file);
  const {data, info} = await sharp(file).raw().toBuffer({resolveWithObject: true});
  assert.deepEqual([info.width, info.height, info.channels], [width, height, 3], stem);
  assert(data.equals(pixels), stem + ' failed WebP round trip');
  return file;
}

async function slice(group, sheets, xs, ys, gap, width, height) {
  await fs.mkdir(path.join(out, group), {recursive: true});
  const files = [];
  for (const [i, sheet] of sheets.entries()) {
    const rows = ys[i];
    const source = await original(group + '-' + i, xs.at(-1), rows.at(-1));
    for (const [j, id] of sheet.split(' ').entries()) {
      const x = j % (xs.length - 1), y = Math.floor(j / (xs.length - 1));
      const [l,t,r,b] = trim[id] || [0,0,0,0];
      const left = xs[x] + gap + l, top = rows[y] + gap + t;
      const region = {left, top, width: xs[x+1] - gap - r - left, height: rows[y+1] - gap - b - top};
      // Extract before resampling so the filter never samples another tile.
      const tile = source.clone().extract(region).resize(width, height, {
        fit: 'fill', kernel: sharp.kernel.lanczos3
      });
      files.push(await save(tile, group + '/' + id, width, height));
    }
  }
  return files;
}

async function contactSheet(groups) {
  // Proof from the decoded game assets. Check all atlas positions.
  const width = 1704;
  let top = 22;
  const layers = [], labels = [];
  function label(x, y, text, size, color, anchor = 'start') {
    labels.push(`<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" fill="${color}">${text}</text>`);
  }
  for (const {title, files, records, cols, w, h} of groups) {
    const pitch = (width - 48) / cols;
    label(30, top + 32, title, 27, '#f7d692');
    top += 54;
    for (const [i, file] of files.entries()) {
      const id = path.basename(file, '.webp'), entry = records[id];
      const left = 24 + i % cols * pitch + (pitch - w) / 2;
      const input = await sharp(file).resize(w, h, {fit: 'contain', background: '#101521'}).png().toBuffer();
      layers.push({input, left, top});
      label(left, top + h + 26, entry.name, 19, entry.color || '#ffffff');
      label(left + w, top + h + 26, id, 17, '#bac7d8', 'end');
      if ((i + 1) % cols === 0) top += h + 46;
    }
    top += 10;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${top}"><g font-family="Microsoft YaHei, sans-serif">${labels.join('')}</g></svg>`;
  layers.push({input: Buffer.from(svg), left: 0, top: 0});
  await sharp({create: {width, height: top, channels: 3, background: '#101521'}})
    .composite(layers).jpeg({quality: 95, chromaSubsampling: '4:4:4'})
    .toFile(path.join(build, 'art-check.jpg'));
}

async function main() {
  const icons = await slice('items', items, [0,418,836,1254], itemRows, 3, 192, 192);
  await contactSheet([{title:'水浒卷　装备　27', files:icons, records:C.items, cols:9, w:172, h:172}]);
  console.log('Verified 27 item WebPs');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
