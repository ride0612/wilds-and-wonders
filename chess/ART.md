# 水浒卷 · 角色与美术

UE 5.9 原生版的 [24 套三视图](ue5/Art/Turnarounds)、[双档角色导出](ue5/Tools/export-cast.cjs)和[实机验证](ue5/Docs/QA.md)单独存放。以下网页工具和 GLB 指南适用于 WebView2 与 HTML 版。

## 建模前先定三视图

所有新模型先绘制同一对象的正面、侧面、背面，人物、机甲、异兽、武器和独立场景道具都遵循这一顺序。三视图使用同一站姿、比例、配色和落地基线，完整保留装束、手脚和兵器。作为角色一部分的兵器随全身三视图一起核对握点。独立制作的道具另出三视图。

1. 确认角色身份与时代，整理轮廓、服饰层次和标志物。第一章使用《水浒传》古典小说的好汉，人物绰号及座次以[第七十一回](https://zh.wikisource.org/zh-hant/%E6%B0%B4%E6%BB%B8%E5%82%B3_%28120%E5%9B%9E%E6%9C%AC%29/%E7%AC%AC071%E5%9B%9E)为据。战斗阵营与技能属于游戏改编。
2. 画好三视图后逐个检查左右手、背面的衣襟和束发、兵器所在侧与完整轮廓。例如鲁智深右手持杖，面对观众时杖在画面左侧，背向观众时在右侧。
3. 将审过的角色三视图保存到 `art/turns/<id>.webp`。运行 `node chess/tools/views.cjs --record <id>` 记录尺寸比例、两条空白分界和 SHA-256。运行 `node chess/tools/views.cjs` 检查所有在册角色。脚本能检测缺图、重复、文件更改和明显重叠，持物连贯性仍要看图核实。
4. 通过检查后再制作网格、绑定与动作。先以固定正交相机回看正、侧、背，再用棋盘视角检查剪影、兵器、脚底和血条。导出、渲染检查与单文件打包均会验证三视图记录。
5. 在好汉图鉴中选择「三视图 → 造型对照」。左侧是对应角度的原画，右侧是实际蒙皮模型。换到「实机模型」即可拖动旋转并试招。部分长兵器在棋盘上使用双手迎战姿态。

![鲁智深造型与实机模型对照](screens/art.jpg)

## 资源位置

| 资源 | 位置 |
| --- | --- |
| 好汉设定、原著小传 | [人物表](src/roster.js)、[小传](src/annals.js) |
| 24 套三视图与分区 | [造型原画](art/turns)、[记录](src/turns.js)、[生成说明](tools/turns-prompts.json) |
| 24 张招募卡与透明立绘 | [招募](art/heroes)、[立绘](art/speakers)、[卡图制作](tools/heroes-prompts.json)、[立绘制作](tools/speakers-prompts.json) |
| 当代人物与十二幅剧情场景 | [剧情美术](art/story)、[现代角色](tools/modern-prompts.json)、[场景制作](tools/scenes-prompts.json)、[书页与竹筒](tools/ink-prompts.json) |
| 归航纪念画 | [三条路线](art/epilogue)、[绘制记录](tools/epilogue-prompts.json) |
| 棋盘、封面、标题与装备 | [场景和图标](art)、[绘制记录](tools/art-prompts.json) |
| 游戏模型与动画 | [建模脚本](src/figures.js)、[实机三视图](art/rigs)、[轻量棋子](art/pawns)、[战斗动作](art/cels) |

场景、插画与立绘使用图像生成工具绘制、复核和修订。现代主角与方晴、沈岚延续原项目设定。仓库包含游戏使用的最终图像和绘图记录。重建游戏不需要找回生成工具的临时 PNG。

参考[素材工具的资源分类](https://github.com/Zker67/lol-material-tool)安排卡面、角色、场景和图标的独立存放。水浒卷没有打包《英雄联盟》或《云顶之弈》的角色、模型、界面及音效。

## 从上棋盘看得清的东西开始

先选本轮最难的一位好汉，把需要看清的标志、持物接触点和动作写下来。用同一名角色走完整个流程，再选身量或职业明显不同的第二位。若近景、商店小图和实战中有一处看不清，先改当前试样。不能靠扩阵容、加粒子或多跑测试来判断造型是否过关。

- 近景先关掉发饰、头发和高光，看正脸与侧脸的眼鼻、下巴和指节。换回完整材质，逐角核对三视图。图鉴里「实机模型 → 近看」可以拖动视角，切换动作时仍跟随头部。
- 招募卡实际缩到约 106 像素宽，保留价格、持有量、名号和羁绊。再从敌我两个方向检查棋子，包括低配预渲染图。林冲的斗笠要露出眼睛，燕青的川弩从背后也要认得出。
- 从待机、走动到普攻、施法、退场连续看。检查握点、弩箭离弦、刀光起点和落地时刻。骨骼和导出的数值检查只验证技术约束。造型是否讨人喜欢、初见能否读懂，都要另外记录。
- 记录第二位真正复用的部分、要重做的部分和可核对的工时。缺少账单时只给出测量范围。并行任务的耗时不能直接相加。

### 一场可以复查的战斗

在项目根目录运行 `node chess/tests/portrait-review.cjs`。输出在 `.build/chess/portrait-review/`，包括近看、带字小卡、动作和战斗截图。附带的 `checkpoint.json` 保存双方、商店、装备和随机种子。`replay.json` 来自游戏本身的战斗规则。脚本使用独立的离线浏览器，不写入玩家存档。

同一组二星好汉，林冲、阮小七、燕青对鲁智深、武松、孙二娘。种子为 `20261218`。先逐条核对从快照复演的事件，再对照 7.20 秒起手、7.54 秒命中前、7.55 秒首次退场和 8.64 秒的残局。比较站位时，只在副本里换位置，其他条件不动。重复复演仍算一份样本，不能用这组画面推断真人胜率或修改价格。

加上 `--frames` 可输出图鉴和回放的 24 帧/秒对照素材。另用下面的命令制作[有声战斗实机](https://github.com/ride0612/wilds-and-wonders/releases/download/v1.6.0/Shuihu-Preview.mp4)。两组阵容均由实机生成，含原速和半速片段。声音按同一组事件通过 Web Audio 输出。逐帧导出不能用于测量实时性能。按[动作与特效复查](MOTION.md)单独记录帧间隔。v1.6.0 的接招、打断、切速和镜头复测见[战斗动作复查](FLOW.md)。首次观看的可读性还要请没看过答案的人在隐藏战报后辨认谁打了谁。

```sh
node chess/tests/action-film.cjs
ffmpeg -framerate 60 -i .build/chess/film/frame-%05d.jpg -i .build/chess/film/audio.wav -c:v libx264 -crf 16 -preset fast -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -vf "scale=in_color_matrix=bt601:out_color_matrix=bt709:in_range=full:out_range=tv" -c:a aac -b:a 224k -movflags +faststart -shortest Shuihu-Preview.mp4
```

## 模型再生成

在项目根目录执行以下命令。图像工具需要 Sharp，浏览器测试需要 Playwright 和本机 Chrome。

```sh
node chess/tools/views.cjs
node chess/tools/stone.cjs --check
node chess/tools/relief.cjs
node chess/tools/relief.cjs --check
node chess/tests/figures.cjs
node chess/tests/figures.cjs --detail
node chess/tests/figures-render.cjs
node chess/tests/figures-render.cjs --turns
node chess/tests/figures-render.cjs --poses
node chess/tests/figures-render.cjs --gallery
node chess/tests/figures-board.cjs
node chess/tools/pawns.cjs
node chess/tools/cels.cjs
node chess/tools/cels.cjs --check
node chess/tests/cel-motion.cjs
node chess/tests/court-study.cjs
node chess/tests/grounded.cjs
node chess/tests/tailoring.cjs
node chess/tests/portrait-form.cjs
node chess/tools/export-models.cjs
node chess/tests/export-models.cjs
node chess/tests/export-models-blender.cjs
```

先用 `node chess/tools/cels.cjs wolf moon` 检查不同持物的样片。指定角色时只写入 `.build/chess/cels/`，不覆盖游戏文件。不指定角色时重绘 24 人前、侧、后三个角度的战斗动作。每个角度含 82 个骨骼姿态，工具同步保存脚底原点、武器握点与尖端。修改动作、网格或着色器后要重新生成，打包时会核对输入和输出。轻量版备战仍用小静帧，以便动作图解码时保留可见的棋子。

改动角色形体后要重算衣纹与遮挡数据，打包会核对每个模型的顶点、关节索引和三角面。只有重新绘制棋盘或改变取景位置时才需运行 `node chess/tools/stone.cjs` 更新颜色采样。上阵试景、影子落点、同角度对照及 v1.5.0 的实测过程见[棋盘与人物](COURT.md)。

普通对局和九对九演武使用轻量蒙皮，图鉴、导出的 GLB 和高画质三对三演武使用精细版。两者关节命名和动作时序一致。精细版人物会放低下巴，细分眼睑、眉毛、手指、织纹和金工。普通棋盘中角色会稍微抬头，燕青还会把弩移到身侧。

GLB 导出到 `.build/chess/models/`。Blender 测试使用 PATH 中的 `blender`，也可设置 `BLENDER_EXE`。每位好汉包含待机、行走、普攻、施法、胜利和倒地六个动作。标准 glTF 使用线性顶点色。游戏有额外的光泽与轮廓光，Blender 材质预览会有色调差异。

制作时参考了 [Dumble 的工具清单](https://x.com/Y0urDumble/status/2133611052323541323)，将相关方法用于实际验收。骨骼握持参考 [Babylon.js 的双节骨骼控制](https://github.com/BabylonJS/Babylon.js/blob/master/packages/dev/core/src/Bones/boneIKController.ts)，固定角度检查和 Blender 导入复核参考 [Blender MCP](https://github.com/ahujasid/mcp-for-blender) 的工作方式。运行游戏无需安装这些工具。
