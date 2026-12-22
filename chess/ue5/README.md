# 绝不认书 · 水浒卷　|　Unreal Engine 5.9

[中文指南](../README.md#中文)　·　[日本語ガイド](../README.md#日本語)　·　[Windows x64][game]　·　[实机视频 / プレイ映像][preview]　·　[校验值 / ハッシュ値][hash]

![林冲的风雪山神庙 / 林冲の必殺技](../screens/ue5-duel.jpg)

## 中文

游玩时，将 [Windows 压缩包][game] 完整解压，双击 `Shuihu.exe`。游戏和剧情使用简体中文。棋局在本机运行，离线游玩无需安装 Node.js、浏览器或 UE 编辑器。原生版包括四幕十二战的「梁山夜渡」、与七名电脑对手交锋的「八人会武」和两场固定演武。局域网对战请使用 [v1.6.0](../README.md#与好友开房)，两版存档独立。

- **看人物**　在「好汉图鉴」选中林冲或燕青，进入「观摩招式」。拖动人物转向，选「面部近观」查看眉眼、发束和衣领。鼠标移到人物上，滚轮拉近，中键恢复。切至「三视同屏」核对轮廓，或按「造型稿」查看原画。动作页的金色菱形标出出手点。
- **看战斗**　在三对三「夜渡交锋」中拖到 24 秒附近，点戴斗笠的林冲，滚轮拉近。用逗号和句号逐帧检查出手和受击，右键解除锁定。空格暂停或继续，`C` 切换施法特写，`F` 跟拍战局。九对九「火照连营」可观察技能重叠时的表现。
- **画质和存档**　首次启动检测到至少 6 GiB 独立显存时默认选「精细」，否则使用「标准」。玩家已保存的选择优先。「流畅」关闭施法特写。进度保存在 `%LOCALAPPDATA%\Shuihu\Saved\Rules`。迁移前请退出游戏并复制整个文件夹。下表的验收模式各自使用隔离目录。

## 日本語

[Windows 版][game] をフォルダーごと展開し、`Shuihu.exe` を起動してください。ゲームの表示と物語は簡体字中国語です。対戦処理はローカルで動作し、プレイ時に Node.js、ブラウザー、UE エディターを別途用意する必要はありません。全四幕十二戦の「梁山夜渡」、コンピューター 7 人との「八人会武」、固定編成 2 種類の「演武场」を収録しました。LAN 対戦には [v1.6.0](../README.md#legacy-ja) をお使いください。セーブデータは別々です。

- **好漢を見る**　「好汉图鉴」で林冲か燕青を選び、「观摩招式」へ進みます。ドラッグで回転し、「面部近观」で目元、髪、襟元を確認できます。人物の上でホイールを回して拡大し、中ボタンで元に戻します。「三视同屏」で輪郭を比較し、「造型稿」で原画も確認できます。金色の菱形は技の発動点です。
- **戦闘を見る**　3 対 3 の「夜渡交锋」を 24 秒付近まで進め、笠をかぶった林冲をクリックしてホイールで寄ります。コンマとピリオドで 1 コマずつ移動し、右クリックで追跡を解除します。スペースで一時停止と再開、`C` で発動時のカットイン、`F` で戦況に合わせたカメラ追従を切り替えます。9 対 9 の「火照连营」では技の重なりを確認できます。
- **画質とセーブ**　初回は専用ビデオメモリが 6 GiB 以上なら「精细」、それ以外は「标准」が選ばれます。保存済みの設定が優先されます。「流畅」ではカットインが無効になります。セーブ先は `%LOCALAPPDATA%\Shuihu\Saved\Rules` です。移行時は終了後にフォルダー全体をコピーしてください。検証用の起動モードでは専用の保存先を使います。

## 从源码构建 / ソースからビルド

在仓库根目录用 Windows PowerShell 5.1 或 PowerShell 7 执行。以下使用 UE 5.9、带 x64 C++ 工具与 Windows SDK 的 Visual Studio 2022、Node.js x64、`sharp`、`playwright` 和本机 Chrome。Node 发行目录需有同版本的 `node.exe` 和 `LICENSE.txt`。以下路径按本机安装位置修改。打包脚本会创建新输出目录，已存在的目录会保留。

リポジトリのルートで Windows PowerShell 5.1 または PowerShell 7 を使用します。UE 5.9、Visual Studio 2022 の x64 C++ ツールと Windows SDK、x64 版 Node.js、`sharp`、`playwright`、ローカルの Chrome を用意します。Node の配布フォルダーに同じ版の `node.exe` と `LICENSE.txt` が必要です。以下のパスを各環境に合わせ、出力先には新しいフォルダーを指定してください。

```powershell
$env:UE_ROOT = 'D:\UE_5.9'
$env:SHUIHU_NODE = 'D:\Tools\node-win-x64'
npm install --prefix .build/shuihu-deps sharp playwright
$env:NODE_PATH = (Resolve-Path .build/shuihu-deps/node_modules).Path
& .\chess\ue5\Tools\Package.ps1 -OutputDirectory .build/Shuihu-Win64
& .\.build\Shuihu-Win64\Windows\Shuihu.exe
```

仅准备内容可执行下面的命令。随后打开 `chess/ue5/Shuihu.uproject`，按提示编译，进入 `/Game/Juyi/Liangshan` 并点击播放。关卡中的林冲和燕青仅在编辑器中用于调光，运行时棋子从发行包加载。

データの準備だけ行う場合は次のコマンドを実行します。その後 `chess/ue5/Shuihu.uproject` を開き、必要に応じてコンパイルして `/Game/Juyi/Liangshan` でプレイします。レベルに配置した林冲と燕青は照明確認用です。実際の駒は実行時に読み込まれます。

```powershell
& .\chess\ue5\Tools\Prepare.ps1
& .\chess\ue5\Tools\Prepare.ps1 -CheckOnly
node chess/ue5/Tests/cast.test.cjs
node --test chess/ue5/Tests/score-film.test.cjs
```

## 工程结构 / 構成

| 位置 / 場所 | 中文 | 日本語 |
| --- | --- | --- |
| [Art](Art) | 内置图像生成工具绘制的 24 份三视设定、织物和图鉴背景。[提示词](Art/prompts.json)及[校验记录](Art/turnarounds.json)一并保留。 | 内蔵の画像生成機能で用意した 24 人の三面図、織物と図鑑背景。プロンプトと検証記録も収録。 |
| [Tools](Tools) | `turnarounds.cjs` 验图，`adult-rig.cjs` 与 `export-cast.cjs` 生成两档骨骼网格。修改角色前先按[美术流程](../ART.md)复核原画。 | 三面図を確認してから標準・詳細のスキンメッシュを生成します。人物の変更前に原画を再確認します。 |
| [Source/Shuihu](Source/Shuihu) | 还原战斗轨迹与动作、处理输入和界面、绘制兵器轨迹。近景采用独立相机和同姿势的详细模型。 | 戦闘データの再生、モーション、入力、UI、武器の軌跡を担当。カットインは同じポーズを別カメラで撮影します。 |
| [Content/Juyi](Content/Juyi) | 梁山关卡及 UE 材质。棋盘骨骼由 [GPU](Tools/palette.hlsl) 变形，CPU 计算相同关节与握点。 | 梁山のレベルとマテリアル。盤上の変形は GPU、関節と握り位置は CPU で計算します。 |
| [Content/Folio](Content/Folio) | [本地规则进程](Content/Folio/Rules/server.cjs)通过管道与 UE 通信。[协议](Docs/PROTOCOL.md)说明存档和回放。字体为 Noto Sans SC 子集，附 [OFL](Content/Folio/Fonts/OFL.txt)。 | ローカル対戦処理と UE はパイプで通信します。通信仕様にはセーブとリプレイも記載。フォントは Noto Sans SC のサブセットです。 |

改动材质或预览模型后，执行 `node chess/ue5/Tools/export-cast.cjs --detail --preview wolf moon`，再在已编译的梁山关卡中运行 [studio.py](Tools/studio.py)。更改中文字库时，用安装了 fontTools 的 Python 运行 `chess/ue5/Tools/subset-font.py`，第一个参数传入 Noto Sans SC 可变字体的路径。

マテリアルやプレビューモデルを変更したら `node chess/ue5/Tools/export-cast.cjs --detail --preview wolf moon` を実行し、ビルド済みの梁山レベルで [studio.py](Tools/studio.py) を実行します。文字を追加する場合は fontTools を入れた Python で `chess/ue5/Tools/subset-font.py` を使い、第 1 引数に Noto Sans SC 可変フォントのパスを渡してください。

## 实机复核 / 動作検証

在 `Shuihu.exe` 后加一个模式参数。发行版输出到 `%LOCALAPPDATA%\Shuihu\Saved\Proof`，编辑器的 `-game` 模式输出到工程 `Saved/Proof`。用单独的运行测帧时间，录制视频时写 PNG 所花的时间不计入性能数据。

要隔离引擎保存的窗口大小，在测试时加上 `-UserDir="D:\ShuihuTest"`，把示例路径换成可写目录。结果会保存在该目录下的 `Saved\Proof`。演示时可以按空格接管，游戏内的静音、画质和镜头选项只在本次演示中生效。

`Shuihu.exe` にいずれかの引数を付けます。出力先は配布版が `%LOCALAPPDATA%\Shuihu\Saved\Proof`、エディターの `-game` がプロジェクトの `Saved/Proof` です。フレーム時間は録画と分けて計測します。

ウィンドウの大きさを普段の設定と分けるには、検証時に `-UserDir="D:\ShuihuTest"` を追加します。書き込み可能なパスに変更してください。その下の `Saved\Proof` に結果を出力します。デモ中にスペースで操作を引き継いでも、消音・画質・カメラの選択はそのデモにのみ適用されます。

| 启动参数 / 引数 | 检查内容 / 内容 |
| --- | --- |
| `-JuyiProof` | 21 个场景、剧情、布阵、战报与续读 / 21 場面、物語、配置、戦闘記録、再開 |
| `-JuyiShots` | 商店样卡、技能、镜头锁定与回放拖动 / ショップの表示見本、技、個別追跡、再生位置のドラッグ |
| `-JuyiDemo` | 自动轮播三对三和九对九，按空格暂停并接管 / 3 対 3 と 9 対 9 を交互に再生。スペースで一時停止して操作 |
| `-JuyiRoster` | 每人七帧，含正侧脸、三面与三次技能取样 / 正面・横顔・三面図・技など各 7 コマ |
| `-JuyiBench -JuyiQuality=2` | 九对九帧时间，档位可选 0、1、2 / 9 対 9 のフレーム時間。画質は 0・1・2 |
| `-JuyiFilm` | 以 60 Hz 导出游戏帧与分镜表 / 60 Hz のゲーム画像とカット表を書き出す |

[24 人面部近观 / 顔の拡大](../screens/ue5-faces.jpg)　·　[全员三视 / 三面表示](../screens/ue5-turns.jpg)　·　[验收记录 / 動作確認](Docs/QA.md)　·　[参考项目 / 参考資料](Docs/references.md)　·　[原生版与旧版指南 / バージョン別ガイド](../README.md)

[game]: https://github.com/ride0612/wilds-and-wonders/releases/download/v1.7.0/Shuihu-UE5-Windows-x64.zip
[preview]: https://github.com/ride0612/wilds-and-wonders/releases/download/v1.7.0/Shuihu-UE5-Preview.mp4
[hash]: https://github.com/ride0612/wilds-and-wonders/releases/download/v1.7.0/SHA256SUMS-UE5.txt
