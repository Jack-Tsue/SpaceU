"""Build Starbase.blend from the survey and the Three.js meshes in scene.bin."""
import bpy, math, json, numpy as np, os
from mathutils import Vector,Matrix
from pathlib import Path
sc=bpy.context.scene
root=Path(os.getenv('B23_BUILD','/tmp/shipshow'))
assert sc.name.startswith('Boca Chica')
sc.name='Starbase  •  Ship and Super Heavy'
bpy.context.preferences.filepaths.save_version=0
for c in list(bpy.data.collections):
 if c.name.startswith(('04 ','05 ')):
  c.hide_render=c.hide_viewport=True
for o in list(bpy.data.objects):
 if o.type=='LIGHT':bpy.data.objects.remove(o,do_unlink=True)
def layer(name):
 c=bpy.data.collections.new(name);sc.collection.children.link(c);return c
def add(group,name,d):
 ob=bpy.data.objects.new(name,d);group.objects.link(ob);return ob
def aim(ob,p,t):
 ob.location=p;ob.rotation_euler=(Vector(t)-Vector(p)).to_track_quat('-Z','Y').to_euler()
def tex(r):
 key,w,h,srgb,label=r
 if key in imgs:return imgs[key]
 t=bpy.data.images.new(label,width=w,height=h,alpha=False,float_buffer=False,is_data=not srgb)
 p=np.fromfile(root/key,dtype=np.uint8).astype(np.float32)/255.
 t.colorspace_settings.name='sRGB' if srgb else 'Non-Color'
 assert p.size==w*h*4
 t.pixels.foreach_set(p);t.update();t.pack()
 rgb=p.reshape((-1,4))[:,:3]
 avg[key]=((rgb+.055)/1.055 if srgb else rgb).mean(axis=0)**(2.4 if srgb else 1)
 imgs[key]=t
 return t
