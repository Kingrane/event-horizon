"""Build the Kepler long-range survey craft. Run in a clean background Blender."""
import bpy, math, random, pathlib
from mathutils import Vector
from math import cos,sin,pi
root = pathlib.Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(79)
mats=[]
def mat(name, color, metal, rough, emission=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    c=[(v/255)**2.2 for v in bytes.fromhex(color)]+[1]
    for k,v in [('Base Color',c),('Metallic',metal),('Roughness',rough),('Emission Color',c),('Emission Strength',emission)]:
        p.inputs[k].default_value=v
    m.diffuse_color=c
    mats.append(m)
    return len(mats)-1
ivory=mat("Zirconia","eeeae0",.24,.32)
bone=mat("Tile","c4c6c2",.33,.42)
coal=mat("Carbon","242833",.57,.46)
body=mat("Basalt","454b56",.67,.33)
chrome=mat("Titanium","9aa1ae",.86,.26)
black=mat("Aperture","0b1017",.35,.35)
copper=mat("Thermal","ad784c",.74,.35)
red=mat("Vermilion","d64020",.33,.38)
glass=mat("Quartz","142631",.65,.12)
light=mat("Marker","bef4ff",.05,.2,4)
port=mat("Port","ff2110",.05,.2,7)
star=mat("Starboard","11ffe5",.05,.2,6)
verts=[]; faces=[]; ids=[]; groups=[]
part="Structure"
pivots={}
def engine(x,y,z):
    return "Drive_"+("Center" if not x else "Left" if x<0 else "Right")
def face(indices,m):
    faces.append(indices); ids.append(m)
    groups.append("Navigation" if m in [port,star,light] else part)
def loft(rings,m):
    n=len(rings[0]); first=len(verts)
    for j,r in enumerate(rings):
        i=len(verts); verts.extend(r)
        if j==0: face(list(range(i,i+n)),m)
        else:
            for a in range(n):
                b=(a+1)%n
                face([i-n+a,i+a,i+b,i-n+b],m)
    face(list(reversed(range(i,i+n))),m)
def shell(sections,m,cut=.42):
    rings=[]
    for x,y,z,w,h in sections:
        a=min(w,h)*cut
        rings.append([(x+dx,y,z+dz) for dx,dz in [(-w+a,-h),(w-a,-h),(w,-h+a),(w,h-a),(w-a,h),(-w+a,h),(-w,h-a),(-w,-h+a)]])
    loft(rings,m)
def box(x,y,z,w,l,h,m):
    loft([[(x+i*w/2,y+d*l/2,z+k*h/2) for i,k in [(-1,-1),(1,-1),(1,1),(-1,1)]] for d in (-1,1)],m)
def pipe(a,b,r,m,n=10,r2=None):
    f=(Vector(b)-Vector(a)).normalized()
    x=f.orthogonal().normalized(); z=x.cross(f)
    loft([[Vector(p)+radius*(cos(i*2*pi/n)*x+sin(i*2*pi/n)*z) for i in range(n)] for p,radius in [(a,r),(b,r2 if r2 else r)]],m)
def nozzle(x,y,z):
    global part
    saved=part
    part=engine(x,y,z)
    pivots[part]=Vector((x,y,z))
    for a,l,r,m in [(0,.25,.68,black),(.21,.16,.59,chrome),(.29,.25,.54,coal),(.46,.13,.51,copper),(.53,.13,.486,chrome),(.57,.104,.455,black),(.58,.1,.405,body),(.59,.098,.365,black)]:
        pipe((x,y-a,z),(x,y-a-l,z),r,m,48)
    for i in range(32):
        t=i*pi/16
        def pos(d,r): return (x+cos(t)*r,y-d,z+sin(t)*r)
        pipe(pos(.24,.57),pos(.56,.498),.033,chrome if i%4 else copper,6,.022)
        if i%4==0: pipe(pos(.55,.484),pos(.676,.484),.034,body)
        if i%2==0: pipe(pos(.15,.644),pos(.26,.644),.031,chrome)
    part=saved
# Central pressure hull and up-armoured spine
shell([(0,-3.12,.1,1.08,1.16),(0,-1,.17,1.24,1.29),(0,2.65,.05,1.13,1),(0,4.7,-.06,.62,.48)],coal,.61)
part='Dorsal'
for i,(y1,y2,w1,w2,h1,h2,z1,z2) in enumerate([
    (-3.27,-2.36,.91,.98,.89,.93,.66,.68),(-2.33,-.87,.98,1.04,.93,.98,.68,.73),
    (-.83,.24,1.04,1.02,.98,.97,.73,.72),(.27,1.33,1.02,.97,.97,.9,.72,.63),
    (1.36,2.5,.97,.96,.9,.82,.63,.51),(2.54,3.55,.97,.87,.82,.69,.51,.28),
    (3.59,4.8,.87,.64,.69,.52,.28,-.04)]):
    shell([(0,y1,z1,w1,h1),(0,y2,z2,w2,h2)],bone if i in (0,4) else ivory,.67)
    if i<4:
        box(0,y1+.22,z1+h1+.012,.57,.33,.045,body if i%2 else bone)
        for k in range(5): box(0,y1+.10+k*.051,z1+h1+.04,.41,.026,.025,coal)
        for s in [-1,1]:
            box(.271*s,y2-.16,z2+h2,.06,.22,.02,red)
            box(.24*s,y2-.16,z2+h2+.01,.015,.22,.02,body)
part='Cockpit'
shell([(0,1.45,1.22,.64,.26),(0,2.02,1.22,.84,.35),(0,3.45,.78,.74,.24),(0,3.71,.66,.59,.19)],glass,.83)
pipe((-.54,2.77,1.31),(.54,2.77,1.31),.04,body)
for s in [-1,1]:
    pipe((s*.56,1.74,1.53),(s*.53,3.63,1.013),.045,chrome)
    pipe((s*.84,2.08,1.23),(s*.72,3.5,.81),.046,bone)
    pipe((s*.38,.86,1.61),(s*.38,1.18,1.94),.034,body)
    box(s*.38,1.18,1.94,.054,.11,.05,light)
# Armoured glass, optical rangefinder and maneuvering nozzles
for s in [-1,1]:
    pipe((s*.78,3.54,.12),(s*.62,4.76,.04),.11,body)
    pipe((s*.62,4.75,.04),(s*.62,4.84,.04),.071,black)
    pipe((s*.62,4.84,.04),(s*.62,4.85,.04),.038,light)
    for k in range(3):
        y=3.81+k*.22
        pipe((s*(.78-k*.036),y,.08),(s*(.87-k*.036),y,.08),.09,chrome)
        pipe((s*(.87-k*.036),y,.08),(s*(.89-k*.036),y,.08),.058,black)
shell([(0,4.68,-.06,.49,.33),(0,4.92,-.05,.42,.26)],body,.67)
shell([(0,4.86,-.05,.38,.16),(0,4.95,-.05,.34,.12)],glass,.65)
part='Structure'
shell([(0,-3.33,.66,.87,.845),(0,-3,.66,.9,.86)],body,.7)
nozzle(0,-3.33,.69)
for j in range(3):
    shell([(0,-3.24-j*.045,-.53,.61-j*.115,.54-j*.094),(0,-3,-.53,.62-j*.115,.54-j*.094)],(chrome,coal,black)[j],.55)
for i in range(7): box(0,-3.44,-.73+.064*i,.49,.032,.021,body)
for s in [-1,1]:
    part='Armor'
    X=s*1.59
    shell([(X,-3,-.02,.925,.9),(X,-.21,.04,.94,.88),(s*1.27,3.23,0,.51,.48)],body,.55)
    for i in range(4):
        y=-2.98+i*.765
        shell([(X,y,.4,.982,.56),(X,y+.74,.4,.982,.56)],ivory if i!=2 else bone,.56)
        box(X+.37*s,y+.37,.962,.16,.74,.018,red if i<2 else bone)
        box(X-.43*s,y+.37,.965,.23,.38,.034,body)
        for k in range(4):box(X-.43*s,y+.26+k*.07,.992,.19,.03,.021,black)
        for a in [-1,1]:
            for b in [.075,.65]:box(X+.61*s*a,y+b,.97,.035,.044,.02,body)
        for j in range(2):
            box(X+.977*s,y+.36,.28+j*.15,.028,.52,.066,body if j else red)
    shell([(X,.085,.38,.98,.56),(s*1.38,2.07,.26,.79,.51),(s*1.31,3.55,.02,.51,.46)],ivory,.62)
    # Forward instrument cowls stepped back from the central lidar
    x=s*1.31
    shell([(x,3.535,.02,.492,.441),(x,3.79,.018,.411,.365)],body,.62)
    shell([(x,3.774,.018,.377,.32),(x,3.835,.018,.344,.286)],coal,.67)
    pipe((x,3.83,.04),(x,3.865,.04),.237,chrome,24)
    pipe((x,3.86,.04),(x,3.886,.04),.19,black,24)
    pipe((x,3.88,.04),(x,3.9,.04),.136,glass,24)
    pipe((x,3.894,.04),(x,3.91,.04),.04,light,16)
    for k in range(3):
        y=.25+k*.45
        h=.93-(y-.085)*.103
        box(s*1.56,y,h,.7,.027,.049,body)
    box(s*1.46,2.18,.764,.46,.17,.047,red)
    for k in range(4):
        box(s*1.47,1.76+k*.066,.791-k*.006,.35,.035,.038,coal)
    shell([(X,-3.12,-.02,.904,.864),(X,-2.59,-.02,.916,.87)],coal,.55)
    nozzle(X,-3.1,-.05)
    for j in range(5):
        x=X+s*(.54+.062*j)
        pipe((x,-3.13,.37),(x,-3.13,.56),.018,chrome)
    box(X+s*.69,-3.145,.5,.12,.064,.055,light)
    for j in range(7):
        x=X+s*(.68+.037*j)
        pipe((x,-2.9,-.46),(x,.9,-.4),.048,[coal,copper,chrome][j%3])
    # Registration K-07 and warning bars on the aft ceramic plates
    for i,pattern in enumerate(["1110111","1010001","1010010","1010010","1110010"]):
        for j,c in enumerate(pattern):
            if c=='1':box(X+(j-3)*.035,-2.36-i*.045,.972,.034,.044,.009,coal)
    for k in range(3):
        box(X+.37*s,-2.78+k*.046,.977,.157,.021,.01,ivory)
    for k in range(4):
        box(X+.1*s,-2.06+k*.066,.965,.23,.021,.012,body)
    part='Outriggers'
    # Swept sensor wings with separate leading edge and trailing heat exchangers
    for z,expand,m in [(0,0,coal),(.205,-.038,bone),(.283,-.072,ivory),(-.21,-.076,body)]:
        h=.19 if z==0 else .058
        shell([(s*2.39,-1.17-expand,z,.24,h),(s*2.92,-.42,z,.74+expand,h),
               (s*2.78,1.19,z,.88+expand,h),(s*1.49,3.37+expand,z,.39,h)],m)
    for k in range(8):
        x=s*(2.62+.1*k); y=-.82+k*.07
        box(x,y,.04,.072,.44,.28,body)
        box(x,y-.23,.01,.063,.041,.14,chrome)
    for k in range(2):
        box(s*(3.28+k*.18),.48,.351,.13,1.58,.024,red if not k else bone)
    box(s*3.59,.48,.18,.16,1.39,.23,coal)
    box(s*3.67,-.23,.2,.08,.23,.1,port if s<0 else star)
    for k in range(7):box(s*2.86,.26+.11*k,.35,.45,.06,.024,body)
    pipe((s*3.44,.68,.06),(s*3.44,2.33,.06),.032,chrome)
    # Servo driven split radiator
    part='Radiator_'+('Left' if s<0 else 'Right')
    pivots[part]=Vector((s*2.99,-.38,.26))
    shell([(s*2.88,-1.13,.25,.31,.033),(s*3.00,-.37,.26,.45,.04)],bone,.77)
    for j in range(5):box(s*(2.68+j*.099),-.78,.301,.058,.52,.021,coal)
    part='Structure'
    for k in range(9):
        box(s*(.86+.15*(k%3)),-3.02,-.64+.136*(k//3),.12,.37,.11,rng.choice([coal,chrome,body]))
    for k in range(3):
        pipe((s*(.33+k*.1),-3.23,-.88),(s*(1.22+k*.1),-3.18,-.56),.043,copper if k==1 else chrome)
    for k in range(6):
        y=-2.72+.93*k
        xx=s*(1.45-.078*max(0,k-2))
        w=.72-.107*max(0,k-2)
        shell([(xx,y,-.59,w,.32),(xx,y+.88,-.57,w-.064,.28)],body if k%3==2 else bone,.74)
    shell([(s*1.22,2.81,-.55,.395,.27),(s*1.22,3.42,-.33,.327,.15)],body,.57)
    for k in range(4):
        box(s*1.23,3.43,-.43+.06*k,.4,.02,.024,black)
    # Structural spars and recessed service tracks under the wings
    pipe((s*2.35,-2.62,-.54),(s*2.35,.04,-.54),.068,chrome)
    pipe((s*2.4,-2.6,-.38),(s*2.4,-.23,-.38),.044,copper)
    for k in range(6):
        box(s*2.389,-2.61+k*.25,-.13,.052,.144,.21,black)
        box(s*2.425,-2.61+k*.25,-.13,.032,.069,.17,chrome)
    for k in range(3):
        box(s*.999,-2.54+k*.92,1.105,.073,.68,.092,body)
        box(s*1.046,-2.54+k*.92,1.105,.039,.41,.052,copper)
def parent(name,owner=None):
    item=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(item)
    item.parent=owner
    item.empty_display_size=.25
    return item
craft=parent("Kepler")
propulsion=parent("Propulsion",craft)
hull=parent("Hull",craft)
(root/'public').mkdir(exist_ok=True)
bpy.context.preferences.filepaths.save_version=0
for name in dict.fromkeys(groups):
    selection=[i for i,g in enumerate(groups) if g==name]
    indices=list(dict.fromkeys(k for i in selection for k in faces[i]))
    remap={k:j for j,k in enumerate(indices)}
    pivot=pivots.get(name,Vector((0,0,0)))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata([Vector(verts[k])-pivot for k in indices],[],[[remap[v] for v in faces[i]] for i in selection])
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    obj.location=pivot
    bpy.context.collection.objects.link(obj)
    obj.parent=propulsion if name.startswith('Drive') else hull
    used=sorted(set(ids[i] for i in selection))
    for m in used:mesh.materials.append(mats[m])
    for p,i in zip(mesh.polygons,selection):
        p.material_index=used.index(ids[i])
        p.use_smooth=True
    mesh.set_sharp_from_angle(angle=.55)
    if name!='Navigation':
        bev=obj.modifiers.new("Machined chamfer","BEVEL")
        bev.width=.016
        bev.segments=1 if name.startswith('Drive') else 2
        bev.use_clamp_overlap=True
        bev.angle_limit=.57
    norm=obj.modifiers.new("Panel normals","WEIGHTED_NORMAL")
    norm.keep_sharp=True
bpy.ops.wm.save_as_mainfile(filepath=str(root/'art/Kepler.blend'))
def export(name):
    bpy.ops.export_scene.gltf(filepath=str(root/'public'/name),export_apply=True,export_yup=True)
export("kepler.glb")
# Unbeveled distance LOD. Leave all material seams and moving parts intact.
for obj in list(bpy.context.scene.objects):
    for mod in list(obj.modifiers):
        if mod.type=='BEVEL':obj.modifiers.remove(mod)
export("kepler-far.glb")
