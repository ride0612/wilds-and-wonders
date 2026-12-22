"""Rebuild the three actor materials and the editor-only cast display."""
from pathlib import Path
import runpy
import unreal as u
folder = Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir()))/'Tools'
runpy.run_path(str(folder/'pigment.py'))
runpy.run_path(str(folder/'portable.py'))
runpy.run_path(str(folder/'preview.py'))
u.log('SHUIHU | studio ready')
