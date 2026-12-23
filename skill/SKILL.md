---

name: assetkit
description: Makes finished store and launch media from a product's screenshots, screen recordings and logo - App Store, Google Play, Chrome, Firefox, Edge, Microsoft, Mac and Snap store images, Product Hunt and Gumroad galleries, link previews and social images, 3D device mockups, and cinematic 3D product films (MP4). Use when someone asks for store screenshots, listing images, launch graphics, device mockups, a promo or launch video, or banners from product screenshots.
---

# assetkit

assetkit holds the store rules, sizes, templates, device models, camera moves, lighting and rendering. You bring the
captures, write the words, choose the look, and check the result by eye. Do not draw images or build 3D scenes
yourself. Everything runs on this computer and nothing is sent anywhere.

Every command takes `--json`. Results go to stdout, progress to stderr. Exit code 1 means that something asked for was
not made, and the message says what to do. No command asks a question. `assetkit help` lists everything.

## The steps

1. **Look at the product.** Know what it does, who it is for, and its three to eight best screens.
2. **See what is needed**: `assetkit list kits`, `assetkit list types`.
3. **Capture** (below), into one folder, with the logo.
4. **Make the project**:

   ```
   assetkit create "Loam" --type android --tagline "Know your soil"
   assetkit add Loam ./captures
   ```

   `add` reads what each file is. If it is wrong, add that file again with `--as logo`, `--as screenshot` or
   `--as recording`. The brand colours come from the logo.
   `assetkit copy Loam` makes a second project to try something on, and `assetkit open <folder>` takes in a project
   folder from elsewhere.
   A product with both an Android and an iOS app needs `--platform android` or `--platform ios` for its captures.
5. **Choose a look.** `assetkit preview Loam product-hunt --all` draws every template with the real captures into one
   picture. Open the picture and choose.
6. **Write the words**, once for all kits: a `headline` and a `subline` for each capture, with `captures` (next section).
   Every kit shows them on the picture that shows the capture. `assetkit check Loam product-hunt` lists the name of every
   text and screen in the template, for a kit that should say something else.
7. **Look before you export**: `assetkit preview Loam product-hunt`, and open the picture. Check that each headline is
   true of the screen beside it (`--picture gallery` shows one kind of picture larger), that no slide is empty, and that no capture is repeated or shows private data.
8. **Export**: `assetkit export Loam product-hunt mockups`. Files are in `<project folder>/exports/<kit>/`.
   Lines that start with `PROBLEM` must be fixed. `Note` is worth a look. `Store rule` is not a fault that was found, but a
   rule for you to check.

## Changing a project

Everything a project holds is data. `assetkit set <project> <change>` takes only what should change, as JSON, as a file,
or from standard input with `-`. Wrong names are refused, with the right ones listed. All parts are optional:

