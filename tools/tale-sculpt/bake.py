# Bakes the light of the first scene into textures of light models. blender -b -P bake.py -- STAGE SAMPLES
import sys,os
import time; T0=time.time()
stage=sys.argv[sys.argv.index("--")+1]; spp=int(sys.argv[sys.argv.index("--")+2]); OUT="D:/claude-temp/tale/bake/"
if not os.path.isdir(OUT): os.makedirs(OUT)
sys.argv=sys.argv[:sys.argv.index("--")+1]+["x.png","1","64","64","0,1.2,3/0,1,0/40"]
FLAKES=False; code=open("D:/claude-temp/tale/scene.py").read().split("exec(compile(open(\"D:/claude-temp/tale/look.py\").read().split(\"# CAMERA\")")[0]; exec(compile(code,"scene.py","exec"))
sc.cycles.samples=spp; sc.cycles.progressive='BRANCHED_PATH'; sc.cycles.aa_samples=spp; sc.cycles.diffuse_samples=2; sc.cycles.glossy_samples=1; sc.cycles.transmission_samples=1; sc.cycles.mesh_light_samples=1; sc.cycles.sample_all_lights_direct=True; sc.cycles.sample_all_lights_indirect=False; sc.cycles.caustics_reflective=False; sc.cycles.caustics_refractive=False;
for q in bpy.data.lamps: q.cycles.samples=1
sc.cycles.max_bounces=5; sc.cycles.sample_clamp_indirect=.3; sc.cycles.blur_glossy=1; sc.render.bake.margin=6
sc.update()
act=lambda o:setattr(sc.objects,'active',o)
def only(l):
    for o in sc.objects: o.select=False
    for o in l: o.select=True
    act(l[-1])
def applied(o):
    "a copy of the object with its modifiers done, in the place of the world"
    me=o.to_mesh(sc,True,'RENDER'); me.transform(o.matrix_world); n=bpy.data.objects.new('low_'+o.name,me); sc.objects.link(n); return n
def join(l,name):
    only(l); bpy.ops.object.join(); o=sc.objects.active; o.name=name; return o
def thin(o,faces):
    print('thin',o.name,int(time.time()-T0)); sys.stdout.flush()
    faces*=(1. if stage=='head' else .44); r=faces/float(max(1,len(o.data.polygons)*2))
    if r<1:
        m=o.modifiers.new('d','DECIMATE'); m.ratio=r; me=o.to_mesh(sc,True,'RENDER'); o.modifiers.clear(); o.data=me
