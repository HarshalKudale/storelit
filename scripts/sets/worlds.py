"""The sets. Each builds one, seen from its front, eight pictures wide. `up` is measured from the picture's lower edge."""
import math

import numpy as np
import stage as s

W, H = 8.0, 2.18


def front(*things):
    for t in things:
        t["front"] = True
    return things


def stands(x, y, blur, strength, floor):
    """The shadow that a device throws here, for the app: where its far end falls, how soft and how dark it is."""
    return {"x": x, "y": y, "blur": blur, "strength": strength, "floor": floor}


def circle(x, z, r, n=192):
    t = np.linspace(0, 2 * math.pi, n + 1)[:-1]
    return np.stack((x + r * np.cos(t), z + r * np.sin(t)), 1)


def dunes():
    """Sand to the horizon under a large, low sun."""
    v = s.View(W, H, 9, foot=0.26, cast=stands(0.75, -0.1, 0.03, 0.42, True))
    n = s.Noise(3)
    s.sky(0.5)
    s.sun(-68, 17, 4.0, 1.6)
    v.wall(30, s.fade({"ground": 0.55, "white": 0.45}, {"ground": 1.0}, v.z(0.95, 30), v.z(1.75, 30), 1.0))
    disc = s.fade({"accent": 0.72, "white": 0.28}, {"accent": 1.0}, v.z(0.9, 28), v.z(1.5, 28), 1.05)
    s.slab(circle(0, 0, 0.56), 0.01, disc, (1.95, 28, v.z(1.24, 28)))
    small = s.fade({"ground": 0.5, "white": 0.5}, {"ground": 0.75, "white": 0.25}, v.z(1.4, 28), v.z(1.7, 28), 1.0)
    s.slab(circle(0, 0, 0.16), 0.01, small, (6.32, 28, v.z(1.5, 28)))

    def dune(x, y, f, seed, sharp=0.72):
        """Crests that wind along, a long slope in the wind and a short one in its lee."""
        k = s.Noise(seed)
        phase = x * f + y * 0.55 * f + 0.55 * k.many(x * 0.45, y * 0.35, 2) + 40
        p = phase - np.floor(phase)
        return np.where(p < sharp, 0.5 - 0.5 * np.cos(np.pi * (p / sharp) ** 1.25), (np.clip(1 - p, 0, 1) / (1 - sharp)) ** 1.35)

    def ripple(x, y):
        w = 0.35 * n.many(x * 2.2, y * 2.2, 2)
        soft = np.clip(0.55 + 0.9 * n(x * 1.7 + 9, y * 1.7), 0, 1)
        return 0.0011 * soft * np.sin((x * 0.75 + y * 0.35 + w * 0.22) * 2 * math.pi * 30)

    rows = [
        # y from, y to, where its foot is seen, height, waves, seed, mix
        (19, 27, 0.98, 0.22, 0.36, 11, {"alt": 0.25, "ground": 0.5, "white": 0.25}),
        (12, 18, 0.80, 0.34, 0.31, 23, {"alt": 0.6, "ground": 0.4}),
        (5, 11, 0.55, 0.36, 0.26, 37, {"alt": 0.92, "ground": 0.08}),
        (-3.2, 4.4, 0.16, 0.30, 0.2, 52, {"alt": 1.0}),
    ]
    for i, (y0, y1, foot, tall, f, seed, mix) in enumerate(rows):
        def z(x, y, y0=y0, y1=y1, foot=foot, tall=tall, f=f, seed=seed, i=i):
            edge = np.clip((y - y0) / (y1 - y0), 0, 1)
            swell = np.sin(np.pi * edge**0.8) ** 0.8
            h = dune(x, y * 0.5, f, seed) * tall * swell * (0.75 + 0.35 * s.Noise(seed + 1)(x * 0.5, 0))
            return v.z(foot, (y0 + y1) / 2) - (1 - swell) * 0.25 + h + (ripple(x, y) if i > 1 else 0)

        sand = s.paint(mix, rough=1.0, bump=(420, 0.1, 3))
        s.sheet(f"row{i}", np.linspace(-0.6, W + 0.6, 2600 if i > 1 else 1300), np.linspace(y0, y1, 700), z, sand)
    k = s.Noise(77)

    def near(x, y):
        """The sand in front of what stands in it."""
        edge = np.clip((y + 5.4) / 1.5, 0, 1)
        crest = 0.13 + 0.06 * k(x * 0.7, 0) + 0.02 * k(x * 1.9 + 3, 0)
        return v.z(0.10, -5.2) - 0.12 + (0.12 + crest) * np.sin(np.pi * 0.5 * edge) + ripple(x, y)

    front(s.sheet("front", np.linspace(-0.4, W + 0.4, 2600), np.linspace(-6.4, -3.9, 400), near, s.paint("alt", rough=1.0, bump=(420, 0.1, 3))))
    return v


