/* Play valid games with the production rules in a disposable browser profile.
 * Verify the completed routes are independent from both live save slots. */
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const out=path.resolve(__dirname,'../../.build/chess/preview');
fs.mkdirSync(out,{recursive:true});
const file=path.resolve(process.argv[2]||path.join(__dirname,'../index.html'));
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  const errors=[];page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.stack));
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,120))});
  const key=k=>page.keyboard.press(k);
  const hit=(k,q='')=>page.locator('[data-act="'+k+'"]'+q+':visible').first().click();
  const snap=async n=>{
    await page.mouse.move(1,1);await page.waitForTimeout(190);
    await page.evaluate(()=>Promise.all([...document.querySelectorAll('#stage img')].filter(x=>x.offsetWidth).map(x=>x.decode())));
    await page.screenshot({path:path.join(out,n+'.png')});
  };
  try{
    await page.goto(pathToFileURL(file).href);
    await page.waitForSelector('#splash',{state:'hidden'});
    for(const [i,id] of ['wolf','oak','moon'].entries()){
      await page.evaluate(({id,i})=>{
        const C=Folio,a=C.app;
        a.setting('quality','lite');a.setting('muted',true);a.setting('motion',false);
        const g=C.newCampaign({seed:392+i,difficulty:'easy',gender:i%2?'female':'male'});
        const act=(...args)=>{const r=C.campaignAct(g,...args);if(!r.ok)throw Error(args+' '+JSON.stringify(r))};
        for(let j=0;j<420;j++){
          const p=g.players[0],c=g.campaign;
          if(g.phase==='story'){
            const line=C.lines(g)[c.cursor];
            if(c.scene==='ending'&&c.cursor===({wolf:16,oak:18,moon:21})[id]){
              if(!C.validCampaign(g))throw Error('Invalid ending');
              a.enter(g);return;
            }
            if(line.options)act('answer',line.key==='companion'?line.options.findIndex(opt=>opt.value===id):i%2);
            else act(c.scene==='ending'?'line':'skip');
          }else if(g.phase==='prepare'){
            for(let s=0;s<5;s++){
              const k=p.shop[s];if(!k||p.gold<C.heroes[k].cost||!C.canFit(p,k))continue;
              if(C.owned(p,k)||p.board.filter(Boolean).length+p.bench.filter(Boolean).length<p.level+1)act('buy',s);
            }
            while(p.gold>=4&&p.level<C.levelCap)act('xp');
            if(p.bench.some(Boolean)&&p.board.filter(Boolean).length<p.level)act('deploy');
            act('start');
          }else if(g.phase==='combat')act('finish');
          else if(g.phase==='result')act('next');
          else if(g.phase==='draft'||g.phase==='augment')act('pick',0);
          else throw Error('Unexpected '+g.phase);
        }
        throw Error('Campaign too long');
      },{id,i});
      await snap('vignette-'+id);
      assert(await page.evaluate(()=>document.getElementById('scene-actor').children.length===0));
      await hit('read-skip');await hit('journal');
      await snap('note-'+id);
      const metrics=await page.evaluate(()=>{
        const body=document.querySelector('#page .page-body');
        return {height:body.scrollHeight-body.clientHeight,width:body.scrollWidth-body.clientWidth};
      });
      assert(metrics.height<3&&metrics.width<3,JSON.stringify(metrics));
      await hit('memories');await snap('transcript-'+id);
      assert.equal(await page.locator('.revisit nav button[aria-pressed=true]').innerText().then(t=>t.includes('同行')),true);
      await key('ArrowRight');assert.equal(await page.locator('.revisit nav button[aria-pressed=true]').getAttribute('data-n'),'0');
      await key('Escape');await key('Escape');await page.locator('#page [data-act=home]').click();
    }
    const records=await page.evaluate(()=>{
      const C=Folio,a=C.app;
      for(let i=0;i<31;i++){
        const g=C.newGame({difficulty:'easy',seed:777+i});
        for(let j=0;j<180&&g.phase!=='end';j++){
          const key={prepare:'start',combat:'finish',result:'next',augment:'pick',draft:'pick'}[g.phase];
          const result=C.act(g,key,0);
          if(!result.ok)throw Error(JSON.stringify(result));
        }
        if(g.phase!=='end')throw Error('Match too long');
        a.game=g;a.record();
      }
      a.game=null;
      a.start('story','female','easy',312);a.home();
      a.start('solo','male','hard',810);a.home();
      return a.profile.history.map(x=>x.mode);
    });
    assert.equal(records.length,30);assert(records.every(x=>x==='solo'));
    await page.reload();await page.waitForSelector('#splash',{state:'hidden'});
    const before=await page.evaluate(()=>JSON.stringify(Folio.app.slots));
    await hit('records');await snap('kept');await hit('journal');
    assert.equal(await page.locator('.journal-bottom nav button:enabled').count(),3);
    for(const id of ['wolf','oak','moon']){
      await hit('journal','[data-k="'+id+'"]');await hit('memories');
      const words=await page.locator('.revisit .chron-log').innerText();
      assert(words.includes(({wolf:'嫌她费事',oak:'俺肯背他',moon:'昨天听着你喊'})[id]));
      await key('Escape');
    }
    const after=await page.evaluate(()=>JSON.stringify(Folio.app.slots));
    assert.equal(before,after);assert.deepEqual(errors,[]);
    console.log('3 endings, 31 subsequent tournaments, 30 latest results and 2 untouched live saves');
  }catch(e){console.error(errors);await page.screenshot({path:path.join(out,'journal-failure.png')});throw e}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
