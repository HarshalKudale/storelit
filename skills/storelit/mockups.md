# Mockups

One finished picture of the product on a device, for the top of a website, a press kit, a launch post, a case study or
an advert. There are two kinds, in one list:

- **Realistic**: as if photographed, with real light, shadows, focus and materials. `wide` 3840×2160, `square` 2880×2880
  and `tall` 2400×3000. Take these unless something speaks against it.
- **Simple**: a device on flat, colourful shapes, drawn in a moment. `wide` 2400×1350, `square` 2000×2000 and `tall`
  1600×2000. For the product's bold colours, for several mockups in one style, or when real light cannot be drawn.

The editor calls them Photographed and Flat colour, and `tall` Portrait. `--format portrait` works too.

```
storelit show Loam mockups                                # the devices, and how many captures each has
storelit show Loam mockups/iphone-pro                     # the mockups for one, their kind, and what is missing
storelit preview Loam mockups/iphone-pro                  # all of them on it, with its captures
storelit preview Loam mockups/iphone-pro/leaf-shade       # one, in every size
storelit export Loam mockups/iphone-pro/leaf-shade        # the files; a realistic one takes 10 to 25 seconds each
storelit export Loam mockups/iphone-pro/leaf-shade --quality best      # four times as long, for the calmest blur and shadows
storelit preview Loam mockups --all                       # every mockup there is, on the device that comes first
```

Choose the device first: one that the product has captures for. Below, each mockup has its id; its name in an address is under `address` in
`storelit list templates mockups` and in `storelit show`.

`--quality` is for realistic ones: `quick` (simple light), `standard` (128 samples), `high` (256) or `best` (512). `--samples 8` to `1024` and
`--resolution 720p|1080p|1440p|4k` change a part of it; `4k` is the full size. `standard` is right for nearly all.

Files go to `exports/mockups/<device>/`, so the same mockup on two devices makes two sets of files.

`preview` draws the light that `export` uses, so what you see is what they get. Lines that start with `LOOK` name what
is wrong with a realistic one: a screen that is hidden, too small or cut off, a device that floats or stands inside something.

## Which one

| They want                               | Take                                                                              |
| --------------------------------------- | --------------------------------------------------------------------------------- |
| Calm, bright, for any product           | `plinth` or `white-desk` (laptop; the second with a phone), `marble` (phone, from above) |
| Dark, premium, dramatic                 | `night-edge` (phone), `night-screen` (close to a laptop), `boulder` (black laptop on a rock) |
| Warm, natural, lifestyle                | `leaf-shade` (phone in the sun), `blinds` (monitor in evening light)              |
| Colourful, playful                      | `clay-trio` (three phones). Its colour is the theme's `ground`                    |
| A tablet                                | `stone-steps`                                                                     |
| A folding phone                         | `fold-night` (dark), `fold-leaves` (sun), `fold-stone` (dark stone), `fold-clay` (colourful, several) come shut. With `-open` at the end they come open, which any `fold` past 90 does too: `fold-night-open`, `fold-leaves-open`, `fold-stone-open`, `fold-clay-open` |
| A folding phone, flat and graphic       | `fold-one`, `fold-two`, `fold-row`, `fold-top`, and `fold-one-open`, `fold-two-open`, `fold-row-open`, `fold-top-open` |
| Flat, graphic, in the brand's colours   | A simple one: `solo`, `duo`, `lineup`, `flat-lay` (phones), `laptop`, `monitor`, `window`, `two-windows`, `tablet`, `tablet-phone`, `laptop-phone`, `every-screen` |

Mockups need no kit, and any product can have all of them. Each one is `for` the devices that `list templates mockups` names, and
shows only captures that are for the device in it (`changes.md`, `captures.<file>.device`). `leaf-shade`, `marble` and `night-edge` take a tablet too,
`white-desk` and `night-screen` a monitor. Folding phones have their own, which need captures of their screens (`capture.md`).

If they do not say which: show one bright and one dark one in the preview, then export the one that suits the product.

- **Leave the colours of the neutral ones alone.** Concrete, stone, marble and black work because nothing in them
  competes with the screen. Of the realistic ones, only those that are one flat colour (`clay-trio`, `white-desk`) take the product's.
- One picture shows one thing. Put the clearest screen in it, with large shapes and little text. A dark screen looks best in the
  dark or on stone, a bright one almost anywhere.
- To change one: `storelit set Loam mockups/iphone-pro/clay-trio '{ "theme": { "ground": "#2f6b4a" }, "middle": { "screen": "scan.png" } }'`.
  `storelit show Loam mockups/iphone-pro/clay-trio` names its devices and everything else that can change (`changes.md`).
- To turn or move a device of a realistic one, no scene of your own is needed: `"phone": { "turn": -12, "lean": 8, "right": 4, "near": -2 }`.
  `turn` and `lean` are the degrees it stands at, `right` (in the picture) and `near` (towards the camera) centimetres from where the mockup has it. `show` has
  the furthest each can go. Camera, light and focus take care of themselves. A device never leaves what it stands on, nor goes into a wall:
  `check` and `preview` say when it could not go that far. What stands on a base or lies on its back does not lean.
  In a change without an address the same is `"devices": { "phone": { "moved": { "right": 0.4, "near": -0.2, "turn": -10, "lean": 8 } } }`, in units of ten
  centimetres and in degrees on top of the mockup's; `null` puts the device back.

