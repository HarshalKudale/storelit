"""
What every set is built from: materials that hold a palette colour and not a colour, the camera, noise, and the two
passes that are stored. See draw.py.
"""
import math

import bmesh
import bpy
import numpy as np

# What a surface of a set can be painted with. In the first pass each of the first three is one channel of the picture, in
# the second pass the others are. So the picture holds how much light falls on what, and any palette can be laid in later.
CHANNELS = {"ground": (0, 0), "accent": (0, 1), "alt": (0, 2), "white": (1, 0), "ink": (1, 1)}
# Paint reflects this much of the light. The rest of the way to a full colour is made up when the picture is stored.
ALBEDO = 0.8


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            for d in prefs.devices:
                d.use = d.type == kind
            scene.cycles.device = "GPU"
            break
        except TypeError:
            continue
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.denoising_use_gpu = True
    scene.render.use_persistent_data = True
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 4
    scene.cycles.seed = 7
    scene.view_settings.view_transform = "Raw"
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "16"
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    scene.world = world
    return scene


_mats = []
_fades = []


def paint(mix, rough=0.9, gloss=0.0, glow=0.0, bump=None, coat=0.0, sheen=0.0):
    """
    A material by what it is painted with: a name of CHANNELS, or several with their parts, `{"ground": 0.7, "white": 0.3}`.
    `bump` is (scale, strength, detail) of a fine grain, `glow` makes it give light instead.
    """
    if isinstance(mix, str):
        mix = {mix: 1.0}
    m = bpy.data.materials.new("m")
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.08
    if bump:
        scale, strength, detail = bump
        at = nodes.new("ShaderNodeTexCoord")
        n = nodes.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = detail
        h = nodes.new("ShaderNodeBump")
        h.inputs["Strength"].default_value = strength
        h.inputs["Distance"].default_value = 0.01
        links.new(at.outputs["Object"], n.inputs["Vector"])
        links.new(n.outputs["Fac"], h.inputs["Height"])
        links.new(h.outputs["Normal"], b.inputs["Normal"])
    _mats.append((m, dict(mix), gloss, glow, coat))
    return m


def _set_pass(i):
    """
    Paints everything for one of the two passes. What is mirrored in something keeps the palette colour it has, so mirrors
    are in both. Lamps and the sky are white, so only the second pass sees those in a mirror.
    """
    scene = bpy.context.scene
    scene.world.cycles_visibility.glossy = i == 1
    for ob in scene.objects:
        if ob.type == "LIGHT":
            ob.visible_glossy = i == 1
    for socket, mix in _fades:
        colour = [0.0, 0.0, 0.0, 1.0]
        for name, part in mix.items():
            p, c = CHANNELS[name]
            if p == i:
                colour[c] = part * ALBEDO
        socket.default_value = colour
    for m, mix, gloss, glow, coat in _mats:
        b = m.node_tree.nodes["Principled BSDF"]
        colour = [0.0, 0.0, 0.0, 1.0]
        for name, part in mix.items():
            p, c = CHANNELS[name]
            if p == i:
                colour[c] = part * ALBEDO
        if glow:
            b.inputs["Base Color"].default_value = (0, 0, 0, 1)
            b.inputs["Emission Color"].default_value = colour
            b.inputs["Emission Strength"].default_value = glow
            b.inputs["Specular IOR Level"].default_value = 0
            continue
        b.inputs["Base Color"].default_value = colour
        b.inputs["Specular IOR Level"].default_value = gloss
        b.inputs["Coat Weight"].default_value = coat


