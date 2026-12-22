"""In-editor lighting review. Requires the two approved cast exports. Does not alter gameplay."""
import json
import math
import sys
from pathlib import Path
import unreal as u

tools = Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir()))/'Tools'
if str(tools) not in sys.path:
    sys.path.insert(0, str(tools))
from arena import V, R, E, LEVEL, VIEW, load, spawn
if VIEW.get_editor_world().get_name() != 'Liangshan':
    raise ValueError('Open the Liangshan map first.')
actors = {a.get_actor_label():a for a in E.get_all_level_actors()}
for label, priority in [('Juyi_Autumn', 5), ('Juyi_Edge', 1), ('Juyi_River', 1)]:
    actors[label].get_component_by_class(u.DirectionalLightComponent).set_editor_property('forward_shading_priority',priority)
LEVEL.editor_set_game_view(False)
LEVEL.save_current_level()
dest = tools.parents[2]/'.build/chess/ue5/cast'
u.log('SHUIHU | lighting priorities fixed')


def vec(a,cls,k):
    return [cls(*a[i:i+k]) for i in range(0,len(a),k)]


def place(key,label,side):
    path=dest/(key+'-detail.json')
    if not path.exists():
        path=dest/(key+'.json')
    data=json.loads(path.read_text(encoding='utf-8'))
    actor=spawn(u.Actor,label,V(-115,side*155,.5),0,side*24)
    actor.set_editor_property('is_editor_only_actor',True)
    pm=actor.get_component_by_class(u.ProceduralMeshComponent)
    if not pm:
        sub=u.get_engine_subsystem(u.SubobjectDataSubsystem)
        parts=sub.k2_gather_subobject_data_for_instance(actor)
        params=u.AddNewSubobjectParams(parent_handle=parts[0],new_class=u.ProceduralMeshComponent)
        h,reason=sub.add_new_subobject(params)
        pm=actor.get_component_by_class(u.ProceduralMeshComponent)
        if not pm:
            raise RuntimeError(str(reason))
    pm.set_mobility(u.ComponentMobility.MOVABLE)
    pm.set_material(0,load('M_Ink'))
    pm.create_mesh_section_linear_color(0,vec(data['positions'],V,3),data['indices'],vec(data['normals'],V,3),
        vec(data['uv0'],u.Vector2D,2),vec(data['uv1'],u.Vector2D,2),vec(data.get('uv2',[]),u.Vector2D,2),
        vec(data.get('uv3',[]),u.Vector2D,2),vec(data['colors'],u.LinearColor,4),[],False,False)
    actor.set_actor_scale3d(V(174,174,174))
    actor.set_actor_location_and_rotation(V(-115,side*155,.5),R(roll=0,pitch=0,yaw=side*24),False,True)
    u.log('SHUIHU | '+key+' ready')
    return actor


pair = [place('wolf','Review_LinChong',-1),place('moon','Review_YanQing',1)]
cam=actors['Juyi_Wide']
E.select_nothing()
LEVEL.pilot_level_actor(cam)
LEVEL.editor_set_game_view(False)
LEVEL.editor_invalidate_viewports()
LEVEL.save_current_level()
u.log('SHUIHU | pair ready')
