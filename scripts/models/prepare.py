"""
Turns a downloaded 3D model into a small device for packages/render/models/. Only someone who adds a device runs it:

    blender -b --factory-startup --disable-autoexec --python scripts/models/prepare.py -- <folder> [device ...]

<folder> holds one folder for each file, named by its Sketchfab id, with `model.glb` in it. What becomes of each file is
in `recipes.py`. Kept is only the shape of the body, each part under the name of what it is made of. Logos, makers'
names, wallpapers and pictures of screens are left out, and so are all textures. The screen itself is ours.

Written: `<device>.glb` in millimetres, upright, its screen facing +z, the middle of its front at the origin. A laptop
is open by 110 degrees. packages/render/src/shapes.ts holds the measures that lay out pictures, and CREDITS.md names
everyone whose work this is.
"""
import json
import math
import os
import re
import struct
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
from recipes import RECIPES  # noqa: E402

OUT = os.path.join(HERE, "../../packages/render/models")
CODE = os.path.join(HERE, "../../packages/render/src/shapes.ts")
# Rows of the turn from the file's axes to ours: x to the right, y up, z towards whoever looks at the screen.
TURNS = {
    "+y": ((-1, 0, 0), (0, 0, 1), (0, 1, 0)),
    "-y": ((1, 0, 0), (0, 0, 1), (0, -1, 0)),
    "+x": ((0, 1, 0), (0, 0, 1), (1, 0, 0)),
    "-x": ((0, -1, 0), (0, 0, 1), (-1, 0, 0)),
    "-z, head -y": ((1, 0, 0), (0, -1, 0), (0, 0, -1)),
}
# The base of a laptop is turned back this far, so that its keys show a little when the screen faces the viewer.
OPEN = 70
HULL = 260


def called(recipe, material, name):
    """What a part is made of here."""
    for pattern, role in recipe["parts"]:
        if re.search(pattern, f"{material}|{name}"):
            return role
    raise SystemExit(f"{recipe['id']}: what is {material}|{name}?")


def near(co, area, room=0.0):
    return all(area[0][i] - room <= co[i] <= area[1][i] + room for i in range(3))


def tidy(o, thin, ratio, logo):
    """Closes a logo that is cut into the back, and draws the same shape with fewer triangles."""
    mesh = o.data
    smooth = mesh.normals_domain != "FACE"
    size = max(o.dimensions) / max(o.matrix_world.to_scale())
    b = bmesh.new()
    b.from_mesh(mesh)
    # Joined first, or a smaller mesh would come apart at its seams.
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=size * 1e-5)
    if logo is not None:
        rim = [e for e in b.edges if e.is_boundary and all(logo(v.co) for v in e.verts)]
        if not rim:
            raise SystemExit("no hole where the logo was")
        bmesh.ops.edgeloop_fill(b, edges=rim)
        # Nor does its outline stay behind as edges in a flat face.
        inside = [v for v in b.verts if logo(v.co)]
        bmesh.ops.dissolve_limit(b, angle_limit=math.radians(1), verts=inside, edges=list({e for v in inside for e in v.link_edges}))
        if any(e.is_boundary and all(logo(v.co) for v in e.verts) for e in b.edges):
            raise SystemExit("the hole of the logo is still there")
    if thin:
        bmesh.ops.dissolve_limit(b, angle_limit=math.radians(thin), verts=b.verts, edges=b.edges)
    bmesh.ops.triangulate(b, faces=b.faces)
    b.to_mesh(mesh)
    b.free()
    if "custom_normal" in mesh.attributes:
        mesh.attributes.remove(mesh.attributes["custom_normal"])
    if ratio < 1:
        o.modifiers.new("less", "DECIMATE").ratio = ratio
    if smooth:
        mesh.shade_smooth()
        mesh.set_sharp_from_angle(angle=math.radians(35))
        # Large faces keep their own direction, and only the narrow ones round an edge blend.
        o.modifiers.new("flat", "WEIGHTED_NORMAL").keep_sharp = True


