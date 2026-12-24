"""
Draws the devices of packages/render/models/. Only someone who adds or changes a device runs it:

    blender -b --factory-startup --python scripts/models/draw.py -- [device ...]

What each device looks like is in `phones.py`, `laptops.py` and `screens.py`, and what they are made from in `shapes.py`.
Everything is our own drawing. Sizes and screens are those that the makers print in their public specifications; where
cameras, buttons, keys and stands sit is judged by eye. No file, technical drawing or logo of a maker is used.

Written: `<device>.glb` in millimetres, upright, its screen facing +z, the middle of its front at the origin. A laptop
is open by 110 degrees, a folding phone lies open. packages/render/src/shapes.ts holds the measures that lay out pictures. The screen, and the glass
round it, are added by packages/render/src/solid.ts.
"""
import json
import math
import os
import struct
import sys

import bmesh
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import laptops  # noqa: E402
import phones  # noqa: E402
import screens  # noqa: E402

DEVICES = {**phones.DEVICES, **laptops.DEVICES, **screens.DEVICES}
OUT = os.path.join(HERE, "../../packages/render/models")
CODE = os.path.join(HERE, "../../packages/render/src/shapes.ts")
HULL = 260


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
        "asset": {"version": "2.0", "generator": "Storelit scripts/models/draw.py", "copyright": "Drawn for Storelit, MIT licence"},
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


def draw(name):
    """A device is its measures, and for each piece where it stands (degrees about x, then a place) and its shapes. A
    folding phone is drawn open: two halves and the bar behind the hinge. It has measures for each way it is seen."""
    shape, pieces, *flat = DEVICES[name]()
    groups, places, all_ = {}, {}, {}
    for piece, (place, parts) in enumerate(pieces):
        places[piece] = place
        for role, p, n in parts:
            # Seen from the side that the normals point to, corners run counterclockwise.
            wrong = (np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]) * n.sum(1)).sum(1) < 0
            p, n = p.copy(), n.copy()
            p[wrong], n[wrong] = p[wrong][:, ::-1], n[wrong][:, ::-1]
            groups.setdefault((piece, role), []).append((p.reshape(-1, 3), n.reshape(-1, 3)))
            all_.setdefault(piece, []).append(p.reshape(-1, 3))
    meshes = [(role, piece, np.concatenate([p for p, _ in q]), np.concatenate([n for _, n in q])) for (piece, role), q in sorted(groups.items())]
    hulls = [[round(float(v), 2) for v in hull_of(np.concatenate(all_[i])).reshape(-1)] for i in range(len(pieces))]
    path = os.path.join(OUT, f"{name}.glb")
    tris = glb(path, meshes, places, {"shape": shape, **({"open": flat[0]} if flat else {}), "hulls": hulls})
    print(f"MADE {name}: {tris} triangles, {os.path.getsize(path) // 1024} KB, {sorted({m[0] for m in meshes})}")


def shapes_in(name):
    with open(os.path.join(OUT, f"{name}.glb"), "rb") as f:
        length = struct.unpack("<12xI4x", f.read(20))[0]
        extras = json.loads(f.read(length))["scenes"][0]["extras"]
        return {name: extras["shape"], **({f"{name}-open": extras["open"]} if "open" in extras else {})}


def write_measures():
    """What the code needs to know about all models, from the models themselves."""
    shapes = {id_: shape for name in DEVICES for id_, shape in shapes_in(name).items()}
    with open(CODE, "w") as f:
        f.write(f"""/** Measures of the devices in packages/render/models, in millimetres. Written by scripts/models/draw.py. */
export interface DeviceShape {{
  /** Width, height and depth of the front's body, without buttons, cameras and stand. */
  size: readonly [number, number, number]
  /** Beside, above and below the screen. */
  edge: readonly [number, number, number]
  /** Radius of the body's corners, of phones and tablets. */
  corner?: number
  /** Radius of the screen's corners, above and below, where they do not follow the body's. */
  round?: readonly [number, number]
  /** Where our glass starts, from the side. */
  rim?: number
  /**
   * What sits over the screen: its width, its height, and its middle below the screen's upper edge. A fourth number is
   * how far that is to the right of the screen's middle.
   */
  cut?: readonly [number, number, number, number?]
  /** Radius of the corners at the hinge, on the left of a folding phone that is shut: of its body and of its screen. */
  hinge?: readonly [number, number]
  /** How far in front of its inner glass a folding phone turns, and how far the bar at its hinge sticks out when shut. */
  pivot?: number
  spine?: number
}}
export const SHAPES = {json.dumps(shapes)} as const satisfies Record<string, DeviceShape>
""")


args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
for name in args or DEVICES:
    if name != "measures":
        draw(name)
# Several of these may run at once, one for each device. The one that ends the work writes the measures.
if not args or "measures" in args:
    write_measures()
