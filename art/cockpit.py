"""Build the Kepler first-person cockpit interior. Run in a clean background Blender."""
import bpy, math, pathlib
from mathutils import Vector, Matrix
from math import cos, sin, pi

root = pathlib.Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)

mats = []
def mat(name, color, metal, rough, emission=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    c = [(v / 255) ** 2.2 for v in bytes.fromhex(color)] + [1.0]
    for k, v in [
        ('Base Color', c),
        ('Metallic', metal),
        ('Roughness', rough),
        ('Emission Color', c),
        ('Emission Strength', emission),
    ]:
        p.inputs[k].default_value = v
    m.diffuse_color = c
    mats.append(m)
    return len(mats) - 1

# Match Kepler's exterior material palette from art/ship.py
# Glare-shield uses deep matte velvet Carbon so white HUD numbers stay ultra-readable.
ivory   = mat("Zirconia",    "eeeae0", 0.22, 0.36)
bone    = mat("Tile",        "c4c6c2", 0.30, 0.46)
coal    = mat("Carbon",      "12151c", 0.14, 0.80)
body    = mat("Basalt",      "2b303a", 0.56, 0.42)
chrome  = mat("Titanium",    "9aa1ae", 0.86, 0.26)
black   = mat("Aperture",    "07090e", 0.22, 0.55)
copper  = mat("Thermal",     "ad784c", 0.78, 0.34)
red     = mat("Vermilion",   "d64020", 0.28, 0.42)
glass   = mat("ScreenGlass", "060d14", 0.55, 0.10)
cyan    = mat("Marker",      "9ee8ff", 0.05, 0.20, 2.0)
amber   = mat("AmberPip",    "ffb86b", 0.05, 0.20, 1.8)
warn    = mat("WarnPip",     "ff5130", 0.05, 0.20, 1.7)

verts = []
faces = []
ids = []
groups = []
part = "CockpitFrame"

def face(indices, m):
    faces.append(indices)
    ids.append(m)
    groups.append(part)

def loft(rings, m, close=True):
    n = len(rings[0])
    for j, r in enumerate(rings):
        i = len(verts)
        verts.extend(r)
        if j == 0:
            if close:
                face(list(range(i, i + n)), m)
        else:
            for a in range(n):
                b = (a + 1) % n
                face([i - n + a, i + a, i + b, i - n + b], m)
    if close:
        face(list(reversed(range(i, i + n))), m)

def box_oriented(center, size, rot=(0.0, 0.0, 0.0), m=coal):
    sx, sy, sz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
    mat_r = (
        Matrix.Translation(Vector(center))
        @ Matrix.Rotation(rot[2], 4, 'Z')
        @ Matrix.Rotation(rot[1], 4, 'Y')
        @ Matrix.Rotation(rot[0], 4, 'X')
    )
    corners = [
        (-sx, -sy, -sz), (sx, -sy, -sz), (sx, -sy, sz), (-sx, -sy, sz),
        (-sx,  sy, -sz), (sx,  sy, -sz), (sx,  sy, sz), (-sx,  sy, sz),
    ]
    pts = [mat_r @ Vector(c) for c in corners]
    i = len(verts)
    verts.extend(pts)
    for f in [
        (i, i + 3, i + 2, i + 1),
        (i + 4, i + 5, i + 6, i + 7),
        (i, i + 1, i + 5, i + 4),
        (i + 2, i + 3, i + 7, i + 6),
        (i + 1, i + 2, i + 6, i + 5),
        (i + 3, i, i + 4, i + 7),
    ]:
        face(list(f), m)

def tube(points, radii, m, n=10):
    rings = []
    up_hint = Vector((0, 0, 1))
    prev_x = None
    for idx, p in enumerate(points):
        pv = Vector(p)
        if idx == 0:
            tangent = (Vector(points[1]) - pv).normalized()
        elif idx == len(points) - 1:
            tangent = (pv - Vector(points[idx - 1])).normalized()
        else:
            tangent = (Vector(points[idx + 1]) - Vector(points[idx - 1])).normalized()
        if prev_x is None:
            ref = up_hint if abs(tangent.dot(up_hint)) < 0.92 else Vector((1, 0, 0))
            x = tangent.cross(ref).normalized()
        else:
            x = prev_x - tangent * prev_x.dot(tangent)
            if x.length < 1e-5:
                x = tangent.orthogonal()
            x.normalize()
        prev_x = x
        y = tangent.cross(x).normalized()
        r = radii[idx] if isinstance(radii, (list, tuple)) else radii
        ring = []
        for k in range(n):
            a = k * 2 * pi / n
            ring.append(pv + (cos(a) * x + sin(a) * y) * r)
        rings.append(ring)
    loft(rings, m)

def rect_sweep(points, sizes, m):
    """Sweep a chamfered rectangular strut along a 3D polyline."""
    rings = []
    up_hint = Vector((0, 0, 1))
    prev_x = None
    for idx, p in enumerate(points):
        pv = Vector(p)
        if idx == 0:
            tangent = (Vector(points[1]) - pv).normalized()
        elif idx == len(points) - 1:
            tangent = (pv - Vector(points[idx - 1])).normalized()
        else:
            tangent = (Vector(points[idx + 1]) - Vector(points[idx - 1])).normalized()
        if prev_x is None:
            ref = up_hint if abs(tangent.dot(up_hint)) < 0.92 else Vector((1, 0, 0))
            x = tangent.cross(ref).normalized()
        else:
            x = prev_x - tangent * prev_x.dot(tangent)
            if x.length < 1e-5:
                x = tangent.orthogonal()
            x.normalize()
        prev_x = x
        y = tangent.cross(x).normalized()
        w, h = sizes[idx]
        c = min(w, h) * 0.34
        profile = [
            (-w + c, -h), (w - c, -h), (w, -h + c), (w, h - c),
            (w - c, h), (-w + c, h), (-w, h - c), (-w, -h + c),
        ]
        rings.append([pv + x * px + y * py for px, py in profile])
    loft(rings, m)

# Coordinate frame: pilot eyes at (0, 0, 0), looking forward along +Y.
# Vertical FOV = 49 deg -> at y=1.0, half-height = 0.456, half-width = 0.810 (16:9).
# Central ~76% stays wide open; slender A-pillars frame outer corners even at rest FOV.

# 1. Glare-shield / lower instrument coaming (matte anti-glare velvet carbon, slightly lower)
part = "GlareShield"
seg = 12
coaming_outer = []
for k in range(seg + 1):
    u = -1.0 + 2.0 * k / seg
    x = u * 0.98
    curve = u * u
    y_back = 0.78 - curve * 0.14
    y_front = 1.24 - curve * 0.16
    z_top = -0.372 + curve * 0.095
    z_bot = -0.60 + curve * 0.06
    coaming_outer.append((x, y_back, y_front, z_top, z_bot))

rings = []
for x, yb, yf, zt, zb in coaming_outer:
    rings.append([
        Vector((x, yb, zt - 0.055)),
        Vector((x, yb + 0.04, zt)),
        Vector((x, yf - 0.04, zt - 0.010)),
        Vector((x, yf, zt - 0.036)),
        Vector((x, yf, zb)),
        Vector((x, yb - 0.03, zb)),
    ])
loft(rings, coal)

# Forward slim basalt lip & windshield base sill gasket
lip_pts = [(x, yb + 0.020, zt + 0.002) for x, yb, yf, zt, zb in coaming_outer[1:-1]]
rect_sweep(lip_pts, [(0.006, 0.003)] * len(lip_pts), body)

sill_pts = [(x, yf - 0.018, zt - 0.005) for x, yb, yf, zt, zb in coaming_outer]
rect_sweep(sill_pts, [(0.013, 0.009)] * len(sill_pts), body)

# Recessed angled MFD instrument panes tilted UP toward the pilot's eyes (positive X rotation!)
part = "Instruments"
mfd_specs = [
    (0.0,    0.85, -0.398, 0.250, 0.072,  0.0),
    (-0.340, 0.82, -0.382, 0.195, 0.072, -0.22),
    ( 0.340, 0.82, -0.382, 0.195, 0.072,  0.22),
]
for mx, my, mz, mw, mh, yaw in mfd_specs:
    tilt = 0.28  # Tilts face gently UP toward pilot's eyes
    box_oriented((mx, my, mz), (mw + 0.024, 0.036, mh + 0.024), (tilt, 0.0, yaw), body)
    box_oriented((mx, my - 0.016, mz + 0.002), (mw, 0.010, mh), (tilt, 0.0, yaw), glass)
    # Slim titanium bezel trim top & bottom
    box_oriented((mx, my - 0.024, mz + mh * 0.48), (mw + 0.010, 0.005, 0.004), (tilt, 0.0, yaw), chrome)
    box_oriented((mx, my - 0.024, mz - mh * 0.48), (mw + 0.010, 0.005, 0.004), (tilt, 0.0, yaw), chrome)

# Restrained micro-LED status pips along glare-shield recess
for i in range(5):
    px = -0.09 + i * 0.045
    box_oriented((px, 0.812, -0.358), (0.009, 0.006, 0.004), (0.28, 0.0, 0.0),
                 cyan if i in (1, 3) else amber if i == 2 else body)
for s in (-1, 1):
    for k in range(3):
        box_oriented((s * (0.285 + k * 0.032), 0.786 + k * 0.006, -0.343), (0.009, 0.005, 0.004), (0.28, 0.0, s * 0.22),
                     cyan if k == 0 else (amber if k == 1 else (warn if s < 0 else body)))
    # Compact toggle switches flanking outer MFDs
    for k in range(4):
        sx = s * (0.485 + k * 0.036)
        sy = 0.745 - k * 0.014
        sz = -0.336 + k * 0.010
        tube([(sx, sy, sz), (sx, sy - 0.016, sz + 0.014)], 0.0038, chrome, 8)
        box_oriented((sx, sy + 0.004, sz - 0.003), (0.013, 0.011, 0.011), (0.28, 0.0, s * 0.26), body)

# Tactile copper/thermal pilot grab-handles on outer glare-shield shoulders
part = "Controls"
for s in (-1, 1):
    hpts = [
        (s * 0.50, 0.78, -0.332),
        (s * 0.54, 0.72, -0.308),
        (s * 0.66, 0.68, -0.288),
        (s * 0.72, 0.73, -0.296),
    ]
    tube(hpts, 0.0080, copper, 10)
    for ep in (hpts[0], hpts[-1]):
        box_oriented((ep[0], ep[1], ep[2] - 0.008), (0.020, 0.020, 0.016), (0.0, 0.0, s * 0.25), chrome)

# Subtle left throttle & right sidestick silhouettes in lower outer corners
box_oriented((-0.62, 0.72, -0.365), (0.13, 0.18, 0.050), (0.12, 0.0, -0.26), body)
box_oriented((-0.62, 0.72, -0.338), (0.020, 0.13, 0.010), (0.12, 0.0, -0.26), black)
tube([(-0.61, 0.73, -0.34), (-0.60, 0.75, -0.278)], 0.0085, chrome, 8)
box_oriented((-0.60, 0.755, -0.270), (0.072, 0.030, 0.025), (0.2, 0.0, -0.26), coal)
box_oriented((-0.60, 0.740, -0.270), (0.040, 0.005, 0.007), (0.2, 0.0, -0.26), amber)

tube([(0.62, 0.72, -0.385), (0.62, 0.72, -0.345)], 0.040, body, 16)
tube([(0.62, 0.72, -0.348), (0.616, 0.73, -0.326)], 0.024, copper, 12)
stick_pts = [
    (0.616, 0.73, -0.328),
    (0.610, 0.745, -0.274),
    (0.608, 0.760, -0.236),
]
tube(stick_pts, [0.016, 0.019, 0.017], coal, 10)
box_oriented((0.608, 0.756, -0.228), (0.030, 0.028, 0.015), (-0.18, 0.0, 0.18), body)
box_oriented((0.608, 0.742, -0.227), (0.009, 0.005, 0.005), (-0.18, 0.0, 0.18), red)

# 2. Panoramic Canopy Frame — pulled gently inward so sleek struts frame outer ~8% corners at 49° FOV!
part = "CanopyStruts"
for s in (-1, 1):
    # At y=0.95 half-width=0.77, so placing pillar around x=0.69..0.78 frames the outer edge cleanly.
    pillar = [
        (s * 0.63, 0.76, -0.31),
        (s * 0.74, 0.94, -0.10),
        (s * 0.81, 1.06,  0.14),
        (s * 0.73, 0.98,  0.34),
        (s * 0.56, 0.78,  0.42),
    ]
    rect_sweep(pillar, [(0.019, 0.017), (0.018, 0.016), (0.017, 0.015), (0.017, 0.015), (0.017, 0.015)], body)
    # Crisp titanium inner trim bead catching warm disk / cool planet rim light
    bead = [(p[0] - s * 0.013, p[1] - 0.005, p[2] - (0.004 if i > 2 else 0.0)) for i, p in enumerate(pillar)]
    tube(bead, 0.0036, chrome, 8)
    # Side canopy rail visible during interior free-look (right-drag!)
    side_rail = [
        (s * 0.84, 0.30, -0.28),
        (s * 0.78, 0.56, -0.26),
        (s * 0.74, 0.86, -0.22),
    ]
    rect_sweep(side_rail, [(0.020, 0.016)] * 3, coal)
    # Secondary aft B-pillar visible when glancing left/right
    aft_pillar = [
        (s * 0.86, 0.24, -0.28),
        (s * 0.88, 0.26,  0.08),
        (s * 0.66, 0.30,  0.42),
    ]
    rect_sweep(aft_pillar, [(0.024, 0.020)] * 3, body)
    # Corner gusset fasteners where A-pillar anchors to glare-shield
    box_oriented((s * 0.635, 0.775, -0.295), (0.056, 0.054, 0.046), (0.28, s * 0.22, s * 0.15), coal)
    for k in range(2):
        box_oriented((s * (0.614 + k * 0.022), 0.742, -0.285 + k * 0.014), (0.009, 0.009, 0.009), (0, 0, 0), chrome)

# Overhead curved brow bar kissing just the top outer edge
brow_pts = []
for k in range(13):
    u = -1.0 + 2.0 * k / 12
    brow_pts.append((u * 0.58, 0.78 + (1.0 - u * u) * 0.16, 0.420 + (1.0 - u * u) * 0.036))
rect_sweep(brow_pts, [(0.022, 0.014)] * len(brow_pts), coal)
brow_trim = [(p[0], p[1] - 0.010, p[2] - 0.012) for p in brow_pts[1:-1]]
tube(brow_trim, 0.0034, body, 8)

# 3. Exterior Kepler Ceramic Nose Hood (dropped slightly so more of the lower photon ring breathes!)
part = "NoseExterior"
nose_sections = [
    (1.26, -0.71, 0.90, 0.22),
    (1.98, -0.77, 0.84, 0.20),
    (2.76, -0.89, 0.68, 0.16),
    (3.44, -1.03, 0.46, 0.11),
]
nose_rings = []
for ny, nz, nw, nh in nose_sections:
    cut = 0.42
    a = min(nw, nh) * cut
    nose_rings.append([
        Vector((dx, ny, nz + dz))
        for dx, dz in [
            (-nw + a, -nh), (nw - a, -nh), (nw, -nh + a), (nw, nh - a),
            (nw - a, nh), (-nw + a, nh), (-nw, nh - a), (-nw, -nh + a),
        ]
    ])
loft(nose_rings, ivory)

# Dorsal tile spine & panel seam slats along visible ceramic nose
box_oriented((0.0, 2.02, -0.565), (0.34, 0.92, 0.026), (-0.11, 0.0, 0.0), bone)
box_oriented((0.0, 2.78, -0.705), (0.26, 0.52, 0.022), (-0.15, 0.0, 0.0), body)
for k in range(4):
    box_oriented((0.0, 2.62 + k * 0.095, -0.688 - k * 0.014), (0.19, 0.024, 0.018), (-0.15, 0.0, 0.0), coal)

# Signature Vermilion Kepler survey stripes & forward optical rangefinder pods
for s in (-1, 1):
    box_oriented((s * 0.48, 1.92, -0.565), (0.085, 0.72, 0.016), (-0.10, s * 0.06, s * -0.09), red)
    box_oriented((s * 0.43, 1.92, -0.562), (0.016, 0.72, 0.018), (-0.10, s * 0.06, s * -0.09), body)
    box_oriented((s * 0.96, 1.76, -0.65), (0.24, 0.68, 0.19), (-0.08, 0.0, s * -0.10), ivory)
    box_oriented((s * 0.94, 1.72, -0.55), (0.062, 0.48, 0.016), (-0.08, 0.0, s * -0.10), red)
    tube([(s * 0.87, 2.06, -0.63), (s * 0.83, 2.52, -0.70)], 0.036, chrome, 12)
    tube([(s * 0.83, 2.51, -0.70), (s * 0.825, 2.56, -0.707)], 0.026, black, 12)
    box_oriented((s * 0.825, 2.565, -0.708), (0.022, 0.008, 0.022), (0, 0, 0), cyan)

(root / 'public').mkdir(exist_ok=True)
bpy.context.preferences.filepaths.save_version = 0

cockpit_root = bpy.data.objects.new("KeplerCockpit", None)
bpy.context.collection.objects.link(cockpit_root)

for name in dict.fromkeys(groups):
    selection = [i for i, g in enumerate(groups) if g == name]
    indices = list(dict.fromkeys(k for i in selection for k in faces[i]))
    remap = {k: j for j, k in enumerate(indices)}
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(
        [Vector(verts[k]) for k in indices],
        [],
        [[remap[v] for v in faces[i]] for i in selection],
    )
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = cockpit_root
    used = sorted(set(ids[i] for i in selection))
    for m in used:
        mesh.materials.append(mats[m])
    for poly, i in zip(mesh.polygons, selection):
        poly.material_index = used.index(ids[i])
        poly.use_smooth = True
    mesh.set_sharp_from_angle(angle=0.58)
    if name in ("GlareShield", "CanopyStruts", "NoseExterior"):
        bev = obj.modifiers.new("Machined chamfer", "BEVEL")
        bev.width = 0.0040
        bev.segments = 1
        bev.use_clamp_overlap = True
        bev.angle_limit = 0.62
    norm = obj.modifiers.new("Panel normals", "WEIGHTED_NORMAL")
    norm.keep_sharp = True

bpy.ops.wm.save_as_mainfile(filepath=str(root / 'art/KeplerCockpit.blend'))
bpy.ops.export_scene.gltf(
    filepath=str(root / 'public/kepler-cockpit.glb'),
    export_apply=True,
    export_yup=True,
)
print("Exported polished public/kepler-cockpit.glb successfully.")
