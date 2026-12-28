import bpy,sys,math,random
src=open("D:/claude-temp/tale/look.py").read().split("if __name__")[0]; exec(compile(src,"look.py","exec"))
random.seed(4); R=random.random; pi=math.pi
T="D:/claude-temp/tale/"
def add(name,verts,faces,m,smooth=False,uv=None,bev=0,seg=1):
    d=bpy.data.meshes.new(name); d.from_pydata(verts,[],faces); d.update(calc_edges=True)
    if uv:
        t=d.uv_textures.new('uv'); u=d.uv_layers[0].data
        for i,l in enumerate(d.loops): u[i].uv=uv[l.vertex_index] if len(uv)==len(verts) else uv[i]
    o=bpy.data.objects.new(name,d); sc.objects.link(o); d.materials.append(m)
    if smooth:
        for p in d.polygons: p.use_smooth=True
    if bev:
        b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; b.limit_method='ANGLE'
    return o
def box(c,s,m,rz=0,bev=.006,rx=0,ry=0):
    x,y,z=[q/2 for q in s]; v=[(a*x,b*y,g*z) for g in(-1,1) for a,b in((-1,-1),(1,-1),(1,1),(-1,1))]; o=add('box',v,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],m,bev=bev); o.location=c; o.rotation_euler=(rx,ry,rz); return o
def lathe(c,prof,m,n=28,smooth=True,fl=None,sy=1):
    v=[];f=[]
    for i,(r,z) in enumerate(prof):
        for k in range(n):
            a=2*pi*k/n; q=r*(1+(fl(a,z) if fl else 0)); v.append((q*math.cos(a),q*math.sin(a)*sy,z))
    for i in range(len(prof)-1):
        for k in range(n): f.append((i*n+k,i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k))
    o=add('lathe',v,f,m,smooth); o.location=c
    if smooth: e=o.modifiers.new('e','EDGE_SPLIT'); e.split_angle=math.radians(38)
    return o
def pic(name,file,emit=0,tr=0,gloss=0,tint=None):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; n.clear(); o=n.new('ShaderNodeOutputMaterial'); i=n.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(T+file); d=n.new('ShaderNodeBsdfDiffuse'); c=i.outputs[0]
    if tint: k=n.new('ShaderNodeMixRGB'); k.blend_type='MULTIPLY'; k.inputs[0].default_value=1; k.inputs[2].default_value=tuple(tint)+(1,); l.new(c,k.inputs[1]); c=k.outputs[0]
    l.new(c,d.inputs[0]); last=d
    if tr: t=n.new('ShaderNodeBsdfTranslucent'); l.new(c,t.inputs[0]); x=n.new('ShaderNodeMixShader'); x.inputs[0].default_value=tr; l.new(last.outputs[0],x.inputs[1]); l.new(t.outputs[0],x.inputs[2]); last=x
    if gloss: g=n.new('ShaderNodeBsdfGlossy'); g.inputs[1].default_value=.18; l.new(c,g.inputs[0]); x=n.new('ShaderNodeMixShader'); x.inputs[0].default_value=gloss; l.new(last.outputs[0],x.inputs[1]); l.new(g.outputs[0],x.inputs[2]); last=x
    if emit: e=n.new('ShaderNodeEmission'); l.new(c,e.inputs[0]); e.inputs[1].default_value=emit; x=n.new('ShaderNodeAddShader'); l.new(last.outputs[0],x.inputs[0]); l.new(e.outputs[0],x.inputs[1]); last=x
    l.new(last.outputs[0],o.inputs[0]); return m
# one leaf of the newspaper: a page on each side
def leaf(a,b):
    m=bpy.data.materials.new('leaf'); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; n.clear(); o=n.new('ShaderNodeOutputMaterial'); i=n.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(T+a); k=n.new('ShaderNodeTexImage'); k.image=bpy.data.images.load(T+b); t=n.new('ShaderNodeTexCoord'); mp=n.new('ShaderNodeMapping'); mp.scale=(-1,1,1); mp.translation=(1,0,0); l.new(t.outputs['UV'],mp.inputs[0]); l.new(mp.outputs[0],k.inputs[0]); g=n.new('ShaderNodeNewGeometry'); x=n.new('ShaderNodeMixRGB'); l.new(g.outputs['Backfacing'],x.inputs[0]); l.new(i.outputs[0],x.inputs[1]); l.new(k.outputs[0],x.inputs[2]); d=n.new('ShaderNodeBsdfDiffuse'); r=n.new('ShaderNodeBsdfTranslucent'); l.new(x.outputs[0],d.inputs[0]); l.new(x.outputs[0],r.inputs[0]); s=n.new('ShaderNodeMixShader'); s.inputs[0].default_value=.22; l.new(d.outputs[0],s.inputs[1]); l.new(r.outputs[0],s.inputs[2]); l.new(s.outputs[0],o.inputs[0]); return m