def unwrap(o,weights=None,pad=5,size=1024.,rounds=14,keep=False,small=40):
    "charts by the smoothed direction of the surface, so that ribs and folds do not tear it; packed on shelves"
    import numpy as np
    me=o.data
    if not keep:
        while me.uv_textures: me.uv_textures.remove(me.uv_textures[0])
    t=me.uv_textures.new('bake'); me.uv_textures.active=t; L=me.uv_layers['bake'].data; nv=len(me.vertices); co=np.array([v.co[:] for v in me.vertices]); nr=np.array([v.normal[:] for v in me.vertices]); E=np.array([e.vertices[:] for e in me.edges])
    for _ in range(rounds):
        a=nr.copy(); np.add.at(a,E[:,0],nr[E[:,1]]); np.add.at(a,E[:,1],nr[E[:,0]]); nr=a/np.maximum(1e-9,np.linalg.norm(a,axis=1))[:,None]
    F=[p.vertices[:] for p in me.polygons]; loops=[list(p.loop_indices) for p in me.polygons]; fn=np.array([nr[list(f)].sum(0) for f in F]); ax=np.argmax(np.concatenate([fn,-fn],1),1)
    by={}
    for k,f in enumerate(F):
        for a,b in zip(f,f[1:]+f[:1]): by.setdefault((min(a,b),max(a,b)),[]).append(k)
    near=[[] for _ in F]
    for l in by.values():
        if len(l)==2: near[l[0]].append(l[1]); near[l[1]].append(l[0])
    def charts():
        c=[-1]*len(F); out=[]
        for k in range(len(F)):
            if c[k]>=0: continue
            c[k]=len(out); st=[k]; g=[k]
            while st:
                q=st.pop()
                for w in near[q]:
                    if c[w]<0 and ax[w]==ax[k]: c[w]=c[k]; st.append(w); g.append(w)
            out.append(g)
        return c,out
    for _ in range(6):
        c,out=charts(); moved=0
        for g in out:
            if len(g)<small:
                votes={}
                for q in g:
                    for w in near[q]:
                        if ax[w]!=ax[q]: votes[ax[w]]=votes.get(ax[w],0)+1
                if votes: best=max(votes,key=votes.get); moved+=1
                else: continue
                for q in g: ax[q]=best
        if not moved: break
    c,out=charts(); rect=[]
    for g in out:
        a=ax[g[0]]; d=a%3; u,v=((1,2),(0,2),(0,1))[d]; vs=sorted(set(x for q in g for x in F[q])); P=co[vs][:,[u,v]].copy(); w=weights(co[vs].mean(0)) if weights else 1.
        if (P.max(0)-P.min(0))[0]>(P.max(0)-P.min(0))[1]*1.0: P=P[:,::-1].copy()
        lo=P.min(0); P=(P-lo)*w; rect.append((P.max(0),dict(zip(vs,P)),g))
    rect.sort(key=lambda r:-r[0][1]); 
    def pack(k):
        x=y=pad; h=0; at=[]
        for r in rect:
            w,hh=r[0]*k
            if x+w+pad>size: x=pad; y+=h+pad; h=0
            if x+w+pad>size or y+hh+pad>size: return None
            at.append((x,y)); x+=w+pad; h=max(h,hh)
        return at
    lo,hi=1.,1e5
    for _ in range(40):
        m=(lo*hi)**.5
        if pack(m): lo=m
        else: hi=m
    at=pack(lo)
    for (sz,P,g),(x,y) in zip(rect,at):
        for q in g:
            for l,vx in zip(loops[q],F[q]): L[l].uv=((P[vx][0]*lo+x)/size,(P[vx][1]*lo+y)/size)
    print("UNWRAPPED",o.name,len(F),"charts",len(out),"texels a metre",int(lo)); sys.stdout.flush()
def target(mats,img):
    for m in mats:
        n=m.node_tree.nodes; t=n.get('BAKE') or n.new('ShaderNodeTexImage'); t.name='BAKE'; t.image=img; 
        for q in n: q.select=False
        t.select=True; n.active=t
def plain(name):
    m=bpy.data.materials.new(name); m.use_nodes=True; return m
def save(o,img,name):
    img.filepath_raw=OUT+name+".png"; img.file_format='PNG'; img.save(); only([o]); bpy.ops.export_scene.obj(filepath=OUT+name+".obj",use_selection=True,use_materials=False,use_normals=False,use_uvs=True,use_triangles=True,axis_forward='-Z',axis_up='Y',use_mesh_modifiers=False); print("BAKED",name,len(o.data.polygons))
GLOWS=[m for m in bpy.data.materials if m.use_nodes and any(n.type=='EMISSION' for n in m.node_tree.nodes)]
def only_gold(on):
    "on: the light of the ticket alone; else everything but it"
    for q in sc.objects:
        if q.type=='LAMP': q.hide_render=(q.name.startswith('gold')!=on)
    wd.node_tree.nodes['Background'].inputs[1].default_value=0. if on else 1.
    for m in GLOWS:
        if on and not m.name.startswith('tk'):
            for n in m.node_tree.nodes:
                if n.type=='EMISSION': n.inputs[1].default_value=0
    for q in sc.objects:
        if q.name.startswith('ticket'): q.hide_render=not on
