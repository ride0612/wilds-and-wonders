# 水浒卷 · UE 与离线规则进程

UE 每个游戏实例启动一个本地 Node 子进程。进程按请求依次处理棋局，无监听端口，无浏览器依赖。将以下命令中的目录换成当前游戏专用的绝对路径。开发时在 `chess` 目录执行。

```powershell
node ue5/Content/Folio/Rules/server.cjs "D:\Shuihu\Saved\Rules"
```

启动后由 UE 先发一行 `{"action":"home"}`。每行请求返回一行完整 JSON。输入使用 UTF-8，可用 LF 或 CRLF 换行。输出使用 ASCII 安全的 JSON 字符转义和 LF 换行。读取时必须拼齐整行再解析，大型战斗会跨越多次管道读取。退出时关闭 stdin。动画播放、暂停、调速、拖动时间轴都在 UE 侧处理。

发布时将现有的 `roster.js`、`rules.js`、`combat.js`、`league.js`、`story.js`、`campaign.js`、`tape.js`、`planning.js` 原样放入 `server.cjs` 旁的 `core/` 目录。若无此目录，开发版直接读取 `chess/src/`。

## 请求

字段为 `action` 字符串，`n`、`m` 整数（默认 −1），`id` 字符串（默认空）。全部索引从 0 开始。测试可在 `new` 中指定可选的 uint32 字段 `seed`，缺省使用随机种子。

| action | id | n | m | 效果 |
| --- | --- | --- | --- | --- |
| home | | | | 返回大厅，刷新两个存档的状态 |
| new | story / solo | 0 简单、1 普通、2 困难 | 0 男、1 女 | 新建并写入该槽，默认普通、男 |
| load | story / solo | | | 恢复对应局面，战斗中断则重建整段战斗 |
| exhibit | | 3 或 9 | | 夜渡交锋或火照连营，独立演武 |
| line / skip | | | | 读下一句，或跳到下一选择和场景边界 |
| answer | | 选项 | | 选择剧情分支并发放原作奖励 |
| pick / reroll | | 卡号 | | 选取强化或将领，或重抽一张强化 |
| buy / sell | | 商店位置或己方格位 | | 招募并自动合星，或出售 |
| roll / lock / xp | | | | 刷新商店、切换锁店、购买经验 |
| move | | 己方起始格位 | 己方目的格位 | 移动或换位，含候场 |
| deploy / undo | | | | 自动补位，或撤回可逆操作 |
| equip | | 背包索引 | 己方格位 | 装备，按原规则与已穿戴散件合成 |
| combine | | 背包索引 | 另一背包索引 | 合成两件散件 |
| start | | | | 进入 combat，一次返回全部战斗数据 |
| finish | | | | 结算到 result，回看时则回到原战报或结局 |
| replay | | | | 从 result 或 end 回看，combat 阶段 review 为 true |
| next | | | | 从战报推进到下一阶段，演武返回大厅 |

例子可按行直接发送。

```jsonl
{"action":"new","id":"story","n":1,"m":1,"seed":20261218}
{"action":"skip"}
{"action":"buy","n":0}
{"action":"buy","n":1}
{"action":"equip","n":0,"m":3}
{"action":"start"}
{"action":"finish"}
{"action":"replay"}
{"action":"finish"}
{"action":"next"}
```

## 状态和剧情

回复的 `ok` 表示本次操作是否成功，`msg` 可显示给玩家。非法操作保持原局面。顶层 `phase` 为 home / story / prepare / draft / augment / combat / result / end，`mode` 为 story / solo / theatre，大厅时为空。保持当前阶段直到下一次请求成功。

