/* Validate all three projections against the same character and verify the live rig and no-GPU path. */
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const url=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../index.html'))).href;
const dst=path.resolve(__dirname,'../../.build/chess/preview');
fs.mkdirSync(dst,{recursive:true});
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  const errors=[];
  try{
    for(const fallback of [false,true]){
      const p=await browser.newPage({viewport:fallback?{width:844,height:390}:{width:1440,height:810}});
      p.setDefaultTimeout(10000);
      if(fallback)await p.addInitScript(()=>{
        const get=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(k,...xs){return k.startsWith('webgl')?null:get.call(this,k,...xs)};
      });
      p.on('pageerror',e=>errors.push(e.message));
      p.on('requestfailed',r=>errors.push(r.url().slice(0,128)));
      const hit=(k,id)=>p.locator('#stage button[data-act="'+k+'"]'+(id?'[data-k="'+id+'"]':'')+':visible').first().click();
      const snap=async n=>{
        await p.mouse.move(1,1);await p.waitForTimeout(120);
        await p.screenshot({path:path.join(dst,n+'.png')});
      };
      await p.goto(url);
      await p.waitForSelector('#splash',{state:'hidden'});
      await hit('codex');await hit('codex-hero','oak');await hit('watch-art','turns');
      await hit('watch-art','compare');
      const ids=new Set();
      for(let i=0;i<(fallback?1:24);i++){
        for(let j=0;j<3;j++){
          await p.locator('[data-act="compare-view"][data-n="'+j+'"]').click();
          const info=await p.evaluate(async()=>{
            const parent=document.querySelector('.compare-sheet');
            await Promise.all([...parent.querySelectorAll('img')].map(x=>x.decode()));
            const a=Folio.app,c=a.pages.current,s=Folio.turns[c.id];
            function check(selector){
              const img=parent.querySelector(selector);
              const r=img.getBoundingClientRect(),clip=img.parentElement.getBoundingClientRect();
              if(!r.width||clip.top<0||clip.bottom>innerHeight||r.left>clip.left+1||r.right<clip.right-1)throw Error(c.id+' 图片被裁错');
              return +((clip.left-r.left)/r.width).toFixed(3);
            }
            return {id:c.id,angle:c.angle,bounds:[0,...s.cuts.map(x=>x*.01)],concept:check('.compare-art img'),model:check('.compare-rig img'),
              caption:parent.querySelector('[aria-pressed="true"]').innerText};
          });
          assert.equal(info.angle,j);assert.equal(info.caption.trim(),['正面','侧面','背面'][j]);
          assert(Math.abs(info.concept-info.bounds[j])<.003);
          assert(Math.abs(info.model-j/3)<.003);
          ids.add(info.id);
          if((i===0||i===11||info.id==='wolf')&&!fallback)await snap('compare-'+info.id+'-'+j);
        }
        if(!fallback)await p.keyboard.press('ArrowRight');
      }
      assert.equal(ids.size,fallback?1:24);
      await hit('watch-art','model');
      if(fallback){
        await p.locator('.no-gpu img.proof').evaluate(el=>el.decode());
        await snap('fallback');
        assert.equal(await p.locator('[data-act="model-focus"]:visible').count(),0);
      }else{
        const zoom=()=>p.evaluate(()=>Folio.app.pages.gallery.cam.zoom);
        assert.equal(await zoom(),1);
        await hit('model-focus','near');
        assert(await zoom()>1.35);
        await snap('closeup');
        await p.keyboard.press('ArrowRight');
        assert(await zoom()>1.35);
        await p.keyboard.press('ArrowLeft');
        for(const id of ['idle','walk','attack','cast','win']){
          await hit('model-motion',id);
          assert.equal(await p.evaluate(()=>Folio.app.pages.gallery.mode),id);
        }
        for(const angle of ['front','side','back','spin'])await hit('model-spin',angle);
        const area=await p.locator('#model-holder canvas').boundingBox(),x=area.x+area.width*.5,y=area.y+area.height*.5;
        await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+105,y+40,{steps:6});await p.mouse.up();
        assert(!await p.evaluate(()=>Folio.app.pages.gallery.spin));
        assert(await p.evaluate(()=>!!Folio.app.pages.gallery.rig));
        await hit('model-focus','full');
        assert.equal(await zoom(),1);
      }
      await p.keyboard.press('Escape');assert.equal(await p.evaluate(()=>Folio.app.pages.current.type),'codex');
      assert(!await p.evaluate(()=>Folio.app.pages.gallery.rig));
      console.log({fallback,heroes:ids.size,projections:ids.size*3});
      await p.close();
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
