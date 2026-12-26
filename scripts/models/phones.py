"""Phones and tablets, seen from the front: x and y from the middle, z = 0 at the glass, the back at -depth."""
import numpy as np
from shapes import ON, barrel, box, button, circle, curve, dot, flash, lens, pill, plate, raised, rim, slot, turned

FLAT = (0, (0, 0, 0))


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
        line = self.line = box(self.w, self.h, self.corner, steps=steps)
        self.inner = ba + 0.4
        edge = [
            (ba + 0.4, -self.d),
            *curve((ba, -self.d), (0, bz - self.d), "in", 12),
            *curve((0, -fz), (fa, 0), "z", 8),
            (rim_ + 0.5, 0),
        ]
        self.add(rim(role, line, edge, seams))
        return line.at(ba + 0.4)

    def glass(self, holes=(), role="back"):
        """A pane over the whole back, in a fine line."""
        a = self.inner
        self.back(self.line.at(a), [self.line.at(a + 0.1)], "well")
        self.back(self.line.at(a + 0.1), holes, role)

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


def holes_below(s, places, r=0.66):
    for x in places:
        s.below(dot("dark", r, 0, 0, 0.02, 16), x)


def port(s, wide=8.4, high=2.8, lip=0.12):
    s.below(slot(wide, high, lip=lip))


def screws(s, x, r):
    for side in (-1, 1):
        s.below(dot("chrome", r, 0, 0, 0.02, 20) + dot("dark", r * 0.45, 0, 0, 0.03, 5), side * x)


def window(s, line, role, groove=0.14):
    """A pane let into the back, with a fine line round it. `line` is as seen from behind."""
    s.behind(plate("well", line.p, -0.05, [line.at(groove)]), 0)
    s.behind(raised(role, line, [(groove, -0.05), (groove, 0), (groove + 0.06, 0.03)]), 0)


def foot_of(out, high, soft=0.4, steep=0.75):
    """The edge of something that rises from the back in a hollow curve and ends in a small round one."""
    return [(-out - 0.02, -0.01), *curve((-out, 0), (-0.1, high * steep), "in", 8, 1.9), (0, high - soft), *curve((0, high - soft), (soft, high), "z", 5)[1:]]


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
    iphone_buttons(s, 111.9)
    pro_below(s)
    # The slit for the ear, between the glass and the metal.
    s.add(plate("dark", pill(25, 0.55, 0, h / 2 - 1.2).p, 0.03))
    return {"size": [w, h, d], "edge": edge, "corner": s.corner, "rim": 1.2, "cut": [15.9, 6.1, 5.3]}, [(FLAT, s.parts)]


def iphone_buttons(s, control=None, role="body"):
    """Action, louder and quieter on the left, the switch on the right. `control` is where the camera's button is, level
    with the metal in a hollow of its own."""
    y = s.h / 2
    s.left(button(6.6, 2.8, 0.6, role=role), y - 34.5)
    s.left(button(11.0, 2.8, 0.6, role=role), y - 48.5)
    s.left(button(11.0, 2.8, 0.6, role=role), y - 63.0)
    s.right(button(17.8, 2.8, 0.6, role=role), y - 55.0)
    if control:
        s.right(plate("well", pill(17.9, 4.2).p, 0.012, [pill(16.9, 3.1).p]) + plate("back", pill(16.9, 3.1).p, 0.02), y - control)


def pro_below(s):
    """The lower edge, judged from a photograph of an iPhone 17 Pro in iFixit's repair guide."""
    port(s, 8.3, 2.8, 0.5)
    screws(s, 6.8, 0.72)
    holes_below(s, [side * (12.05 + i * 2.2) for side in (-1, 1) for i in range(6)])