def glow(name,col,e):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; n.clear(); o=n.new('ShaderNodeOutputMaterial'); q=n.new('ShaderNodeEmission'); q.inputs[0].default_value=tuple(col)+(1,); q.inputs[1].default_value=e; l.new(q.outputs[0],o.inputs[0]); return m
def glass():
    m=bpy.data.materials.new('glass'); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; n.clear(); o=n.new('ShaderNodeOutputMaterial'); t=n.new('ShaderNodeBsdfTransparent'); t.inputs[0].default_value=(.97,.95,.9,1); g=n.new('ShaderNodeBsdfGlossy'); g.inputs[1].default_value=.02; f=n.new('ShaderNodeFresnel'); x=n.new('ShaderNodeMixShader'); l.new(f.outputs[0],x.inputs[0]); l.new(t.outputs[0],x.inputs[1]); l.new(g.outputs[0],x.inputs[2]); l.new(x.outputs[0],o.inputs[0]); return m
GREEN=mat('green',(.020,.085,.070),.35,bump=.35,scale=60,gloss=.5); WOOD=mat('wood',(.17,.075,.03),.4,bump=.5,scale=40,gloss=.45); BRASS=mat('brass',(.62,.40,.12),.25,gloss=2.2); IRON=mat('iron',(.022,.026,.032),.4,bump=.3,scale=80,gloss=.6); COPPER=mat('copper',(.13,.30,.26),.45,bump=.5,scale=30,gloss=.5); SNOW=mat('snow',(.80,.84,.92),.7,bump=.6,scale=70,gloss=.12); CREAM=mat('cream',(.62,.52,.36),.6); GLASS=glass(); LAMP=glow('lamp',(1,.62,.26),26); BULB=glow('bulb',(1,.60,.24),38); STONE=mat('stone',(.085,.092,.108),.34,bump=.9,scale=36,gloss=.55); DARK=mat('dark',(.02,.025,.035),.8)
# ── the paving: rounded stones in arcs, snow between them and drifts by the walls ──
def paving():
    v=[];f=[];sv=[]
    y=-4.6
    while y<4.2:
        x=-5.6+R()*.1
        while x<6:
            w=.13+R()*.07; h=.125; cz=-.012+R()*.012; tilt=(R()-.5)*.05; b=len(v); r=[(0,.0),(.55,-.004),(.86,-.016),(1,-.045)]
            for t,dz in r:
                for k in range(8):
                    a=2*pi*(k+.5)/8; ca,sa=math.cos(a),math.sin(a); m=max(abs(ca),abs(sa)); q=(1/m)**.72
                    v.append((x+w/2+ca*q*t*(w/2-.006),y+h/2+sa*q*t*(h/2-.006),cz+dz+ca*t*tilt))
            for i in range(3):
                for k in range(8): f.append((b+i*8+k,b+i*8+(k+1)%8,b+(i+1)*8+(k+1)%8,b+(i+1)*8+k)[::-1])
            x+=w
        y+=.125
    add('stones',v,f,STONE,True)
    n=130; vs=[];fs=[]
    from mathutils import noise as N
    for j in range(n):
        for i in range(n):
            X=-6+12*i/(n-1); Y=-4.8+9.4*j/(n-1); d=N.noise(Vector((X*.55,Y*.55,3)))*.5+N.noise(Vector((X*2.3,Y*2.3,1)))*.25; walk=math.exp(-((X*.9+.1)**2+(Y+.8)**2*.35)/1.3); kd=math.hypot(X-KX,Y-KY); near=math.exp(-((kd-1.12)/.22)**2)*.06; z=-.030+.040*d+near-.030*walk+.035*max(0,abs(X-.4)-2.2)*.5
            vs.append((X,Y,z))
    for j in range(n-1):
        for i in range(n-1): fs.append((j*n+i,j*n+i+1,(j+1)*n+i+1,(j+1)*n+i))
    o=add('snowfield',vs,fs,SNOW,True); s=o.modifiers.new('s','SUBSURF'); s.levels=s.render_levels=1
