"""Run in the UE 5.9 editor. Builds only Shuihu's dedicated arena and materials."""
import math
from pathlib import Path
import unreal as u

DEST = '/Game/Juyi'
L = u.EditorAssetLibrary
M = u.MaterialEditingLibrary
E = u.get_editor_subsystem(u.EditorActorSubsystem)
LEVEL = u.get_editor_subsystem(u.LevelEditorSubsystem)
VIEW = u.get_editor_subsystem(u.UnrealEditorSubsystem)
A = u.AssetToolsHelpers.get_asset_tools()
V = u.Vector
R = u.Rotator
src = Path(u.Paths.convert_relative_path_to_full(u.Paths.project_saved_dir()))/'Studio'


def load(name):
    path = DEST + '/' + name
    return L.load_asset(path) if L.does_asset_exist(path) else None


def save(asset):
    if not L.save_loaded_asset(asset, False):
        raise RuntimeError('Could not save ' + asset.get_name())
    return asset


def textures():
    jobs = []
    for name in ('court','snow','night','dawn','fire'):
        if load(name):
            continue
        task = u.AssetImportTask()
        for key, value in dict(automated=True, destination_path=DEST, filename=str(src/(name+'.png')),
                               replace_existing=False, save=True).items():
            task.set_editor_property(key,value)
        jobs.append(task)
    if jobs:
        A.import_asset_tasks(jobs)
    for name in ('court','snow','night','dawn','fire'):
        texture = load(name)
        if not texture:
            raise ValueError('Missing '+name+'. Run Tools/stage-content.cjs.')
        texture.set_editor_property('never_stream',True)
        texture.set_editor_property('address_x',u.TextureAddress.TA_CLAMP)
        texture.set_editor_property('address_y',u.TextureAddress.TA_CLAMP)
        save(texture)


def atelier():
    folder = Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir()))/'Art/Materials'
    for name in ('studio', 'brocade'):
        if not load(name):
            job = u.AssetImportTask()
            for k,v in dict(automated=True, destination_path=DEST, filename=str(folder/(name+'.png')),
                            replace_existing=False, save=True).items():
                job.set_editor_property(k,v)
            A.import_asset_tasks([job])
        texture = load(name)
        if not texture:
            raise ValueError('Missing '+name)
        texture.set_editor_property('never_stream',True)
        address=u.TextureAddress.TA_WRAP if name=='brocade' else u.TextureAddress.TA_CLAMP
        texture.set_editor_property('address_x',address)
        texture.set_editor_property('address_y',address)
        save(texture)


