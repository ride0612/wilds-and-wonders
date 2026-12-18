'use strict';
// node chess/tools/cels.cjs [wolf moon ...]  • optional pilot(s) stay in .build.
// Render front, side and rear camera directions from the production rig. Emit a compact sheet,
// trimmed rectangles, foot origins and projected guard/tip pairs at 1/16 px.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const hash=data=>createHash('sha256').update(data).digest('hex');
const here=path.resolve(__dirname,'..'),base=path.resolve(here,'../.build/chess/cels');
require('../src/roster.js');require('../src/cels.js');
const args=process.argv.slice(2),checking=args[0]==='--check',pilot=!!args.length&&!checking,ids=pilot?args:Folio.ids;
for(const id of ids)assert(Folio.ids.includes(id),id);
require('./views.cjs')(ids);
if(!checking)fs.mkdirSync(base,{recursive:true});
const programs=['vendor/three.js','src/roster.js','src/stone.js','src/patina.js','src/relief.js','src/figures.js','src/cels.js'];
const directions={front:32,side:90,back:148};
function digest(){
  const {density,width,ox,oy,poses}=Folio.Cels;
  return hash([...programs.slice(0,-1).map(f=>fs.readFileSync(path.join(here,f),'utf8')),
    String(initialize),JSON.stringify([density,width,ox,oy,poses,directions])].join('\n').replaceAll('\r\n','\n'));
}
function check(){
  const js=fs.readFileSync(path.join(here,'src/sheets.js'),'utf8').replaceAll('\r\n','\n');
  const [,src,checksum]=js.match(/WebGL authoring source SHA256 ([0-9a-f]{64}) data ([0-9a-f]{64})/)||[];
  assert.equal(src,digest(),'Stale animation sheets. Run node chess/tools/cels.cjs');
  const h=createHash('sha256').update(js.slice(js.indexOf('\n')+1));
  require('../src/sheets.js');
  assert.equal(Object.keys(Folio.sheets).length,ids.length*Object.keys(directions).length);
  let frames=0;
  for(const id of ids)for(const view of Object.keys(directions)){
    const name=id+'-'+view;
    const cells=Folio.sheets[name];
    assert.equal(cells.length,Folio.Cels.poses.length,name);
    for(const [x,y,w,h,dx,dy,...edges] of cells){
      assert(x>=2&&y>=2&&w>0&&h>0&&w+x<=2048&&h+y<=2048,name);
      assert(dx>=-Folio.Cels.ox&&dx+w<Folio.Cels.width-Folio.Cels.ox,name);
      assert(dy>=-Folio.Cels.oy&&dy+h<Folio.Cels.width-Folio.Cels.oy,name);
      assert(edges.length%4===0&&edges.every(Number.isInteger),name);
      frames++;
    }
    h.update(fs.readFileSync(path.join(here,'art/cels',name+'.webp')));
  }
  assert.equal(h.digest('hex'),checksum,'Sheet content changed. Rebuild animation sheets');
  console.log('Validated',frames,'hand and foot registrations across',ids.length,'fighters.');
}