# ── the newspaper stand: six sides, windows lit from inside, a copper roof with snow ──
KX,KY=1.35,1.05; TURN=math.radians(-14)
def kiosk():
    rad=.98; H=2.25; pts=[(rad*math.cos(TURN+pi/6+pi/3*k),rad*math.sin(TURN+pi/6+pi/3*k)) for k in range(6)]
    def side(k,u,out,z): 
        (x0,y0),(x1,y1)=pts[k],pts[(k+1)%6]; mx,my=(x0+x1)/2,(y0+y1)/2; L=math.hypot(mx,my); return (KX+x0+(x1-x0)*u+mx/L*out,KY+y0+(y1-y0)*u+my/L*out,z)
    ang=[math.atan2(pts[(k+1)%6][1]-pts[k][1],pts[(k+1)%6][0]-pts[k][0]) for k in range(6)]; W=rad
    lathe((KX,KY,0),[(1.10,0),(1.10,.10),(1.05,.12),(1.05,.15)],IRON,6,False).rotation_euler=(0,0,TURN+pi/6)
    for k in range(6):
        a=ang[k]; box(side(k,0,0,H/2+.1),(.085,.085,H),GREEN,a+pi/6,.012); lathe(side(k,0,.02,H+.14),[(.0,.09),(.035,.07),(.045,.035),(.03,0)],BRASS,16)
        box(side(k,.5,0,.52),(W-.06,.05,.78),GREEN,a,.004)
        for u in(.29,.71): box(side(k,u,.03,.52),(W*.34,.03,.56),GREEN,a,.018); box(side(k,u,.048,.52),(W*.24,.012,.44),GREEN,a,.008)
        for z,h,d in((.93,.06,.09),(2.02,.05,.07),(2.30,.16,.10)): box(side(k,.5,.01,z),(W,d,h),GREEN if z>2.2 else WOOD,a,.01)
        for i in range(1,3): box(side(k,i/3,0,1.48),(.024,.03,1.05),GREEN,a,.004)
        box(side(k,.5,0,1.74),(W,.026,.022),GREEN,a,.004); 
        g=box(side(k,.5,-.006,1.48),(W-.05,.004,1.06),GLASS,a,0)
        # glimpses of what is sold inside
        for z in(1.06,1.36,1.63):
            box(side(k,.5,-.20,z-.012),(W*.72,.16,.016),WOOD,a,.003); u=.18
            while u<.8:
                w=.05+R()*.06; h=.13+R()*.09; c=random.choice([(.55,.10,.07),(.08,.22,.34),(.62,.46,.16),(.70,.64,.50),(.10,.28,.18),(.42,.20,.36),(.75,.70,.6)]); box(side(k,u+w/2,-.18+R()*.03,z+h/2),(w*W*.9,.02+R()*.03,h),COL[c] if c in COL else COL.setdefault(c,mat('c',c,.5,gloss=.2)),a+(R()-.5)*.12,.002,rx=(R()-.5)*.1); u+=w+.008+R()*.02
    # the open side towards the girl: a counter with papers, an awning
    front=min(range(6),key=lambda k:(side(k,.5,0,0)[0]+.35)**2+(side(k,.5,0,0)[1]+.6)**2); a=ang[front]
    box(side(front,.5,.17,.965),(W*1.06,.42,.045),WOOD,a,.012)
    for i,(u,n) in enumerate(((.2,7),(.5,10),(.8,5))):
        for j in range(n): paper(side(front,u+(R()-.5)*.02,.19+(R()-.5)*.02,.992+j*.0055),.21,.27,'front',a+(R()-.5)*.12)
    for k in(front,(front+1)%6,(front-1)%6):
        n=14; vs=[];fs=[];uv=[]
        for i in range(n*4+1):
            u=i/(n*4); s=abs(math.sin(u*n*pi)); sag=.012*math.sin(u*pi*n)
            for r,(o,z) in enumerate(((.0,2.24),(.24,2.13),(.46,1.985),(.475,1.90-.05*s))): e=1+.0*o; q=side(k,.5+(u-.5)*(1+o*1.12),o,z+(sag if r in(1,2) else 0)); vs.append(q); uv.append((u*n/2,r/3))
        for i in range(n*4):
            for r in range(3): b=i*4+r; fs.append((b,b+1,b+5,b+4))
        add('awning',vs,fs,STRIPE,True,uv)
    # papers on a string, clipped, a little curled by the wind
    for k in range(6):
        if k==front: continue
        for i in range(3):
            hang(side(k,(i+.5)/3,.055,1.83),ang[k],random.choice(['front','inner','inner2']),.25,.36,i*1.7+k)
        box(side(k,.5,.05,1.845),(W*.96,.006,.006),BRASS,ang[k],0)
    lathe((KX,KY,2.38),[(1.34,-.03),(1.36,.0),(1.33,.03),(1.12,.12),(.80,.27),(.52,.47),(.36,.70),(.27,.92),(.25,.98)],COPPER,48,True,lambda t,z:.012*abs(math.sin(t*12))**8*(1 if z<.9 else 0))
    # the ceiling: boards under the roof from wall to eave, and a skirt that closes the gap to the beams
    lathe((KX,KY,2.345),[(0,.0),(.98,.0),(1.33,.012)][::-1],CREAM,48,False); lathe((KX,KY,2.30),[(1.02,.0),(1.02,.10)],GREEN,6,False).rotation_euler=(0,0,TURN+pi/6); lathe((KX,KY,2.33),[(1.33,.0),(1.355,.035),(1.35,.075)],GREEN,48)
    lathe((KX,KY,3.36),[(.27,0),(.29,.03),(.24,.05)],BRASS,24); lathe((KX,KY,3.41),[(.19,0),(.21,.17),(.19,.32)],LAMP2,24); lathe((KX,KY,3.73),[(.27,0),(.24,.05),(.13,.15),(.05,.21),(.03,.27),(.05,.31),(.0,.36)],COPPER,24)
    for t in range(6): aa=t*pi/3; box((KX+.215*math.cos(aa),KY+.215*math.sin(aa),3.57),(.016,.016,.33),BRASS,aa,0)
    from mathutils import noise as N
    lathe((KX,KY,2.40),[(1.38,-.02),(1.385,.03),(1.33,.085),(1.12,.185),(.80,.345),(.55,.54),(.40,.72),(.33,.80),(.30,.78)],SNOW,56,True,lambda t,z:.045*N.noise(Vector((math.cos(t)*3,math.sin(t)*3,z*4)))+(.02*N.noise(Vector((math.cos(t)*11,math.sin(t)*11,z*9)))))
    lathe((KX,KY,3.745),[(.275,0),(.27,.04),(.19,.13),(.09,.20)],SNOW,32,True)
    lathe((KX,KY,0),[(1.62,-.03),(1.56,.004),(1.38,.03),(1.24,.075),(1.13,.13),(1.02,.17)],SNOW,56,True,lambda t,z:.10*N.noise(Vector((math.cos(t)*2.2,math.sin(t)*2.2,z*3)))+.02*N.noise(Vector((math.cos(t)*9,math.sin(t)*9,z*9))))
    # icicles
    for i in range(70):
        t=R()*2*pi; h=.04+.13*R()**2; lathe((KX+1.35*math.cos(t),KY+1.35*math.sin(t),2.40-h),[(.0,0),(.004,h*.4),(.009,h)],ICE,6)
    # the sign over the counter
    c=side(front,.5,.36,2.62); o=add('sign',[(-.62,0,-.085),(.62,0,-.085),(.62,0,.085),(-.62,0,.085)],[(0,1,2,3)],SIGN,uv=[(0,0),(1,0),(1,1),(0,1)]); s=side(front,.5,.385,2.62); o.location=s; o.rotation_euler=(0,0,a); box(side(front,.5,.36,2.62),(1.30,.035,.22),WOOD,a,.012)
    if (Vector(side(front,.5,1,0))-Vector(side(front,.5,0,0))).dot(o.matrix_basis.to_3x3()*Vector((0,-1,0)))<0: o.rotation_euler=(0,0,a+pi)
    d=bpy.data.lamps.new('in','POINT'); d.shadow_soft_size=.12; d.use_nodes=True; d.node_tree.nodes['Emission'].inputs[0].default_value=(1,.58,.25,1); d.node_tree.nodes['Emission'].inputs[1].default_value=190; q=bpy.data.objects.new('in',d); q.location=(KX,KY,1.86); sc.objects.link(q)
    d=bpy.data.lamps.new('cn','AREA'); d.size=.7; d.use_nodes=True; d.node_tree.nodes['Emission'].inputs[0].default_value=(1,.62,.30,1); d.node_tree.nodes['Emission'].inputs[1].default_value=34; q=bpy.data.objects.new('cn',d); q.location=side(front,.5,.24,1.96); q.rotation_euler=(Vector((0,0,.9))-q.location).to_track_quat('-Z','Y').to_euler(); sc.objects.link(q); q.cycles_visibility.camera=False
    return side,front
