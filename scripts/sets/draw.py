import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import stage  # noqa: E402
import worlds  # noqa: E402
import numpy as np

args = sys.argv[sys.argv.index("--") + 1:]
name, px, samples, out = args[0], int(args[1]), int(args[2]), args[3]
stage.reset()
view = getattr(worlds, name)()
W, H = view.w, view.h
w, h = round(W * px), round(H * px)
planes = {}
import bpy
has = any(o.get('front') for o in bpy.context.scene.objects)
for front in (False, True)[: 1 + has]:
    got = []
    for i in (0, 1):
        f = f"{out}/{name}-{int(front)}-{i}.exr"
        stage.render(f, w, h, samples, i, front)
        got.append(stage.pixels(f))
    planes[f"f{int(front)}"] = np.stack((got[0][..., 0], got[0][..., 1], got[0][..., 2], got[1][..., 0], got[1][..., 1], got[0][..., 3]), -1).astype(np.float16)
np.savez(f"{out}/{name}.npz", **planes)