def atrium():
    """Plaster rooms in afternoon sun: steps, arches, columns and balls."""
    v = s.View(W, H, 9, foot=0.22, cast=stands(0.6, -0.1, 0.02, 0.45, True))
    s.sky(0.42)
    s.sun(-52, 34, 3.6, 0.9)
    plaster = lambda mix, scale=26: s.paint(mix, rough=0.95, bump=(scale, 0.16, 6))
    wall, floor = plaster("ground"), plaster({"ground": 0.92, "white": 0.08})
    alt, accent, pale = plaster("alt"), plaster("accent"), plaster({"ground": 0.5, "white": 0.5})
    deep = plaster({"alt": 0.75, "ink": 0.25})
    zf = v.z(0.20, 0)
    back = 2.2
    top = v.z(H + 0.6, back)

    def arch(x, w, h, foot, n=48):
        t = np.linspace(0, math.pi, n)
        r = w / 2
        return [(x - r, foot)] + [(x - r * math.cos(a), foot + h - r + r * math.sin(a)) for a in t] + [(x + r, foot)]

    # The long wall, with openings into a second room.
    doors = [arch(0.98, 0.62, 1.42, zf - 0.02), circle(3.55, zf + 1.02, 0.34), arch(5.5, 0.44, 1.22, zf - 0.02), arch(6.08, 0.44, 1.22, zf - 0.02)]
    s.slab([(-1.5, zf - 0.4), (W + 1.5, zf - 0.4), (W + 1.5, top), (-1.5, top)], 0.22, wall, (0, back, 0), 0.006, [d[::-1] for d in map(list, doors)])
    s.mesh("far", [(-3, 5.2, -3), (W + 3, 5.2, -3), (W + 3, 5.2, 6), (-3, 5.2, 6)], [(0, 1, 2, 3)], plaster({"accent": 0.85, "ground": 0.15}), False)
    s.box(W / 2, 1.2, zf - 1.0, W + 4, 12.0, 1.0, floor, 0)
    # Steps up to the first door.
    for i in range(4):
        s.box(0.98, back - 0.28 - i * 0.0 - (3 - i) * 0.13, zf + 0.0, 0.92 - 0.0 * i, 0.26 + (3 - i) * 0.0, 0.055 * (i + 1), pale, 0.006)
    # Things that stand about.
    s.drum(2.02, 1.25, zf, 0.36, 0.16, alt, 0.012)
    s.drum(2.02, 1.25, zf + 0.16, 0.24, 0.14, pale, 0.012)
    s.ball(2.36, 0.62, zf + 0.12, 0.12, accent)
    s.box(2.98, 1.5, zf, 0.34, 0.34, 0.62, alt, 0.01, 0)
    s.ball(2.98, 1.5, zf + 0.62 + 0.15, 0.15, pale)
    for i in range(6):
        s.box(4.35 + i * 0.1, 1.55, zf, 0.1, 0.62, 0.11 * (i + 1), alt if i % 2 else deep, 0.004)
    s.drum(5.02, 1.55, zf, 0.085, H + 0.6, pale, 0)
    s.drum(5.02, 1.55, zf, 0.13, 0.08, pale, 0.01)
    s.ball(6.08, 1.35, zf + 0.17, 0.17, accent)
    s.drum(6.86, 1.55, zf, 0.085, H + 0.6, pale, 0)
    s.drum(6.86, 1.55, zf, 0.13, 0.08, pale, 0.01)
    half = [(x, z) for x, z in arch(7.45, 0.86, 1.18, zf)]
    inner = [(x, z) for x, z in arch(7.45, 0.52, 1.01, zf)]
    s.slab(half + inner[::-1], 0.3, alt, (0, 1.4, 0), 0.006)
    s.ball(7.45, 1.4, zf + 0.12, 0.12, accent)
    s.ball(0.33, 0.95, zf + 0.09, 0.09, accent)
    # A window outside the picture cuts the sun into panes.
    bars = s.paint("ink")
    a, h = math.radians(-52), math.radians(34)
    for k in range(10):
        ob = s.box(-7 + k * 1.9, -7.5, 3.0, 0.55, 0.05, 9, bars, 0)
        ob.visible_camera = ob.visible_diffuse = ob.visible_glossy = False
        ob["unseen"] = True
    return v