def paper(c,w,h,kind,a):
    o=add('paper',[(-w/2,-h/2,0),(w/2,-h/2,0),(w/2,h/2,0),(-w/2,h/2,0)],[(0,1,2,3)],PAPER[kind],uv=[(0,0),(1,0),(1,1),(0,1)]); o.location=c; o.rotation_euler=((R()-.5)*.02,(R()-.5)*.02,a+pi); return o
def hang(c,a,kind,w,h,ph):
    n=10; v=[];f=[];uv=[]
    for j in range(n+1):
        for i in range(n+1):
            u,t=i/n,j/n; y=.022*math.sin(u*4+ph)*t+.05*t*t*math.sin(ph*2.1)*.6; v.append(((u-.5)*w,-y-.004,-t*h)); uv.append((u,1-t))
    for j in range(n):
        for i in range(n): b=j*(n+1)+i; f.append((b,b+n+1,b+n+2,b+1))
    o=add('hang',v,f,PAPER[kind],True,uv); o.location=c; o.rotation_euler=(0,0,a if True else a+pi)
    nrm=o.rotation_euler.to_matrix()*Vector((0,-1,0)); 
    if nrm.dot(Vector((c[0]-KX,c[1]-KY,0)))<0: o.rotation_euler=(0,0,a+pi)
    for u in(-.36,.36): p=o.rotation_euler.to_matrix()*Vector((u*w,-.008,0)); box((c[0]+p.x,c[1]+p.y,c[2]),(.012,.016,.045),WOOD,a,.002)
