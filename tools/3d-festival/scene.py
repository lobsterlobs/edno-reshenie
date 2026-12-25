import bpy,math,random,sys,numpy as np,cv2
from mathutils import Vector
W=dict(a.split('=') for a in sys.argv[1:]);LATE=W.get('late')=='1';PX=float(W.get('px','1.5'));SPP=int(W.get('spp','24'));OUT=W['out'];MODE=W.get('mode','bg')
random.seed(7);np.random.seed(7)
EL=math.radians(48);SE=math.sin(EL);X0,X1,Y0,Y1=-60,420,-130,430
def P(x,y,z=0): return Vector(((x-180)*.1,-(y-150)*.1/SE,z*.1))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene;sc.render.engine='CYCLES';C=sc.cycles;C.device='CPU';C.samples=SPP;C.use_denoising=True;C.denoiser='OPENIMAGEDENOISE';C.use_adaptive_sampling=True;C.adaptive_threshold=.03;C.max_bounces=5;C.diffuse_bounces=2;C.glossy_bounces=3;C.transmission_bounces=2;C.sample_clamp_indirect=3;C.sample_clamp_direct=8
sc.render.resolution_x=int((X1-X0)*PX);sc.render.resolution_y=int((Y1-Y0)*PX);sc.render.resolution_percentage=100
sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.view_settings.exposure=float(W.get('ev','0.55'))
cam=bpy.data.cameras.new('c');cam.type='ORTHO';cam.ortho_scale=(max(X1-X0,Y1-Y0))*.1;co=bpy.data.objects.new('c',cam);sc.collection.objects.link(co)
ctr=P(180,150);co.location=ctr+Vector((0,-math.cos(EL),math.sin(EL)))*90;co.rotation_euler=(math.pi/2-EL,0,0);cam.clip_end=300;sc.camera=co
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;bg=w.node_tree.nodes['Background'];bg.inputs[0].default_value=(.055,.10,.30,1);bg.inputs[1].default_value=.6 if LATE else .72
MATS={}
def mat(col,rough=.75,em=0,metal=0):
    k=(tuple(col),rough,em,metal)
    if k in MATS: return MATS[k]
    m=bpy.data.materials.new('m');m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*col,1);b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal
    if em: b.inputs['Emission Color'].default_value=(*col,1);b.inputs['Emission Strength'].default_value=em
    MATS[k]=m;return m
def lin(h): h=h.lstrip('#');return tuple(((int(h[i:i+2],16)/255)**2.2) for i in(0,2,4))
def obj(me,m,loc=(0,0,0),rot=(0,0,0),sc_=(1,1,1),smooth=False):
    o=bpy.data.objects.new('o',me);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=rot;o.scale=sc_
    if m: 
        if not me.materials: me.materials.append(m)
        else: o.material_slots[0].link='OBJECT';o.material_slots[0].material=m
    if smooth:
        for p in me.polygons:p.use_smooth=True
    return o
import bmesh
def mk(fn,**k):
    me=bpy.data.meshes.new('x');b=bmesh.new();fn(b,**k);b.to_mesh(me);b.free();return me
CUBE=lambda:mk(bmesh.ops.create_cube,size=1)
def box(x,y,z,wx,dy,h,m,rot=0,bev=.0):
    o=obj(CUBE(),m,P(x,y,z+h/2),(0,0,rot),(wx*.1,dy*.1,h*.1))
    if bev:
        o.data.transform(__import__('mathutils').Matrix.Diagonal((*o.scale,1)));o.scale=(1,1,1);md=o.modifiers.new('b','BEVEL');md.width=bev*.1;md.segments=3
    return o