def paper():
    """A country cut out of coloured paper, sheet on sheet."""
    v = s.View(W, H, 0, foot=0.12, cast=stands(0.05, 0.05, 0.035, 0.38, False))
    s.sky(0.5)
    s.sun(-38, 48, 3.0, 5)
    fibre = lambda mix: s.paint(mix, rough=1.0, bump=(240, 0.22, 8))
    n = s.Noise(5)
    xs = np.linspace(-0.4, W + 0.4, 900)

    def hills(y, up, tall, waves, seed, mix, peaks=False):
        k = s.Noise(seed)
        if peaks:
            raw = 1 - np.abs(((xs * waves + 0.5 * k(xs * 0.6)) % 1) * 2 - 1)
            line = up + tall * raw * (0.75 + 0.4 * k(xs * waves * 0.5 + 9))
        else:
            line = up + tall * k.many(xs * waves, 3.3, 2, 0.4)
        line = line + 0.0016 * n.many(xs * 30, seed, 2)
        pts = [(x, z) for x, z in zip(xs, line)] + [(W + 0.4, -0.6), (-0.4, -0.6)]
        return s.slab(pts, 0.012, fibre(mix), (0, y, 0), 0.0015)

    v.wall(1.1, fibre("ground"))
    # Rings of light round the sun, each a sheet of its own.
    for i, r in enumerate((1.02, 0.8, 0.6)):
        s.slab(circle(2.0, 1.32, r), 0.012, fibre({"ground": 0.75 - 0.2 * i, "white": 0.25 + 0.2 * i}), (0, 1.0 - i * 0.07, 0), 0.0015)
    s.slab(circle(2.0, 1.32, 0.42), 0.012, fibre("accent"), (0, 0.78, 0), 0.0015)

    def cloud(x, up, w, y, mix):
        pts = []
        lumps = [(-0.32, 0.0, 0.17), (-0.1, 0.08, 0.24), (0.16, 0.04, 0.2), (0.36, -0.02, 0.14)]
        g = np.linspace(-0.55, 0.55, 260)
        topline = np.zeros_like(g)
        for cx, cz, r in lumps:
            topline = np.maximum(topline, np.where(np.abs(g - cx) < r, cz + np.sqrt(np.clip(r * r - (g - cx) ** 2, 0, None)), 0))
        on = topline > 0.004
        g, topline = g[on], topline[on]
        pts = [(x + a * w, up + b * w) for a, b in zip(g, topline)] + [(x + g[-1] * w, up - 0.02 * w), (x + g[0] * w, up - 0.02 * w)]
        return s.slab(pts, 0.012, fibre(mix), (0, y, 0), 0.0015)

    white = {"white": 0.95, "ground": 0.05}
    for x, up, w, y in [(0.12, 1.22, 0.62, 0.9), (3.02, 1.2, 0.72, 0.72), (4.05, 1.34, 0.5, 0.95), (5.04, 1.12, 0.66, 0.8), (6.02, 1.3, 0.56, 0.9), (7.0, 1.16, 0.74, 0.7), (7.92, 1.32, 0.5, 0.92)]:
        cloud(x, up, w, y, white)
        # On threads.
        for dx in (-0.18, 0.2):
            s.box(x + dx * w, y, up + 0.1 * w, 0.003, 0.003, 3, s.paint({"ground": 0.6, "ink": 0.4}), 0)
    hills(0.6, 0.98, 0.34, 0.9, 21, {"ground": 0.62, "alt": 0.38}, True)
    hills(0.46, 0.82, 0.26, 0.75, 34, {"ground": 0.36, "alt": 0.64}, True)
    hills(0.32, 0.64, 0.2, 0.8, 41, {"alt": 0.9, "ground": 0.1})
    hills(0.18, 0.46, 0.17, 0.95, 57, {"accent": 0.75, "alt": 0.25})
    hills(0.04, 0.3, 0.13, 0.7, 63, "alt")

    def sprig(x, up, tall, y, mix, seed, lean=0.0, leaves=6, near=False):
        """A stalk with leaves on both sides, cut in one go."""
        k = np.random.default_rng(seed)
        m = fibre(mix)
        out = []
        for i in range(leaves):
            t = (i + 0.7) / leaves
            for side in (-1, 1):
                ang = math.radians(90 - lean * t * 60 + side * (62 - 26 * t))
                L = tall * (0.46 - 0.24 * t) * (0.92 + 0.16 * k.random())
                px, pz = x + math.sin(math.radians(lean * t * 40)) * tall * t, up + tall * t * 0.86
                u = np.linspace(0, 1, 28)
                half = L * 0.2 * np.sin(np.pi * u**0.8)
                e, f = np.array([math.cos(ang), math.sin(ang)]), np.array([-math.sin(ang), math.cos(ang)])
                a = [(px, pz) + e * L * q + f * h for q, h in zip(u, half)]
                b = [(px, pz) + e * L * q - f * h for q, h in zip(u[::-1][1:-1], half[::-1][1:-1])]
                out.append(s.slab(a + b, 0.008, m, (0, y - 0.004 * i * side, 0), 0.0012))
        out.append(s.slab([(x - 0.008, up - 0.4), (x + 0.008, up - 0.4), (x + math.sin(math.radians(lean * 40)) * tall * 0.9, up + tall * 0.9)], 0.008, m, (0, y, 0), 0.001))
        return front(*out) if near else out

    sprig(0.1, 0.34, 0.6, 0.0, {"accent": 0.9, "white": 0.1}, 1, 0.2)
    sprig(3.02, 0.3, 0.66, -0.02, "alt", 2, -0.1, 7)
    sprig(5.02, 0.32, 0.6, 0.0, "accent", 3, 0.15)
    sprig(6.98, 0.3, 0.7, -0.02, "alt", 4, -0.12, 7)
    near = hills(-0.42, 0.13, 0.075, 0.85, 71, {"alt": 0.72, "ink": 0.28})
    front(near)
    for i, (x, tall, mix) in enumerate([(0.93, 0.46, "accent"), (1.13, 0.34, {"alt": 0.8, "white": 0.2}), (2.05, 0.4, "accent"), (2.9, 0.3, {"alt": 0.8, "white": 0.2}), (4.04, 0.48, "accent"), (4.2, 0.3, {"alt": 0.8, "white": 0.2}), (5.93, 0.42, "accent"), (6.1, 0.3, {"alt": 0.8, "white": 0.2}), (7.02, 0.36, "accent"), (7.95, 0.46, "accent")]):
        sprig(x, 0.06, tall, -0.36 - 0.02 * (i % 2), mix, 20 + i, 0.12 * (-1) ** i, 5, True)
    return v