def iphone():
    w, h, d = 71.5, 149.6, 7.95
    edge = screen_in(w, h, (1206, 2622), 460)
    s = Slab(w, h, d, 12.7)
    s.body((0.95, 0.95), (1.3, 1.3), s.seams([("l", 14.6), ("r", 14.6), ("l", h - 14.6), ("r", h - 14.6), ("t", 56)], 1.05))
    x, y, high = -w / 2, h / 2, 1.7
    # Two cameras on a pill that grows out of the glass.
    island = pill(20.6, 36.6, x + 13.8, y - 22.9, 20)
    s.glass([mirror(island.at(-1.7))])
    s.behind(raised("back", island, foot_of(1.7, high, 0.55)))
    for cy, eye, clear in ((14.0, 0.24, 0.66), (31.8, 0.3, 0.6)):
        s.behind(lens(7.9, 1.9, x + 13.8, y - cy, 0.85, eye, clear, deep=1.6), high)
    s.behind(dot("dark", 0.45, x + 21.4, y - 22.9, 0.03), high)
    s.behind(flash(3.1, x + 30.7, y - 22.9))
    iphone_buttons(s, 98.8)
    pro_below(s)
    s.add(plate("dark", pill(22, 0.5, 0, y - 1.2).p, 0.03))
    return {"size": [w, h, d], "edge": edge, "corner": s.corner, "rim": 1.25, "cut": [20.8, 6.0, 5.55]}, [(FLAT, s.parts)]


def iphone_air():
    """Thin, with everything that needs room in one step at the top. Its frame is polished, unlike that of the others."""
    w, h, d = 74.7, 156.2, 5.64
    edge = screen_in(w, h, (1260, 2736), 460)
    s = Slab(w, h, d, 12.9)
    s.body((0.9, 0.9), (0.9, 0.9), s.seams([("l", 15.2), ("r", 15.2), ("l", h - 14.8), ("r", h - 14.8)], 1.1), role="ring")
    # The step runs from side to side and grows out of the glass in a wide hollow curve.
    x, y, at, high = -w / 2, h / 2, h / 2 - 15.5, 2.9
    step = pill(64.6, 22.8, 0, at, 24)
    s.glass([mirror(step.at(-2.2))])
    s.behind(raised("back", step, foot_of(2.2, high, 0.6)))
    s.behind(lens(7.85, 2.6, x + 15.75, at, 0.85, 0.3, 0.62, deep=1.7), high)
    s.behind(dot("dark", 0.9, x + 51.5, at, 0.03) + flash(3.0, x + 58.8, at), high)
    iphone_buttons(s, 104.2, "ring")
    # The lower edge, from a photograph in iFixit's repair guide.
    port(s, 8.4, 2.6, 0.3)
    screws(s, 7.8, 0.72)
    holes_below(s, [side * n for side in (-1, 1) for n in (11.7, 13.9)], 0.62)
    s.add(plate("dark", pill(22, 0.5, 0, y - 1.2).p, 0.03))
    # Its island is a little lower than on the other iPhones.
    return {"size": [w, h, d], "edge": edge, "corner": s.corner, "rim": 1.2, "cut": [20.8, 6.0, 6.4]}, [(FLAT, s.parts)]


def iphone_notch():
    w, h, d = 71.5, 146.7, 7.8
    edge = screen_in(w, h, (1170, 2532), 460)
    s = Slab(w, h, d, 11.4)
    s.body((0.55, 0.55), (0.6, 0.6), s.seams([("l", 15.0), ("r", 15.0), ("l", h - 15.0), ("r", h - 15.0), ("t", 57), ("b", 13.3)], 1.6))
    s.glass()
    x, y = -w / 2, h / 2
    s.behind(lens(8.2, 2.1, x + 14.0, y - 14.0, 0.9, 0.3, 0.6, deep=1.7))
    s.behind(dot("dark", 0.5, x + 25.2, y - 14.0, 0.03) + flash(3.1, x + 31.0, y - 14.0))
    iphone_buttons(s)
    # The lower edge of an iPhone 16e and 17e, from a photograph in iFixit's repair guide.
    port(s, 9.1, 3.05, 0.5)
    screws(s, 7.4, 0.95)
    holes_below(s, [-(12.45 + i * 2.42) for i in range(3)] + [12.45 + i * 2.42 for i in range(5)], 0.84)
    s.add(plate("dark", pill(22, 0.5, 0, y - 1.2).p, 0.03))
    return {"size": [w, h, d], "edge": edge, "corner": s.corner, "rim": 1.0, "cut": [26.8, 5.5, 2.74]}, [(FLAT, s.parts)]