def material(name,kind):
    mat = load(name) or A.create_asset(name,DEST,u.Material,u.MaterialFactoryNew())
    M.delete_all_material_expressions(mat)
    mat.set_editor_property('two_sided',True)
    mat.set_editor_property('blend_mode',u.BlendMode.BLEND_ADDITIVE if kind=='spark' else u.BlendMode.BLEND_TRANSLUCENT if kind=='fx' else u.BlendMode.BLEND_OPAQUE)
    mat.set_editor_property('shading_model',u.MaterialShadingModel.MSM_UNLIT if kind in ('fx','spark') else u.MaterialShadingModel.MSM_DEFAULT_LIT)
    def n(t,x,y,**props):
        node = M.create_material_expression(mat,getattr(u,'MaterialExpression'+t),x,y)
        for k,v in props.items():
            node.set_editor_property(k,v)
        return node
    def link(left,right,port='',pin=''):
        if not M.connect_material_expressions(left,pin,right,port):
            raise RuntimeError('Missing link '+str(left)+' to '+str(right)+' '+port)
    def out(node,p,pin=''):
        if not M.connect_material_property(node,pin,getattr(u.MaterialProperty,'MP_'+p)):
            raise RuntimeError('Missing output '+p)
    def channel(node,lane,y):
        mask=n('ComponentMask',-580,y,r=lane==0,g=lane==1,b=False,a=False)
        link(node,mask)
        return mask
    def custom(ports,source,t,x,y,label):
        inputs=[]
        for key in ports:
            pin = u.CustomInput()
            pin.set_editor_property('input_name',key)
            inputs.append(pin)
        expr=n('Custom',x,y,description=label,inputs=inputs,code=source,output_type=t)
        for k,node in ports.items():
            link(node,expr,k)
        return expr
    def pass_to_pixel(node,x,y):
        bridge=n('VertexInterpolator',x,y)
        link(node,bridge)
        return bridge
    def skinning(meta,links,weights):
        mat.set_editor_property('tangent_space_normal',False)
        bones=n('TextureObjectParameter',-2590,-1560,parameter_name='Joints',texture=load('brocade'))
        pos=n('PreSkinnedPosition',-2390,-1370)
        norm=n('PreSkinnedNormal',-2390,-1190)
        folder=Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir()))/'Tools'
        source=(folder/'palette.hlsl').read_text(encoding='utf-8')
        def to_world(node,point,y):
            code=source.replace('BASE_COLUMN','0' if point else '3').replace('IS_POINT','1' if point else '0')
            expr=custom(dict(Vector=node, Links=links, Weights=weights, Coat=meta, Joints=bones),code,
                        u.CustomMaterialOutputType.CMOT_FLOAT3,-1910,y,'Skin position' if point else 'Skin normal')
            world=n('Transform',-1480,y,
                    transform_source_type=u.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_LOCAL,
                    transform_type=u.MaterialVectorCoordTransform.TRANSFORM_WORLD)
            link(expr,world)
            return world
        out(to_world(pos,True,-1720),'WORLD_POSITION_OFFSET')
        normal=pass_to_pixel(to_world(norm,False,-1260),-1180,-1270)
        unit=n('Normalize',-930,-1290)
        link(normal,unit)
        out(unit,'NORMAL')
        light=custom({'Packed':meta},'uint key=(uint)round(Packed.x); return float2((key/32)*4,255-(key%32)*2)/255.;',
                     u.CustomMaterialOutputType.CMOT_FLOAT2,-1790,540,'Emission and occlusion')
        return pass_to_pixel(light,-1020,510),pass_to_pixel(pos,-1120,-1110)
    if kind=='board':
        color=n('TextureSampleParameter2D',-850,-180,parameter_name='Scroll',texture=load('court'))
        out(color,'BASE_COLOR')
        out(n('Constant',-380,25,r=.86),'ROUGHNESS')
        out(n('Constant',-420,160,r=.13),'SPECULAR')
        lit=n('Multiply',-370,360,const_b=.31)
        link(color,lit,'A')
        out(lit,'EMISSIVE_COLOR')
    else:
        color=n('VertexColor',-930,-240)
        if kind in ('fx','spark'):
            intensity=n('Multiply',-360,-130,const_b=3.65 if kind=='spark' else 1.0)
            link(color,intensity,'A')
            out(intensity,'EMISSIVE_COLOR')
            out(color,'OPACITY','A')
        else:
            uv=n('TextureCoordinate',-950,90,coordinate_index=0)
            uv1=n('TextureCoordinate',-950,430,coordinate_index=1)
            warp=n('TextureCoordinate',-1330,-560,coordinate_index=2)
            weft=n('TextureCoordinate',-1330,-390,coordinate_index=3)
            damask=n('TextureObject',-1350,-900,texture=load('brocade'))
            normal=n('PixelNormalWS',-1350,-260)
            eye=n('CameraVectorWS',-1350,-125)
            inputs=[('Pigment',color),('Surface',uv),('WarpUV',warp),('WeftUV',weft),
                    ('Layer',color),('Brocade',damask),('Nws',normal),('EyeVector',eye)]
            start=''
            if kind=='skin':
                uv1,local=skinning(uv1,warp,weft)
                inputs[2:4]=[('Rest',local)]
                start=('float2 WarpUV=float2(Rest.y-.47*Rest.x,Rest.z-.22*Rest.x);\n'
                       'float2 WeftUV=float2(-Rest.x-.47*Rest.y,Rest.z+.22*Rest.y);\n')
            ports=[]
            for label,_ in inputs:
                port=u.CustomInput()
                port.set_editor_property('input_name',label)
                ports.append(port)
            code=(Path(u.Paths.convert_relative_path_to_full(u.Paths.project_dir()))/'Tools/cloth.hlsl').read_text(encoding='utf-8')
            finish=n('Custom',-685,-555,description='Brocade and chased bronze',inputs=ports,
                     code=start+code,output_type=u.CustomMaterialOutputType.CMOT_FLOAT4)
            for label,node in inputs:
                link(node,finish,label,'A' if label=='Layer' else '')
            rgb=n('ComponentMask',-285,-530,r=True,g=True,b=True,a=False)
            rough=n('ComponentMask',-270,-405,r=False,g=False,b=False,a=True)
            link(finish,rgb)
            link(finish,rough)
            out(rgb,'BASE_COLOR')
            out(channel(uv,0,90),'METALLIC')
            out(rough,'ROUGHNESS')
            # Preserve paint in shadow and catch a cool edge on the silhouette.
            base=n('Add',-410,384,const_b=.44)
            link(channel(uv1,0,430),base,'A')
            light=n('Multiply',-240,295)
            link(rgb,light,'A')
            link(base,light,'B')
            glaze=n('Fresnel',-950,900,exponent=3.9,base_reflect_fraction=.005)
            sky=n('VectorParameter',-950,1110,parameter_name='Rim',default_value=u.LinearColor(.055,.081,.106,1))
            rim=n('Multiply',-590,910)
            link(glaze,rim,'A')
            link(sky,rim,'B')
            emissive=n('Add',0,550)
            link(light,emissive,'A')
            link(rim,emissive,'B')
            out(emissive,'EMISSIVE_COLOR')
            out(channel(uv1,1,600),'AMBIENT_OCCLUSION')
    M.recompile_material(mat)
    return save(mat)


