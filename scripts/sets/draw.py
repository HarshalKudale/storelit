"""
Photographs one set or thing. Started by make.py:

    blender -b --factory-startup --python scripts/sets/draw.py -- <name> <pixels for each width of a picture> <samples> <folder>

Writes what light falls on each paint, in six layers (ground, accent, alt, white, ink, and how much is covered), and what
the renderer needs to know about it.
"""
import json
import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import stage  # noqa: E402
import things  # noqa: E402
import worlds  # noqa: E402

name, px, samples, out = sys.argv[sys.argv.index("--") + 1 :]
px, samples = float(px), int(samples)
stage.reset()
sets = {w.__name__: w for w in worlds.ALL}
objects = {t.__name__: t for t in things.ALL}
if name in sets:
    make, view = sets[name], sets[name]()
    W, H, more = view.w, view.h, view.more
    parts = [False, True] if any(o.get("front") for o in bpy.context.scene.objects) else [False]
else:
    make = objects[name]
    W, H = things.studio(make)
    more, parts = {}, ["thing"]
w, h = round(W * px), round(H * px)
for part in parts:
    got = []
    for i in (0, 1):
        f = f"{out}/{name}-{part}-{i}.exr"
        stage.render(f, w, h, samples, i, None if part == "thing" else part, part == "thing")
        got.append(stage.pixels(f))
        os.remove(f)
    a, b = got
    planes = np.stack((a[..., 0], a[..., 1], a[..., 2], b[..., 0], b[..., 1], a[..., 3]), -1) / stage.ALBEDO
    planes[..., 5] *= stage.ALBEDO
    if part == "thing":
        # Without what catches the shadow, the thing alone. The shadow is made lighter, and ends before the edge does.
        bpy.data.objects["catcher"].hide_render = True
        f = f"{out}/{name}-alone.exr"
        stage.render(f, w, h, 32, 0, None, True)
        alone = stage.pixels(f)[..., 3]
        os.remove(f)
        shade = np.clip((b[..., 3] - alone) / np.maximum(1 - alone, 1e-3), 0, 1)
        x, y = np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h)
        edge = np.minimum(np.minimum(x, 1 - x) * W, np.minimum(y, 1 - y) * H) / 0.12
        edge = np.clip(edge, 0, 1) ** 2 * (3 - 2 * np.clip(edge, 0, 1))
        planes[..., 5] = alone + (1 - alone) * shade * 0.62 * edge
    np.save(f"{out}/{name}{'.front' if part is True else ''}.npy", planes.astype(np.float16))
about = " ".join(make.__doc__.split())
with open(f"{out}/{name}.json", "w") as f:
    json.dump({"kind": "set" if name in sets else "thing", "about": about, "wide": W, "high": H, "front": True in parts, **more}, f)