def shade_of(o):
    """How light the file's picture paints each triangle, from 0 to 1."""
    mesh = o.data
    tree = mesh.materials[0].node_tree
    image = next(l.from_node for l in tree.links if l.to_socket.name == "Base Color").image
    w, h = image.size
    pixels = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    pixels = pixels.reshape(h, w, 4)[:, :, :3].mean(2)
    uv = np.empty(len(mesh.loops) * 2)
    mesh.uv_layers[0].data.foreach_get("uv", uv)
    mesh.calc_loop_triangles()
    loops = np.empty(len(mesh.loop_triangles) * 3, dtype=np.int32)
    mesh.loop_triangles.foreach_get("loops", loops)
    at = uv.reshape(-1, 2)[loops].reshape(-1, 3, 2).mean(1) % 1
    return pixels[(at[:, 1] * h).astype(int) % h, (at[:, 0] * w).astype(int) % w]


def read(recipe, folder):
    """Every part that stays, as [what it is made of, piece, corners, normals, name], three corners to a triangle.
    Measured from the file's lowest corner, in lengths of its longest side, and turned to our axes."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(folder, recipe["uid"], "model.glb"))
    turn = np.array(TURNS[recipe["front"]], dtype=float)
    objects = [(o, f"{o.data.materials[0].name if o.data.materials else ''}|{o.name}") for o in bpy.context.scene.objects if o.type == "MESH"]
    objects = [(o, name) for o, name in objects if name not in recipe.get("aside", [])]
    corners = np.array([o.matrix_world @ v.co for o, _ in objects for v in o.data.vertices])
    low = corners.min(0)
    size = float((corners.max(0) - low).max())
    logo = recipe.get("logo", {})
    parts = []
    for o, name in objects:
        role = called(recipe, *name.split("|", 1))
        if role is None:
            continue
        less = next((n for p, n in recipe.get("thin", []) if re.search(p, name)), (0, 1))
        if "drop" in logo and re.search(logo["drop"], name):
            b = bmesh.new()
            b.from_mesh(o.data)
            gone = [v for v in b.verts if near((np.array(o.matrix_world @ v.co) - low) / size, logo["box"])]
            bmesh.ops.delete(b, geom=gone, context="VERTS")
            b.to_mesh(o.data)
            b.free()
        cut = "cut" in logo and re.search(logo["cut"], name)
        if less != (0, 1) or cut:
            tidy(o, *less, (lambda co, o=o: near((np.array(o.matrix_world @ co) - low) / size, logo["box"])) if cut else None)
        bpy.context.view_layer.update()
        mesh = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        mesh.calc_loop_triangles()
        if not len(mesh.loop_triangles):
            continue
        place = np.array(o.matrix_world)
        co = np.empty(len(mesh.vertices) * 3)
        mesh.vertices.foreach_get("co", co)
        loops = np.empty(len(mesh.loop_triangles) * 3, dtype=np.int32)
        mesh.loop_triangles.foreach_get("loops", loops)
        corner = np.empty(len(mesh.loops), dtype=np.int32)
        mesh.loops.foreach_get("vertex_index", corner)
        normal = np.empty(len(mesh.loops) * 3)
        mesh.corner_normals.foreach_get("vector", normal)
        p = co.reshape(-1, 3)[corner[loops]] @ place[:3, :3].T + place[:3, 3]
        n = unit(normal.reshape(-1, 3)[loops] @ np.linalg.inv(place[:3, :3]))
        # Files that mirror a part leave its faces looking the other way than its normals.
        t, m = p.reshape(-1, 3, 3), n.reshape(-1, 3, 3)
        wrong = (np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]) * m.sum(1)).sum(1) < 0
        t[wrong], m[wrong] = t[wrong][:, ::-1], m[wrong][:, ::-1]
        p, n = (t.reshape(-1, 3) - low) / size @ turn.T, m.reshape(-1, 3) @ turn.T
        piece = next((i for q, i in recipe.get("pieces", []) if re.search(q, name)), 0)
        painted = next((steps for q, steps in recipe.get("painted", []) if re.search(q, name)), None)
        if painted:
            shades = np.repeat(shade_of(o), 3)
            least = -1
            for most_, role in painted:
                which = (shades > least) & (shades <= most_)
                parts.append([role, piece, p[which], n[which], f"{name}|{role}"])
                least = most_
        else:
            parts.append([role, piece, p, n, name])
    if "foot" in recipe:
        # What lies flat is the foot, whatever it is joined to.
        for part in [q for q in parts if q[1] == 1]:
            flat = np.repeat(part[2].reshape(-1, 3, 3)[:, :, 1].max(1) < recipe["foot"], 3)
            if flat.any():
                parts.append([part[0], 2, part[2][flat], part[3][flat], part[4]])
                part[2], part[3] = part[2][~flat], part[3][~flat]
        parts = [q for q in parts if len(q[2])]
    return parts, turn


def unit(n):
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def of(parts, pattern):
    points = [p for _, _, p, _, name in parts if re.search(pattern, name)]
    if not points:
        raise SystemExit(f"nothing is called {pattern}")
    return np.concatenate(points)


def box(parts, pattern):
    points = of(parts, pattern)
    return points.min(0), points.max(0)


def about_x(degrees):
    a = math.radians(degrees)
    return np.array(((1, 0, 0), (0, math.cos(a), -math.sin(a)), (0, math.sin(a), math.cos(a))))


def upright(parts, piece, screen, hinge):
    """Turns a piece about its hinge until the screen on it stands straight up."""
    points = of(parts, screen)
    middle = points.mean(0)
    _, _, axes = np.linalg.svd(np.unique(points, axis=0) - middle, full_matrices=False)
    up = max(axes[:2], key=lambda a: math.hypot(a[1], a[2]))
    if (middle - hinge)[1:] @ up[1:] < 0:
        up = -up
    m = about_x(math.degrees(math.atan2(-up[2], up[1])))
    for part in parts:
        if part[1] == piece:
            part[2] = (part[2] - hinge) @ m.T + hinge
            part[3] = part[3] @ m.T


def corner_of(points):
    """Radius of the corners of a flat shape, from how far they stay behind those of its box."""
    lo, hi = points.min(0)[:2], points.max(0)[:2]
    gaps = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            tip = np.array((hi[0] if sx > 0 else lo[0], hi[1] if sy > 0 else lo[1]))
            gaps.append((tip @ (sx, sy) - (points[:, :2] @ (sx, sy)).max()) / math.sqrt(2))
    return float(np.median(gaps)) / (math.sqrt(2) - 1)


def height_at(parts, x, y=0.0):
    """How far forward the front is at a point, and what is there."""
    best = (-1e9, None)
    for role, piece, p, _, _ in parts:
        if piece:
            continue
        t = p.reshape(-1, 3, 3)
        near = (t[:, :, 0].min(1) <= x) & (t[:, :, 0].max(1) >= x) & (t[:, :, 1].min(1) <= y) & (t[:, :, 1].max(1) >= y)
        for a, b, c in t[near]:
            m = np.array(((b[0] - a[0], c[0] - a[0]), (b[1] - a[1], c[1] - a[1])))
            if abs(np.linalg.det(m)) < 1e-9:
                continue
            u, v = np.linalg.solve(m, (x - a[0], y - a[1]))
            if u >= -1e-6 and v >= -1e-6 and u + v <= 1 + 1e-6:
                z = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2])
                if z > best[0]:
                    best = (float(z), role)
    return best


def hull_of(points):
    """A few hundred points that a piece fits in, for measuring it."""
    b = bmesh.new()
    for p in np.unique(np.round(points, 2), axis=0):
        b.verts.new(p)
    out = bmesh.ops.convex_hull(b, input=b.verts)
    left = np.array([v.co[:] for v in out["geom"] if isinstance(v, bmesh.types.BMVert)])
    b.free()
    # The furthest point in each of many directions.
    k = np.arange(HULL) + 0.5
    phi, theta = np.arccos(1 - 2 * k / HULL), math.pi * (1 + 5**0.5) * k
    ways = np.stack((np.cos(theta) * np.sin(phi), np.sin(theta) * np.sin(phi), np.cos(phi)), 1)
    corners = np.array([(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)])
    ways = np.concatenate((ways, corners, np.eye(3), -np.eye(3)))
    return left[np.unique((left @ ways.T).argmax(0))]


def keys_of(points):
    """The middle, size and top of every key, row by row from the back and from left to right."""
    t = np.round(points, 2)
    corners, index = np.unique(t, axis=0, return_inverse=True)
    index = index.reshape(-1, 3)
    of_ = np.arange(len(corners))
    while True:
        least = of_[index].min(1)
        new = of_.copy()
        np.minimum.at(new, index.reshape(-1), np.repeat(least, 3))
        if (new == of_).all():
            break
        of_ = new
    keys = []
    for one in np.unique(of_):
        q = corners[of_ == one]
        lo, hi = q.min(0), q.max(0)
        if (hi - lo)[:2].min() > 3 and hi[2] > points[:, 2].max() - 1:
            keys.append([*((lo + hi) / 2)[:2], *(hi - lo)[:2], hi[2]])
    rows = []
    for key in sorted(keys, key=lambda k: -k[1]):
        if not rows or abs(rows[-1][0][1] - key[1]) > 5:
            rows.append([])
        rows[-1].append(key)
    return [sorted(row) for row in rows]


def glb(path, meshes, places, extras):
    """Positions and normals as 16 bit numbers (KHR_mesh_quantization), a mesh for each material of each piece."""
    data = bytearray()
    views, accessors, nodes, out, names = [], [], [], [], []
    most = max(np.abs(p).max() for _, _, p, _ in meshes)

    def view(b, target, stride=None):
        while len(data) % 4:
            data.append(0)
        views.append({"buffer": 0, "byteOffset": len(data), "byteLength": len(b), "target": target, **({"byteStride": stride} if stride else {})})
        data.extend(b)
        return len(views) - 1

    for role, piece, p, n in meshes:
        q = np.zeros((len(p), 4), dtype=np.int16)
        q[:, :3] = np.round(p / most * 32767)
        m = np.zeros((len(p), 4), dtype=np.int16)
        m[:, :3] = np.round(np.clip(n, -1, 1) * 32767)
        both, index = np.unique(np.concatenate((q, m), 1), axis=0, return_inverse=True)
        index = index.reshape(-1, 3)
        # Corners that fell together leave nothing to draw.
        index = index[(index[:, 0] != index[:, 1]) & (index[:, 1] != index[:, 2]) & (index[:, 0] != index[:, 2])]
        small = len(both) < 65535
        first = len(accessors)
        lo, hi = both[:, :3].min(0).tolist(), both[:, :3].max(0).tolist()
        accessors.append({"bufferView": view(both[:, :4].tobytes(), 34962, 8), "componentType": 5122, "normalized": True, "count": len(both), "type": "VEC3", "min": lo, "max": hi})
        accessors.append({"bufferView": view(both[:, 4:].tobytes(), 34962, 8), "componentType": 5122, "normalized": True, "count": len(both), "type": "VEC3"})
        accessors.append({"bufferView": view(index.astype(np.uint16 if small else np.uint32).tobytes(), 34963), "componentType": 5123 if small else 5125, "count": int(index.size), "type": "SCALAR"})
        if role not in names:
            names.append(role)
        out.append({"name": role, "primitives": [{"attributes": {"POSITION": first, "NORMAL": first + 1}, "indices": first + 2, "material": names.index(role)}]})
        turned, at = places[piece]
        a = math.radians(turned) / 2
        nodes.append({"name": f"{role}.{piece}", "mesh": len(out) - 1, "scale": [most] * 3, "rotation": [math.sin(a), 0, 0, math.cos(a)], "translation": [float(v) for v in at], "extras": {"piece": piece}})
    head = {
        "asset": {"version": "2.0", "generator": "Storelit scripts/models/prepare.py", "copyright": extras["credit"]},
        "extensionsUsed": ["KHR_mesh_quantization"],
        "extensionsRequired": ["KHR_mesh_quantization"],
        "scene": 0,
        "scenes": [{"nodes": list(range(len(nodes))), "extras": extras}],
        "nodes": nodes,
        "meshes": out,
        "materials": [{"name": n, "doubleSided": True} for n in names],
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": len(data) + (-len(data)) % 4}],
    }
    text = json.dumps(head, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    data.extend(b"\0" * (-len(data) % 4))
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(data)))
        f.write(struct.pack("<I4s", len(text), b"JSON") + text + struct.pack("<I4s", len(data), b"BIN\0") + data)
    return sum(a["count"] for a in accessors if a["type"] == "SCALAR") // 3


def prepare(recipe, folder):
    parts, turn = read(recipe, folder)
    hinge = None
    if "hinge" in recipe:
        screen, at = recipe["hinge"]
        # As a part's place in the file: from its lowest corner, in lengths of its longest side.
        hinge = turn @ np.array(at)
        upright(parts, 0, screen, hinge)
    if "bezel" in recipe:
        # One mesh for the whole lid: what lies flat in front goes round the screen, and is black like glass. It is
        # found by its place, as the faces of some files point inwards.
        part = next(q for q in parts if re.search(recipe["bezel"], q[4]))
        faces, z = part[3].reshape(-1, 3, 3)[:, :, 2], part[2].reshape(-1, 3, 3)[:, :, 2]
        flat = np.repeat((np.abs(faces).min(1) > 0.9) & (z.min(1) > (z.min() + z.max()) / 2), 3)
        parts.append(["front", part[1], part[2][flat], part[3][flat], part[4] + "|front"])
        part[2], part[3] = part[2][~flat], part[3][~flat]
    # The front of the body, without its buttons, at its real size. Files are often a hundredth or two off.
    lo, hi = box(parts, recipe["outer"])
    w, h, d = recipe["size"]
    k = np.array((w / (hi[0] - lo[0]), 0, 0))
    k[1] = h / (hi[1] - lo[1]) if h else k[0]
    k[2] = d / (hi[2] - lo[2]) if d else k[0]
    h = h or round(float((hi[1] - lo[1]) * k[1]), 2)
    glass = [q for q in parts if q[1] == 0 and q[0] == "front"]
    front = max(box([q], ".")[1][2] for q in glass or [q for q in parts if q[1] == 0 and q[0] in ("body", "screen")])
    if recipe.get("opens") or "foot" in recipe:
        # Right beside the screen, or the lip of a hinge would count as the front.
        a, b = box(parts, recipe["screen"])
        out = (hi[0] - lo[0]) * 0.004
        front = max(height_at(parts, x, y)[0] for x, y in ((a[0] - out, (a[1] + b[1]) / 2), (b[0] + out, (a[1] + b[1]) / 2)))
    off = np.array(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, front))
    places = {0: (0, (0, 0, 0)), 1: (0, (0, 0, 0)), 2: (0, (0, 0, 0))}
    for part in parts:
        if hinge is not None and part[1] and recipe.get("opens"):
            # The base of a laptop, flat in its own measure: y towards the hinge, z out of the keys.
            part[2] = ((part[2] - hinge) * (k[0], k[0], k[1]))[:, (0, 2, 1)] * (1, -1, 1)
            part[3] = part[3][:, (0, 2, 1)] * (1, -1, 1)
        else:
            part[2] = (part[2] - off) * k
            part[3] = unit(part[3] / k)
    if recipe.get("opens"):
        places[1] = (-OPEN, (0, *((hinge - off) * k)[1:]))
    for part in parts:
        # Letters that lie in the face of their key would flicker in and out of it.
        if part[0] == "print":
            part[2] = part[2] + (0, 0, recipe.get("lift", 0.08))
    lo, hi = box(parts, recipe["outer"])
    depth = d or round(float(hi[2] - lo[2]), 2)
    # What is left of the front round a screen of exactly the shape of the real one's pixels.
    ratio = recipe["pixels"][0] / recipe["pixels"][1]
    own = [box(parts, recipe["screen"])[i] for i in (0, 1)]
    wide, tall = own[1][0] - own[0][0], own[1][1] - own[0][1]
    even = (w - h * ratio) / 2 / (1 - ratio)
    desk = recipe.get("opens") or "foot" in recipe
    if not desk and even > (w - wide) / 2 - 0.1:
        side = max(even, recipe.get("edge", 0))
        above = below = (h - (w - side * 2) / ratio) / 2
    else:
        wide = min(wide, tall * ratio)
        side = (w - wide) / 2
        above = h / 2 - (own[0][1] + own[1][1]) / 2 - wide / ratio / 2
        below = h - above - wide / ratio
    shape = {"size": [w, h, depth], "edge": [round(float(v), 2) for v in (side, above, below)]}
    if desk:
        # Our glass closes what the file's own opening leaves beside a screen of the right shape.
        gap = (own[1] - own[0] - ((w - side * 2), h - above - below, 0)) / 2
        shape["gap"] = [round(float(max(0, v)), 2) for v in gap[:2]]
    if desk and own[1][2] < -1:
        # Set back in its frame.
        shape["sunk"] = round(float(-own[1][2]), 2)
    if not desk:
        # We lay our own glass over the front, which hides the file's own notch or hole. It starts where the metal ends,
        # and bends with the front, which some phones round off at the sides.
        fronts = [(x, *height_at(parts, w / 2 - x, h * 0.02)) for x in np.arange(0.1, w / 4, 0.1)]
        rim = recipe.get("rim") or next(x for x, z, role in fronts if role in ("front", "screen") and z > -4) + 0.15
        curve = [(x, z) for x, z, _ in fronts if x >= rim]
        shape["corner"] = round(corner_of(np.concatenate([q[2] for q in parts if q[1] == 0 and q[0] in ("body", "back", "seam", "front")])), 2)
        if "rim" in recipe:
            pass
        elif next(x for x, z in curve if z > -0.1) - rim > 0.7:
            bend = []
            for x, z in curve:
                if not bend or abs(z - bend[-1][1]) > 0.12 or z > -0.03:
                    bend.append([round(float(x), 2), round(float(min(0, z)), 2)])
                if z > -0.03:
                    break
            shape["bend"] = bend
        else:
            rim = next(x for x, z in curve if z > -0.1)
        shape["rim"] = round(float(rim), 2)
    groups = {}
    for role, piece, p, n, _ in parts:
        if role != "screen":
            groups.setdefault((piece, role), []).append((p, n))
    meshes = [(role, piece, np.concatenate([p for p, _ in q]), np.concatenate([n for _, n in q])) for (piece, role), q in sorted(groups.items())]
    pieces = sorted({m[1] for m in meshes})
    hulls = [[round(float(v), 2) for v in hull_of(np.concatenate([m[2] for m in meshes if m[1] == piece])).reshape(-1)] for piece in pieces]
    path = os.path.join(OUT, f"{recipe['id']}.glb")
    link = f"https://sketchfab.com/3d-models/{recipe['uid']}"
    extras = {"shape": shape, "hulls": hulls}
    if "letters" in recipe:
        rows = keys_of(groups[(1, "key")][0][0])
        if [len(r) for r in rows] != [len(r) for r in recipe["letters"]]:
            for r in rows:
                print(len(r), [f"{k[0]:.0f}:{k[2]:.0f}x{k[3]:.0f}" for k in r])
            raise SystemExit(f"{recipe['id']}: rows of {[len(r) for r in rows]} keys")
        print_ = []
        for row, texts in zip(rows, recipe["letters"]):
            for (x, y, wide, high, _), text in zip(row, texts):
                if text:
                    print_.append([text, *(round(float(v), 2) for v in (x, y, min(wide, high) * (0.17 if len(text) > 1 else 0.36)))])
        extras["letters"] = {"z": round(float(max(k[4] for r in rows for k in r)), 2), "print": print_}
    tris = glb(path, meshes, places, {**extras, "credit": f"{recipe['title']} by {recipe['author']}, {link}, CC BY 4.0, changed"})
    print(f"MADE {recipe['id']}: {tris} triangles, {os.path.getsize(path) // 1024} KB, {json.dumps(shape)}, file's screen {[round(float(v), 1) for v in (*(own[1] - own[0])[:2], (own[1] - own[0])[0] / (own[1] - own[0])[1] / ratio)]}, {sorted({m[0] for m in meshes})}")
    return shape


def head_of(path):
    with open(path, "rb") as f:
        length = struct.unpack("<12xI4x", f.read(20))[0]
        return json.loads(f.read(length))["scenes"][0]["extras"]


def write_lists():
    """What the code and the reader need to know about all models, from the models themselves."""
    here = [r for r in RECIPES if os.path.exists(os.path.join(OUT, f"{r['id']}.glb"))]
    shapes = {r["id"]: head_of(os.path.join(OUT, f"{r['id']}.glb"))["shape"] for r in here}
    with open(CODE, "w") as f:
        f.write(f"""/** Measures of the devices in packages/render/models, in millimetres. Written by scripts/models/prepare.py. */
