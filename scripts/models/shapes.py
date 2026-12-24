"""
What devices are drawn from: outlines, edges that run round them, flat faces with holes, lenses, keys and letters. All in
millimetres, x to the right, y up, z towards whoever looks. A shape is a list of (what it is made of, corners, normals),
three corners to a triangle. Every normal is worked out, not guessed from the triangles, so that light runs evenly.
"""
import math
import os

import bpy
import numpy as np
from mathutils.geometry import delaunay_2d_cdt

FONT = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "../../node_modules/.pnpm/node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
)


# Outlines ------------------------------------------------------------------------------------------------------------


class Loop:
    """A closed line, counterclockwise, with the direction outwards at each point."""

    def __init__(self, p, n):
        self.p, self.n = np.asarray(p, dtype=float), np.asarray(n, dtype=float)

    def at(self, inset):
        """The points moved inwards. `inset` may differ from point to point."""
        return self.p - self.n * np.reshape(inset, (-1, 1))

    def moved(self, x, y):
        return Loop(self.p + (x, y), self.n)


def box(w, h, r, x=0.0, y=0.0, steps=16, exact=False):
    """A rectangle with round corners. `r` is one radius or four: upper right, upper left, lower left, lower right. Small
    corners get fewer points, unless they have to be as many as those of another box."""
    radii = [max(v, 1e-3) for v in (r if isinstance(r, (tuple, list)) else (r,) * 4)]
    p, n = [], []
    for i, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        q = radii[i]
        many = steps if exact else 1 if q < 0.02 else max(3, min(steps, round(steps * math.sqrt(q / 6))))
        for k in range(many + 1):
            a = math.pi / 2 * (i + k / many)
            d = (math.cos(a), math.sin(a))
            p.append((x + sx * (w / 2 - q) + d[0] * q, y + sy * (h / 2 - q) + d[1] * q))
            n.append(d)
    return Loop(p, n)


def circle(r, x=0.0, y=0.0, steps=48):
    a = np.arange(steps) / steps * math.tau
    d = np.stack((np.cos(a), np.sin(a)), 1)
    return Loop(d * r + (x, y), d)


def pill(w, h, x=0.0, y=0.0, steps=16):
    return box(w, h, min(w, h) / 2, x, y, steps)


def rounded(corners, radii, steps=8):
    """Any outline with its corners rounded, inwards and outwards. Counterclockwise."""
    v = np.asarray(corners, dtype=float)
    p, n = [], []
    for i, r in enumerate(radii):
        before, after = unit(v[i] - v[i - 1]), unit(v[(i + 1) % len(v)] - v[i])
        n1, n2 = np.array((before[1], -before[0])), np.array((after[1], -after[0]))
        turn = math.atan2(before[0] * after[1] - before[1] * after[0], before @ after)
        out = 1 if turn > 0 else -1
        r = max(r, 1e-3)
        start = v[i] - before * r * math.tan(abs(turn) / 2)
        middle = start - n1 * r * out
        many = 1 if r < 0.02 else steps
        for k in range(many + 1):
            a = turn * k / many
            d = np.array((n1[0] * math.cos(a) - n1[1] * math.sin(a), n1[0] * math.sin(a) + n1[1] * math.cos(a)))
            p.append(middle + d * r * out)
            n.append(d)
    return Loop(p, n)


def bar(role, profile, wide, soft=0.6):
    """Something that has the same outline all along x. `profile` is seen from its right: (-z, y)."""
    edge = [(soft, 0), (0, soft), (0, wide - soft), (soft, wide)]
    out = rim(role, profile, edge) + plate(role, profile.at(soft), wide)
    out += [(role_, p, -n) for role_, p, n in plate(role, profile.at(soft), 0)]
    return turned(out, ((0, 0, -1), (0, 1, 0), (1, 0, 0)), (-wide / 2, 0, 0))


def cut(loop, where):
    """Adds points on the straight parts, at places given as (axis, value, sign of the other axis)."""
    p, n = list(loop.p), list(loop.n)
    for axis, value, sign in where:
        for i in range(len(p)):
            a, b = p[i], p[(i + 1) % len(p)]
            if a[1 - axis] * sign > 0 and (a[axis] - value) * (b[axis] - value) < 0:
                t = (value - a[axis]) / (b[axis] - a[axis])
                p.insert(i + 1, a + (b - a) * t)
                n.insert(i + 1, n[i])
                break
        else:
            raise SystemExit(f"nothing straight at {axis}, {value}")
    return Loop(p, n)