def pixel():
    w, h, d = 71.9, 152.7, 8.4
    edge = screen_in(w, h, (1280, 2856), 495)
    s = Slab(w, h, d, 13.0)
    s.body((0.8, 0.8), (0.9, 0.9), s.seams([("l", 26), ("r", 26), ("l", h - 17), ("r", h - 17), ("t", 27), ("b", 27)], 1.0))
    x, y, high = -w / 2, h / 2, 2.5
    # A bar from side to side: polished metal round one long pane of black glass.
    bar = pill(65.0, 24.3, 0, y - 26.0, 24)
    s.glass([mirror(bar.at(-0.35))])
    s.behind(rim("ring", bar, [(-0.36, -0.01), *curve((-0.35, 0), (0, 0.3), "in", 3), (0, high - 0.5), *curve((0, high - 0.5), (0.5, high), "z", 6)[1:], (0.8, high), (0.85, high - 0.15)]))
    eyes = [(13.6, 3.3, 1.7, 1.3), (29.2, 5.4, 2.4, 1.6), (43.9, 4.3, 1.9, 1.5)]
    at = y - 26.0
    s.behind(plate("lens", bar.at(0.85), high - 0.15, [circle(r, x + cx, at, 48).p for cx, r, _, _ in eyes]))
    for cx, r, small, deep in eyes:
        s.behind(barrel(r, small, x + cx, at, high - 0.15, deep))
    s.behind(flash(3.1, x + 57.2, at, high - 0.15) + dot("iris", 0.8, x + 51.0, at + 7.2, high - 0.13))
    s.right(button(11.7, 2.7, 0.6), y - 48.6)
    s.right(button(20.8, 2.7, 0.6), y - 72.7)
    port(s, 9.0, 3.2)
    for side in (-1, 1):
        s.below(slot(11.5, 1.7), side * 16.5)
    return {"size": [w, h, d], "edge": edge, "corner": s.corner, "rim": 1.15, "cut": [4.4, 4.4, 5.0]}, [(FLAT, s.parts)]


def galaxy():
    w, h, d = 78.1, 163.6, 7.9
    edge = screen_in(w, h, (1440, 3120), 498)
    s = Slab(w, h, d, 7.8)
    s.body((0.7, 0.7), (0.75, 0.75), s.seams([("l", 20), ("r", 20), ("l", h - 18), ("r", h - 18), ("t", 58), ("b", 20)], 1.1))
    x, y, high = -w / 2, h / 2, 1.0
    island = pill(21.6, 58.8, x + 15.2, y - 32.2, 22)
    s.glass([mirror(island.at(-0.5))])
    s.behind(raised("back", island, foot_of(0.5, high, 0.4, 0.5)))
    for cy, eye, clear in ((13.6, 0.2, 0.5), (32.2, 0.24, 0.46), (50.8, 0.18, 0.4)):
        s.behind(lens(8.1, 1.8, x + 15.2, y - cy, 0.6, eye, clear, deep=1.45), high)
    s.behind(lens(4.6, 1.5, x + 33.6, y - 13.8, 0.5, 0.26, 0.56, deep=1.15))
    s.behind(lens(4.6, 1.5, x + 33.6, y - 32.3, 0.5, 0.26, 0.56, deep=1.15))
    s.behind(flash(2.1, x + 33.6, y - 23.1))
    s.right(button(20.0, 2.5, 0.6), y - 40.4)
    s.right(button(13.4, 2.5, 0.6), y - 66.7)
    port(s, 9.0, 3.2)
    s.below(slot(12.5, 1.5), 18.5)
    s.below(plate("well", circle(3.1, steps=32).p, 0.02, [circle(2.85, steps=32).p]), -29.5)
    holes_below(s, [-11.5], 0.6)
    return {"size": [w, h, d], "edge": edge, "corner": s.corner, "rim": 0.95, "cut": [3.9, 3.9, 3.4]}, [(FLAT, s.parts)]