# ── the open newspaper in her hands: outside the front page, inside the golden light ──
def reading():
    n=26; m=16; W,Hh=.385,.27; ang=math.radians(33); c=Vector((0,-.312,.842)); up=Vector((0,-math.sin(ang)*-1*-1,math.cos(ang))); up=Vector((0,-.62,.78)).normalized(); right=Vector((1,0,0)); nor=right.cross(up)
    v=[];f=[];uv=[]
    for j in range(m+1):
        for i in range(n+1):
            u,t=i/n,j/m; x=(u-.5)*2; fold=.040*(1-abs(x))**1.6; wave=.010*math.sin(x*5+1)*(t)+.012*math.sin(t*3+x*2)*abs(x); curl=-.03*max(0,t-.72)**1.5*4*(.4+abs(x)); v.append(tuple(c+right*(x*W/2*1.02)+up*((t-.42)*Hh)+nor*(-fold+wave+curl))); uv.append((u,t))
    for j in range(m):
        for i in range(n): b=j*(n+1)+i; f.append((b,b+1,b+n+2,b+n+1))
    o=add('sheet',v,f,leaf('inner2.png','front.png'),True); o.data.materials.append(leaf('inner.png','inner2.png')); o.data.uv_textures.new('uv'); L=o.data.uv_layers[0].data; inside=o.data.polygons[0].normal.dot(nor)<0
    for p in o.data.polygons:
        left=sum(uv[o.data.loops[i].vertex_index][0] for i in p.loop_indices)/len(p.loop_indices)<.5; p.material_index=0 if left else 1
        for i in p.loop_indices: a,b=uv[o.data.loops[i].vertex_index]; L[i].uv=((a*2 if left else a*2-1),b)
    if not inside: print('FLIP'); o.data.flip_normals() if hasattr(o.data,'flip_normals') else None
    # the ticket shines out of the page
    k=c+right*.085+up*.015-nor*.022; o=add('ticket',[tuple(right*x*.052+up*y*.024) for x,y in((-1,-1),(1,-1),(1,1),(-1,1))],[(0,1,2,3)],TICKET,uv=[(0,0),(1,0),(1,1),(0,1)]); o.location=k
    d=bpy.data.lamps.new('gold','AREA'); d.size=.17; d.use_nodes=True; d.node_tree.nodes['Emission'].inputs[0].default_value=(1,.68,.22,1); d.node_tree.nodes['Emission'].inputs[1].default_value=GOLD; q=bpy.data.objects.new('gold',d); q.location=k-nor*.012; q.rotation_euler=(Vector((0,-.02,1.06))-q.location).to_track_quat('-Z','Y').to_euler(); sc.objects.link(q); q.cycles_visibility.camera=False