SPH=mk(bmesh.ops.create_uvsphere,u_segments=16,v_segments=10,radius=1)
SPL=mk(bmesh.ops.create_icosphere,subdivisions=2,radius=1)
CYL=mk(bmesh.ops.create_cone,cap_ends=True,segments=14,radius1=1,radius2=1,depth=1)
def inst(me,m,loc,s,rot=(0,0,0),smooth=True):
    o=bpy.data.objects.new('i',me);sc.collection.objects.link(o);o.location=loc;o.scale=s;o.rotation_euler=rot
    if not me.materials: me.materials.append(None)
    o.material_slots[0].link='OBJECT';o.material_slots[0].material=m
    for p in me.polygons:p.use_smooth=smooth
    return o
def rod(a,b,r,m):
    a=Vector(a);b=Vector(b);d=b-a;o=inst(CYL,m,(a+b)/2,(r*.1,r*.1,d.length));o.rotation_mode='QUATERNION';o.rotation_quaternion=d.to_track_quat('Z','Y');return o
def light(loc,col,e,r=.15,typ='POINT'):
    l=bpy.data.lights.new('l',typ);l.color=col;l.energy=e
    if typ=='POINT': l.shadow_soft_size=r
    o=bpy.data.objects.new('l',l);sc.collection.objects.link(o);o.location=loc;return o
SKIN=[lin(c) for c in('E8B892','D9A078','B97F58','F0C8A8')];HAIR=[lin(c) for c in('2A1C16','14100F','5B3A22','8A5A2B')]
CL=[lin(c) for c in('C84B3A','3D6FB8','E0B040','4C9A78','8A5AA8','D8D8E0','30364E','D77A9A','50A8C0','6B7A3A')]
def person(x,y,top,pants=lin('232838'),hair=None,skin=None,ang=math.pi,phase=None,s=1,arms='down',hood=None,cap=None,bag=None):
    """ang: посока на лицето (0 = към камерата)"""
    base=P(x,y);skin=skin or random.choice(SKIN);hair=hair or random.choice(HAIR);k=s*.1
    R=__import__('mathutils').Matrix.Rotation(ang,3,'Z')
    def L(v): return base+R@(Vector(v)*k)
    mt,mp,ms,mh=mat(top),mat(pants),mat(skin,.6),mat(hair)
    sw=math.sin(phase)*2.0 if phase is not None else 0;bob=abs(math.cos(phase))*.35 if phase is not None else 0
    for sg in(-1,1):
        f=sg*sw;hip=(sg*.95,0,5.4+bob);foot=(sg*.95,-f,.75+max(0,sg*(math.cos(phase) if phase is not None else 0))*.9)
        rod(L(hip),L(foot),.85*s,mp);inst(SPH,mat(lin('E8E8EE') if not hood else lin('15171F')),L((foot[0],foot[1]-.45,foot[2]-.1)),(.95*k,1.5*k,.7*k),(0,0,ang))
    t=inst(SPH,mt,L((0,0,8.0+bob)),(2.15*k,1.5*k,3.1*k),(0,0,ang))
    for sg in(-1,1):
        sh=(sg*2.0,0,9.8+bob)
        if arms=='up': hd=(sg*2.9,-.6,14.6+random.random())
        elif arms=='offer' and sg==1: hd=(1.2,-3.4,8.6)
        elif arms=='pocket': hd=(sg*1.9,-1.2,6.6)
        else: hd=(sg*2.6,sg*sw*.8,6.2+bob)
        el=[(a+b)/2 for a,b in zip(sh,hd)];el[0]+=sg*.4
        rod(L(sh),L(el),.62*s,mt);rod(L(el),L(hd),.55*s,mt);inst(SPH,ms,L(hd),(.62*k,)*3)
        inst(SPH,mt,L(el),(.62*k,)*3);inst(SPH,mt,L(sh),(.7*k,)*3)
    inst(SPH,ms,L((0,-.1,12.3+bob)),(1.55*k,1.55*k,1.75*k),(0,0,ang))
    inst(SPH,mat(hood) if hood else mh,L((0,.35,12.75+bob)),(1.85*k if hood else 1.68*k,1.75*k if hood else 1.6*k,1.85*k if hood else 1.6*k),(0,0,ang))
    if cap: inst(CYL,mat(cap),L((0,-1.2,13.2+bob)),(1.4*k,1.4*k,.3*k),(0,0,ang))
    if bag: inst(SPH,mat(bag),L((0,1.9,8.4+bob)),(1.6*k,1.0*k,2.1*k),(0,0,ang))