def camera(width, height, pitch=8.0, shift=0.0, distance=40.0, mid=0.0, lens=None):
    """
    Looks straight along +y at a set whose pictures stand beside each other, one unit wide each. It has no vanishing
    point, so every picture of the row is seen from its own front. `pitch` looks down on the tops of things.
    """
    cam = bpy.data.cameras.new("c")
    ob = bpy.data.objects.new("c", cam)
    bpy.context.scene.collection.objects.link(ob)
    p = math.radians(pitch)
    look = np.array([width / 2, mid, shift])
    if lens is None:
        cam.type = "ORTHO"
        cam.ortho_scale = max(width, height)
    else:
        cam.lens = lens
        cam.sensor_width = 36
        distance = width * lens / 36
    ob.location = look + distance * np.array([0, -math.cos(p), math.sin(p)])
    ob.rotation_euler = (math.pi / 2 - p, 0, 0)
    cam.clip_end = 500
    bpy.context.scene.camera = ob
    return ob


def sky(strength=0.6, colour=(1, 1, 1)):
    bg = bpy.context.scene.world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (*colour, 1)
    bg.inputs["Strength"].default_value = strength


def sun(azimuth, height, strength=3.0, soft=3.0):
    """`azimuth` 0 shines from behind the camera, 90 from the right, -90 from the left, 180 towards the camera."""
    light = bpy.data.lights.new("sun", "SUN")
    light.energy = strength
    light.angle = math.radians(soft)
    ob = bpy.data.objects.new("sun", light)
    a, h = math.radians(azimuth), math.radians(height)
    way = np.array([math.sin(a) * math.cos(h), -math.cos(a) * math.cos(h), math.sin(h)])
    ob.rotation_euler = _facing(way)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def fade(low, high, foot, top, glow=1.0):
    """A surface that gives light of its own and goes from one mix to another between two heights, for skies."""
    m = bpy.data.materials.new("fade")
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.clear()
    out, e = nodes.new("ShaderNodeOutputMaterial"), nodes.new("ShaderNodeEmission")
    at, sep = nodes.new("ShaderNodeNewGeometry"), nodes.new("ShaderNodeSeparateXYZ")
    span, mix = nodes.new("ShaderNodeMapRange"), nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    span.interpolation_type = "SMOOTHSTEP"
    span.inputs["From Min"].default_value, span.inputs["From Max"].default_value = foot, top
    links.new(at.outputs["Position"], sep.inputs[0])
    links.new(sep.outputs["Z"], span.inputs["Value"])
    links.new(span.outputs["Result"], mix.inputs["Factor"])
    links.new(mix.outputs["Result"], e.inputs["Color"])
    links.new(e.outputs[0], out.inputs[0])
    e.inputs["Strength"].default_value = glow
    a, b = [s for s in mix.inputs if s.type == "RGBA"]
    _fades.append((a, dict(low) if isinstance(low, dict) else {low: 1.0}))
    _fades.append((b, dict(high) if isinstance(high, dict) else {high: 1.0}))
    return m


class View:
    """Where things have to be to be seen at a place of the picture, `up` from its lower edge, `y` away."""

    def __init__(self, width, height, pitch=8.0, **more):
        self.w, self.h, self.p, self.more = width, height, math.radians(pitch), more
        camera(width, height, pitch, height / 2)

    def z(self, up, y=0.0):
        return self.h / 2 + (up - self.h / 2 - y * math.sin(self.p)) / math.cos(self.p)

    def wall(self, y, mat, more=1.0):
        a, b = self.z(-more, y), self.z(self.h + more, y)
        return mesh("wall", [(-2, y, a), (self.w + 2, y, a), (self.w + 2, y, b), (-2, y, b)], [(0, 1, 2, 3)], mat, False)


def _facing(way):
    from mathutils import Vector

    return Vector([float(v) for v in way]).to_track_quat("Z", "Y").to_euler()


def lamp(at, to, size, power):
    light = bpy.data.lights.new("lamp", "AREA")
    light.energy = power
    light.shape = "RECTANGLE"
    light.size, light.size_y = size if isinstance(size, tuple) else (size, size)
    ob = bpy.data.objects.new("lamp", light)
    ob.location = at
    ob.rotation_euler = _facing(np.array(at, dtype=float) - np.array(to, dtype=float))
    bpy.context.scene.collection.objects.link(ob)
    ob.visible_camera = False
    return ob