def galaxy_base():
    w, h, d = 71.7, 149.6, 7.2
    # The maker gives the diagonal and no density. With this one the edge is the same all round.
    edge = screen_in(w, h, (1080, 2340), 411)
    s = Slab(w, h, d, 8.8)
    s.body((0.6, 0.6), (0.7, 0.7), s.seams([("l", 13.7), ("r", 13.4), ("l", h - 12.8), ("t", 26.5), ("b", 9.4), ("b", w - 9.4)], 1.0))
    x, y, high = -w / 2, h / 2, 1.1
    island = pill(19.0, 51.0, x + 13.1, y - 29.6, 22)
    s.glass([mirror(island.at(-0.7))])
    s.behind(raised("back", island, foot_of(0.7, high, 0.4, 0.5)))
    for cy, eye, clear in ((13.5, 0.2, 0.5), (29.6, 0.26, 0.48), (45.7, 0.18, 0.42)):
        s.behind(lens(7.35, 1.8, x + 13.1, y - cy, 0.55, eye, clear, deep=1.45), high)
    s.behind(flash(2.1, x + 28.9, y - 21.6))
    s.right(button(19.6, 2.4, 0.6), y - 36.4)
    s.right(button(13.2, 2.4, 0.6), y - 63.1)
    port(s, 9.0, 3.0)
    s.below(slot(10.8, 1.5), 18.5)
    # The card sits in a drawer, with a hole to push it out.
    s.below(plate("well", pill(15.4, 2.9).p, 0.02, [pill(15.15, 2.65).p]), -17.6)
    holes_below(s, [-7.3, -23.8], 0.55)
    for at in (9.0, 11.5):
        s.above(dot("dark", 0.55, 0, 0, 0.02, 16), at)
    return {"size": [w, h, d], "edge": edge, "corner": s.corner, "rim": 0.95, "cut": [3.9, 3.9, 3.95]}, [(FLAT, s.parts)]


def plain():
    """A phone with its camera under the screen, which some makers have. Its back is quiet: no fan, no lights, no name."""
    w, h, d = 76.5, 163.8, 8.9
    edge = screen_in(w, h, (1216, 2688), 431)
    s = Slab(w, h, d, 7.2)
    s.body((0.6, 0.6), (0.7, 0.7), s.seams([("l", 20), ("r", 20), ("l", h - 20), ("r", h - 20), ("t", 58), ("b", 20)], 1.1))
    x, y = -w / 2, h / 2
    eyes = [(14.2, 14.6, 0.3, 0.6), (14.2, 33.2, 0.24, 0.62), (32.0, 14.6, 0.2, 0.5)]
    s.glass([mirror(circle(7.0, x + a, y - b, 72).p) for a, b, _, _ in eyes])
    for a, b, eye, clear in eyes:
        s.behind(lens(7.0, 0.5, x + a, y - b, 0.6, eye, clear, deep=1.6))
    s.behind(flash(2.6, x + 32.0, y - 33.2))
    s.right(button(12.5, 2.6, 0.6), y - 66)
    s.right(button(21.0, 2.6, 0.6), y - 44)
    port(s, 9.0, 3.2)
    s.below(slot(12.5, 1.5), 18.5)
    holes_below(s, [-11.5], 0.6)
    return {"size": [w, h, d], "edge": edge, "corner": s.corner, "rim": 0.9}, [(FLAT, s.parts)]