imgs={};avg={};mats={};layers={}
f=open(root/'scene.bin','rb')
def take(n,d=np.float32):return np.fromfile(f,d,count=n)
for family,name,n,u,r,m,light,maps,pivot,bump_scale,mounts in json.load(open(root/'scene.json')):
 if family not in layers:
  layers[family]=layer(family)
  if family.startswith('C '):
   # A single check box in the outliner toggles the entire display model.
   # Place it away from the launch pad, leaving the actual spacecraft empty.
   sample=add(layers[family],'Starlink V3  ·  stowed configuration',None)
   sample.empty_display_type='PLAIN_AXES';sample.empty_display_size=.3
   sample.location=(1140,110,200)
   # Soft reflection on the underside of the folded solar panels. Excluding C
   # hides the lighting fixture as well as the inspection model.
   lamp=bpy.data.lights.new('Solar panel fill','AREA')
   lamp.energy=435;lamp.shape='DISK';lamp.size=7
   lamp_ob=add(layers[family],'Solar panel fill',lamp)
   aim(lamp_ob,sample.location+Vector((-3,-5,-6)),sample.location)
   sample['Description']='Display model. Folded solar arrays, solar blankets up. Use cameras 10 and 11.'
   bpy.context.view_layer.layer_collection.children[family].exclude=True
 P=take(n*3);N=take(n*3);C=take(n*4);UV=take(n*2);I=take(u,np.int32)
 assert I.size==u and I.min()>=0 and I.max()<n,name
 tri=I.reshape((-1,3))
 assert not np.any(tri==np.roll(tri,1,axis=1)),name
 me=bpy.data.meshes.new(name);ob=add(layers[family],name,me)
 if family.startswith('C '):ob.parent=sample
 if pivot is not None:
  ob.location=pivot[:3];ob.rotation_euler.z=pivot[3]
  ob.lock_rotation=(False,True,True)
  ob['Control']='Rotate about local X to deflect the grid fin. Neutral = 0 degrees.'
 me.vertices.add(n);me.vertices.foreach_set('co',P)
 me.loops.add(u);me.loops.foreach_set('vertex_index',I)
 me.polygons.add(u//3);me.polygons.foreach_set('loop_start',np.arange(0,u,3,dtype=np.int32))
 me.update()
 c=me.color_attributes.new('Tint','FLOAT_COLOR','POINT');c.data.foreach_set('color',C)
 if any(maps):me.uv_layers.new(name='UV').data.foreach_set('uv',UV.reshape((-1,2))[I].ravel())
 me.polygons.foreach_set('use_smooth',np.ones(u//3,dtype=bool))
 me.normals_split_custom_set_from_vertices(N.reshape((-1,3)).tolist())
 key=(r,m,light,str(maps),bump_scale,family[0],name if family[0] in 'ABC' else '')
 if key not in mats:
  a=bpy.data.materials.new(name);mats[key]=a
  viewport=C.reshape((-1,4)).mean(axis=0)
  l=a.node_tree.links.new;new=a.node_tree.nodes.new;s=a.node_tree.nodes.get('Principled BSDF')
  t=new('ShaderNodeVertexColor');t.layer_name='Tint';t.location=(-620,100)
  s.inputs['Metallic'].default_value=m;s.inputs['Roughness'].default_value=r
  if light:
   l(t.outputs[0],s.inputs['Emission Color']);s.inputs['Emission Strength'].default_value=4.
   l(t.outputs[0],s.inputs['Base Color'])
  elif any(maps):
   # The tile firing colours are linear vertex tints over one shared atlas.
   # The ceramic roughness map has an unused B channel at full intensity.
   # Feed that channel to Metallic only for packed steel maps.
   nodes={}
   def sampler(data,y):
    key=data[0]
    if key not in nodes:
     nd=new('ShaderNodeTexImage');nd.image=tex(data);nd.location=(-980,y)
     nodes[key]=nd
    return nodes[key].outputs[0]
   albedo,normal,rough,metal,height=maps
   t.location=(-620,470)
   if albedo:
    mix=new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.location=(-355,395)
    mix.inputs[0].default_value=1
    l(t.outputs[0],mix.inputs[1]);l(sampler(albedo,320),mix.inputs[2]);l(mix.outputs[0],s.inputs['Base Color'])
    viewport[:3]*=avg[albedo[0]]
   else:l(t.outputs[0],s.inputs['Base Color'])
   if normal:
    norm=new('ShaderNodeNormalMap');norm.location=(-360,-385)
    l(sampler(normal,-400),norm.inputs['Color']);l(norm.outputs[0],s.inputs['Normal'])
   if height:
    bump=new('ShaderNodeBump');bump.location=(-335,-360);bump.inputs['Distance'].default_value=bump_scale
    l(sampler(height,-400),bump.inputs['Height']);l(bump.outputs[0],s.inputs['Normal'])
   split={}
   for data,idx,factor,target in [(rough,1,r,'Roughness'),(metal,2,m,'Metallic')]:
    if not data:continue
    k=data[0]
    if k not in split:
     sep=new('ShaderNodeSeparateColor');sep.location=(-610,-70)
     l(sampler(data,-40),sep.inputs[0]);split[k]=sep
    channel=split[k].outputs[idx]
    if factor!=1:
     scale=new('ShaderNodeMath');scale.operation='MULTIPLY';scale.location=(-350,-20)
     scale.inputs[1].default_value=factor;l(channel,scale.inputs[0]);channel=scale.outputs[0]
    l(channel,s.inputs[target])
  else:
   noise=new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=3;noise.inputs['Detail'].default_value=5;noise.location=(-920,-200)
   pos=new('ShaderNodeNewGeometry');pos.location=(-1200,-200);l(pos.outputs['Position'],noise.inputs[0])
   mix=new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=.31;mix.location=(-320,100)
   l(noise.outputs[0],mix.inputs[2]);l(t.outputs[0],mix.inputs[1]);l(mix.outputs[0],s.inputs['Base Color'])
   if family[0] in 'ABCE':
    bump=new('ShaderNodeBump');bump.inputs['Strength'].default_value=.21;bump.inputs['Distance'].default_value=.005;bump.location=(-310,-300)
    l(noise.outputs[0],bump.inputs['Height']);l(bump.outputs[0],s.inputs['Normal'])
  a.diffuse_color=tuple(viewport)
 me.materials.append(mats[key])
 if mounts:
  for index,columns in enumerate(mounts):
   engine=ob if index==0 else add(layers[family],name,me)
   engine.name=family[0]+'  '+name+'  '+str(index+1).zfill(2)
   engine.matrix_world=Matrix(np.array(columns).reshape((4,4)).T.tolist())
   engine['Mount index']=index+1
   engine['Stage']=family[0]
assert f.read()==b''
f.close()
# Only grade the two new hardstand footprints in this presentation scene.
# The survey in BocaChica.blend stays unmodified.
surface=next(ob for ob in bpy.data.objects if ob.type=='MESH' and ob.name.startswith('Surface  ·'))
xyz=np.empty((len(surface.data.vertices),3),np.float32)
surface.data.vertices.foreach_get('co',xyz.ravel())
x,y=xyz[:,0],xyz[:,1]
def local(angle,x,y):
 return x*math.cos(angle)+y*math.sin(angle),x*math.sin(angle)-y*math.cos(angle)
px,pz=local(.7063185,x,y)
dx,dz=local(.078,x,y)
ax,az=local(.145,dx+29,-dz-131)
d1=np.maximum(np.abs(px)-44,np.abs(pz)-51)
d2=np.maximum(np.abs(ax)-29,np.abs(az)-6)
weight=np.clip((6-np.minimum(d1,d2))/6,0,1)
xyz[:,2]=xyz[:,2]*(1-weight)+2.33*weight
surface.data.vertices.foreach_set('co',xyz.ravel());surface.data.update()
rig=layer('G   Flightline views')
def cam(name,p,t,lens):
 d=bpy.data.cameras.new(name);ob=add(rig,name,d);aim(ob,p,t);d.lens=lens;d.clip_start=.17;d.clip_end=24000
 return ob
def pos(yaw,angle,rad,height):
 a=.69825+math.radians(yaw);b=math.radians(angle)
 return (-math.sin(a)*rad*math.cos(b),math.cos(a)*rad*math.cos(b),height+rad*math.sin(b))
shots=[]
def setview(name,yaw,pitch,dist,z,lens,x=0,y=0):
 shots.append(cam(name,pos(yaw,pitch,dist,z),(x,y,z),lens))
setview('01   Full stack',-34,34,246,75,51,9,7)
setview('02   Starship  ·  Forward quarter',-41.5,36,117,110.3,64,0,0)
setview('03   Ship  ·  Stainless steel',-39,-18,110,111,56)
setview('04   Interstage  ·  Oblique',-31,54,95,110.3,53)
setview('05   Launch mount  ·  33 engines',110.5,-63.84,10.7,18.57,15.9)
setview('06   Booster  ·  Hide collection A for grid fins',178,87,41,84.3,52)
setview('07   Stack  ·  Heat shield',142,38,248,75,51,8,6)
setview('08   Both stages  ·  Aerial',101,62,151,113,114)
setview('09   Ship  ·  Ceramic tiles',80,-41,20,134,61)
for title,offset in [('10   Starlink  ·  Solar blankets  (enable C)',(5,5.5,11)),
                     ('11   Starlink  ·  RF deck  (enable C)',(4,8,-9))]:
 shots.append(cam(title,sample.location+Vector(offset),sample.location,41))
setview('12   Booster  ·  Aft chines',103,-33,38,39.45,22)
setview('13   Ship  ·  6 engines  (hide B)',98,-72,11,90.1,20)
sc.camera=shots[1]
# Aerial long-lens photographic study. Keep the full ship inside the focal depth.
for ix in (0,1,2,3,6,9,10):
 target=sample.location if ix>=9 else Vector((0,0,111))
 d=shots[ix].data;d.dof.use_dof=True;d.dof.focus_distance=(shots[ix].location-target).length
 d.dof.aperture_fstop=1.2;d.dof.aperture_blades=9

w=sc.world=bpy.data.worlds.new('Morning over the Gulf')
wn=w.node_tree.nodes;wl=w.node_tree.links.new
bg=wn['Background'];sky=wn.new('ShaderNodeTexSky');sky.location=(-720,0)
sky.sky_type='MULTIPLE_SCATTERING';sky.sun_elevation=math.radians(11.5);sky.sun_rotation=math.radians(18);sky.sun_disc=False
sky.altitude=30;sky.air_density=1.32
wl(sky.outputs[0],bg.inputs[0]);bg.inputs[1].default_value=.25
d=bpy.data.lights.new('Sun','SUN');d.energy=6.7;d.color=(1,.815,.61);d.angle=.015
aim(add(rig,'Sunrise',d),(-.86,.22,.41),(0,0,0))
# Mimic the game work lights under the table. This bay is fully shaded.
for name,where,power,size,colour in [
 ('Engine bay  ·  inspection',(1,-2,11),1350,5,(.87,.93,1.)),
 ('Engine bay  ·  fill',(-3,1,13),660,3,(.76,.86,1.))]:
 d=bpy.data.lights.new(name,'AREA')
 d.energy=power;d.shape='DISK';d.size=size;d.color=colour
 aim(add(rig,name,d),where,(0,0,18))

bpy.ops.mesh.primitive_plane_add(size=34000,location=(0,0,-1.8))
plain=bpy.context.object;plain.name='Offshore extension'
mat=bpy.data.materials.new('Distant ocean');bs=mat.node_tree.nodes['Principled BSDF'];bs.inputs[0].default_value=(.025,.125,.16,1);bs.inputs['Roughness'].default_value=.48
plain.data.materials.append(mat)
sc.render.engine='CYCLES';sc.cycles.max_bounces=5;sc.cycles.diffuse_bounces=2;sc.cycles.use_denoising=True
sc.cycles.sample_clamp_indirect=4.0
sc.view_settings.look='AgX - Medium High Contrast'
sc.view_settings.exposure=-.32
sc.render.resolution_x=1600;sc.render.resolution_y=2000;sc.render.resolution_percentage=100
sc.cycles.samples=28
for screen in bpy.data.screens:
 for area in screen.areas:
  if area.type=='VIEW_3D':
   view=area.spaces.active;reg=view.region_3d
   reg.view_rotation=sc.camera.rotation_euler.to_quaternion();reg.view_location=(0,0,113);reg.view_distance=91
   reg.view_perspective='CAMERA';reg.view_camera_zoom=10
   view.shading.color_type='MATERIAL';view.shading.show_object_outline=False
t=bpy.data.texts.new('Starbase · model notes')
t.write('''SpaceU    |    Starbase
A   Ship 43. Camera 09 shows the ceramic tiles.
B   Super Heavy V3. Hide A and select camera 06 to inspect the three grid fins.
    Each grid fin turns about its own local X axis.
C   One separate Starlink V3 model. Check C in the Outliner to include it.
    Cameras 10 and 11 show folded solar arrays and the antenna deck.
G   Cameras and key light. The default camera is 02.

Three.js geometry and Blender model extracts with packed textures and vertex colours.
Views 12 and 13 show the aft hardware. Disable B for camera 13.
Static display at the launch site. The satellite is an isolated inspection model.
The survey diagram is hidden. Terrain and hardware details are approximate.
See README.md for sources.
''')
sc.render.filepath='//Starbase.png'
bpy.ops.wm.save_as_mainfile(filepath=str(root/'Starbase.blend'),compress=True)
