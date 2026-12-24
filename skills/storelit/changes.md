# Changing a project, and templates of your own

Everything a project holds is data. `storelit set <project> <change>` takes only what should change, as JSON, as a file,
or from standard input with `-`. Wrong names are refused, with the right ones listed. All parts are optional:

```json
{
  "name": "Loam",
  "tagline": "Know your soil",
  "brand": { "primary": "#2f6b4a", "accent": "#e9b44c" },
  "logo": "logo.png",
  "remove": ["old.png"],
  "order": ["scan.png", "plants.png"],
  "captures": { "scan.png": { "headline": "Know your soil", "subline": "One photo a week is enough", "device": "android-square" } },
  "kits": {
    "product-hunt": {
      "template": "orbit",
      "theme": { "ground": "#10142c", "font": "space-grotesk" },
      "use": { "phone": "android-square" },
      "devices": true,
      "words": { "head.1": "Hello Product Hunt", "sub.2": null },
      "screens": { "gallery/s2/screen": "plants.png" },
      "layers": { "gallery/s1/screen": { "device": "android-square", "pose": { "yaw": -20, "pitch": 0, "spin": 0 } } },
      "off": ["gallery/s5#0"]
    },
    "mockups": {
      "template": "leaf-shade",
      "look": "sun",
      "formats": ["wide", "square"],
      "screens": { "phone.1": "scan.png" }
    }
  },
  "cinematics": {
    "film": "turntable",
    "look": "dark",
    "theme": { "ground": "#26324a" },
    "use": { "phone": "android-square" },
    "formats": ["wide", "tall"],
    "screens": { "phone.1": "scan.mp4" },
    "starts": { "phone.1": 2.5 },
    "devices": { "phone": { "device": "android-square", "body": "#22252b" } }
  }
}
```

- `captures` holds the words about a screenshot. They stay with it when files are reordered or replaced. An empty text or
  `null` takes them away.
- `words` are for one kit only and win over the capture's. `""` leaves that text empty, `null` goes back to the capture's.
- `words`, `theme` and `layers` belong to the template chosen in the same change, or else the current one. Words keep
  their place when the template changes. A template without subheadings has no `sub` words.
- `use` puts one device on every screen of its kind (`phone`, `tablet`, `desktop`, `cover`, `inner`) in that kit or film. `layers` and
  `devices` do it one by one. A layer with `"pose": null` is drawn flat, without a device; `check` then says `flat`. `storelit list devices` shows them.
  Usually leave devices alone: each store kit starts with the ones that belong in it and refuses others, launch kits
  follow the platform a capture came from, and mockups and films the device it is for.
- **In mockups and films a device shows only captures that are for it.** `captures.<file>.device` says which that is. It is read from the
  size of the file, or is the usual device of its kind; `null` goes by the size again. `storelit list devices` has the size
  of every screen (`captures`) and which devices go in the same places (`shares`). Devices with exactly the same proportions, and a browser window, take each other's only while they have none. A capture for another device is refused, and
  `check` says what a device needs. Take captures in the right size (`capture.md`) rather than calling one something it is not.
- **Mockups and films are shared by devices of about the same size**: ordinary phones, tablets, laptops, monitor and iMac, the two
  screens of a foldable. `storelit list templates mockups` and `storelit list films` say `for` which devices each one is. Spacing, props
  and camera were made for those, so others are refused. To show another one, choose a mockup or film made for it.
- A **folding phone** is two devices, one for each screen: `iphone-duo` and `android-fold` with the outer screen on,
  `iphone-duo-open` and `android-fold-open` with the inner one. Each shows captures of its own size only. `"fold"` beside
  `use` opens all of a kit's or film's as far as you say, in degrees: the outer screen is on from 0 (shut) to 150, the inner one from 40 to
  180 (flat). `"use": { "inner": "android-fold-open" }, "fold": 130` stands them half open. In `layers`
  and `devices` it is `"fold"` beside `device`. Other devices refuse `fold`.
- Foldables have mockups and films of their own, whose names start with `fold-`. Each comes twice: `fold-podium` shows the outer
  screen (`cover` captures), `fold-podium-open` the inner one (`inner`). To change the screen, choose the other name: the
  device in it cannot be swapped for that. Store kits have pictures for both screens by themselves.
- `"captures": { "home.png": { "device": "android-fold-open" } }` says so for a foldable whose size was not recognised. `screen`
  (`phone`, `tablet`, `desktop`, `cover` or `inner`) names only the kind of screen, for files that have no device.
- `"devices": false` in a store or launch kit shows only the screenshots, each exactly where it was on its device. The
  template stays the same, so one template makes a pack with devices and one without. Google Play recommends going
  without. Mockups and films have no such switch.
- `theme` has the colours `ground`, `ink`, `accent` and `alt`, and in kits also `font`, `textScale` (1 is usual), `radius`
  (corners of screens, 0 to 0.2) and `shadow` (0 to 1). What each colour paints differs by template: look at a preview.
- A promo film in `cinematics` also takes `words`, `font` and `taps`: see `films.md`.
- `mockups` are of two kinds. A realistic one takes `look`, `theme`, `use`, `formats`, `screens`, `starts` and `devices` as
  `cinematics` does. A simple one takes what the other kits do. Which it is goes by the `template` in the same change, or else
  the current one. `mockups.md` lists both, and says how to turn and move a device of a realistic one with `moved`.
- `screens` takes a file name, `"auto"` to fill it automatically, or `null` to leave it empty.
- A layer can also have `dx`, `dy` (fractions of the picture), `scale`, `rotation`, `hidden`, and for texts, shapes and
  the plate below a logo `color`. `null` in place
  of a layer undoes all of its changes.
- `order` names files that come first. The first screenshot fills the first picture, and so on.
- `off` replaces the whole list of pictures that are left out.
- To replace a capture with a newer version, `add` a file with the same name and shape. Every picture and film that
  showed it then shows the new one.

## A template of your own

For when no template suits the product, or the user wants a look of their own. Start from the one that comes closest.

`storelit template show product-hunt orbit > mine.json` prints a template. Give it an `id` that starts with `my-`,
change it, and `storelit template save mine.json`. It must have scenes for every picture its kit lists; only pictures of tablets and folding phones on Google Play, and of the iPhone Duo, may be left out. Positions and
sizes are fractions of the picture; `ground`, `ink`, `accent` and `alt` are the theme's colours. `artifacts` holds the scenes of each kind of picture, and a
scene's `layers` are drawn from back to front. Changing colours alone needs no template: that is `theme`. Preview it with `--template my-…`, and keep words
clear of shapes, devices and the edges.

It is kept for all of the user's projects, so give it a name they will recognise, such as `my-tidewise-coast`.
