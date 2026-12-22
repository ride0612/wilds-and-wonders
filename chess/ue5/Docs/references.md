# 水浒卷的参考资料 / 制作資料

## 来源 / 出典

[Sean Pinnock 的帖子](https://x.com/SeanPinnock/status/2134510556862431374)引用了 [Kevin Ngo 的演示](https://x.com/kevin_t_ngo/status/2134202103484874927)。[作者回复](https://x.com/kevin_t_ngo/status/2134202105267474701)给出 Nightglass Kestrel。[动作接入说明](https://github.com/kevintngo/nightglass-kestrel/blob/ef3206a4ddedcd1707c52556d246a53dffc05e6f/docs/Integration.md)可对照本项目的 [图鉴检阅](../Source/Shuihu/ShuihuUIStudy.inl) 与 [战斗时钟](../Source/Shuihu/ShuihuFight.cpp)。

[Mirror 的帖子](https://x.com/mirror960896/status/2132294363367768526)指向[角色三视与局部放大展示](https://emaostudio.top/games/silver-palace/silver-palace-rex/silver-palace-rex-default)。本卷借鉴了同角度观察脸、发束和织物的方法。该站的[使用条款](https://emaostudio.top/terms)和另外的[画稿仓库](https://github.com/lmy414/ai-chan-sheets)分别核过。本项目采用[自己的水浒三视图](../Art/Turnarounds)与[原创造型脚本](../Tools/adult-rig.cjs)，未打包外部游戏角色、模型或贴图。

另外两份公开清单 [30 项](https://x.com/Danny_Crypton/status/2134300302522069040) 与 [8 项](https://x.com/Gal1an0/status/2132191656073974269) 共列出 38 个条目，合并同仓库链接后有 26 个仓库。下表第一项是 Kevin Ngo 的演示，其余来自这两份清单。显示原清单中的名称，跳转至现用地址或查阅的版本。核对范围为仓库说明及与制作相关的部分代码，下面的项目无需安装。更早的三视图与动作研究见[美术记录](../../ART.md)和[战斗复查](../../FLOW.md)。

Sean Pinnock の投稿から引用元と作者の返信をたどり、Nightglass Kestrel の発動タイミングを確認しました。Mirror の投稿では三方向の表示と部分拡大を参考にしています。本作では『水滸伝』のために用意した三面図と独自のモデルを使用します。外部ゲームのキャラクター素材は収録していません。

別の公開リスト 2 件には重複を含む 38 項目があり、リポジトリは 26 件です。下表には先頭に Kevin Ngo の作例を加えました。各 README と関連する実装の一部を確認しました。これらのインストールは不要です。

## 参考范围 / 参照した範囲

| 项目 / プロジェクト | 中文 | 日本語 |
| --- | --- | --- |
| [kevintngo/nightglass-kestrel](https://github.com/kevintngo/nightglass-kestrel) | 以动作时钟跨过出招点触发音效，拖动回放静音。 | 再生位置が発動点を通過したときだけ鳴らす。シーク中は消音。 |
| [EL4CTEO/blender-skills](https://github.com/EL4CTEO/blender-skills) | 核对比例、单位和导出顺序。 | 縮尺と書き出し順の確認。 |
| [majidmanzarpour/blender-game-skills](https://github.com/majidmanzarpour/blender-game-skills) | 正、侧、背同机位复核，近景和棋盘分开验收。 | 同じカメラで三面を確認し、近景と盤面を別々に検証。 |
| [mrgoonie/claudekit-skills](https://github.com/mrgoonie/claudekit-skills) | 查看动画与材质的分工，骨骼和着色在 UE 内实现。 | アニメーションと材質の分離を参照。ゲーム内の実装は UE。 |
| [earthtojake/text-to-cad](https://github.com/earthtojake/text-to-cad) | CAD 参数化造型，本卷未采用。 | パラメトリック CAD は採用せず。 |
| [gAmUssA/cadquery-skills](https://github.com/gAmUssA/cadquery-skills) | 机械零件建模，本卷未采用。 | 機械部品の設計は対象外。 |
| [calesthio/OpenMontage](https://github.com/OpenMontageInc/OpenMontage) | 按镜头表抽查成片。 | カット表に沿って映像を点検。 |
| [mugnimaestra/video-frames-skill](https://github.com/mugnimaestra/video-frames-skill) | 逐帧比较蓄力、出手、受击和收势。 | 予備動作、発動、被弾、復帰をコマ単位で比較。 |
| [openai/skills](https://github.com/openai/skills) | 查看制作流程的拆分方式。 | 制作手順の分割方法を確認。 |
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | 对照按帧计时的导出方法，画面由 UE 输出。 | フレーム単位の書き出しを参照。映像は UE で収録。 |
| [raphaelsalaja/audio](https://github.com/raphaelsalaja/web-kits) | 分层混音、短时重复音抑制和离线混音。 | 音の重ね方、連打時の抑制、オフラインミックス。 |
| [anthropics/skills](https://github.com/anthropics/skills) | 对照验收清单的组织方式。 | 検証項目のまとめ方を確認。 |
| [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) | 核对对齐、字距和面板层次。 | 整列、字間、パネルの優先順位を確認。 |
| [openai/role-specific-plugins](https://github.com/openai/role-specific-plugins/tree/fe5608d2512a7d6a7b9821ce8a88c48464ecd6e4) | 核对旧版的职责划分资料。 | 旧版で担当範囲の分け方を確認。 |
| [openai/plugins](https://github.com/openai/plugins) | 参考游戏界面复查流程，核对热区、提示和快捷键。 | 操作領域、ヒント、ショートカットを点検。 |
| [Zate/cc-godot](https://github.com/Zate/cc-godot) | 查阅 Godot 工作流，继续使用本项目的 UE 工程。 | Godot の作業手順を確認。本作は UE を継続使用。 |
| [remotion-dev/skills](https://github.com/remotion-dev/skills) | 镜头用起始帧与帧数表示，音轨从相同事件定位。 | 開始フレームと長さを記録し、同じイベントから音を同期。 |
| [vercel-labs/agent-browser](https://github.com/vercel-labs/agent-browser) | 浏览器交互测试仅用于旧版。 | ブラウザー操作テストは旧版のみ。 |
| [vercel-labs/skills](https://github.com/vercel-labs/skills) | 查看工具检索方式。 | ツールの検索方法を確認。 |
| [openai/codex](https://github.com/openai/codex) | 查看开发环境使用说明。 | 開発環境の使い方を確認。 |
| [blender/blender](https://github.com/blender/blender) | 核对骨骼、蒙皮与法线的概念。 | ボーン、スキニング、法線の扱いを確認。 |
| [ahujasid/blender-mcp](https://github.com/ahujasid/mcp-for-blender) | 固定机位、隔离改动再复拍。 | カメラを固定して一つずつ変更し、再撮影。 |
| [pmndrs/react-three-fiber](https://github.com/pmndrs/react-three-fiber) | 区分模拟步进与渲染更新。 | シミュレーションと描画の更新を分離。 |
| [dimforge/rapier.js](https://github.com/dimforge/rapier.js) | 比较确定性回放，保留原有棋局规则。 | 再現性の手法を比較し、既存ルールを維持。 |
| [pmndrs/postprocessing](https://github.com/pmndrs/postprocessing) | 只给技能层叠加高光，限制全屏泛光。 | 技の光を強調し、画面全体のブルームを抑制。 |
| [gkjohnson/three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | 当前棋盘可直接做格位命中测试，无需 BVH。 | マス単位の判定で足りるため BVH は不採用。 |
| [donmccurdy/glTF-Transform](https://github.com/donmccurdy/glTF-Transform) | 检查同位置顶点是否具有不同骨权、缝线或法线。 | 同じ位置でもウェイトや縫い目、法線の違いを保持。 |