function initialize(){
  const C=Folio,T=THREE,{density:d,width:w,ox,oy,poses}=C.Cels;
  const pitch=37*Math.PI/180,sin=Math.sin(pitch),cos=Math.cos(pitch);
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(w*2,w*2);renderer.setClearColor(0,0);renderer.outputColorSpace=T.SRGBColorSpace;
  const cam=new T.OrthographicCamera(-ox/d,(w-ox)/d,oy/d,(oy-w)/d,.1,20);
  cam.position.set(0,6*sin,6*cos);cam.lookAt(0,0,0);
  const scene=new T.Scene();
  const canvas=(width,height=width)=>{
    const c=document.createElement('canvas');c.width=width;c.height=height;return c;
  };
  const work=canvas(w),g=work.getContext('2d',{willReadFrequently:true});
  g.imageSmoothingQuality='high';
  function pack(rectangles,width){
    const rows=[];
    let h=0,used=0;
    for(const r of rectangles){
      let row=rows.find(row=>row.x+r.w+4<=width);
      if(!row){row={x:0,y:h};rows.push(row);h+=r.h+4;}
      r.sx=row.x+2;r.sy=row.y+2;row.x+=r.w+4;used=Math.max(used,row.x);
    }
    return [used,h];
  }
  window.drawSet=({id,yaw})=>{
    const actor=C.figure(id),mat=actor.root.children[0].material;
    C.CourtLight.dress(mat,'court',800,398);
    actor.root.rotation.y=yaw*Math.PI/180;
    scene.add(actor.root);
    const images=[];
    for(const [i,p] of poses.entries()){
      actor.pose(p);renderer.render(scene,cam);
      g.clearRect(0,0,w,w);g.drawImage(renderer.domElement,0,0,w,w);
      const a=g.getImageData(0,0,w,w).data;
      let l=w,t=w,r=-1,b=-1;
      for(let y=0;y<w;y++)for(let x=0;x<w;x++)if(a[(y*w+x)*4+3]>2){
        if(x<l)l=x;if(x>r)r=x;if(y<t)t=y;if(y>b)b=y;
      }
      if(l<=0||t<=0||r>=w-1||b>=w-1||r-l<5||b-t<5)
        throw Error([id,yaw,i,JSON.stringify(p),'empty or clipped',l,t,r,b].join(' '));
      const edges=[];
      for(const {hand,guard,tip} of actor.edges||[])for(const v of [guard,tip]){
        const a=v.clone().applyMatrix4(hand.matrixWorld);
        edges.push(Math.round(a.x*d*16),Math.round((a.z*sin-a.y*cos)*d*16));
      }
      const rec=g.getImageData(l,t,r-l+1,b-t+1);
      images.push({i,rec,w:rec.width,h:rec.height,dx:l-ox,dy:t-oy,edges});
    }
    actor.dispose();
    const sorted=images.slice().sort((a,b)=>b.h-a.h||b.w-a.w||a.i-b.i);
    let best=Infinity,width=1024;
    for(let n=704;n<=1536;n+=32){
      const [w,h]=pack(sorted,n),cost=w*h;
      if(cost<best&&h<=2048){best=cost;width=n;}
    }
    const dims=pack(sorted,width),dest=canvas(...dims),o=dest.getContext('2d');
    const data=images.map(({sx,sy,w,h,rec,dx,dy,edges})=>{
      o.putImageData(rec,sx,sy);
      return [sx,sy,w,h,dx,dy,...edges];
    });
    return {data,dims,body:dest.toDataURL('image/png').split(',')[1]};
  };
}
if(checking)check();else (async()=>{
  const sharp=require('sharp'),{chromium}=require('playwright');
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  const start=digest();
  try{
    const page=await browser.newPage({offline:true});
    const errors=[],atlas={},lines=[];
    page.on('pageerror',e=>errors.push(e.message));
    for(const file of programs)await page.addScriptTag({path:path.join(here,file)});
    await page.evaluate(initialize);
    let bytes=0,area=0;
    for(const id of ids)for(const [view,yaw] of Object.entries(directions)){
      const key=id+'-'+view,name=key+'.webp';
      const {data,body,dims}=await page.evaluate(p=>window.drawSet(p),{id,yaw});
      assert.equal(data.length,Folio.Cels.poses.length);
      assert(dims.every(v=>v>0&&v<=2048));
      const out=await sharp(Buffer.from(body,'base64')).webp({quality:84,alphaQuality:97,effort:4,smartSubsample:true}).toBuffer();
      await fs.promises.writeFile(path.join(base,name),out);
      bytes+=out.length;area+=dims[0]*dims[1];atlas[key]=data;
      lines.push([name,dims[0],dims[1],out.length,createHash('sha256').update(out).digest('hex')]);
      console.log(key,dims.join('x'),out.length);
    }
    assert.deepEqual(errors,[]);assert.equal(digest(),start,'Animation or material changed during bake');
    const body='globalThis.Folio.sheets={\n'+Object.entries(atlas).map(([k,v])=>JSON.stringify(k)+':'+JSON.stringify(v)).join(',\n')+'\n};\n';
    const h=createHash('sha256').update(body);
    for(const [name] of lines)h.update(fs.readFileSync(path.join(base,name)));
    const js='/* Generated by tools/cels.cjs. WebGL authoring source SHA256 '+start+' data '+h.digest('hex')+' */\n'+body;
    fs.writeFileSync(path.join(base,'sheets.js'),js);
    fs.writeFileSync(path.join(base,'manifest.json'),JSON.stringify({start,bytes,area,lines},null,2)+'\n');
    if(!pilot){
      fs.mkdirSync(path.join(here,'art/cels'),{recursive:true});
      for(const [n] of lines)fs.copyFileSync(path.join(base,n),path.join(here,'art/cels',n));
      fs.writeFileSync(path.join(here,'src/sheets.js'),js);
    }
    console.log({pilot,bytes,area,cels:lines.length*Folio.Cels.poses.length});
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
