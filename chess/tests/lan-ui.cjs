/* Two independent real browser contexts, localhost only. No fake clocks. */
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const {createServer}=require(path.join(root,'lan/server.cjs'));
const out=path.resolve(__dirname,'../../.build/chess/preview');
fs.mkdirSync(out,{recursive:true});
const code='135790';
const names=['夜泊','听潮'];
const errors=[],seen=new Set();
const shot=async(page,k)=>{
  if(seen.has(k))return;
  seen.add(k);
  await page.mouse.move(1,1);
  await page.waitForTimeout(120);
  await page.screenshot({path:path.join(out,'lan-'+k+'.png')});
};
const ctl=(page,k,s='')=>page.locator('[data-act="'+k+'"]'+s+':visible').first();
const click=(p,k,s)=>ctl(p,k,s).click();
const state=p=>p.evaluate(()=>{
  const a=Folio.app,r=a.room,g=a.game,l=r.lobby;
  return {phase:g?.phase||'none',lobby:l?.phase,names:l?.names,host:l?.host,seat:l?.seat,name:a.p?.name,
    rank:g?.rank,round:g?.round,wait:g?.net?.waiting,panel:a.pages.current?.type,busy:r.busy,
    gold:a.p?.gold,level:a.p?.level,shop:a.p?.shop,peers:g?.players.map(x=>x.name),
    note:g?.net?.note,revision:r.revision,history:a.profile.history.length};
});
const played=(p)=>p.waitForFunction(()=>!Folio.app.room.busy);
async function step(p,k,s){
  const sent=p.waitForResponse(r=>r.url().endsWith('/api/act')&&r.request().method()==='POST');
  await click(p,k,s);const body=await (await sent).json();
  assert(body.ok,k+' · '+body.msg);
  await played(p);
}
async function main(){
  const server=createServer({code,seed:117});
  await new Promise((ok,no)=>server.once('error',no).listen(0,'127.0.0.1',ok));
  const url='http://127.0.0.1:'+server.address().port;
  const pages=[];let browser;
  try{
    browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-timer-throttling']});
    for(let i=0;i<2;i++){
      const page=await browser.newPage({viewport:i?{width:1024,height:576}:{width:1366,height:768}});
      page.setDefaultTimeout(11000);pages.push(page);
      page.on('pageerror',e=>errors.push(e.stack));
      page.on('response',r=>{
        if(r.status()>=400&&!(r.status()===403&&r.url()===url+'/api/join'))errors.push(r.url()+' '+r.status());
      });
      page.on('request',r=>{if(!r.url().startsWith(url+'/')&&r.url().startsWith('http'))errors.push(r.url())});
      await page.addInitScript(()=>localStorage.setItem('bushufu.shuihu.v1.profile',
        localStorage.getItem('bushufu.shuihu.v1.profile')||JSON.stringify({settings:{quality:'lite',motion:false,muted:true}})));
      await page.goto(url+'/#'+code);await page.waitForSelector('#splash',{state:'hidden'});
      await page.fill('#lanName',names[i]);
      assert.equal(await page.inputValue('#lanCode'),code);
      if(i===0){
        await page.fill('#lanCode','000099');await click(page,'room-join');
        await page.waitForFunction(()=>document.querySelector('#lanError')?.textContent.includes('不正确'));
        await page.fill('#lanCode',code);
      }
      await click(page,'room-join');await page.waitForFunction(()=>!!Folio.app.room.lobby);
      assert.equal((await state(page)).host,i===0);
    }
    const [a,b]=pages;
    await a.waitForFunction(()=>Folio.app.room.lobby.names.length===2);
    await click(a,'room-time','[data-n="45"]');
    await click(a,'room-diff','[data-k="easy"]');
    await shot(a,'room');
    await step(a,'room-start');
    for(const p of pages)await p.waitForFunction(()=>Folio.app.game?.phase==='prepare');
    for(let i=0;i<2;i++){
      const p=pages[i],s=await state(p);
      assert.equal(s.name,names[i]); assert(s.peers.includes(names[1-i]));
      assert.equal(s.peers.length,8);
      assert.equal(await p.evaluate(()=>Folio.app.room.lobby.prepSeconds),45);
      await step(p,'buy','[data-n="0"]');
      assert((await state(p)).gold<s.gold);
    }
    const before=await state(b);
    await b.reload();await b.waitForFunction(()=>Folio.app?.game?.phase==='prepare');
    await b.waitForSelector('#splash',{state:'hidden'});
    const after=await state(b);
    for(const k of ['name','seat','gold','shop','level','names'])assert.deepEqual(before[k],after[k],k+' after reconnect');
    await step(a,'start');assert((await state(a)).wait);
    assert(await ctl(a,'start').isDisabled());
    await shot(a,'ready');await step(b,'start');
    let rounds=0,phases=new Set(),last='',watched=false;
    for(let n=0;n<350;n++){
      let acted=false;
      for(const p of pages){
        const s=await state(p);
        if(s.busy||s.phase==='end'||s.wait||s.phase==='none')continue;
        if(p===a&&last!==s.phase+s.round){
          last=s.phase+s.round;
          console.log('Host',s.round,s.phase);
        }
        phases.add(s.phase);rounds=Math.max(rounds,s.round);
        if(s.phase==='prepare'){
          if(s.gold>=4)await step(p,'xp');
          await step(p,'start');
        }else if(s.phase==='combat'){
          if(s.round===1&&p===a)await shot(p,'battle');
          if(p===a&&!watched&&(await state(p)).phase==='combat'){
            await p.evaluate(()=>{if(!Folio.app.paused)Folio.app.pause();});
            await p.keyboard.press('v');
            await p.waitForSelector('#filmSeek:disabled');
            const before=await p.evaluate(()=>Folio.app.board.tape.time);
            for(const k of ['r','ArrowRight','.','c','h'])await p.keyboard.press(k);
            assert.equal(await p.evaluate(()=>Folio.app.board.tape.time),before);
            assert.equal(await p.evaluate(()=>Folio.app.theatre.canSeek),false);
            const posted=p.waitForResponse(r=>r.url().endsWith('/api/act')&&r.request().method()==='POST');
            await p.click('[data-film=special]');
            assert((await (await posted).json()).ok);
            await played(p);
            assert(await p.locator('#theatre').isHidden());
            watched=true;
          }else if((await state(p)).phase==='combat')await step(p,'skip');
        }else if(s.phase==='result'){
          await shot(p,'result');
          await step(p,'next');
        }else if(s.phase==='augment'||s.phase==='draft'){
          await shot(p,s.phase);
          await step(p,'pick');
        }else throw Error(JSON.stringify(s));
        acted=true;
      }
      const info=await Promise.all(pages.map(state));
      if(info.every(s=>s.phase==='end'&&s.lobby==='done'))break;
      if(!acted)await a.waitForTimeout(160);
    }
    const final=await Promise.all(pages.map(state));
    assert(final.every(s=>s.phase==='end'&&s.lobby==='done'&&s.history===1),JSON.stringify(final));
    assert.notEqual(final[0].rank,final[1].rank);
    assert(phases.has('draft')&&phases.has('augment')&&rounds>=5);
    assert(watched,'LAN battle entered and exited the theatre');
    await shot(a,'done');await step(a,'room-reset');
    await b.waitForFunction(()=>!Folio.app.game&&Folio.app.room.lobby.phase==='lobby');
    await step(a,'room-start');
    await b.waitForFunction(()=>Folio.app.game?.phase==='prepare');
    await click(a,'home');await step(a,'room-exit');
    await b.waitForFunction(()=>Folio.app.room.lobby.host);
    assert.deepEqual((await state(b)).names,[names[1]]);
    await step(b,'start');await b.waitForFunction(()=>Folio.app.game.phase==='combat');
    await click(b,'home');await step(b,'room-exit');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({phases:[...phases],rounds,rank:final.map(s=>s.rank),rejoin:true,rematch:true,hostTransfer:true,watched,errors}));
  }catch(e){
    for(const p of pages){
      console.error(await state(p).catch(()=>null));
      await shot(p,'failure-'+pages.indexOf(p)).catch(()=>{});
    }
    console.error(errors.slice(0,5));
    throw e;
  }finally{
    await browser?.close();
    server.closeAllConnections();server.close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