* `saves.story` 与 `saves.solo` 表示该槽能否继续，`saveInfo` 提供回目、生命、难度、性别和阶段。每次成功动作后调用原作校验，再以同目录临时文件替换 `folio-story.json` 或 `folio-solo.json`。上一份有效文件保留为 `.bak`。主文件损坏时可载入备份，主文件不存在或游戏已结束时不恢复旧备份。演武和回看不写档。两个进程先后修改同一存档时，发现磁盘内容已更新会拒绝旧窗口的修改。
* Windows 短时占用文件时，规则进程对单个受阻的存档操作最多等待 124 毫秒，替换主文件前再次检查磁盘版本。写入失败时继续保留上一步局面和撤销记录，可再次操作。若提示其他窗口已更新，回大厅后重新打开对应存档。
* 每次回复含 `heroIds`、`itemIds`、`heroes`、`items`、`traits`、`traitNames`、`parts`、`augments`。配置按 id 查找，两个有序数组供图鉴使用。大厅数据含 65 个 `points` 棋格及候场中心。
* 局内含 `round`、`title`、`label`、`objective`、`opponent`、`arena`、`hp`、`gold`、`level`、`xp`、`needXp`、`rank`、`wins`、`losses` 等。needXp 表示当前等级的升级总需求，rank 为 0 表示尚未定名次。八人会武的 `players` 包括玩家和七位电脑棋手。
* `shop` 固定五项，售罄时 id 为空，其余含 cost、owned、canBuy。bag 为背包装备对象，perks 为已获得的强化 id，bonds 为阵容羁绊，choices 为强化或选将卡，item 为附赠道具 id，rerolled 为强化是否已换过。undo 表示仍有可撤操作，遵循原作刷新和换回合的限制。
* 剧情用 `story` 对象内的 scene、index、total、name、title、location、text。index 从 0 开始，total 为当前分支已展开的总句数。bg 取 story 目录，epilogue 非空时改取 epilogue 目录。person 为 n 时无立绘，male / female / qing / lan 取 story 目录，其余取 speakers 目录。options 为 {text, reward, rewardName} 数组，非空时必须发送 answer。跳过不能绕开选择。
* `story.history` 是当前场景的只读对白记录，按顺序给出 {name, text} 直到当前句（含）。之前已确认的抉择只显示问题与所选答案，打开记录不发放奖励。
* `result` 含胜负 win / draw、伤害 damage / dealt、奖励 income / xp / loot、淘汰 knockedOut 和每位棋子的 stats。击败列表 `result.kills` 与 `battle.kills` 一致，time 为绝对秒，from / to 为 uid，hero / target 为中文名，skill 为击败来源。

## 棋盘和回放

原作画面为 1600 × 900，`actors` 的 x / y 位于其中的 1600 × 728 棋盘层，原点在左上，向右和向下为正。己方格位 slot 0 至 27 对应 cell 28 至 55，候场 slot 28 至 36 对应 cell 56 至 64。敌方以自身视角编号，cell = 27 − slot。棋格为 7 列、8 行，奇数行右移半格。绘制战斗时 actors 顺序与原始 fighters 完全一致，候场不参与采样。size 已含星级和首领缩放。

若以平面重建原作的透视棋盘，令 d = (y − 156) / 455，横向格距 s = 110.5 + 29.5d。去掉透视后，横向中心坐标为 (x − 800) / s，纵向行号为 8.38 × 1.23d / (1 + 0.23d) − 0.69。以上只适用于前 56 个战斗格。位移高度 lift 独立于地面坐标，原作在投影时将它从 y 减去。yaw 用弧度表示，正下为 0，向右为 π/2，方向由 atan2(Δx, 1.66Δy) 得到。

`battle` 含 fps=60、每单位帧数 count、channels=26、实际交战时间 time、含收尾的总秒数 total、winner（0 己方，1 敌方，−1 平局）、survivors、events、cues、kills 和 frames。frames 使用单个 Base64 字符串，解码为小端 float32 数组。每位角色的数据连续，长度必须为 actors 数量 × count × 26 × 4 字节。

原作每 0.05 秒结算一次，对应三个回放采样间隔。生命、法力、护盾和眩晕以已到达采样点的值为准。若单精度的 t × fps 与最近整数的差小于 0.00025 帧，可先吸附到该整数，避免把恰好命中时的状态读成前一帧。

