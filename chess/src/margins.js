/* 渡口拾遗 · Each object is unlocked after that act. Only paper clues live
 * in profile. No campaign, transcript or inventory is changed here. */
(function(C){
  'use strict';
  const {esc,asset,ico}=C.V;
  const branches={patch:['board','coat'],voice:['echo','stairs'],tow:['boat','hemp'],companion:['wolf','oak','moon']};
  const keys=Object.keys(branches),companions=branches.companion;
  const allClues=7,solved=15,letterRead=31;
  function load(old){
    const kept={};
    if(!old||typeof old!=='object'||Array.isArray(old))return kept;
    for(const [key,mask] of Object.entries(old)){
      const full=/^curtain(?:[0-9]|1\d|2[0-3])$/.test(key);
      if((full||/^(?:comb|bamboo|fish)[01]$/.test(key))&&Number.isInteger(mask)&&
         (mask>0&&mask<=allClues||mask===solved||(full&&mask===letterRead)))kept[key]=mask;
    }
    return kept;
  }
  // The first three objects change with one decision each. The bill and
  // postscript remember the full route. Even after several replays there
  // can be at most 2 + 2 + 2 + 24 small integers, never story text or dates.
  function route(app,id){
    let picked,acts;
    if(id!=null){
      if(!companions.includes(id))return [];
      picked=app.profile.journal?.[id]?.choices;
      if(picked?.companion!==id)return [];
      acts=4;
    }else{
      const g=app.game?.campaign?app.game:app.slots?.story;
      if(!g?.campaign||!Number.isInteger(g.round)||g.round<1||g.round>12)return [];
      picked=g.campaign.choices;
      acts=g.round===12&&g.phase==='end'&&g.rank===1?4:Math.floor((g.round-1)/3);
    }
    const which=keys.map(k=>branches[k].indexOf(picked?.[k]));
    if(which.slice(0,acts).includes(-1))return [];
    const [p,v,t,h]=which;
    const codes=['comb'+p,'bamboo'+v,'fish'+t,'curtain'+(((p*2+v)*2+t)*3+h)];
    return codes.slice(0,acts).map((token,i)=>({token,choice:picked[keys[i]],mask:app.profile.margins?.[token]||0}));
  }
  function status(app,id){
    const rows=route(app,id),unlocked=rows.length,read=rows.filter(r=>r.mask>=solved).length;
    return {unlocked,read,unread:unlocked-read};
  }

  const titles=['缺齿梳','竹拍子','纸鲤鱼','旧戏单','回信'];
  const numerals=['壹','贰','叁','肆'],stages=['一','二','三','四'];
  // Each object can be opened on its own, including visits from a v1.1
  // journal. The final act is told in retrospect, after the return trip.
  function leaf(rows,index){
    const [patch,voice,tow,companion]=rows.map(r=>r.choice);
    const board=patch==='board',echo=voice==='echo',boat=tow==='boat';
    if(index===0)return {
      site:'南山 · 酒店后窗',scene:'inn',title:'越修越短',
      lead:'搓缆的豆娘捧来一把断齿的麻梳，要借锯子。她娘隔窗喊，「右边再短半分！」',
      details:[
        ['梳背','背面缠着白麻，一拨就嗡嗡地颤。'],
        ['齿尖','齿头都磨圆了，依次短下去。'],
        [board?'木片':'线头',board?'她拈起拆床的木屑，挨齿一刮。':'外套拆下的线绕在齿上，一紧一松。']
      ],
      ask:'每锯一回，她就歪过头去。她想调什么？',
      answers:['齿缝宽窄','声调高低','梳背弯度'],correct:1,
      hint:'短齿一拨，响声比长齿高。再试试？',
      reveal:'扑通一声',
      story:[
        board?'那片薄木屑给她当了拨子。她刮完一溜梳齿，拿梳背往桌边一磕。':'豆娘把我外套上的线绷紧，拨得又尖又细。到末一声，手忽地松了。',
        '她娘陆大娘隔窗拍手。「像了！恰像个胖官人，打桥上跌进水里。」',
        '豆娘一把捂住她娘的嘴。窗外，钱嫂正踮着脚收晾在檐下的衣裳。'
      ],
      play:'拨梳齿',sound:'pick'
    };
    if(index===1)return {
      site:'芦洲 · 栈桥边',scene:'wharf',title:'末了一拍',
      lead:'挂在桥桩上的竹筒，敲得一头发白。筒里塞了张纸条。「听见了，替俺补末一下。」',
      details:[
        ['竹节','一长两短，一长两短。刻了两行。'],
        ['缺口','第三行只刻一长一短，末尾空着。'],
        [echo?'腕带':'拐杖',echo?'送走五重唱，岸上剩下一长一短。':'拐杖两声一般长。岸上一长一短。']
      ],
      ask:'那头停了。拿竹片，接上这一拍。',
      answers:['连敲两下','拖个长音','轻敲一下'],correct:2,
      hint:'筒上头两行都以两个短点收尾。',
      reveal:'六声哎哟',
      story:[
        echo?'我摘下腕带，怕连这声也传给方晴。拿竹片一点，嗒。':'我险些跟着杜叔的拐杖敲了两下，第二下及时用手心捂住了。',
        '对岸六个女人齐齐叫了声「哎哟」。我背上的汗毛又立起来了。好在接下来的六声笑，没两声一样。',
        '陆大娘嚷，「重来！官人还没落水，怎就喊起疼来？」我在桥后，赶紧捂住嘴。'
      ],
      play:'敲竹筒',sound:'bamboo'
    };
    if(index===2)return {
      site:'芦洲 · 南汊',scene:'battle',title:'鲤鱼长了胡子',
      lead:'钱嫂把一尾油纸鱼交给我。豆娘托她捎话，这鱼下不了水，烦我试试还游得动么。',
      details:[
        ['鱼鳞','鳞上镂了花眼，对着灯就透亮。'],
        ['鱼尾','拨一拨竹签，鱼尾跟着打个弯。'],
        [boat?'船篷':'新缆',boat?'渡船的白布篷还在，正好挂起来。':'新缆拴住两根篙，刚好绷块白布。']
      ],
      ask:'怎样摆，白布上才有鱼影？',
      answers:['灯 · 鱼 · 布','鱼 · 灯 · 布','鱼 · 布 · 灯'],correct:0,
      hint:'光要先照见鱼，再落到布上。',
      reveal:'官人的两撇胡子',
      story:[
        boat?'灯在舱里一亮，渡船那半幅白篷上就多了一尾红鲤鱼。船晃三晃，鱼也摆了三回尾巴。':'船虽没了，新缆还在。我拿它绷了块白布。张顺才松半分劲，白布一皱，那鱼便打了个大喷嚏。',
        '钱嫂捻着两根竹签，把纸影翻了个面。鱼须竟成了八字胡。一个歪戴乌纱的胖官人，两脚乱蹬。',
        '我俩争着翻那两根签，谁也没提还鱼的事。'
      ],
      play:'翻看背面',sound:'oar'
    };
    const speaker={wolf:'林教头',oak:'鲁师父',moon:'燕小乙'}[companion];
    return {
      site:'临江 · 试渡收件',scene:'dawn',title:'只留了一张凳',
      lead:`回临江后，豆娘捎来一纸戏单。${speaker}指着涂掉的时辰，叫我猜开场在几更。`,
      details:[
        ['戏名','《鲤鱼过河》。陆家母女领班。'],
        ['时辰','初更、二更、三更，全改成船歇。'],
        ['看座',boat?'留给掌那只补过的渡船的人。':'留给借浅底船、改了三回舷的人。']
      ],
      ask:'要等谁坐下来，这戏才开得了场？',
      answers:['陆大娘','钱嫂','阿满'],correct:1,
      hint:'她送完最后一船人，才得空上岸。',
      reveal:'末一渡之后',
      story:[
        '岸上一敲锣，钱嫂就得摇橹去接对岸看戏的人。十年了，她只看过戏单。',
        board?'这一晚，豆娘拿铺板上削下的木片一刮麻梳，胖官人扑通落水，现了鲤鱼的原形。':'这一晚，豆娘拨响我外套上抽下的那根线。咻，扑通！胖官人落水，变了条鱼。',
        '陆大娘问鱼过不过河。钱嫂站起来，双手一划。幕后六个人跟着她的手势，把小船摇到了鱼跟前。'
      ],
      play:'再开一场',sound:'bamboo'
    };
  }
  function letter(rows){
    const [,voice,tow,companion]=rows.map(r=>r.choice);
    const note={
      wolf:['林冲','只好再借个座',
        '豆娘问我，六个人在幕后，独留一个座，会不会冷清。',
        '我说初到梁山时，坐满了一屋子人，倒盼有个人把我请到外头，陪我坐在阶前。',
        '她回话道，钱嫂看完，早把那一张凳横过来，挪出半边，让她娘一道坐了。'],
      oak:['鲁智深','这趟船谁付钱',
        '洒家说，这鱼既也过了一遭河，船钱可曾付？阿满写来一张账，要洒家做保。',
        '船钱一个菱角，摆渡的分一半，演鱼的六个分一半。底下七个指头印，倒有八个油圈。',
        '少不得回去问他，那分菱角的，可也顺手拈了一口？'],
      moon:['燕青','第七个声口',
        '小乙学了六个「哎哟」，托豆娘评一评。她咬定我少学了一个。',
        '我说搓缆的分明只有六个。她道，岸上六声哎哟后头，桥那头还有人噗嗤一声，又赶紧咬住舌头。',
        '那夜只你一人守着竹筒。可曾咬疼？']
    }[companion];
    return {
      name:note[0],title:note[1],body:note.slice(2),
      scrap:tow==='boat'?'纸背沾着渡船上白篷布的毛边。':'戏单用一小绺新麻绳扎着。',
      answer:voice==='echo'?'我把「一长两短」敲给方晴听，她也补了一下。':'杜叔拿拐杖在地板上敲了一长两短，朝我挤了挤眼。'
    };
  }

  // Cut-paper ornaments share a 640 × 460 drawing board with the pointer
  // leader lines. All are drawn in this file, with no extra network assets.
  const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
  const grad=(id,colors,along=false)=>`<linearGradient id="mi-${id}" ${along?'':'x2="0%" y2="100%"'}>
    ${colors.map((color,i)=>`<stop offset="${100*i/(colors.length-1)}%" stop-color="${color}"/>`).join('')}</linearGradient>`;
  function pigments(){
    return `<defs>
      ${grad('box',['#d59648','#f1bc68','#b85b27','#79351b','#411f1b'])}
      ${grad('reed',['#4c2620','#9d4921','#d28738','#ffda77','#e1ac59','#b7652f','#7f3b21','#48211d'],true)}
      ${grad('brass',['#a85921','#ffc95e','#fff4ad','#e9a142','#703017'])}
      ${grad('silk',['#540f18','#ae2932','#ff7953','#b41b1f','#66121b'])}
      ${grad('bamboo',['#735024','#d5923f','#fff09d','#dda857','#bb7b34','#6d3c25','#341d20'])}
      ${grad('cord',['#77462c','#eac582','#fff4b8','#b2773b','#663b26'],true)}
      ${grad('carp',['#721522','#f3411f','#ff992c','#ffdf77','#e04321'])}
      ${grad('tail',['#700b1e','#b71d27','#ff6d23','#c6251a','#5c121c'],true)}
      ${grad('order',['#9a653b','#dfb57a','#fff3c2','#f1ce8c','#d09555','#9e5d3c'],true)}
      ${grad('screen',['#f09e52','#fff3cd','#fff6d9','#ffe69a','#e67f38'])}
      <radialGradient id="mi-red"><stop stop-color="#ffcd54"/><stop offset="50%" stop-color="#e04125"/><stop offset="100%" stop-color="#780d1e"/></radialGradient>
    </defs>`;
  }
  const bronzeStud=(x,y,r=12)=>`<g transform="translate(${x} ${y})">
    <circle r="${r}" fill="url(#mi-brass)" stroke="#522418" stroke-width="2"/>
    <circle r="${r*.55}" fill="#6f351a" stroke="#ffe485"/>
    <circle r="${r*.34}" fill="url(#mi-brass)"/></g>`;
  function redSilk(x,y,angle){
    return `<g transform="translate(${x} ${y}) rotate(${angle})">
      <path d="M-1 8C-26 31-25 32 0 43C25 32 27 30-1 8ZM0 10Q24 11 22 27Q10 43-10 30Q-26 11 0 8"
        fill="none" stroke="#981923" stroke-width="7"/>
      <path d="M-1 7C-26 31-25 32 0 43C25 32 27 30-1 7" fill="none" stroke="#f75c3e" stroke-width="2"/>
      <path d="M-7 50Q-20 112-44 149L-29 144L-28 157L-21 151L-20 155Q13 132 8 51Z"
        fill="url(#mi-silk)" stroke="#670e1b" stroke-width="2"/>
      ${repeat(8,i=>`<path d="M${i*2-7} 48Q${i*3-16} 117 ${4*i-43} ${141+7*(i%3)}"
        fill="none" stroke="${i%2?'#e9402d':'#7d1520'}" stroke-width="2"/>`)}
      <path d="M-11 42H11L13 61H-13Z" fill="url(#mi-brass)" stroke="#57221b" stroke-width="2"/>
      <path d="M-10 50H11M-11 54H11" stroke="#9b4b25" stroke-width="2"/>
      ${bronzeStud(0,31,10)}</g>`;
  }
  function comb(board){
    return `<g transform="rotate(-11 320 229)">
      ${repeat(19,i=>{
        const length=169-4*i+(i%2),x=119+22*i;
        if(i===2)return `<path d="M${x} 189h18l-3 60-8-11-5 15Z" fill="url(#mi-reed)" stroke="#572816" stroke-width="2"/>`;
        const tip=190+length;
        return `<g class="mi-tooth" style="--delay:${i*.036}s">
          <path d="M${x} 161l1 ${length+21}q6 15 13 0l5 ${-length-21}Z" fill="url(#mi-reed)" stroke="#592c1c" stroke-width="2"/>
          <path d="M${x+4} 205l2 ${length-29}q3 14 7 0" stroke="#ffd77e" stroke-width="1.7" opacity=".74" fill="none"/>
          <path d="M${x+14} 215L${x+11} ${tip-34}M${x+9} 231l1 16" stroke="#854727" stroke-width="1.3" fill="none"/>
        </g>`;
      })}
      <path d="M105 191Q94 109 180 101Q307 75 474 105Q547 115 543 194Q337 230 105 210Z" fill="#43201b" stroke="#6b2b18" stroke-width="3"/>
      <path d="M105 196Q91 117 169 97Q310 60 484 101Q536 112 540 189Q334 223 105 202Z" fill="url(#mi-box)" stroke="#f2ab51" stroke-width="2"/>
      ${repeat(8,i=>`<path d="M117 ${186-i*5}Q186 ${156-i*8} 230 ${169-i*10}T366 ${174-i*11}T528 ${168-i*5}"
        stroke="${i%3?'#74381e':'#ffc163'}" stroke-width="1.7" opacity=".44" fill="none"/>`)}
      <path d="M135 173C138 112 232 97 306 96S504 108 509 169Q329 207 135 173Z"
        fill="#6d2b1b" stroke="#edaa51" stroke-width="3"/>
      <path d="M141 170C155 107 266 103 315 103Q486 103 501 165Q319 198 141 170Z"
        fill="#843d20" stroke="#ebaa51" stroke-width="1.4"/>
      <g fill="none" stroke="#fabb5f" stroke-width="2" opacity=".95">
        <path d="M174 149Q211 129 257 142T340 144T432 134L446 138M173 157Q229 139 282 154Q345 179 450 141"/>
        ${repeat(7,i=>`<path d="M${200+28*i} 164q12-${13+i%3*4} 28 0q-14-8-28 0Z"/>`)}
        <path d="M337 154Q378 111 397 146Q364 166 337 154L320 142L321 161Z" fill="#e49838"/>
        <path d="M397 146q13-13 21-3M393 149q17 9 22-2"/>
        <circle cx="382" cy="141" r="3" fill="#441e1b" stroke="none"/>
        <path d="M205 138Q201 110 245 123Q269 139 216 138M218 126q-18 13 21 7"/>
      </g>
      ${bronzeStud(118,174,9)}${bronzeStud(515,152,11)}
      <path d="M111 193Q275 218 537 180M116 136Q183 75 427 99" fill="none" stroke="#ffdf83" stroke-width="2.7"/>
      ${repeat(8,i=>`<path d="M${142+i*5} ${113-i*2}q15 66 ${5+i} ${94+2*i}" fill="none"
        stroke="#95602c" stroke-width="7"/><path d="M${142+i*5} ${113-i*2}q15 66 ${5+i} ${94+2*i}" fill="none"
        stroke="${i%2?'#f6df99':'#d4bc80'}" stroke-width="5"/>`)}
      <path d="M152 107Q126 71 129 99Q134 123 165 91Q186 76 181 97Q175 114 163 107Q142 126 113 123"
        fill="none" stroke="#e4c77d" stroke-width="3"/>
      <path d="M113 175Q53 176 68 226" stroke="#6a161e" stroke-width="9" fill="none"/>
      <path d="M113 173Q53 174 68 224" stroke="#f4482e" stroke-width="3" fill="none"/>
      ${redSilk(68,211,-9)}
      ${board?`<g class="mi-pick"><path d="M357 333L490 348L560 369L567 383Q480 377 414 355L379 353Z"
          stroke="#6e331e" stroke-width="3" fill="url(#mi-brass)"/>
        <path d="M385 342L513 364L543 376L473 363M456 350L549 368" stroke="#9b5827" stroke-width="2.5" fill="none"/></g>`:
        `<g fill="none" stroke-width="3.5" stroke="#b9e2ef">
          <path d="M337 208Q363 207 380 200L409 315Q423 334 399 338Q376 334 416 314Q468 275 505 345C553 438 462 323 532 331Q570 335 579 310"/>
          <path d="M419 314Q484 267 509 343Q532 371 552 357" opacity=".6" stroke-width="1.5"/>
        </g>`}
    </g>`;
  }
  function bamboo(done){
    return `<g transform="rotate(-19 300 211)">
      <path d="M109 138L513 138C573 139 580 280 513 286L109 287Z"
        fill="url(#mi-bamboo)" stroke="#5c3321" stroke-width="4"/>
      <path d="M112 145L507 145Q550 152 555 219" fill="none" stroke="#ffe799" stroke-width="3"/>
      ${repeat(26,i=>`<path d="M${140+(i*59)%210} ${145+i*5.2}q79 ${i%4-3} ${119+(i*37)%82} ${3-i%6}"
        fill="none" stroke="${i%4?'#8e4322':'#fffab1'}" stroke-width="1.3" opacity=".36"/>`)}
      ${[179,409,475].map(x=>`<path d="M${x} 135C${x+44} 168 ${x+45} 255 ${x} 292
        l-14 -3q55 -74 0 -150Z" fill="url(#mi-bamboo)" stroke="#6d451d" stroke-width="2"/>
        <path d="M${x-8} 138q57 70 0 151" fill="none" stroke="#f6ce80" stroke-width="2"/>`).join('')}
      <ellipse cx="109" cy="211" rx="46" ry="75" fill="url(#mi-bamboo)" stroke="#edbf72" stroke-width="4"/>
      <ellipse cx="108" cy="211" rx="37" ry="63" fill="#301c19" stroke="#703a22" stroke-width="2"/>
      <ellipse cx="120" cy="204" rx="22" ry="46" fill="#130f18"/>
      <path d="M110 150Q174 221 110 273Q77 275 73 220" fill="none" stroke="#d29a52" stroke-width="4"/>
      ${repeat(5,i=>`<path d="M${438+i*5} 136q55 70 3 152"
        stroke="${i%2?'#c53126':'#97181f'}" stroke-width="7" fill="none"/>`)}
      ${repeat(3,j=>`<g transform="translate(${228+(j%2)*4} ${179+j*34})">
        <path d="M0 6L54 -2L58 6L5 12ZM77 0l11-2 2 9-9 4Z${j<2?'M110 2l10-4 2 8-11 4Z':''}"
          fill="#59291c" stroke="#f1be66" stroke-width="2"/>
        ${j===2?`<circle cx="116" cy="4" r="9" fill="${done?'#a22117':'none'}" stroke="#69251a" stroke-dasharray="6 2" stroke-width="2"/>`:''}
      </g>`)}
      ${bronzeStud(488,217,14)}${redSilk(490,225,0)}
      ${done?`<g fill="#fff2ac" stroke="#603921" stroke-width="2">
        <path class="mi-knock-a" d="M239 121l-12 -43 27 -3 3 41Z"/>
        <path class="mi-knock-b" d="M270 118l7 -26 19 7-12 21Z"/>
        <path class="mi-knock-c" d="M301 119l17 -22 14 13-17 14Z"/>
        </g>`:''}
      <g class="mi-beater">
        <path d="M140 202Q140 186 172 196L507 415Q527 432 511 438L158 228Q139 221 140 202Z" fill="url(#mi-bamboo)" stroke="#753219" stroke-width="3"/>
        <path d="M157 206L513 428M159 223L180 233" stroke="#ffdd86" stroke-width="2.6"/>
        <path d="M447 374l-11 17 62 38 11-15Z" fill="url(#mi-silk)" stroke="#743123" stroke-width="2"/>
        ${repeat(6,i=>`<path d="M${446+i*12} ${374+i*8}l-10 17" stroke="#f78848" stroke-width="2"/>`)}
      </g>
    </g>`;
  }

  const tie=(x,y,angle=0)=>`<g transform="translate(${x} ${y}) rotate(${angle})">
    <path d="M-32 -3L-15 -9L3 4C13-29 43-20 19-5S-8 19-17 6S-11-20 2 0L30 23"
      fill="none" stroke="#8e1c21" stroke-width="7"/>
    <path d="M-32 -4L-15 -10L3 3C13-30 43-21 19-6S-8 18-17 5S-11-21 2-1L30 22"
      fill="none" stroke="#f25a31" stroke-width="2"/>
    ${bronzeStud(0,0,8)}</g>`;

  // The second side of the jointed puppet is a magistrate. His whiskers,
  // vermilion scales and brass pivots match the carp on the other side.
  function magistrate(){
    return `<g class="mi-official">
      <path d="M228 232L182 420M371 224L457 420" stroke="#562719" stroke-width="11" stroke-linecap="round"/>
      <path d="M228 232L182 420M371 224L457 420" stroke="#f6bc60" stroke-width="3" stroke-linecap="round"/>
      <g transform="rotate(-11 320 214)">
        ${[0,1].map(side=>`<g transform="translate(${side?640:0} 0) scale(${side?-1:1} 1)">
          <g class="mi-kick-${side}">
            <path d="M283 296L243 353L186 334L201 309L239 312L255 284Z"
              fill="#314551" stroke="#3b1920" stroke-width="5"/>
            <path d="M203 311L192 276Q183 263 170 276L171 335L215 347L224 308Z"
              fill="#3c2430" stroke="#592422" stroke-width="4"/>
            <path d="M173 330L210 339L214 331M178 286L186 318" fill="none" stroke="#efb75e" stroke-width="5"/>
          </g>
          <path d="M252 228L198 272Q111 274 120 150L179 121Q189 205 228 183Z"
            fill="url(#mi-carp)" stroke="#722020" stroke-width="5"/>
          <path d="M113 153L174 127L167 105L104 120Z" fill="#ffe0aa" stroke="#712921" stroke-width="4"/>
          <path d="M119 116L94 88Q81 68 113 73Q140 71 143 109L135 85Q161 69 160 105Z" fill="#ffc27c"
            stroke="#852a22" stroke-width="4"/>
          <path d="M132 173Q155 223 203 242M109 138L172 114" stroke="#ffd072" stroke-width="4" stroke-dasharray="6 6" fill="none"/>
        </g>`).join('')}
        <path d="M211 194Q255 163 335 181Q405 183 437 299Q334 346 198 306Q175 240 211 194Z"
          fill="url(#mi-carp)" stroke="#75191e" stroke-width="5"/>
        <path d="M193 258Q294 287 429 263L435 288Q299 313 192 280Z" fill="#33414a" stroke="#662023" stroke-width="4"/>
        ${repeat(6,i=>bronzeStud(211+i*39,273+15*Math.sin(i*.63),9))}
        <path d="M348 191L310 239L274 184M197 299Q337 338 429 293" stroke="#ffdb80" fill="none" stroke-width="5"/>
        ${[0,1].map(s=>`<g transform="translate(${s?638:0} 0) scale(${s?-1:1} 1)">
          ${bronzeStud(214,210,12)}
          ${repeat(3,i=>`<path d="M${241+23*i} 222q18 11 1 25l5-13Z" fill="#ffed9d"/>`)}
        </g>`).join('')}
        <path d="M241 100Q210 134 243 177Q291 227 379 191Q435 167 390 100Q322 58 241 100Z"
          fill="#ffc877" stroke="#752321" stroke-width="5"/>
        ${[0,1].map(s=>`<g transform="translate(${s?633:0} 0) scale(${s?-1:1} 1)">
          <ellipse cx="266" cy="154" rx="22" ry="16" fill="#e95b30" opacity=".68"/>
          <ellipse cx="283" cy="129" rx="12" ry="14" fill="#ffefba" stroke="#73211d" stroke-width="4"/>
          <circle cx="278" cy="131" r="7" fill="#401b24"/>
          <path d="M252 116Q274 89 297 108L280 108Z" fill="#3f1e22" stroke="#3f1e22" stroke-width="2"/>
          <path d="M318 153Q267 207 218 161Q199 134 225 136Q235 139 226 148Q206 153 236 162Q263 171 294 152Q309 145 318 153Z"
            fill="#442027"/>
        </g>`).join('')}
        <ellipse cx="317" cy="149" rx="14" ry="10" fill="#e95b30" stroke="#882629" stroke-width="3"/>
        <ellipse cx="317" cy="177" rx="13" ry="15" fill="#421e24" stroke="#ad3927" stroke-width="3"/>
        <path d="M309 182Q317 175 325 182Q317 193 309 182Z" fill="#d34a39"/>
        <g transform="rotate(8 314 79)">
          <path d="M250 87Q116 112 127 63Q131 52 150 54L261 76ZM387 79L487 53Q513 49 519 64Q534 105 387 90Z"
            fill="#37232d" stroke="#702026" stroke-width="4"/>
          <path d="M235 95Q219 52 252 47Q264 7 315 14Q380 6 383 46Q416 48 404 95Z"
            fill="#362632" stroke="#612327" stroke-width="5"/>
          <path d="M240 69Q322 48 400 74M240 85Q308 69 400 87" fill="none" stroke="#d49049" stroke-width="4"/>
          ${bronzeStud(319,73,14)}
        </g>
      </g></g>`;
  }
  function fish(boat,done){
    const rows=[2,5,6,7,7,7,6,5,4,3,2];
    return `<g>
      <g opacity=".96">
        <path d="M94 139Q232 33 547 134L540 343Q272 322 85 362Z" fill="url(#mi-screen)" opacity=".93"/>
        ${boat?`<path d="M63 70Q306 154 583 70" stroke="#c4793a" stroke-width="9" fill="none"/>
          <path d="M94 125L87 366M501 108L534 344" stroke="#c18141" stroke-width="6" fill="none"/>`:
          `<path d="M61 397L113 61M569 399L530 60" stroke="#9a5927" stroke-width="14"/>
          <path d="M74 109Q309 80 560 116M79 347Q276 370 568 335" stroke="#bf8c4f" stroke-width="8" stroke-dasharray="8 1" fill="none"/>
          ${tie(104,105,18)}${tie(539,114,-15)}`}
        ${repeat(5,i=>`<path d="M94 ${322+7*i}q33 -8 76 -2t91 0t204 0t75 2" stroke="#bf6b39" stroke-width="1.6" opacity=".7" fill="none"/>`)}
      </g>
      <g class="mi-puppet">
        <path d="M182 219L113 424M427 218L467 430" stroke="#462321" stroke-width="10" stroke-linecap="round"/>
        <path d="M182 219L113 424M427 218L467 430" stroke="#e1ad59" stroke-width="3" stroke-linecap="round"/>
        <path d="M214 156q83-87 122-52l-14 6 28 6-12 4 31 9-6 26"
          fill="url(#mi-tail)" stroke="#921916" stroke-width="4"/>
        ${repeat(10,i=>`<path d="M${245+i*10} 155l${21-i} ${-31+Math.abs(5-i)*2}"
          stroke="#ffc966" stroke-width="3.4"/>`)}
        <g class="mi-fan">
          <path d="M393 220C486 207 463 122 518 113C552 108 566 123 585 85C592 158 566 203 511 222
            Q570 231 592 305Q552 284 525 315C472 317 461 240 394 245Z"
            fill="url(#mi-tail)" stroke="#711921" stroke-width="4"/>
          ${repeat(7,i=>`<path d="M435 223Q508 ${166+9*i} 568 ${130+6*i}M441 235Q508 ${231+10*i} ${571-8*i} ${268+7*i}"
            fill="none" stroke="${i%2?'#da3618':'#ffbe66'}" stroke-width="3"/>`)}
          <path d="M453 207q44-54 98-56M463 235Q532 245 568 274" fill="none" stroke="#ffe196"
            stroke-width="4" stroke-dasharray="3 7" stroke-linecap="round"/>
        </g>
        <path d="M98 247Q140 138 264 134Q352 131 430 207Q446 222 429 247
          Q246 352 101 266L111 252Z" fill="url(#mi-carp)" stroke="#6e151b" stroke-width="4"/>
        <path d="M213 148Q218 262 174 289Q230 308 341 280Q415 248 428 239L432 210Q314 111 213 148Z"
          fill="#a91d1f" opacity=".82"/>
        ${rows.map((n,i)=>repeat(n,j=>`<g transform="translate(${218+i*18} ${220+(j-(n-1)/2)*19})">
          <path d="M0 -9Q21 2 0 9Q12 0 0 -9Z" fill="#ffc85f" stroke="#ffdd7b" stroke-width="1"/>
          <path d="M0 -4Q8 0 0 4Q-6 2-5 0Z" fill="#ffebac"/></g>`)).join('')}
        <path d="M112 232Q183 111 313 151M105 266Q231 344 424 240" fill="none" stroke="#ffea91" stroke-width="4"/>
        <path d="M183 167Q179 231 216 241Q178 302 138 255" fill="#e63a18" stroke="#8f2121" stroke-width="4"/>
        <path d="M186 186q-1 27 20 46q-31 29-49 4M170 191q-8 33 21 43q-16 12-24 3"
          fill="none" stroke="#ffd381" stroke-width="3.2"/>
        <circle cx="148" cy="213" r="20" fill="#ffe18d" stroke="#831116" stroke-width="4"/>
        <circle cx="143" cy="214" r="12" fill="#35171c"/><circle cx="140" cy="210" r="4" fill="#fff7cb"/>
        <path d="M107 246Q55 268 45 216T67 208M100 263Q33 303 70 318T83 300" fill="none" stroke="#711620" stroke-width="7"/>
        <path d="M107 246Q55 268 45 216T67 208M100 263Q33 303 70 318T83 300" fill="none" stroke="#ffb14a" stroke-width="3"/>
        <path d="M220 251Q245 295 275 311Q316 324 326 290Q288 247 220 251Z"
          fill="url(#mi-tail)" stroke="#791220" stroke-width="3"/>
        ${repeat(5,i=>`<path d="M231 257L${276+10*i} ${305-i*4}" stroke="#ffd777" stroke-width="2.5"/>`)}
        ${bronzeStud(184,243,12)}${bronzeStud(423,222,12)}
      </g>${done?magistrate():''}</g>`;
  }
  function vertical(x,y,size,label,color){
    return `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" text-anchor="middle" font-weight="bold">
      ${Array.from(label,(glyph,i)=>`<tspan x="${x}" dy="${i?size*1.15:0}">${glyph}</tspan>`).join('')}
      </text>`;
  }
  function bill(){
    return `<g transform="rotate(-6 300 220)">
      <path d="M137 60L490 48L496 370L475 360L449 391L132 398Z" fill="#613221" stroke="#e8b56a" stroke-width="2"/>
      <path d="M161 42L194 43L208 49L256 44L464 42L464 382L419 385L405 379L161 385Z"
        fill="url(#mi-order)" stroke="#aa7041" stroke-width="1.4"/>
      ${[9,14].map(h=>`<rect x="${161+h}" y="${42+h}" width="${303-2*h}" height="${340-2*h}" stroke="#aa3522" stroke-width="2" fill="none"/>`).join('')}
      ${repeat(6,i=>`<path d="M${191+i*37} 56v312" stroke="#af5840" stroke-width="1" opacity=".6"/>`)}
      <path d="M171 143L458 144M181 277L451 271" stroke="#fff5b7" stroke-width="3" opacity=".73"/>
      <path d="M170 141L456 141M181 275L451 269" stroke="#a76443" stroke-width="2" opacity=".48"/>
      <path d="M381 65H433V350H381Z" fill="#883022" stroke="#853e26" stroke-width="2"/>
      ${vertical(407,117,38,'鲤鱼过河','#fff1b5')}
      ${vertical(356,96,23,'陆家班','#4d271e')}
      ${vertical(321,145,23,'初更','#54291d')+vertical(284,173,23,'二更','#54291d')+vertical(247,201,23,'三更','#54291d')}
      ${repeat(3,i=>`<path d="M${332-i*37} ${118+i*27}q-10 14 -21 55l21 -39M${328-i*37} ${145+i*27}l-18 -12"
        fill="none" stroke="#8c2f22" stroke-width="4"/>`)}
      ${vertical(211,269,26,'船歇','#953225')}
      <g fill="none" stroke="#4c2d28" stroke-width="3.7">
        <path d="M243 321q47 14 112-17l-16 23q-42 15-84 7Z"/>
        <path d="M271 324l71-66M338 264l21-25M286 320q9-42 49-14"/>
        <path d="M264 346q18-8 40-2t48-3M233 339l-17 2" stroke-width="1.8"/>
      </g>
      <g transform="rotate(8 321 206)">
        <path d="M304 190l38 -1 -1 39h-38Z" stroke="#9c211a" stroke-width="3" fill="#cc3923" opacity=".76"/>
        ${vertical(324,206,14,'豆娘','#fff1bb')}
      </g>
      ${[30,386].map(y=>`<g transform="translate(0 ${y})">
         <path d="M114 8H504V32H114Z" fill="url(#mi-box)" stroke="#64341c" stroke-width="3"/>
         <path d="M107 4H136V36H107ZM486 4H511V36H486Z" fill="url(#mi-brass)" stroke="#6f361a" stroke-width="2.5"/>
         <path d="M120 4v32M498 4v32" stroke="#7c4525" stroke-width="3"/></g>`).join('')}
      <path d="M501 47Q590 119 503 182" fill="none" stroke="#951d1f" stroke-width="7"/>
      <path d="M501 46Q588 118 503 180" fill="none" stroke="#ed5934" stroke-width="2"/>
      ${tie(504,181,26)}${redSilk(511,174,-18)}
    </g>`;
  }
  function theater(){
    return `<g class="mi-theater">
      <path d="M40 61H601V384H40Z" fill="url(#mi-screen)" stroke="#30171b" stroke-width="8"/>
      <circle cx="402" cy="169" r="73" fill="#fffcee"/>
      <path d="M42 319v-77l108 26 29-22 18 3 43-39 19 11 24-49 23 41 69 14 20 46 31-11 46-69 90 73v83Z"
        fill="#ce8649" opacity=".29"/>
      <path d="M42 323L98 214L137 235L185 258L211 281L243 262L314 306L367 304L440 285L513 237L549 249V333H42Z"
        fill="#9b4d37" opacity=".46"/>
      <g fill="#763524">
        <path d="M264 144q14 -5 21 6q10 -13 23 -5q-18 4 -23 13q-12 -13 -21 -14Z"/>
        <path d="M303 116q7 -2 15 5q7 -10 19 -6q-11 2 -19 12q-7 -8 -15 -11Z"/>
      </g>
      <path d="M520 214Q498 227 461 221Q485 239 534 233L518 319H537V205Z" fill="#68291f"/>
      ${repeat(8,i=>`<path d="M51 ${317+i*8}q23 -6 57 0t85 0t79 0t92 0t60 0t86 0t70 0"
        stroke="#7c3e2d" stroke-width="2.4" fill="none" opacity=".71"/>`)}
      <g class="mi-tumble">
        <path d="M454 167q-26 8-28 35q21 12 55 4q7-31-27-39Z" fill="#ad281c" stroke="#672022" stroke-width="3"/>
        <path d="M437 179l-18 10-11 -14 4 -5 8 6 26 -6M473 182l18-14-1 -14 4 -2 7 20-24 21"
          fill="#672022" stroke="#672022" stroke-width="4"/>
        <path d="M430 203l-9 23-16-4V215h8l6-18M470 206l6 9-12 2v7h21l-5 -23" fill="#572124"/>
        <circle cx="450" cy="156" r="18" fill="#6b2422"/>
        <circle cx="441" cy="155" r="3" fill="#f8c353"/>
        <path d="M433 143q29-45 39 1l19-7v8l-84 6v-11Z" fill="#3b1d22"/>
      </g>
      <g class="mi-splash" fill="none" stroke="#923821" stroke-width="4" stroke-linecap="round">
        <path d="M406 314q-11-38-37-39M420 309l1-56M432 309q25-46 46-32M448 316l44-17"/>
        <ellipse cx="423" cy="322" rx="56" ry="6"/>
      </g>
      <g class="mi-skiff" fill="#491d24" stroke="#4e1d23" stroke-width="3">
        <path d="M179 303q91 20 228 -10l-35 32-174 4Z"/>
        <path d="M251 305q12 -66 96 -54l24 42M295 254l42 42M269 268l14 35" fill="none" stroke-width="6"/>
        <circle cx="230" cy="229" r="13"/><circle cx="222" cy="216" r="7"/>
        <path d="M231 241Q244 240 236 260L255 304L211 307L226 277L211 264L191 267L190 257L211 253Z"/>
        <path d="M221 246Q201 245 188 235Q170 213 149 233Q177 229 183 242L216 253Z" fill="#b93720" stroke="none"/>
        <path class="mi-pole" d="M162 346l56-126" fill="none" stroke-width="5"/>
        <path d="M218 317q14 6 59 0m11-1l55-4M289 265q7-6 48 -6" fill="none" stroke="#e6ac60" stroke-width="2"/>
      </g>
      <g class="mi-shadowfish" fill="#b43321" stroke="#651d21" stroke-width="2">
        <path d="M385 263q46-39 89-6l26 -17-8 36-22 -10q-45 32-85 -3Z"/>
        <circle cx="403" cy="262" r="4" fill="#ffe9ac"/>
        <path d="M411 253q9 9 0 17M422 253q14 7 0 14M436 253q14 7 0 14M451 253q14 7 0 14"
          stroke="#ffca76" stroke-width="3" fill="none"/>
      </g>
      ${[0,1].map(m=>`<g transform="translate(${m?640:0} 0) scale(${m?-1:1} 1)">
        <path d="M32 48H266Q238 124 113 153L157 389H31Z" fill="url(#mi-tail)" stroke="#69301e" stroke-width="4"/>
        <path d="M57 54Q74 112 111 148Q109 237 132 389M149 48Q137 124 106 143Q74 269 84 390" fill="none" stroke="#911321" stroke-width="10"/>
        <path d="M266 51Q245 123 111 153L156 388" fill="none" stroke="#ffca6b" stroke-width="5"/>
        <path d="M41 152l74-9" stroke="#ffc473" stroke-width="8"/>
        ${redSilk(105,140,-8)}
      </g>`).join('')}
      <path d="M16 32H624L615 55H24ZM24 385H615L637 414H5Z"
        fill="url(#mi-box)" stroke="#6f2415" stroke-width="4"/>
      <path d="M258 17H379L383 72H251Z" fill="#542023" stroke="#f3b05a" stroke-width="3"/>
      <text x="317" y="56" text-anchor="middle" fill="#ffe8a9" font-size="30" letter-spacing="4">陆家班</text>
      ${bronzeStud(53,45)}${bronzeStud(580,45)}
    </g>`;
  }

  // Pin coordinates are separate from their drawn anchors so a fingertip
  // never hides the thing being inspected.
  const marks=[
    [[162,172,64,99],[307,309,242,407],[488,328,565,400]],
    [[283,196,239,63],[332,239,393,404],[488,155,570,79]],
    [[280,207,324,67],[503,205,558,77],[136,341,66,395]],
    [[402,121,535,82],[288,192,89,161],[312,308,137,397]]
  ];
  const illustration=(i,rows,done)=>[
    ()=>comb(rows[0].choice==='board'),()=>bamboo(done),()=>fish(rows[2].choice==='boat',done),done?theater:bill
  ][i]();
  const count=mask=>(mask&1)+((mask>>1)&1)+((mask>>2)&1);
  const complete=rows=>rows.length===4&&rows.every(r=>r.mask>=solved);
  const seen=(mask,i)=>!!(mask&(1<<i));
  function rail(rows,index){
    const collected=complete(rows),letter=rows[3]?.mask===letterRead;
    return `<nav class="mi-rail" aria-label="拾遗篇目">
      ${titles.map((t,i)=>{
        const credit=i===4,available=credit?collected:i<rows.length;
        const read=credit?letter:rows[i]?.mask>=solved;
        const label=available?(credit?C.heroes[rows[3].choice].name+'的回信':t):
          credit?'回信 · '+rows.filter(r=>r.mask>=solved).length+'/4':'第'+stages[i]+'幕后';
        return `<button data-act="margin-page" data-n="${i}" aria-current="${index===i?'page':'false'}"
          ${available?'':'disabled'} class="${read?'mi-read':available?'mi-new':''}">
          <i>${credit?ico('quill',22):numerals[i]}</i>${esc(label)}
          ${!available?ico('lock',18):read?ico('check',22):'<em aria-label="未读"></em>'}
          </button>`;
      }).join('')}</nav>`;
  }
  function drawing(rows,c,f,done){
    const i=c.index,mask=rows[i].mask,pins=done?[]:marks[i];
    const trail=pins.map(([x,y,u,v],n)=>`<g class="mi-wire ${seen(mask,n)?'found':''}">
        <path d="M${x} ${y}L${u} ${v}"/>
        <path d="M${x} ${y-7}l7 7-7 7-7-7Z"/></g>`).join('');
    const buttons=pins.map(([,,x,y],n)=>`<button data-act="margin-find" data-n="${n}"
      style="left:${x/6.4}%;top:${100*y/460}%" class="mi-pin ${seen(mask,n)?'found':''} ${n===c.last?'active':''}"
      aria-label="${seen(mask,n)?'复看':'查看'}${f.details[n][0]}" aria-keyshortcuts="${n+1}">
      <span>${seen(mask,n)?ico('check',25):n+1}</span></button>`).join('');
    return `<section class="mi-desk" style="--mi-bg:url('${asset('story/'+f.scene+'.webp')}')" aria-label="${titles[i]}">
      <div class="mi-location">${ico('quill',23)} ${f.site}</div>
      <div class="mi-table ${done?'mi-playing':''}">
        <svg viewBox="0 0 640 460" role="img" aria-label="${done&&i===3?'纸影戏台':titles[i]}">
          ${pigments()}<g class="mi-art">${illustration(i,rows,done)}</g>${trail}</svg>
        ${buttons}
      </div>
      <div class="mi-caption">
        ${done?`<button data-act="margin-play">${ico(i===2?'swap':i===3?'play':'music',22)} <span>${f.play}</span></button>`:
          mask>=allClues?`${ico('check',23)} 三处都看过了`:`轻触数字查看 <strong>${count(mask)} / 3</strong>`}
      </div></section>`;
  }
  function inspect(rows,c,f){
    const mask=rows[c.index].mask,ready=mask>=allClues;
    return `<article class="mi-sheet mi-inspect" aria-live="polite">
      <h3>${f.title}</h3><p>${f.lead}</p>
      <div class="mi-lines">
      ${f.details.map(([name,copy],n)=>`<button data-act="margin-find" data-n="${n}" class="mi-line ${seen(mask,n)?'found':''} ${c.last===n?'active':''}">
        <i>${n+1}</i><b>${name}</b>${seen(mask,n)?`<span>${copy}</span>`:`<span class="mi-blank">${ico('scout',22)} 查看</span>`}
      </button>`).join('')}</div>
      ${ready?`<div class="mi-question"><h4>${f.ask}</h4>
        <div class="mi-answers">${f.answers.map((a,n)=>`<button data-act="margin-guess" data-n="${n}"
          class="${c.wrong===n?'tried':''}" aria-keyshortcuts="${n+1}"><kbd>${n+1}</kbd>${a}</button>`).join('')}</div>
        <p class="mi-hint" role="status">${c.wrong==null?'':f.hint}</p></div>`:
        `<div class="mi-question mi-quiet">${ico('quill',22)} ${f.ask}</div>`}
    </article>`;
  }
  function conclusion(rows,index,f){
    const missing=rows.findIndex(r=>r.mask<solved);
    const next=missing>=0?missing:complete(rows)?4:-1;
    const forward=next===4?'拆阅回信':next>=0?'查看'+titles[next]:'返回';
    return `<article class="mi-sheet mi-tale" aria-live="polite">
      <div class="mi-proof"><b>拾</b><b>遗</b></div><h3>${f.reveal}</h3>
      <div class="mi-prose">${f.story.map(p=>`<p>${p}</p>`).join('')}</div>
      <div class="mi-finish">
        <button data-act="margin-review">${ico('refresh',20)} 再看线索</button>
        <button class="mi-red" data-act="${next<0?'dismiss':'margin-page'}" data-n="${next}">${forward} ${ico('next',20)}</button>
      </div></article>`;
  }
  function response(rows){
    const id=rows[3].choice,post=letter(rows);
    return `<section class="mi-postcard" style="--mi-bg:url('${asset('epilogue/'+id+'.webp')}')">
        <div>${ico('quill',24)} ${post.name}的回信</div>
        <p>${post.scrap}</p></section>
      <article class="mi-sheet mi-tale mi-letter">
        <h3>${post.title}</h3>
        <div class="mi-prose">${post.body.map(p=>`<p>${p}</p>`).join('')}
        <div class="mi-sign">${post.name}　手书</div>
        <p class="mi-answer">${ico('quill',22)} ${post.answer}</p></div>
        <div class="mi-finish">
          <button data-act="margin-page" data-n="0">${ico('back',21)} 从头翻看</button>
          <button class="mi-red" data-act="dismiss">收起回信 ${ico('check',21)}</button>
        </div>
      </article>`;
  }
  function show(app,c){
    const rows=route(app,c.source),i=c.index;
    if(!rows[i]&&!(i===4&&complete(rows)))return '';
    const f=i===4?null:leaf(rows,i),done=rows[i]?.mask>=solved&&!c.review;
    const inside=i===4?response(rows):drawing(rows,c,f,done)+(done?conclusion(rows,i,f):inspect(rows,c,f));
    return rail(rows,i)+`<div class="mi-diptych">${inside}</div>`;
  }
  function action(app,k,n,id){
    const pages=app.pages,c=pages.current;
    if(k==='margins'){
      const rows=route(app,id);
      if(!rows.length||c?.type==='margins')return;
      const first=rows.findIndex(r=>r.mask<solved);
      const index=first>=0?first:rows[3]?.mask===letterRead?4:rows.length-1;
      pages.open('margins',{source:id??null,index});
      return;
    }
    if(c?.type!=='margins')return;
    const rows=route(app,c.source),r=rows[c.index];
    const remember=(row,mask)=>{
      if(row.mask===mask)return;
      app.profile.margins[row.token]=mask;
      app.persist('profile',app.profile);
    };
    const valid=Number.isInteger(n)&&n>=0&&n<3;
    let sound='paper';
    if(k==='margin-page'){
      if(!Number.isInteger(n)||(!rows[n]&&!(n===4&&complete(rows))))return;
      if(n===4)remember(rows[3],letterRead);
      Object.assign(c,{index:n,last:null,wrong:null,review:false});
    }else if(!r)return;
    else if(k==='margin-review'){
      if(r.mask<solved)return;
      Object.assign(c,{last:null,wrong:null,review:true});
    }else if(k==='margin-play'){
      if(r.mask<solved||c.review)return;
      const table=document.querySelector('.mi-table');
      if(table){
        table.classList.remove('mi-playing');
        if(c.index===2){
          const back=table.classList.toggle('mi-turned');
          table.querySelector('svg').setAttribute('aria-label',back?'纸官人':'纸鲤鱼');
          document.querySelector('[data-act="margin-play"] span').textContent=back?'翻回纸鱼':'翻看背面';
        }
        void table.offsetWidth;
        table.classList.add('mi-playing');
      }
      app.audio.sfx(leaf(rows,c.index).sound);
      return;
    }else if(k==='margin-find'){
      if(!valid||r.mask>=solved&&!c.review)return;
      remember(r,r.mask|(1<<n));c.last=n;
    }else if(k==='margin-guess'){
      if(!valid||r.mask<allClues||r.mask>=solved&&!c.review)return;
      const f=leaf(rows,c.index);
      if(f.correct===n){
        remember(r,Math.max(r.mask,solved));
        c.review=false;c.wrong=null;sound=f.sound;
      }else{c.wrong=n;sound='error';}
    }else return;
    const restore=document.activeElement?.matches('button:focus-visible');
    app.audio.sfx(sound);pages.repaint();
    if(restore){
      const target=document.querySelector('.mi-finish .mi-red, .mi-answers button:not(.tried), .mi-pin:not(.found)');
      target?.focus({preventScroll:true});
    }
  }
  function key(app,e){
    const k=e.key.toLowerCase(),c=app.pages.current;
    if(c?.type!=='margins')return false;
    const digit=/^[123]$/.test(k),arrows=k==='arrowright'||k==='arrowleft';
    const forward=(k==='enter'||k===' ')&&!e.target?.matches('button');
    if(!digit&&!arrows&&!forward)return false;
    e.preventDefault();
    if(e.repeat)return true;
    const rows=route(app,c.source),r=rows[c.index];
    if(arrows){
      const total=rows.length+(complete(rows)?1:0);
      if(total>1)action(app,'margin-page',(c.index+(k==='arrowright'?1:-1)+total)%total);
    }else if(digit&&r){
      action(app,r.mask>=allClues?'margin-guess':'margin-find',Number(k)-1);
    }else if(forward){
      document.querySelector('.mi-finish .mi-red, .mi-pin:not(.found)')?.click();
    }
    return true;
  }
  C.Margins={load,status,show,action,key};
})(globalThis.Folio);