# Edges: how far in from the outline, and how far forward ----------------------------------------------------------------


def curve(a, b, first="z", steps=8, power=2.0):
    """From one point of an edge to another, round like a quarter of an oval. `first` is the way it sets out: along "z" or
    "in" and out. A higher `power` makes it fuller."""
    out = []
    for k in range(steps + 1):
        t = k / steps * math.pi / 2
        s, c = math.sin(t) ** (2 / power), 1 - max(0.0, math.cos(t)) ** (2 / power)
        u, v = (c, s) if first == "z" else (s, c)
        out.append((a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * v))
    return out


def unit(n):
    return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-12)


def weave(rows, normals, close=True):
    """Triangles between rows of as many points each."""
    rows, normals = np.asarray(rows), np.asarray(normals)
    m, k = rows.shape[:2]
    i, j = np.meshgrid(np.arange(m - 1), np.arange(k if close else k - 1), indexing="ij")
    i, j, l = i.ravel(), j.ravel(), (j.ravel() + 1) % k
    halves = [((i, j), (i + 1, j), (i + 1, l)), ((i, j), (i + 1, l), (i, l))]
    p = np.concatenate([np.stack([rows[a, b] for a, b in half], 1) for half in halves])
    n = np.concatenate([np.stack([normals[a, b] for a, b in half], 1) for half in halves])
    # Where a row has come together in one point there is nothing to draw.
    keep = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1) > 1e-9
    return p[keep], n[keep], np.concatenate((j, j))[keep]


def rim(role, loop, edge, seams=(), seam="seam", push=None):
    """Runs an edge round an outline: from the back over the outside to the front, or up from the foot of something and
    inwards. `seams` are pairs of places, as in `cut`, between which it is made of something else."""
    if seams:
        loop = cut(loop, [(axis, v, sign) for axis, a, b, sign in seams for v in (a, b)])
    e = np.asarray(edge, dtype=float)
    d = np.diff(e, axis=0)
    long = np.linalg.norm(d, axis=1)
    keep = np.concatenate(([True], long > 1e-6))
    e = e[keep]
    d = np.diff(e, axis=0)
    # To the outside and to the front, each part counting for as much as it is long.
    face = np.stack((d[:, 1], d[:, 0]), 1)
    n = np.zeros_like(e)
    n[:-1] += face
    n[1:] += face
    n = unit(n)
    rows = np.stack([np.column_stack((loop.at(a), np.full(len(loop.p), z))) for a, z in e])
    normals = np.stack([np.column_stack((loop.n * a, np.full(len(loop.p), b))) for a, b in n])
    if push:
        rows, normals = push(rows, normals)
    p, m, j = weave(rows, normals)
    if not seams:
        return [(role, p, m)]
    middle = (loop.p + np.roll(loop.p, -1, 0)) / 2
    other = np.zeros(len(loop.p), dtype=bool)
    for axis, a, b, sign in seams:
        other |= (middle[:, axis] > min(a, b)) & (middle[:, axis] < max(a, b)) & (middle[:, 1 - axis] * sign > 0)
    return [(role, p[~other[j]], m[~other[j]]), (seam, p[other[j]], m[other[j]])]


def swell(role, loops, heights):
    """A skin over outlines of as many points each, which may shrink faster than their corners would allow. It starts at
    the outermost."""
    half = np.array([np.abs(l.p).max(0).min() for l in loops])
    d = np.stack((np.diff(heights), -np.diff(half)), 1)
    n = np.zeros((len(loops), 2))
    n[:-1] += d
    n[1:] += d
    n = unit(n)
    rows = np.stack([np.column_stack((l.p, np.full(len(l.p), z))) for l, z in zip(loops, heights)])
    normals = np.stack([np.column_stack((l.n * a, np.full(len(l.p), b))) for l, (a, b) in zip(loops, n)])
    return [(role, *weave(rows, normals)[:2])] + plate(role, loops[-1].p, heights[-1])