def tabletop():
    """Seen from above: paper, pencils, clips and a cup on a table, in the shade of a branch."""
    v = s.View(W, H, 0, foot=0.14, cast=stands(0.045, 0.05, 0.03, 0.42, False))
    s.sky(0.5)
    s.sun(-46, 40, 3.2, 1.4)
    k = np.random.default_rng(4)
    v.wall(0, s.paint("ground", rough=0.95, bump=(130, 0.3, 8)))
    sheet = lambda mix: s.paint(mix, rough=0.95, bump=(320, 0.1, 6))

    def card(x, up, w, h, turn, mix, y=0.012, round=0.0):
        c, q = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        if round:
            r, pts = round, []
            for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
                pts += [(cx + r * math.cos(math.radians(a0 + a)), cz + r * math.sin(math.radians(a0 + a))) for a in range(0, 91, 9)]
        else:
            pts = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
        return s.slab([(a * c - b * q, a * q + b * c) for a, b in pts], 0.006, sheet(mix), (x, -y, up), 0.0008)

    # Large sheets that the devices lie on. They run on from picture to picture.
    for x, up, w, h, t, mix in [
        (0.62, 0.62, 1.1, 1.5, -5, "alt"), (1.78, 0.42, 0.92, 1.25, 6, {"ground": 0.4, "white": 0.6}), (2.75, 0.8, 1.05, 1.3, -3, "accent"),
        (3.95, 0.5, 1.15, 1.35, 5, "alt"), (5.05, 0.75, 0.9, 1.3, -6, {"ground": 0.4, "white": 0.6}), (6.05, 0.46, 1.1, 1.4, 4, "accent"), (7.3, 0.7, 1.2, 1.4, -4, "alt"),
    ]:
        card(x, up, w, h, t, mix, 0.012 + 0.012 * k.random())

    def pencil(x, up, length, turn, mix):
        c, q = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        r = 0.022
        at = lambda d: (x + c * d, -r - 0.026, up + q * d)
        for a, b, r0, r1, m in [(0, length * 0.8, r, r, s.paint(mix, 0.35, 0.5, coat=0.4)), (length * 0.8, length * 0.95, r, r * 0.3, s.paint({"white": 0.75, "accent": 0.12, "ground": 0.13})), (length * 0.95, length, r * 0.3, 0.001, s.paint("ink")), (-0.075, 0, r, r, s.paint({"white": 0.8}, 0.25, 1.0)), (-0.13, -0.075, r, r * 0.92, s.paint({"accent": 0.7, "white": 0.3}))]:
            ob = s.drum(0, 0, 0, r0, b - a, m, 0, r1)
            ob.location = at(a)
            ob.rotation_euler = (0, math.radians(90 - turn), 0)

    pencil(1.18, 0.16, 0.62, 78, "accent")
    pencil(4.62, 0.2, 0.6, 104, "alt")
    pencil(6.66, 1.52, 0.55, 28, {"white": 0.9, "ground": 0.1})

    def clip(x, up, size, turn, mix):
        path = [(0, 0), (0, 0.72), (0.12, 0.86), (0.26, 0.72), (0.26, 0.06), (0.14, -0.12), (-0.08, 0.0), (-0.08, 0.86), (0.13, 1.04), (0.36, 0.86), (0.36, 0.2)]
        c, q = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        s.tube([(x + size * (a * c - b * q), -0.034, up + size * (a * q + b * c)) for a, b in path], 0.0055, s.paint(mix, 0.2, 1.0, coat=0.5))

    for x, up, t, m in [(0.14, 1.5, 30, "accent"), (2.24, 0.12, -50, "alt"), (3.36, 1.44, 12, "white"), (3.5, 0.12, 80, "accent"), (5.56, 0.16, -24, "alt"), (7.86, 1.5, 48, "accent")]:
        clip(x, up, 0.17, t, m)

    def cup(x, up, r):
        glaze = s.paint({"white": 0.95, "ground": 0.05}, 0.2, 0.6, coat=0.6)
        ring = np.array([[r * 1.42, 0.02], [r * 1.36, 0.035], [r * 0.7, 0.012], [r * 0.7, 0.03]])
        for a, b, h0, h1, m in [(1.5, 0.75, 0.05, 0.02, glaze), (0.98, 0.92, 0.32, 0.32, glaze)]:
            pass
        t = np.linspace(0, 2 * math.pi, 161)[:-1]
        prof = [(1.5, 0.05), (1.46, 0.058), (0.8, 0.02), (0.72, 0.03), (0.9, 0.2), (1.0, 0.34), (0.965, 0.345), (0.93, 0.335), (0.86, 0.26)]
        verts = [(x + r * a * math.cos(q), -h, up + r * a * math.sin(q)) for a, h in prof for q in t]
        m = len(t)
        faces = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(len(prof) - 1) for j in range(m)]
        ob = s.mesh("cup", verts, faces, glaze)
        sub = ob.modifiers.new("s", "SUBSURF")
        sub.levels = sub.render_levels = 2
        coffee = s.paint({"ink": 0.75, "accent": 0.2}, 0.05, 0.6)
        verts = [(x, -0.262, up)] + [(x + r * 0.885 * math.cos(q), -0.262, up + r * 0.885 * math.sin(q)) for q in t]
        s.mesh("coffee", verts, [(0, 1 + (j + 1) % m, 1 + j) for j in range(m)], coffee)
        s.tube([(x + r * 0.95, -0.1, up + r * 0.1), (x + r * 1.5, -0.1, up + r * 0.3), (x + r * 1.72, -0.2, up + r * 0.36), (x + r * 1.5, -0.28, up + r * 0.3), (x + r * 0.95, -0.27, up + r * 0.1)], r * 0.11, glaze)

    cup(2.22, 1.5, 0.17)
    cup(5.5, 1.44, 0.17)

    # Shade of a branch outside the picture.
    dark = s.paint("ink")
    g = np.random.default_rng(11)
    for x0, up0, lean in [(-0.6, 2.9, -34), (2.6, 3.1, -46), (5.4, 3.0, -38), (7.6, 3.1, -50)]:
        for i in range(15):
            t = i / 14
            px = x0 - 1.15 + 1.5 * t * math.cos(math.radians(lean)) + 0.05 * g.normal()
            pz = up0 + 1.0 + 1.5 * t * math.sin(math.radians(lean))
            for side in (-1, 1):
                ob = s.leaf(0.42 * (1 - 0.35 * t), 0.13, dark, (px, -1.55 - 0.1 * g.random(), pz), (90, -(lean + side * (48 - 10 * t)), 0), 0.3, 0.1)
                ob.visible_camera = ob.visible_diffuse = ob.visible_glossy = False
                ob["unseen"] = True
    # A sprig of real leaves on the table.
    green = s.paint({"alt": 0.75, "ink": 0.1, "white": 0.1}, 0.45, 0.4)
    for x0, up0, turn0, sign in [(3.12, 0.1, 62, 1), (7.0, 0.08, 118, -1), (0.06, 0.2, 80, 1)]:
        for i in range(6):
            t = i / 6
            a = math.radians(turn0 + sign * 26 * t)
            px, pz = x0 + 0.62 * t * math.cos(a), up0 + 0.62 * t * math.sin(a)
            for side in (-1, 1):
                s.leaf(0.21 * (1 - 0.4 * t), 0.115 * (1 - 0.3 * t), green, (px, -0.045, pz), (90, -(math.degrees(a) + side * 52), 0), 0.35, 0.18, "round", i)
        s.tube([(x0 + 0.66 * t * math.cos(math.radians(turn0 + sign * 26 * t)), -0.04, up0 + 0.66 * t * math.sin(math.radians(turn0 + sign * 26 * t))) for t in np.linspace(-0.2, 1, 6)], 0.006, green)
    return v