def mesh(name, verts, faces, mat, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.update()
    if smooth:
        me.shade_smooth()
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def sheet(name, xs, ys, z, mat):
    """A surface over a grid. `z` takes both coordinates as arrays."""
    gx, gy = np.meshgrid(xs, ys)
    gz = z(gx, gy)
    n, m = gx.shape
    me = bpy.data.meshes.new(name)
    v = np.stack((gx, gy, gz), -1).reshape(-1, 3)
    i = np.arange(n * m).reshape(n, m)
    f = np.stack((i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]), -1).reshape(-1, 4)
    me.vertices.add(len(v))
    me.vertices.foreach_set("co", v.ravel())
    me.loops.add(f.size)
    me.loops.foreach_set("vertex_index", f.ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set("loop_start", np.arange(0, f.size, 4))
    me.update(calc_edges=True)
    me.shade_smooth()
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def bevel(ob, width, segments=6):
    b = ob.modifiers.new("b", "BEVEL")
    b.width, b.segments, b.limit_method = width, segments, "ANGLE"
    ob.data.shade_smooth()
    w = ob.modifiers.new("w", "WEIGHTED_NORMAL")
    w.keep_sharp = False
    return ob


def box(x, y, z, w, d, h, mat, round=0.012, turn=0.0):
    """`x`, `y`, `z` is the middle of its foot."""
    b = bmesh.new()
    bmesh.ops.create_cube(b, size=1)
    bmesh.ops.scale(b, vec=(w, d, h), verts=b.verts)
    bmesh.ops.translate(b, vec=(0, 0, h / 2), verts=b.verts)
    me = bpy.data.meshes.new("box")
    b.to_mesh(me)
    b.free()
    ob = bpy.data.objects.new("box", me)
    ob.data.materials.append(mat)
    ob.location = (x, y, z)
    ob.rotation_euler = (0, 0, math.radians(turn))
    bpy.context.scene.collection.objects.link(ob)
    return bevel(ob, round) if round else ob


def drum(x, y, z, r, h, mat, round=0.012, top=None):
    b = bmesh.new()
    bmesh.ops.create_cone(b, cap_ends=True, segments=160, radius1=r, radius2=r if top is None else top, depth=h)
    bmesh.ops.translate(b, vec=(0, 0, h / 2), verts=b.verts)
    me = bpy.data.meshes.new("drum")
    b.to_mesh(me)
    b.free()
    ob = bpy.data.objects.new("drum", me)
    ob.data.materials.append(mat)
    ob.location = (x, y, z)
    bpy.context.scene.collection.objects.link(ob)
    return bevel(ob, round, 5) if round else ob


def ball(x, y, z, r, mat):
    b = bmesh.new()
    bmesh.ops.create_uvsphere(b, u_segments=128, v_segments=64, radius=r)
    me = bpy.data.meshes.new("ball")
    b.to_mesh(me)
    b.free()
    me.shade_smooth()
    ob = bpy.data.objects.new("ball", me)
    ob.data.materials.append(mat)
    ob.location = (x, y, z)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def slab(points, depth, mat, at=(0, 0, 0), round=0.0, holes=()):
    """An outline in x and z, `depth` thick towards the back. For walls with doors, paper and signs."""
    curve = bpy.data.curves.new("slab", "CURVE")
    curve.dimensions = "2D"
    curve.fill_mode = "BOTH"
    curve.extrude = depth / 2
    curve.bevel_depth = round
    curve.bevel_resolution = 3
    for line in (points, *holes):
        s = curve.splines.new("POLY")
        s.points.add(len(line) - 1)
        for p, (x, z) in zip(s.points, line):
            p.co = (x, z, 0, 1)
        s.use_cyclic_u = True
    ob = bpy.data.objects.new("slab", curve)
    ob.data.materials.append(mat)
    ob.rotation_euler = (math.pi / 2, 0, 0)
    ob.location = (at[0], at[1] + depth / 2, at[2])
    bpy.context.scene.collection.objects.link(ob)
    return ob


def tube(points, r, mat, closed=False):
    curve = bpy.data.curves.new("tube", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = r
    curve.bevel_resolution = 16
    curve.resolution_u = 24
    curve.use_fill_caps = True
    s = curve.splines.new("NURBS")
    s.points.add(len(points) - 1)
    for p, c in zip(s.points, points):
        p.co = (*c, 1)
    s.use_endpoint_u = not closed
    s.use_cyclic_u = closed
    s.order_u = 4
    ob = bpy.data.objects.new("tube", curve)
    ob.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def leaf(length, width, mat, at, turn=(0, 0, 0), bend=0.5, curl=0.25, kind="plain", seed=0, stalk=0.0):
    """A leaf that grows along +x from `at`, bent down along its length and up at its sides."""
    n = Noise(100 + seed)
    u, v = np.meshgrid(np.linspace(0, 1, 120), np.linspace(-1, 1, 49))
    half = {
        "plain": np.sin(np.pi * u**0.72) ** 0.85,
        "round": np.sqrt(np.clip(1 - (2 * u - 1) ** 2, 0, 1)) ** 0.9,
        "blade": np.sin(np.pi * u**0.5) ** 0.6 * (1 - u) ** 0.35 * 1.25,
    }[kind]
    y = v * half * width / 2
    # Side veins run towards the tip.
    vein = np.abs(((u * 11 - np.abs(v) * 1.5) % 1) - 0.5) * 2
    lift = curl * width * (np.abs(v) ** 1.6) * half + 0.012 * length * np.sin(np.pi * vein / 2) * np.abs(v) * half
    lift = lift + 0.03 * length * n(u * 3 + 5, v * 1.2)
    a = u * bend
    x = length * (np.sin(a) / bend if bend else u)
    z = -length * ((1 - np.cos(a)) / bend if bend else 0 * u) + lift
    pts = np.stack((x, y, z), -1)
    m, k = u.shape
    i = np.arange(m * k).reshape(m, k)
    f = np.stack((i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]), -1).reshape(-1, 4)
    ob = mesh("leaf", pts.reshape(-1, 3), f, mat)
    ob.location = at
    ob.rotation_euler = [math.radians(t) for t in turn]
    t = ob.modifiers.new("t", "SOLIDIFY")
    t.thickness = 0.004
    return ob


class Noise:
    """Smooth noise with a fixed seed, over arrays."""

    def __init__(self, seed):
        self.t = np.random.default_rng(seed).random((256, 256)) * 2 - 1

    def __call__(self, x, y=0.0):
        x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float))
        i, j = np.floor(x).astype(int), np.floor(y).astype(int)
        u, v = x - i, y - j
        u, v = u * u * u * (u * (u * 6 - 15) + 10), v * v * v * (v * (v * 6 - 15) + 10)
        g = lambda a, b: self.t[a % 256, b % 256]
        return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v

    def many(self, x, y=0.0, octaves=4, fall=0.5):
        return sum(self(x * 2**o + 17 * o, y * 2**o + 31 * o) * fall**o for o in range(octaves))


def render(path, width, height, samples, i, front=None, alone=False):
    """
    One pass to an EXR. `front` None draws everything. True draws only what is marked `front`, on nothing, False only the
    rest: the others still throw their shadows and light.
    """
    scene = bpy.context.scene
    _set_pass(i)
    for ob in scene.objects:
        if ob.type in ("MESH", "CURVE") and not ob.get("unseen"):
            ob.visible_camera = front is None or bool(ob.get("front")) == front
            # What stands in front throws its shadow on the back only where it says so.
            if front is False and ob.get("front") and not ob.get("shades"):
                ob.visible_shadow = ob.visible_diffuse = False
            elif ob.get("front"):
                ob.visible_shadow = ob.visible_diffuse = True
    scene.render.film_transparent = front is True or alone
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.resolution_percentage = 100
    scene.cycles.samples = samples
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def pixels(path):
    """Rows from the top."""
    im = bpy.data.images.load(path)
    im.colorspace_settings.name = "Non-Color"
    w, h = im.size
    a = np.empty(w * h * 4, dtype=np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[::-1]
