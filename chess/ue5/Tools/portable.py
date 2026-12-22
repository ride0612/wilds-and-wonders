"""Save relative import records for the seven paintings. Editor only."""
import unreal as u

library = u.EditorAssetLibrary
subsystem = u.get_editor_subsystem(u.UnrealEditorSubsystem)
world = subsystem.get_editor_world()
if world.get_name() != 'Liangshan':
    raise ValueError('Open the Liangshan map first.')
u.SystemLibrary.execute_console_command(world, 'Shuihu.PortableTextures')
for key in ('court','snow','night','fire','dawn','studio','brocade'):
    painting = library.load_asset('/Game/Juyi/' + key)
    info = painting.get_editor_property('asset_import_data')
    if not info or info.get_class().get_name() != 'AssetImportData':
        raise ValueError('Unable to make source portable for ' + key)
    if not library.save_loaded_asset(painting, True):
        raise RuntimeError('Unable to save ' + key)
u.log('SHUIHU | seven portable texture references')
