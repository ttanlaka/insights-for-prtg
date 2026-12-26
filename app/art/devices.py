# Renders one picture for every kind of device, all from the same angle, so they can stand next to each other.
# blender -b --factory-startup -P art/devices.py -- <folder for the PNG files> [kind ...]
# Also writes lights.json: where the small status lights of each device are, in parts of the picture.
import bpy, json, math, os, sys
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
OUT, ONLY = args[0], args[1:]
os.makedirs(OUT, exist_ok=True)
SIZE, SPAN, FOOT = 240, 1.9, 0.27  # pixels, width of the view, height of the ground in the picture

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
scene = bpy.context.scene


def material(name, color, rough=0.5, metal=0.0, glow=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    n.inputs['Base Color'].default_value = (*color, 1)
    n.inputs['Roughness'].default_value = rough
    n.inputs['Metallic'].default_value = metal
    if glow:
        n.inputs['Emission Color'].default_value = (*color, 1)
        n.inputs['Emission Strength'].default_value = glow
    return m


LIGHT = material('light', (0.50, 0.54, 0.60), 0.42)
MID = material('mid', (0.155, 0.175, 0.21), 0.42)
DARK = material('dark', (0.035, 0.04, 0.05), 0.35)
METAL = material('metal', (0.55, 0.58, 0.63), 0.28, 0.9)
SCREEN = material('screen', (0.02, 0.26, 0.37), 0.4, 0, 1.0)
PAPER = material('paper', (0.70, 0.72, 0.75), 0.7)

parts, lights = [], []


def finish(o, mat, bevel):
    o.data.materials.append(mat)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL')
        b.width, b.segments, b.limit_method = bevel, 4, 'ANGLE'
        for p in o.data.polygons:
            p.use_smooth = True
        o.modifiers.new('n', 'WEIGHTED_NORMAL')
    parts.append(o)
    return o


def box(x, y, z, sx, sy, sz, mat=LIGHT, bevel=0.025, rot=(0, 0, 0)):
    """z is the bottom."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + sz / 2), rotation=rot)
    o = bpy.context.object
    o.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, mat, min(bevel, sx / 2.2, sy / 2.2, sz / 2.2))


def tube(x, y, z, r, h, mat=LIGHT, bevel=0.02, rot=(0, 0, 0), r2=None):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=r, depth=h, location=(x, y, z + h / 2), rotation=rot)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=64, radius1=r, radius2=r2, depth=h, location=(x, y, z + h / 2), rotation=rot)
    return finish(bpy.context.object, mat, min(bevel, h / 2.2))


def ring(x, y, z, r, t, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=t, major_segments=72, minor_segments=12, location=(x, y, z), rotation=rot)
    o = bpy.context.object
    for p in o.data.polygons:
        p.use_smooth = True
    return finish(o, mat, 0)


def led(x, y, z):
    lights.append((x, y, z))


# The camera sees the front (-y) on the left and the side (+x) on the right.
def rack(units, h=1.12, w=0.62, d=0.66):
    box(0, 0, 0, w, d, h, MID, 0.03)
    f, step = -d / 2, (h - 0.12) / units
    for i in range(units):
        z = 0.06 + i * step
        box(0, f - 0.005, z, w - 0.09, 0.04, step - 0.03, LIGHT, 0.012)
        box(0.06, f - 0.03, z + step * 0.32, 0.26, 0.02, step * 0.28, DARK, 0.004)
        led(-0.2, f - 0.03, z + step / 2 - 0.015)


def server():
    rack(5)


def host():
    rack(3, 0.62, 0.86, 0.74)
    for x in (-0.21, 0.21):
        box(x, 0, 0.64, 0.36, 0.42, 0.3, LIGHT, 0.03)
        box(x, -0.215, 0.72, 0.22, 0.02, 0.12, SCREEN, 0.004)


def storage():
    box(0, 0, 0, 0.72, 0.66, 0.92, MID, 0.05)
    for i in range(4):
        x = -0.225 + i * 0.15
        box(x, -0.335, 0.2, 0.125, 0.03, 0.62, LIGHT, 0.012)
        box(x, -0.355, 0.62, 0.06, 0.02, 0.12, DARK, 0.004)
        led(x, -0.36, 0.28)


def database():
    for i in range(3):
        tube(0, 0, 0.02 + i * 0.33, 0.4, 0.28, LIGHT, 0.045)
        tube(0, 0, 0.29 + i * 0.33, 0.355, 0.07, DARK, 0.01)
        a = math.radians(-62)
        led(0.405 * math.cos(a), 0.405 * math.sin(a), 0.16 + i * 0.33)
    tube(0, 0, 0.94, 0.4, 0.07, MID, 0.03)


def pc():
    box(0, 0.05, 0, 0.42, 0.3, 0.03, MID, 0.012)
    box(0, 0.1, 0.02, 0.09, 0.06, 0.3, METAL, 0.01)
    box(0, 0.05, 0.24, 0.9, 0.07, 0.58, MID, 0.03)
    box(0, 0.008, 0.285, 0.81, 0.012, 0.49, SCREEN, 0.004)
    box(0, -0.31, 0, 0.62, 0.2, 0.035, LIGHT, 0.015)
    led(0.4, 0.01, 0.262)


def router():
    box(0, 0, 0.02, 0.88, 0.6, 0.17, LIGHT, 0.045)
    for x in (-0.36, 0, 0.36):
        tube(x, 0.25, 0.15, 0.028, 0.62, MID, 0.012)
    box(0, -0.302, 0.06, 0.7, 0.015, 0.08, DARK, 0.004)
    for i in range(4):
        led(-0.27 + i * 0.13, -0.315, 0.1)


def switch():
    box(0, 0, 0.02, 0.96, 0.6, 0.24, MID, 0.03)
    box(0, -0.3, 0.045, 0.9, 0.02, 0.19, LIGHT, 0.01)
    for i in range(6):
        for z in (0.06, 0.15):
            box(-0.36 + i * 0.115, -0.312, z, 0.085, 0.015, 0.06, DARK, 0.004)
    for i in range(3):
        led(0.32 + i * 0.05, -0.318, 0.14)


def firewall():
    for r in range(5):
        off = 0 if r % 2 else 0.5
        for i in range(4):
            a, b = max(-0.45, -0.45 + (i - off) * 0.3), min(0.45, -0.45 + (i + 1 - off) * 0.3)
            if b - a > 0.02:
                box((a + b) / 2, 0, r * 0.18, b - a - 0.014, 0.3, 0.166, LIGHT if (r * 3 + i) % 4 else MID, 0.018)
    led(-0.3, -0.155, 0.44)
    led(0.0, -0.155, 0.26)
    led(0.3, -0.155, 0.62)


def printer():
    box(0, 0, 0, 0.84, 0.62, 0.46, LIGHT, 0.05)
    box(0, 0.02, 0.44, 0.7, 0.46, 0.08, MID, 0.03)
    box(0, 0.2, 0.46, 0.5, 0.02, 0.36, PAPER, 0.003, (-0.25, 0, 0))
    box(0, -0.31, 0.16, 0.6, 0.03, 0.14, DARK, 0.01)
    box(0, -0.42, 0.17, 0.48, 0.26, 0.012, PAPER, 0.003)
    led(0.32, -0.315, 0.38)


def camera():
    tube(0, 0.1, 0, 0.2, 0.05, MID, 0.015)
    tube(0, 0.1, 0.04, 0.04, 0.6, METAL, 0.01)
    r = (math.radians(12), 0, 0)
    box(0, -0.06, 0.6, 0.32, 0.72, 0.28, LIGHT, 0.06, r)
    box(0, -0.1, 0.86, 0.38, 0.72, 0.03, MID, 0.014, r)
    tube(0, -0.43, 0.6, 0.115, 0.09, DARK, 0.02, (math.radians(102), 0, 0))
    tube(0, -0.475, 0.6, 0.06, 0.05, SCREEN, 0.01, (math.radians(102), 0, 0))
    led(0.12, -0.42, 0.76)


def wifi():
    tube(0, 0, 0, 0.4, 0.14, LIGHT, 0.06)
    tube(0, 0, 0.13, 0.16, 0.03, MID, 0.012)
    tube(0, 0, 0.15, 0.035, 0.42, METAL, 0.01)
    for r in (0.13, 0.24, 0.35):
        ring(0, 0, 0.58, r, 0.02, SCREEN if r < 0.3 else MID, (math.radians(90), 0, math.radians(45)))
    led(0, -0.4, 0.08)
    led(0.1, -0.388, 0.08)


def web():
    tube(0, 0, 0, 0.3, 0.06, MID, 0.02)
    tube(0, 0, 0.05, 0.05, 0.12, METAL, 0.01)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=0.42, location=(0, 0, 0.58))
    o = bpy.context.object
    for p in o.data.polygons:
        p.use_smooth = True
    finish(o, SCREEN_SOFT, 0)
    for a in (0, 60, 120):
        ring(0, 0, 0.58, 0.424, 0.011, PAPER, (math.radians(90), 0, math.radians(a)))
    ring(0, 0, 0.58, 0.424, 0.011, PAPER)
    for z in (-0.21, 0.21):
        ring(0, 0, 0.58 + z, math.sqrt(0.424 ** 2 - z * z), 0.011, PAPER)
    led(0.13, -0.27, 0.035)


SCREEN_SOFT = material('screen soft', (0.02, 0.21, 0.31), 0.35, 0, 0.12)


def balancer():
    for x in (-0.31, 0, 0.31):
        box(x, -0.05, 0, 0.26, 0.4, 0.34, LIGHT, 0.03)
        box(x, -0.255, 0.18, 0.16, 0.015, 0.06, DARK, 0.004)
        led(x - 0.05, -0.262, 0.1)
        tube(x, 0, 0.33, 0.018, 0.2, METAL, 0.004)
    box(0, 0, 0.5, 0.72, 0.05, 0.04, METAL, 0.01)
    box(0, 0, 0.56, 0.5, 0.42, 0.3, MID, 0.04)
    box(0, -0.215, 0.65, 0.34, 0.015, 0.12, SCREEN, 0.004)


def mail():
    box(0, 0, 0, 0.92, 0.36, 0.1, MID, 0.03)
    box(0, 0, 0.09, 0.86, 0.12, 0.6, PAPER, 0.03)
    for s in (-1, 1):
        box(s * 0.205, -0.068, 0.42, 0.5, 0.02, 0.03, MID, 0.008, (0, s * math.radians(-34), 0))
    led(0.36, -0.185, 0.05)


def phone():
    box(0, 0, 0, 0.72, 0.66, 0.12, MID, 0.04)
    r = (math.radians(24), 0, 0)
    box(0.1, 0.0, 0.14, 0.48, 0.6, 0.07, LIGHT, 0.025, r)
    box(0.1, 0.17, 0.27, 0.38, 0.18, 0.02, SCREEN, 0.006, r)
    for i in range(3):
        for j in range(3):
            y = -0.02 - j * 0.1
            box(-0.02 + i * 0.12, y, 0.195 + y * 0.445, 0.075, 0.06, 0.025, DARK, 0.008, r)
    box(-0.25, 0.0, 0.2, 0.14, 0.62, 0.09, DARK, 0.04, r)
    led(0.31, -0.325, 0.07)


def scanner():
    box(0, 0, 0, 0.5, 0.46, 0.08, MID, 0.03)
    r = (math.radians(-14), 0, 0)
    box(0, 0.07, 0.05, 0.17, 0.2, 0.52, MID, 0.05, r)
    r = (math.radians(12), 0, 0)
    box(0, -0.05, 0.54, 0.36, 0.6, 0.24, LIGHT, 0.07, r)
    box(0, -0.35, 0.525, 0.28, 0.03, 0.13, SCREEN, 0.01, r)
    led(0.0, -0.1, 0.79)


def power():
    box(0, 0, 0, 0.5, 0.68, 0.84, MID, 0.05)
    box(0, -0.342, 0.08, 0.4, 0.015, 0.36, DARK, 0.01)
    box(0, -0.342, 0.52, 0.34, 0.015, 0.2, SCREEN, 0.006)
    for i in range(4):
        box(0, -0.35, 0.13 + i * 0.075, 0.32, 0.01, 0.022, MID, 0.004)
    led(0.17, -0.345, 0.78)


def device():
    box(0, 0, 0, 0.74, 0.6, 0.34, LIGHT, 0.05)
    box(0, -0.302, 0.08, 0.56, 0.012, 0.18, DARK, 0.006)
    led(-0.2, -0.312, 0.17)
    led(-0.1, -0.312, 0.17)


def prtg():
    """The place where all checks start: a round desk with a dial."""
    tube(0, 0, 0, 0.46, 0.12, MID, 0.04)
    tube(0, 0, 0.11, 0.36, 0.05, LIGHT, 0.02)
    tube(0, 0, 0.15, 0.05, 0.2, METAL, 0.01)
    face = (math.radians(66), 0, math.radians(45))
    tube(0.02, -0.02, 0.56, 0.4, 0.1, MID, 0.03, face)
    d = Vector((math.sin(math.radians(45)) * math.sin(math.radians(66)), -math.cos(math.radians(45)) * math.sin(math.radians(66)), math.cos(math.radians(66))))
    c = Vector((0.02, -0.02, 0.61)) + d * 0.052
    tube(c.x, c.y, c.z - 0.005, 0.345, 0.012, DARK, 0.004, face)
    c += d * 0.012
    ring(c.x, c.y, c.z, 0.27, 0.022, SCREEN, face)
    ring(c.x, c.y, c.z, 0.16, 0.012, SCREEN, face)
    led(*(c + d * 0.01))


KINDS = dict(server=server, pc=pc, router=router, switch=switch, firewall=firewall, printer=printer, camera=camera, wifi=wifi, storage=storage, database=database,
             host=host, web=web, balancer=balancer, mail=mail, phone=phone, scanner=scanner, power=power, device=device, prtg=prtg)

# ---------- Camera and light. The app draws the shadow, so it fits every background. ----------
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
scene.collection.objects.link(cam)
cam.data.type, cam.data.ortho_scale = 'ORTHO', SPAN
aim = Vector((0, 0, 0))
way = Vector((1, -1, math.sqrt(2) * math.tan(math.radians(30)))).normalized()
cam.rotation_euler = way.to_track_quat('Z', 'Y').to_euler()
up = cam.rotation_euler.to_matrix() @ Vector((0, 1, 0))
cam.location = aim + way * 8 + up * SPAN * (0.5 - FOOT)
scene.camera = cam


def area(loc, size, power, color=(1, 1, 1)):
    l = bpy.data.lights.new('l', 'AREA')
    l.size, l.energy, l.color = size, power, color
    o = bpy.data.objects.new('l', l)
    o.location = loc
    o.rotation_euler = (Vector(loc) - Vector((0, 0, 0.4))).to_track_quat('Z', 'Y').to_euler()
    scene.collection.objects.link(o)


area((-2.2, -3.2, 3.6), 2.6, 210)
area((3.6, -0.6, 2.4), 2.0, 70, (0.85, 0.93, 1))
area((0.5, 3.4, 3.2), 1.6, 130, (0.8, 0.9, 1))
world = bpy.data.worlds.new('w')
scene.world = world
world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
bg.inputs[0].default_value, bg.inputs[1].default_value = (0.75, 0.82, 0.9, 1), 0.35

r = scene.render
r.engine = 'CYCLES'
r.film_transparent = True
r.resolution_x = r.resolution_y = SIZE
r.resolution_percentage = 100
r.image_settings.file_format, r.image_settings.color_mode = 'PNG', 'RGBA'
scene.cycles.samples, scene.cycles.use_denoising = 96, True
scene.view_settings.view_transform = 'Standard'
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
    scene.cycles.device = 'GPU'
except Exception as e:
    print('no GPU:', e)

where = {}
for kind, make in KINDS.items():
    if ONLY and kind not in ONLY:
        continue
    make()
    bpy.context.view_layer.update()
    where[kind] = [[round(p.x, 4), round(1 - p.y, 4)] for p in (world_to_camera_view(scene, cam, Vector(l)) for l in lights)]
    r.filepath = os.path.join(OUT, kind + '.png')
    bpy.ops.render.render(write_still=True)
    for o in parts:
        bpy.data.objects.remove(o)
    parts.clear()
    lights.clear()
if not ONLY:
    json.dump(where, open(os.path.join(OUT, 'lights.json'), 'w'))
print('ART DONE', len(where))