## A realistic one of your own

When they describe a picture that none of these is. `storelit template show mockups plinth > scene.json`: give it an `id`
that starts with `my-`, change it, `storelit template save scene.json`, and look at it with
`preview --template my-…`. Look again after every change; three or four rounds are normal. `"kit": "studio"` marks it as a
realistic mockup, so leave that in.

One unit is ten centimetres. The floor is at height 0, `x` runs to the right, `z` towards the camera. A phone is 0.74 wide and 1.6 tall, a
tablet 1.7 by 2.3, a laptop 3.2 wide and 2.2 deep, a monitor 5.4 wide.

```json
{
  "id": "my-loam-slate", "name": "Loam on slate", "about": "A phone leaning on dark slate.", "kit": "studio",
  "theme": { "ground": "#d6d3ce", "ink": "#1d1e20", "accent": "#8a8780", "alt": "#4a4947" },
  "stage": { "look": "clean", "sky": "ground", "floor": "ground", "light": [-4, 6, 4] },
  "props": [
    { "id": "slab", "shape": "box", "size": [2.6, 0.5, 1.8], "at": [0, 0, 0], "yaw": -14, "color": "alt", "surface": "stone" }
  ],
  "devices": [
    { "id": "phone", "device": "android-round", "slot": "phone.1", "place": { "y": 0.5, "yaw": -14, "pitch": 12 } }
  ],
  "shots": [
    { "id": "still", "seconds": 1, "from": { "pitch": 7, "fill": 0.75, "lens": 20, "shift": [0, 0.05], "blur": 0.2 } }
  ]
}
```

**Light** (`stage.look`)

- `clean`: a bright studio without dark corners. `light` says from which side: `[-4, 6, 4]` left, `[4, 6, 4]` right.
- `black`: nothing but the edges of the device. Use `"ground": "#000000"`, `"alt": "#040405"`, `"floor": "alt"`, and a dark `body`.
- `sun`: sunlight on a wall and a table. Give it a `wall` 1.5 to 2 behind and a `surface` for both. `through` is what
  the sun falls through: `window`, `blinds`, `leaves` or `nothing`. `light` is where the sun stands: `[-5, 5, 6]` for
  the day, `[-5, 3, 6]` for the evening. Keep its third number (towards the camera) at least as large as the first (to
  the side): from further round, it grazes the wall, which then looks crumpled, and the device's shadow falls outside
  the picture.
- `soft`, `dark` and `glow` are the looks of films.

**Things and materials.** `props` are a `box`, `cylinder`, `sphere` or `rock` (flat on top), each with a `size` (width, height, depth) and the
place `at` of its lowest point. `surface` for a prop, the floor (`stage.surface`) and the wall: `matte`, `gloss`, `plaster`, `concrete`, `stone`,
`marble`, `wood`, `metal`. A material takes its `color`: greys and browns look real, bright colours do not, except with `matte`. One
or two things are enough, and one material that is not plain.

**Devices.** In a file of your own a device has the first of its names under `before` in `storelit list devices`: `android-round` for
`google-pixel`. `yaw` turns the face to the right, `pitch` leans it back: a laptop sits flat at `20`, `90` lies on its back. A device stands with its lowest
point at `y`, so on a block that is 1.5 high, `y` is 1.5. A laptop's keyboard reaches 2.2 forward from its `place`, so the
block under it lies about 0.9 further forward. `"body": "ink"` gives a device that colour. A folding phone
(`changes.md`) takes `fold`, how far it is open: 0 is shut, 180 flat. Leave `moved` out of a scene you
write, and set the `place` itself: the camera goes by that.

**Camera** (`shots[0].from`)

| For                       | Values                                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------- |
| A calm product shot       | `pitch` 4 to 8, `lens` 18 to 22, `fill` 0.7 to 0.8, the device turned by its own `yaw` of 15 to 30 |
| Seen from above           | the device at `pitch` 90, the camera at `pitch` 60 to 75, `blur` 0.1                                 |
| A close-up                | `on` the device, `fill` 2 to 3.5, `focus` on the corner to show, `yaw` 25 to 40, `roll` -4 to -8, `blur` 0.5 to 0.7 |

- `fill` counts only the devices, not what they stand on. To show a rock or a block as well, take 0.5 to 0.65, and
  look: the thing under the device should be easy to recognise, with air above the device.
- `blur` is how shallow the focus is: 0.1 to 0.3 for a whole device, more only for a close-up. `sharp` is the point of the picture that stays sharp:
  `[0, 0]` the middle, `[1, 1]` the upper right corner. Put it on what matters on the screen.
- `shift` moves the subject in the picture. Leave room on one side when they want to put words there.
- `square` and `tall` hold other values for those shapes, usually only a larger `fill`.

Things look wrong when: every device faces the camera straight on, the picture is full to its edges, there are more than three
materials, or the screen is turned more than 60 degrees away.
