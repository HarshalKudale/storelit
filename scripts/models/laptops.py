"""
Laptops. The lid stands upright: x and y from its middle, z = 0 at its glass. The base has its own measure, from the
middle of its rear edge: x to the right, y towards the hinge, z out of the keys, and is turned back by OPEN degrees, so
that its keys show a little when the screen faces the viewer.
"""
import math

import numpy as np
from shapes import ON, Loop, box, button, circle, curve, cut, dot, moved, pill, plate, raised, rim, ring_line, slot, strokes, text, turned

OPEN = 70
LID = (0, (0, 0, 0))


def lid(w, h, thick, r, glass=0.7, soft=(1.6, 1.4), role="body", front="front"):
    """A lid with metal round a black front."""
    line = box(w, h, r, steps=18)
    a, b = soft
    edge = [(a + 0.3, -thick), *curve((a, -thick), (0, b - thick), "in", 8), *curve((0, -0.55), (0.3, -0.2), "z", 4), (glass - 0.1, -0.2)]
    out = rim(role, line, edge)
    out += [(role, p, -n) for role, p, n in plate(role, line.at(a + 0.3), -thick)]
    out += raised("dark", line, [(glass - 0.15, -0.25), (glass, -0.05), (glass + 0.1, 0)], front)
    return out


def deck(w, d, high, r, holes=(), soft=(8.0, 6.0), top=0.45, scoop=None, role="body"):
    """The base without what is in it. `scoop` is where a finger opens the lid: its width, how far in and how far down."""
    line = box(w, d, r, steps=18)
    push = None
    if scoop:
        wide, in_, down = scoop
        half = wide / 2
        line = cut(line, [(0, v, -1) for v in np.linspace(-half - 1.5, half + 1.5, 25)])

        def push(rows, normals):
            at = np.clip((half + 1.5 - np.abs(rows[..., 0])) / 3, 0, 1)
            at = at * at * (3 - 2 * at) * (rows[..., 1] < -d / 2 + 6)
            rise = np.clip(rows[..., 2] / down + 1, 0, 1)
            rows, normals = rows.copy(), normals.copy()
            rows[..., 1] += in_ * at * rise
            way = np.array((0, -down, in_)) / math.hypot(down, in_)
            part = (at * (rise > 0))[..., None]
            normals = normals * (1 - part) + way * part
            return rows, normals / np.linalg.norm(normals, axis=-1, keepdims=True)

    a, b = soft
    side = [(0, z) for z in np.linspace(b - high, -(scoop[2] if scoop else 1) - 0.01, 2)]
    up = [(0, z) for z in np.linspace(-scoop[2], -top, 5)] if scoop else []
    edge = [(a + 0.4, -high), *curve((a, -high), side[0], "in", 10, 1.8), side[1], *up, *curve((0, -top), (top * 0.8, 0), "z", 4)]
    out = rim(role, line, edge, push=push)
    top_ = np.column_stack((line.at(top * 0.8), np.zeros(len(line.p))))
    if push:
        top_, _ = push(top_[None], np.broadcast_to((0.0, 0.0, 1.0), top_[None].shape))
        top_ = top_[0]
    out += plate(role, top_, 0, [np.asarray(h) + (0, d / 2) for h in holes])
    out += [(role, p, -n) for role, p, n in plate(role, line.at(a + 0.4), -high)]
    return moved(out, 0, -d / 2)


def well(line, deep, floor, lip=0.25, wall="body"):
    """A hollow in the deck. Its hole there is `line.at(-lip)`."""
    return rim(wall, line, [(-lip, 0), (0, -lip), (0, -deep)]) + plate(floor, line.p, -deep)


def pad(line, deep=0.5, gap=0.13):
    """A trackpad: a flat face in a hair's gap. Its hole in the deck is `line.at(-gap)`."""
    out = rim("body", Loop(line.at(-gap), line.n), [(0, 0), (0, -deep)]) + plate("dark", line.at(-gap), -deep)
    return out + raised("body", line, [(0, -deep), (0, -0.16), (0.12, -0.05)])


def key(x, y, w, h, top=-0.15, floor=-1.3, r=1.7, role="key"):
    edge = [(0, floor), (0, top - 0.32), *curve((0, top - 0.32), (0.34, top), "z", 3)[1:]]
    return raised(role, box(w, h, r, x, y, 5), edge)


