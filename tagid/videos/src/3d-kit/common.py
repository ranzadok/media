import bpy,math,os
FONT=__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'Heebo-Black.ttf')
from mathutils import Vector
def reset(w,h,samples):
  bpy.ops.wm.read_factory_settings(use_empty=True)
  s=bpy.context.scene;s.render.engine='CYCLES';c=s.cycles;c.device='CPU';c.samples=samples;c.use_adaptive_sampling=True;c.adaptive_threshold=.05;c.use_denoising=True;c.denoiser='OPENIMAGEDENOISE'
  c.max_bounces=5;c.diffuse_bounces=2;c.glossy_bounces=3;c.transmission_bounces=2;c.caustics_reflective=False;c.caustics_refractive=False
  s.render.resolution_x=w;s.render.resolution_y=h;s.render.threads_mode='FIXED';s.render.threads=2;s.render.use_persistent_data=True;s.view_settings.view_transform='Standard'
  s.render.image_settings.file_format='JPEG';s.render.image_settings.quality=95
  return s
def lin(h):
  h=h.lstrip('#');v=[int(h[i:i+2],16)/255 for i in(0,2,4)];return [x/12.92 if x<=.04045 else((x+.055)/1.055)**2.4 for x in v]+[1]
def mat(n,col,rough=.3,metal=0,coat=0,em=0):
  m=bpy.data.materials.new(n);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=lin(col);b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal;b.inputs['Coat Weight'].default_value=coat
  if em: b.inputs['Emission Color'].default_value=lin(col);b.inputs['Emission Strength'].default_value=em
  return m
def area(loc,tgt,size,energy,col='#ffffff'):
  l=bpy.data.lights.new('a','AREA');l.size=size;l.energy=energy;l.color=lin(col)[:3];o=bpy.data.objects.new('a',l);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler();return o
def world(col,st):
  w=bpy.data.worlds.new('w');bpy.context.scene.world=w;w.use_nodes=True;b=w.node_tree.nodes['Background'];b.inputs[0].default_value=lin(col);b.inputs[1].default_value=st
def cam(loc,tgt,lens=50):
  c=bpy.data.cameras.new('c');c.lens=lens;o=bpy.data.objects.new('c',c);bpy.context.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler();bpy.context.scene.camera=o;return o
def rbox(name,x,y,z,r,m,seg=8,small=None):
  # rounded slab standing in XZ, thickness y
  import bmesh
  bm=bmesh.new();pts=[]
  for (cx,cz,a0,rr) in((x/2,z/2,0,r),(-x/2,z/2,90,r),(-x/2,-z/2,180,r),(x/2,-z/2,270,small if small else r)):
    for i in range(17):
      a=math.radians(a0+90*i/16);sx=1 if cx>0 else -1;sz=1 if cz>0 else -1;pts.append((cx-sx*rr+rr*math.cos(a),-y/2,cz-sz*rr+rr*math.sin(a)))
  f=bm.faces.new([bm.verts.new(p) for p in pts]);e=bmesh.ops.extrude_face_region(bm,geom=[f]);bmesh.ops.translate(bm,vec=(0,y,0),verts=[v for v in e['geom'] if isinstance(v,bmesh.types.BMVert)]);bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
  me=bpy.data.meshes.new(name);bm.to_mesh(me);bm.free();o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o);me.materials.append(m)
  b=o.modifiers.new('b','BEVEL');b.width=min(y*.42,r*.4);b.segments=seg;b.limit_method='ANGLE';b.angle_limit=math.radians(50)
  for p in me.polygons:p.use_smooth=True
  return o
def text(s,size,depth,m,font=FONT,bev=.03):
  c=bpy.data.curves.new('t','FONT');c.body=s;c.font=bpy.data.fonts.load(font,check_existing=True);c.size=size;c.extrude=depth;c.bevel_depth=bev;c.bevel_resolution=4;c.align_x='CENTER';c.align_y='CENTER';o=bpy.data.objects.new('t',c);bpy.context.collection.objects.link(o);c.materials.append(m);o.rotation_euler=(math.pi/2,0,0);return o
