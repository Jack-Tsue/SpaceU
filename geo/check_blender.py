"""Standalone, metric Boca Chica study. Run with Blender -b --factory-startup -P geo/check_blender.py."""
import math
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector

ROOT=Path(__file__).resolve().parent
FILE=Path('/tmp/BocaChica.blend')
DEM=Path('/tmp/boca_dem.f32')
ORTHO=ROOT/'noaa.jpg'
COL,ROW=4347,3363
STEP=3
# Pixels from the upper-left. Each row is (origin, east coefficient, north coefficient).
C,S=.99696,.07792
FIT=((174.6,C/2.705,S/2.705),(439.6,S/2.705,-C/2.705))
def EN(x,south):
    return ((C*x+S*south)/(C*C+S*S),(S*x-C*south)/(C*C+S*S))
xB,yB=EN(21,-15)
xA,yA=EN(358,90)
yawB=math.atan2(yB,xB)
# The mounts and attached steelwork illustrate scale; the two tower centres
# are aligned with the aerial image. Only the first launch axis is measured.
yawA=math.radians(-146)
MOUNTS=[('02',0.,0.,yawB),('01',xA-26*math.cos(yawA),yA-26*math.sin(yawA),yawA)]
WATER=.035
assert ORTHO.is_file()
assert DEM.stat().st_size == 10012*10012*4
elevation=np.memmap(DEM,mode='r',dtype='<f4',shape=(10012,10012))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.name='Boca Chica  |  Terrain & scale'
scene.unit_settings.system='METRIC'
scene.unit_settings.scale_length=1.
scene.unit_settings.length_unit='METERS'
scene.render.engine='CYCLES'
scene.cycles.samples=24
scene.cycles.use_denoising=True
scene.cycles.max_bounces=4
scene.render.resolution_x=1800
scene.render.resolution_y=1152
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.film_transparent=False
scene.view_settings.view_transform='AgX'
scene.view_settings.exposure=0.1
scene.world=bpy.data.worlds.new('South Texas · clear daylight')
scene.world.use_nodes=True
bg=scene.world.node_tree.nodes.get('Background')
bg.inputs['Color'].default_value=(.53,.69,.90,1)
bg.inputs['Strength'].default_value=.56
scene.world.color=(.056,.085,.119)
wn=scene.world.node_tree.nodes
wl=scene.world.node_tree.links
path=wn.new('ShaderNodeLightPath')
path.location=(-640,80)
sky=wn.new('ShaderNodeMixRGB')
sky.location=(-340,140)
sky.inputs[1].default_value=(.53,.69,.90,1)
sky.inputs[2].default_value=(.017,.032,.056,1)
wl.new(path.outputs['Is Camera Ray'],sky.inputs[0])
wl.new(sky.outputs[0],bg.inputs['Color'])
bpy.context.preferences.filepaths.save_version=0

def layer(name):
    c=bpy.data.collections.new(name)
    scene.collection.children.link(c)
    return c

def obj(group,name,data):
    ob=bpy.data.objects.new(name,data)
    group.objects.link(ob)
    return ob

def surface(name,rgb,rough=.73,metal=0.):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*rgb,1)
    m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*rgb,1)
    p.inputs['Roughness'].default_value=rough
    p.inputs['Metallic'].default_value=metal
    return m

def panel(group,name,v,f,mat):
    m=bpy.data.meshes.new(name)
    m.from_pydata(v,[],f)
    m.update()
    m.materials.append(mat)
    return obj(group,name,m)

terrain=layer('01   Terrain  ·  USGS 3DEP')
ocean=layer('02   Gulf  ·  sea surface')
littoral=layer('03   Shore  ·  DEM contour')
towers=layer('04   Towers  ·  schematic')
scale=layer('05   Scale  ·  metres')
rig=layer('06   Cameras & sunlight')

