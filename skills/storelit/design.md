# A look of the product's own

The templates that come with Storelit are starting points, and other products use them too. What you hand over should look as if the
product's own designer had made it: its colours, its corners, its drawings, its cards, and one idea that only fits this product.

You write that down once, as a **design**: a short JSON file. Storelit lays it out as a template of every kit, in every size, so that the
store pictures, the banner, the launch gallery and the link previews all belong together.

## 1. Read the product's design

Open its theme files and its real screens, and write down for yourself:

| What                 | Where                                                                                     | Becomes                                   |
| -------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------- |
| Colours              | `colors.xml`, `Theme.kt`, `ThemeData`, asset catalogues, Tailwind or CSS variables        | `theme`, `grounds`                        |
| Tinted surfaces      | Backgrounds of cards, chips, headers and empty states. Often the best grounds of all      | `grounds`, `card.color`                   |
| Corners              | The radius of cards and sheets, divided by the width of the screen: 32 of 360 is 0.089    | `card.radius`, `theme.radius`             |
| Lines round surfaces | Does it use borders or shadows?                                                           | `card.outline`, `theme.shadow`            |
| Letters              | Its font and how heavy the titles are. `storelit list fonts`: take the closest             | `theme.font`, `weight`, `upper`, `align`  |
| Drawings             | Illustrations, mascots, empty states, onboarding, stickers, category icons, patterns      | art: `row`, `props`, `pattern`, `behind`  |
| Shapes of its own    | A route on a map, a wave, a chart line, a ring, a grid, a ticket                          | paths in `row`                            |
| Mood                 | Dark or light, dense or calm, playful or strict                                           | `tall`, `wide`, `type`, whether a `set`   |

Then finish this sentence before you write any JSON: **"Every picture shows …, because this product is about …"** For a running app: "one orange route
through a dark city, because every run is a route". For a plant app: "a long shelf with its plants on it, because it is about caring for plants at home".
If the sentence would fit another product, look again.

## 2. Bring in its material

**Drawings and icons.** Copy the SVG or PNG files out of the project (never into it) and add them. A vector drawable of Android becomes an SVG with the same paths, as
`capture.md` says for the logo. Drawings that exist only in code can be written out as SVG. PNG needs a see-through ground.

```
storelit add Loam monstera.svg pilea.svg shelf-pattern.svg --as art
```

A design names them without the ending: `monstera`. Use only what belongs to the product. Never take pictures from elsewhere, and draw nothing in place of a logo.

**Cards from its screens.** On pictures where a card floats above the device, larger than it is there, people see at once what the product does. Cut one or two from each
capture: the card that proves its headline, a button, a chart. Whole cards, from edge to edge.

```
storelit cut Loam 1-today.png 60,1063,960,257 60,415,960,504
```

`capture.md` says how to get those numbers without guessing. The first card from a capture is the most important one. Open the files that come out: nothing of the
surroundings may be at the edges.

## 3. Write the design

`storelit template show design loud` prints one of ours with every field. The ids are `loud`, `morning`, `worktable` and the others at the top of
`storelit list templates play-store`. Take the structure from them, not the look. This is the one for the plant app:

```json
{
  "id": "my-loam-shelf",
  "name": "Loam shelf",
  "theme": { "ground": "#f7f4ea", "ink": "#173527", "accent": "#d9764a", "alt": "#2f6b4a", "font": "nunito" },
  "grounds": ["#cfe0c8", "#f3e3c4", "#dbe5ee", "#f0d5c4"],
  "weight": 900,
  "mark": { "as": "marker", "color": "#ffffff" },
  "card": { "color": "#fffdf6", "radius": 0.085 },
  "tall": ["stand", "card", "lift", "stand", "close", "card", "stand", "finale"],
  "wide": ["left", "stand", "right", "card", "pair"],
  "row": [
    { "type": "shape", "shape": "rect", "x": -1, "w": 12, "y": 0.9, "h": 0.12, "color": "#b9774f" },
    { "type": "art", "art": "monstera", "x": -0.32, "w": 0.72, "y": 0.56, "h": 0.343 },
    { "type": "art", "art": "pilea", "x": 0.74, "w": 0.6, "y": 0.62, "h": 0.283 },
    { "type": "art", "art": "monstera", "x": 3.66, "w": 0.7, "y": 0.57, "h": 0.333 }
  ],
  "banner": { "from": 2.5, "show": "fan" }
}
```

And the route of the running app, through all pictures: `{ "type": "shape", "shape": "path", "x": 0, "w": 9, "y": 0, "h": 1, "color": "accent", "stroke": 0.055, "d": "M3 88C5 70 2 52 8 46S17 54 21 40S26 22 33 28S36 62 43 66S52 60 55 44S60 22 67 30S70 72 77 74S86 58 90 44S97 34 102 36" }`,
over roads and a park made in the same way.

### Colours and letters

- `theme`: `ground`, `ink` (words), `accent`, `alt`; `font`; `radius` (corners of screens without a device, 0 to 0.2); `shadow` (0 to 1).
- `grounds`: the background of each picture in turn. A colour is a name from the theme or `#rrggbb`. Words take `ink` or `ground`, whichever reads better there.
- `type` makes headlines larger or smaller (0.5 to 2, usual is 1), `weight` 100 to 900, `upper` capitals, `leading` line height, `lines` how many lines, `align` `left` or `center`.
- `mark`: how words between stars stand out, as in the headline `Know your *soil*`. `as` is `color`, `marker`, `underline` or `box`.
- `card`: the sheet or panel under the words in the shots `card` and `tiles`: `color`, `radius` in widths of the picture, `outline`.