def ipad():
    w, h, d = 215.5, 281.6, 5.1
    edge = screen_in(w, h, (2064, 2752), 264)
    s = Slab(w, h, d, 14.2)
    line = s.body((0.5, 0.45), (0.9, 0.9), s.seams([("l", 24), ("r", 24), ("l", h - 24), ("r", h - 24), ("t", 62), ("t", w - 62), ("b", 62), ("b", w - 62)], 1.4))
    x, y, high = -w / 2, h / 2, 2.0
    island = box(29.4, 29.4, 8.4, x + 21.4, y - 21.4, 20)
    s.back(line, [mirror(island.at(-1.5))], "body")
    s.behind(raised("body", island, foot_of(1.5, high, 0.35, 0.8), holes=[circle(5.9, x + 15.7, y - 15.7, 72).p]))
    s.behind(lens(6.2, 0.9, x + 15.7, y - 15.7, 0.6, 0.3, 0.62, deep=1.5), high)
    s.behind(plate("ring", circle(4.7, x + 15.9, y - 28.2, 48).p, 0.02) + dot("lens", 4.4, x + 15.9, y - 28.2, 0.04, 48), high)
    s.behind(flash(3.6, x + 28.6, y - 21.6) + dot("dark", 0.55, x + 28.6, y - 12.6, 0.03) + dot("lens", 1.3, x + 28.6, y - 30.6, 0.03), high)
    # Three contacts for a keyboard.
    for i in (-1, 0, 1):
        s.behind(plate("well", circle(1.75, i * 6.2, -h / 2 + 9.2, 28).p, 0.015, [circle(1.55, i * 6.2, -h / 2 + 9.2, 28).p]) + dot("chrome", 1.5, i * 6.2, -h / 2 + 9.2, 0.02, 28))
    s.above(button(12.5, 1.9, 0.4), w / 2 - 25)
    s.right(button(13.0, 1.9, 0.4), y - 31)
    s.right(button(13.0, 1.9, 0.4), y - 46.5)
    s.below(slot(8.9, 2.9))
    for put in (s.below, s.above):
        for side in (-1, 1):
            for i in range(9):
                put(dot("dark", 0.72, 0, 0, 0.02, 14), side * (52 + i * 2.7))
    # The camera sits in the middle of a long side.
    s.add(dot("iris", 1.5, w / 2 - 4.4, 0, 0.35, 24) + dot("coat", 0.6, w / 2 - 4.4, 0, 0.4, 16))
    return {"size": [w, h, d], "edge": edge, "corner": s.corner, "rim": 0.95}, [(FLAT, s.parts)]


def tablet():
    w, h, d = 187.8, 289.5, 5.3
    edge = screen_in(w, h, (1752, 2800), 262)
    s = Slab(w, h, d, 9.6)
    s.body((0.5, 0.5), (0.7, 0.7), s.seams([("l", 26), ("r", 26), ("l", h - 26), ("r", h - 26), ("t", 30), ("t", w - 30), ("b", 30), ("b", w - 30)], 1.4))
    s.back(s.line.at(s.inner), (), "body")
    x, y = -w / 2, h / 2
    for cy, eye, clear in ((14.2, 0.24, 0.4), (32.0, 0.2, 0.36)):
        s.behind(lens(7.7, 2.1, x + 14.2, y - cy, 0.65, eye, clear, deep=1.7))
    s.behind(flash(2.3, x + 14.2, y - 45.6))
    s.right(button(13.0, 1.9, 0.4), y - 38)
    s.right(button(24.0, 1.9, 0.4), y - 64)
    for put in (s.below, s.above):
        for side in (-1, 1):
            put(slot(21, 1.25, lip=0.08), side * 50)
    s.below(slot(8.9, 2.9))
    s.add(dot("iris", 1.5, w / 2 - 4.6, 0, 0.35, 24) + dot("coat", 0.6, w / 2 - 4.6, 0, 0.4, 16))
    return {"size": [w, h, d], "edge": edge, "corner": s.corner, "round": [3.4, 3.4], "rim": 0.95}, [(FLAT, s.parts)]