def nocturne():
    """A dark hall with a polished floor, lit by rings and bars of light."""
    v = s.View(W, H, 6, bloom=0.55, foot=0.2, cast=stands(0.0, 0.1, 0.05, 0.5, True))
    s.sky(0.03)
    zf = v.z(0.27, 0)
    floor = s.paint({"ground": 0.55}, 0.16, 0.9, bump=(9, 0.02, 3))
    wall = s.paint("ground", 0.8, 0.0, bump=(3, 0.05, 3))
    s.mesh("floor", [(-3, -9, zf), (W + 3, -9, zf), (W + 3, 6, zf), (-3, 6, zf)], [(0, 1, 2, 3)], floor, False)
    s.mesh("wall", [(-3, 2.4, zf - 1), (W + 3, 2.4, zf - 1), (W + 3, 2.4, 9), (-3, 2.4, 9)], [(0, 1, 2, 3)], wall, False)
    light = lambda mix, g: s.paint(mix, glow=g)
    hot, warm, cool = {"accent": 0.72, "white": 0.28}, "accent", "alt"

    def ring(x, up, r, mix, g, y=1.4, thick=0.017):
        z = v.z(up, y)
        t = np.linspace(0, 2 * math.pi, 65)[:-1]
        s.tube([(x + r * math.cos(a), y, z + r * math.sin(a)) for a in t], thick, light(mix, g), True)

    def bar(x, up0, up1, mix, g, y=1.6, thick=0.012):
        s.drum(x, y, v.z(up0, y), thick, up1 - up0, light(mix, g), 0)

    ring(0.5, 1.06, 0.47, hot, 7)
    for i in range(7):
        bar(1.14 + i * 0.12, 0.5, 0.95 + 0.62 * math.sin(0.5 + i * 0.42), warm if i % 2 else cool, 6)
    ring(2.36, 1.12, 0.5, cool, 6, 1.9)
    ring(2.36, 1.12, 0.35, hot, 6, 1.3)
    t = np.linspace(0, math.pi, 40)
    for r, mix, y in ((0.62, warm, 2.1), (0.5, cool, 1.7), (0.38, hot, 1.3)):
        foot = v.z(0.27 + y * math.sin(v.p), y)
        s.tube([(3.55 - r, y, foot)] * 2 + [(3.55 - r * math.cos(a), y, foot + 0.62 + r * math.sin(a)) for a in t] + [(3.55 + r, y, foot)] * 2, 0.014, light(mix, 6))
    ring(4.62, 1.18, 0.4, hot, 7, 1.6)
    for i, (h, mix) in enumerate([(1.62, warm), (1.36, cool), (1.12, hot)]):
        bar(5.1 + i * 0.14, 0.5, h, mix, 6)
    ring(6.06, 1.08, 0.5, cool, 6, 1.9)
    ring(6.4, 1.2, 0.3, hot, 7, 1.3)
    for r, mix, y in ((0.56, cool, 1.9), (0.4, hot, 1.4)):
        foot = v.z(0.27 + y * math.sin(v.p), y)
        s.tube([(7.45 - r, y, foot)] * 2 + [(7.45 - r * math.cos(a), y, foot + 0.7 + r * math.sin(a)) for a in t] + [(7.45 + r, y, foot)] * 2, 0.014, light(mix, 6))
    for x in (0.5, 2.5, 4.5, 6.5):
        s.lamp((x, -2.5, v.z(3.4, -2.5)), (x, 1, zf), (1.2, 0.5), 9)
    return v


