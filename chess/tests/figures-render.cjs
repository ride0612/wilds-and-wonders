// Local WebGL sprite bake. Run from the project root with playwright and sharp.
const fs=require('node:fs'), path=require('node:path');
const runtime=path.join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node');
const paths=[__dirname,runtime];
const {chromium}=require(require.resolve('playwright',{paths}));
const sharp=require(require.resolve('sharp',{paths}));
const assert=require('node:assert/strict');
const draft=process.argv.includes('--draft');
const dir=path.resolve('.build/chess/figures'+(draft?'-draft':''));
const samples=process.argv.includes('--poses');
const turns=process.argv.includes('--turns');
const gallery=process.argv.includes('--gallery');
const chosen=process.argv.slice(2).filter(v=>!v.startsWith('--'));
require('../tools/views.cjs')(chosen.length?chosen:undefined);
fs.mkdirSync(dir,{recursive:true});
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try {
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    const program=draft?['.build/chess/figures-water.js']:['stone','patina','relief','figures'].map(k=>'chess/src/'+k+'.js');
    for(const path of ['chess/vendor/three.js','chess/src/roster.js',...program])await page.addScriptTag({path});
    const roster=await page.evaluate(({gallery,turns,draft})=>{
      const T=THREE, scene=new T.Scene();
      const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
      renderer.setSize(768,768);
      renderer.setClearColor(0,0);
      renderer.outputColorSpace=T.SRGBColorSpace;
      renderer.toneMapping=T.NoToneMapping;
      const camera=new T.OrthographicCamera(-1.28,1.28,2.56*.76,-2.56*.24,.1,20);
      const pitch=37*Math.PI/180;
      camera.position.set(0,6*Math.sin(pitch),6*Math.cos(pitch));
      camera.lookAt(0,0,0);
      if(draft&&!gallery){
        scene.add(new T.HemisphereLight(0xfff6e7,0x8996bd,1.9));
        const key=new T.DirectionalLight(0xfff1da,2.05);
        key.position.set(-3,5,4);
        const rim=new T.DirectionalLight(0xb8deff,1.66);
        rim.position.set(2,3,-4);
        scene.add(key,rim);
      }
      if(draft&&gallery){
        scene.add(new T.HemisphereLight(0xfff6dc,0x97aec5,1.93));
        for(const [color,power,x,y,z] of [[0xffebcc,2.25,-3,5,3.2],[0xb0d9ff,1.04,3,2,1],[0xffdfa9,2.38,3,2,-4]]){
          const light=new T.DirectionalLight(color,power);
          light.position.set(x,y,z);scene.add(light);
        }
      }
      if(gallery){
        camera.top=camera.right=1.16;camera.bottom=camera.left=-1.16;
        camera.position.set(0,.84+Math.sin(.11)*4,Math.cos(.11)*4);
        camera.lookAt(0,.84,0);camera.updateProjectionMatrix();
      }
      window.capture=(id,mode)=>{
        const fig=Folio.figure(id,{detail:gallery||turns});
        const mesh=fig.root.children[0];
        if(mesh.material.terrain){
          if(!mesh.geometry.userData.carved)throw Error('Rebake the occlusion for '+id);
          if(!gallery&&!turns)Folio.CourtLight.dress(mesh.material,'court',800,398);
        }
        const pose={time:0};
        if(mode==='cast')pose.cast=.45;
        if(mode==='attack')pose.attack=.45;
        if(mode==='prep')pose.attack=.25;
        if(mode==='dead')pose.dead=1;
        if(mode==='walk'){pose.time=.437;pose.walk=1;}
        if(mode==='win')pose.win=1;
        if(gallery)pose.time={idle:0,walk:.44,attack:.3375,cast:.585,win:.31}[mode];
        fig.pose(pose);
        const angle=['anterior','profile','posterior'].indexOf(mode);
        if(angle>=0){
          camera.position.set(0,0,6);
          camera.lookAt(0,0,0);
          camera.top=2.12;camera.bottom=-.44;
          camera.updateProjectionMatrix();
        }
        fig.root.rotation.y=angle>=0?-angle*Math.PI/2:32*Math.PI/180+(mode==='back'?Math.PI:0);
        if(gallery)fig.root.rotation.y=.24;
        scene.add(fig.root);
        renderer.render(scene,camera);
        if(renderer.info.render.calls!==1)throw Error('Expected a single draw call');
        const data=renderer.domElement.toDataURL().split(',')[1];
        fig.dispose();
        return data;
      };
      return Folio.ids;
    },{gallery,turns,draft});
    const ids=roster.filter(id=>(!chosen.length||chosen.includes(id))&&fs.existsSync('chess/art/turns/'+id+'.webp'));
    assert(ids.length&&(!chosen.length||chosen.length===ids.length),'Missing concept views');
    const views=gallery?['idle','walk','attack','cast','win']:turns?['anterior','profile','posterior']:samples?['prep','attack','cast','walk','win','dead']:['front','back'];
    const sheet=[];
    for(const [i,id] of ids.entries()){
      const panels=[];
      for(const [j,view] of views.entries()){
        const base64=await page.evaluate(([id,view])=>window.capture(id,view),[id,view]);
        assert.deepEqual(errors,[]);
        const raw=Buffer.from(base64,'base64');
        if(gallery){
          sheet.push({input:await sharp(raw).resize(260).png().toBuffer(),left:j*260,top:(i%6)*260});
          continue;
        }
        const sprite=await sharp(raw).resize(384).png().toBuffer();
        if(!samples){
          const {data,info}=await sharp(sprite).raw().toBuffer({resolveWithObject:true});
          assert.equal(info.channels,4);
          let count=0;
          for(let i=3;i<data.length;i+=4)if(data[i]>8){
            const x=(i>>2)%384,y=(i>>2)/384|0;
            if(x<=1||x>=382||y<=1||y>=382){
              if(!draft)assert.fail(id+' '+view+' clipped');
              console.warn(id,view,'clipped');break;
            }
            count++;
          }
          if(!draft)assert(count>6200,id+' empty');
          if(turns)panels.push({input:raw,left:j*768,top:0});
          else fs.writeFileSync(path.join(dir,id+'-'+view+'.png'),sprite);
        }
        const size=samples?156:232,cols=turns?2:4;
        sheet.push({input:await sharp(sprite).resize(size).png().toBuffer(),left:(i%cols*views.length+j)*size,top:Math.floor(i/cols)*size});
      }
      if(gallery&&(i%6===5||i===ids.length-1)){
        await sharp({create:{width:1300,height:1560,channels:3,background:'#203c46'}})
          .composite(sheet).png().toFile(dir+'-gallery-'+Math.floor(i/6)+'.png');
        sheet.length=0;
      }
      if(turns)await sharp({create:{width:2304,height:768,channels:4,background:'#00000000'}})
        .composite(panels).png().toFile(path.join(dir,id+'-turn.png'));
    }
    const width=turns?1392:samples?3744:1856,height=(samples?156:232)*Math.ceil(ids.length/(turns?2:4));
    if(!gallery)await sharp({create:{width,height,channels:3,background:'#444046'}}).composite(sheet).png().toFile(dir+(turns?'-turns':samples?'-actions':'-sheet')+'.png');
    console.log('PASS',ids.length*views.length,'WebGL frames');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