class Half(Slab):
    """One half of a folding phone that lies open, drawn like a phone of its own and then moved beside the hinge."""

    def __init__(self, w, h, d, corner, hinge, side):
        near, far = hinge, corner
        super().__init__(w, h, d, (far, near, near, far) if side > 0 else (near, far, far, near))
        self.side = side

    def done(self):
        return (0, (0, 0, 0)), [(role, p + (self.side * self.w / 2, 0, 0), n) for role, p, n in self.parts]


def spine(wide, h, high=4.0, soft=1.6):
    """What covers the hinge from outside: a bar, its outer face at z = 0, that sits between the halves."""
    line = box(wide, h, 0.5, steps=4)
    edge = [(0, 0), (0, high - soft), *curve((0, high - soft), (soft, high), "z", 8)[1:]]
    return (0, (0, 0, 0)), [(role, p * (1, 1, -1) + (0, 0, high), n * (1, 1, -1)) for role, p, n in raised("body", line, edge)]


def folding(w, h, d, shut, wide_shut, corner, hinge, inner, outer, rim_):
    """Measures of a folding phone, shut and open. `inner` and `outer` are each screen's pixels and density. `pivot` is how
    far in front of the inner glass the halves turn: shut, they then are as deep as the maker says."""
    pivot, bar = round((shut - d * 2) / 2, 3), round(wide_shut - w / 2, 2)
    both = {"pivot": pivot, "spine": bar, "rim": rim_}
    return (
        {"size": [w / 2, h, shut], "edge": screen_in(w / 2, h, *outer), "corner": corner, "hinge": hinge, **both},
        {"size": [w, h, d], "edge": screen_in(w, h, *inner), "corner": corner, **both},
    )


def duo():
    w, h, d = 164.6, 117.8, 5.2
    shape, flat = folding(w, h, d, 11.3, 84.1, 12.6, [1.2, 1.8], ((2670, 1878), 430), ((1398, 2034), 460), 0.95)
    y = h / 2
    # The half with the cameras is on the right when the phone is open, the one with the outer screen on the left.
    s = Half(w / 2, h, d, 12.6, 1.2, 1)
    x = -s.w / 2
    line = s.body((0.7, 0.7), (1.0, 1.0), s.seams([("t", 17.5), ("t", 66.5), ("b", 17.5), ("b", 66.5)], 1.2), 0.95)
    high = 2.1
    island = pill(57.0, 21.4, x + 32.4, y - 14.0, 22)
    s.glass([mirror(island.at(-1.9))])
    s.behind(raised("back", island, foot_of(1.9, high, 0.5, 0.72)))
    for cx, eye, clear in ((14.6, 0.22, 0.62), (33.2, 0.3, 0.66)):
        s.behind(lens(8.1, 1.7, x + cx, y - 14.0, 0.85, eye, clear, deep=1.6), high)
    s.behind(plate("dark", pill(2.6, 1.1, x + 50.0, y - 10.4).p, 0.03), high)
    s.behind(flash(2.0, x + 50.0, y - 18.6), high)
    # Louder and quieter on the upper edge, the switch and the camera's button on the side.
    s.above(button(9.6, 2.2, 0.5), 46.0 - s.w / 2)
    s.above(button(9.6, 2.2, 0.5), 58.0 - s.w / 2)
    s.right(button(15.0, 2.4, 0.5), y - 39.5)
    s.right(plate("well", pill(15.8, 3.0).p, 0.012, [pill(15.0, 2.2).p]) + plate("back", pill(15.0, 2.2).p, 0.02), y - 73.0)
    holes_below(s, [s.w / 2 - 12.0 - i * 2.1 for i in range(4)] + [i * 2.1 + 6.0 - s.w / 2 for i in range(5)], 0.62)
    screws(s, 7.0, 0.62)
    o = Half(w / 2, h, d, 12.6, 1.2, -1)
    o.body((0.7, 0.7), (0.8, 0.8), o.seams([("t", o.w - 17.5), ("t", o.w - 66.5), ("b", o.w - 17.5), ("b", o.w - 66.5)], 1.2), 0.95)
    o.glass(role="front")
    port(o, 8.3, 2.5, 0.3)
    screws(o, 6.6, 0.62)
    holes_below(o, [6.4 - o.w / 2 + 6.0 + i * 2.1 for i in range(4)], 0.62)
    # One round hole near the corner, and none on the inner screen: its camera is under the pixels.
    sw = shape["size"][0] - shape["edge"][0] * 2
    shape["cut"] = [6.4, 6.4, 8.4, round(sw / 2 - 8.6, 2)]
    return shape, [s.done(), o.done(), spine(9.0, h - 0.9)], flat


