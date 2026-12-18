/* Create a review directory. Each name groups the original design, the
 * orthographic proof made with the actual rig, and the animated GLB. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
require('./views.cjs')();
const C=globalThis.Folio,base=path.resolve(__dirname,'../../.build/chess'),out=path.join(base,'model-pack');
const root=path.resolve(__dirname,'..');
fs.mkdirSync(out,{recursive:true});
const index=[];
for(const id of C.ids.slice().sort((a,b)=>C.heroes[a].seat-C.heroes[b].seat)){
  const h=C.heroes[id],label=String(h.seat).padStart(3,'0')+'-'+h.name+'-'+h.title;
  const dest=path.join(out,label);fs.mkdirSync(dest,{recursive:true});
  const file=path.join(base,'models',id+'.glb'),bytes=fs.readFileSync(file);
  assert.equal(bytes.toString('utf8',0,4),'glTF');
  const desc=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  assert.equal(desc.animations.length,6);assert.equal(desc.skins.length,1);
  const copy=(from,to)=>fs.copyFileSync(from,path.join(dest,to));
  copy(path.join(root,'art/turns',id+'.webp'),'01-造型三视图.webp');
  copy(path.join(base,'figures',id+'-turn.png'),'02-模型正侧背.png');
  copy(file,label+'.glb');
  copy(path.join(root,'art/heroes',id+'.webp'),'03-招募卡面.webp');
  copy(path.join(root,'art/speakers',id+'.webp'),'04-对话立绘.webp');
  index.push({id,name:h.name,seat:h.seat,title:h.title,design:h.art,folder:label,source:C.turns[id].sha256,
    bones:desc.skins[0].joints.length,animations:desc.animations.map(a=>a.name)});
}
assert.equal(fs.readdirSync(out,{withFileTypes:true}).filter(d=>d.isDirectory()).length,index.length);
fs.writeFileSync(path.join(out,'目录.json'),JSON.stringify(index,null,2)+'\n');
fs.writeFileSync(path.join(out,'先读我.txt'),[
  '绝不认书 · 水浒卷      第一章　梁山夜渡',
  '',
  '每一位好汉的目录按梁山座次、姓名、绰号命名。',
  '01 是建模所用的正、侧、背造型图。02 是游戏骨骼在正交相机下的实机渲染。',
  '03 和 04 是该角色的商店卡面与剧情对话立绘。目录.json 列出人物设计和工程中的资源名。',
  '',
  '模型使用图鉴的近景细节，战斗棋子共用骨架，纹饰和发束经过简化。燕青的弩弦和弩箭随动作变化。',
  '在 Blender 里通过「文件 → 导入 → glTF 2.0」选择 .glb。无需手动改变缩放。',
  '在材质预览中看顶点色。动作编辑器中有六个动作。',
  'Idle 待机 / Walk 行走 / Attack 普攻 / Cast 施法 / Victory 胜利 / Death 倒地',
  '',
  '实机以战斗姿态待机，部分长兵器改为双手斜持。动作采样频率 60 Hz，补有命中关键帧。',
  'COLOR_0 为标准线性顶点色，_FOLIO_LINEAR 保留超出标准范围的亮度。',
  '_LACQUER 是光泽与发光参数。_SHELTER 两通道分别表示上方遮蔽和肤色区域。',
  '衣褶和饰物的局部阴影已写入顶点色。标准 GLB 查看器使用各自的环境光，游戏内的五景反光与笔触需实机查看。',
  '在游戏大厅打开好汉图鉴，可查看造型对照，或在实机模型页拖动、旋转和试招。',
  '',
  '日本語　『絶不認書』水滸の巻　第一章「梁山夜渡」',
  '',
  '各フォルダー名は梁山泊の席次、姓名、あだ名の順です。',
  '01 は制作前の設定三面図、02 はゲーム内モデルを正面・側面・背面から平行投影した画像です。',
  '03 は雇用カード、04 は会話用の立ち絵です。各人物の設定と ID は 目录.json に収録しています。',
  '収録モデルは図鑑の拡大表示用です。盤上の駒は同じ骨格で装飾と髪を簡略化しています。燕青の弩の弦と矢も動きます。',
  'Blender で「ファイル → インポート → glTF 2.0」を選び、.glb を読み込みます。倍率は変更不要です。',
  '色はマテリアルプレビューで、次の 6 種類の動作はアクションエディターで確認できます。',
  'Idle 待機 / Walk 歩行 / Attack 通常攻撃 / Cast 技 / Victory 勝利 / Death 戦闘不能',
  'ゲーム内では戦闘姿勢を取るため、長い武器を両手で斜めに構える駒もあります。',
  '動作は毎秒 60 サンプルで、攻撃が当たるフレームにもキーを追加しています。',
  'COLOR_0 は線形色の頂点カラー、_FOLIO_LINEAR は通常の範囲を超える輝度、_LACQUER は光沢と発光の情報です。',
  '_SHELTER の2チャンネルには頭上からの光の遮蔽率と肌のマスクが入っています。',
  '標準の GLB とゲーム内では照明が異なるため、色の見え方に差があります。',
  'ゲームの「好汉图鉴」で「造型对照」を開くと設定画と比較できます。「实机模型」で駒を回して技を確認できます。',
  ''
].join('\r\n'));
console.log('Bundled',index.length,'animated GLBs and',index.length*4,'pictures');