image=bpy.data.images.load(str(ORTHO),check_existing=False)
image.name='NOAA  ·  Boca Chica aerial'
iw,ih=image.size
assert min(iw,ih)>200
image.colorspace_settings.name='sRGB'
image.pack()
image.filepath='//noaa.jpg'
land=surface('Flight strip  ·  NOAA',(.27,.24,.19),.94)
nodes=land.node_tree.nodes
pic=nodes.new('ShaderNodeTexImage')
pic.image=image
pic.extension='EXTEND'
pic.interpolation='Linear'
pic.location=(-555,270)
nodes.active=pic
land.node_tree.links.new(pic.outputs['Color'],nodes['Principled BSDF'].inputs['Base Color'])
sea=surface('Wind ripples  ·  Gulf water',(.018,.118,.164),.28,.12)
node=sea.node_tree.nodes
noise=node.new('ShaderNodeTexNoise')
noise.inputs['Scale'].default_value=.185
noise.inputs['Detail'].default_value=3.
noise.location=(-520,200)
coord=node.new('ShaderNodeTexCoord')
coord.location=(-790,200)
bump=node.new('ShaderNodeBump')
bump.inputs['Strength'].default_value=.21
bump.inputs['Distance'].default_value=.26
bump.location=(-220,150)
link=sea.node_tree.links.new
link(coord.outputs['Object'],noise.inputs['Vector'])
link(noise.outputs['Fac'],bump.inputs['Height'])
link(bump.outputs['Normal'],node['Principled BSDF'].inputs['Normal'])
foam=surface('Tidal edge',(.60,.774,.785),.8)

fit=np.array(FIT,dtype=np.float64)
fit[0]*=iw/750
fit[1]*=ih/1000
detail=ROOT/'detail.jpg'
if detail.exists():
    tex=bpy.data.images.load(str(detail),check_existing=False)
    tex.name='NOAA  ·  launch site detail'
    tex.pack()
    tex.filepath='//detail.jpg'
    dimg=nodes.new('ShaderNodeTexImage')
    dimg.image=tex
    dimg.extension='CLIP'
    dimg.location=(-530,-60)
    place=nodes.new('ShaderNodeNewGeometry')
    place.location=(-1550,-160)
    combine=nodes.new('ShaderNodeCombineXYZ')
    combine.location=(-810,-150)
    wire=land.node_tree.links.new
    for i,(coeff,off) in enumerate([((C/783.,S/783.,0),.11),((-S/(562*.783),C/(562*.783),0),1-268/562)]):
        dot=nodes.new('ShaderNodeVectorMath')
        dot.operation='DOT_PRODUCT'
        dot.location=(-1320,-50-220*i)
        dot.inputs[1].default_value=coeff
        wire(place.outputs['Position'],dot.inputs[0])
        plus=nodes.new('ShaderNodeMath')
        plus.operation='ADD'
        plus.location=(-1060,-50-220*i)
        plus.inputs[1].default_value=off
        wire(dot.outputs['Value'],plus.inputs[0])
        wire(plus.outputs[0],combine.inputs[i])
    wire(combine.outputs[0],dimg.inputs['Vector'])
    blend=nodes.new('ShaderNodeMixRGB')
    blend.location=(-190,160)
    wire(dimg.outputs['Alpha'],blend.inputs[0])
    wire(pic.outputs[0],blend.inputs[1])
    wire(dimg.outputs[0],blend.inputs[2])
    wire(blend.outputs[0],nodes['Principled BSDF'].inputs['Base Color'])
    nodes.active=pic
def project(x,y):
    u,v=fit
    return u[0]+u[1]*x+u[2]*y,v[0]+v[1]*x+v[2]*y

# Inscribed rectangular window of the registered, slightly rotated aerial frame.
center=np.linalg.solve(fit[:,1:],np.array([iw,ih])*.5-fit[:,0])
a,b=iw/(2*abs(fit[0,1])),ih/(2*abs(fit[1,2]))
a,b=a*.994/(1+abs(fit[0,2])*b/(iw*.5)),b*.994/(1+abs(fit[1,1])*a/(ih*.5))
cx=np.clip(center[0],-240.,240.)
cy=np.clip(center[1],-170.,170.)
def window(mid,original,radius,half):
    l=original-radius
    r=original+radius
    if r-l>half*2:
        m=np.clip(mid,l+half,r-half)
        l,r=m-half,m+half
    return np.arange(math.ceil(l/STEP),math.floor(r/STEP)+1,dtype=np.int32)*STEP
