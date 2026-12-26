"""
Makes the sets and things of packages/render/sets/. Only someone who adds or changes one runs it:

    python3 scripts/sets/make.py [name ...]             every one, or those that are named
    python3 scripts/sets/make.py --draft=out/sets dunes   small and quick, as PNG files in three palettes, to look at

Needs Blender, and Python with numpy, scipy and Pillow. What is built stands in `worlds.py` and `things.py`, and what it is built from in
`stage.py`. Everything is our own: no downloaded model, picture or light.

A file holds light and not colours. `<name>.light.avif` has in red, green and blue how much light falls on what is painted
in the theme's ground, accent and alt. `<name>.rest.avif` has the same for white and ink, and in blue what the photograph
covers. A value v is ((v / 255) ** 2.2) * light, where `light` stands in packages/templates/src/scenery.ts, which this
writes too. `.small` files are a quarter as wide, for previews.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "../..")
OUT = os.path.join(ROOT, "packages/render/sets")
CODE = os.path.join(ROOT, "packages/templates/src/scenery.ts")
KNOWN = os.path.join(HERE, "measures.json")
SMALLER = 4
args = [a for a in sys.argv[1:] if not a.startswith("--")]
option = {a[2:].split("=")[0]: a.split("=")[-1] for a in sys.argv[1:] if a.startswith("--")}
draft = option.get("draft")


def names():
    sys.dont_write_bytecode = True
    found = []
    for file in ("worlds.py", "things.py"):
        text = open(os.path.join(HERE, file)).read()
        found.append([n.strip() for n in text.split("ALL = [")[1].split("]")[0].split(",") if n.strip()])
    return found


SETS, THINGS = names()


def light_of(planes):
    """The brightest there is, but not a few glints."""
    top = float(np.percentile(planes[..., :5].max(-1), 99.9))
    return round(min(4.0, max(1.0, top * 1.02)), 3)


def spread(planes):
    """
    Colours of a thing without what is behind it, carried on past its edge. A picture that is made smaller mixes
    neighbours, and nothing dark may get in from outside.
    """
    a = planes[..., 5]
    lit = planes[..., :5] / np.maximum(a, 1e-3)[..., None]
    lit[a < 0.02] = 0
    near = ndimage.distance_transform_edt(a < 0.02, return_distances=False, return_indices=True)
    planes[..., :5] = lit[near[0], near[1]]
    return planes


def save(planes, name, light, quality):
    v = np.clip(planes, 0, None)
    v[..., :5] = np.clip(v[..., :5] / light, 0, 1) ** (1 / 2.2)
    v = (np.clip(v, 0, 1) * 255 + 0.5).astype(np.uint8)
    for which, layers in (("light", v[..., :3]), ("rest", v[..., 3:6])):
        im = Image.fromarray(layers)
        for size, end in ((1, ""), (SMALLER, ".small")):
            small = im if size == 1 else im.resize((round(im.width / size), round(im.height / size)), Image.LANCZOS)
            path = f"{OUT}/{name}.{which}{end}.avif"
            # In one go, so that nothing reads half a file.
            small.save(f"{path}.part", "AVIF", quality=quality, subsampling="4:4:4", speed=5)
            os.replace(f"{path}.part", path)


def bloom(planes, strength):
    """Light that spreads in a lens. It adds up, so each paint keeps its own."""
    h = planes.shape[0]
    soft = sum(ndimage.gaussian_filter(np.clip(planes[..., :5], 0, 6), (h * r, h * r, 0)) * k for r, k in ((0.012, 0.5), (0.04, 0.32), (0.11, 0.18)))
    planes[..., :5] += soft * strength
    return planes


def make(name):
    with tempfile.TemporaryDirectory() as tmp:
        is_set = name in SETS
        px, samples = (200, 32) if draft else (1080, 160) if is_set else (560, 160)
        run = subprocess.run(["blender", "-b", "--factory-startup", "--python-exit-code", "1", "--python", os.path.join(HERE, "draw.py"), "--", name, str(px), str(samples), tmp], capture_output=True, text=True)
        if run.returncode or not os.path.exists(f"{tmp}/{name}.json"):
            raise SystemExit(f"{name}: {run.stdout[-1500:]}\n{run.stderr[-3000:]}")
        info = json.load(open(f"{tmp}/{name}.json"))
        files = [(n, np.load(f"{tmp}/{n}.npy").astype(np.float32)) for n in ([name, f"{name}.front"] if info["front"] else [name])]
        glow = info.pop("bloom", 0)
        files = [(n, bloom(p, glow) if glow and not n.endswith(".front") else p) for n, p in files]
        if draft:
            os.makedirs(draft, exist_ok=True)
            for n, p in files:
                np.save(f"{draft}/{n}.npy", p.astype(np.float16))
            return name, info
        light = light_of(np.concatenate([p.reshape(-1, 6) for _, p in files])[None])
        for n, p in files:
            save(spread(p) if n.endswith(".front") or not is_set else p, n.replace("_", "-"), light, 74 if is_set else 76)
        h, w = files[0][1].shape[:2]
        return name, {**info, "width": w, "height": h, "light": light}


def write(all):
    with open(KNOWN, "w") as f:
        json.dump(all, f, indent=1)
    lines = [
        "/** Written by `scripts/sets/make.py`. What there is to photograph, and the measures of each. */",
        "export interface Scenery {",
        "  kind: 'set' | 'thing'",
        "  about: string",
        "  /** Pixels of the photograph. */",
        "  width: number",
        "  height: number",
        "  /** The same in widths of a phone picture. */",
        "  wide: number",
        "  high: number",
        "  /** The light that the highest stored value stands for. */",
        "  light: number",
        "  /** Whether a part of it stands in front of the devices. */",
        "  front: boolean",
        "  /** How high above its lower edge the ground is on which a device stands. */",
        "  foot?: number",
        "  /** The shadow that its light throws. */",
        "  cast?: { x: number; y: number; blur: number; strength: number; floor: boolean }",
        "}",
        "export const SCENERY = {",
    ]
    for name in [*SETS, *THINGS]:
        if name in all:
            d = all[name]
            order = ["kind", "about", "width", "height", "wide", "high", "light", "front", "foot", "cast"]
            body = ", ".join(f"{k}: {json.dumps(d[k])}" for k in order if k in d)
            lines.append(f"  '{name.replace('_', '-')}': {{ {body} }},")
    lines += [
        "} as const satisfies Record<string, Scenery>",
        "export type SceneryId = keyof typeof SCENERY",
        "const idsOf = <K extends 'set' | 'thing'>(kind: K) =>",
        "  (Object.keys(SCENERY) as SceneryId[]).filter((id) => SCENERY[id].kind === kind) as unknown as [",
        "    { [I in SceneryId]: (typeof SCENERY)[I] extends { kind: K } ? I : never }[SceneryId],",
        "  ]",
        "export type SetId = (typeof SET_IDS)[number]",
        "export type ThingId = (typeof THING_IDS)[number]",
        "export const SET_IDS = idsOf('set')",
        "export const THING_IDS = idsOf('thing')",
        "",
    ]
    open(CODE, "w").write("\n".join(lines))
    subprocess.run(["npx", "biome", "check", "--write", CODE], cwd=ROOT, capture_output=True)


if __name__ == "__main__":
    wanted = [a.replace("-", "_") for a in args] or [*SETS, *THINGS]
    for n in wanted:
        if n not in (*SETS, *THINGS):
            raise SystemExit(f"There is no {n}. There are: {', '.join([*SETS, *THINGS])}")
    os.makedirs(OUT, exist_ok=True)
    known = json.load(open(KNOWN)) if os.path.exists(KNOWN) else {}
    # Sets fill the graphics card's memory at full size, so only small ones are made side by side.
    big = [n for n in wanted if n in SETS]
    small = [n for n in wanted if n not in SETS]
    for group, side in ((big, 4 if draft else 2), (small, 5)):
        with ThreadPoolExecutor(side) as pool:
            for name, info in pool.map(make, group):
                print(name, info, flush=True)
                known[name] = info
    if not draft:
        write(known)