def grille(x0, x1, y0, y1, step=1.55, size=0.62, role="well"):
    """Rows of small holes, every second one moved by half."""
    out = []
    for j, y in enumerate(np.arange(y0, y1, step * 0.866)):
        for x in np.arange(x0 + (j % 2) * step / 2, x1, step):
            s = size / 2
            out += [((x - s, y, 0), (x, y - s, 0), (x + s, y, 0)), ((x - s, y, 0), (x + s, y, 0), (x, y + s, 0))]
    p = np.array(out) + (0, 0, 0.03)
    return [(role, p, np.broadcast_to((0.0, 0.0, 1.0), p.shape).copy())]


def hinge(long, r, y, z, role="dark"):
    bar = raised(role, circle(r, steps=20), [(0, 0), (0, long)])
    return turned(bar, ((0, 1, 0), (0, 0, 1), (1, 0, 0)), (-long / 2, y, z))


def feet(w, d, high, r=8.5, in_=26):
    out = []
    for x in (-1, 1):
        for y in (-in_, in_ - d):
            out += moved([(role, p * (1, 1, -1), n * (1, 1, -1)) for role, p, n in raised("dark", circle(r, 0, 0, 32), [(0, 0), (0.3, 0.8), (0.8, 1.0)])], x * (w / 2 - in_), y, -high)
    return out


def side(shape, w, y, z, at="left"):
    return turned(shape, ON[at], ((-w if at == "left" else w) / 2, y, z))


# What is printed on keys -------------------------------------------------------------------------------------------------

UP = [[(-0.6, 0.1), (0, 0.8), (0.6, 0.1)]]
SIGNS = {
    "shift": [[(0, 0.9), (-0.85, 0.05), (-0.4, 0.05), (-0.4, -0.7), (0.4, -0.7), (0.4, 0.05), (0.85, 0.05), (0, 0.9)]],
    "caps": [[(0, 0.95), (-0.85, 0.15), (-0.4, 0.15), (-0.4, -0.35), (0.4, -0.35), (0.4, 0.15), (0.85, 0.15), (0, 0.95)], [(-0.4, -0.8), (0.4, -0.8)]],
    "tab": [[(-0.9, 0), (0.6, 0)], [(0.15, 0.45), (0.6, 0), (0.15, -0.45)], [(0.9, 0.5), (0.9, -0.5)]],
    "return": [[(0.85, 0.6), (0.85, -0.2), (-0.8, -0.2)], [(-0.35, 0.25), (-0.8, -0.2), (-0.35, -0.65)]],
    "delete": [[(-0.95, 0), (-0.35, 0.6), (0.95, 0.6), (0.95, -0.6), (-0.35, -0.6), (-0.95, 0)], [(0.0, 0.28), (0.56, -0.28)], [(0.0, -0.28), (0.56, 0.28)]],
    "option": [[(-0.9, 0.55), (-0.35, 0.55), (0.35, -0.55), (0.9, -0.55)], [(0.25, 0.55), (0.9, 0.55)]],
    "control": [[(-0.6, -0.1), (0, 0.5), (0.6, -0.1)]],
    "globe": [ring_line(0.85, steps=16), [(-0.85, 0), (0.85, 0)], [(0, 0.85), (0, -0.85)], ring_line(1.0, 0.62, 0, 2.25, 4.03, 6), ring_line(1.0, -0.62, 0, -0.89, 0.89, 6)],
    "command": [
        [(-0.35, -0.35), (0.35, -0.35), (0.35, 0.35), (-0.35, 0.35), (-0.35, -0.35)],
        *[ring_line(0.27, sx * 0.62, sy * 0.62, steps=9) for sx in (-1, 1) for sy in (-1, 1)],
    ],
    "dim": [ring_line(0.3, steps=10)] + [[(math.cos(a) * 0.62, math.sin(a) * 0.62), (math.cos(a) * 0.72, math.sin(a) * 0.72)] for a in np.arange(8) * math.pi / 4],
    "bright": [ring_line(0.36, steps=10)] + [[(math.cos(a) * 0.62, math.sin(a) * 0.62), (math.cos(a) * 0.95, math.sin(a) * 0.95)] for a in np.arange(8) * math.pi / 4],
    "windows": [[(-0.95, 0.6), (-0.1, 0.6), (-0.1, -0.6), (-0.95, -0.6), (-0.95, 0.6)], [(0.2, 0.6), (0.95, 0.6), (0.95, 0.1), (0.2, 0.1), (0.2, 0.6)], [(0.2, -0.15), (0.95, -0.15), (0.95, -0.6), (0.2, -0.6), (0.2, -0.15)]],
    "search": [ring_line(0.5, -0.15, 0.15, steps=12), [(0.22, -0.22), (0.8, -0.8)]],
    "mic": [[(-0.25, 0.65), (-0.25, 0.0), (0.0, -0.2), (0.25, 0.0), (0.25, 0.65), (0, 0.85), (-0.25, 0.65)], [(-0.55, 0.05), (-0.35, -0.4), (0, -0.52), (0.35, -0.4), (0.55, 0.05)], [(0, -0.52), (0, -0.9)]],
    "moon": [ring_line(0.75, 0, 0, 1.9, 5.9, 12), ring_line(0.75, 0.5, 0.45, 2.75, 5.05, 7)],
    "back": [[(0, 0.5), (-0.8, 0), (0, -0.5), (0, 0.5)], [(0.85, 0.5), (0.05, 0), (0.85, -0.5), (0.85, 0.5)]],
    "play": [[(-0.85, 0.5), (0.0, 0), (-0.85, -0.5), (-0.85, 0.5)], [(0.3, 0.5), (0.3, -0.5)], [(0.7, 0.5), (0.7, -0.5)]],
    "next": [[(0, 0.5), (0.8, 0), (0, -0.5), (0, 0.5)], [(-0.85, 0.5), (-0.05, 0), (-0.85, -0.5), (-0.85, 0.5)]],
    "mute": [[(-0.6, 0.25), (-0.3, 0.25), (0.15, 0.65), (0.15, -0.65), (-0.3, -0.25), (-0.6, -0.25), (-0.6, 0.25)], [(-0.75, 0.75), (0.7, -0.75)]],
    "quiet": [[(-0.6, 0.25), (-0.3, 0.25), (0.15, 0.65), (0.15, -0.65), (-0.3, -0.25), (-0.6, -0.25), (-0.6, 0.25)], ring_line(0.4, 0.15, 0, -0.8, 0.8, 5)],
    "loud": [[(-0.8, 0.25), (-0.5, 0.25), (-0.05, 0.65), (-0.05, -0.65), (-0.5, -0.25), (-0.8, -0.25), (-0.8, 0.25)], ring_line(0.4, -0.05, 0, -0.8, 0.8, 5), ring_line(0.8, -0.05, 0, -0.8, 0.8, 7)],
    "up": [[(-0.6, -0.35), (0, 0.4), (0.6, -0.35), (-0.6, -0.35)]],
    "down": [[(-0.6, 0.35), (0, -0.4), (0.6, 0.35), (-0.6, 0.35)]],
    "left": [[(0.35, -0.6), (-0.4, 0), (0.35, 0.6), (0.35, -0.6)]],
    "right": [[(-0.35, -0.6), (0.4, 0), (-0.35, 0.6), (-0.35, -0.6)]],
}
PAIRS = {"`": "~", "1": "!", "2": "@", "3": "#", "4": "$", "5": "%", "6": "^", "7": "&", "8": "*", "9": "(", "0": ")", "-": "_", "=": "+", "[": "{", "]": "}", "\\": "|", ";": ":", "'": '"', ",": "<", ".": ">", "/": "?"}


