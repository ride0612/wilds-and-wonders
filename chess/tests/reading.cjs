/* End-to-end reading, choice, retry, resume and victory in the browser UI. */
'use strict';
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const file=path.resolve(process.argv[2]||path.join(__dirname,'../index.html'));
const dst=path.resolve(__dirname,'../../.build/chess/preview');
fs.mkdirSync(dst,{recursive:true});
const modes=(process.env.ENDINGS||'wolf oak moon').split(' ');
const real=!!process.env.REAL_GL;
const {join}=path;
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  const errors=new Set(),log=e=>{if(!errors.has(e)){console.error(e);errors.add(e)}};
  async function journey(companion,n){
    const gender=n%2?'male':'female',w=n===2?1024:1366,diff=['normal','easy','hard'][n%3];
    const page=await browser.newPage({viewport:{width:w,height:Math.round(w*9/16)}});
    page.setDefaultTimeout(6500);
    page.on('console',m=>{if(m.type()==='error')log(m.text().slice(0,230))});
    page.on('pageerror',e=>log(e.stack));
    page.on('requestfailed',r=>{if(!r.failure().errorText.includes('ABORTED'))log(r.url().slice(0,120)+' '+r.failure().errorText)});
    const snap=async id=>{
      await page.mouse.move(1,1);await page.waitForTimeout(real?240:75);
      await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))));
      await page.screenshot({path:join(dst,(real?'real-':'')+id+'.png')});
    };
    const ctl=(k,more='')=>page.locator(`[data-act="${k}"]${more}:visible`).first();
    const click=(k,more='')=>ctl(k,more).click();
    const key=k=>page.keyboard.press(k);
    const state=()=>page.evaluate(()=>{
      const C=Folio,a=C.app,g=a.game,p=a.p,c=g?.campaign,l=c&&C.lines(g)[c.cursor];
      if(!g)return null;
      return {phase:g.phase,round:g.round,sub:c.scene,line:c.cursor,valid:C.validCampaign(g),gender:c.gender,
        pick:l?.options?.map(x=>x.value),decision:l?.key,choices:c.choices,wins:p.wins,losses:p.losses,
        level:p.level,shop:p.shop,gold:p.gold,bag:p.bag,hand:p.bench.filter(Boolean).length,
        army:p.board.filter(Boolean).length,ready:!g.net?.waiting,rank:g.rank,points:g.result?.income};
    });
    let saves=0,steps=0,battles=0,merges=0;
    const used=new Set(),choices=[];
    try{
      await page.goto(pathToFileURL(file).href);
      await page.waitForSelector('#splash',{state:'hidden'});
      await click('settings');
      if(!real)await click('key','[data-k="quality"][data-v="lite"]');
      if(await ctl('key','[data-k="motion"]').getAttribute('aria-pressed')==='true')await click('key','[data-k="motion"]');
      await click('dismiss');
      await click('story');await click('gender',`[data-k="${gender}"]`);
      await click('difficulty',`[data-k="${diff}"]`);await click('go');
      while(++steps<220){
        const s=await state();
        assert.equal(s?.valid,true,JSON.stringify(s));assert.equal(s.gender,gender);
        const r=s.round,phase=s.phase;
        const reloadPoint=s.decision||s.sub||phase;
        if(!n&&!used.has(reloadPoint)&&phase!=='end'){
          used.add(reloadPoint);
          await page.reload();await page.waitForSelector('#splash',{state:'hidden'});
          await click('story');const restored=await state();
          assert.deepEqual(restored,s,'Checkpoint differs '+reloadPoint);saves++;
        }
        if(phase==='story'){
          if(s.decision){
            const index=s.decision==='companion'?s.pick.indexOf(companion):(n+choices.length)%s.pick.length;
            if(!n)await snap('choice-'+s.decision);
            choices.push([s.decision,s.pick[index]]);
            await click('read-answer','[data-n="'+index+'"]');
            const done=await state();
            assert.equal(done.choices[s.decision],s.pick[index]);
            continue;
          }
          if(!n&&r===1&&s.line===0&&s.sub==='intro'){
            await click('chapter');await snap('chapters');await key('Escape');
            await click('read-auto');
            await page.waitForFunction(()=>Folio.app.game.campaign.cursor===1,null,{timeout:12000});
            await click('read-auto');await key('Space');await click('home');await click('story');
            assert.equal((await state()).line,2);
          }
          if(!n&&s.sub==='intro'&&[2,4,7,9,11].includes(r)){
            await key('Space');await snap('scene-'+r);
          }
          if(s.sub==='ending'){
            await snap('ending-'+companion);await click('read-log');
            assert((await page.locator('.chron-log').innerText()).includes('尾声'));await key('Escape');
          }
          await click('read-skip');
        }else if(phase==='draft'||phase==='augment'){
          if(phase==='augment')await click('reroll','[data-n="1"]');
          if(!n&&r===4){await snap('draft');await click('showChoices');await snap('inspect-draft');await click('showChoices');}
          const picks=page.locator('button[data-act="pick"]:visible');
          const count=await picks.count();assert(count>0);await picks.nth((r+n)%count).click();
        }else if(phase==='prepare'){
          if(!n&&r===1){await click('chapter');await key('Escape');await snap('before-fight');}
          if(!n&&r>=2&&[2,3,6,7,9,10,12].includes(r)&&!used.has(r)){
            used.add(r);await snap('stage-'+r);
          }
          const buys=await page.evaluate(()=>{
            const a=Folio.app,C=Folio,p=a.p;
            // Issue only real button actions. Choose upgrades and fill level gaps.
            function hit(k,n){const b=document.querySelector('#market button[data-act="'+k+'"]'+(n!=null?'[data-n="'+n+'"]':''));if(b&&!b.disabled)b.click();}
            let merged=0;
            for(let i=0;i<5;i++){
              const id=p.shop[i];if(id&&C.owned(p,id)%3===2&&C.heroes[id].cost<=p.gold){hit('buy',i);merged++;}
            }
            let limit=6;
            while(p.gold>=10&&p.level<8&&limit-->0&&p.board.filter(Boolean).length===p.level)hit('xp');
            for(const i of [0,1,2,3,4]){
              const id=p.shop[i];
              if(id&&p.gold>=C.heroes[id].cost&&(C.owned(p,id)||p.board.concat(p.bench).filter(Boolean).length<p.level)&&C.canFit(p,id))hit('buy',i);
            }
            return merged;
          });
          merges+=buys;
          const t=await state();if(t.army<t.level&&t.hand)await key('q');
          const coords=await page.evaluate(()=>{
            const C=Folio,a=C.app;
            return a.p.board.map((u,i)=>u&&u.items.length<3?{i,v:C.fitItem(a.p.bag[0]||'ink',u.id)}:null)
              .filter(Boolean).sort((a,b)=>b.v-a.v).map(x=>x.i);
          });
          if(t.bag.length&&coords.length){
            await click('item');
            await page.locator('#targets button[data-n="'+coords[0]+'"]').focus();
            await key('Enter');
            const f=await state();
            assert.equal(f.bag.length,t.bag.length-1,'equipment lost a click');
          }
          if(real&&r===12)await snap('final-team');
          await key('Space');
        }else if(phase==='combat'){
          battles++;
          if(real&&[1,6,9,12].includes(r)){
            await page.waitForTimeout(2070);await snap('battle-'+r);
          }
          await key('s');
        }else if(phase==='result'){
          if(!n&&r===12)await snap('chapter-report');
          await click('next');
        }else if(phase==='end'){
          assert.equal(s.wins,12);assert.equal(s.rank,1);assert.equal(s.choices.companion,companion);
          assert.equal(choices.length,4);assert.equal(r,12);
          await snap('clear-'+companion);
          await click('journal');await snap('journal-'+companion);
          await click('painting');await snap('painting-'+companion);await key('Escape');
          await click('memories');
          assert.equal(await page.locator('.revisit nav button').count(),13);
          assert.equal(await page.locator('.chron-log h3').innerText(),'尾声');
          await snap('epilogue-'+companion);
          const log=[];
          for(let j=0;j<12;j++){
            await click('memory','[data-n="'+j+'"]');
            log.push(...await page.locator('.chron-log p.log-choice span').allTextContents());
          }
          assert.equal(log.length,4);
          await key('Escape');await key('Escape');
          await page.locator('#page [data-act="home"]').click();await click('records');
          assert.equal(await page.locator('.record-list article').count(),1);
          assert.equal(await page.evaluate(()=>Folio.app.slots.story),null);
          assert.deepEqual(await page.evaluate(id=>Folio.app.profile.journal[id].choices,companion),s.choices);
          await page.reload();await page.waitForSelector('#splash',{state:'hidden'});
          await click('records');await click('journal');
          assert.equal(await page.locator('.journal-bottom nav [aria-pressed=true]').getAttribute('data-k'),companion);
          console.log(JSON.stringify({companion,gender,diff,choices,steps,battles,merges,saves}));return;
        }else throw Error(JSON.stringify(s));
      }
      throw Error('Unexpected loop');
    }catch(e){await snap('failed-'+companion);console.error(await state().catch(()=>{}));throw e;}
    finally{await page.close()}
  }
  try{for(const [i,key] of modes.entries())await journey(key,i);assert.equal(errors.size,0);}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