def spawn(cls,label,where,pitch=0,yaw=0):
    old = next((a for a in E.get_all_level_actors() if a.get_actor_label()==label),None)
    rot=R(roll=0,pitch=pitch,yaw=yaw)
    if old:
        old.set_actor_location_and_rotation(where,rot,False,True)
        return old
    actor=E.spawn_actor_from_class(cls,where,rot)
    actor.set_actor_label(label)
    return actor


def lamp(label,level,pitch,yaw,color,shadows):
    a=spawn(u.DirectionalLight,label,V(0,1300,470+level*100),pitch,yaw)
    c=a.get_component_by_class(u.DirectionalLightComponent)
    c.set_mobility(u.ComponentMobility.MOVABLE)
    c.set_editor_property('forward_shading_priority', 5 if shadows else 1)
    c.set_intensity(level)
    c.set_light_color(u.LinearColor(*color,1),False)
    c.set_cast_shadows(shadows)
    c.set_editor_property('light_source_angle',4.3)
    return a


def camera():
    cam=spawn(u.CameraActor,'Juyi_Wide',V(-2396,0,1805.45),-37,0)
    c=cam.get_component_by_class(u.CameraComponent)
    c.set_projection_mode(u.CameraProjectionMode.ORTHOGRAPHIC)
    c.set_ortho_width(1600)
    c.set_aspect_ratio(16/9)
    c.set_constraint_aspect_ratio(True)
    return cam


def build():
    L.make_directory(DEST)
    textures()
    atelier()
    ground=material('M_Scroll','board')
    u.log('SHUIHU | painted scroll imported')
    world=VIEW.get_editor_world().get_name()
    if world not in ('Entry','Untitled','Liangshan'):
        raise RuntimeError('Open Entry or the dedicated Liangshan map before running.')
    if world!='Liangshan':
        if L.does_asset_exist(DEST+'/Liangshan'):
            LEVEL.load_level(DEST+'/Liangshan')
        else:
            LEVEL.new_level(DEST+'/Liangshan')
    plane=spawn(u.StaticMeshActor,'Juyi_Scroll',V(0,0,0),0,90)
    mesh=plane.static_mesh_component
    mesh.set_mobility(u.ComponentMobility.MOVABLE)
    mesh.set_static_mesh(L.load_asset('/Engine/BasicShapes/Plane'))
    plane.set_actor_scale3d(V(16,8/math.sin(math.radians(37)),1))
    mesh.set_material(0,ground)
    mesh.set_cast_shadow(False)
    mesh.set_collision_enabled(u.CollisionEnabled.NO_COLLISION)
    lamp('Juyi_Autumn',2.95,-54,137,(1.0,.878,.68),True)
    lamp('Juyi_River',1.34,-26,-21,(.64,.82,1.0),False)
    lamp('Juyi_Edge',1.15,-16,-125,(1.0,.75,.49),False)
    u.log('SHUIHU | stage assembled')
    spawn(u.PlayerStart,'Juyi_Entry',V(-1100,0,140))
    cam=camera()
    E.select_nothing()
    LEVEL.save_current_level()
    VIEW.set_level_viewport_camera_info(V(-790,0,604),R(roll=0,pitch=-37,yaw=0))
    LEVEL.pilot_level_actor(cam)
    LEVEL.editor_set_game_view(True)
    LEVEL.editor_invalidate_viewports()
    u.log('SHUIHU | main camera ready')
    material('M_Ink','ink')
    material('M_Cast','skin')
    material('M_Brush','fx')
    material('M_Spark','spark')
    u.log('SHUIHU | materials ready')


if __name__=='__main__':
    build()