def bake_from(hi,low,name,size,extrude=.012,kind='COMBINED'):
    "the light of the fine figure onto the light one; the light one itself throws no light and no shade"
    img=bpy.data.images.new(name,size,size); m=plain('t_'+name); low.data.materials.clear(); low.data.materials.append(m); target([m],img)
    for p in low.data.polygons: p.use_smooth=True; p.material_index=0
    c=low.cycles_visibility; c.camera=c.diffuse=c.glossy=c.transmission=c.scatter=c.shadow=False
    only_gold(False); only(hi+[low]); bpy.ops.object.bake(type=kind,use_selected_to_active=True,cage_extrusion=extrude,margin=6,use_clear=True); save(low,img,name); colour(hi,low,m,name,size,extrude)
    only_gold(True); g=bpy.data.images.new(name+'_g',size,size); target([m],g); only(hi+[low]); bpy.ops.object.bake(type=kind,use_selected_to_active=True,cage_extrusion=extrude,margin=6,use_clear=True); g.filepath_raw=OUT+name+'_g.png'; g.file_format='PNG'; g.save(); print('GOLD',name)
def colour(hi,low,m,name,size,extrude):
    "the bare colour, to take the grain out of the light alone"
    k=sc.cycles.aa_samples; sc.cycles.aa_samples=2; img=bpy.data.images.new(name+'_c',size,size); target([m],img); only(hi+[low]); bpy.ops.object.bake(type='DIFFUSE_COLOR',use_selected_to_active=True,cage_extrusion=extrude,margin=6,use_clear=True); img.filepath_raw=OUT+name+'_c.png'; img.file_format='PNG'; img.save(); sc.cycles.aa_samples=k
def bake_self(o,name,size,kind='COMBINED',src=()):
    img=bpy.data.images.new(name,size,size); target([s.material for s in o.material_slots],img); 
    for s in src: s.hide_render=True
    only([o]); bpy.ops.object.bake(type=kind,margin=6,use_clear=True); save(o,img,name)
named=lambda *k:[o for o in sc.objects if o.type=='MESH' and o.name.split('.')[0].split('_')[0] in k]
HEADP=('skin','brow','hat','pom'); 
if stage in('head','body'):
    from mathutils import Vector as V
    eyes=[o for o in sc.objects if o.type=='MESH' and o.data.materials and o.data.materials[0].name.startswith('eye')]
    if stage=='head':
        hi=named(*HEADP); hair=named('hair')[0]
        lows=[]
        for o in hi: n=applied(o); thin(n,{'skin':16000,'brow':1400,'hat':5200,'pom':2600}[o.name.split('_')[0].split('.')[0]]); lows.append(n)
        # the fringe goes with the head, the braids stay on the coat
        n=applied(hair); import bmesh; b=bmesh.new(); b.from_mesh(n.data); bmesh.ops.delete(b,geom=[v for v in b.verts if v.co.z<1.005 or abs(v.co.x)>.158],context=1); b.to_mesh(n.data); b.free(); thin(n,5200); lows.append(n)
        for e in eyes: n=applied(e); thin(n,2600); lows.append(n)
        low=join(lows,'head'); unwrap(low,lambda c:1.7 if c[1]<-.03 and c[2]<1.17 else 1.); bake_from(hi+[hair]+eyes,low,'head',1024,.010)
    else:
        hi=named('coat','fur','button','scarf','mitt','legs','boot','sole','bow'); hair=named('hair')[0]; lows=[]
        for o in hi: n=applied(o); thin(n,{'coat':8500,'fur':4200,'button':700,'scarf':3000,'mitt':1900,'legs':700,'boot':2200,'sole':400,'bow':900}[o.name.split('_')[0].split('.')[0]]); lows.append(n)
        n=applied(hair); import bmesh; b=bmesh.new(); b.from_mesh(n.data); bmesh.ops.delete(b,geom=[v for v in b.verts if v.co.z>1.03],context=1); b.to_mesh(n.data); b.free(); thin(n,5200); lows.append(n)
        low=join(lows,'body'); unwrap(low); bake_from(hi+[hair],low,'body',1024,.010)