xs=window(cx,center[0],a,954.)
ys=window(cy,center[1],b,804.)
nx,ny=len(xs),len(ys)
assert min(nx,ny)>80 and xs[0]<0<xs[-1] and ys[0]<0<ys[-1]
x,y=np.meshgrid(xs,ys)
z=elevation[ROW-y,COL+x].astype(np.float32)
valid=np.isfinite(z)&(z>-80)&(z<200)
raw_min,raw_max=float(z[valid].min()),float(z[valid].max())
z[~valid]=-1.01
uv=np.stack(project(x,y),axis=-1).astype(np.float32)
uv/=np.array((iw,ih),np.float32)
uv[:,:,1]=1.-uv[:,:,1]
assert uv.min()>=0 and uv.max()<=1
co=np.stack([x,y,z],axis=2).astype(np.float32).reshape(-1,3)
ids=np.arange(nx*ny,dtype=np.int32).reshape(ny,nx)[:-1,:-1].reshape(-1)
quads=(ids[:,None]+np.array([0,1,nx+1,nx],np.int32)).reshape(-1)
mesh=bpy.data.meshes.new('3DEP  ·  relief  /  3 m')
mesh.vertices.add(len(co))
mesh.vertices.foreach_set('co',co.ravel())
mesh.loops.add(len(quads))
mesh.loops.foreach_set('vertex_index',quads)
mesh.polygons.add(len(ids))
mesh.polygons.foreach_set('loop_start',np.arange(0,len(quads),4,dtype=np.int32))
mesh.polygons.foreach_set('use_smooth',np.ones(len(ids),dtype=np.bool_))
mesh.update(calc_edges=True)
assert len(mesh.polygons)==(nx-1)*(ny-1) and len(mesh.edges)==(nx-1)*ny+(ny-1)*nx
texture=mesh.uv_layers.new(name='NOAA fit')
uvdata=uv.reshape(-1,2)[quads].ravel()
if hasattr(texture,'uv'):
    texture.uv.foreach_set('vector',uvdata)
else:
    texture.data.foreach_set('uv',uvdata)
mesh.materials.append(land)
ground=obj(terrain,'Surface  ·  %s × %s m  /  relief 1×'%(xs[-1]-xs[0],ys[-1]-ys[0]),mesh)
ground['DEM pixel origin']=[COL,ROW]
ground['DEM sample pitch (m)']=STEP
ground['DEM valid height range (m)']=[raw_min,raw_max]
ground['Image registration (px)']=fit.ravel().tolist()
ground['Projection']='Local ENU. +X east / +Y north / +Z up. Horizontal origin at Pad 2.'
ground['Void treatment']='NoData below the Gulf filled at -1.01 m for visual continuity only.'
print('Terrain',nx,ny, 'bounds',xs[0],xs[-1],ys[0],ys[-1],'relief',raw_min,raw_max,'image',iw,ih,flush=True)

# Follow the seaward zero-elevation crossing of each profile. Keep the
# interior estuary on the orthoimagery; only the open Gulf gets a water mesh.
def strip(group,name,left,right,heights,mat):
    v=[(float(edges[k]),float(ys[k]),float(heights[j])) for k in range(ny) for j,edges in enumerate((left,right))]
    f=[(i,i+1,i+3,i+2) for i in range(0,2*ny-2,2)]
    return panel(group,name,v,f,mat)
s=np.clip(nx-1-np.argmax(z[:,::-1]>WATER,axis=1),0,nx-2)
I=np.arange(ny)
h1,h2=z[I,s],z[I,s+1]
shore=xs[s]+STEP*np.clip((h1-WATER)/np.maximum(h1-h2,.0001),0.,1.)
shore=np.where(z[:,-1]>WATER,xs[-1],shore)
shore=np.where(z.max(axis=1)<=WATER,xs[0],shore)
line=np.clip(shore,xs[0],xs[-1])
water=strip(ocean,'Gulf of Mexico  ·  +0.035 m reference',line-.1,np.ones(ny)*xs[-1],(WATER+.027,)*2,sea)
depth=water.data.attributes.new('Offshore distance','FLOAT','POINT')
for i,east in enumerate(xs[-1]-line):
    depth.data[2*i].value=0.
    depth.data[2*i+1].value=float(east)
attr=node.new('ShaderNodeAttribute')
attr.attribute_name='Offshore distance'
attr.location=(-1010,525)
fade=node.new('ShaderNodeMapRange')
fade.location=(-790,525)
fade.inputs['From Max'].default_value=640.
link(attr.outputs['Fac'],fade.inputs['Value'])
ramp=node.new('ShaderNodeValToRGB')
ramp.location=(-460,525)
colors=ramp.color_ramp.elements
colors[0].color=(.154,.389,.369,1.)
colors[1].color=(.016,.089,.14,1.)
colors.new(.037).color=(.045,.201,.216,1.)
colors.new(.23).color=(.032,.127,.164,1.)
link(fade.outputs[0],ramp.inputs['Fac'])
link(ramp.outputs[0],node['Principled BSDF'].inputs['Base Color'])
water['Sea level']='Illustrative fixed datum. No tides or surveyed bathymetry.'
strip(littoral,'Littoral  ·  +0.035 m isoline',line,np.minimum(line+1.45,xs[-1]+.01),(WATER+.08,WATER+.06),foam)
print('Eastern contour',np.percentile(line,[0,25,50,75,100]).tolist(),flush=True)

