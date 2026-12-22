'use strict';

// Import only the 27 equipment icons from .build/chess/items-water.
// Pass --preview to check the decoded assets before replacing the game icons.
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
const build = path.resolve(__dirname, '../../.build/chess/items-water');
const out = process.argv.includes('--preview') ? build : path.resolve(__dirname, '../art');

// Freeze the order of the painted originals so a roster change cannot relabel them.
const items = [
  'ink quill prism leaf plate drop twin firepen eclipse',
  'fruit crest seal wings arc boots fan clock crown',
  'staff lantern book heart jade chalice citadel bell spring'
];
assert.deepEqual(items.join(' ').split(' '), C.itemIds);

// Measured boundaries, right and bottom exclusive. The lower two rows vary
// considerably in height. Trim spare background where the silhouette allows.
const itemRows = [[0,417,809,1254], [0,390,795,1254], [0,418,795,1254]];
const trim = { // extra left, top, right, bottom
  plate: [13,0,7,0], twin: [0,6,0,2], eclipse: [0,13,0,14],
  fruit: [3,0,19,0], crest: [14,0,14,0], arc: [13,0,0,0],
  fan: [0,14,0,0], crown: [0,5,0,3], chalice: [15,0,18,0],
  jade: [15,0,10,0], heart: [12,0,8,0], citadel: [0,19,0,18],
  bell: [0,0,0,33], spring: [0,21,0,18]
};

async function original(name, w, h) {
  const source = sharp(path.join(build, name + '.png'));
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
      // The isolated revision restores the seven stars on the hourglass.
      const crop = id === 'clock' ? sharp(path.join(build, 'clock.png')) : source.clone().extract(region);
      const tile = crop.resize(width, height, {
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
      for (const [offset,size] of [[0,55],[68,42],[124,17]]) {
        const small = await sharp(file).resize(size,size).png().toBuffer();
        layers.push({input:small, left:left+offset, top:top+h+40});
      }
      if ((i + 1) % cols === 0) top += h + 118;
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
  await contactSheet([{title:'水浒卷　装备图鉴　　27 件　　/　　合成表 55 px　·　背包 42 px　·　棋盘 17 px', files:icons, records:C.items, cols:9, w:172, h:172}]);
  console.log('Verified 27 item WebPs');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