def balloons():
    """Large soft tubes and balls of shining rubber that wind round what stands between them."""
    v = s.View(W, H, 6, foot=0.12, cast=stands(0.12, -0.04, 0.06, 0.3, True))
    s.sky(0.45)
    s.lamp((-3, -7, 7), (3, 0, 0.8), (6, 4), 640)
    s.lamp((11, -5, 5), (5, 0, 0.8), (3, 5), 270)
    s.lamp((4, -2, 9), (4, 1, 0), (9, 2), 300)
    v.wall(2.6, s.paint("ground"))
    zf = v.z(0.1, 0)
    s.mesh("floor", [(-3, -9, zf), (W + 3, -9, zf), (W + 3, 1.6, zf), (-3, 1.6, zf)], [(0, 1, 2, 3)], s.paint("ground"), False)
    t = np.linspace(-math.pi / 2, 0, 24)
    bend = [(x, 1.6 + 1.0 * math.cos(a), zf + 1.0 + 1.0 * math.sin(a)) for x in (-3, W + 3) for a in t]
    s.mesh("bend", bend, [(i, i + 1, i + 25, i + 24) for i in range(23)], s.paint("ground"))
    rubber = lambda mix: s.paint(mix, 0.32, 0.5, coat=0.55)
    a, b, c = rubber("accent"), rubber("alt"), rubber({"white": 0.92, "ground": 0.08})
    y1 = 0.9
    z = lambda up, y=y1: v.z(up, y)
    # Behind.
    s.tube([(-0.6, 1.1, z(0.6)), (0.1, 1.1, z(1.35)), (0.75, 1.0, z(1.25)), (0.9, 0.9, z(0.55)), (1.5, 0.9, z(0.3)), (2.05, 1.0, z(0.9)), (2.4, 1.1, z(1.42)), (3.0, 1.1, z(1.1)), (3.1, 1.0, z(0.5)), (3.7, 1.0, z(0.25)), (4.3, 1.0, z(0.75)), (4.6, 1.1, z(1.38)), (5.3, 1.1, z(1.3)), (5.55, 1.0, z(0.62)), (6.1, 1.0, z(0.3)), (6.75, 1.0, z(0.8)), (7.1, 1.1, z(1.36)), (7.8, 1.1, z(1.1)), (8.6, 1.1, z(0.6))], 0.155, a)
    s.tube([(-0.6, 1.5, z(1.2)), (0.3, 1.5, z(0.5)), (1.2, 1.5, z(0.95)), (1.7, 1.5, z(1.3)), (2.6, 1.5, z(0.55)), (3.6, 1.5, z(1.2)), (4.2, 1.5, z(1.1)), (5.0, 1.5, z(0.45)), (5.9, 1.5, z(1.1)), (6.6, 1.5, z(1.25)), (7.4, 1.5, z(0.5)), (8.6, 1.5, z(1.1))], 0.12, b)
    for x, up, r, m, y in [(1.18, 1.18, 0.15, c, 0.7), (3.45, 0.95, 0.12, c, 0.6), (5.0, 0.95, 0.1, b, 0.5), (6.45, 1.12, 0.15, c, 0.7), (2.75, 0.62, 0.09, a, 0.4), (7.62, 0.66, 0.1, c, 0.4)]:
        s.ball(x, y, z(up, y), r, m)
    # In front, over the feet and the edges.
    y2 = -0.9
    f = lambda up: v.z(up, y2)
    front(
        s.tube([(-0.5, y2, f(0.02)), (0.02, y2, f(0.3)), (0.4, y2, f(0.12)), (0.9, y2, f(-0.05)), (1.35, y2, f(0.08)), (1.98, y2, f(0.34)), (2.3, y2, f(0.05)), (3.0, y2, f(-0.08)), (3.6, y2, f(0.1)), (4.02, y2, f(0.36)), (4.4, y2, f(0.08)), (5.0, y2, f(-0.06)), (5.6, y2, f(0.1)), (6.0, y2, f(0.32)), (6.45, y2, f(0.05)), (7.1, y2, f(-0.06)), (7.6, y2, f(0.12)), (8.0, y2, f(0.34)), (8.6, y2, f(0.1))], 0.105, b),
        s.ball(0.86, y2, f(0.13), 0.12, a), s.ball(2.86, y2, f(0.12), 0.1, c), s.ball(4.86, y2, f(0.13), 0.12, a), s.ball(6.9, y2, f(0.13), 0.12, a),
    )
    return v