if stage=='sheet':
    o=named('sheet')[0]; W,H=27,17
    for side in('in','out'):
        if side=='out':
            # a ray does not see a page from behind: the outside is a leaf of its own, turned over
            import bmesh; k=applied(o); b=bmesh.new(); b.from_mesh(k.data); bmesh.ops.reverse_faces(b,faces=b.faces[:]); b.normal_update(); b.to_mesh(k.data); b.free(); k.data.calc_normals(); o.hide_render=True
            for q in k.data.uv_layers[0].data: u,v=q.uv; q.uv=(1-u,v)
            k.data.materials.clear(); k.data.materials.append(pic('of','front.png',tr=.22)); k.data.materials.append(pic('ob','inner2.png',tr=.22)); half=[p.material_index for p in o.data.polygons]
            for p,i in zip(k.data.polygons,half): p.material_index=i
            o=k; n=applied(o); W,H=27,17
        else: n=applied(o)
        if False and side=='out':
            import bmesh; b=bmesh.new(); b.from_mesh(n.data); bmesh.ops.reverse_faces(b,faces=b.faces[:]); b.normal_update(); b.to_mesh(n.data); b.free(); n.data.calc_normals()
        while n.data.uv_textures: n.data.uv_textures.remove(n.data.uv_textures[0])
        n.data.uv_textures.new('flat'); L=n.data.uv_layers[0].data
        for l,x in zip(n.data.loops,L): v=l.vertex_index; u=(v%W)/26.; x.uv=(u if side=='in' else 1-u,(v//W)/16.)
        bake_from([o],n,'sheet_'+side,1024,.002); sc.objects.unlink(n)
def light(l,name,size,colour=True):
    "things that light themselves: one mesh, its own materials"
    only_gold(False); low=join([applied(o) for o in l],name)
    for o in l: o.hide_render=True
    unwrap(low,size=float(size),pad=4,keep=True,rounds=0,small=0); mats=[x.material for x in low.material_slots]
    for kind,end in(('COMBINED',''),('DIFFUSE_COLOR','_c')):
        img=bpy.data.images.new(name+end,size,size); target(mats,img); k=sc.cycles.aa_samples
        if end: sc.cycles.aa_samples=2
        only([low]); bpy.ops.object.bake(type=kind,margin=4,use_clear=True); sc.cycles.aa_samples=k
        if end: img.filepath_raw=OUT+name+end+'.png'; img.file_format='PNG'; img.save()
        else: save(low,img,name)
    return low
SHINE=lambda o:o.data.materials[0] in GLOWS or o.data.materials[0].name.startswith('glass')
FLAT=lambda o:o.data.materials[0].name[:2] in('pf','pi','pb','sg')
if stage=='kiosk': light([o for o in KIOSK if o.type=='MESH' and not SHINE(o) and not FLAT(o)],'kiosk',2048)
if stage=='props':
    light([o for o in HARB+POSTS if o.type=='MESH' and not SHINE(o) and o.name.split('.')[0]=='lathe'],'props',512)
if stage=='papers':
    # pages keep their print sharp in one common picture; here only the light that falls on them
    ROOM={'pf':(0,.5,.34,.5),'pi2':(.68,.5,.32,.5),'pi':(.34,.5,.34,.5),'pb':(.68,.5,.32,.5),'sg':(0,.36,1.,.13)}; l=[]
    for o in [o for o in KIOSK if o.type=='MESH' and FLAT(o)]:
        n=applied(o); nm=o.data.materials[0].name.split('.')[0]; x,y,w,h=ROOM[nm]
        for q in n.data.uv_layers[0].data: u,v=q.uv; q.uv=(x+(.004+.992*u)*w,y+(.004+.992*v)*h)
        n.data.uv_textures[0].name='page'; l.append(n); o.hide_render=True
    only_gold(False); low=join(l,'papers'); import numpy as np; page=[tuple(q.uv) for q in low.data.uv_layers[0].data]; faces=[(p.loop_start,p.loop_total) for p in low.data.polygons]
    unwrap(low,pad=3,size=1024.,keep=True); mats=[x.material for x in low.material_slots]
    for kind,end in(('COMBINED',''),('DIFFUSE_COLOR','_c')):
        img=bpy.data.images.new('papers'+end,1024,1024); target(mats,img); k=sc.cycles.aa_samples
        if end: sc.cycles.aa_samples=2
        only([low]); bpy.ops.object.bake(type=kind,margin=3,use_clear=True); sc.cycles.aa_samples=k
        if end: img.filepath_raw=OUT+'papers'+end+'.png'; img.file_format='PNG'; img.save()
        else: save(low,img,'papers')
    low.data.uv_textures.active=low.data.uv_textures['page']
    only([low]); bpy.ops.export_scene.obj(filepath=OUT+'papers_page.obj',use_selection=True,use_materials=False,use_normals=False,use_triangles=True,axis_forward='-Z',axis_up='Y')
if stage=='ground':
    for o in PAVED: o.hide_render=True
    v=[(-7,-5.5,0),(7,-5.5,0),(7,4.4,0),(-7,4.4,0)]; m=bpy.data.materials.new('white'); m.use_nodes=True; n=m.node_tree.nodes; n.clear(); o=n.new('ShaderNodeOutputMaterial'); d=n.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value=(.5,.5,.5,1); m.node_tree.links.new(d.outputs[0],o.inputs[0]); g=add('ground',v,[(0,1,2,3)],m,uv=[(0,0),(1,0),(1,1),(0,1)])
    for name,on in(('ground',False),('ground_g',True)):
        only_gold(on); img=bpy.data.images.new(name,1024,724); target([m],img); only([g]); bpy.ops.object.bake(type='COMBINED',margin=0,use_clear=True); img.filepath_raw=OUT+name+'.png'; img.file_format='PNG'; img.save(); print('BAKED',name)
if stage=='shine':
    l=[o for o in KIOSK+HARB+POSTS if o.type=='MESH' and o.data.materials[0] in GLOWS and not FLAT(o)]; import json
    json.dump([dict(m=o.data.materials[0].name,at=list(o.matrix_world.translation)) for o in l],open(OUT+'shine.json','w')); low=join([applied(o) for o in l if 'win' not in o.data.materials[0].name and o in KIOSK+POSTS],'shine'); only([low]); bpy.ops.export_scene.obj(filepath=OUT+'shine.obj',use_selection=True,use_materials=False,use_normals=False,use_uvs=False,use_triangles=True,axis_forward='-Z',axis_up='Y'); print('BAKED shine')
if stage=='tile':
    # two metres of paving that join with themselves on every side: colour, and which way each stone looks
    for o in list(sc.objects):
        if o.type in('MESH','LAMP'): sc.objects.unlink(o)
    from mathutils import noise as N
    random.seed(9); rows=[]
    for j in range(16):
        w=[]; 
        while sum(w)<2-.09: w.append(.125+R()*.07)
        k=2./sum(w); rows.append((R()*.2,[(q*k,R(),R(),R()) for q in w]))
    v=[];f=[];cols=[]
    for ty in(-1,0,1):
        for tx in(-1,0,1):
            for j,(x0,w) in enumerate(rows):
                x=x0+tx*2; y=j*.125+ty*2
                for q,a1,a2,a3 in w:
                    b=len(v); h=.125; cz=a1*.012; tl=(a2-.5)*.10; ring=[(0,.0),(.5,-.003),(.80,-.013),(.95,-.030),(1.,-.06)]
                    for t,dz in ring:
                        for k in range(16):
                            a=2*pi*(k+.5)/16; ca,sa=math.cos(a),math.sin(a); e=(1/max(abs(ca),abs(sa)))**.74*(1+.05*math.sin(k*1.7+a3*9)); v.append((x+q/2+ca*e*t*(q/2-.007),y+h/2+sa*e*t*(h/2-.007),cz+dz+ca*t*tl))
                    for i in range(4):
                        for k in range(16): f.append((b+i*16+k,b+i*16+(k+1)%16,b+(i+1)*16+(k+1)%16,b+(i+1)*16+k)[::-1])
                    x+=q
    st=add('tile',v,f,STONE,True); n=241; vs=[];fs=[]
    def per(x,y,s,z): # noise that repeats every two metres
        a,b=x*pi,y*pi; return N.noise(Vector((math.cos(a)*s,math.sin(a)*s,z+math.cos(b)*s)))*.6+N.noise(Vector((math.sin(b)*s,z*3.1+math.cos(a)*s,math.sin(a)*s+math.cos(b)*s)))*.6
    for j in range(n):
        for i in range(n): x=-.5+3.*i/(n-1); y=-.5+3.*j/(n-1); vs.append((x,y,-.028+.016*per(x,y,1.0,2)+.010*per(x,y,3.2,7)))
    for j in range(n-1):
        for i in range(n-1): fs.append((j*n+i,j*n+i+1,(j+1)*n+i+1,(j+1)*n+i))
    sn=add('tsnow',vs,fs,SNOW,True)
    c=bpy.data.cameras.new('o'); c.type='ORTHO'; c.ortho_scale=2.; co=bpy.data.objects.new('o',c); co.location=(1,1,3); sc.objects.link(co); sc.camera=co; sc.render.resolution_x=sc.render.resolution_y=1024; sc.render.resolution_percentage=100; sc.use_nodes=False; sc.view_settings.exposure=0; sc.cycles.progressive='PATH'; sc.cycles.samples=spp; sc.render.image_settings.file_format='PNG'; sc.render.tile_x=sc.render.tile_y=128
    # an even sky: the colour with the dark of the gaps
    wd.node_tree.links.clear(); bg=wd.node_tree.nodes['Background']; bg.inputs[0].default_value=(1,1,1,1); bg.inputs[1].default_value=1.; wd.node_tree.links.new(bg.outputs[0],[n for n in wd.node_tree.nodes if n.type=='OUTPUT_WORLD'][0].inputs[0]); sc.render.filepath=OUT+'tile.png'; bpy.ops.render.render(write_still=True)
    m=bpy.data.materials.new('nrm'); m.use_nodes=True; q=m.node_tree.nodes; l=m.node_tree.links; q.clear(); o=q.new('ShaderNodeOutputMaterial'); e=q.new('ShaderNodeEmission'); g=q.new('ShaderNodeNewGeometry'); a=q.new('ShaderNodeVectorMath'); a.operation='ADD'; a.inputs[1].default_value=(1,1,1); z=q.new('ShaderNodeMixRGB'); z.blend_type='MULTIPLY'; z.inputs[0].default_value=1; z.inputs[2].default_value=(.5,.5,.5,1); t=q.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=36; t.inputs['Detail'].default_value=4; tc=q.new('ShaderNodeTexCoord'); l.new(tc.outputs['Object'],t.inputs[0]); b=q.new('ShaderNodeBump'); b.inputs['Strength'].default_value=.8; b.inputs['Distance'].default_value=.003; l.new(t.outputs['Fac'],b.inputs['Height']); l.new(b.outputs[0],a.inputs[0]); l.new(a.outputs[0],z.inputs[1]); l.new(z.outputs[0],e.inputs[0]); l.new(e.outputs[0],o.inputs[0])
    for o in(st,sn): o.data.materials[0]=m
    sc.view_settings.view_transform='Raw'; bg.inputs[1].default_value=0; sc.cycles.samples=16; sc.render.filepath=OUT+'tile_n.png'; bpy.ops.render.render(write_still=True); print('BAKED tile')
if stage=='far':
    # what stands on the water and beyond it: plain shapes with their colour, the night and the haze are put on in the game
    import json; out=[]
    def colour_of(m):
        for n in m.node_tree.nodes:
            if n.type=='EMISSION': return list(n.inputs[0].default_value)[:3],1
        for n in m.node_tree.nodes:
            if n.type=='BSDF_DIFFUSE': return list(n.inputs[0].default_value)[:3],0
        return [.1,.1,.1],0
    for o in HARB:
        if o.type!='MESH' or o.name.startswith(('water','lathe')) and o.matrix_world.translation.y<6 or o.location.y>50: continue
        if abs(o.location.y+.0-4.45)<.1: continue
        me=o.to_mesh(sc,False,'RENDER'); me.transform(o.matrix_world); me.calc_tessface(); c,e=colour_of(o.data.materials[0]); f=[]
        for t in me.tessfaces: q=t.vertices[:]; f.append([q[0],q[1],q[2]]); (f.append([q[0],q[2],q[3]]) if len(q)>3 else None)
        out.append(dict(g=o.name.split('.')[0],v=[[round(k,3) for k in (v.co.x,v.co.z,-v.co.y)] for v in me.vertices],f=f,c=c,e=e))
    json.dump(out,open(OUT+'far.json','w')); print('BAKED far',len(out))
