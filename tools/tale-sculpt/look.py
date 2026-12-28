import bpy,sys,json,math
from mathutils import Vector,Matrix,Euler
a=sys.argv[sys.argv.index("--")+1:]; out=a[0]; spp=int(a[1]); w,h=int(a[2]),int(a[3]); SHOTS=[tuple([float(v) for v in x.split(",")] if "," in x else float(x) for x in t.split("/")) for t in a[4].split(";")]
bpy.ops.wm.read_factory_settings(use_empty=True) if False else None
for o in list(bpy.data.objects): bpy.context.scene.objects.unlink(o); bpy.data.objects.remove(o)
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'
import os
_B="D:/claude-temp/tale/girl_mesh.blend"; _O="D:/claude-temp/tale/girl.obj"
if os.path.exists(_B) and os.path.getmtime(_B)>os.path.getmtime(_O):
    # the text of the figure is read once, then its own file is taken: seconds instead of half a minute
    with bpy.data.libraries.load(_B) as (have,want): want.objects=list(have.objects)
    for o in want.objects: sc.objects.link(o); o.select=True
    sc.update()
else:
    bpy.ops.import_scene.obj(filepath="D:/claude-temp/tale/girl.obj",axis_forward='-Z',axis_up='Y',use_split_groups=False,use_split_objects=True)
    bpy.ops.wm.save_as_mainfile(filepath=_B,copy=True)
J=json.load(open("D:/claude-temp/tale/girl.json"))
def B(p): return Vector((-p[0],p[2]*-1,p[1])) if False else Vector((p[0],-p[2],p[1]))
def mat(name,col,rough=.8,sss=0,bump=0,scale=200,velvet=None,gloss=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; n.clear(); o=n.new('ShaderNodeOutputMaterial'); d=n.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value=tuple(col)+(1,); last=d
    if velvet:
        v=n.new('ShaderNodeBsdfVelvet'); v.inputs[0].default_value=tuple(velvet)+(1,); v.inputs[1].default_value=.5; x=n.new('ShaderNodeMixShader'); x.inputs[0].default_value=.35; l.new(last.outputs[0],x.inputs[1]); l.new(v.outputs[0],x.inputs[2]); last=x
    if sss:
        s=n.new('ShaderNodeSubsurfaceScattering'); s.falloff='CUBIC'; s.inputs['Color'].default_value=tuple([min(1,c*1.05) for c in col])+(1,); s.inputs['Scale'].default_value=.012; s.inputs['Radius'].default_value=(1,.35,.2); x=n.new('ShaderNodeMixShader'); x.inputs[0].default_value=sss; l.new(last.outputs[0],x.inputs[1]); l.new(s.outputs[0],x.inputs[2]); last=x
    if gloss:
        g=n.new('ShaderNodeBsdfGlossy'); g.inputs[1].default_value=rough; x=n.new('ShaderNodeMixShader'); f=n.new('ShaderNodeFresnel'); f.inputs[0].default_value=1.0+gloss; l.new(f.outputs[0],x.inputs[0]); l.new(last.outputs[0],x.inputs[1]); l.new(g.outputs[0],x.inputs[2]); last=x
    if bump:
        t=n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=scale; t.inputs['Detail'].default_value=4; c=n.new('ShaderNodeTexCoord'); l.new(c.outputs['Object'],t.inputs[0]); b=n.new('ShaderNodeBump'); b.inputs['Strength'].default_value=bump; b.inputs['Distance'].default_value=.002; l.new(t.outputs['Fac'],b.inputs['Height']); 
        for q in n:
            if 'Normal' in [i.name for i in q.inputs] and q!=b: l.new(b.outputs[0],q.inputs['Normal'])
    l.new(last.outputs[0],o.inputs[0]); return m
M=dict(skin=mat('skin',(.84,.56,.44),.42,0,.02,120,gloss=.3),brow=mat('brow',(.10,.045,.022)),hat=mat('hat',(.72,.66,.56),velvet=(.8,.75,.66),bump=.5,scale=500),pom=mat('pom',(.80,.76,.68),velvet=(1,.95,.9)),hair=mat('hair',(.20,.085,.032),.32,bump=.25,scale=300,gloss=.5),bow=mat('bow',(.62,.03,.04),.4,gloss=.3),coat=mat('coat',(.50,.022,.028),velvet=(.75,.09,.08),bump=.6,scale=420),fur=mat('fur',(.78,.74,.67),velvet=(1,.97,.92)),button=mat('button',(.55,.36,.12),.25,gloss=.6),scarf=mat('scarf',(.12,.19,.26),velvet=(.3,.4,.5),bump=.5,scale=500),mitt=mat('mitt',(.72,.66,.56),velvet=(.8,.75,.66),bump=.5,scale=500),legs=mat('legs',(.16,.11,.10)),boot=mat('boot',(.36,.31,.27),velvet=(.35,.33,.32),bump=.8,scale=240),sole=mat('sole',(.05,.045,.045),.4,gloss=.4))
# a blush on the cheeks and the nose, by the place on the face
def blush(m,pts):
    n=m.node_tree.nodes; l=m.node_tree.links; co=n.new('ShaderNodeNewGeometry'); last=None
    for c,r in pts:
        s=n.new('ShaderNodeVectorMath'); s.operation='SUBTRACT'; s.inputs[1].default_value=B(c); l.new(co.outputs['Position'],s.inputs[0]); t=n.new('ShaderNodeVectorMath'); t.operation='DOT_PRODUCT'; l.new(s.outputs[0],t.inputs[0]); l.new(s.outputs[0],t.inputs[1]); d=n.new('ShaderNodeMath'); d.operation='DIVIDE'; d.inputs[1].default_value=r*r; l.new(t.outputs['Value'],d.inputs[0]); e=n.new('ShaderNodeMath'); e.operation='SUBTRACT'; e.inputs[0].default_value=1; e.use_clamp=True; l.new(d.outputs[0],e.inputs[1])
        if last is None: last=e
        else:
            u=n.new('ShaderNodeMath'); u.operation='ADD'; u.use_clamp=True; l.new(last.outputs[0],u.inputs[0]); l.new(e.outputs[0],u.inputs[1]); last=u
    k=n.new('ShaderNodeMath'); k.operation='MULTIPLY'; k.inputs[1].default_value=.62; l.new(last.outputs[0],k.inputs[0])
    for node in list(n):
        if node.type in ('BSDF_DIFFUSE','SUBSURFACE_SCATTERING'):
            i=node.inputs['Color']; x=n.new('ShaderNodeMixRGB'); x.inputs[1].default_value=i.default_value; x.inputs[2].default_value=(.72,.16,.12,1); l.new(k.outputs[0],x.inputs[0]); l.new(x.outputs[0],i)
blush(M['skin'],[(c,r) for c,r in zip(J['cheeks'],(.046,.046,.022,.016))])
DOF=0; FOCUS=(0,1.0,.05)
girl=[]
for o in bpy.context.selected_objects:
    k=o.name.split('.')[0].split('_')[0]; o.data.materials.clear(); o.data.materials.append(M[k]); girl.append(o)
    for p in o.data.polygons: p.use_smooth=True
    s=o.modifiers.new('s','SMOOTH'); s.factor=.5; s.iterations=2 if k in('skin','hair','button','bow') else 1
# eyes
def eye(c):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=32,size=J['r'],location=B(c)); e=bpy.context.object
    for p in e.data.polygons: p.use_smooth=True
    m=bpy.data.materials.new('eye'); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; n.clear(); out=n.new('ShaderNodeOutputMaterial'); g=n.new('ShaderNodeNewGeometry'); dot=n.new('ShaderNodeVectorMath'); dot.operation='DOT_PRODUCT'; look=B(J['look']).normalized(); dot.inputs[1].default_value=look; l.new(g.outputs['Normal'],dot.inputs[0]); r=n.new('ShaderNodeValToRGB'); l.new(dot.outputs['Value'],r.inputs[0]); e0=r.color_ramp.elements; e0[0].position=0; e0[0].color=(.82,.80,.76,1); e0[1].position=1; e0[1].color=(.004,.003,.003,1)
    for pos,col in((.858,(.80,.77,.73,1)),(.868,(.030,.016,.010,1)),(.90,(.085,.040,.016,1)),(.955,(.17,.085,.03,1)),(.966,(.006,.004,.004,1))): q=e0.new(pos); q.color=col
    d=n.new('ShaderNodeBsdfDiffuse'); l.new(r.outputs[0],d.inputs[0]); s=n.new('ShaderNodeBsdfGlossy'); s.inputs[1].default_value=.03; f=n.new('ShaderNodeFresnel'); f.inputs[0].default_value=1.45; x=n.new('ShaderNodeMixShader'); l.new(f.outputs[0],x.inputs[0]); l.new(d.outputs[0],x.inputs[1]); l.new(s.outputs[0],x.inputs[2]); l.new(x.outputs[0],out.inputs[0]); e.data.materials.append(m); return e