def canopy():
    """Large leaves with the sun between them."""
    v = s.View(W, H, 4, foot=0.0, cast=stands(0.08, 0.07, 0.05, 0.3, False))
    s.sky(0.42)
    s.sun(-44, 46, 4.2, 1.2)
    v.wall(2.2, s.paint({"ground": 1.0}, bump=(14, 0.1, 5)))
    kinds = [s.paint("alt", 0.42, 0.45), s.paint({"alt": 0.78, "ink": 0.22}, 0.4, 0.45), s.paint({"alt": 0.7, "accent": 0.3}, 0.42, 0.45), s.paint({"alt": 0.7, "white": 0.22}, 0.45, 0.45)]
    pink = s.paint({"accent": 1.0}, 0.45, 0.4)
    g = np.random.default_rng(8)

    def tuft(x, up, y, count, size, spread, lean, mats, kind="plain", width=0.3, near=False):
        for i in range(count):
            a = lean + spread * ((i + 0.5) / count - 0.5) + g.normal() * 5
            L = size * (0.78 + 0.4 * g.random())
            ob = s.leaf(L, L * width, mats[int(g.integers(len(mats)))], (x + 0.03 * g.normal(), y - 0.06 * i % 0.4, v.z(up, y)), (90 + g.normal() * 16, -a, g.normal() * 10), 0.55 + 0.5 * g.random(), 0.2, kind, int(g.integers(50)))
            if near:
                front(ob)

    # Far leaves, then nearer ones, from the lower edge and the sides of the pictures.
    for i in range(9):
        tuft(i * 1.0 + 0.02, 0.0, 1.5, 9, 1.25, 120, 90, kinds[:2], "blade", 0.2)
    for i in range(9):
        tuft(i * 1.0 - 0.02, 0.05, 0.9, 7, 0.95, 130, 90, kinds, "plain", 0.42)
    for i in range(4):
        tuft(i * 2.0 + 1.0, 0.1, 0.6, 3, 0.62, 80, 90, [pink], "plain", 0.5)
    for i in range(9):
        tuft(i * 1.0, -0.14, -0.7, 5, 0.56, 130, 90, kinds, "plain", 0.46, True)
    for i in range(8):
        tuft(i * 1.0 + 0.5, -0.2, -0.8, 4, 0.36, 130, 90, [kinds[1], kinds[3]], "blade", 0.24, True)
    # Shade of leaves above the picture.
    dark = s.paint("ink")
    for i in range(26):
        ob = s.leaf(1.0, 0.34, dark, (-3.4 + i * 0.42, -1.0 - 0.5 * g.random(), 4.0 + 0.55 * g.normal()), (90 + 20 * g.normal(), 40 + 70 * g.random(), 0), 0.5, 0.1, "blade" if i % 2 else "plain", i)
        ob.visible_camera = ob.visible_diffuse = ob.visible_glossy = False
        ob["unseen"] = True
    return v


def lake():
    """A lake without wind, hills behind it and stones in it, under a low sun."""
    v = s.View(W, H, 4, foot=0.2, cast=stands(0.05, 0.06, 0.06, 0.28, False))
    s.sky(0.45)
    s.sun(-58, 24, 3.2, 2)
    n = s.Noise(12)
    # The water ends where it is seen this high.
    edge = 0.86
    zw = v.z(0.5, 0)
    reach = (edge - 0.5) / math.sin(v.p)
    # A mirror shows what stands behind the water only where that is as high as it looks, so all of it is close.
    far = reach + 3.2
    v.wall(far, more=6.0, mat=s.fade({"accent": 0.5, "white": 0.5}, {"ground": 1.0}, v.z(0.95, far), v.z(1.75, far)))
    s.slab(circle(0, 0, 0.36), 0.01, s.fade({"accent": 0.8, "white": 0.2}, {"accent": 1.0}, v.z(1.0, far), v.z(1.6, far), 1.08), (5.42, far - 0.1, v.z(1.36, far)))
    water = s.paint({"ground": 0.55, "alt": 0.35}, 0.045, 1.0, bump=(1.3, 0.12, 2), coat=0.6)
    s.mesh("water", [(-3, -12, zw), (W + 3, -12, zw), (W + 3, reach + 0.3, zw), (-3, reach + 0.3, zw)], [(0, 1, 2, 3)], water, False)

    # Hills, each row paler than the one before it.
    for y0, y1, tall, f, seed, mix in [(reach + 1.9, reach + 2.8, 0.5, 0.42, 3, {"alt": 0.3, "ground": 0.45, "white": 0.25}), (reach + 0.9, reach + 1.8, 0.4, 0.5, 9, {"alt": 0.62, "ground": 0.38}), (reach - 0.1, reach + 0.8, 0.26, 0.62, 17, {"alt": 0.95, "ink": 0.05})]:
        k = s.Noise(seed)

        def z(x, y, y0=y0, y1=y1, tall=tall, f=f, k=k):
            e = np.clip((y - y0) / (y1 - y0), 0, 1)
            h = 0.5 + 0.62 * k(x * f, y * 0.12) + 0.2 * k(x * f * 2.3 + 7, y * 0.3) + 0.03 * k.many(x * 5, y * 4, 3)
            return zw - 0.02 + np.clip(h, 0.06, 2) * tall * np.sin(np.pi * 0.5 * e) ** 0.9

        s.sheet("hill", np.linspace(-1, W + 1, 1600), np.linspace(y0, y1, 300), z, s.paint(mix, 1.0, bump=(9, 0.12, 6)))

    rock = s.paint({"ground": 0.6, "alt": 0.4}, 0.75, 0.3, bump=(20, 0.35, 8))
    pale = s.paint({"ground": 0.75, "white": 0.25}, 0.8, 0.3, bump=(20, 0.3, 8))

    def stone(x, y, r, flat, mat, seed, near=False):
        k = s.Noise(seed)
        ob = s.ball(0, 0, 0, 1.0, mat)
        me = ob.data
        c = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get("co", c)
        c = c.reshape(-1, 3)
        u, w = c[:, 0] + 0.7 * c[:, 2], c[:, 1] - 0.6 * c[:, 2]
        c *= (1 + 0.42 * k(u * 1.1 + 5, w * 1.1 + 5) + 0.16 * k(u * 2.4 + 9, w * 2.4 + 3) + 0.03 * k.many(u * 6, w * 6, 3))[:, None]
        if near:
            # Nothing hides what would be under water.
            c[:, 2] = np.maximum(c[:, 2], -0.03)
        me.vertices.foreach_set("co", c.ravel())
        me.update()
        ob.scale = (r, r * 0.8, r * flat)
        ob.location = (x, y, zw)
        ob.rotation_euler = (0, 0, seed)
        if near:
            front(ob)

    for i, (x, y, r, flat, m) in enumerate([(0.96, 0.6, 0.2, 0.5, rock), (1.24, 1.0, 0.1, 0.55, pale), (2.1, 3.4, 0.24, 0.5, rock), (2.98, 0.3, 0.19, 0.5, pale), (3.22, 0.7, 0.11, 0.5, rock), (4.02, 2.6, 0.2, 0.5, rock), (5.04, 0.5, 0.21, 0.5, rock), (4.82, 0.1, 0.09, 0.5, pale), (6.1, 3.0, 0.22, 0.5, pale), (6.96, 0.4, 0.2, 0.5, rock), (7.2, 0.8, 0.1, 0.5, pale), (7.92, 2.0, 0.2, 0.5, rock)]):
        stone(x, y, r, flat, m, 30 + i)
    for i, (x, r) in enumerate([(0.08, 0.2), (1.02, 0.15), (1.95, 0.22), (2.94, 0.16), (4.06, 0.22), (4.98, 0.15), (5.9, 0.2), (6.95, 0.17), (7.96, 0.22)]):
        stone(x, -0.45 / math.sin(v.p), r, 0.62, rock if i % 2 else pale, 60 + i, True)
    return v