```json
{
  "name": "Loam",
  "tagline": "Know your soil",
  "brand": { "primary": "#2f6b4a", "accent": "#e9b44c" },
  "logo": "logo.png",
  "remove": ["old.png"],
  "order": ["scan.png", "plants.png"],
  "captures": { "scan.png": { "headline": "Know your soil", "subline": "One photo a week is enough" } },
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
- `use` puts one device on every screen of its kind (`phone`, `tablet`, `desktop`) in that kit or film. `layers` and
  `devices` do it one by one. A layer with `"pose": null` is drawn flat, without a device; `check` then says `flat`. `assetkit list devices` shows them.
  Usually leave devices alone: each store kit starts with the ones that belong in it and refuses others, and launch kits,
  mockups and films follow the platform a capture came from.
- `"devices": false` in a store or launch kit shows only the screenshots, each exactly where it was on its device. The
  template stays the same, so one template makes a pack with devices and one without. Google Play recommends going
  without. Mockups and films have no such switch.
- `theme` has the colours `ground`, `ink`, `accent` and `alt`, and in kits also `font`, `textScale` (1 is usual), `radius`
  (corners of screens, 0 to 0.2) and `shadow` (0 to 1). What each colour paints differs by template: look at a preview.
- `screens` takes a file name, `"auto"` to fill it automatically, or `null` to leave it empty.
- A layer can also have `dx`, `dy` (fractions of the picture), `scale`, `rotation`, `hidden`, and for texts, shapes and
  the plate below a logo `color`. `null` in place
  of a layer undoes all of its changes.
- `order` names files that come first. The first screenshot fills the first picture, and so on.
- `off` replaces the whole list of pictures that are left out.
- To replace a capture with a newer version, `add` a file with the same name and shape. Every picture and film that
  showed it then shows the new one.

## Captures

- Take them at the device's full resolution, with real-looking example data. No private data, no debug banners, no
  half-loaded states, no notifications.
- Phones: whole screen, upright, all from the same device. Web and desktop: the page itself without the browser's bars,
  at 1600×1000 or larger. assetkit draws the frame. Never put a capture in a device frame yourself.
- An extension's popup: only the popup, at two or three times its size. It keeps its shape in every template. For pages,
  a window about 900 pixels wide captured at three times its size keeps the text readable in a small store picture.
- Android tablets: whole screen, at least four, upright or sideways. Google Play's tablet pictures appear with them.
  In a product that also has a website, add sideways ones with `--platform android`, or they count as the website's.
- Five to eight different screens fill most kits. Number the files in the order they should appear: `1-home.png`.
- Everything must show this product. Open every capture, and a moment of every recording, before you use it.
- Recordings for films: MP4, WebM or MOV, at least as long as the film (`assetkit list films` gives the seconds), one
  clear action at a calm pace. A film without a recording shows a screenshot, which also works.
- Logo: an SVG if there is one, which is sharp in every picture, with any words in it as outlines (`add` says when they are
  not). Otherwise a square PNG, 512 pixels or larger (`check` says where a smaller one looks soft), with `logo` or `icon`
  in its file name. To replace the logo of a project, add the new file with `--as logo`.

## Words

- One idea for each slide, two to five words, about what the user gains. Never claim what the product does not do, and no
  prices, rankings, awards or "best" and "#1": stores refuse them.
- Match the headline to the screen on the same slide. The first two slides matter most.

## Films

`assetkit list films` shows each film, its devices and its seconds. `assetkit preview Loam cinematics --all` shows a
moment of each, `assetkit preview Loam cinematics --film hero` one film from start to end.

```
assetkit export Loam cinematics --film turntable --format wide --quality quick     # a draft, in seconds
assetkit export Loam cinematics --film turntable --format wide                     # final, light is traced
assetkit export Loam cinematics --film turntable --still 2.5                       # one moment as a large PNG
```

- Traced light takes about a second a frame on a fast graphics card, so minutes for a film and much longer in 4K. **Run
  it in the background**, one format at a time, and do not set a short time limit. It prints the time left.
- If traced light cannot be used, the command stops and says so. Use `--quality quick`, and tell the user.
- Looks: `soft` bright studio, `dark` dark studio, `glow` lit by the screens, `flat` plain colours.
- A still is named after its picture number, 30 for each second.
- Films have no sound and no titles. They suit websites, posts and YouTube. They cannot be App Store previews: Apple
  wants plain footage of the app there.
- You can change a film's colours, look, devices and screens in the project. For camera moves of your own, write a film.

## Your own templates and films

`assetkit template show product-hunt orbit > mine.json` prints a template. Give it an `id` that starts with `my-`,
change it, and `assetkit template save mine.json`. It must have scenes for every picture its kit lists; only the tablet pictures of Google Play may be left out. Positions and
sizes are fractions of the picture; `ground`, `ink`, `accent` and `alt` are the theme's colours. Preview it, and keep
words clear of devices and of the edges.

Films work the same way: `assetkit template show cinematics hero > film.json`, give it an `id` that starts with `my-`,
change it, `assetkit template save film.json`, and choose it with `--film` or in `set`. A film has:

- `devices`: each with an `id`, a `device`, the `slot` it shows (`phone.1`, `desktop.2`) and its `place`. One unit is ten
  centimetres, the floor is at height 0, and `yaw` turns its face to the right.
- `shots`, one after another, each with `seconds` and a view `from` and `to`. A view says what it looks at (`on`: a
  device's id, or `all`), from where (`yaw` from the right, `pitch` from above) and how much of the picture that fills
  (`fill`: 1 touches the edges). The distance follows. `square` and `tall` hold other values for those formats.
- In a shot, `moves` moves devices, `slots` changes what one shows and `hide` leaves some out.

Keep `yaw` within 75 degrees of a screen's front and the whole film between 5 and 15 seconds. A slip in a name is
refused with the names there are. Look at `assetkit preview Loam cinematics --film my-film` in every `--format`.

## Apple-style devices

App Store pictures start with iPhone and iPad styles, Mac App Store pictures with Macs, and iOS captures get them in
launch kits, mockups and films too. We drew them. Apple's marketing guidelines ask for Apple's own device pictures and
object to drawn or 3D ones, so `check` prints a note: pass it on to the user. If they would rather not use one, set
`"devices": false` for the kit, or `"use": { "phone": "phone" }` (no maker) in launch kits, mockups and films.

## When something is wrong

- `assetkit doctor` says which browser draws and what it can do. Drawing uses an installed Chrome, Chromium, Brave or
  Edge, hidden and on a throwaway profile. Set `ASSETKIT_BROWSER` to use another one.
- "Changed in another window": something else saved the project at the same moment. Run the command again. An open editor
  takes in your changes by itself.
- `assetkit` with no command opens the editor, where the user can change everything by hand.
