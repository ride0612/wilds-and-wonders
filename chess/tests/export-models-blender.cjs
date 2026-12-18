'use strict';
// Optional real Blender integration test. No startup scene, sockets or downloads.
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..');
const work=path.join(root,'.build/chess/figures-blender');
fs.mkdirSync(work,{recursive:true});
const exe=process.env.BLENDER_EXE||'blender';
const {clips,options}=require('./export-models.cjs');
const T=globalThis.THREE;
const checks={};
for(const id of Folio.ids){
  const rig=Folio.figure(id,{detail:true}), m=rig.root.children[0];
  const a=m.geometry.attributes, probes=new Set();
  const end=new Map();
  for(let i=0;i<a.position.count;i++){
    const joint=a.skinIndex.getX(i);
    if(!end.has(joint)||i%79===0)probes.add(i);
    end.set(joint,i);
  }
  for(const i of end.values())probes.add(i);
  const indices=Array.from(probes);
  const shots={};
  for(const [name,[key,duration,t]] of Object.entries(clips)){
    rig.pose(options(key,duration,t));
    rig.root.updateMatrixWorld(true);
    shots[name]={time:t,verts:indices.map(i=>{
      const p=m.getVertexPosition(i,new T.Vector3()).applyMatrix4(m.matrixWorld);
      return [p.x,-p.z,p.y];
    })};
  }
  checks[id]={indices,shots,count:a.position.count,bones:m.skeleton.bones.map(b=>b.name)};
  rig.dispose();
}
fs.writeFileSync(path.join(work,'checks.json'),JSON.stringify(checks));
const code=String.raw`
import bpy, os, sys, math
from pathlib import Path
models = Path.cwd().parent/'models'
def load(file):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps=60
    bpy.context.scene.render.fps_base=1
    ok=bpy.ops.import_scene.gltf(filepath=str(file), merge_vertices=False)
    assert 'FINISHED' in ok
    mesh,=[o for o in bpy.context.scene.objects if o.type=='MESH' and o.name==file.stem]
    rig,=[o for o in bpy.context.scene.objects if o.type=='ARMATURE']
    return mesh,rig

import json
from mathutils import Vector
checks=json.loads(Path('checks.json').read_text())
peak=0
count=0
for name,test in checks.items():
    m,rig=load(models/(name+'.glb'))
    assert set(test['bones'])==set(rig.data.bones.keys()), name
    assert len(m.data.vertices)==test['count'], name
    assert len(m.data.color_attributes) and '_FOLIO_LINEAR' in m.data.attributes
    assert any(x.type=='ARMATURE' and x.object==rig for x in m.modifiers)
    assert set(bpy.data.actions.keys())==set(test['shots']), name
    assert any(n.type in ('ATTRIBUTE','VERTEX_COLOR') for n in m.data.materials[0].node_tree.nodes)
    for action,shot in test['shots'].items():
        rig.animation_data.action=bpy.data.actions[action]
        if hasattr(rig.animation_data,'action_slot'):
            rig.animation_data.action_slot=bpy.data.actions[action].slots[0]
        t=rig.animation_data.action.frame_range[0]+60*shot['time']
        bpy.context.scene.frame_set(math.floor(t), subframe=t%1)
        dg=bpy.context.evaluated_depsgraph_get()
        obj=m.evaluated_get(dg)
        mesh=obj.to_mesh()
        for i,ref in zip(test['indices'],shot['verts']):
            point=obj.matrix_world@mesh.vertices[i].co
            error=(point-Vector(ref)).length
            assert error<.0001,(name,action,i,point,ref,error)
            peak=max(peak,error)
            count+=1
        obj.to_mesh_clear()
print('PASS Blender',bpy.app.version_string,len(checks),'imports',count,'vertex samples, max deviation',peak)
`;
const env={...process.env,TEMP:work,TMP:work,TMPDIR:work,BLENDER_USER_RESOURCES:work,
  BLENDER_USER_CONFIG:work,BLENDER_USER_DATAFILES:work,BLENDER_USER_SCRIPTS:work,
  BLENDER_USER_EXTENSIONS:work,PYTHONDONTWRITEBYTECODE:'1'};
const args=['--background','--factory-startup','--offline-mode','--disable-autoexec',
  '--python-exit-code','1','--python-expr',code];
const r=spawnSync(exe,args,{cwd:work,env,encoding:'utf8',windowsHide:true,maxBuffer:16*1024*1024});
if(r.error)throw r.error;
console.log(r.stdout.split('\n').filter(l=>l.includes('PASS')).join('\n'));
if(r.stderr)console.error(r.stderr);
process.exitCode=r.status===0&&r.stdout.includes('PASS Blender')?0:1;