# Batch rigid box sections per material, including diagonals and service decks.
black=surface('Anodised steel',(.049,.067,.089),.41,.53)
alloy=surface('Zinc-coated steel',(.334,.377,.395),.42,.55)
warm=surface('Safety ochre',(.86,.352,.061),.54,.15)
white=surface('Frost white',(.827,.865,.884),.72)
base=surface('Precast concrete',(.35,.348,.329),.89)
dark=surface('Scale  ·  ink',(.012,.025,.038),.76)
groups={}
def beam(a,b,w,mat,d=None):
    p,q=Vector(a),Vector(b)
    t=(q-p).normalized()
    i=t.cross(Vector((0,0,1)) if abs(t.z)<.97 else Vector((0,1,0))).normalized()
    j=t.cross(i)
    v,f=groups.setdefault(mat,([],[]))
    ix=len(v)
    for m in (p,q):
        for h,k in ((-1,-1),(1,-1),(1,1),(-1,1)):
            v.append(tuple(m+i*(w*h*.5)+j*((d or w)*k*.5)))
    for face in ((0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)):
        f.append(tuple(ix+n for n in face))

def finish(group,title,origin=(0,0,0),angle=0):
    for mat,(v,f) in groups.items():
        ob=panel(group,title+'  ·  '+mat.name,v,f,mat)
        ob.location=origin
        ob.rotation_euler.z=angle
    groups.clear()

for no,x0,y0,yaw in MOUNTS:
    z0=2.33
    beam((-15,0,-1.75),(39,0,-1.75),29,base,3.5)
    group=bpy.data.collections.new('Pad '+no+'  /  diagram')
    towers.children.link(group)
    def point(theta,h,r=8.3):
        return r*math.cos(theta),r*math.sin(theta),h
    for k in range(10):
        a0,a1=math.tau*k/10,math.tau*(k+1)/10
        beam(point(a0,-1,10),point(a0,13),1.8,base)
        beam(point(a0,13),point(a1,13),4.1,black,4.4)
        beam(point(a0,15.7),point(a1,15.7),3.6,alloy,.85)
    beam((26,0,-2),(26,0,14),22.2,base,21.6)
    beam((26,0,14),(26,0,143),5.5,black,6.5)
    corners=[(19,-7),(33,-7),(33,7),(19,7)]
    for j,(u,v) in enumerate(corners):
        m,n=corners[(j+1)%4]
        beam((u,v,12),(u,v,145),1.88,alloy)
        beam((u-.93,v,15),(u-.93,v,146),.35,black)
        for k in range(8):
            h=14+k*16
            beam((u,v,h),(m,n,h),1.25,black,1.55)
            beam((u,v,h+1),(m,n,h+15),.76,alloy)
            beam((m,n,h+1),(u,v,h+15),.48,black)
            beam((u,v,h+2),(m,n,h+2),.105,warm)
    beam((26,0,142),(26,0,145.3),17.7,alloy)
    beam((26,0,145.3),(26,0,146.5),16.8,black)
    beam((32,-6,146.5),(32,-6,152),.41,black)
    beam((32,-6,152),(32,-6,153.2),.38,warm)
    for sign in (-1,1):
        y1=7.65*sign
        beam((17,y1,78),(17,y1,103),2.26,black,3.45)
        for h,d in ((99,1.55),(94,1.05)):
            beam((18,y1,h),(-17,y1,h),2.3,alloy,d)
        for k in range(7):
            a0=18-5*k
            beam((a0,y1,94),(a0-5,y1,99),.47,black)
            beam((a0,y1,99),(a0-5,y1,94),.37,black)
        beam((18,y1,100),(-17,y1,100),.52,warm,.34)
        beam((18,y1,82),(-8,y1,94),1.13,alloy)
        beam((18,y1,67),(18,y1,81),1.05,alloy)
    finish(group,'Pad '+no,(x0,y0,z0),yaw)

def letters(txt,x,y,z,size):
    font=bpy.data.curves.new('Scale lettering','FONT')
    font.body=txt
    font.size=size
    font.align_x='CENTER'
    font.align_y='BOTTOM'
    font.materials.append(white)
    ob=obj(scale,txt,font)
    ob.location=(x,y,z)

