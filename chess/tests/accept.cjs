'use strict';
// node chess/tests/accept.cjs [easy|normal|hard] [--stress] [--retest]
// Real Chrome, ephemeral profile. No state injection or test-only game API.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {createHash} = require('node:crypto');
const stress = process.argv.includes('--stress');
const retest = process.argv.includes('--retest');
const out = path.resolve(__dirname, '../../.build/chess','accept'+(retest?'-retest':'')+(stress?'-stress':''));
const tmp = path.join(out, 'tmp');
fs.mkdirSync(tmp, {recursive:true});
process.env.TMPDIR = process.env.TMP = process.env.TEMP = tmp;
const {chromium} = require(require.resolve('playwright', {paths:[__dirname,
  path.join(require('node:os').homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node')]}));
const url = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const difficulty = process.argv.slice(2).find(k=>!['--stress','--retest'].includes(k)) || 'normal';
assert(['easy','normal','hard'].includes(difficulty));
const report = {difficulty, checks:[], rounds:[], saves:[], issues:[], errors:[], warnings:[], network:[], screenshots:[]};
const write = () => fs.writeFileSync(path.join(out, 'run.json'), JSON.stringify(report,null,2));
const digest = obj => createHash('sha256').update(JSON.stringify(obj)).digest('hex').slice(0,16);
const control = (act,n) => 'button[data-act="'+act+'"]' + (n == null ? '' : '[data-n="'+n+'"]');
let stage;
function step(label) {stage=label; console.log(label); write();}
async function main() {
  const browser = await chromium.launch({channel:'chrome',headless:true,downloadsPath:tmp,
    args:['--disable-background-networking','--disable-component-update','--disable-sync','--no-first-run']});
  report.chrome = browser.version();
  const context = await browser.newContext({offline:true,hasTouch:true,viewport:{width:1280,height:720},
    reducedMotion:'reduce',serviceWorkers:'block'});
  const page = await context.newPage(), cdp = await context.newCDPSession(page);
  page.setDefaultTimeout(5500);
  page.on('pageerror', e => report.errors.push([stage,e.stack]));
  page.on('console', m => {
    if (m.type()==='error') report.errors.push([stage,m.text(),m.location()]);
    if (m.type()==='warning') report.warnings.push([stage,m.text().slice(0,240)]);
  });
  page.on('request', r => { if (/^https?:/.test(r.url())) report.network.push(r.url()); });
  page.on('requestfailed', r => { if (r.failure()?.errorText!=='net::ERR_ABORTED') report.errors.push([stage,r.url(),r.failure()]); });
  const select = (act,n) => page.locator(control(act,n)+':visible');
  const click = (act,n) => select(act,n).click();
  const key = k => page.keyboard.press(k);
  const wait = ms => page.waitForTimeout(ms);
  const state = () => page.evaluate(()=>{
    const a=Folio.app, g=a.game;
    return {phase:g?.phase,round:g?.round,selected:a.selected,bagIndex:a.bagIndex,p:a.p,rank:g?.rank,
      panel:a.pages.current?.type,review:a.review,paused:a.paused,speed:a.settings.speed,time:a.board.tape?.time,
      choices:g?.choices,rerolled:g?.rerolled,history:a.profile.history,scout:a.scoutId};
  });
  const frozen = async () => digest(await page.evaluate(()=>Folio.app.game));
  const shot = async label => {
    const file = label+'.jpg';
    await page.screenshot({path:path.join(out,file), quality:88});
    report.screenshots.push(file);
  };
  async function verify(ok,label,data) {
    if (ok) report.checks.push(label);
    else {
      report.issues.push({stage,label,data});
      console.error('FAIL',label,JSON.stringify(data)?.slice(0,250));
      await shot('issue-'+report.issues.length);
    }
  }
  async function assertPhase(phase) {
    const s=await state();
    assert.equal(s.phase,phase,stage+' expected '+phase+' got '+s.phase);
    return s;
  }
  const center = async locator => {
    const box=await locator.boundingBox();
    assert(box, 'missing '+locator);
    return {x:box.x+box.width/2,y:box.y+box.height/2};
  };
  // Read positions from the game's actual accessible tiles, not nominal screen pixels.
  const tile = i => center(page.locator(control('slot',i)));
  const body = async (slot,uid) => page.evaluate(({slot,uid})=>{
    const f=Folio.app.board.rendered.find(f=>uid ? f.u.uid===uid : f.u.slot===slot);
    if (!f) return null;
    const r=document.querySelector('#stage').getBoundingClientRect();
    return {x:r.left+f.x*r.width/1600,y:r.top+(f.y-.65*f.size)*r.height/900,
      name:Folio.heroes[f.u.id].name,id:f.u.id,uid:f.u.uid};
  },{slot,uid});
  async function drag(from,to,touch=false,stepMs=0) {
    const send=(type,point)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[{x:point.x,y:point.y,id:1}]:[]});
    if(touch) await send('touchStart',from);
    else {await page.mouse.move(from.x,from.y);await page.mouse.down();}
    for (let i=1;i<=6;i++) {
      if(stepMs)await wait(stepMs);
      const pt={x:from.x+(to.x-from.x)*i/6,y:from.y+(to.y-from.y)*i/6};
      if (touch) await send('touchMove',pt); else await page.mouse.move(pt.x,pt.y);
    }
    if(touch) await send('touchEnd'); else await page.mouse.up();
  }
  async function tip(pt, pattern, label) {
    await page.mouse.move(pt.x,pt.y);
    const info=page.locator('#info');
    const detail=await info.innerText(), b=await info.boundingBox(), v=page.viewportSize();
    await verify(b && (!pt.name||detail.includes(pt.name)) && pattern.test(detail) &&
      b.x>=0 && b.y>=0 && b.x+b.width<=v.width+1 && b.y+b.height<=v.height+1 &&
      !/undefined|NaN/.test(detail),label,{detail,b,pt});
    return detail;
  }
  const ready=async()=>{await page.locator('#splash').waitFor({state:'hidden'});await select('solo').waitFor();};
  async function resume(phase,viaHome=false) {
    const s=await assertPhase(phase), hash=await frozen();
    if(viaHome) {await click('settings');await click('to-home');}
    await page.reload({waitUntil:'domcontentloaded'});await ready();
    assert.match(await select('solo').innerText(),/继续对局/);
    await click('solo');
    const resumed=await assertPhase(phase);
    assert.equal(await frozen(),hash,'save diverged at '+phase);
    assert.equal(s.round,resumed.round);
    report.saves.push({phase,round:s.round,hash,viaHome});
    report.checks.push('resume '+phase);
  }
  try {
    step('file: isolated startup');
    await page.goto(url,{waitUntil:'domcontentloaded'});await ready();
    assert.equal(await page.evaluate(()=>location.protocol),'file:');
    await click('settings');
    if(!stress)await page.locator('[data-k="quality"][data-v="lite"]').click();
    for(const name of ['motion','muted']) {
      const button=page.locator('button[data-k="'+name+'"]');
      if((await button.getAttribute('aria-pressed')==='true')!==(name==='muted'))await button.click();
    }
    await page.locator('.settings-list [data-act="dismiss"]').click();
    await click('solo');
    await page.locator('[data-act="difficulty"][data-k="'+difficulty+'"]').click();
    await click('go');
    let s=await assertPhase('prepare');
    report.initial=await page.evaluate(()=>({seed:Folio.app.game.seed,players:Folio.app.game.players.length,
      quality:Folio.app.settings.quality,mode:Folio.app.mode,difficulty:Folio.app.game.difficulty}));
    assert.deepEqual(report.initial,{seed:report.initial.seed,players:8,quality:stress?'high':'lite',mode:'solo',difficulty});
    await shot('start');
    const roster=await page.evaluate(()=>Folio.heroes);
    if(stress) {
      step('default 3D, right click and touch hold');
      report.graphics=await page.evaluate(()=>({failed:Folio.app.board.failed,
        webgl:!!Folio.app.board.renderer,visible:!document.querySelector('#world').hidden,
        actors:Folio.app.board.actors.size}));
      const oak=await body(3);
      await page.mouse.click(oak.x,oak.y,{button:'right'});
      assert.equal((await state()).panel,'unit');
      await key('Escape');
      await click('settings');
      await page.locator('[data-k="quality"][data-v="lite"]').click();
      await page.locator('.settings-list [data-act="dismiss"]').click();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:oak.x,y:oak.y,id:2}]});
      await wait(720);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await verify((await state()).panel==='unit','long press opens unit info');
      if((await state()).panel) await key('Escape');
      const store=await frozen();
      await page.mouse.move(oak.x,oak.y);await page.mouse.down();
      await page.mouse.move(600,665,{steps:4});await key('Escape');await page.mouse.up();
      assert.equal(await frozen(),store,'cancelled sale');
      await verify(!(await page.locator('#ghost').isVisible())&&!(await page.locator('#liquidate').isVisible()),'Escape clears sale');
      await page.setViewportSize({width:844,height:390});
      await key('1');await key('2');await key('3');await key('4');await key('5');
      step('full bench, narrow screen, unopened loot');
      let rejected=false,gear=false, checkedPerks=false;
      for(let round=1;round<=16;round++){
        s=await state();
        if(s.phase==='end')break;
        if(s.phase==='augment'||s.phase==='draft'){
          const index=Math.max(0,s.choices.indexOf('cache'));
          await click('pick',index);
        }
        s=await assertPhase('prepare');
        if(round===2 || round===5)await key('f');
        if(round>=5) {
          for(let i=0;i<3;i++){
            const p=(await state()).p;
            if(p.gold<4||p.level>=7)break;
            await key('f');
          }
        }
        if(round>=2)await key('q');
        for(let pass=0;pass<3&&!rejected;pass++){
          for(let i=0;i<5;i++){
            const p=(await state()).p,id=p.shop[i];
            if(!id||roster[id].cost>p.gold)continue;
            const n=p.board.concat(p.bench).filter(u=>u?.id===id&&u.star===1).length;
            if(n===2)continue;
            if(p.bench.includes(null))await key(String(i+1));
            else {
              await wait(320);await shot('full-bench');
              const pre=await frozen();
              await click('buy',i);
              assert.equal(await frozen(),pre);
              await verify((await page.locator('#toast').innerText()).includes('满'),'full bench rejects without spending');
              const last=await body(36);
              await page.mouse.move(last.x,last.y);await key('e');
              await verify(!(await state()).p.bench[8],'E sells last bench piece');
              rejected=true;break;
            }
          }
          if((await state()).p.gold>=3&&!rejected)await key('d');else break;
        }
        const p=(await state()).p;
        report.rounds.push({round,bench:p.bench.filter(Boolean).length,bag:p.bag.length,hp:p.hp});
        if(!checkedPerks && p.bag.length>4 && p.augments.length && await select('trait').count()>=7) {
          const bounds=await page.evaluate(()=>{
            const perk=document.querySelector('.perk'), r=perk.getBoundingClientRect(),
              bag=document.querySelector('#bag').getBoundingClientRect();
            return {perkHeight:r.height,overlap:Math.max(0,r.bottom-bag.top),topHit:document.elementFromPoint(
              r.x+r.width/2,r.y+r.height*.9)?.closest('aside')?.id,traits:document.querySelectorAll('.bond').length};
          });
          report.perkBounds=bounds;checkedPerks=true;
          await verify(bounds.overlap<1 || bounds.topHit==='traits','bag does not cover perks',bounds);
        }
        if(p.bag.length>8){
          gear=true;
          await shot('overflow');
          const list=page.locator('.item-list');
          // Narrow boards have three columns while desktop boards have four.
          // Bounding boxes exist even for clipped items. Start on a real
          // second-row button and require a previously hidden item to be hit.
          const scroll=()=>list.evaluate(el=>{
            const visible=[];
            for(const node of el.querySelectorAll('button')){
              const r=node.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
              if(node.contains(document.elementFromPoint(x,y)))visible.push({index:+node.dataset.n,x,y});
            }
            return {top:el.scrollTop,max:el.scrollHeight-el.clientHeight,visible};
          });
          const before=await scroll();
          const a=before.visible.at(-2);
          assert(a&&a.y>before.visible[0].y&&before.max>0,'at least two visible rows plus overflow');
          const afterPoint={x:a.x,y:a.y-60};
          const hash=await frozen();
          await drag(a,afterPoint,true);await wait(300);
          const touch=await scroll();
          const back=touch.visible[0];
          await drag(back,{x:back.x,y:back.y+70},true);
          const returned=await scroll();
          await verify(returned.top===0 && returned.visible[0]?.index===0,'reverse swipe returns to first item',returned);
          await page.mouse.move(a.x,a.y);await page.mouse.wheel(0,140);await wait(300);
          const mouse=await scroll();
          report.bagScroll={before,touch,returned,mouse,unchanged:hash===await frozen(),message:await page.locator('#toast').innerText()};
          const deeper=s=>s.top>before.top&&s.visible.at(-1)?.index>before.visible.at(-1).index;
          await verify(deeper(touch),'touch swipe from item reaches third row',report.bagScroll);
          await verify(deeper(mouse),'mouse wheel reaches third row',report.bagScroll);
          await verify(report.bagScroll.unchanged,'scrolling must not equip, combine or consume anything',report.bagScroll);
          await shot('overflow-scroll');
          // Navigate from the first row using touch alone. Tap actual hit-tested
          // coordinates so locator auto-scroll cannot conceal an inaccessible row.
          report.taps=[];
          async function tapAfterSwipe(delay,stepMs=0) {
            await page.mouse.wheel(0,-500);await wait(300);
            const top=await scroll();
            assert.equal(top.top,0);
            assert(!top.visible.some(v=>v.index===8),'ninth item must start clipped');
            const start=performance.now();
            await drag(a,afterPoint,true,stepMs);
            const end=performance.now();
            await wait(delay);
            const ninth=(await scroll()).visible.find(v=>v.index===8);
            assert(ninth,'touch must reveal the ninth item');
            assert.equal((await state()).bagIndex,-1,'swipe must not select gear');
            assert.equal(await frozen(),hash,'touch navigation changed the game');
            // A fast tap can be consumed by Chrome before click dispatch.
            // Observe trusted DOM input without cancelling events or calling game APIs.
            const events=[];
            const record=m=>{if(m.text().startsWith('gear:'))events.push(m.text().slice(5))};
            page.on('console',record);
            await page.evaluate(()=>{
              const signal=AbortSignal.timeout(600);
              for(const k of ['pointerdown','pointerup','pointercancel','click']){
                window.addEventListener(k,e=>{
                  if(e.isTrusted)console.debug('gear:'+k+':'+e.target.closest('button')?.dataset.n);
                },{capture:true,passive:true,signal});
              }
            });
            const gapMs=Math.round(performance.now()-end);
            await page.touchscreen.tap(ninth.x,ninth.y);
            await wait(400);
            page.off('console',record);
            const selected=(await state()).bagIndex;
            report.taps.push({delay,stepMs,swipeMs:Math.round(end-start),gapMs,ninth,events,selected});
            assert(events.includes('pointerdown:8')&&events.includes('pointerup:8'),'finger missed ninth item');
            assert.equal(await frozen(),hash,'selecting gear must not consume it');
            assert.equal(selected,8,'tap must select the ninth item with or without a synthesized click');
            return ninth;
          }
          if(retest){
            for(const pace of [0,40]){
              await tapAfterSwipe(150,pace);
              if((await state()).bagIndex===8)await key('Escape');
            }
          }
          const ninth=await tapAfterSwipe(650);
          const slot=p.board.findIndex(u=>u && !u.items.length);
          assert(slot>=0,'need one unarmed fighter');
          const fighter=await body(slot);
          await page.touchscreen.tap(fighter.x,fighter.y);
          const equipped=await assertPhase('prepare');
          report.ninth={point:ninth,slot,uid:fighter.uid,hero:fighter.name,item:p.bag[8],
            before:p.bag,after:equipped.p.bag,worn:equipped.p.board[slot].items};
          assert.deepEqual(equipped.p.bag,p.bag.filter((_,i)=>i!==8));
          assert.deepEqual(equipped.p.board[slot].items,[p.bag[8]]);
          assert.equal(equipped.bagIndex,-1);
          assert.equal(equipped.p.gold,p.gold);
          await shot('ninth-equipped');
          report.checks.push('tap ninth item and equip exactly once after scrolling');
          await resume('prepare');
          break;
        }
        await key('Space');await key('s');await click('next');
      }
      report.completed=rejected&&gear;
      if(!report.completed||report.errors.length||report.issues.length||report.network.length)process.exitCode=1;
      console.log(report.graphics,report.bagScroll,report.errors);
      return;
    }
    step('opening shop and board');
    const oak=s.p.board[3];
    await tip(await body(3),/出售/,'board owner tooltip');
    await shot('board-tip');
    await tip(await center(select('buy',0)),/共享牌池/,'shop tooltip');
    await click('buy',0);await key('2');
    s=await state();
    assert.equal(s.p.board[3].uid,oak.uid);
    assert.equal(s.p.board[3].star,2);
    assert.deepEqual(s.p.shop.slice(0,2),[null,null]);
    assert.equal(s.p.gold,8);
    report.checks.push('buy click + 2 merges in place');
    await drag(await body(3),await tile(1));
    assert.equal((await state()).p.board[1]?.uid,oak.uid,'mouse drag');
    await wait(330);
    const one=await body(1), three=await tile(3);
    await page.mouse.click(one.x,one.y);
    assert.equal((await state()).selected,1);
    await page.mouse.click(three.x,three.y);
    assert.equal((await state()).p.board[3]?.uid,oak.uid,'click move');
    await wait(330);
    await drag(await body(3),await tile(5),true);
    await verify((await state()).p.board[5]?.uid===oak.uid,'touch drag to 5');
    await wait(330);
    if((await state()).p.board[5]){
      const five=await body(5);
      await page.touchscreen.tap(five.x,five.y);await page.touchscreen.tap(three.x,three.y);
      await verify((await state()).p.board[3]?.uid===oak.uid,'tap to move');
    }
    report.checks.push('mouse drag and two-click move');
    step('craft, equip, refund, scout and lock');
    await key('3');await wait(330);
    const bench=(await state()).p.bench[0];
    assert(bench);
    await drag(await center(select('item',0)),await center(select('item',1)));
    const crafted=(await state()).p.bag;
    assert.equal(crafted.length,1,'bag drag combine');
    assert(!s.p.bag.includes(crafted[0]));
    await click('item',0);
    const pawn=await body(28);
    await tip(pawn,/装备/,'bench equip preview');
    await page.mouse.click(pawn.x,pawn.y);
    s=await state();
    assert.deepEqual(s.p.bench[0].items,crafted);
    await drag(pawn,await center(page.locator('#market')));
    s=await state();
    assert.equal(s.p.bench[0],null);
    assert.deepEqual(s.p.bag,crafted);
    assert.equal(s.p.gold,8);
    await drag(await center(select('item',0)),await body(23));
    assert.deepEqual((await state()).p.board[23].items,crafted);
    report.checks.push('bag merge, equip click, drag sale refund, drag equip');
    await click('scout',1);
    assert.equal((await state()).scout,1);
    const beforeSpy=await frozen();
    await key('4');await key('d');await key('Escape');
    assert.equal(await frozen(),beforeSpy);
    await key('l');
    s=await state();assert(s.p.locked);
    const offers=s.p.shop;
    await resume('prepare',true);
    await shot('locked');
    step('battle pause, reload and live stats');
    await click('start');await key('p');
    s=await assertPhase('combat');
    assert(s.paused);
    await wait(300);assert.equal((await state()).time,s.time);
    await resume('combat');
    await key('p');
    assert((await state()).paused);
    const uid=(await state()).p.board[23].uid;
    const point=await body(null,uid);
    await tip(point,/击败.*施法/,'battle fighter tooltip');
    await shot('battle-tip');
    const readTip=()=>page.evaluate(uid=>{
      const a=Folio.app, u=a.board.tape.units.get(uid), el=document.querySelector('#info');
      return {time:a.board.tape.time,uid,tip:a.hud.tipKey,hidden:el.hidden,damage:u.stats.damage,
        meter:!!document.querySelector('#damageList'),paused:a.paused,kills:u.stats.kills,casts:u.stats.casts,
        hp:u.hp+'/'+u.maxHp,mana:u.mana+'/'+u.maxMana,shield:u.shield,
        shown:el.querySelector('[data-combat-totals]')?.innerText,
        vitals:Object.fromEntries([...el.querySelectorAll('[data-vital]')].map(v=>[v.dataset.vital,v.innerText]))};
    },uid);
    const synced=t=>!t.hidden && t.tip==='fighter:'+uid &&
      t.shown?.replace(/\s/g,'')==='伤害'+t.damage+'击败'+t.kills+'施法'+t.casts &&
      t.vitals.hp===t.hp && t.vitals.mana===t.mana && t.vitals.shield===String(t.shield);
    const prior=await readTip();
    await key('Space');
    await page.waitForFunction(uid=>Folio.app.board.tape.units.get(uid).stats.damage>0,uid);
    await wait(380);await key('p');
    const now=await readTip();
    report.hover={prior,now};
    await verify(synced(prior) && synced(now) && now.damage>prior.damage && now.paused,
      'held fighter tooltip tracks damage, HP, mana and remaining shield',{prior,now});
    await page.mouse.move(1,1);
    await tip(await body(null,uid),/击败.*施法/,'hover again refreshes values');
    report.hover.returned=await readTip();
    await shot('battle-refreshed');
    await click('sides');assert.equal(await page.evaluate(()=>Folio.app.side),1);
    await page.locator('[data-act="measure"][data-k="taken"]').click();
    await click('ranking');await click('stats');
    await click('speed');assert.equal((await state()).speed,1.5);
    await key('t');await key('t');assert.equal((await state()).speed,3);
    await click('pause');assert(!(await state()).paused);
    await key('s');await assertPhase('result');
    await resume('result');
    const result=await frozen();
    await shot('result');
    await click('report-side');
    await page.locator('[data-act="report-stat"][data-k="taken"]').click();
    await click('replay');await key('p');
    s=await state();assert(s.review && s.paused);
    await click('ranking');
    await tip(await body(null,uid),/击败.*施法/,'replay hover with statistics closed');
    const opening=await readTip();
    await key('Space');
    await page.waitForFunction(({uid,damage})=>Folio.app.board.tape?.units.get(uid)?.stats.damage>damage,
      {uid,damage:opening.damage});
    const playing=await readTip();
    await key('p');
    const stopped=await readTip();
    report.hover.replay={opening,playing,stopped};
    await verify([opening,playing,stopped].every(t=>!t.meter && synced(t)) &&
      !playing.paused && stopped.paused && playing.damage>opening.damage,
      'held replay tooltip updates before and after pause with statistics closed',report.hover.replay);
    await shot('replay-ranking');
    await click('skip');
    assert.equal(await frozen(),result,'watching replay must not change rewards');
    assert.equal((await state()).panel,'result');
    report.checks.push('pause, resume, speed, skip and replay preserve payment');
    s=await state();
    report.rounds.push({round:1,hp:s.p.hp,rank:s.rank,level:s.p.level,wins:s.p.wins,losses:s.p.losses});
    await click('next');
    s=await assertPhase('augment');
    assert.deepEqual(s.p.shop,offers);assert(!s.p.locked);
    report.checks.push('one-round lock preserves purchases and unlocks');
    step('three rerolls and saved reward selection');
    await page.setViewportSize({width:736,height:414});
    await wait(130);
    await shot('small-augment');
    assert.equal(await select('pick').count(),3);
    for(let i=0;i<3;i++){
      const prev=(await state()).choices;
      await click('reroll',i);
      s=await state();
      assert.notEqual(s.choices[i],prev[i]);
      assert(s.rerolled[i] && await select('reroll',i).isDisabled());
      for(let j=0;j<3;j++)if(j!==i)assert.equal(s.choices[j],prev[j]);
      if(i===0) await resume('augment');
    }
    await key('Escape');await click('showChoices');
    const first=s.choices[0];
    await select('pick',0).tap();
    assert.deepEqual((await assertPhase('prepare')).p.augments,[first]);
    await shot('small-prepare');
    await click('buy',3);
    await key('f');await key('q');
    s=await state();assert(s.p.board.filter(Boolean).length>=4);
    await wait(330);
    await tip(await body(23),/出售/,'small board tooltip');
    await shot('small-tip');
    if(s.p.bag.length>=2){
      const target=await body(3), count=s.p.bag.length;
      await select('item',0).tap();await page.touchscreen.tap(target.x,target.y);
      await select('item',0).tap();await page.touchscreen.tap(target.x,target.y);
      s=await state();
      assert.equal(s.p.bag.length,count-2);
      assert.equal(s.p.board[3].items.length,1);
      report.checks.push('two equipped parts combine by touch');
    }
    async function layout(label,selector) {
      const result=await page.evaluate(selector=>[...document.querySelectorAll(selector)].filter(el=>!el.disabled&&el.getClientRects().length)
        .map(el=>{
          const r=el.getBoundingClientRect(),at=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
          return {act:el.dataset.act,n:el.dataset.n,w:Math.round(r.width),h:Math.round(r.height),
            reachable:el.contains(at)&&r.x>=-1&&r.y>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1};
        }),selector);
      const missed=result.filter(o=>!o.reachable);
      (report.layouts??=[]).push({label,viewport:page.viewportSize(),buttons:result.length,
        smallest:result.sort((a,b)=>Math.min(a.w,a.h)-Math.min(b.w,b.h))[0],missed});
      await verify(result.length>0&&!missed.length,label,missed);
    }
    await layout('small sidebar and shop','#market button,#players button,#bag button,#tools button');
    const beforeRoll=s.p.gold;
    await key('d');
    assert.equal((await state()).p.gold,beforeRoll-2);
    report.checks.push('small window purchases, F, Q, D');
    step('play to placement');
    let drafted=false;
    for(let round=2;round<=25;round++){
      s=await state();assert.equal(s.round,round);
      if(s.phase==='draft'){
        if(!drafted) {
          await resume('draft');drafted=true;
          await shot('small-draft');await layout('draft cards','#choices button');
        }
        const choose=s.choices.findIndex(c=>s.p.board.some(u=>u?.id===c.id));
        const index=Math.max(0,choose),chosen=s.choices[index];
        await click('pick',index);
        const p=(await assertPhase('prepare')).p;
        assert.equal(p.bag[s.p.bag.length],chosen.item);
        const total=p=>p.board.concat(p.bench).reduce((n,u)=>n+(u?.id===chosen.id?3**(u.star-1):0),0);
        assert(total(p)===total(s.p)+1 || p.gold===s.p.gold+roster[chosen.id].cost);
        report.checks.push('draft '+round+' '+roster[chosen.id].name);
      } else if (s.phase==='augment') {
        await click('reroll',1); await click('pick',1);
        await assertPhase('prepare');
      }
      if (round===5) {
        await page.setViewportSize({width:640,height:360});await wait(120);
        await layout('640x360 controls','#market button,#players button,#bag button,#tools button');
        await shot('tiny');
      }
      if (round===8) {await page.setViewportSize({width:1152,height:720});await wait(120);}
      // Use what a player sees: complete pairs, fill empty slots, train,
      // refresh once when affordable and use Q to fill newly available slots.
      if(round>=3) {
        for(let n=0;n<2;n++){
          const p=(await state()).p;
          if(p.level<9&&p.gold>=7) await key('f'); else break;
        }
        for(let pass=0;pass<2;pass++) {
          for(let i=0;i<5;i++) {
            const p=(await state()).p,id=p.shop[i];
            if(!id||roster[id].cost>p.gold)continue;
            const team=p.board.concat(p.bench).filter(Boolean), copies=team.filter(u=>u.id===id&&u.star===1).length;
            if(copies===2 || (p.bench.includes(null) && (team.length<p.level || copies===1 && p.board.some(u=>u?.id===id))))await key(String(i+1));
          }
          const p=(await state()).p;
          if(p.bench.some(Boolean)&&p.board.filter(Boolean).length<p.level)await key('q');
          if(pass===0&&p.gold>=6)await key('d');else break;
        }
        const p=(await state()).p;
        if(p.bag.length>=2 && p.bag.slice(0,2).every(id=>['ink','quill','prism','leaf','plate','drop'].includes(id))) {
          await click('item',0);await click('item',1);
          assert.equal((await state()).p.bag.length,p.bag.length-1);
        }
        if(p.bag.length){
          const k=p.board.findIndex(u=>u&&u.items.length<3);
          if(k>=0){
            await wait(320);const pt=await body(k), before=(await state()).p.bag.length;
            await click('item',0);await page.mouse.click(pt.x,pt.y);
            assert.equal((await state()).p.bag.length,before-1,'equip click');
          }
        }
      }
      await key('Space');await assertPhase('combat');
      if(round===3) {
        await shot('small-combat');
        await layout('combat shortcuts','#market .playback button,#market .speed');
        await select('next').waitFor({timeout:20000});
      } else await key('s');
      s=await assertPhase('result');
      if(round===2) await shot('small-result');
      const stats=await page.evaluate(()=>[...document.querySelectorAll('.score-rows [data-tip]')].map(el=>{
        const uid=el.dataset.tip.split(':')[1];
        return [uid,Number(el.querySelector('strong').textContent),Math.round(Folio.app.game.replay.stats[uid].damage)];
      }));
      assert(stats.length && stats.every(([,shown,actual])=>shown===actual),'battle report meter mismatch');
      report.rounds.push({round,hp:s.p.hp,rank:s.rank,level:s.p.level,wins:s.p.wins,losses:s.p.losses});
      console.log(round,s.p.hp,s.rank);
      if(round===2)await key('Space'); else await click('next');
      if((await state()).phase==='end')break;
    }
    s=await assertPhase('end');
    assert(drafted && s.rank>=1 && s.rank<=8);
    assert.equal(await page.locator('.ranking-table>div').count(),8);
    assert.equal(Number(await page.locator('.ranking-table .mine em').innerText()),s.rank);
    report.final={rank:s.rank,round:s.round,wins:s.p.wins,losses:s.p.losses};
    await shot('final');
    step('history after returning and reopening');
    await page.locator('.outcome [data-act="home"]').click();
    await page.reload({waitUntil:'domcontentloaded'});await ready();
    assert.match(await select('solo').innerText(),/八人会武/);
    await click('records');
    const history=(await state()).history, article=page.locator('.record-list article');
    assert.equal(history.length,1);assert.equal(await article.count(),1);
    assert.equal(history[0].mode,'solo');
    for(const [k,v] of Object.entries(report.final))assert.equal(history[0][k],v);
    const text=(await article.innerText()).replace(/\s+/g,'');
    assert(text.includes(s.rank===1?'冠军':'第'+s.rank+'名') && text.includes(s.p.wins+'胜'+s.p.losses+'负') && text.includes(s.round+'回'));
    await shot('records');
    report.checks.push('8 placements and one durable record');
    assert.equal(report.errors.length,0,'browser errors');
    assert.equal(report.network.length,0,'unexpected remote requests');
    report.completed=true;
    if(report.issues.length)process.exitCode=1;
  } catch(error) {
    report.fatal={stage,error:error.stack};
    await shot('fatal').catch(()=>{});
    console.error(error.stack); process.exitCode=1;
  } finally {
    write(); await context.close(); await browser.close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
