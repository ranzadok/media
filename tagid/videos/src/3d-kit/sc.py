"""python3 sc.py SHOT FIRST LAST WIDTH SAMPLES"""
import sys,os,time,math,random;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *;from char import *
which,a,bb=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]);W0=int(sys.argv[4]);SAM=int(sys.argv[5])
s=reset(W0,W0*16//9,SAM);s.cycles.max_bounces=4;s.cycles.diffuse_bounces=2;s.cycles.glossy_bounces=2;s.cycles.transmission_bounces=0;s.cycles.adaptive_threshold=.1
def ease(x): x=max(0,min(1,x));return x*x*(3-2*x)
def spring(t,f=10,d=7): return 0 if t<0 else 1-math.exp(-d*t)*math.cos(f*t)
rn=random.Random(7)
def street():
  g=rbox('ground',40,.2,40,1,mat('gr','#1A1E28',.85));g.rotation_euler=(math.pi/2,0,0);g.location=(0,6,0)
  side=rbox('walk',40,.25,3.2,.08,mat('sw','#2A2F3B',.8));side.rotation_euler=(math.pi/2,0,0);side.location=(0,1.2,.1)
  wall=rbox('wall',3.4,.7,.62,.12,mat('wl','#596173',.7));wall.location=(0,.35,.31)
  # house wall + windows behind
  hw=rbox('house',18,.4,8,.2,mat('hs','#232838',.8));hw.location=(0,7.2,3.9)
  Wm=mat('win','#FFD27A',.3,0,0,2.2)
  for x,z in((-3.2,2.2),(2.4,2.2),(-3.2,4.6),(2.4,4.6),(5.6,3.4)):
    w=rbox('w',1.1,.1,1.3,.08,Wm,3);w.location=(x*1.3,6.98,z+.3)
  door=rbox('door',1.1,.1,2.2,.1,mat('dr','#FFC72C',.4,0,0,1.2),3);door.location=(-1.6,6.98,1.1)
  # lamp post
  cyl(.06,4.2,(2.3,.9,2.1),mat('lp','#3B4150',.4,.6))
  lb=sphere(.22,(2.3,.9,4.2),mat('bulb','#FFE6A8',.2,0,0,25))
  l=bpy.data.lights.new('p','POINT');l.energy=900;l.color=lin('#FFD58A')[:3];l.shadow_soft_size=.6;o=bpy.data.objects.new('p',l);bpy.context.collection.objects.link(o);o.location=(2.2,.6,3.9)
  area((-5,-6,5),(0,0,1),5,260,'#7FA2FF');area((4,-4,2),(0,0,1),3,120,'#FFC72C');world('#0E1220',.35)
  # moon + stars
  sphere(.5,(-4.5,9,8.5),mat('moon','#FFF3D6',.3,0,0,8))
  for q in range(40):
    sphere(.03,(rn.uniform(-9,9),12,rn.uniform(6,14)),mat('st','#FFFFFF',.3,0,0,12),seg=8)
def room():
  g=rbox('floor',30,.2,30,1,mat('fl','#3A2C24',.6));g.rotation_euler=(math.pi/2,0,0);g.location=(0,6,0)
  wl=rbox('wall',20,.3,9,.1,mat('wa','#2B3350',.85));wl.location=(0,2.2,4.4)
  sofa=mat('so','#7A3E3A',.75)
  b=rbox('seat',3.4,1.1,.5,.2,sofa);b.location=(0,.55,.55)
  bk=rbox('back',3.4,.4,1.2,.2,sofa);bk.location=(0,1.15,1.05)
  for x in(-1.8,1.8): a=rbox('arm',.4,1.3,.85,.18,sofa);a.location=(x,.6,.65)
  cu=rbox('cush',1.0,.35,.8,.3,mat('cu','#E9C46A',.8));cu.location=(1.15,.85,1.05);cu.rotation_euler=(0,0,.2)
  # lamp
  cyl(.04,1.8,(-2.6,.9,.9),mat('lp','#C9A86A',.3,.7));lsh=cyl(.35,.45,(-2.6,.9,1.9),mat('sh','#FFE1A6',.5,0,0,3))
  l=bpy.data.lights.new('p','POINT');l.energy=220;l.color=lin('#FFC98A')[:3];l.shadow_soft_size=.4;o=bpy.data.objects.new('p',l);bpy.context.collection.objects.link(o);o.location=(-2.5,.6,1.75)
  # table + clock
  t=rbox('tbl',1.6,.8,.1,.05,mat('tb','#5B4636',.5));t.location=(.6,-.75,.5)
  for x in(-.1,1.3): cyl(.05,.5,(x,-.75,.25),mat('lg','#5B4636',.5))
  fr=rbox('clk',1.5,.12,.6,.12,mat('cf','#11151E',.3));fr.location=(.35,2.0,2.55)
  tx=text('23:40',.42,.03,mat('ct','#FF5A4E',.3,0,0,6),bev=.005);tx.location=(.35,1.93,2.55)
  area((-4,-5,4),(0,0,1),5,180,'#8FA8FF');area((4,-3,3),(0,0,1),3,90,'#FFC72C');world('#0B0E18',.3)
if which=='wait':
  street();C=worker()
  C['R'].location=(0,.2,.0);C['hip'].location=(0,0,.74)
  for sd in(1,-1):
    th,kn,ft=C['legs'][sd];th.rotation_euler=(-math.pi/2+.05,0,sd*.08);kn.rotation_euler=(math.pi/2-.1,0,0)
  for sd in(1,-1):
    sh,up,el,hand=C['arms'][sd];up.rotation_euler=(-.75,0,-sd*.55);el.rotation_euler=(-1.25,0,0)
  hand=C['arms'][1][3]
  P,scr=phone(C['torso']);P.location=(0,-.6,.62);P.rotation_euler=(.75,0,math.pi);P.scale=(.85,)*3
  gl=bpy.data.lights.new('g','POINT');gl.energy=25;gl.color=lin('#9FD3FF')[:3];gl.shadow_soft_size=.2;go=bpy.data.objects.new('g',gl);bpy.context.collection.objects.link(go);go.parent=C['torso'];go.location=(0,-.45,1.0)
  C['torso'].rotation_euler=(.12,0,0)
  cm=cam((1.0,-4.6,2.0),(0,0,1.4),40)
  def upd(i):
    T=i/30;br=math.sin(T*2.4)
    C['torso'].rotation_euler=(.12+.015*br,0,0)
    # looks at phone, small sighs, glance up at ~1.6s
    g=ease((T-1.5)/.35)-ease((T-2.4)/.35)
    C['head'].rotation_euler=(.42-.42*g,0,-.05+.25*g)
    for o in C['head'].children_recursive:
      if o.name.startswith('mouth'): o.scale=(1,.35,.42-.18*g)
    k=ease(T/3.0);cm.location=(1.0-.5*k,-4.6+.9*k,2.0-.15*k)
    cm.rotation_euler=(Vector((0,0,1.4))-cm.location).to_track_quat('-Z','Y').to_euler()
elif which=='yes':
  street();C=worker()
  C['hip'].location=(0,0,1.02)
  sh,up,el,hand=C['arms'][1];sh2,up2,el2,hand2=C['arms'][-1]
  P,scr=phone(hand2);P.location=(.1,-.08,.1);P.rotation_euler=(-.1,0,.2)
  Y=mat('ck','#FFC72C',.22,0,.6);Wc=mat('cw','#F4F5F8',.3);G=mat('cg','#1F9D61',.3)
  conf=[]
  for q in range(60):
    m=[Wc,Y,G,Y][q%4];o=rbox('k',.16,.03,.09,.02,m,1);an=rn.uniform(0,6.283);sp=rn.uniform(1.5,4)
    conf.append((o,(rn.uniform(-1.4,1.4),-1.2,2.9),(math.cos(an)*sp,rn.uniform(-2.5,.5),abs(math.sin(an))*sp+2.5),[rn.uniform(-12,12) for _ in'xyz']))
  cm=cam((0,-5.6,1.8),(0,-.8,1.45),40)
  def upd(i):
    T=i/30
    j=ease((T-.15)/.25);land=spring(T-.55,12,6)
    hop=max(0,math.sin(min(1,max(0,(T-.2)/.55))*math.pi))*.45
    C['R'].location=(0,-.8,hop)
    # right arm: fist pump up
    u=spring(T-.1,11,6.5);up.rotation_euler=(-.15,-2.8*u,0);el.rotation_euler=(0,1.1*u,0)
    up2.rotation_euler=(-.6,0,-.25);el2.rotation_euler=(-1.4,0,0)
    C['head'].rotation_euler=(-.08,0,.1*math.sin(T*6)*math.exp(-T))
    for o in C['head'].children_recursive:
      if o.name.startswith('mouth'): o.scale=(1.35,.4,.38)
    for sd in(1,-1):
      th,kn,ft=C['legs'][sd];bend=.5*max(0,math.sin(min(1,max(0,(T-.2)/.55))*math.pi))
      th.rotation_euler=(-bend,0,sd*.06);kn.rotation_euler=(bend*1.6,0,0)
    for o,p,v,spn in conf:
      t=max(0,T-.35)
      o.location=(p[0]+v[0]*t,p[1]+v[1]*t,p[2]+v[2]*t-5*t*t) if t>0 else (0,8,-5);k=min(t,1.5);o.rotation_euler=(spn[0]*k,spn[1]*k,spn[2]*k)
    k=ease(T/1.6);cm.location=(0,-5.6+.6*k,1.8)
elif which in('sofa','relax'):
  room();C=worker(skin='#C98E66',shirt='#7A2E2E',vest='#FF9F1C')
  C['R'].location=(-.3,.35,0);C['hip'].location=(0,0,.95)
  for sd in(1,-1):
    th,kn,ft=C['legs'][sd];th.rotation_euler=(-math.pi/2+.1,0,sd*.1);kn.rotation_euler=(math.pi/2-.05,0,0)
  if which=='sofa':
    for sd in(1,-1):
      sh,up,el,hand=C['arms'][sd];up.rotation_euler=(-.75,0,-sd*.55);el.rotation_euler=(-1.25,0,0)
    P,scr=phone(C['torso']);P.location=(0,-.6,.62);P.rotation_euler=(.75,0,math.pi);P.scale=(.85,)*3
    gl=bpy.data.lights.new('g','POINT');gl.energy=25;gl.color=lin('#9FD3FF')[:3];go=bpy.data.objects.new('g',gl);bpy.context.collection.objects.link(go);go.parent=C['torso'];go.location=(0,-.45,1.0)
    C['torso'].rotation_euler=(.3,0,0)
  else:
    sh,up,el,hand=C['arms'][1];sh2,up2,el2,hand2=C['arms'][-1]
    P,scr=phone(None);P.location=(.7,-.75,.57);P.rotation_euler=(-math.pi/2,0,.3)
  cm=cam((1.2,-5.0,2.1),(-.2,0,1.3),40)
  def upd(i):
    T=i/30
    if which=='sofa':
      C['torso'].rotation_euler=(.3+.02*math.sin(T*2),0,0)
      C['head'].rotation_euler=(.45,0,0)
      for sd in(1,-1): C['arms'][sd][2].rotation_euler=(-1.25+.06*math.sin(T*14+sd),0,0)
      g=ease((T-1.6)/.3)-ease((T-2.3)/.3)
      C['head'].rotation_euler=(.32-.3*g,0,.35*g)
      k=ease(T/3);cm.location=(1.2-.4*k,-5.0+.8*k,2.1)
    else:
      e=ease(T/.8);C['torso'].rotation_euler=(-.25*e,0,0)
      for sd,(a_,b_,c_,d_) in C['arms'].items():
        b_.rotation_euler=(0,sd*2.5*e,0);c_.rotation_euler=(0,-sd*2.3*e,0)
      C['head'].rotation_euler=(-.15*e,0,.05*math.sin(T*2))
      for o in C['head'].children_recursive:
        if o.name.startswith('mouth'): o.scale=(1.35,.4,.3)
      sc_=1+.0*T;k=ease(T/1.5);cm.location=(1.2-.3*k,-5.0+.5*k,2.1)
    cm.rotation_euler=(Vector((-.2,0,1.3))-cm.location).to_track_quat('-Z','Y').to_euler()
elif which in('paint','paintok'):
  # painted room: old wall behind/left, fresh mint stripe that grows
  g=rbox('floor',30,.2,30,1,mat('fl','#6B5A48',.7));g.rotation_euler=(math.pi/2,0,0);g.location=(0,6,0)
  OLD=mat('old','#B9AE9C',.9);NEW=mat('new','#4FC3A1',.55)
  wl=rbox('wall',.3,14,9,.05,OLD);wl.location=(-1.3,2,4.4)
  back=rbox('back',14,.3,9,.05,mat('bk','#9C9384',.9));back.location=(0,3.6,4.4)
  door=rbox('door',1.6,.35,3.0,.05,mat('dk','#2A2420',.9));door.location=(1.6,3.45,1.5)
  pnt=rbox('pnt',.06,2.6,1,.02,NEW);pnt.location=(-1.13,.3,.5)
  tray=rbox('tray',.7,.5,.12,.05,mat('tr','#2B6FD6',.4));tray.rotation_euler=(math.pi/2,0,0);tray.location=(-.6,-.9,.06)
  cyl(.28,.12,(-.6,-.9,.13),NEW,v=32)
  lad=mat('ld','#C9CED6',.3,.8)
  for x in(1.9,2.5): cyl(.04,2.4,(x,1.4,1.2),lad,rot=(-.18,0,0))
  for z in(.5,1.0,1.5,2.0): cyl(.03,.6,(2.2,1.4-.18*z,z),lad,rot=(0,math.pi/2,0))
  area((3,-5,5),(0,0,1),5,300,'#FFF1DA');area((-3,-4,3),(0,0,1),3,90,'#9FC2FF');world('#2A2D36',.5)
  C=worker(skin='#8D5A3B',shirt='#F2F2F2',pants='#2F4A7A',hat='#FFC72C',vest='#FF7A1A')
  C['R'].rotation_euler=(0,0,-math.pi/2+.55);C['R'].location=(.05,.0,0)
  sh,up,el,hand=C['arms'][1];sh2,up2,el2,hand2=C['arms'][-1]
  rh=emp('rh',(0,0,0),hand);hm=mat('hm','#E04A2C',.4)
  cyl(.035,.55,(0,0,-.27),hm,rh)
  rl=cyl(.12,.46,(0,0,-.58),NEW,rh,rot=(math.pi/2,0,0),v=32)
  if which=='paint': cm=cam((3.6,-4.2,2.0),(-.6,.3,1.4),32)
  else: cm=cam((3.0,-5.6,2.0),(-.2,.3,1.45),30)
  def upd(i):
    if which=='paint':
      m=.9
      for j in list(range(0,i,2))+[i]:
        pose(j);bpy.context.view_layer.update();m=max(m,rl.matrix_world.translation.z-.05)
      pnt.scale=(1,1,m);pnt.location.z=m/2
    else: pose(i)
  def pose(i):
    T=i/30
    if which=='paint':
      st=.5-.5*math.cos(T*2*math.pi/1.25)  # stroke 0..1
      look=ease((T-1.7)/.3)-ease((T-2.7)/.35)
      a=1.45+.35*st*(1-look*.8)
      up.rotation_euler=(-a,0,.1);el.rotation_euler=(-.35,0,0);rh.rotation_euler=(.25,0,0)
      up2.rotation_euler=(-.25,0,.15);el2.rotation_euler=(-.5,0,0)
      C['torso'].rotation_euler=(.05,0,-.25+.5*st*(1-look))
      C['head'].rotation_euler=(-.1+.1*st,0,1.25*look)
      for o in C['head'].children_recursive:
        if o.name.startswith('mouth'): o.scale=(1,.35,.42-.2*look)
        if o.name.startswith('brow'): o.location.z=.39+.04*look
      k=ease(T/3.0);cm.location=(3.6-.4*k,-4.2+.7*k,2.0);cm.rotation_euler=(Vector((-.6,.3,1.4))-cm.location).to_track_quat('-Z','Y').to_euler()
    else:
      pnt.scale=(1,1,2.6);pnt.location.z=1.3;pnt.dimensions=(.06,4.2,2.6);pnt.location.y=.0
      e=ease(T/.5);C['R'].rotation_euler=(0,0,(-math.pi/2+.55)*(1-e)+(.45)*e);C['R'].location=(.05+.3*e,-.3*e,0)
      u=spring(T-.2,11,6.5);up.rotation_euler=(-.15,-2.7*u,0);el.rotation_euler=(0,1.0*u,0);rh.rotation_euler=(0,0,0)
      up2.rotation_euler=(-.2,0,-.3);el2.rotation_euler=(-1.6,0,.0)
      C['head'].rotation_euler=(-.1,0,.1*math.sin(T*5)*math.exp(-T))
      for o in C['head'].children_recursive:
        if o.name.startswith('mouth'): o.scale=(1.35,.4,.36)
      k=ease(T/1.5);cm.location=(3.0-.3*k,-5.6+.5*k,2.0);cm.rotation_euler=(Vector((-.2,.3,1.45))-cm.location).to_track_quat('-Z','Y').to_euler()
os.makedirs(which,exist_ok=True)
for i in range(a,bb):
  fp=f'{which}/{i:03d}.jpg'
  if os.path.exists(fp): continue
  upd(i);s.render.filepath=os.path.abspath(fp);t0=time.time();bpy.ops.render.render(write_still=True);print('F',which,i,round(time.time()-t0,1),flush=True)