def sign(name, size, x, y, z, thick=0.13):
    return strokes(SIGNS[name], size, x, y, z, thick)


def apple_print(label, x, y, w, h, z):
    """What is printed on a key, given its middle and size."""
    low, left, right = y - h / 2 + 2.3, x - w / 2 + 2.6, x + w / 2 - 2.6
    if label in PAIRS:
        return text(label, 4.4, x, y - 4.6, z) + text(PAIRS[label], 3.7, x, y + 2.0, z)
    if len(label) == 1:
        return text(label, 5.2, x, y - 1.9, z)
    if label.startswith("F") and label[1:].isdigit():
        icon = ["dim", "bright", "windows", "search", "mic", "moon", "back", "play", "next", "mute", "quiet", "loud"][int(label[1:]) - 1]
        return sign(icon, 3.6, x, y + 2.2, z) + text(label, 2.1, x, low, z)
    if label == "esc":
        return text(label, 2.9, left, low, z, "LEFT")
    if label in ("shift", "caps", "tab"):
        return sign(label, 3.2, left + 1.4, low + 1.2, z)
    if label in ("rshift", "return", "delete"):
        return sign(label.replace("rshift", "shift"), 3.2, right - 1.4, low + 1.2, z)
    if label == "fn":
        return text("fn", 2.7, right, low, z, "RIGHT") + sign("globe", 3.0, left + 1.0, low + 0.9, z, 0.1)
    if label in ("control", "option", "command"):
        return text(label, 2.6, x, low, z) + sign(label, 3.0, left + 1.2, y + 3.0, z)
    if label in ("roption", "rcommand"):
        return text(label[1:], 2.6, x, low, z) + sign(label[1:], 3.0, right - 1.2, y + 3.0, z)
    if label in ("up", "down", "left", "right"):
        return sign(label, 2.0, x, y, z, 0.3)
    return []