### Shots: how each picture is put together

They are used in order. Do not repeat one side by side, begin with the strongest, and mix distances: the whole device, close up, and a card.

| `tall`   | Upright pictures                                                               |
| -------- | ------------------------------------------------------------------------------ |
| `stand`  | The whole device stands on the ground, below the words                         |
| `lift`   | Larger, off the lower edge, with two cards lifted off the screen               |
| `close`  | Larger than the picture, off the right edge. For a screen with one big thing   |
| `card`   | The words on a sheet that comes up over the screen                             |
| `low`    | The device above, the words below                                              |
| `pair`   | This screen, and the one before behind it                                      |
| `tilt`   | The device turned. In the App Store it stays straight                          |
| `tiny`   | Very large words, a small device                                               |
| `tiles`  | Boxes in a grid, with two `props` in the lower ones                            |
| `sign`, `note` | The words on a hanging sign or a paper note. For photographed sets       |
| `finale` | Logo, name, line and the device. For the last one                              |

`wide` has `stand`, `left` (words left, device right), `right`, `close`, `pair`, `card` (a panel on the left), `sign` and `tiles`.

### What is around the device

Three ways, and they go together. Choose the first that the product has material for:

1. **`row`: its own world, all along the row.** Every picture shows its own piece, and in a store they join up. `x` and `w` count pictures from the left end: 0 to 1 is the
   first, and it should reach from -1 to 11, as tablets and wide pictures see further. `y` and `h` are fractions of the height. Devices stand at about `y` 0.93, so a floor or shelf
   begins at 0.9. A drawing keeps its shape inside its box: make the box a little wide, and its lower edge stays on the floor. Leave the
   upper third calm, as the words are there, and put drawings between devices, at whole numbers of `x`, not in the middle, where the device hides them.
   Shapes are `rect`, `ellipse` and `path` with SVG data on a grid of 100 by 100 that is stretched over the box; `stroke` draws a line instead, in widths of the picture;
   `to` and `angle` make a gradient. Art can be painted in one colour with `color`, and `"fill": true` makes a picture fill its box, for a photo as the ground.
2. **`pattern`: its mark all over the ground**, small and pale: `{ "art": "leaf", "size": 0.09, "gap": 0.09, "turn": -14, "color": "ink", "opacity": 0.08 }`.
3. **`set`: a photographed place**, painted in the colours of the theme and lit for real. `storelit list sets`. For a product without drawings, or with a calm, expensive look.
   One that has to do with the product: `tabletop` for work and study, `canopy` for nature, `nocturne` for games, music and nights.

- `props` stand about: a list for each picture in turn, `[]` for none. `{ "art": "shoe", "x": 0.8, "up": 0.2, "w": 0.66, "near": true, "turn": -12 }`: `x` is its middle, `up` how high above the lower edge, both in
  widths of the picture, `near` before the device. Instead of `art` there is `thing`, an object of ours from `storelit list things`, painted with `"paint": { "accent": "#ff6a2b" }`. Take one only if it
  means something here: a bell for reminders, not a star because it is pretty. `wideProps` are those of wide pictures.
- `behind` is like `row`, but for one picture in turn, with `x`, `y`, `w`, `h` in widths of that picture, or `up` for the height above the lower edge. `wideBehind` for wide ones.
- `banner`: banners, tiles and link previews. `from` says which part of the row or set is behind them: choose one where the left half is calm, as name and line are there. `show` is `one`, `fan` or `wall`,
  `mist` (0 to 1) lays the ground's colour under the words in a lively set, and `props` and `behind` as above.

## 4. Save, look, and look again

```
storelit template save loam.json
storelit preview Loam play-store --template my-loam-shelf
```

**Open the picture.** Your first try is a sketch. Expect three or four rounds: change the file, save it again under the same id, look again. `--picture phone` shows it larger. Ask yourself:

- **Hide the logo and the screenshots with your thumb. Could you still tell which product this is?** If not, its own material is too small, too pale or missing.
- Would the first two pictures, at the width of a thumb, make you stop? Is there one clear thing in each?
- Are the words easy to read everywhere, with nothing lively behind them?
- Does anything important lie under something else: a drawing over a button, a card over the number it is about, a device over the drawing?
- Do drawings stand on the ground, or do they float by accident? Is anything cut off so that it looks like a mistake?
- Is it one family: the same few colours, one kind of shadow, no object from another world?
- Is it calm enough? Take one thing away.

Then look at every other kit you were asked for, since its pictures have other shapes: `storelit preview Loam product-hunt --template my-loam-shelf`. Move a drawing for all of them, or choose another `banner.from`.

## 5. Use it

```
storelit set Loam '{ "kits": { "play-store": { "template": "my-loam-shelf" }, "link-previews": { "template": "my-loam-shelf" } } }'
```

It is kept with the user's templates, so that they can also choose it in the editor and move everything by hand there. To change it later, `storelit template show design my-loam-shelf` gives back what you wrote.
Saving it again changes the pictures of every project that uses it.

One picture that needs something no shot can do: `storelit template show play-store my-loam-shelf` prints that kit's template, layer by layer, and `changes.md` says how to write one.

## What makes it look cheap

- Gradients, glows, blobs, rings and confetti that mean nothing. Every shape should come from the product.
- The same shot eight times, or the device always in the middle at the same size.
- The brand colour at full strength behind everything. Its tinted surfaces are calmer, and let the accent be one.
- Objects of ours beside flat drawings of the product: two worlds. Use one.
- Captures with empty lists and names like "Test": see `capture.md`.