ruler=500 if xs[-1]-xs[0]>1100 else 200
x0=xs[0]+78
y0=ys[0]+69
h=raw_max+1
beam((x0-42,y0+13,h),(x0+ruler+110,y0+13,h),60,dark,1.4)
for k in range(10):
    beam((x0+ruler*k/10,y0,h+1),(x0+ruler*(k+1)/10,y0,h+1),9,white if k%2==0 else warm,.78)
for k in (0,2,4,6,8,10):
    letters(str(int(ruler*k/10))+(' m' if k==10 else ''),x0+ruler*k/10,y0+7,h+1.6,16)
xx=x0+ruler+72
beam((xx,y0-6,h+1),(xx,y0+17,h+1),3,white,.95)
for o in (-1,1):
    beam((xx+o*7,y0+9,h+1),(xx,y0+19,h+1),2,white,.95)
letters('N',xx,y0+19,h+1.6,16)
finish(scale,'Metric')

light=bpy.data.lights.new('Warm sun','SUN')
light.energy=3.15
light.angle=math.radians(2.4)
light.color=(1.,.84,.666)
sun=obj(rig,'Sun  ·  coastal morning',light)
sun.location=(540,252,418)
sun.rotation_euler=(-sun.location).to_track_quat('-Z','Y').to_euler()

def camera(name,pt,target,width):
    d=bpy.data.cameras.new(name)
    d.type='ORTHO'
    d.ortho_scale=float(width)
    d.clip_start=.2
    d.clip_end=12000
    c=obj(rig,name,d)
    c.location=tuple(float(i) for i in pt)
    c.rotation_euler=(Vector(target)-c.location).to_track_quat('-Z','Y').to_euler()
    return c

mx,my=float(xs[0]+xs[-1])*.5,float(ys[0]+ys[-1])*.5
width,height=xs[-1]-xs[0],ys[-1]-ys[0]
aspect=scene.render.resolution_x/scene.render.resolution_y
plan=camera('02  /  North-up survey',(mx,my,2880),(mx,my,0),1.06*max(width,height*aspect))
plan.rotation_euler=(0.,0.,0.)
hero=camera('01  /  Twin towers',(573,-1020,780),(319,-64,44),min(1010,width*.86,height*1.15))
camera('03  /  Catch structure',(-198,-275,147),(16,0,70),296)
scene.camera=hero
scene.cursor.location=(0.,0.,float(elevation[ROW,COL]))
for scr in bpy.data.screens:
    for area in scr.areas:
        if area.type!='VIEW_3D': continue
        view=area.spaces.active
        view.clip_start=.2
        view.clip_end=14000.
        view.overlay.show_overlays=False
        view.shading.type='SOLID'
        view.shading.color_type='TEXTURE'
        view.shading.light='STUDIO'
        view.shading.show_cavity=True
        view.shading.show_object_outline=False
        view.shading.background_type='WORLD'
        region=view.region_3d
        region.view_distance=690
        region.view_location=(189,-26,44)
        region.view_rotation=hero.rotation_euler.to_quaternion()
        region.view_perspective='CAMERA'
        region.view_camera_zoom=1.6

note=bpy.data.texts.new('Boca Chica · sources and units')
note.write("""Boca Chica  /  Starbase
Local metres. X east, Y north, Z elevation. Pad 2 mount sets the horizontal origin.
USGS 3DEP • TX Lower Rio Grande D22 • USGS_1M_14_x68y288_TX_LowerRioGrande_D22.tif.
NOAA aerial image with local high-resolution insert, embedded. The ground mesh samples the 1 m DEM at 3 m spacing.
No vertical exaggeration. NoData under open sea is visual fill, not a depth survey.
Aerial photography and bare earth data may refer to different collection dates.
Twin schematic towers on a 2.33 m base, sea level, and the shore marking are illustrative. This model is not for surveying.
The second camera gives a vertical north-up view of the metric scale and the whole footprint.
""")
assert image.packed_file is not None
assert len(mesh.uv_layers)==1
assert len(towers.children)==2
assert all(len(i.objects)>0 for i in (terrain,ocean,littoral,scale,rig))
assert all(abs(v-1)<.00001 for v in ground.scale)
bpy.ops.wm.save_as_mainfile(filepath=str(FILE),compress=True,check_existing=False)
print('Saved',FILE,FILE.stat().st_size,'bytes,',len(mesh.vertices),'terrain vertices',flush=True)
assert FILE.stat().st_size < 26000000
