/* Mouse, keyboard and single-touch board control. The ghost and all canvas layers
 * ignore hit tests. One drag represents at most one request to the rules engine. */
(function(C){
  'use strict';
  const {$,ico,face,money,item}=C.V;
  const num=b=>b?.dataset.n===undefined?undefined:Number(b.dataset.n);
  const inField=t=>!!t?.closest('#field');
  const control=t=>t?.closest('button[data-act]');
  const bagAt=t=>t?.closest('button[data-act="item"]');
  const unlockEvents=['pointerdown','keydown'];
  class Input{
    constructor(a){
      this.a=a;this.press=null;this.hover=null;this.blockClick=false;
      for(const ev of unlockEvents)document.addEventListener(ev,()=>a.audio.unlock(),true);
      for(const ev of ['pointerdown','pointermove','pointerup','pointercancel','click','keydown','contextmenu','input','pointerover','focusin']){
        document.addEventListener(ev,e=>this[ev](e));
      }
      document.addEventListener('pointerout',e=>{if(!e.relatedTarget){this.hover=null;a.hud.clearTip();a.board.over=-1;}});
      document.addEventListener('scroll',()=>a.hud.clearTip(),true);
      window.addEventListener('dragstart',e=>e.preventDefault());
    }
    input(e){
      if(e.target.id==='replaySeek'){this.a.seekReview(e.target.valueAsNumber);return;}
      const k=e.target.dataset.volume;if(!k)return;
      const n=Number(e.target.value);this.a.setting(k,n/100);
      e.target.nextElementSibling.textContent=n+'%';
    }
    cancelDrag(){
      const a=this.a,b=a.board;
      if(this.press?.active)a.hud.clearTip();
      if(this.press?.timer)clearTimeout(this.press.timer);
      this.press=null;$('ghost').hidden=$('liquidate').hidden=true;
      $('field').classList.remove('drag');b.drag=b.over=-1;
      b.preview=a.p?.bag[a.bagIndex]||null;
    }
    pointercancel(e){if(e.pointerId===this.press?.pid)this.cancelDrag()}
    pointerdown(e){
      const a=this.a,b=a.board;
      if(!e.isPrimary||e.button!==0)return;
      this.blockClick=false;
      a.hud.clearTip();
      if(!a.inMatch||a.pages.current||a.game.phase!=='prepare'||a.busy)return;
      const {x,y}=a.loc(e.clientX,e.clientY);
      const bag=bagAt(e.target),field=inField(e.target);
      if(!bag&&!field)return;
      const slot=field?b.hit(x,y):-1,index=num(bag);
      const unit=C.unitAt(a.p,slot);
      const drag=a.canPlan&&(!!bag||!!unit);
      const press={slot,index,field,unit,x,y,pid:e.pointerId,drag,bag,active:false};
      if(bag&&e.pointerType==='touch'){
        const list=bag.closest('.item-list');
        if(list.scrollHeight>list.clientHeight){
          press.list=list;press.scroll=list.scrollTop;
        }
      }
      this.press=press;
      if(field)e.preventDefault();
      if(e.pointerType==='touch'&&(bag||slot>=0)){
        press.timer=setTimeout(()=>{
          if(this.press!==press||press.active)return;
          this.blockClick=true;this.cancelDrag();
          if(bag)a.pages.open('recipes',{id:a.p.bag[index]});
          else this.inspect(slot);
        },550);
      }
    }
    pointermove(e){
      if(!e.isPrimary)return;
      const a=this.a,b=a.board,{x,y}=a.loc(e.clientX,e.clientY);
      const p=this.press;
      if(!p){if(e.pointerType!=='touch')this.point(e.target,x,y);return;}
      if(p.pid!==e.pointerId)return;
      // In a full bag, swipe vertically to browse or drag sideways to equip.
      if(p.list&&!p.active){
        const dx=x-p.x,dy=y-p.y;
        if(!p.scrolling&&Math.hypot(dx,dy)<12)return;
        if(p.scrolling||Math.abs(dy)>Math.abs(dx)*1.3){
          clearTimeout(p.timer);p.scrolling=true;this.blockClick=true;
          p.list.scrollTop=p.scroll-dy;
          return;
        }
        p.list=null;
      }
      if(!p.drag)return;
      const ghost=$('ghost'),field=$('field'),sell=$('liquidate');
      if(!p.active){
        if(Math.hypot(x-p.x,y-p.y)<7)return;
        clearTimeout(p.timer);p.active=true;this.blockClick=true;
        a.hud.clearTip();field.classList.add('drag');
        if(p.bag){
          const k=a.p.bag[p.index];
          if(!k){this.cancelDrag();return;}
          ghost.innerHTML=item(k,59,false);b.preview=k;
        }else{
          b.drag=p.slot;
          sell.innerHTML=ico('coin',36)+'拖到这里出售 '+C.heroes[p.unit.id].name+money(C.price(p.unit));
          sell.hidden=false;ghost.innerHTML=face({avatar:p.unit.id},85);
        }
        ghost.hidden=false;
      }
      ghost.style.left=x+'px';ghost.style.top=y+'px';
      const target=document.elementFromPoint(e.clientX,e.clientY);
      b.over=inField(target)?b.hit(x,y,!p.bag):-1;
      if(!p.bag)sell.classList.toggle('hot',!!target?.closest('#market'));
      if(p.bag){
        const j=num(bagAt(target));
        const key=j!==undefined&&p.index!==j?'craft:'+p.index+':'+j:
          b.over>=0&&b.over<37&&C.unitAt(a.p,b.over)?'wear:'+p.index+':'+b.over:'';
        a.hud.showTip(key,x,y);
      }else{
        a.hud.showTip(b.over>=0&&b.over<37?'swap:'+p.slot+':'+b.over:'',x,y);
      }
    }
    pointerup(e){
      const a=this.a,p=this.press;if(!p||p.pid!==e.pointerId)return;
      const {x,y}=a.loc(e.clientX,e.clientY),b=a.board;
      const target=document.elementFromPoint(e.clientX,e.clientY);
      const to=inField(target)?b.hit(x,y,p.active&&!p.bag):-1;
      this.cancelDrag();
      if(p.scrolling)return;
      if(!a.canPlan&&!(p.field&&!p.active&&to>=100))return;
      if(p.active){
        if(p.bag){
          if(bagAt(target)){
            const k=num(bagAt(target));if(k!==p.index)a.act('combine',p.index,k);
          }else if(to>=0&&to<37&&C.unitAt(a.p,to))a.act('equip',p.index,to);
          else a.fail('请拖到己方好汉或另一件散件上');
        }else if(target?.closest('#market'))a.act('sell',p.slot);
        else if(to>=0&&to<37&&to!==p.slot)a.act('move',p.slot,to);
        else if(to<0&&y<615)a.fail('好汉只能部署在下半场');
        return;
      }
      // A quick swipe can suppress the browser's next tap-generated click.
      // Commit a tap on the same touch item once, even if a click follows.
      if(p.list&&bagAt(target)===p.bag&&!p.bag.disabled){
        this.blockClick=true;
        a.action('item',p.index);
        return;
      }
      if(!p.field||!inField(target))return;
      if(to===p.slot&&p.slot>=0)a.slot(p.slot);else if(to<0)a.cancel();
    }
    point(target,x,y){
      const a=this.a,b=a.board;
      if(a.theatre.active)return;
      b.focus=null;b.over=-1;b.preview=a.p?.bag[a.bagIndex]||null;
      $('field').classList.remove('pick');
      if(!target){a.hud.clearTip();return;}
      let anchor=target.closest('[data-tip]'),tip=anchor?.dataset.tip;
      if(tip&&!a.pages.current){
        const [kind,key]=tip.split(':');
        if(kind==='trait')b.focus=key;
        if(kind==='buy')b.focus=a.p.shop[Number(key)];
        if(kind==='bag')b.preview=a.p.bag[Number(key)];
      }
      if(inField(target)&&a.inMatch&&!a.pages.current){
        if(a.combat){
          const u=b.hitFighter(x,y);
          if(u)tip='fighter:'+u.uid;
        }else if(a.game.phase==='prepare'){
          const k=b.hit(x,y);
          const u=k>=100?C.unitAt(a.foe,k-100):C.unitAt(a.p,k);
          if(a.selected>=0&&k!==a.selected&&k>=0&&k<37)tip='swap:'+a.selected+':'+k;
          if(u){
            if(!tip)tip='slot:'+k;
            if(k<100&&a.canPlan)$('field').classList.add('pick');
          }
          b.over=k;
        }
      }
      if(!tip){a.hud.clearTip();return;}
      a.hud.showTip(tip,x,y,anchor);
    }
    pointerover(e){
      if(e.pointerType==='touch'||this.press)return;
      const b=control(e.target);
      if(b&&!b.disabled&&this.hover!==b)this.a.audio.sfx('hover');
      this.hover=b;
    }
    focusin(e){
      const t=e.target;if(!t.matches('button:focus-visible'))return;
      const r=t.getBoundingClientRect(),p=this.a.loc(r.left+r.width/2,r.top+r.height/2);
      this.point(t,p.x,p.y);
    }
    inspect(k){
      const a=this.a;
      const u=k>=100?C.unitAt(a.foe,k-100):C.unitAt(a.p,k);
      if(u)a.pages.open('unit',{unit:u,side:k>=100?1:0,slot:k});
    }
    contextmenu(e){
      const a=this.a;
      if(a.theatre.active){e.preventDefault();return;}
      if(e.target.closest('input'))return;
      e.preventDefault();if(a.pages.current||!a.game)return;
      const b=control(e.target),k=b?.dataset.act;
      if(k==='buy'){a.pages.open('codex',{id:a.p.shop[num(b)]});return;}
      if(k==='item'){a.pages.open('recipes',{id:a.p.bag[num(b)]});return;}
      if(!inField(e.target))return;
      const {x,y}=a.loc(e.clientX,e.clientY);
      if(a.combat){
        const u=a.board.hitFighter(x,y);
        if(u)a.pages.open('unit',{unit:u,side:u.side,live:true});
      }else if(a.game.phase==='prepare'){
        const slot=a.board.hit(x,y);
        if(slot>=0)this.inspect(slot);else a.cancel();
      }
    }
    click(e){
      const a=this.a;if(this.blockClick&&e.detail>0){this.blockClick=false;return;}
      if(e.target===$('overlay')){a.pages.back();return;}
      const b=control(e.target);if(!b||b.disabled)return;
      const k=b.dataset.act;
      if(!['buy','xp','lock','roll','deploy','sell','pick','read-next','item','slot','start'].includes(k))a.audio.sfx('click');
      a.action(k,num(b),b.dataset.k,b);
    }
    keydown(e){
      const a=this.a,g=a.game,k=e.key.toLowerCase(),pages=a.pages;
      if(e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
      if(k==='f11'){e.preventDefault();if(!e.repeat)a.full();return;}
      if(a.theatre.active){a.theatre.key(e);return;}
      if(k==='v'&&a.combat&&!pages.current&&!e.repeat){e.preventDefault();a.theatre.enter();return;}
      if(k==='escape'){
        e.preventDefault();if(e.repeat)return;
        if(this.press)this.cancelDrag();
        else if(pages.current)pages.back();
        else if(g&&['augment','draft'].includes(g.phase))pages.toggleChoices();
        else if(a.selected>=0||a.bagIndex>=0||a.scouting)a.cancel();
        else pages.open('settings');
        return;
      }
      if(pages.current?.type==='margins'&&C.Margins.key(a,e))return;
      if(pages.current?.type==='revisit'&&a.story.revisitKey(e))return;
      const seeking=e.target.id==='replaySeek'&&a.review&&!pages.current;
      if(e.target.matches('input,textarea,select')&&!seeking){
        if(k==='enter'&&pages.current?.type==='room')a.room.action('room-join');
        return;
      }
      if(k==='m'){if(!e.repeat)a.setting('muted');return;}
      if(a.review&&!pages.current&&(k==='arrowleft'||k==='arrowright')){
        e.preventDefault();
        a.seekReview(a.board.tape.time+(k==='arrowleft'?-1:1));
        return;
      }
      if(k===' '&&e.repeat)e.preventDefault();
      if(e.repeat)return;
      if(k==='enter'&&e.target.matches('button'))return;
      if(k==='tab'&&(!pages.current||pages.current.type==='codex')&&!e.shiftKey){
        e.preventDefault();
        if(pages.current)pages.back();else pages.open('codex');
        return;
      }
      if(pages.current){
        if((k===' '||k==='enter')&&pages.current.type==='result'){
          e.preventDefault();if(!g.net?.waiting)a.act('next');
        }else if(k===' '&&e.target===document.body)e.preventDefault();
        else if(k==='arrowright'||k==='arrowleft')pages.cycle(k==='arrowright'?1:-1);
        return;
      }
      if(!g||this.press)return;
      if(k===' '||k==='enter')e.preventDefault();
      if(g.phase==='story'){a.story.key(k);return;}
      if(k==='t'){a.speed();return;}
      if(a.combat){
        if(k===' '||k==='p')a.pause();
        if(k==='s')a.finish();
        return;
      }
      if(!a.canPlan){
        if(a.scouting&&k===' ')a.scout(-1);
        return;
      }
      if(k==='z'&&!g.net)a.act('undo');
      else if(k==='e'){
        const i=a.selected>=0?a.selected:a.board.over;
        if(i>=0&&i<37&&C.unitAt(a.p,i))a.act('sell',i);
      }else if(/^[1-5]$/.test(k))a.act('buy',Number(k)-1);
      else {
        const action={q:'deploy',d:'roll',f:'xp',l:'lock',' ':'start',enter:'start'}[k];
        if(action)a.act(action);
      }
    }
  }
  C.Input=Input;
})(globalThis.Folio);
