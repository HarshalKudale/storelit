"""
Single objects, each in a square of its own with its shadow, to be laid anywhere on a picture. The light comes from the
upper left, as in the sets. `about` says what each is, for whoever chooses one.
"""
import math

import bpy
import numpy as np
import stage as s

T = np.linspace


def arc(cx, cy, r, a, b, n=40, ry=None):
    t = np.radians(T(a, b, n))
    return [(cx + r * math.cos(q), cy + (ry or r) * math.sin(q)) for q in t]


def spline(points, n=14, closed=True):
    """A smooth line through points."""
    p = np.array(points, float)
    m = len(p)
    out = []
    for i in range(m if closed else m - 1):
        a, b, c, d = (p[(i + k) % m] if closed else p[min(max(i + k, 0), m - 1)] for k in (-1, 0, 1, 2))
        for t in T(0, 1, n, endpoint=False):
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3)))
    return out


def rounded(w, h, r, cx=0.0, cy=0.0):
    pts = []
    for x, y, a in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        pts += arc(cx + x, cy + y, r, a, a + 90, 12)
    return pts


RUBBER = dict(rough=0.34, gloss=0.28, coat=0.3)


def rubber(mix, **more):
    return s.paint(mix, **{**RUBBER, **more})


def inside(line, x, z):
    """Which of the points lie within an outline."""
    p = np.array(line)
    q = np.roll(p, -1, 0)
    hit = np.zeros(x.shape, bool)
    for (x0, z0), (x1, z1) in zip(p, q):
        if z0 != z1:
            hit ^= ((z0 > z) != (z1 > z)) & (x < (x1 - x0) * (z - z0) / (z1 - z0) + x0)
    return hit


def membrane(outline, holes, n=150):
    """How far a sheet of rubber held at an outline rises when air is blown in under it, and where to read it."""
    p = np.array(outline)
    low, high = p.min(0) - 0.02, p.max(0) + 0.02
    step = float((high - low).max()) / n
    xs, zs = np.arange(low[0], high[0] + step, step), np.arange(low[1], high[1] + step, step)
    gx, gz = np.meshgrid(xs, zs)
    on = inside(outline, gx, gz)
    for h in holes:
        on &= ~inside(h, gx, gz)
    u = np.zeros(gx.shape)
    # Relaxed a little too far each time, which settles much sooner.
    odd = (np.add.outer(np.arange(len(zs)), np.arange(len(xs))) % 2).astype(bool)
    for _ in range(420):
        for half in (odd, ~odd):
            around = np.zeros_like(u)
            around[1:-1, 1:-1] = (u[:-2, 1:-1] + u[2:, 1:-1] + u[1:-1, :-2] + u[1:-1, 2:] + step * step) / 4
            now = on & half
            u[now] += 1.94 * (around[now] - u[now])

    def read(x, z):
        i, j = np.clip((x - low[0]) / step, 0, len(xs) - 1.001), np.clip((z - low[1]) / step, 0, len(zs) - 1.001)
        a, b = i.astype(int), j.astype(int)
        f, g = i - a, j - b
        return (u[b, a] * (1 - f) + u[b, a + 1] * f) * (1 - g) + (u[b + 1, a] * (1 - f) + u[b + 1, a + 1] * f) * g

    return read