export interface DeviceShape {{
  /** Width, height and depth of the front's body, without buttons, cameras and stand. */
  size: readonly [number, number, number]
  /** Beside, above and below the screen. */
  edge: readonly [number, number, number]
  /** Radius of the body's corners, of phones and tablets. */
  corner?: number
  /** Where our glass starts, from the side. */
  rim?: number
  /** Where the front bends back at its sides: how far in, and how far back. */
  bend?: readonly (readonly [number, number])[]
  /** How much wider and higher the hole for the screen is than the screen, on each side. */
  gap?: readonly [number, number]
  /** How far the screen lies behind the front. */
  sunk?: number
}}
export const SHAPES = {json.dumps(shapes)} as const satisfies Record<string, DeviceShape>
""")
    rows = "\n".join(f"| `{r['id']}.glb` | [{r['title']}](https://sketchfab.com/3d-models/{r['uid']}) | {r['author']} |" for r in here)
    with open(os.path.join(OUT, "CREDITS.md"), "w") as f:
        f.write(f"""# Device models

These 3D models were made by the people named here and are used under the
[Creative Commons Attribution 4.0 International licence](https://creativecommons.org/licenses/by/4.0/) (CC BY 4.0). They
come from Sketchfab, as published again in the [Objaverse](https://objaverse.allenai.org/) collection.

| File | Original | Author |
|---|---|---|
{rows}

What we changed: logos, makers' names, wallpapers, pictures of screens and all textures are taken out, holes that logos
left are closed, meshes are made smaller, laptops are opened and screens set upright, sizes are set to those of the real
devices, and the front glass and the screen are our own. Every change is in `scripts/models`.

The authors do not endorse Storelit. The devices they show are products of their makers, who have nothing to do with
Storelit either. Apple, iPhone, iPad, MacBook and iMac are trademarks of Apple Inc.
""")


args = sys.argv[sys.argv.index("--") + 1 :]
for r in RECIPES:
    if r["id"] in args[1:] or len(args) == 1:
        prepare(r, args[0])
write_lists()
