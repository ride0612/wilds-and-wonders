/* Optional compatibility build after tests/figures-render.cjs. */
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
require('../src/roster.js');
require('./views.cjs')();
const input=path.resolve(__dirname,'../../.build/chess/figures');
const output=path.resolve(__dirname,'../art/pawns');
(async()=>{
  fs.mkdirSync(output,{recursive:true});
  const files=Folio.ids.flatMap(id=>['front','back'].map(dir=>id+'-'+dir));
  for(const name of files) {
    const image=sharp(path.join(input,name+'.png'));
    const meta=await image.metadata();
    if(!meta.hasAlpha || meta.width!==384 || meta.height!==384)throw Error('Bad render '+name);
    await image.resize(320,320).webp({quality:93,alphaQuality:100,effort:5}).toFile(path.join(output,name+'.webp'));
  }
  console.log('Packed',files.length,'fallback poses');
  const atlas=path.resolve(__dirname,'../art/rigs');
  fs.mkdirSync(atlas,{recursive:true});
  for(const id of Folio.ids){
    const file=sharp(path.join(input,id+'-turn.png'));
    const {width,height,hasAlpha}=await file.metadata();
    if(width!==3*height||!hasAlpha)throw Error('请先执行 figures-render.cjs --turns 生成三视图 '+id);
    const data=await file.clone().extractChannel('alpha').raw().toBuffer();
    const x0=[width,width,width],x1=[0,0,0];let y0=height,y1=0;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(data[width*y+x]>4){
      const q=Math.floor(x/height);
      y0=Math.min(y0,y);y1=Math.max(y1,y);
      x0[q]=Math.min(x0[q],x);x1[q]=Math.max(x1[q],x);
    }
    // Keep one physical scale and baseline for all three orientations.
    // Center the complete silhouette including the extremities of a polearm.
    const widths=x0.map((x,i)=>x1[i]-x+1),h=y1-y0+1,size=576;
    const factor=(size-38)/Math.max(h,...widths);
    const layers=await Promise.all(widths.map(async(w,i)=>{
      const W=Math.round(w*factor),H=Math.round(h*factor);
      const input=await file.clone().extract({left:x0[i],top:y0,width:w,height:h}).resize(W,H).png().toBuffer();
      return {input,left:i*size+Math.floor((size-W)/2),top:Math.floor((size-H)/2)};
    }));
    await sharp({create:{width:3*size,height:size,channels:4,background:'#00000000'}})
      .composite(layers).webp({quality:94,alphaQuality:100,effort:5}).toFile(path.join(atlas,id+'.webp'));
  }
  console.log('Packed',Folio.ids.length,'model proofs');
})().catch(e=>{console.error(e);process.exitCode=1});