def fold():
    w, h, d = 161.4, 123.9, 4.5
    shape, flat = folding(w, h, d, 9.7, 81.9, 5.2, [0.9, 1.0], ((2448, 1848), 403), ((1248, 1972), 428), 0.9)
    y = h / 2
    s = Half(w / 2, h, d, 5.2, 0.9, 1)
    x = -s.w / 2
    s.body((0.5, 0.5), (0.55, 0.55), s.seams([("t", 21.0), ("t", 55.0), ("b", 21.0), ("b", 55.0), ("r", 34.5), ("r", 82.0)], 1.1), 0.9)
    high = 1.7
    island = pill(21.6, 42.4, x + 16.2, y - 26.4, 22)
    s.glass([mirror(island.at(-0.5))])
    s.behind(raised("back", island, foot_of(0.5, high, 0.45, 0.6)))
    for cy, eye, clear in ((15.6, 0.2, 0.52), (32.0, 0.26, 0.5)):
        s.behind(lens(7.9, 1.6, x + 16.2, y - cy, 0.65, eye, clear, deep=1.45), high)
    s.behind(flash(1.9, x + 16.2, y - 43.0), high)
    s.right(button(17.0, 2.1, 0.5), y - 21.5)
    s.right(button(12.5, 2.1, 0.35), y - 52.0)
    port(s, 9.0, 2.7, 0.1)
    s.below(slot(10.5, 1.2), 20.5)
    holes_below(s, [-11.0], 0.5)
    s.above(slot(9.0, 1.1), 14.0)
    holes_below(s, [], 0.5)
    o = Half(w / 2, h, d, 5.2, 0.9, -1)
    o.body((0.5, 0.5), (0.55, 0.55), o.seams([("t", o.w - 21.0), ("t", o.w - 55.0), ("b", o.w - 21.0), ("b", o.w - 55.0), ("l", 34.5), ("l", 82.0)], 1.1), 0.9)
    o.glass(role="front")
    o.above(slot(9.0, 1.1), -14.0)
    shape["cut"] = [3.9, 3.9, 4.3, 0]
    shape["round"] = [2.4, 2.4]
    # The inner camera is in the middle of the right half.
    flat["cut"] = [3.9, 3.9, 4.6, round(w / 4, 2)]
    flat["round"] = [2.4, 2.4]
    return shape, [s.done(), o.done(), spine(7.6, h - 0.8, 3.4, 1.3)], flat


DEVICES = {
    "iphone-pro": iphone_pro,
    "iphone": iphone,
    "iphone-air": iphone_air,
    "iphone-notch": iphone_notch,
    "phone": plain,
    "android-round": pixel,
    "android-square": galaxy,
    "samsung-base": galaxy_base,
    "ipad": ipad,
    "android-tablet": tablet,
    "iphone-duo": duo,
    "android-fold": fold,
}
