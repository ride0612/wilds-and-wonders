
/* 绝不认书 · 水浒卷
 * Stable gameplay ids keep the original shop, action and replay interfaces independent
 * from the book. The groupings below are fictional battle formations. The titles and
 * seating are from Chapter 71 of the 120-chapter Water Margin. */
(function (G) {
  'use strict';
  const C=G.Folio=G.Folio||{};
  const rows=[
    // id / name / epithet / rank / cost / origin / role / light / model and wardrobe / signature
    ['oak','鲁智深','花和尚',13,1,'grove','guard','#ffbf54','魁梧宽肩，光头，大眼横眉，络腮胡，赭黄袈裟斜披露出青花刺绣般的纹身，颈悬大木念珠，水磨禅杖，杖头月牙','禅杖镇关'],
    ['arrow','杨志','青面兽',17,1,'grove','ranger','#69dfbf','长身武官，半脸青色胎记，黑纱巾扎发，短须，青绿札甲，绛色腰绦，手执劲弓，腰佩祖传宝刀','校场夺魁'],
    ['sage','孙二娘','母夜叉',103,2,'grove','healer','#ed8b78','精壮女店家，黑髻插红花，金钗，目光泼辣，石榴红衣，深绿围裙，腰悬双刀，提青瓷酒坛','十字坡酒'],
    ['thorn','武松','行者',14,3,'grove','rogue','#ffa66e','高大武者，披肩黑发，额束银箍，粗眉，黑色行者短褐，白骨念珠，暗红腰带，双雪花镔铁戒刀','雪花双戒'],
    ['knight','关胜','大刀',5,2,'sun','duelist','#a3deb7','丹凤眼，重枣面，浓密飘垂长须，绿袍金甲，绿巾，青龙偃月刀','偃月横江'],
    ['solar','吴用','智多星',3,3,'sun','mage','#f7dda4','清瘦中年军师，浓眉长须，黑色方巾，月白道袍青缘，折扇、黄铜链，深蓝腰绦','连环计'],
    ['lion','卢俊义','玉麒麟',2,4,'sun','guard','#ffe07e','身材高大，仪表堂堂，短髭颌须，玉冠白缨，象牙银甲金麒麟纹，深蓝披风，长棍','麒麟破阵'],
    ['halo','宋江','及时雨',1,1,'sun','healer','#f9bd68','中年矮壮，面色黝黑，卧蚕眉，短浓髭与方须，黑幞头，乌金色团花长袍，手持杏黄令旗','及时甘霖'],
    ['frost','公孙胜','入云龙',4,1,'snow','mage','#98deff','高瘦道士，髯长，头绾道髻，云纹青蓝道袍，仗松纹古剑，手捻黄符，雾气缭绕','五雷天罡'],
    ['tusk','呼延灼','双鞭',8,2,'snow','guard','#95c9fd','威严黑须老将，暗铁狮盔红缨，深蓝重甲，双手各执一根带节钢鞭','连环铁骑'],
    ['rime','花荣','小李广',9,3,'snow','ranger','#70f7ff','英俊年轻白面武官，细腰猿臂，银盔双翎，白袍朱绦，亮银甲，劲弓与雁翎箭','辕门连珠'],
    ['wolf','林冲','豹子头',6,4,'snow','duelist','#9ed4ff','豹子头环眼，短硬燕颔虎须，压雪宽沿竹斗笠，灰蓝大氅，鲜红围巾，手执红缨丈八蛇矛，雪夜孤勇','风雪山神庙'],
    ['ember','凌振','轰天雷',52,2,'flame','mage','#ff885c','深棕肤色的中年炮手，铜顶盔，浓厚八字须，褐红皮甲，肩扛黄铜短身火炮，火星飞溅','轰天子母炮'],
    ['forge','李逵','黑旋风',22,1,'flame','duelist','#ff713b','身如粗铁，肤色黝黑，乱蓬蓬的黑发虬髯，怒目，敞襟黑短打，红布束腰，手持一双巨大板斧','双斧开山'],
    ['falcon','张清','没羽箭',16,4,'flame','ranger','#ffe091','俊朗青年武将，红缨金盔，绯红金边轻甲，腰悬锦囊，举手掷出飞石，身背长枪','飞蝗打将'],
    ['ash','扈三娘','一丈青',59,5,'flame','rogue','#ff7077','英姿飒爽的年轻女将，凤翅金盔系双雉尾，乌发，绯红披风，青金细甲，双日月刀和红绵套索','红绵套索'],
    ['moon','燕青','浪子',36,2,'luna','ranger','#c4bdff','清俊青年，鬓边簪小白花，黑发冠巾，颈肩和小臂精巧花绣，靛紫窄袖短袍，手持小巧川弩','一弩定音'],
    ['warden','阮小七','活阎罗',31,3,'luna','guard','#82ded8','壮硕水军头领，铜铃怪眼，硬短胡须，黑发红头巾，靛蓝渔衣，蓑草披肩，手执鱼叉','石碣截浪'],
    ['veil','张顺','浪里白条',30,1,'luna','rogue','#62ebff','精瘦白皙水手，黑发马尾，白头巾，水青色无袖短褂，白色绑腿，腰缚赤带，手执短刃','潜浪擒舟'],
    ['lyra','安道全','神医',56,4,'luna','healer','#9af6c4','中年儒医，长须，墨绿软帽，碧色交领长衫，背竹药箧，手持药葫芦与银针','金针济世'],
    ['fang','顾大嫂','母大虫',101,3,'fold','healer','#ffa758','身形壮实的中年女掌柜，发髻黄钗，粗眉圆脸神态爽利，橘褐短袄与绀色围裙，双刀和旗幡','登州接应'],
    ['shen','戴宗','神行太保',20,5,'fold','mage','#fcd677','高瘦汉子，长脸，八字须，红缠头，土黄窄衫黑肩甲，手提急信，双腿绑金色甲马符，两侧神行飘带','甲马神行'],
    ['swift','时迁','鼓上蚤',107,2,'fold','rogue','#b4abec','身材瘦小敏捷，细眉狡黠，黑头巾，暗紫窄袖夜行衣，腰悬轻绳，双钩索','飞檐探营'],
    ['page','史进','九纹龙',23,5,'fold','duelist','#ffb85c','健壮青年，乌发高束，朱红飘带，肩臂与胸背盘有青龙花绣，敞襟白褂，红色绑腿，三尖两刃刀','九龙出海']
  ];
  C.heroes=Object.fromEntries(rows.map(([id,name,title,seat,cost,origin,role,color,art,signature],index)=>[id,
    {id,name,title,seat,cost,origin,role,color,art,signature,index,traits:[origin,role]}]));
  C.ids=rows.map(r=>r[0]);
  C.traitNames={grove:'二龙',sun:'聚义',snow:'风雪',flame:'雷火',luna:'夜渡',fold:'神行',
    guard:'铁壁',ranger:'神射',mage:'奇谋',healer:'援护',duelist:'猛将',rogue:'奇袭'};
})(globalThis);