def rows_of(rows, right):
    """Keys from left to right: a label with a width, one after another. The last one of a row ends at `right`."""
    for y, h, keys in rows:
        x = 0.0
        for i, (label, w) in enumerate(keys):
            if i == len(keys) - 1:
                w = right - x
            yield label, x + w / 2, y, w, h
            x += w + 2.8


def apple_keyboard(y, top=-0.15, floor=-1.3):
    """The keys of a MacBook. `y` is the rear edge of their well, which is 279 wide and 114.3 deep."""
    left, first = -279 / 2 + 2.9, y - 2.6
    one = 16.2
    letters = lambda s: [(c, one) for c in s]
    f = [(f"F{i}", one) for i in range(1, 13)]
    at = lambda n: first - 8.4 - n * 18.62
    rows = [
        (at(0), 16.6, [("esc", 26.2), *f, ("touch", one)]),
        (at(1), one, [*letters("`1234567890-="), ("delete", 0)]),
        (at(2), one, [("tab", 26.2), *letters("QWERTYUIOP[]\\")]),
        (at(3), one, [("caps", 30.8), *letters("ASDFGHJKL;'"), ("return", 0)]),
        (at(4), one, [("shift", 40.3), *letters("ZXCVBNM,./"), ("rshift", 0)]),
        (at(5), 16.6, [("fn", one), ("control", one), ("option", one), ("command", 21.3), ("", 92.2), ("rcommand", 21.3), ("roption", one)]),
    ]
    right = 279 - 5.8
    out = []
    for n, row in enumerate(rows):
        whole = right if n < 5 else right - 3 * (one + 2.8)
        for label, x, ky, w, h in rows_of([row], whole):
            out += key(left + x, ky, w, h, top, floor)
            if label == "touch":
                out += plate("well", circle(5.3, left + x, ky, 32).p, top + 0.02, [circle(5.0, left + x, ky, 32).p])
            else:
                out += apple_print(label, left + x, ky, w, h, top + 0.03)
    # Four arrows, half as high.
    half, y0 = 7.9, at(5)
    for label, i, up in (("left", 2, 0), ("up", 1, 1), ("down", 1, 0), ("right", 0, 0)):
        x, ky = left + right - one / 2 - i * (one + 2.8), y0 + (4.35 if up else -4.35)
        out += key(x, ky, one, half, top, floor, 1.4) + apple_print(label, x, ky, one, half, top + 0.03)
    return out


def macbook_pro():
    w, d, thick, high = 355.6, 244.3, 3.4, 11.8
    lh = 243.0
    pw, ph = (n / 254 * 25.4 for n in (3472, 2266))
    beside = round((w - pw) / 2, 2)
    top = lid(w, lh, thick, 9.5)
    keys = box(279, 114.3, 3.6, 0, -21.7 - 57.15)
    touch = box(159.6, 99.8, 5.0, 0, -138.6 - 49.9)
    base = deck(w, d, high, 9.8, [keys.at(-0.25), touch.at(-0.13)], scoop=(53.6, 2.9, 3.4))
    base += well(keys, 1.3, "dark") + apple_keyboard(-21.7) + pad(touch)
    for s in (-1, 1):
        a, b = sorted((s * 142.0, s * 176.0))
        base += grille(a, b, -131.5, -26.0)
    base += hinge(278, 2.7, 1.6, -1.2) + feet(w, d, high)
    z = -3.9
    base += side(slot(17.0, 3.4, role="chrome", edge="well") + dot("dark", 0.5, 0, 0, 0.04, 8) + [q for i in (-2, -1, 1, 2) for q in dot("dark", 0.5, i * 2.4, 0, 0.04, 8)], w, -35, z)
    for y in (-54.5, -70):
        base += side(slot(8.8, 2.9), w, y, z)
    base += side(plate("chrome", circle(2.05, steps=24).p, 0.02) + dot("dark", 1.8, 0, 0, 0.03, 24), w, -83.5, z)
    base += side(slot(14.6, 5.2, role="dark"), w, -34.8, z - 0.3, "right")
    base += side(slot(8.8, 2.9), w, -54.2, z, "right")
    base += side(slot(24.5, 2.6), w, -80, z, "right")
    shape = {"size": [w, lh, thick], "edge": [beside, beside, round(lh - ph - beside, 2)], "round": [5.2, 2.6], "cut": [12.4, 5.6, 4.7]}
    return shape, [(LID, top), ((-OPEN, (0, -lh / 2 + 6, 3.2)), base)]


DEVICES = {"macbook-pro": macbook_pro}
