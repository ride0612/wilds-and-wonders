# 水浒卷 · 战斗动作与特效复查

v1.4.0　[有声实机](https://github.com/ride0612/wilds-and-wonders/releases/download/v1.4.0/Shuihu-Preview.mp4)　·　[同步对照页](https://github.com/ride0612/wilds-and-wonders/releases/download/v1.4.0/Shuihu-Compare.html)　·　[日语操作说明 / 日本語の操作説明](README.md#演武場と観戦)

## 先看这三处

1. 大厅选「演武场 → 夜渡交锋」，点「慢看名场面」。7.20 秒武松起手，燕青在 7.40 秒放弩，7.55 秒武松的双刀击败燕青。暂停后按逗号或句号，每次移动 1/60 秒。点武松可以独立跟拍。
2. 在「火照连营」看左下方。公孙胜在 2.35 秒击晕武松，武松这一招没挥完。冷光照到周围的人与地面，半空中的箭仍在飞。九对九的这段与三对三有不同的结局。
3. 三对三拖到 24.40 秒，点林冲。看他跨步转腰，长枪划出雪弧。24.75 秒，鲁智深和武松一起倒下。按 `C` 解除单人跟拍，按 `H` 查看剩余血量。

[![夜渡交锋](https://raw.githubusercontent.com/ride0612/wilds-and-wonders/v1.4.0/chess/screens/duel.jpg)](https://github.com/ride0612/wilds-and-wonders/releases/download/v1.4.0/Shuihu-Preview.mp4)

## 哪些地方返工了

- **步法。** 连走几格时，旧版每到格心都会减速。现在相邻路径共用切线，步幅跟着已走过的距离变化。根据靴底与髋部的位置解算腿部关节，起步、转身、落步有不同的重心变化。
- **出招。** 先让前脚落稳，再转腰和推肩。武松左右手错峰挥刀，林冲与鲁智深的长兵器各有握点与路径。燕青的弩弦、箭杆、手腕和后坐共用同一个释放时刻。发梢、披风和衣摆稍晚回落。
- **命中。** 24 位好汉共用 29 个兵器位置标记。每帧从骨骼投影得到握点和尖端，校准刀光、槊风和飞行起点。武器蓄光、受击轮廓光和脚下反光共用棋盘坐标。战斗中的击退感来自姿势，棋格和碰撞判定不变。
- **被打断。** 固定九对九有 6 次攻击或施法在释放前被击晕或退场。动作在 155 毫秒内卸力，未发出的攻击光效在 105 毫秒内收住。回放只对早于释放时刻的明确打断做此处理，同一模拟刻内的先后关系不另作推断。已经离手的飞行物继续飞。
- **声音。** 近战破风领先接触约 100 毫秒，箭声跟随离弦，金属碰撞、护盾与重击用不同音色。立体声声像跟随镜头内的发声位置。暂停或拖动时间线不补发旧音效。短时间内声音密集时继续沿用混音器的声部上限。
- **多人可读性。** 在固定九对九样本中，14 人在 1.75 至 2.35 秒内先后开始施法，涉及 9 类特效。战斗面板优先保留击败提示，画面同时最多出现 4 条技能名和 13 条数值。演武场把战况移到底栏。关闭动态效果后，保留方向与命中提示，移除连续的光带和粒子。轻量 2D 使用预渲染棋子。
- **卡顿。** 旧版首位角色退场时会编译第二套材质程序。现用同一程序完成实色与淡出，首个模型挂载后即提交编译请求。护盾沿用柔光的渐变绘制方式。进度条不再强制创建独立的动画合成层。

## 外部资料与采用范围

部分 X 原帖的直接访问受限，下面保留原帖、能核对正文或链接的公开索引以及仓库版本。下载的参考文件保留在开发目录。发布包中的动作、粒子与音色均由本项目实现。未运行下载的示例程序，也没有导入第三方角色、美术、动作数据库或网络服务。

| 作者与公开记录 | 下载和阅读的仓库 | 项目中的处理 |
| --- | --- | --- |
| [Techartist 的 X 帖](https://x.com/techartist_/status/2131073244853936360) · [公开索引](https://aigamehot.com/items/hi8pf2ezpjoevs29he3biyals) | [Moth Lantern Game VFX](https://github.com/iamtechartist/moth-lantern-game-vfx/tree/9a7c94aa60915d2f0de02f341ccad9b8ca3fa8ca)，MIT。查阅演出、特效、角色与声音模块 | 用出手和命中事件协调局部投光、余势与音色 |
| [Verekia 的 X 帖](https://x.com/verekia/status/2019088785318043687) · [仓库回复](https://x.com/verekia/status/2019089055536099404) · [讨论串索引](https://mobile.twstalker.com/verekia/status/2019088785318043687) | [Three-VFX](https://github.com/mustache-dev/Three-VFX/tree/c5533097adbccf22b4701f2f2527fb2fec951bd1)，MIT。查阅拖尾和曲线取样 | 用回放时间控制光带宽度、亮度和尾端收束，保证拖动后能复现 |
| [Mirza Beig 的 X 帖](https://x.com/TheMirzaBeig/status/1487397967204130819) · [公开嵌文](https://halisavakis.com/technically-art-issue-120-21-01-2022/) | [Anime Speed Lines](https://github.com/MirzaBeig/Anime-Speed-Lines/tree/77463647b5afa0af76ee7197fd9281f5385b498e)，Unlicense | 在撞击点沿受力方向展开短促速度线，控制覆盖面积 |
| [Solen 的 X 帖](https://x.com/Solenxp/status/2131368220024025567) · [公开索引](https://aigamehot.com/items/j9w4vqmembt2abqwscrmjjs70) | [Wiggle 2](https://github.com/shteeve3d/blender-wiggle-2/tree/02c4f0f1175cff5a6798229e0a5383dfe00f1221)，GPLv3。只读功能说明和许可，未安装插件 | 用独立的时间曲线控制衣摆、披风和发梢跟随，根部固定 |

另读了 [Hiroyuki Akasaki 的姿势衔接实验](https://github.com/akasaki1211/MuscleInertialization/tree/21b67c29f345438a911ceefd9dd6060d141c84c9)与 [Daniel Holden 的 Motion Matching 代码](https://github.com/orangeduck/Motion-Matching/tree/57b7250e0d34a4e456a34d47e24c2f05fdcc711e)，两者代码采用 MIT 许可。重点看关节空间、脚底接触及惯性回弹。移植到水浒卷时用可倒带的动作曲线自行求值。

![林冲在 24.75 秒横扫](https://raw.githubusercontent.com/ride0612/wilds-and-wonders/v1.4.0/chess/screens/snowcut.jpg)

## 固定样片与验收范围

沿用[已经核对过的角色三视图和骨架](ART.md)。本轮没有新增造型和独立道具。先做林冲，再换身量和职业不同的燕青，最后处理双刀。以下是 2026-12-18 的 UTC 样片记录，包含同时进行的工作和测试等候，不能折算为个人工时。

| 样片 | 首次观察与复查 | 复用与返工 |
| --- | --- | --- |
| 林冲 | 07:50:53 至 07:55:46 | 沿用杆骨与握点，重做落脚、转髋与回摆，调整枪身切过胸前的问题 |
| 燕青 | 07:55:49 至 07:58:25 | 沿用步法和躯干层，调整弩托贴头、肘部外展和离弦后的卸力 |
| 武松 | 07:59:44 至 08:02:37 | 调整左右腕先后与双刀高低，复核不同受击状态 |
| 全体 | 08:10:56 起复拍，08:18:57 动作定版 | 核对近景、带价格和羁绊的商店小卡、实战镜头与倒地动作。另用 106 CSS 像素卡面复查林冲和燕青 |

**技术检查。** 棋盘模型和图鉴模型各采样 6,632 个姿势。24 个 GLB 共 144 段动作，独立解码核对 14,128,506 个顶点样本。Blender 5.3.1 实际导入 24 个文件并核对 45,222 个顶点样本。测试武器投影、倒带、打断、触屏模拟、回放结算和旧版存档兼容。

**画面检查与局限。** 制作过程检查了双手、落点、刀光、头顶与脚底是否在画面内。九对九按 60 Hz 取样，排除胜利跳跃后，角色最低点在地面上下约 −0.010 至 +0.020 个模型单位，标准高度 1.65。倒地时仍可能有轻微穿地。未做真人首次游玩调查和实体手机性能测试。

## 实时性能复测

Windows，Chrome 159 无头模式，ANGLE 报告 AMD Radeon RX 9070 XT / D3D11，1600 × 900，DPR 1，高画质，原速。每个版本、每个阵容单独启动浏览器，先完整回放一次，再复播一次。记录相邻动画回调的间隔，单独记录从恢复播放到第一个回调的等候。暂停时另取固定帧和屏幕坐标。视频帧率与显示器实际出帧均不能由此推算。

| 阵容与版本 | 首播间隔 P95 | 首播最长间隔 | 首播大于 20 毫秒 | 复播最长间隔 | 从恢复到首回调 | 准备阶段最慢一次绘制 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 三对三 v1.3.0 | 12.0 ms | 143.2 ms | 8 次 | 12.7 ms | 10.1 ms | 37.9 ms |
| 三对三 v1.4.0 | 12.0 ms | 13.9 ms | 0 次 | 17.2 ms | 70.6 ms | 8.7 ms |
| 九对九 v1.3.0 | 12.0 ms | 108.4 ms | 4 次 | 12.6 ms | 5.9 ms | 40.5 ms |
| 九对九 v1.4.0 | 12.0 ms | 12.8 ms | 0 次 | 12.8 ms | 10.9 ms | 14.0 ms |

首位退场时，三对三模型提交峰值从 28.9 降至 0.5 毫秒，九对九从 26.2 降至 0.8 毫秒。新特效有处理成本，首播全程每帧平均绘制耗时分别从 0.736 增至 0.902 毫秒、从 1.302 增至 1.416 毫秒。三对三有一次首回调等候 70.6 毫秒，创建 WebGL 上下文也可能需要额外时间。表格只描述这台机器上的这次测量。早一轮迭代同样进行完整对照，当时旧版两场合计有 15 次超过 20 毫秒，新版为 0 次。

每 1/60 秒在常规棋盘上记录武松的投影。三对三 6 至 9 秒内，右手最大相邻位移从 45.49 降至 24.98 像素，第一把刀尖从 103.51 降至 49.16 像素。九对九 0.75 至 3.75 秒内，刀尖从 98.72 降至 48.39 像素。左脚跨步幅度有所增加。这些数据用于定位突兀的关节变化，不能代替对动作力度和观感的判断。

## 复现

两场均使用种子 `20261218`，固定阵容见[三对三](tests/three-v-three.cjs)与[九对九](tests/crowd-fixture.cjs)。以下 SHA-256 对完整战斗记录的 JSON 计算。不同速度、画质、机位或重新回放仍属同两个样本。本轮未调整胜负、攻击力、费用或羁绊规则。

| 阵容 | 事件数 | 模拟时长 | 记录 SHA-256 |
| --- | ---: | ---: | --- |
| 三对三 | 720 | 28.85 秒 | `ede6cfee4540bb43bc8cae6f29ec616418bb28311c70e68405fbaccc18d9f6e7` |
| 九对九 | 1293 | 17.20 秒 | `def6f6e13efc6f88102b4ecf10a0ea7d571f11e447f69f1c4714e425232b49f7` |

下面的复现命令对应 [v1.4.0 源码](https://github.com/ride0612/wilds-and-wonders/tree/v1.4.0)，本版的双语图册和五景取样见[棋盘与人物](COURT.md)。从该版本的仓库根目录执行。`old/chess/index.html` 指向单独展开的 v1.3.0 源码。测试需要本机 Chrome、Playwright，视频编码还要 FFmpeg。对照页的同一视频帧包含两个版本，截取相同棋盘区域。轻功落步一段使用相同的向下平移。合成时不插帧，不额外绘制特效。有声视频另用[实机导出流程](ART.md#一场可以复查的战斗)生成。

```sh
node chess/tests/battle-playback.cjs
node chess/tests/martial-motion.cjs
node chess/tests/martial-motion.cjs --detail
node chess/tests/ink-effects.cjs
node chess/tests/theatre.cjs
node chess/tests/action-load.cjs old/chess/index.html chess/index.html --from-start --trials=2 --shots --track
node chess/tests/action-compare.cjs old/chess/index.html chess/index.html
ffmpeg -framerate 60 -i .build/chess/comparison/before/%04d.jpg -framerate 60 -i .build/chess/comparison/after/%04d.jpg -filter_complex "[0:v][1:v]hstack=inputs=2,scale=in_color_matrix=bt601:out_color_matrix=bt709:in_range=full:out_range=tv" -c:v libx264 -crf 15 -preset fast -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 -movflags +faststart -g 24 -an .build/chess/comparison/Duel.mp4
node chess/tools/compare.cjs
node chess/tests/compare-page.cjs .build/chess/comparison/Shuihu-Compare.html
```