def plate(role, line, z=0.0, holes=(), up=1):
    """A flat face inside a line of points, with holes in it."""
    lines = [np.asarray(line)[:, :2], *[np.asarray(h)[:, :2] for h in holes]]
    points, faces, first = [], [], 0
    for q in lines:
        points.extend(map(tuple, q))
        faces.append(list(range(first, first + len(q))))
        first += len(q)
    edges = [(f[i], f[(i + 1) % len(f)]) for f in faces for i in range(len(f))]
    at, _, found, *_ = delaunay_2d_cdt(points, edges, [], 0, 1e-7)
    at = np.array([v[:] for v in at])
    t = np.array(found)
    middle = at[t].mean(1)
    keep = inside(middle, lines[0])
    for h in lines[1:]:
        keep &= ~inside(middle, h)
    p = np.concatenate((at[t[keep]], np.full((keep.sum(), 3, 1), z)), 2)
    return [(role, p, np.broadcast_to((0.0, 0.0, up), p.shape).copy())]


def inside(points, line):
    a, b = line, np.roll(line, -1, 0)
    x, y = points[:, None, 0], points[:, None, 1]
    over = (a[:, 1] > y) != (b[:, 1] > y)
    with np.errstate(divide="ignore", invalid="ignore"):
        cross = x < (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / (b[:, 1] - a[:, 1]) + a[:, 0]
    return ((over & cross).sum(1) % 2) == 1


def raised(role, loop, edge, top=None, holes=(), **more):
    """An edge with a flat face at its end."""
    a, z = edge[-1]
    return rim(role, loop, edge, **more) + plate(top or role, loop.at(a), z, holes)


def moved(shape, x=0.0, y=0.0, z=0.0):
    return [(role, p + (x, y, z), n) for role, p, n in shape]


def turned(shape, rows, to=(0, 0, 0)):
    """Lays a shape that looks along z on something else. `rows` says where its own x, y and z go."""
    m = np.asarray(rows, dtype=float)
    return [(role, p @ m + to, n @ m) for role, p, n in shape]


# A shape that looks along z, put on a side of something: its own x, y and z go this way.
ON = {
    "left": ((0, -1, 0), (0, 0, 1), (-1, 0, 0)),
    "right": ((0, 1, 0), (0, 0, 1), (1, 0, 0)),
    "top": ((-1, 0, 0), (0, 0, 1), (0, 1, 0)),
    "bottom": ((1, 0, 0), (0, 0, 1), (0, -1, 0)),
    "back": ((-1, 0, 0), (0, 1, 0), (0, 0, -1)),
}


# Things ---------------------------------------------------------------------------------------------------------------


def dot(role, r, x=0.0, y=0.0, z=0.0, steps=20):
    return plate(role, circle(r, x, y, steps).p, z)


def slot(w, h, x=0.0, y=0.0, z=0.0, role="dark", edge="chrome", lip=0.12):
    """An opening as seen from outside: a thin bright lip and darkness in it."""
    whole = pill(w + lip * 2, h + lip * 2, x, y, 10)
    return plate(edge, whole.p, z + 0.02, [pill(w, h, x, y, 10).p]) + plate(role, pill(w, h, x, y, 10).p, z + 0.025)


def button(w, h, high, x=0.0, y=0.0, role="body", soft=0.22):
    """A key on the side of a phone, in a dark gap."""
    gap = pill(w + 0.36, h + 0.36, x, y, 12)
    body = pill(w, h, x, y, 12)
    edge = [(0, 0), (0, high - soft), *curve((0, high - soft), (soft, high), "z", 4)[1:]]
    return plate("dark", gap.p, 0.015) + raised(role, body, edge)


def dome(role, r, high, x=0.0, y=0.0, z=0.0, steps=40, rings=7):
    """Part of a ball that stands `high` over its rim."""
    ball = (r * r + high * high) / (2 * high)
    most = math.asin(min(1, r / ball))
    a = np.arange(steps) / steps * math.tau
    rows, normals = [], []
    for k in range(rings + 1):
        t = most * (1 - k / rings)
        d = np.stack((np.cos(a) * math.sin(t), np.sin(a) * math.sin(t), np.full(steps, math.cos(t))), 1)
        rows.append(d * ball + (x, y, z + high - ball))
        normals.append(d)
    return [(role, *weave(rows, normals)[:2])]


def lens(r, high, x=0.0, y=0.0, wall=0.95, eye=0.3, open_=0.62, ring="ring", deep=1.7, steps=72):
    """A camera: a ring of metal, glass that is black at its edge, and behind it a tube that narrows to a lens.
    `r` is the ring's radius, `eye` the lens's and `open_` that of the clear part, both as parts of the glass."""
    line = circle(r, x, y, steps)
    soft = min(0.45, wall * 0.5)
    edge = [
        *curve((-0.25, 0), (0, 0.3), "in", 3),
        (0, high - soft),
        *curve((0, high - soft), (soft, high), "z", 6)[1:],
        (wall - 0.15, high),
        *curve((wall - 0.15, high), (wall, high - 0.15), "in", 3)[1:],
        (wall, high - 0.4),
    ]
    glass = r - wall
    clear, small = glass * open_, glass * eye
    top = high - 0.3
    out = rim(ring, line, edge)
    out += plate("lens", circle(glass, x, y, steps).p, top, [circle(clear, x, y, steps).p])
    return out + barrel(clear, small, x, y, top, deep)


def barrel(clear, small, x=0.0, y=0.0, top=0.0, deep=1.7):
    """What lies behind the clear part of a camera's glass, down from `top`: a tube that narrows to a lens."""
    c = circle(clear, x, y, max(32, min(72, round(clear * 14))))
    d = deep / 1.7
    # The black print under the glass ends in a fine step.
    out = rim("iris", c, [(0, top), (0.05, top - 0.25 * d), (clear * 0.16, top - 0.5 * d)])
    out += rim("dark", c, [(clear * 0.16, top - 0.5 * d), (clear * 0.2, top - 0.62 * d)])
    out += rim("iris", c, [(clear * 0.2, top - 0.62 * d), (clear * 0.34, top - 0.75 * d), (clear * 0.42, top - 1.2 * d)])
    inner = max(clear * 0.44, clear - small * 1.04)
    out += rim("dark", c, [(clear * 0.42, top - 1.2 * d), (inner, top - 1.35 * d)])
    r = clear - inner
    out += dome("coat", r * 1.02, r * 0.34, x, y, top - 1.4 * d, 40)
    return out


def flash(r, x=0.0, y=0.0, z=0.0):
    """A lamp behind a ribbed cover."""
    edge = [(0, 0.03)]
    rings = 5
    for k in range(rings):
        a = r * 0.94 * k / rings
        b = r * 0.94 * (k + 0.8) / rings
        edge += [(a + r * 0.06, 0.05), ((a + b) / 2 + r * 0.06, 0.11), (b + r * 0.06, 0.05)]
    out = plate("ring", circle(r + 0.22, x, y, 48).p, 0.02, [circle(r, x, y, 48).p])
    return moved(out + rim("flash", circle(r, x, y, 48), edge) + dot("lamp", r * 0.07, x, y, 0.05), z=z)


# Letters ----------------------------------------------------------------------------------------------------------------

_letters = {}


def text(words, size, x=0.0, y=0.0, z=0.0, align="CENTER", role="print"):
    """Words in Inter, an open font. `y` is their baseline, `size` that of the font."""
    key = (words, align)
    if key not in _letters:
        font = bpy.data.fonts.get("own") or bpy.data.fonts.load(FONT)
        font.name = "own"
        data = bpy.data.curves.new("t", "FONT")
        data.font, data.body, data.size, data.resolution_u, data.align_x = font, words, 1, 2, align
        o = bpy.data.objects.new("t", data)
        bpy.context.scene.collection.objects.link(o)
        mesh = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        mesh.calc_loop_triangles()
        at = np.array([v.co[:] for v in mesh.vertices])
        _letters[key] = at[[t.vertices[:] for t in mesh.loop_triangles]]
        bpy.data.objects.remove(o)
    p = _letters[key] * (size, size, 0) + (x, y, z)
    return [(role, p, np.broadcast_to((0.0, 0.0, 1.0), p.shape).copy())]


def strokes(lines, size, x=0.0, y=0.0, z=0.0, thick=0.09, role="print"):
    """Small signs that a font does not have, from lines on a square from -1 to 1."""
    p = []
    for line in lines:
        q = np.asarray(line, dtype=float) * size / 2
        for a, b in zip(q[:-1], q[1:]):
            d = unit(b - a) * size * thick / 2
            s = np.array((-d[1], d[0]))
            c = [a - d - s, b + d - s, b + d + s, a - d + s]
            p += [(c[0], c[1], c[2]), (c[0], c[2], c[3])]
    p = np.concatenate((np.array(p) + (x, y), np.full((len(p), 3, 1), z)), 2)
    return [(role, p, np.broadcast_to((0.0, 0.0, 1.0), p.shape).copy())]


def ring_line(r, x=0.0, y=0.0, a=0.0, b=math.tau, steps=10):
    t = np.linspace(a, b, steps + 1)
    return np.stack((x + np.cos(t) * r, y + np.sin(t) * r), 1)