def post(x,y,h=3.1,e=1):
    lathe((x,y,0),[(.15,0),(.15,.08),(.10,.13),(.085,.42),(.055,.50),(.042,1.2),(.036,h-.35),(.06,h-.30),(.05,h-.24)],IRON,20); lathe((x,y,h-.24),[(.07,0),(.13,.05),(.17,.33),(.155,.35)],LAMP3,8,False); lathe((x,y,h+.11),[(.21,0),(.16,.07),(.05,.16),(.02,.25),(0,.27)],IRON,16); lathe((x,y,h+.135),[(.215,0),(.17,.075),(.06,.16)],SNOW,16)
    d=bpy.data.lamps.new('p','POINT'); d.shadow_soft_size=.12; d.use_nodes=True; d.node_tree.nodes['Emission'].inputs[0].default_value=(1,.60,.27,1); d.node_tree.nodes['Emission'].inputs[1].default_value=95*e; q=bpy.data.objects.new('p',d); q.location=(x,y,h-.05); sc.objects.link(q)
def harbour():
    m=bpy.data.materials.new('water'); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; n.clear(); o=n.new('ShaderNodeOutputMaterial'); g=n.new('ShaderNodeBsdfGlossy'); g.inputs[0].default_value=(.30,.38,.50,1); g.inputs[1].default_value=.08; t=n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=2.2; t.inputs['Detail'].default_value=5; co=n.new('ShaderNodeTexCoord'); mp=n.new('ShaderNodeMapping'); mp.scale=(1,2.6,1); l.new(co.outputs['Object'],mp.inputs[0]); l.new(mp.outputs[0],t.inputs[0]); b=n.new('ShaderNodeBump'); b.inputs['Strength'].default_value=.55; b.inputs['Distance'].default_value=.12; l.new(t.outputs['Fac'],b.inputs['Height']); l.new(b.outputs[0],g.inputs['Normal']); l.new(g.outputs[0],o.inputs[0])
    add('water',[(-90,4.6,-.9),(90,4.6,-.9),(90,140,-.9),(-90,140,-.9)],[(0,1,2,3)],m)
    box((0,4.45,-.45),(16,.5,1.0),STONE,0,.03); 
    for x in(-4.2,-2.1,.0,2.6,4.6): lathe((x,4.35,.05),[(.13,0),(.13,.06),(.085,.10),(.08,.30),(.14,.36),(.15,.42),(.10,.47),(0,.48)],IRON,20); lathe((x,4.35,.515),[(.12,0),(.10,.04),(0,.06)],SNOW,16)
    def ship(x,y,s,rz):
        g=[]; hull=[(-6,0),(-5.6,-1),(5,-1),(6.6,1.1),(5.6,.75),(-5.2,.75),(-6,1)]; 
        def pr(poly,d,mt,z0=0,y0=0): 
            v=[(px*s,(y0-d/2)*s,(pz+z0)*s) for px,pz in poly]+[(px*s,(y0+d/2)*s,(pz+z0)*s) for px,pz in poly]; k=len(poly); f=[tuple(range(k)),tuple(range(2*k-1,k-1,-1))]+[(i,i+k,(i+1)%k+k,(i+1)%k) for i in range(k)]; o=add('ship',v,f,mt); o.location=(x,y,0); o.rotation_euler=(0,0,rz); return o
        pr(hull,2.4,HULL); pr([(-4.6,.75),(-1.4,.75),(-1.5,2.0),(-4.5,2.0)],1.7,CREAM); pr([(-4.1,2.0),(-2.0,2.0),(-2.1,2.9),(-4.0,2.9)],1.4,CREAM); pr([(-3.5,2.9),(-2.8,2.9),(-2.85,4.1),(-3.45,4.1)],.6,RED); pr([(1.5,.75),(1.62,.75),(1.6,5.2),(1.52,5.2)],.12,DARK); pr([(1.6,1.6),(4.6,4.4),(4.6,4.5),(1.6,1.75)],.08,DARK)
        for px in(-4.2,-3.7,-3.2,-2.7,-2.2,-1.8): pr([(px,1.2),(px+.22,1.2),(px+.22,1.5),(px,1.5)],1.74,WIN)
        for px in(-3.8,-3.2,-2.6): pr([(px,2.3),(px+.3,2.3),(px+.3,2.6),(px,2.6)],1.44,WIN)
        pr([(1.5,5.2),(1.62,5.2),(1.62,5.32),(1.5,5.32)],.12,BULB)
    ship(-7.0,13,.72,.12); ship(9.5,21,.95,-.16)
    for x,y,h in((-13,30,9),(15,38,12),(3,46,10)):
        for a in((-.8,-.8),(.8,-.8),(-.8,.8),(.8,.8)): box((x+a[0],y+a[1],h/2),(.18,.18,h),DARK,0,0)
        box((x-2.5,y,h),(9,.35,.4),DARK,0,0); box((x,y,h+1.2),(.2,.2,2.4),DARK,0,0); lathe((x-6.8,y,h+.3),[(.0,0),(.10,.08),(0,.16)],REDL,8); lathe((x,y,h+2.4),[(.0,0),(.10,.08),(0,.16)],REDL,8)
    for i in range(46): x=-34+68*R(); y=55+25*R(); h=2+5*R(); w=2+4*R(); box((x,y,h/2-.6),(w,2,h),DARK,0,0); [box((x+(R()-.5)*w*.8,y-1.02,R()*h*.8),(.22,.03,.3),WIN,0,0) for _ in range(int(1+R()*4))]