```text
offset = (actorIndex * count + frameIndex) * 26
 0 x           1 y           2 size         3 lift       4 yaw
 5 walk        6 stridePhase 7 attack       8 cast       9 hit
10 hitLag     11 hitSide    12 hitBack     13 dead      14 win
15 actionWeight             16 chain       17 exchange  18 cutPhase
19 turn       20 land       21 air         22 hp        23 mana
24 shield     25 stun
```

采样采用原作 Tape.seek + motionAt。时间 t 对应 floor(t × fps) 与下一帧，最后一帧钳制到 total。角度按最短弧插值。attack、cast、dead、cutPhase 以 −1 表示未激活，跨越哨兵值时应保留有效相位或按边界切换，避免把休止状态插值成攻击。hit 为 hitImpulse，cast 优先使用 poseCast，让凌振和杨志的弹道在实际命中前出手。stun 为剩余秒数。

* `events` 保留原始事件顺序、时间 t 和字段。move 含 uid、from、to、duration 以及可选 jump。attack / cast 含 uid、target、targets、fx、duration、hit、travel，后两者为相对秒数。
* damage、heal、shield 的 uid 是承受者，source 是施加者，amount 为数值。damage 另含 blocked、kind 和可选 crit。state 含 hp、mana、shield、stun，stun 事件含 duration。death 对应阵亡的 uid，overtime 表示进入加时。
* `cues` 按原事件附加出手和打断时间。index 对应 events 的下标，release 为视觉出手时刻，impact 为预计命中时刻，cut 为打断时刻（正常为 −1）。三者单位都是绝对秒。已被打断的动作应停止蓄力，以实际 damage / heal / shield 事件触发结算反馈。

## 打包前准备与验收

以下命令在 `chess` 目录执行。开发机需要 Node、sharp、Playwright 和本机 Chrome。资源整理脚本从本机 Windows x64 Node 发行目录复制 `node.exe` 和 `LICENSE.txt`，可用环境变量 `SHUIHU_NODE` 指向同时含有这两个文件的目录。此处只列规则、原画和声音，角色、字体与 UE 地图按主工程流程生成。

```powershell
node ue5/Tools/stage-content.cjs
node ue5/Tools/export-audio.cjs
node ue5/Tools/export-audio.cjs --check
& .\ue5\Content\Folio\Runtime\node.exe --test ue5/Tests/rules.test.cjs
```

* `stage-content.cjs` 将八个规则脚本和本地运行时放进 `Content/Folio/Rules/core/` 与 `Content/Folio/Runtime/`，将原作图片转换为 PNG。源规则有更新时重新运行，并在测试中逐字节检查新旧文件是否一致。
* `export-audio.cjs` 在断网的无头 Chrome 页面里用原作 `src/audio.js` 和 OfflineAudioContext 渲染整首曲谱、乐器、混响和音效。四小节预滚让尾音延续到循环起点，单次音效结尾平滑衰减。导出只用开发机上的 Chrome。只检查现有音频时，`--check` 仅用 Node，核对长度、电平、直流偏置与接缝。
* `Content/Folio/Audio/<key>.pcm` 是无文件头的单声道 24000 Hz 有符号 16 位小端 PCM。时长为文件字节数除以 48000。循环配乐为 menu《烟波八百里》、prepare《聚义点兵》、combat《芦荡伏兵》。单次音效为 click、buy、deploy、star、roll、cast、blade、arrow、hit、crit、heal、shield、death、win、lose、strike、cannon、thunder、guard、gong、volley、bolt。
* 独立测试在工作目录下的 `.build/chess/ue5/rules/` 创建测试存档。覆盖中途退出恢复、双槽、升星和装备、战役三条尾声、八人会武夺冠和淘汰，以及两场固定演武的原始摘要和全部 26 通道逐帧对照。复演同一场战斗只用于一致性检查。
* 保留 `Config/DefaultGame.ini` 对 `Folio` 的 NonUFS 打包设置。分发时检查 `Content/Folio` 下包含完整的 Rules、Runtime、Audio、Art 和 Cast 目录，外部进程要能直接打开规则和运行时文件。玩家端无需另装 Node、Chrome 或 Playwright。