def window():
    """An empty room with the light of a window and the shade of a plant on its wall. The calmest of all."""
    v = s.View(W, H, 8, foot=0.26, cast=stands(0.5, -0.07, 0.05, 0.3, True))
    s.sky(0.5)
    s.sun(-40, 27, 3.4, 1.0)
    zf, back = v.z(0.3, 0), 1.6
    t = np.linspace(-math.pi / 2, 0, 24)
    plaster = s.paint("ground", 0.95, bump=(16, 0.12, 6))
    r = 0.35
    line = [(-9.0, zf)] + [(back - r + r * math.cos(a), zf + r + r * math.sin(a)) for a in t] + [(back, 9.0)]
    s.mesh("room", [(x, y, z) for x in (-3, W + 3) for y, z in line], [(i, i + 1, i + 1 + len(line), i + len(line)) for i in range(len(line) - 1)], plaster)
    s.box(W / 2, back - 0.02, zf - 0.1, W + 6, 0.05, 0.17, s.paint({"ground": 0.8, "white": 0.2}, 0.6), 0.008)
    # Outside the picture: a wall with windows, and a plant before each.
    dark = s.paint("ink")
    way = np.array([math.sin(math.radians(-40)) * math.cos(math.radians(27)), -math.cos(math.radians(-40)) * math.cos(math.radians(27)), math.sin(math.radians(27))])
    y = -4.6
    reach = (y - back) / way[1]
    ox, oz = way[0] * reach, way[2] * reach
    hide = []
    panes = []
    for i in range(5):
        x0 = 0.12 + i * 1.95 + ox
        for a in range(2):
            for b in range(3):
                panes.append([(x0 + a * 0.44, zf + oz + 0.02 + b * 0.5), (x0 + a * 0.44 + 0.4, zf + oz + 0.02 + b * 0.5), (x0 + a * 0.44 + 0.4, zf + oz + 0.48 + b * 0.5), (x0 + a * 0.44, zf + oz + 0.48 + b * 0.5)])
    hide.append(s.slab([(-14, -4), (W + 8, -4), (W + 8, 9), (-14, 9)], 0.04, dark, (0, y, 0), 0, [p[::-1] for p in panes]))
    g = np.random.default_rng(5)
    for i in range(5):
        x0 = 0.95 + i * 1.95 + ox * 0.72
        for j in range(11):
            a = 90 + 88 * (g.random() - 0.5) * 1.5
            hide.append(s.leaf(0.7 + 0.35 * g.random(), 0.2, dark, (x0 + 0.05 * g.normal(), back + (y - back) * 0.72, zf + oz * 0.72 - 0.35), (90, -a, 0), 0.8, 0.1, "blade" if j % 3 else "plain", j))
    for ob in hide:
        ob.visible_camera = ob.visible_diffuse = ob.visible_glossy = False
        ob["unseen"] = True
    return v


ALL = [dunes, atrium, paper, tabletop, nocturne, balloons, canopy, lake, window]
