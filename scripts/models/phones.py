"""Phones and tablets, seen from the front: x and y from the middle, z = 0 at the glass, the back at -depth."""
import numpy as np
from shapes import ON, box, button, circle, curve, dot, flash, lens, moved, pill, plate, raised, rim, slot, turned

FLAT = ((0, (0, 0, 0)))


def screen_in(w, h, pixels, density):
    """Size of the screen, and the edge that is left beside, above and below it."""
    sw, sh = (n / density * 25.4 for n in pixels)
    return [round((w - sw) / 2, 2), round((h - sh) / 2, 2), round((h - sh) / 2, 2)]


class Slab:
    """A phone or tablet that lies on its back, to put things on its sides."""

    def __init__(self, w, h, d, corner):
        self.w, self.h, self.d, self.corner = w, h, d, corner
        self.parts = []

    def add(self, *shapes):
        for s in shapes:
            self.parts += s

    def body(self, front, back, seams=(), rim_=1.2, role="body", steps=20):
        """`front` and `back` are how round the edges are: how far in, how far along z. The back stays open from there."""
        (fa, fz), (ba, bz) = front, back
        line = box(self.w, self.h, self.corner, steps=steps)
        edge = [
            (ba + 0.4, -self.d),
            *curve((ba, -self.d), (0, bz - self.d), "in", 12),
            *curve((0, -fz), (fa, 0), "z", 8),
            (rim_ + 0.5, 0),
        ]
        self.add(rim(role, line, edge, seams))
        return line.at(ba + 0.4)

    def back(self, line, holes=(), role="back", z=0.0):
        """The flat back. `line` and `holes` are as seen from the front."""
        self.add([(role, p, -n) for role, p, n in plate(role, line, -self.d - z, holes)])

    def behind(self, shape, z=0.0):
        """Something on the back, drawn as seen from behind with its middle at the phone's."""
        self.add(turned(shape, ON["back"], (0, 0, -self.d - z)))

    def left(self, shape, y, z=None):
        self.add(turned(shape, ON["left"], (-self.w / 2, y, -self.d / 2 if z is None else z)))

    def right(self, shape, y, z=None):
        self.add(turned(shape, ON["right"], (self.w / 2, y, -self.d / 2 if z is None else z)))

    def below(self, shape, x=0.0, z=None):
        self.add(turned(shape, ON["bottom"], (x, -self.h / 2, -self.d / 2 if z is None else z)))

    def above(self, shape, x=0.0, z=None):
        self.add(turned(shape, ON["top"], (x, self.h / 2, -self.d / 2 if z is None else z)))

    def seams(self, places, wide=1.5):
        """Strips for the aerials: "l" and "r" with their distance from the top, "t" and "b" from the left."""
        out = []
        for side, at in places:
            axis, middle = (1, self.h / 2 - at) if side in "lr" else (0, at - self.w / 2)
            out.append((axis, middle - wide / 2, middle + wide / 2, 1 if side in "rt" else -1))
        return out


def mirror(line):
    """An outline as seen from behind, seen from the front."""
    return np.asarray(line)[::-1] * (-1, 1)


def holes_below(s, places, r=0.76):
    for x in places:
        s.below(dot("dark", r, 0, 0, 0.02, 16), x)


def port(s, wide=8.9, high=3.1):
    s.below(slot(wide, high))


def screws(s, x):
    for side in (-1, 1):
        s.below(dot("chrome", 0.75, 0, 0, 0.02, 20) + dot("dark", 0.36, 0, 0, 0.03, 5), side * x)


def window(s, line, role, groove=0.14):
    """A pane let into the back, with a fine line round it. `line` is as seen from behind."""
    s.behind(plate("well", line.p, -0.05, [line.at(groove)]), 0)
    s.behind(raised(role, line, [(groove, -0.05), (groove, 0), (groove + 0.06, 0.03)]), 0)


def iphone_pro():
    w, h, d = 78.0, 163.4, 8.75
    edge = screen_in(w, h, (1320, 2868), 460)
    s = Slab(w, h, d, 12.8)
    line = s.body((0.75, 0.75), (2.7, 2.9), s.seams([("l", 16.3), ("r", 16.3), ("l", h - 15.6), ("r", h - 15.6)]))
    # The plateau: a rounded step over the whole width, a strip for the aerials round its foot, then a flat top.
    high = 2.5
    top = box(w - 9.8, 39.6, 9.0, 0, h / 2 - 4.9 - 19.8, 20)
    foot = 1.95
    wall = [
        (-foot - 0.02, -0.01),
        *curve((-foot, 0), (-0.32, high * 0.62), "in", 10, 1.9),
    ]
    strip = [(-0.32, high * 0.62), (-0.24, high * 0.8)]
    cap = [(-0.24, high * 0.8), (0, high - 0.36), *curve((0, high - 0.36), (0.36, high), "z", 5)[1:]]
    pane = box(w - 7.4, h - 49.4 - 3.6, 9.2, 0, h / 2 - 49.4 - (h - 53.0) / 2, 20)
    s.back(line, [mirror(top.at(-foot)), mirror(pane.p)], "body")
    s.behind(rim("body", top, wall) + rim("seam", top, strip) + raised("body", top, cap))
    window(s, pane, "back")
    x, y = -w / 2, h / 2
    for cx, cy, eye, clear in ((14.3, 14.4, 0.2, 0.7), (14.3, 33.8, 0.3, 0.68), (32.6, 24.1, 0.32, 0.6)):
        s.behind(lens(8.25, 2.0, x + cx, y - cy, 1.0, eye, clear), high)
    s.behind(flash(3.35, x + 64.3, y - 13.9), high)
    s.behind(dot("dark", 0.5, x + 64.3, y - 24.1, 0.03), high)
    s.behind(plate("ring", circle(3.55, x + 64.3, y - 34.3, 48).p, 0.02) + dot("lens", 3.35, x + 64.3, y - 34.3, 0.04, 48), high)
    s.left(button(6.6, 2.6, 0.45), y - 34.5)
    s.left(button(11.0, 2.6, 0.45), y - 48.4)
    s.left(button(11.0, 2.6, 0.45), y - 62.9)
    s.right(button(17.5, 2.6, 0.45), y - 55.8)
    s.right(plate("dark", pill(17.6, 3.1).p, 0.015, [pill(17.2, 2.7).p]) + plate("back", pill(17.2, 2.7).p, 0.02), y - 111.9)
    port(s)
    screws(s, 7.0)
    holes_below(s, [side * (12.6 + i * 2.25) for side in (-1, 1) for i in range(6)])
    # The slit for the ear, between the glass and the metal.
    s.add(plate("dark", pill(25, 0.55, 0, h / 2 - 1.2).p, 0.03))
    return {"size": [w, h, d], "edge": edge, "corner": s.corner, "rim": 1.2, "cut": [15.9, 6.1, 5.3]}, [(FLAT, s.parts)]


DEVICES = {"iphone-pro": iphone_pro}
