# 绝不认书 · 水浒卷

**第一章　梁山夜渡**

临江市，旧书店打烊。杜叔隔着后门喊你的小名。楼梯上，杜叔拄着拐杖，也喊了你一声。

你是值晚班的大学生。寂蚀群入侵后，方晴与沈岚把你接入折页计划。翻到梁山排定座次之后，你要追查一艘空船为何还能领到八文钱。归航时，你只能邀请一位自愿同行的好汉。

[下载 Windows 版](https://github.com/ride0612/wilds-and-wonders/releases/download/v1.0.0/Shuihu-Windows-x64.zip) · [下载单文件离线版](https://github.com/ride0612/wilds-and-wonders/releases/download/v1.0.0/Shuihu-Offline.html) · [下载模型与三视图](https://github.com/ride0612/wilds-and-wonders/releases/download/v1.0.0/Shuihu-Models.zip)

![水浒卷大厅](screens/title.jpg)

## 从这里开始

- **Windows**　解压整个压缩包，双击 `绝不认书-水浒卷.exe`。需要 Windows 10 或 11 x64 及 Edge WebView2 运行时。好友房所需的 Node.js 已随包提供。
- **离线单文件**　下载 `Shuihu-Offline.html`，在新版 Edge 或 Chrome 中打开。无需安装游戏或启动服务器。建议固定文件位置，使用同一浏览器继续游戏。
- **源码**　将仓库下载解压后，直接打开 `chess/index.html`。也可以从原大厅右上角进入水浒卷。原版与新卷存档分开。
- **低配置设备**　在设置里选择轻量 2D。没有 WebGL 2 的设备会回退到同一批模型的预渲染图。触屏设备建议横屏。

## 玩法

| 入口 | 内容 |
| --- | --- |
| 梁山夜渡 | 选择男女主角。四幕十二战，三次途中抉择和一次归航邀请。落败可以保留队伍重试 |
| 八人会武 | 与七位电脑棋手共用牌池。买棋、升星、搭配羁绊和装备，争夺最后一个席位 |
| 好友同局 | 私人局域网内最多八人，空席由电脑补齐。支持原标签页重连、离席接管和重开 |
| 好汉图鉴 | 24 位梁山好汉，12 种羁绊、27 件装备、22 项强化。查原著小传、技能数值、推荐装备和模型 |
| 我的战绩 | 最近 30 场的阵容与名次。通关后解锁归航手记，可按回目重读自己走过的路线 |

![旧书店的雨夜](screens/story.jpg)

### 第一场战斗

1. 选择「梁山夜渡」，翻开第一页。点击对话框翻页，跳读会停在下一个抉择。
2. 进入备战后，买下商店里的两名鲁智深，和场上的鲁智深合成二星。
3. 将铁壁放在靠近敌人的前排，神射放在后排。拖动好汉布阵，把左下角的装备拖给好汉。也可先点装备再点目标。
4. 按空格开战。右侧可以切换伤害、承伤、治疗和护盾统计，战报中可以重播。
5. 商店出现想要的牌而钱不够时可以锁店。每留 10 金币多收 1 金利息，最多 5 金。升级可提高上阵人数。

![第一战备战](screens/first.jpg)

| 操作 | 快捷键 |
| --- | --- |
| 招募商店第 1 至 5 格 | 1 至 5 |
| 刷新、买经验、锁店 | D、F、L |
| 自动补位、出售所选好汉 | Q、E |
| 开战或暂停、变速、跳至战报 | 空格、T、S |
| 查看详情 | 鼠标右键或触屏长按 |
| 打开图鉴、静音、全屏、返回 | Tab、M、F11、Esc |

![聚义选将](screens/draft.jpg)
![火船上的交锋](screens/strike.jpg)

### 好友开房

在可信任的私人局域网内，房主从 Windows 大厅点「好友同局 → 在本机开房」，或双击 `联机开房.cmd`。先在自动打开的浏览器里输入昵称入座，再复制邀请链接发给好友。所有人都入座后开局。整局保留开房窗口，结束后按 Ctrl+C 关闭。局域网房间使用 HTTP，没有公网匹配。详见[房间与连接说明](lan/CONTRACT.md)。

### 保存进度

剧情和会武各自自动保存一局。三位同行者分别保留最近一次通关的归航手记，战绩列表滚动后仍可阅读。浏览器版与 Windows 桌面版的存档分别保存在本机，清空应用或浏览器数据会影响进度。房间进度仅在开房期间有效。

![风雪棋盘](screens/snow.jpg)
![实机模型](screens/gallery.jpg)

## 开发与复核

原画、三视图、蒙皮模型与六段动画的制作方式见[美术工作流](ART.md)。对局和存档格式见[运行机制](ENGINE.md)。Three.js 许可见 [THREE-LICENSE.txt](vendor/THREE-LICENSE.txt)，桌面依赖见[第三方声明](../THIRD-PARTY-NOTICES.txt)。

在项目根目录运行。游戏本身不依赖 npm。构建工具和完整测试另需 Node.js、Sharp、Playwright 及本机 Chrome。Windows 版还需要 64 位 Node.js、PowerShell 7 和 .NET Framework 编译器。

```sh
node chess/tools/views.cjs
node chess/tools/package.cjs
node --test chess/tests/league.test.cjs chess/tests/campaign.test.cjs chess/tests/lan-table.test.cjs chess/tests/lan-server.cjs chess/tests/battle.cjs chess/tests/battle-playback.cjs chess/tests/battle-shuihu.cjs chess/tests/figures.cjs chess/tests/story-script.cjs chess/tests/annals.cjs
node chess/tests/qa.cjs 100 --report
node chess/tests/campaign-balance.cjs 64
node chess/tests/accept.cjs normal
node chess/tests/accept.cjs easy --stress
node chess/tests/reading.cjs release/Shuihu-Offline.html
node chess/tests/journal.cjs
node chess/tests/gallery.cjs
node chess/tests/audio.cjs
node chess/tests/lan-ui.cjs
```

Windows 下运行 `pwsh -File chess/tools/build.ps1` 会在 `release/` 生成单文件与桌面包。首次构建会读取或下载 WebView2 SDK 和对应 Node.js 许可。另需模型包时，先按美术工作流生成模型和三视图，再在构建命令后追加 `-Models`。

本次好友房验收使用同机独立浏览器窗口和回环地址。测试覆盖双席实战、重连、选将、结算、重开和房主移交。八个真人席位的同步另有规则层测试。跨设备连接仍取决于局域网、防火墙和设备设置。
