const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const dir=path.resolve('.build/chess/preview');
fs.mkdirSync(dir,{recursive:true});
const run=async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  const page=await browser.newPage({viewport:{width:1600,height:900}});
  page.on('pageerror',e=>console.error(e));
  page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log(m.text().slice(0,240));});
  try{
    const base=path.resolve('chess'),shell=fs.readFileSync(path.join(base,'index.html'),'utf8')
      .replace('<head>',`<head><base href="${pathToFileURL(base).href}/">`)
      .replace(/<script src="src\/hud\.js".*?<\/body>/s,'</body>').replace(/<link[^>]+?pages\.css">/,'');
    const test=path.resolve(dir,'stage.html');fs.writeFileSync(test,shell);
    await page.goto(pathToFileURL(test).href);
    console.log(await page.evaluate(async()=>{
      const C=Folio;
      const {$}=C.V;
      $('splash').hidden=$('home').hidden=true;$('match').hidden=false;
      document.documentElement.style.setProperty('--court','url("art/court.webp")');
      const game=window.game=C.newGame({seed:77});
      const options={grid:true,items:true,numbers:true,quality:'high'};
      const b=window.b=new C.Board(options);b.plan(game.players[0],C.foe(game),true);
      b.draw(1,.016);
      return [b.failed,b.actors.size,b.renderer?.info.render];
    }));
    await page.waitForTimeout(160);
    const snap=name=>page.screenshot({path:path.join(dir,name+'.png'),clip:{x:0,y:0,width:1600,height:728}});
    await snap('board');
    console.log(await page.evaluate(()=>{
      const C=Folio;
      C.act(game,'buy',0);C.act(game,'buy',1);C.act(game,'equip',0,23);C.act(game,'equip',0,23);
      C.act(game,'start');
      b.combat(new C.Tape(game.replay));b.tape.seek(2.25);b.draw(1.5,.016);
      return [game.replay.time,b.tape.units.size,b.renderer?.info.render];
    }));
    await snap('fight');
    console.log(await page.evaluate(()=>{
      for(let t=0;t<b.tape.total;t+=.25){b.tape.seek(t);b.draw(1.7+t,.016);}
      return b.tape.time;
    }));
  }finally{await browser.close()}
};
run().catch(e=>{console.error(e);process.exitCode=1;});
