import bpy,math
from common import *
def _obj(): o=bpy.context.object; bpy.ops.object.shade_smooth(); return o
def emp(name,loc=(0,0,0),parent=None):
  e=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(e);e.location=loc;e.parent=parent;return e
def sphere(r,loc,m,parent=None,scale=(1,1,1),seg=48):
  bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=seg//2,radius=r,location=loc);o=_obj();o.scale=scale;o.data.materials.append(m);o.parent=parent;return o
def capsule(r,length,loc,m,parent=None,rot=(0,0,0)):
  # vertical capsule centred at loc (axis Z)
  bpy.ops.mesh.primitive_uv_sphere_add(segments=40,ring_count=20,radius=r,location=(0,0,0));o=_obj()
  for v in o.data.vertices:
    if v.co.z>0: v.co.z+=length/2
    elif v.co.z<0: v.co.z-=length/2
  o.location=loc;o.rotation_euler=rot;o.data.materials.append(m);o.parent=parent;return o
def limb(r,length,m,parent,pivot,rot=(0,0,0)):
  # capsule hanging down from a pivot empty; returns pivot
  p=emp('pv',pivot,parent);capsule(r,length,(0,0,-length/2),m,p);p.rotation_euler=rot;return p
def cyl(r,d,loc,m,parent=None,rot=(0,0,0),v=48):
  bpy.ops.mesh.primitive_cylinder_add(vertices=v,radius=r,depth=d,location=loc,rotation=rot);o=_obj();o.data.materials.append(m);o.parent=parent
  b=o.modifiers.new('b','BEVEL');b.width=min(r,d)*.25;b.segments=4;b.limit_method='ANGLE';return o
def worker(skin='#E8B48C',shirt='#24314F',pants='#3A3F4B',hat='#FFC72C',vest='#C8F03C'):
  M=dict(skin=mat('skin',skin,.55,0,.1),shirt=mat('shirt',shirt,.7),pants=mat('pants',pants,.75),hat=mat('hat',hat,.25,0,.8),
         vest=mat('vest',vest,.5),strip=mat('strip','#E9ECF2',.15,.6),eye=mat('eye','#141821',.15,0,1),wh=mat('wh','#FFFFFF',.2,0,0,2),
         boot=mat('boot','#5A3B24',.6),brow=mat('brow','#3B2A1E',.8),mouth=mat('mouth','#7A2F2A',.5))
  R=emp('root')
  hip=emp('hip',(0,0,1.0),R)
  torso=emp('torso',(0,0,0),hip)
  capsule(.36,.42,(0,0,.42),M['shirt'],torso)
  vb=capsule(.375,.30,(0,0,.40),M['vest'],torso);vb.scale=(1,.97,1)
  for z in(.32,.5):
    bpy.ops.mesh.primitive_torus_add(major_radius=.378,minor_radius=.028,major_segments=64,minor_segments=10,location=(0,0,z));t=_obj();t.data.materials.append(M['strip']);t.parent=torso
  head=emp('head',(0,0,1.02),torso)
  sphere(.36,(0,0,.22),M['skin'],head,(1,.96,1.02));head.scale=(1.18,)*3
  sphere(.07,(.36,0,.2),M['skin'],head);sphere(.07,(-.36,0,.2),M['skin'],head)
  for x in(-.12,.12):
    sphere(.065,(x,-.315,.27),M['eye'],head,(1,.6,1.2));sphere(.02,(x+.02,-.355,.31),M['wh'],head)
    b=capsule(.022,.07,(x,-.33,.39),M['brow'],head,(0,math.pi/2,-.12 if x<0 else .12));b.name='brow'
  sphere(.05,(0,-.36,.18),M['skin'],head,(1,.8,.85))
  mo=sphere(.09,(0,-.32,.07),M['mouth'],head,(1,.35,.42));mo.name='mouth'
  hatp=emp('hat',(0,0,.34),head)
  hh=sphere(.39,(0,0,0),M['hat'],hatp,(1,1,.78))
  for v in hh.data.vertices:
    if v.co.z<0: v.co.z=0
  cyl(.47,.05,(0,-.04,.0),M['hat'],hatp)
  capsule(.04,.36,(0,0,.27),M['hat'],hatp,(0,math.pi/2,0)).scale=(1,1,1)
  arms={}
  for s in(1,-1):
    sh=emp('sh',(s*.43,0,.78),torso)
    up=emp('up',(0,0,0),sh);capsule(.105,.32,(0,0,-.2),M['shirt'],up)
    el=emp('el',(0,0,-.4),up);capsule(.095,.28,(0,0,-.17),M['skin'],el)
    hand=emp('hand',(0,0,-.36),el);sphere(.12,(0,0,0),M['skin'],hand)
    arms[s]=(sh,up,el,hand)
  legs={}
  for s in(1,-1):
    th=emp('th',(s*.17,0,0),hip);capsule(.15,.3,(0,0,-.22),M['pants'],th)
    kn=emp('kn',(0,0,-.46),th);capsule(.14,.3,(0,0,-.2),M['pants'],kn)
    ft=emp('ft',(0,0,-.44),kn);sphere(.16,(0,-.08,-.02),M['boot'],ft,(1,1.5,.7))
    legs[s]=(th,kn,ft)
  return dict(R=R,hip=hip,torso=torso,head=head,arms=arms,legs=legs,M=M)
def phone(parent,lit=None):
  P=emp('phone',(0,0,0),parent)
  b=rbox('ph',.36,.05,.66,.06,mat('phb','#151922',.2,.4),4);b.parent=P
  scr=rbox('scr',.32,.01,.6,.04,lit or mat('scr','#9FD3FF',.2,0,0,3.5),3);scr.parent=P;scr.location=(0,-.03,0)
  return P,scr