def flakes(cam,n=1500):
    v=[];f=[]
    for i in range(n):
        d=.5+R()**.6*9; a=(R()-.5)*1.25; c=Vector((cam[0]+d*math.sin(a+.12),-cam[2]+d*math.cos(a+.12),.0+R()*3.7)); r=.0042+R()*.0045; b=len(v)
        if (c-Vector((0,-.1,1.05))).length<.30: continue
        v+=[(c.x+r,c.y,c.z),(c.x-r,c.y,c.z),(c.x,c.y+r,c.z),(c.x,c.y-r,c.z),(c.x,c.y,c.z+r),(c.x,c.y,c.z-r)]; f+=[(b+p,b+q,b+s) for p,q,s in((0,2,4),(2,1,4),(1,3,4),(3,0,4),(2,0,5),(1,2,5),(3,1,5),(0,3,5))]
    add('flakes',v,f,SNOW,True)
COL={}; GOLD=2.6; DOF=.010
LAMP2=glow('l2',(1,.60,.26),9); LAMP3=glow('l3',(1,.66,.34),11); WIN=glow('win',(1,.58,.22),7); REDL=glow('redl',(1,.05,.02),30); HULL=mat('hull',(.035,.045,.07),.5,gloss=.4); RED=mat('red',(.35,.03,.03),.5); ICE=mat('ice',(.55,.68,.80),.08,gloss=.5)
PAPER=dict(front=pic('pf','front.png',tr=.18),inner=pic('pi','inner.png',tr=.18),inner2=pic('pi2','inner2.png',tr=.18),back=pic('pb','inner2.png',tr=.18)); TICKET=pic('tk','ticket.png',emit=2.2); SIGN=pic('sg','sign.png',emit=.35,gloss=.12)
def stripes():
    m=bpy.data.materials.new('stripe'); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; n.clear(); o=n.new('ShaderNodeOutputMaterial'); w=n.new('ShaderNodeTexWave'); 
    t=n.new('ShaderNodeTexCoord'); s=n.new('ShaderNodeSeparateXYZ') if hasattr(bpy.types,'ShaderNodeSeparateXYZ') else n.new('ShaderNodeSeparateRGB'); l.new(t.outputs['UV'],s.inputs[0]); q=n.new('ShaderNodeMath'); q.operation='MODULO'; q.inputs[1].default_value=1; l.new(s.outputs[0],q.inputs[0]); g=n.new('ShaderNodeMath'); g.operation='GREATER_THAN'; g.inputs[1].default_value=.5; l.new(q.outputs[0],g.inputs[0]); x=n.new('ShaderNodeMixRGB'); x.inputs[1].default_value=(.62,.54,.40,1); x.inputs[2].default_value=(.40,.035,.03,1); l.new(g.outputs[0],x.inputs[0]); d=n.new('ShaderNodeBsdfDiffuse'); r=n.new('ShaderNodeBsdfTranslucent'); l.new(x.outputs[0],d.inputs[0]); l.new(x.outputs[0],r.inputs[0]); k=n.new('ShaderNodeMixShader'); k.inputs[0].default_value=.4; l.new(d.outputs[0],k.inputs[1]); l.new(r.outputs[0],k.inputs[2]); l.new(k.outputs[0],o.inputs[0]); return m
