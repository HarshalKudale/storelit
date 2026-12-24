"""Screens on a stand: x and y from the middle of their front, z = 0 at the glass, the desk below."""
import numpy as np
from shapes import ON, bar, box, circle, curve, dot, moved, plate, raised, rim, rounded, slot, swell, turned

STILL = (0, (0, 0, 0))


def behind(shape, z):
    return turned(shape, ON["back"], (0, 0, z))


def flat_back(role, loop, inset, z, holes=()):
    return [(r, p, -n) for r, p, n in plate(role, loop.at(inset), z, holes)]


def imac():
    w, h, thick = 547.0, 374.8, 11.5
    sw, sh = (n / 218 * 25.4 for n in (4480, 2520))
    side = round((w - sw) / 2, 2)
    above = 12.8
    chin = 55.2
    line = box(w, h, 9.5, steps=20)
    body = rim("deep", line, [(1.6, -thick), *curve((1.2, -thick), (0, 1.2 - thick), "in", 6), *curve((0, -0.4), (0.4, 0), "z", 4)])
    body += flat_back("deep", line, 1.6, -thick)
    # White glass above, and below it the chin in the body's colour.
    seam = -h / 2 + chin
    top = box(w - 0.8, h / 2 - 0.4 - seam, (9.1, 9.1, 0.01, 0.01), 0, (h / 2 - 0.4 + seam) / 2, 20)
    low = box(w - 0.8, chin - 0.4 - 0.12, (0.01, 0.01, 9.1, 9.1), 0, (seam - 0.12 - h / 2 + 0.4) / 2, 20)
    body += plate("front", top.p, 0) + plate("body", low.p, 0) + plate("well", box(w - 0.8, 0.12, 0.01, 0, seam - 0.06).p, 0)
    y = h / 2 - above - sh / 2
    body += plate("dark", box(sw + 1.0, sh + 1.0, 0.4, 0, y).p, 0.45, [box(sw - 1, sh - 1, 0.01, 0, y).p])
    body += dot("dark", 2.8, 0, h / 2 - 5.2, 0.05, 32) + dot("coat", 0.9, 0, h / 2 - 5.2, 0.08, 20)
    for i in range(4):
        body += behind(moved(slot(2.9, 8.9, role="dark"), -170 + i * 15.2, -h / 2 + 27), -thick)
    body += turned(slot(3.6, 3.6), ON["left"], (-w / 2, -h / 2 + 18, -thick / 2))
    # A leg that leans forward to a hinge behind the screen, in one piece with the foot.
    ground = -h / 2 - 86.2
    hinge = (19.6, ground + 177.0)
    leg = rounded(
        [(64.0 - 3.3, ground + 6.4), (hinge[0] - 1.0, hinge[1] - 6.0), (hinge[0] - 7.6, hinge[1] - 6.0), (hinge[0] - 7.6, hinge[1] + 7.6), (hinge[0] + 7.6, hinge[1] + 7.6), (hinge[0] + 7.6, hinge[1] - 4.0), (64.0 + 3.3, ground + 6.4)][::-1],
        [9.0, 2.0, 7.4, 7.4, 6.0, 1.0, 9.0][::-1],
    )
    # Feet of the leg run out into the plate.
    stand = bar("body", spread(leg, ground + 6.4), 130)
    stand += turned(raised("chrome", circle(5.6, steps=40), [(0, 0), (0, 0.3), (0.3, 0.5)]), ((0, 0, -1), (0, 1, 0), (1, 0, 0)), (65, hinge[1], -hinge[0]))
    stand += turned(raised("chrome", circle(5.6, steps=40), [(0, 0), (0, 0.3), (0.3, 0.5)]), ((0, 0, 1), (0, 1, 0), (-1, 0, 0)), (-65, hinge[1], -hinge[0]))
    stand += behind(moved(raised("body", box(96, 13, 3), [(0, 0), (0.3, 1.6)]), 0, hinge[1]), -thick)
    foot = turned(
        raised("body", box(130, 147, 3.5, steps=14), [(0.8, 0), (0, 0.8), (0, 5.6), *curve((0, 5.6), (0.8, 6.4), "z", 4)[1:]]),
        ((1, 0, 0), (0, 0, -1), (0, 1, 0)),
        (0, ground, -17.5),
    )
    shape = {"size": [w, h, thick], "edge": [side, above, round(h - sh - above, 2)]}
    return shape, [(STILL, body), (STILL, stand), (STILL, foot)]


def spread(loop, floor):
    """Turns a leg's lower corners outwards, so that it flows into what it stands on."""
    p, n = loop.p.copy(), loop.n.copy()
    reach = 9.0
    t = np.clip(1 - (p[:, 1] - floor) / reach, 0, 1)
    p[:, 0] += np.sign(n[:, 0]) * (1 - np.sqrt(np.clip(1 - t * t, 0, 1))) * reach * 0.6 * (np.abs(n[:, 0]) > 0.3)
    return type(loop)(p, n)


def monitor():
    w, h, deep = 612.1, 355.6, 61.0
    sw, sh = (n * 0.1554 for n in (3840, 2160))
    side = round((w - sw) / 2, 2)
    line = box(w, h, 2.6, steps=16)
    body = rim("dark", line, [(0, -9.0), *curve((0, -0.5), (0.5, 0), "z", 4)]) + plate("front", line.at(0.5), 0)
    # The shell behind swells slowly, then a rounded block holds the works.
    steps = (0, 0.6, 2, 5, 10, 17, 26, 38, 52, 68, 86, 106)
    loops = [box(w - 2 * a, h - 2 * a, 2.6 + a * 0.3, steps=10, exact=True) for a in steps]
    body += behind(swell("body", loops, [24.0 * (1 - (1 - a / 106) ** 2.2) for a in steps]), -9.0)
    block = box(372, 160, 16, 0, -8)
    body += behind(raised("body", block, [(-6, 0), *curve((-5, 0), (0, 8), "in", 6), (0, deep - 33 - 4), *curve((0, deep - 37), (4, deep - 33), "z", 6)[1:]]), -33.0)
    for i in range(44):
        body += behind(moved(slot(3.4, 1.3, role="dark", edge="well", lip=0.05), -172 + i * 8, 66), -deep)
    body += turned(slot(9, 3, role="dark"), ON["bottom"], (-150, -h / 2, -5))
    ground = -h / 2 - 118.0
    neck = raised("body", box(46, 34, 10, steps=14), [(0, 0), (0, 286), *curve((0, 286), (4, 290), "z", 6)[1:]])
    stand = turned(neck, ((1, 0, 0), (0, 0, -1), (0, 1, 0)), (0, ground + 8, -103))
    stand += behind(moved(raised("body", box(40, 60, 8), [(0, 0), (0, 28)]), 0, -8), -deep)
    foot = turned(
        raised("body", box(248, 196, 9, steps=16), [(1.5, 0), *curve((1.5, 0), (0, 1.5), "in", 4), (0, 8), *curve((0, 8), (2.6, 10.6), "z", 6)[1:]]),
        ((1, 0, 0), (0, 0, -1), (0, 1, 0)),
        (0, ground, -42),
    )
    shape = {"size": [w, h, deep], "edge": [side, side, round(h - sh - side, 2)]}
    return shape, [(STILL, body), (STILL, stand), (STILL, foot)]


DEVICES = {"imac": imac, "monitor": monitor}
