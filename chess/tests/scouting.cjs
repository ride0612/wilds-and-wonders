'use strict';
// node chess/tests/scouting.cjs [single-file or Windows game HTML]
// Read from a fresh offline profile. The room sample comes from an in-memory
// host, so no ports need to be opened and nothing is written to a real save.
const assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const {createTable}=require('../lan/table.cjs');
const src=path.resolve(process.argv[2]||path.join(__dirname,'../index.html'));

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const ctx=await browser.newContext({offline:true,viewport:{width:1280,height:720},reducedMotion:'reduce'});
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
    page.setDefaultTimeout(12000);
    await page.goto(pathToFileURL(src).href);
    await page.waitForSelector('#splash',{state:'hidden'});
    const tip=page.locator('#info');
    const readings=where=>page.locator(where+' [data-vital]').evaluateAll(nodes=>
      Object.fromEntries(nodes.map(n=>[n.dataset.vital,n.innerText])));
    const close=()=>page.keyboard.press('Escape');
    await page.evaluate(()=>{
      const a=Folio.app;
      a.save=()=>{};a.persist=()=>true;
      a.setting('quality','lite');a.setting('muted',true);
      a.pages.open('recipes',{id:'ink'});
    });
    const recipes=scope=>page.locator(scope+' .tt-recipes .possible>span').allTextContents();
    assert.deepEqual(await recipes('.recipe-info'),[]);
    await close();
    await page.evaluate(()=>Folio.app.enter(Folio.newGame({seed:1})));
    const book=async (id,possible)=>{
      await page.evaluate(id=>Folio.app.pages.open('recipes',{id}),id);
      assert.deepEqual(await recipes('.recipe-info'),possible);
      await page.locator('.forge-grid [data-k="'+id+'"]').first().hover();
      assert.deepEqual(await recipes('#info'),possible);
      await close();
    };
    const act=async (...args)=>assert(await page.evaluate(args=>Folio.app.act(...args)?.ok,args),args.join(' '));
    const fire=['火鸦翎'];
    await book('ink',fire);
    await book('drop',[]);
    await act('buy',2);
    await act('equip',0,28);
    await book('ink',[]);
    await act('sell',28);
    await book('ink',fire);
    await act('undo');await book('ink',[]);
    await act('undo');await book('ink',fire);
    await act('undo');

    const saleTip=()=>page.evaluate(()=>Folio.app.hud.tooltip('slot:3'));
    assert.match(await saleTip(),/出售/);
    await page.locator('[data-act="scout"][data-n="2"]').click();
    assert.doesNotMatch(await saleTip(),/出售/);
    await close();
    assert.match(await saleTip(),/出售/);
    await page.evaluate(()=>Folio.app.pages.open('player',{id:2}));
    // Seat 2 has two Sun heroes. The local seat has none.
    await page.locator('.scout-bonds [data-tip^="trait:sun"]').hover();
    assert.match(await tip.innerText(),/已上阵 2 \/ 4/);
    assert.deepEqual(await tip.locator('.fielded').allTextContents(),['关胜','宋江']);
    // The two copies of Guan Sheng have different equipment and armor.
    const knights=page.locator('.scout-units [data-k="knight"]');
    assert.equal(await knights.count(),2);
    await knights.first().hover();
    assert.match(await tip.innerText(),/护盾 106/);
    assert.match(await tip.innerText(),/护甲\s+34/);
    await knights.last().hover();
    assert.match(await tip.innerText(),/护甲\s+50/);
    await page.locator('.scout-units img.item').first().hover();
    assert.match(await tip.innerText(),/狻猊牌/);
    assert.equal(await tip.locator('.recommend,.possible').count(),0);
    await close();
    await page.locator('.bond[data-k="grove"]').hover();
    assert.deepEqual(await tip.locator('.fielded').allTextContents(),['鲁智深','杨志']);

    // First shield from a two-star Lu Zhishen. HP, mana and performance
    // counters stay identical on these two ticks, only the shield changes.
    const saved=await page.evaluate(()=>{
      const a=Folio.app;
      a.act('buy',0);a.act('buy',1);a.act('start');a.finish();
      a.replay();a.seekReview(2.5);
      return JSON.stringify(a.game);
    });
    const oak=page.locator('.squad-bar.side-0 .squad-icons button').first();
    const before={hp:'1432/1591',mana:'0/85',shield:'0'},after={...before,shield:'336'};
    await oak.hover();
    assert.deepEqual(await readings('#info'),before);
    const tick=t=>page.evaluate(t=>{
      const a=Folio.app;a.board.tape.seek(t);a.hud.live(true);
    },t);
    await tick(2.55);
    assert.deepEqual(await readings('#info'),after);
    assert.match(await tip.innerText(),/开场属性与技能/);
    await oak.click();
    assert.deepEqual(await readings('#page'),after);
    await close();
    await page.evaluate(()=>Folio.app.seekReview(2.5));await oak.hover();
    assert.deepEqual(await readings('#info'),before);
    await tick(3);
    assert.deepEqual(await readings('#info'),{hp:'1448/1591',mana:'5/85',shield:'315'});
    await page.locator('.squad-bar.side-1 .squad-icons button').first().hover();
    assert.match(await tip.innerText(),/敌方战况/);
    assert.equal(await page.evaluate(()=>JSON.stringify(Folio.app.game)),saved);

    // The first reward in seed zero adds a second ink and a plate.
    await page.evaluate(()=>{
      const a=Folio.app;
      a.enter(Folio.newGame({seed:0}));a.act('start');a.finish();a.act('next');a.act('pick',0);
    });
    await book('ink',['判官双笔','火鸦翎','狻猊牌']);

    const table=createTable({seed:1,names:['甲','乙']});
    for(const args of [[1,'buy',0],[1,'buy',1],[0,'start'],[1,'start']])assert(table.act(...args).ok);
    const view=table.view(1);
    const hit=view.replay.events.find(e=>e.type==='shield'&&e.uid===view.players[0].board[3].uid);
    assert(hit);
    await page.evaluate(({view,t})=>{
      const a=Folio.app;
      a.enter(view);a.pause();a.board.tape.seek(t-.05);a.hud.live(true);
    },{view,t:hit.t});
    await oak.click();
    assert.equal((await readings('#page')).shield,'0');
    await tick(hit.t);
    assert.equal((await readings('#page')).shield,String(hit.amount));
    assert.deepEqual(errors,[]);
    console.log('Scouting OK. Owner-specific traits and gear, recipes, trading, undo, shield-only ticks, rewind and room detail refresh.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
