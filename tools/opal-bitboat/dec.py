import bpy
for o in list(bpy.data.objects): bpy.context.scene.objects.unlink(o)
bpy.ops.import_scene.obj(filepath="D:/claude-temp/bitboat/bb.obj",axis_forward='-Z',axis_up='Y',use_split_groups=False,use_split_objects=True)
W=dict(hull=4200,shell=5200,mouth=260,tail=1900,rod=900,feet=520); sc=bpy.context.scene
for o in list(bpy.context.selected_objects):
    k=o.name.split('.')[0].split('_')[0]; s=o.modifiers.new('s','SMOOTH'); s.factor=.5; s.iterations=3 if k in('hull','shell') else 1; m=o.modifiers.new('d','DECIMATE'); m.ratio=W[k]/float(len(o.data.polygons)*2)
bpy.ops.export_scene.obj(filepath="D:/claude-temp/bitboat/low.obj",use_selection=True,use_materials=False,use_normals=True,use_uvs=False,use_triangles=True,axis_forward='-Z',axis_up='Y',use_mesh_modifiers=True)
