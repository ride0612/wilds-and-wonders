/* Derive the next suggestion from the player's actual hand. No tutorial cursor:
 * buying out of order, restoring, changing formation or undoing just recomputes it. */
(function(C){
  'use strict';
  const {$,ico,esc}=C.V;
  const touch=()=>matchMedia('(pointer:coarse)').matches;
  const cue=(icon,label,text,action,indices=[],slot)=>({icon,label,text,action,indices,slot});

  function upgrade(p){
    // Recommend a purchase only when the complete upgrade is in reach. A
    // two-star upgrade can consume its last ticket even on a full bench.
    for(const id of new Set(p.shop.filter(Boolean))){
      const n=C.owned(p,id),need=3-n,h=C.heroes[id];
      if(n<1||n>=3||p.gold<need*h.cost||!C.canFit(p,id))continue;
      const offers=p.shop.flatMap((x,i)=>x===id?[i]:[]).slice(0,need);
      if(offers.length===need)
        return cue('star','升二星　'+n+' / 3','点金框再招'+(need===2?'两':'一')+'位'+h.name,'buy',offers);
    }
  }

  function gear(p,selected){
    const bag=p.bag,first=selected>=0?selected:0,id=bag[first];
    if(!id)return;
    const partner=bag.findIndex((other,i)=>first!==i&&C.combine(id,other));
    if(partner>=0){
      const next=selected<0?first:partner;
      return cue('bag','合成 · '+C.items[C.combine(id,bag[partner])].name,
        (selected<0?'先点左下角的':'再点')+C.items[bag[next]].name,'item',[next]);
    }
    // A player can put either component directly on a hero first. Prefer the
    // matching in-place craft, then the best compatible hero still on the field.
    let pick;
    p.board.forEach((u,slot)=>{
      if(!u)return;
      const q=C.equipPreview(p,first,slot);
      if(!q.ok)return;
      const score=Number(q.combined)*2+C.fitItem(q.item,u.id);
      if(!pick||score>pick.score)pick={slot,score,q,name:C.heroes[u.id].name};
    });
    if(!pick)return;
    const {slot,name,q}=pick,wear=C.items[id].name;
    const effect=q.combined?'合成并装备':q.item==='firepen'?'，普攻更快':'装备';
    return cue('bag',(q.combined?'合成':'装备')+' · '+C.items[q.item].name,
      selected<0?'点'+wear+'，再点'+name:'点'+name+effect,
      selected<0?'item':'wear',selected<0?[first]:[],slot);
  }

  function next(a){
    const g=a.game,p=a.p;
    if(g.net?.waiting)return cue('time','等候',g.net.note||'等待其他棋手');
    if(a.scouting)return cue('scout','侦察中','上半场 · '+a.foe.name);
    if(!a.canPlan)return;
    const guided=a.settings.guidance,first=guided&&g.round===1;
    const n=p.board.filter(Boolean).length,sel=C.unitAt(p,a.selected);
    if(a.bagIndex>=0){
      const selected=p.bag[a.bagIndex];
      if(!selected)return;
      const canCraft=p.bag.some((x,i)=>i!==a.bagIndex&&C.combine(selected,x));
      const canWear=[...p.board,...p.bench].some((u,i)=>u&&C.equipPreview(p,a.bagIndex,i).ok);
      return (first&&gear(p,a.bagIndex))||cue('bag',C.items[selected].name,
        canCraft?(canWear?'点好汉穿戴或点散件合成':'点另一件散件合成'):canWear?'点己方好汉装备':'装备栏已满');
    }
    if(sel){
      const h=C.heroes[sel.id],seat=a.selected>=28;
      return cue(h.role,h.title+' · '+h.name,seat?
        (n<p.level?'点下半场空位上阵':'已满员，点场上好汉换位'):
        (touch()?'点格换位，长按看详情':'点格换位，右键看详情'));
    }
    if(!guided)return;
    // Finish the player's own action first if they started with their gear.
    const item=first&&gear(p,-1);
    if(item&&p.bag.length===1)return item;
    const buy=first&&upgrade(p);
    if(buy)return buy;
    if(n<p.level&&p.bench.some(Boolean))
      return cue('people','可上阵　'+n+' / '+p.level,'点自动补位或拖入棋盘','deploy');
    if(first){
      if(item)return item;
      if(n<p.level){
        const cards=p.shop.flatMap((id,i)=>id&&C.heroes[id].cost<=p.gold&&C.canFit(p,id)?[i]:[]);
        if(cards.length)return cue('people','可上阵　'+n+' / '+p.level,'点金框招募，再补位','buy',cards);
      }
      return cue('check','准备就绪',g.net?'点右下角准备开战':'点右下角开始战斗','start');
    }
    if(g.round===2)return cue('stack','阵容羁绊','同名好汉只算一人');
    if(g.round===3)return cue('coin','利息 · 上限 5 金','每存 10 金多得 1 金');
    if(g.round>=22)return cue('crown','决胜','本回合起落败即淘汰');
  }

  // The bag, market and reserve can each be redrawn without the others.
  // Paint the same targets after a partial redraw (e.g. a codex pin).
  function mark(root){
    const hint=$('hint'),act=hint.dataset.cue;
    for(const el of root.querySelectorAll('.guide-focus'))el.classList.remove('guide-focus');
    if(!act||act==='wear')return;
    const indices=hint.dataset.indices;
    for(const el of root.querySelectorAll('button[data-act="'+act+'"]:enabled')){
      if(!indices||indices.split(' ').includes(el.dataset.n))el.classList.add('guide-focus');
    }
  }

  function tag(a,slot){
    $('guideName')?.remove();
    if(slot==null)return;
    const p=C.space.point(slot),name=C.heroes[a.p.board[slot].id].name;
    // Keep the marker inside this piece's hex. Do not put a name across
    // another piece if the player crowds two rows together.
    if(a.board.stand.some(f=>!f.bench&&f.u.slot!==slot&&Math.abs(f.x-p.x)<94&&
      f.y>p.y&&f.y-f.size*1.46-34<p.y+39))
      return '点第'+(1+Math.floor(slot/7))+'排第'+(1+slot%7)+'格的'+name;
    const label=document.createElement('span');
    label.id='guideName';label.setAttribute('aria-hidden','true');
    label.textContent=name;
    label.style.left=p.x+'px';label.style.top=(p.y+6)+'px';
    $('field').appendChild(label);
  }

  function render(a){
    const h=$('hint'),d=next(a),cancel=a.bagIndex>=0||a.selected>=0||a.scouting;
    const position=tag(a,d?.slot);
    h.hidden=!d;
    h.dataset.cue=d?.action||'';
    h.dataset.indices=d?.indices.join(' ')||'';
    h.innerHTML=d?`<div class="hint-bar"><div role="status" aria-atomic="true">
        <b>${ico(d.icon,18)} ${esc(d.label)}</b><span>${esc(position&&d.action==='wear'?position:d.text)}</span></div>
        ${a.game.net?.waiting?'':cancel?`<button data-act="cancel" aria-label="取消">${ico('close',18)}</button>`:
        `<button data-act="hideHints" data-tip="plain:关闭新手提示，可在设置重新开启" aria-label="关闭新手提示">${ico('close',18)}</button>`}</div>`:'';
    mark($('match'));
  }

  function controls(a){
    if(a.scouting)return '正在侦察阵容';
    const g=a.game;
    if(a.combat){
      if(a.review)return touch()?'拖动进度条回看':'← → 逐秒回看　·　S 战报';
      return touch()?(a.battleShop?'点查看战况返回':'点头像看战况'):'空格 暂停　·　S 跳过';
    }
    if(g.net)return '已准备 '+g.net.ready+' / '+g.net.total;
    return touch()?'长按棋子看详情':'<kbd>空格</kbd> 开战';
  }
  C.Guidance={next,render,mark,controls};
})(globalThis.Folio);
