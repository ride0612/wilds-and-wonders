"""Build only the battle material in the UE editor. Does not touch any level."""
from pathlib import Path
import sys
import unreal as u
folder = Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir()))/'Tools'
if str(folder) not in sys.path:
    sys.path.insert(0, str(folder))
import importlib, arena
a=importlib.reload(arena)
a.material('M_Cast','skin')
u.log('SHUIHU | palette ready')