STRIPE=stripes()
def fill():
    # a lamp of the harbour in front of her: the face is seen before the ticket shines
    d=bpy.data.lamps.new('fill','AREA'); d.size=1.1; d.use_nodes=True; d.node_tree.nodes['Emission'].inputs[0].default_value=(1,.80,.62,1); d.node_tree.nodes['Emission'].inputs[1].default_value=30; q=bpy.data.objects.new('fill',d); q.location=(-1.5,-2.7,2.1); q.rotation_euler=(Vector((0,0,.95))-q.location).to_track_quat('-Z','Y').to_euler(); sc.objects.link(q); q.cycles_visibility.camera=False
fill()
def made(f,*a):
    was=set(o.name for o in sc.objects); f(*a); return [o for o in sc.objects if o.name not in was]
def posts(): post(-2.6,3.3,3.2); post(-5.6,1.2,3.2,.8); post(5.2,3.2,3.2,.8)
PAVED=made(paving); KIOSK=made(kiosk); READ=made(reading); HARB=made(harbour); POSTS=made(posts)
if 'FLAKES' not in globals() or FLAKES: flakes(SHOTS[0][0])
# the night: blue from above, a low moon behind
wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; n=wd.node_tree.nodes; l=wd.node_tree.links; bg=n['Background']; g=n.new('ShaderNodeTexCoord'); s=n.new('ShaderNodeSeparateRGB'); l.new(g.outputs['Generated'],s.inputs[0]); r=n.new('ShaderNodeValToRGB'); l.new(s.outputs[2],r.inputs[0]); e=r.color_ramp.elements; e[0].position=0; e[0].color=(.055,.070,.115,1); e[1].position=1; e[1].color=(.004,.008,.024,1); q=e.new(.12); q.color=(.036,.052,.100,1); q=e.new(.40); q.color=(.010,.018,.048,1); l.new(r.outputs[0],bg.inputs[0]); bg.inputs[1].default_value=1.0
d=bpy.data.lamps.new('moon','SUN'); d.shadow_soft_size=.03; d.use_nodes=True; d.node_tree.nodes['Emission'].inputs[0].default_value=(.45,.62,1,1); d.node_tree.nodes['Emission'].inputs[1].default_value=.55; q=bpy.data.objects.new('moon',d); q.rotation_euler=Vector((.55,-.75,-.62)).to_track_quat('-Z','Y').to_euler(); sc.objects.link(q)
# far things sink into the cold haze; lights bloom
sc.use_nodes=True; t=sc.node_tree; t.nodes.clear(); rl=t.nodes.new('CompositorNodeRLayers'); sc.render.layers[0].use_pass_mist=True; wd.mist_settings.start=4; wd.mist_settings.depth=60; wd.mist_settings.falloff='LINEAR'
mx=t.nodes.new('CompositorNodeMixRGB'); mx.inputs[2].default_value=(.040,.058,.108,1); mm=t.nodes.new('CompositorNodeMath'); mm.operation='MULTIPLY'; mm.inputs[1].default_value=.86; t.links.new(rl.outputs['Mist'],mm.inputs[0]); t.links.new(mm.outputs[0],mx.inputs[0]); t.links.new(rl.outputs['Image'],mx.inputs[1])
gl=t.nodes.new('CompositorNodeGlare'); gl.glare_type='FOG_GLOW'; gl.quality='HIGH'; gl.threshold=1.0; gl.size=8; gl.mix=-.35; t.links.new(mx.outputs[0],gl.inputs[0]); cp=t.nodes.new('CompositorNodeComposite'); t.links.new(gl.outputs[0],cp.inputs[0])
sc.view_settings.view_transform='Default'; sc.view_settings.exposure=.35
exec(compile(open("D:/claude-temp/tale/look.py").read().split("# CAMERA")[1],"cam","exec"))