if MODE=='bg':
    # ---------- земята: рисувана карта с меки преходи
    S=4;gw,gh=int((X1-X0)*S),int((Y1-Y0)*S);M=np.zeros((gh,gw),np.float32);T=lambda p:(int((p[0]-X0)*S),int((p[1]-Y0)*S))
    def bez(p,n=60):
        o=[]
        for t in np.linspace(0,1,n):o.append(sum(math.comb(3,i)*(1-t)**(3-i)*t**i*np.array(p[i],float) for i in range(4)))
        return o
    paths=[bez([(20,285),(110,255),(150,215),(180,170)]),bez([(180,170),(210,125),(250,100),(290,84)]),bez([(180,170),(150,140),(125,130),(88,122)]),bez([(180,170),(220,185),(250,205),(296,208)]),bez([(88,122),(60,110),(40,95),(20,62)]),bez([(20,285),(-20,300),(-40,330),(-70,360)])]
    for pa in paths:
        for a,b in zip(pa,pa[1:]):cv2.line(M,T(a),T(b),1,int(17*S),cv2.LINE_AA)
    cv2.ellipse(M,T((287,92)),(72*S,30*S),0,0,360,.85,-1);cv2.ellipse(M,T((80,122)),(52*S,17*S),0,0,360,1,-1);cv2.ellipse(M,T((180,170)),(20*S,16*S),0,0,360,1,-1)
    nz=lambda f,a:cv2.resize(np.random.rand(gh//f+2,gw//f+2).astype(np.float32),(gw,gh),interpolation=cv2.INTER_CUBIC)*a
    M=cv2.GaussianBlur(M,(0,0),7);M=np.clip((M+nz(14,.35)+nz(5,.2)-.27-.35)*2.6+.1,0,1)
    gr=np.array(lin('4A8A50'))*1.0;pt=np.array(lin('C2A988'));n=(nz(40,.5)+nz(8,.35)+nz(2,.45))[...,None]
    img=(gr*(.45+n)*(1-M[...,None])+pt*(.6+n*.5)*M[...,None]);img=np.clip(img,0,1)
    cv2.imwrite('/tmp/ground.png',(np.clip(img,0,1)**(1/2.2)*65535).astype(np.uint16)[...,::-1]);im=bpy.data.images.load('/tmp/ground.png')
    me=mk(bmesh.ops.create_grid,x_segments=1,y_segments=1,size=.5);uv=me.uv_layers.new()
    for l in me.loops:
        v=me.vertices[l.vertex_index].co;uv.data[l.index].uv=(v.x+.5,v.y+.5)
    gm=bpy.data.materials.new('g');gm.use_nodes=True;nt=gm.node_tree;tx=nt.nodes.new('ShaderNodeTexImage');tx.image=im;b=nt.nodes['Principled BSDF'];nt.links.new(tx.outputs[0],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.95
    a,b_=P(X0,Y0),P(X1,Y1);obj(me,gm,((a+b_)/2),(0,0,0),(b_.x-a.x,a.y-b_.y,1))
    big=mk(bmesh.ops.create_grid,x_segments=1,y_segments=1,size=200);obj(big,mat(lin('27502F'),.95),(0,0,-.03))
    # езеро
    lk=mk(bmesh.ops.create_circle,cap_ends=True,segments=64,radius=1)
    for v in lk.vertices:
        an=math.atan2(v.co.y,v.co.x);r=1+.13*math.sin(3*an+1)+.07*math.sin(5*an);v.co.x*=r;v.co.y*=r
    lm=mat((.012,.035,.06),.06);obj(lk,lm,P(8,52,.25),(0,0,0),(5.2,2.6,1))
    # ---------- дървета
    def tree(x,y,s):
        rod(P(x,y),P(x,y,7*s),.9*s,mat(lin('4A3524')))
        for i in range(6):
            a=random.random()*6.28;r=3.0*s*random.random();c=random.choice(('2E6A3C','3B7A44','255A36','4A8748'));q=(3.4+random.random()*2)*s
            inst(SPL,mat(lin(c),.9),P(x,y)+Vector((math.cos(a)*r,math.sin(a)*r,(9+random.random()*7)*s))*.1,(q*.1,q*.1,q*.095),(random.random(),random.random(),0),smooth=False)
    free=lambda x,y:not((205<x<372 and -10<y<140) or (18<x<140 and 62<y<150) or (240<x<360 and 140<y<236) or (abs(x-8)<66 and abs(y-52)<38) or (-50<x<70 and 235<y<310) or (-60<x<75 and -10<y<50) or (330<y<405 and 190<x<340) )
    pp=[q for pa in paths for q in pa];cnt=0
    while cnt<185:
        x,y=random.uniform(X0-8,X1+8),random.uniform(Y0-5,Y1+12);edge=min(x-X0,X1-x,y-Y0,Y1-y)
        if not free(x,y) or min(math.hypot(x-q[0],y-q[1]) for q in pp)<21 or random.random()<min(.93,max(0,edge)/95): continue
        tree(x,y,.8+random.random()*.75);cnt+=1
    # ---------- голямата сцена
    dk=mat(lin('1B1E2C'),.5);tr=mat(lin('9AA0B4'),.35,metal=.8);off=.25 if LATE else 1
    box(287,46,0,104,34,5,dk,bev=1)
    for sx in(238,336):
        for sy in(30,62):
            for d in((-2,-2),(2,-2),(-2,2),(2,2)):rod(P(sx+d[0],sy+d[1]),P(sx+d[0],sy+d[1],44),.45,tr)
            for h in range(2,44,6):rod(P(sx-2,sy+2,h),P(sx+2,sy+2,h+6),.3,tr)
    for y_ in(30,62):
        for h in(42,46):rod(P(236,y_,h),P(338,y_,h),.6,tr)
        for x_ in range(238,336,7):rod(P(x_,y_,42),P(x_+7,y_,46),.3,tr)
    rf=box(287,62,45,112,3,7,mat(lin('F2542D'),.5,em=.25*off),bev=.8);box(287,30,45,104,2.4,3,tr)
    # екранът: знакът на проекта
    box(287,31,9,74,1.5,30,dk)
    e=2.6*off+.15
    def ring(cx,z,r0,r1,m,y=32.2):
        me=bpy.data.meshes.new('r');n=48;vs=[];fs=[]
        for i in range(n):
            a=i/n*6.2832
            for r in(r0,r1):vs.append((math.cos(a)*r*.1,0,math.sin(a)*r*.1))
        for i in range(n):j=(i+1)%n;fs.append((2*i,2*i+1,2*j+1,2*j))
        me.from_pydata(vs,[],fs);return obj(me,m,P(cx,y,z))
    box(287,32,10,71,.4,28,mat((.02,.024,.13),.4,em=1.1*off+.05));ring(287,24,8.6,11.4,mat((1,1,1),.4,em=e*.8));ring(287,24,0,4.2,mat((.95,.11,.02),.4,em=e*1.0),32.3)
    for i,(xx,cc) in enumerate(((256,(.35,.25,1)),(270,(1,.25,.08)),(287,(.9,.5,1)),(304,(1,.25,.08)),(318,(.35,.25,1)))):
        inst(CYL,dk,P(xx,62,40),(.18,.18,.35));inst(SPH,mat(cc,.4,em=9*off+.3),P(xx,63.6,38.6),(.15,.15,.15))
        if not LATE:
            l=light(P(xx,60,38),cc,1500,.3,'SPOT');l.data.spot_size=math.radians(62);l.data.spot_blend=.8;t=P(xx+(i-2)*9,100);l.rotation_euler=(t-l.location).to_track_quat('-Z','Y').to_euler()
    light(P(287,48,34),(.75,.6,1),210*off+20,.6)
    for sx in(233,341):
        for h in range(4):box(sx,66,6+h*7,9,6,6.4,mat(lin('10121A'),.4),bev=.5)
    if not LATE:
        for xx,cl in((272,'E8E0D8'),(288,'F2542D'),(303,'8E9AE6')):person(xx,52,lin(cl),ang=0,s=1.0,arms='up' if xx==288 else 'down') if False else None
        for xx,cl,ar in((270,'E8E0D8','offer'),(287,'F2542D','up'),(304,'8E9AE6','offer')):
            o0=len(sc.collection.objects);person(xx,54,lin(cl),ang=0,arms=ar)
            for o in list(sc.collection.objects)[o0:]:o.location.z+=.5
    # ограда
    for x_ in range(238,338,8):rod(P(x_,76,4.5),P(x_+8,76,4.5),.35,tr);rod(P(x_,76),P(x_,76,4.5),.35,tr);rod(P(x_,76,2.4),P(x_+8,76,2.4),.2,tr)
    # ---------- тълпата
    keep=[(270,92),(286,86),(262,96),(250,92),(214,126),(226,134),(200,120)]
    n=0;pts=[]
    tgt=26 if LATE else 300
    it=0
    while n<tgt and it<60000:
        it+=1
        x,y=random.uniform(224,350),random.uniform(80,134) if not LATE else random.uniform(82,140)
        if LATE:x=random.uniform(225,350)
        elif abs(x-287)>34+(y-80)*.72 or (y-80)>52-((x-287)/64)**2*26:continue
        if not(222<x<356 and 80<y<140) or any(math.hypot(x-a,(y-b)*1.3)<((9,8.5,8,7)[i] if i<4 else 17) for i,(a,b) in enumerate(keep)) or any(math.hypot(x-a,(y-b)*1.35)<4.1 for a,b in pts):continue
        pts.append((x,y));n+=1
        person(x,y,random.choice(CL),ang=math.pi+random.uniform(-.35,.35) if not LATE else random.random()*6.28,s=.82+random.random()*.12,arms='up' if (not LATE and random.random()<.34) else 'down')
    # минувачи
    for x,y,a in((60,140,1.2),(70,143,-1.4),(112,132,2.6),(48,128,.4),(30,212,2.2),(38,216,2.2),(210,232,1),(222,236,-2),(338,212,-1.2),(350,152,.7),(0,120,2.8),(8,124,-2.6),(128,300,2),(140,304,-1)):
        if LATE and random.random()<.45:continue
        person(x,y,random.choice(CL),ang=a,phase=random.random()*6,s=.88)
    # разходка по пътеките и групички на тревата
    st_=random.getstate();
    for pa,n_ in((paths[0],13),(paths[1],15),(paths[2],9),(paths[3],7),(paths[4],5)):
        for i in range(n_ if not LATE else n_//2):
            q=pa[random.randrange(4,len(pa)-3)];x,y=q[0]+random.gauss(0,5),q[1]+random.gauss(0,3.5)
            if any(math.hypot(x-a,(y-b)*1.3)<20 for a,b in((150,188),(92,128),(166,184),(220,176),(70,250),(86,244),(124,154),(212,190),(200,160),(230,120),(226,134),(214,126),(200,120),(262,96),(250,92),(290,200),(300,214),(312,150))):continue
            person(x,y,random.choice(CL),ang=random.random()*6.28,phase=random.random()*6,s=.86)
    for gx,gy,c in((126,196,'C84B3A'),(104,214,'3D6FB8'),(228,214,'E0B040'),(176,262,'8E9AE6'),(212,282,'F2542D'),(150,236,'4C9A78'),(256,262,'D77A9A'),(160,108,'8E9AE6'),(178,82,'E0B040'),(196,60,'C84B3A'),(140,62,'4C9A98')):
        box(gx,gy,0,13,11,.25,mat(lin(c),.9),rot=random.random())
        if LATE and random.random()<.5:continue
        for i in range(3):
            a=i*2.1+gx;x,y=gx+math.cos(a)*3.6,gy+math.sin(a)*3.2;b0=len(sc.collection.objects);person(x,y,random.choice(CL),ang=math.atan2(gx-x,-(gy-y))+3.14,s=.82)
            for o in list(sc.collection.objects)[b0:]:o.location.z-=.36
        if gx%2==0:inst(SPH,mat((1,.6,.25),.5,em=14),P(gx,gy,1.4),(.09,.09,.12));light(P(gx,gy,5),(1,.62,.3),16,.2)
    for i in range(26):
        x,y=random.uniform(100,240),random.uniform(20,330)
        if not free(x,y) or min(math.hypot(x-q[0],y-q[1]) for q in pp)<17:continue
        for j in range(3):
            q=1.6+random.random()*1.6;inst(SPL,mat(lin(random.choice(('2E6A3C','4A8748','255A36'))),.9),P(x+random.gauss(0,2.5),y+random.gauss(0,2),q*.6),(q*.12,q*.12,q*.1),smooth=False)
    # ---------- храна: камиони и шатри
    def stall(x,y,c1,c2,wd=26):
        box(x,y,0,wd,12,7,mat(lin('D9CBB4')),bev=.5);box(x,y+6.3,5.5,wd-3,1,.8,mat(lin('6B4A30')))
        for s_ in(-1,1):
            for q_ in(-5.5,7.5):rod(P(x+s_*(wd/2-.6),y+q_),P(x+s_*(wd/2-.6),y+q_,16),.4,mat(lin('E8E2D8')))
        k=8
        for i in range(k):
            xx=x-wd/2+(i+.5)*wd/k;o=box(xx,y+2,16.4,wd/k,19,.6,mat(lin(c1 if i%2 else c2),.7));o.rotation_euler[0]=math.radians(-16)
        inst(SPH,mat((1,.62,.25),.5,em=14),P(x,y+3,13.5),(.13,.13,.13));light(P(x,y+6,12),(1,.6,.26),95,.25)
    stall(44,96,'F2542D','F6EDE2');stall(75,92,'E0B040','F6EDE2');stall(106,97,'3D8A8A','F6EDE2')
    for x,y in((52,134),(74,138),(30,130)):
        inst(CYL,mat(lin('8A6A48')),P(x,y,5),(.42,.42,.06));rod(P(x,y),P(x,y,5),.4,tr)
        for a in range(4):inst(CYL,mat(lin('4A3A2C')),P(x+math.cos(a*1.57)*6.5,y+math.sin(a*1.57)*5,2.6),(.16,.16,.05))
    # ---------- медицински пункт
    wt=mat(lin('F4F6F8'),.6);tl=mat((.02,.42,.42),.5,em=1.8);bx,by=306,180
    box(bx,by,0,46,24,14,wt,bev=.8)
    me=bpy.data.meshes.new('roof');hw,hd,rh=2.5,1.95,1.05;me.from_pydata([(-hw,-hd,0),(hw,-hd,0),(hw,hd,0),(-hw,hd,0),(-hw*.75,0,rh),(hw*.75,0,rh)],[],[(0,1,5,4),(1,2,5),(2,3,4,5),(3,0,4)]);obj(me,wt,P(bx,by,14))
    nr=Vector((0,-rh,hd)).normalized()  # кръстът на покрива
    rm=Vector((0,-hd*.5,rh*.5))+P(bx,by,14)
    for wx_,hx_ in((1.5,.5),(.5,1.5)):
        o=obj(CUBE(),mat((.02,.45,.45),.5,em=1.1),rm+Vector((0,-.05,.06)),(math.atan2(rh,hd),0,0),(wx_,hx_,.06))
    yf=by+12*SE*1.0+.9
    fy=P(bx,by).y-1.2-.03
    def front(cx,z,wx,h,m,dy=0):o=obj(CUBE(),m,(P(cx,by).x,fy-dy,z*.1),(0,0,0),(wx*.1,.05,h*.1));return o
    front(bx-1,5.2,11,10.4,mat((1,.8,.5),.5,em=2.0));front(bx+14,8.6,9.6,3.2,tl);front(bx+14,8.6,3.2,9.6,tl);front(bx-16,8.6,8,6,mat((1,.85,.6),.5,em=1.6))
    light(P(bx,by+24,14),(.75,1,.97),150,.4)
    # ---------- вход
    wd=mat(lin('F2542D'),.6)
    for sx in(20,66):box(sx,262,0,5,5,25,mat(lin('EDE7DC')),bev=.6);inst(SPH,mat((1,.72,.4),.5,em=16),P(sx,262,27),(.2,.2,.2))
    box(43,262,20,56,3,8,wd,bev=.8);light(P(43,268,18),(1,.62,.32),150,.4)
    # флагчета
    for i in range(12):
        x=22+i*3.8;me=bpy.data.meshes.new('f');me.from_pydata([(-.13,0,0),(.13,0,0),(0,0,-.34)],[],[(0,1,2)]);obj(me,mat(lin(('F6EDE2','8E9AE6','E0B040')[i%3]),.8),P(x,262,19.6-math.sin(i/11*3.14)*2)+Vector((0,-.2,0)))
    # ---------- виенско колело до езерото
    fx,fy2,fr=6,14,46;hub=P(fx,fy2,fr+8);wm=mat(lin('D8DCEC'),.4,metal=.5)
    for s_ in(-1,1):
        for q_ in(-1,1):rod(P(fx+s_*20,fy2+q_*6),hub+Vector((0,-q_*.5,0)),.9,wm)
    NN=16
    for q_ in(-.35,.35):
        for i in range(48):
            a0,a1=i/48*6.2832,(i+1)/48*6.2832;rod(hub+Vector((math.cos(a0)*fr*.1,q_,math.sin(a0)*fr*.1)),hub+Vector((math.cos(a1)*fr*.1,q_,math.sin(a1)*fr*.1)),.5,wm)
        for i in range(NN):
            a=i/NN*6.2832;rod(hub+Vector((0,q_,0)),hub+Vector((math.cos(a)*fr*.1,q_,math.sin(a)*fr*.1)),.22,wm)
    for i in range(NN):
        a=(i+.5)/NN*6.2832;p=hub+Vector((math.cos(a)*fr*.1,0,math.sin(a)*fr*.1));c=lin(('F2542D','8E9AE6','E0B040','4C9A98')[i%4]);inst(SPH,mat(c,.4),p+Vector((0,0,-.35)),(.34,.34,.32));inst(CYL,mat(lin('F6EDE2'),.4),p+Vector((0,0,-.05)),(.38,.38,.05))
    for i in range(64):
        a=i/64*6.2832;inst(SPH,mat(((1,.55,.25),(.6,.6,1))[i%2],.4,em=16*(.35 if LATE else 1)),hub+Vector((math.cos(a)*fr*.1,-.42,math.sin(a)*fr*.1)),(.075,.075,.075))
    light(hub+Vector((0,-1.5,0)),(1,.6,.5),190*(.4 if LATE else 1),.8)
    # ---------- къмпинг
    for x,y,c,r in((214,352,'F2542D',.3),(248,346,'3D8A8A',-.4),(284,356,'E0B040',.2),(318,350,'8E9AE6',-.2),(230,384,'8E9AE6',.5),(268,388,'F2542D',-.1),(304,384,'4C9A78',.4)):
        me=bpy.data.meshes.new('t');a,b2,h=.95,1.3,1.1;me.from_pydata([(-a,-b2,0),(a,-b2,0),(a,b2,0),(-a,b2,0),(0,-b2*.8,h),(0,b2*.8,h)],[],[(0,1,4),(1,2,5,4),(2,3,5),(3,0,4,5)]);obj(me,mat(lin(c),.7,em=.10),P(x,y),(0,0,r))
        light(P(x,y,5),(1,.65,.35),9,.2)
    light(P(262,366,3),(1,.45,.12),70,.3);inst(SPH,mat((1,.35,.06),.5,em=20),P(262,366,1.5),(.22,.22,.3))
    # ---------- гирлянди по пътеките
    bm=mat((1,.52,.16),.5,em=11);pl=mat(lin('5A4A3A'))
    def garland(pa,step,side,h=19):
        pr=None;d=0
        for a,b in zip(pa,pa[1:]):
            d+=math.hypot(*(b-a))
            if pr is None or d>=step:
                d=0;v=(b-a)/max(1e-6,math.hypot(*(b-a)));q=a+np.array((-v[1],v[0]))*side;top=P(q[0],q[1],h);rod(P(q[0],q[1]),top,.45,pl)
                if pr is not None:
                    lp=None
                    for i in range(0,11):
                        t=i/10;p=pr*(1-t)+top*t;p=p-Vector((0,0,math.sin(t*3.1416)*.42))
                        if lp is not None:rod(lp,p,.08,pl)
                        lp=p
                        if 0<i<10:inst(SPH,bm,p-Vector((0,0,.08)),(.085,.085,.1))
                    light((pr+top)/2-Vector((0,0,.6)),(1,.62,.3),34,.3)
                pr=top
    garland(paths[0],34,11);garland(paths[1][:42],34,-11);garland(paths[2],34,-11);garland(paths[3],34,12);garland(paths[4],34,10)
    s=light((0,0,30),(.42,.55,1),1.05 if not LATE else .7,typ='SUN');s.data.angle=.12;s.rotation_euler=(math.radians(38),math.radians(-28),0)
else:
    # ---------- герои: прозрачен фон, един кадър от крачка
    sc.render.film_transparent=True;bg.inputs[0].default_value=(.32,.38,.62,1);bg.inputs[1].default_value=1.0
    who=W['who'];fr=int(W['frame']);NF=8;ph=None if fr<0 else fr/NF*6.2832;ang=float(W.get('ang','0.9'));S_=1.0
    d=dict(me=dict(top=lin('F2542D'),pants=lin('27304E'),hair=lin('2A1C16'),skin=lin('E8B892')),f1=dict(top=lin('3FA878'),pants=lin('2B3148'),hair=lin('5B3A22'),skin=lin('E8B892'),bag=lin('D8DCE8')),f2=dict(top=lin('F0DFA8'),pants=lin('3D4BA8'),hair=lin('14100F'),skin=lin('D9A078')),f3=dict(top=lin('8E9AE6'),pants=lin('232838'),hair=lin('8A5A2B'),skin=lin('F0C8A8')),st=dict(top=lin('2A2C38'),pants=lin('1A1C26'),hood=lin('2A2C38'),skin=lin('D9A078')))[who]
    ar=W.get('arms','down');person(180,150,ang=ang,phase=ph,arms=ar,**d)
    sz=22;cam.ortho_scale=sz*.1;sc.render.resolution_x=sc.render.resolution_y=int(sz*PX);c0=P(180,150-4.2);co.location=c0+Vector((0,-math.cos(EL),math.sin(EL)))*30
    k=light(P(160,190,45),(1,.78,.55),900,1.2);k2=light(P(215,120,40),(.55,.6,1),900,1)
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA' if MODE!='bg' else 'RGB';sc.render.filepath=OUT
bpy.ops.render.render(write_still=True)