def puff(outline, mat, depth=0.2, soften=26, holes=(), y=0.0, voxel=0.011, air=1.7):
    """Blown up like a balloon from its outline. `depth` is its thickness at the edge before that, `air` how full it is."""
    ob = s.slab(outline, depth, mat, (0, y, 0), 0, list(holes))
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    new = bpy.data.objects.new("puff", me)
    new.location, new.rotation_euler = ob.location, ob.rotation_euler
    bpy.data.objects.remove(ob)
    bpy.context.scene.collection.objects.link(new)
    r = new.modifiers.new("r", "REMESH")
    r.mode, r.voxel_size, r.use_smooth_shade = "VOXEL", voxel, True
    m = new.modifiers.new("m", "SMOOTH")
    m.factor, m.iterations = 0.5, soften
    bpy.context.view_layer.update()
    done = bpy.data.meshes.new_from_object(new.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    new.modifiers.clear()
    new.data = done
    v = np.empty(len(done.vertices) * 3, np.float32)
    done.vertices.foreach_get("co", v)
    v = v.reshape(-1, 3)
    # The outline lies in x and y here, and z is its thickness.
    rise = np.sqrt(np.clip(membrane(outline, holes)(v[:, 0], v[:, 1]), 0, None)) * air
    v[:, 2] *= 0.42 + rise / (depth / 2)
    done.vertices.foreach_set("co", v.ravel())
    done.update()
    done.shade_smooth()
    d = new.modifiers.new("d", "SMOOTH")
    d.factor, d.iterations = 0.5, 6
    e = new.modifiers.new("e", "SUBSURF")
    e.levels = e.render_levels = 1
    if not done.materials:
        done.materials.append(mat)
    return new


def paperish(mix):
    return s.paint(mix, rough=1.0, bump=(240, 0.2, 8))


# ---- signs of paper


def sign():
    """A paper sign that hangs on two threads, empty, for words."""
    p = paperish({"white": 0.97, "ground": 0.03})
    s.slab(rounded(1.7, 0.86, 0.05), 0.012, p, (0, -0.05, -0.06), 0.002)
    for x in (-0.6, 0.6):
        s.box(x, -0.052, 0.33, 0.004, 0.004, 1.2, s.paint({"ink": 0.6, "ground": 0.4}), 0)
        s.slab(arc(x, 0.33, 0.016, 0, 360, 24), 0.004, s.paint({"ink": 0.5, "ground": 0.5}), (0, -0.064, 0))
    return 2.0, 1.12


def note():
    """A square paper note with one corner turned up, empty, for words."""
    p = paperish({"accent": 1.0})
    n = 60
    gx, gz = np.meshgrid(T(-0.44, 0.44, n), T(-0.44, 0.44, n))
    away = np.clip((gx - gz - 0.46) / 0.42, 0, 1)
    lift = 0.012 + 0.16 * away**1.7 + 0.02 * np.clip(-gz + 0.1, 0, 1) ** 2
    ob = s.mesh("note", np.stack((gx - 0.05 * away**2, -lift, gz + 0.05 * away**2), -1).reshape(-1, 3), [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(n - 1) for j in range(n - 1)], p)
    ob.modifiers.new("t", "SOLIDIFY").thickness = 0.003
    return 1.1, 1.1


def tape():
    """A strip of paper tape, to seem to hold something."""
    g = np.random.default_rng(3)
    edge = [(x, z + 0.0) for x, z in zip(-0.44 + 0.012 * g.random(9) * np.array([1, 0] * 4 + [1]), T(-0.1, 0.1, 9))]
    right = [(0.44 - 0.012 * r * k, z) for r, k, z in zip(g.random(9), [1, 0] * 4 + [1], T(0.1, -0.1, 9))]
    s.slab((edge + right)[::-1], 0.003, paperish({"accent": 0.8, "white": 0.2}), (0, -0.006, 0), 0.0005)
    return 1.0, 0.3


def ticket():
    """A paper ticket with a torn-off edge, empty, for words."""
    pts = [(-0.8, -0.34), (0.8, -0.34)] + arc(0.8, 0, 0.1, 270, 90, 24) + [(0.8, 0.34), (-0.8, 0.34)] + arc(-0.8, 0, 0.1, 90, -90, 24)
    s.slab(pts, 0.012, paperish({"accent": 1.0}), (0, -0.03, 0), 0.002)
    for z in T(-0.29, 0.29, 12):
        s.slab(arc(0.44, z, 0.011, 0, 360, 16), 0.002, s.paint({"ink": 0.5, "accent": 0.4}), (0, -0.04, 0))
    return 1.84, 0.92


def ribbon():
    """A paper ribbon with folded ends, empty, for words."""
    s.slab([(-0.72, -0.17), (0.72, -0.17), (0.72, 0.17), (-0.72, 0.17)], 0.01, paperish("accent"), (0, -0.05, 0), 0.002)
    for k in (-1, 1):
        end = [(0.56 * k, -0.27), (0.98 * k, -0.27), (0.86 * k, -0.1), (0.98 * k, 0.07), (0.56 * k, 0.07)]
        s.slab(end if k > 0 else end[::-1], 0.01, paperish({"accent": 0.82, "ink": 0.18}), (0, -0.02, 0), 0.002)
        fold = [(0.56 * k, -0.27), (0.72 * k, -0.17), (0.56 * k, -0.17)]
        s.slab(fold if k > 0 else fold[::-1], 0.01, paperish({"accent": 0.55, "ink": 0.45}), (0, -0.034, 0))
    return 2.12, 0.72


def paper_sun():
    """A sun of cut paper, sheet on sheet."""
    for i, (r, m) in enumerate(((0.46, {"accent": 0.35, "white": 0.65}), (0.36, {"accent": 0.65, "white": 0.35}), (0.25, "accent"))):
        s.slab(arc(0, 0, r, 0, 360, 160)[:-1], 0.01, paperish(m), (0, -0.04 - 0.05 * i, 0), 0.002)
    return 1.1, 1.1


def paper_cloud():
    """A cloud of cut paper."""
    lumps = [(-0.34, 0.0, 0.17), (-0.1, 0.08, 0.25), (0.17, 0.04, 0.21), (0.37, -0.01, 0.14)]
    g = T(-0.51, 0.51, 300)
    top = np.zeros_like(g)
    for cx, cz, r in lumps:
        top = np.maximum(top, np.where(np.abs(g - cx) < r, cz + np.sqrt(np.clip(r * r - (g - cx) ** 2, 0, None)), 0))
    s.slab([(a, b - 0.14) for a, b in zip(g, top)] + [(0.5, -0.17), (-0.5, -0.17)], 0.012, paperish({"white": 0.96, "ground": 0.04}), (0, -0.09, 0), 0.002)
    return 1.24, 0.72


# ---- blown up


def heart():
    """A blown-up heart."""
    t = T(0, 2 * math.pi, 120, endpoint=False)
    puff([(0.026 * 16 * math.sin(q) ** 3, 0.026 * (13 * math.cos(q) - 5 * math.cos(2 * q) - 2 * math.cos(3 * q) - math.cos(4 * q)) + 0.05) for q in t], rubber("accent"), 0.24)
    return 1.15, 1.15


def star():
    """A blown-up star."""
    pts = [((0.45 if i % 2 == 0 else 0.235) * math.cos(math.radians(90 + i * 36)), (0.45 if i % 2 == 0 else 0.235) * math.sin(math.radians(90 + i * 36)) - 0.02) for i in range(10)]
    puff(pts, rubber("accent"), 0.24, 30)
    return 1.15, 1.15


def tick():
    """A check mark on a disc."""
    s.drum(0, 0, 0, 0.43, 0.16, rubber("accent"), 0.07).rotation_euler = (math.pi / 2, 0, 0)
    line = [(-0.2, 0.0), (-0.055, -0.145), (0.215, 0.15)]
    s.tube([(line[0][0], -0.2, line[0][1])] * 2 + [(line[1][0], -0.2, line[1][1])] * 3 + [(line[2][0], -0.2, line[2][1])] * 2, 0.05, rubber("white"))
    return 1.15, 1.15


def bolt():
    """A blown-up bolt of lightning."""
    puff([(0.08, 0.46), (-0.28, -0.06), (-0.03, -0.06), (-0.1, -0.46), (0.28, 0.1), (0.04, 0.1), (0.2, 0.46)][::-1], rubber("accent"), 0.22, 18)
    return 1.15, 1.15


def drop():
    """A drop of water."""
    pts = spline([(0, 0.47), (0.17, 0.14), (0.29, -0.13), (0.2, -0.37), (0, -0.45), (-0.2, -0.37), (-0.29, -0.13), (-0.17, 0.14)])
    puff(pts, rubber("accent", rough=0.12, coat=1.0), 0.3, 24)
    return 1.15, 1.15


def flame():
    """A flame."""
    out = spline([(0.04, 0.48), (0.1, 0.26), (0.27, 0.04), (0.3, -0.2), (0.16, -0.42), (-0.08, -0.45), (-0.29, -0.28), (-0.29, -0.02), (-0.2, 0.12), (-0.13, 0.02), (-0.08, 0.2)])
    puff(out, rubber("accent"), 0.16, 12, air=1.5)
    puff(spline([(0.03, 0.02), (0.13, -0.16), (0.11, -0.33), (0, -0.39), (-0.11, -0.33), (-0.11, -0.17)]), rubber({"accent": 0.2, "white": 0.8}), 0.1, 8, y=-0.2, air=1.2)
    return 1.15, 1.15


def bubble():
    """A speech bubble with three dots."""
    pts = rounded(0.88, 0.62, 0.24, 0, 0.08)
    # The tail goes in at the lower left.
    i = min(range(len(pts)), key=lambda k: math.hypot(pts[k][0] + 0.2, pts[k][1] + 0.23))
    puff(pts[:i] + [(-0.24, -0.25), (-0.31, -0.45), (-0.06, -0.25)] + pts[i + 1 :], rubber("accent"), 0.18, 16, air=1.0)
    for x in (-0.19, 0, 0.19):
        s.ball(x, -0.19 - 0.02 * (x == 0), 0.08, 0.06, rubber("white"))
    return 1.15, 1.15


def bell():
    """A bell with its clapper."""
    out = spline([(0, 0.36), (0.16, 0.3), (0.24, 0.12), (0.27, -0.1), (0.38, -0.24), (0.3, -0.29), (0, -0.29), (-0.3, -0.29), (-0.38, -0.24), (-0.27, -0.1), (-0.24, 0.12), (-0.16, 0.3)])
    s.ball(0, 0.02, -0.32, 0.1, rubber({"accent": 0.6, "ink": 0.25}))
    puff(out, rubber("accent"), 0.3, 14)
    s.ball(0, -0.02, 0.4, 0.055, rubber("accent"))
    return 1.15, 1.15


def pin():
    """A map pin."""
    out = [(0.02, -0.46), (-0.02, -0.46)] + arc(0, 0.12, 0.31, 215, -35, 90)
    puff(out, rubber("accent"), 0.2, 14, [arc(0, 0.13, 0.125, 360, 0, 50)[:-1]], air=1.4)
    puff(arc(0, 0.13, 0.15, 0, 360, 50)[:-1], rubber("white"), 0.1, 6, air=0.6)
    return 1.15, 1.15


def lock():
    """A closed lock."""
    s.tube([(-0.17, 0, -0.02), (-0.17, 0, 0.18)] + [(x, 0, z) for x, z in arc(0, 0.22, 0.17, 170, 10, 9)] + [(0.17, 0, 0.18), (0.17, 0, -0.02)], 0.055, rubber({"white": 0.85, "ground": 0.15}))
    puff(rounded(0.64, 0.5, 0.12, 0, -0.18), rubber("accent"), 0.24, 14, air=0.8)
    ink = rubber("ink")
    s.ball(0, -0.2, -0.14, 0.058, ink)
    s.tube([(0, -0.215, -0.14)] * 2 + [(0, -0.195, -0.27)] * 2, 0.024, ink)
    return 1.15, 1.15


def moon():
    """A crescent moon."""
    out = arc(0, 0, 0.42, 60, 300, 70) + arc(0.2, 0, 0.36, 285, 75, 60)[::1]
    puff(out[::-1], rubber("accent"), 0.24, 14)
    return 1.15, 1.15


def clock():
    """A round clock."""
    ring = [(0.385 * math.cos(q), -0.05, 0.385 * math.sin(q)) for q in T(0, 2 * math.pi, 48, endpoint=False)]
    s.tube(ring, 0.075, rubber("accent"), True)
    s.drum(0, 0.02, 0, 0.39, 0.06, s.paint({"white": 0.95, "ground": 0.05}, 0.6), 0.01).rotation_euler = (math.pi / 2, 0, 0)
    for a, r, w in ((90, 0.23, 0.022), (-30, 0.16, 0.022)):
        q = math.radians(a)
        s.tube([(0, -0.08, 0)] * 2 + [(r * math.cos(q), -0.08, r * math.sin(q))] * 2, w, rubber("ink"))
    s.ball(0, -0.09, 0, 0.035, rubber("ink"))
    return 1.15, 1.15


def calendar():
    """A calendar page with rings and a marked day."""
    flat = lambda pts, d, m, y, r: s.slab(pts, d, m, (0, y, 0), r)
    flat(rounded(0.72, 0.68, 0.08, 0, -0.04), 0.1, rubber({"white": 0.95, "ground": 0.05}, rough=0.55, coat=0.1), 0, 0.035)
    flat([(-0.36, 0.13)] + arc(-0.28, 0.22, 0.08, 180, 90, 12) + arc(0.28, 0.22, 0.08, 90, 0, 12) + [(0.36, 0.13)], 0.11, rubber("accent"), -0.012, 0.035)
    for x in (-0.2, 0.2):
        s.tube([(x, -0.06, 0.22), (x, -0.13, 0.28), (x, -0.06, 0.41), (x, 0.06, 0.38)], 0.028, rubber("ink"))
    for i in range(4):
        for j in range(3):
            hot = (i, j) == (2, 1)
            flat(rounded(0.075, 0.075, 0.02, -0.24 + i * 0.16, 0.0 - j * 0.145), 0.02, rubber("accent" if hot else {"white": 0.4, "alt": 0.45}), -0.06, 0.012)
    return 1.15, 1.15


def magnifier():
    """A magnifying glass."""
    ring = [(0.29 * math.cos(q) - 0.09, 0, 0.29 * math.sin(q) + 0.09) for q in T(0, 2 * math.pi, 40, endpoint=False)]
    s.tube(ring, 0.058, rubber("accent"), True)
    s.tube([(0.16, 0, -0.16)] * 2 + [(0.4, 0, -0.4)] * 2, 0.075, rubber("ink"))
    s.slab(arc(-0.09, 0.09, 0.27, 0, 360, 80)[:-1], 0.02, s.paint({"white": 0.75, "alt": 0.15}, 0.05, 1.0, coat=1.0), (0, 0.0, 0))
    return 1.15, 1.15


def gear():
    """A gear wheel."""
    pts = []
    for i in range(8):
        for d, r in ((-15, 0.32), (-9.5, 0.44), (9.5, 0.44), (15, 0.32)):
            q = math.radians(i * 45 + d)
            pts.append((r * math.cos(q), r * math.sin(q)))
    puff(pts, rubber("accent"), 0.2, 9, [arc(0, 0, 0.15, 360, 0, 40)[:-1]], air=1.3)
    return 1.15, 1.15


def bars():
    """Three bars of a chart, each higher than the last."""
    for i, (h, m) in enumerate(((0.36, {"accent": 0.45, "white": 0.5}), (0.58, "alt"), (0.84, "accent"))):
        puff(rounded(0.24, h, 0.09, -0.28 + i * 0.28, -0.42 + h / 2), rubber(m), 0.18, 10, air=1.2)
    return 1.15, 1.15


def play():
    """A play button."""
    s.drum(0, 0, 0, 0.43, 0.16, rubber("accent"), 0.07).rotation_euler = (math.pi / 2, 0, 0)
    puff([(-0.12, 0.2), (0.22, 0), (-0.12, -0.2)][::-1], rubber("white"), 0.1, 10, y=-0.21, air=1.0)
    return 1.15, 1.15


def music():
    """Two notes with a beam."""
    m = rubber("accent")
    for x, z in ((-0.23, -0.3), (0.27, -0.22)):
        ob = s.ball(x, 0, z, 0.15, m)
        ob.scale, ob.rotation_euler = (1.1, 0.75, 0.82), (0, math.radians(-18), 0)
    s.tube([(-0.1, 0, -0.28)] * 2 + [(-0.1, 0, 0.3)] * 2, 0.04, m)
    s.tube([(0.4, 0, -0.2)] * 2 + [(0.4, 0, 0.38)] * 2, 0.04, m)
    puff([(-0.14, 0.2), (0.44, 0.28), (0.44, 0.45), (-0.14, 0.37)], m, 0.1, 8, air=0.9)
    return 1.15, 1.15


def camera():
    """A camera."""
    body = [(-0.44, -0.3), (0.44, -0.3), (0.44, 0.22), (0.2, 0.22), (0.12, 0.34), (-0.12, 0.34), (-0.2, 0.22), (-0.44, 0.22)]
    puff(body, rubber({"white": 0.92, "ground": 0.08}), 0.22, 16, air=0.7)
    turn = lambda ob: setattr(ob, "rotation_euler", (math.pi / 2, 0, 0))
    turn(s.drum(0, -0.12, -0.03, 0.215, 0.14, rubber("accent"), 0.03))
    turn(s.drum(0, -0.2, -0.03, 0.15, 0.08, rubber("ink", rough=0.2), 0.012))
    lens = s.ball(0, -0.255, -0.03, 0.115, rubber({"ink": 0.85, "alt": 0.15}, rough=0.05, coat=1.0))
    lens.scale = (1, 0.4, 1)
    s.ball(0.3, -0.17, 0.11, 0.035, rubber("accent"))
    return 1.15, 1.15


def cart():
    """A shopping bag."""
    s.tube([(-0.14, -0.02, 0.1), (-0.14, -0.02, 0.28)] + [(x, -0.02, z) for x, z in arc(0, 0.28, 0.14, 165, 15, 7)] + [(0.14, -0.02, 0.28), (0.14, -0.02, 0.1)], 0.026, rubber("ink"))
    puff([(-0.36, -0.44), (0.36, -0.44), (0.31, 0.22), (-0.31, 0.22)], rubber("accent"), 0.22, 14, air=1.1)
    return 1.15, 1.15


def coin():
    """A thick coin, turned a little."""
    m = rubber("accent", rough=0.25, gloss=0.8)
    rot = (math.radians(68), math.radians(0), math.radians(-24))
    way = np.array(__import__("mathutils").Euler(rot).to_matrix() @ __import__("mathutils").Vector((0, 0, 1)))
    for r, h, at, mat, soft in ((0.43, 0.12, -0.06, m, 0.03), (0.33, 0.02, 0.055, rubber({"accent": 0.72, "ink": 0.12}, rough=0.3, gloss=0.8), 0.006), (0.29, 0.02, 0.066, m, 0.008)):
        ob = s.drum(0, 0, 0, r, h, mat, soft)
        ob.location, ob.rotation_euler = [float(v) for v in way * at], rot
    return 1.15, 1.15


def gift():
    """A wrapped present."""
    s.box(0, 0, -0.44, 0.7, 0.6, 0.56, rubber("accent"), 0.04)
    s.box(0, 0, 0.09, 0.8, 0.68, 0.15, rubber("accent"), 0.035)
    s.box(0, -0.02, -0.44, 0.13, 0.66, 0.7, rubber({"white": 0.95}), 0.02)
    for k in (-1, 1):
        s.tube([(0, 0, 0.24), (0.1 * k, 0, 0.42), (0.27 * k, 0, 0.44), (0.27 * k, 0, 0.28), (0, 0, 0.24)], 0.04, rubber({"white": 0.95}))
    return 1.2, 1.2


# ---- objects


def ball():
    """A shining ball."""
    s.ball(0, -0.2, 0, 0.42, rubber("accent"))
    return 1.15, 1.15


def ring():
    """A thick shining ring, turned."""
    t = T(0, 2 * math.pi, 48, endpoint=False)
    ob = s.tube([(0.3 * math.cos(q), 0, 0.3 * math.sin(q)) for q in t], 0.115, rubber("accent"), True)
    ob.rotation_euler = (math.radians(28), math.radians(10), math.radians(34))
    return 1.15, 1.15


def cube():
    """A cube with soft edges, turned."""
    ob = s.box(0, 0, 0, 0.5, 0.5, 0.5, rubber("accent"), 0.06)
    ob.data.transform(__import__("mathutils").Matrix.Translation((0, 0, -0.25)))
    ob.rotation_euler = (math.radians(28), math.radians(16), math.radians(38))
    return 1.15, 1.15


def spring():
    """A shining coil."""
    s.tube([(0.2 * math.cos(q) , 0.2 * math.sin(q), -0.36 + 0.72 * q / (8 * math.pi)) for q in T(0, 8 * math.pi, 90)], 0.052, rubber("accent")).rotation_euler = (math.radians(12), math.radians(32), 0)
    return 1.15, 1.15


def petals():
    """A flower with six petals."""
    m = rubber("accent", rough=0.5, coat=0.15)
    for i in range(6):
        q = math.radians(i * 60 + 30)
        puff([(0.25 * math.cos(q) + 0.17 * math.cos(p), 0.25 * math.sin(q) + 0.17 * math.sin(p)) for p in T(0, 2 * math.pi, 40, endpoint=False)], m, 0.1, 8, y=0.03 * (i % 2), air=1.0)
    s.ball(0, -0.09, 0, 0.13, rubber({"white": 0.75, "accent": 0.2}, rough=0.6))
    return 1.15, 1.15


def sprig():
    """A sprig with round leaves."""
    green = s.paint({"alt": 0.85, "white": 0.12}, 0.45, 0.4)
    way = lambda t: (-0.16 + 0.34 * t * t, -0.48 + 0.84 * t)
    for i in range(5):
        t = i / 5 + 0.05
        px, pz = way(t)
        a = 90 - math.degrees(math.atan2(0.68 * t, 0.84))
        for side in (-1, 1):
            s.leaf(0.33 * (1 - 0.35 * t), 0.17 * (1 - 0.3 * t), green, (px, -0.08 - 0.004 * i, pz), (90, -(a + side * (62 - 18 * t)), 0), 0.35, 0.14, "round", i)
    s.leaf(0.2, 0.11, green, (*way(1.0)[:1], -0.09, way(1.0)[1]), (90, -56, 0), 0.3, 0.14, "round", 9)
    s.tube([(way(t)[0], -0.075, way(t)[1]) for t in T(0, 1, 7)], 0.008, green)
    return 1.05, 1.15


def big_leaf():
    """One large leaf with veins."""
    s.leaf(1.18, 0.62, s.paint({"alt": 0.95, "white": 0.05}, 0.42, 0.45), (-0.4, -0.24, -0.4), (90, -46, 0), 0.3, 0.12, "plain", 4)
    return 1.15, 1.15


def pebbles():
    """Three smooth stones, one on the other."""
    g = s.Noise(9)
    m = s.paint({"ground": 0.75, "ink": 0.25}, 0.6, 0.3, bump=(60, 0.15, 6))
    m2 = s.paint({"alt": 0.8, "white": 0.15}, 0.6, 0.3, bump=(60, 0.15, 6))
    for x, z, rx, rz, q in ((0, -0.3, 0.42, 0.16, m), (0.02, -0.03, 0.31, 0.13, m2), (-0.02, 0.19, 0.2, 0.1, m)):
        ob = s.ball(x, 0, z, 1.0, q)
        ob.scale = (rx, rx * 0.8, rz)
        ob.rotation_euler = (0, math.radians(3 * (1 if x > 0 else -1)), 0)
    return 1.2, 1.1


def pencil():
    """A pencil, lying at a slant."""
    r, q = 0.05, math.radians(48)
    at = lambda d: (d * math.cos(q), -r, d * math.sin(q))
    for a, b, r0, r1, m in [(-0.42, 0.34, r, r, rubber("accent")), (0.34, 0.49, r, r * 0.32, s.paint({"white": 0.75, "accent": 0.12, "ground": 0.13})), (0.49, 0.54, r * 0.32, 0.001, s.paint("ink")), (-0.48, -0.42, r * 1.02, r * 1.02, s.paint({"white": 0.8}, 0.25, 1.0)), (-0.54, -0.48, r, r * 0.95, s.paint({"accent": 0.4, "white": 0.6}))]:
        ob = s.drum(0, 0, 0, r0, b - a, m, 0, r1)
        ob.location, ob.rotation_euler = at(a), (0, math.pi / 2 - q, 0)
    return 1.05, 1.05


def plinth():
    """A round step to stand something on, seen from the front."""
    s.drum(0, 0, -0.16, 0.86, 0.2, s.paint({"ground": 0.85, "white": 0.15}, 0.9, bump=(26, 0.12, 6)), 0.02)
    return 2.0, 0.62


ALL = [sign, note, tape, ticket, ribbon, paper_sun, paper_cloud, heart, star, tick, bolt, drop, flame, bubble, bell, pin, lock, moon, clock, calendar, magnifier, gear, bars, play, music, camera, cart, coin, gift, ball, ring, cube, spring, petals, sprig, big_leaf, pebbles, pencil, plinth]
# What lies on a surface throws its shadow right beside it. The others float before it.
FLAT = {"note", "tape", "pencil", "sprig", "big_leaf"}
HUNG = {"sign", "ticket", "ribbon", "paper_sun", "paper_cloud"}


def studio(make):
    """One thing before a wall that only catches its shadow."""
    w, h = make()
    name = make.__name__
    white = bpy.data.materials.new("white")
    white.use_nodes = True
    white.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.8, 0.8, 0.8, 1)
    if name == "plinth":
        s.camera(w, h, pitch=9)
        floor = s.mesh("floor", [(-9, -9, -0.16), (9, -9, -0.16), (9, 9, -0.16), (-9, 9, -0.16)], [(0, 1, 2, 3)], white, False)
    else:
        s.camera(w, h, pitch=0)
        back = 0.0 if name in FLAT else 0.02 if name in HUNG else 0.17
        floor = s.mesh("wall", [(-9, back, -9), (9, back, -9), (9, back, 9), (-9, back, 9)], [(0, 1, 2, 3)], white, False)
    bpy.context.scene.camera.location.x -= w / 2
    floor.is_shadow_catcher = True
    floor.name = "catcher"
    if name in FLAT | HUNG or name == "plinth":
        s.sky(0.5)
        s.sun(-42, 46, 2.9, 3)
    else:
        s.sky(0.36)
        s.sun(-38, 50, 1.75, 10)
        s.lamp((-2.2, -3.2, 3.0), (0, 0, 0), (1.5, 1.0), 60)
        s.lamp((2.6, -2.4, 0.4), (0, 0, 0), (0.5, 1.8), 18)
    return w, h
