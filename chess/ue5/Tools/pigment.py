"""Refresh just the dynamic actor materials on an open court, without rebuilding the stage."""
import sys
from pathlib import Path
import unreal as u
folder=Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir()))/'Tools'
if str(folder) not in sys.path:
    sys.path.insert(0,str(folder))
import importlib, arena
a=importlib.reload(arena)
if a.VIEW.get_editor_world().get_name() != 'Liangshan':
    raise ValueError('Open the Liangshan map.')
a.atelier()
a.material('M_Spark','spark')
a.material('M_Ink','ink')
a.material('M_Cast','skin')
a.material('M_Brush','fx')
a.spawn(u.PlayerStart,'Juyi_Entry',u.Vector(-1100,0,140))
for actor in a.E.get_all_level_actors():
    if actor.get_actor_label()=='Juyi_Wide':
        for m in actor.get_components_by_class(u.StaticMeshComponent):
            m.set_visibility(False)
a.E.select_nothing()
a.LEVEL.editor_set_game_view(False)
a.LEVEL.editor_invalidate_viewports()
a.LEVEL.save_current_level()
u.log('SHUIHU | light response and sparks saved')