for c in J['eyes']: eye(c)
if __name__=='__main__' and 'plain' in a:
    bpy.ops.mesh.primitive_plane_add(radius=6,location=(0,0,0)); bpy.context.object.data.materials.append(mat('g',(.3,.32,.36)))
    def lamp(p,e,c,s):
        d=bpy.data.lamps.new('l','AREA'); d.size=s; d.use_nodes=True; d.node_tree.nodes['Emission'].inputs[0].default_value=tuple(c)+(1,); d.node_tree.nodes['Emission'].inputs[1].default_value=e; o=bpy.data.objects.new('l',d); o.location=B(p); sc.objects.link(o); o.rotation_euler=(Vector((0,0,.9))-o.location).to_track_quat('-Z','Y').to_euler()
    lamp((1.4,1.9,1.8),70,(1,.86,.7),.8); lamp((-2,1.4,.6),26,(.55,.7,1),1.2); lamp((.3,2.2,-2),60,(.8,.88,1),.6)
    wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; wd.node_tree.nodes['Background'].inputs[0].default_value=(.10,.12,.16,1)
# CAMERA
c=bpy.data.cameras.new("c"); co=bpy.data.objects.new("c",c); sc.objects.link(co); sc.camera=co
sc.cycles.samples=spp; sc.cycles.max_bounces=5; sc.cycles.sample_clamp_indirect=1.5; sc.cycles.blur_glossy=1; sc.render.resolution_x=w; sc.render.resolution_y=h; sc.render.resolution_percentage=100; sc.render.image_settings.file_format="PNG"; sc.render.tile_x=sc.render.tile_y=64
for i,(p,q,f) in enumerate(SHOTS):
    c.lens=f; c.cycles.aperture_type="RADIUS"; c.cycles.aperture_size=DOF; c.dof_distance=(B(p)-B(FOCUS)).length; co.location=B(p); co.rotation_euler=(B(q)-co.location).to_track_quat("-Z","Y").to_euler(); sc.render.filepath=out.replace(".png",str(i)+".png"); bpy.ops.render.render(write_still=True)
