# Storelit

Makes store images from your screenshots and logo. It is a local desktop app whose window is your browser:
a small program on your computer keeps each product as a folder of ordinary files and serves the interface
on `127.0.0.1`. No account, no upload, no requests to other machines.

## Run it

```sh
pnpm install
pnpm start        # build, start, and open the app
pnpm serve        # start without rebuilding
```

The app is at <http://127.0.0.1:4178/>. In Chrome, Edge or Brave you can install it from the address bar to
give it its own window. The local program must still be running.

Each product is a folder, by default `~/Storelit/<name>`:

```
project.json        names, choices, words, position changes
assets/             your original files
exports/<kit>/      the finished store images
```

Under each screenshot in **Assets** there is room for a headline and a line below it. Every kit shows them on the picture
that shows this screenshot, so each is written once and stays with its screenshot when you reorder or replace files. A kit
can still say it differently: change the words there. The bar above the canvas then offers **Use in every kit**, which
puts them on the screenshot, and **Automatic**, which goes back to what is written there.

You can move, rename or copy that folder like any other. The first page lists your products with the last changed one on
top; "Find" tells it where a moved folder is now, "Open a folder…" takes one from another computer, and "Copy" makes a
second product to try something on. Name, description and kind are under **Project**. **Kits** shows how far each kit is
and when it was exported, and **Export all kits** writes every one that has its screenshots.

## Give it to someone

```sh
pnpm pack:app     # writes out/storelit-<version>.tgz, one file of about 4 MB
```

They need Node 22 or newer, and a browser. `npm install -g ./storelit-<version>.tgz` adds the command `storelit`, which
starts the app and opens it. It is not on npm yet, and the package is marked private so it cannot be published by accident.

## From the command line, and for agents

`storelit` alone opens the editor. With a command it does the work without opening anything:

```sh
storelit create "Loam" --type android --tagline "Know your soil"
storelit add Loam ./captures                         # reads what each file is; the logo gives the colours
storelit preview Loam product-hunt --all             # one picture with every template
storelit set Loam '{"kits":{"product-hunt":{"template":"orbit","words":{"head.1":"Know your soil"}}}}'
storelit export Loam product-hunt mockups
storelit export Loam cinematics --film turntable --format wide
```

`storelit help` lists everything. `--json` gives results for programs, and the exit code is 1 when something asked for
was not made. In this repository, run `node apps/server/dist/main.js <command>` after `pnpm build`.

`storelit skill --to <folder>` saves the guide that teaches an agent all of this (`skill/SKILL.md`).

It draws with an installed Chrome, Chromium, Brave or Edge, hidden, on a throwaway profile that can reach only this
computer. `STORELIT_BROWSER` names another one, and `storelit doctor` says what it can do. Tested on Linux with Brave and
Chromium, also without a display; not yet on macOS or Windows.

## Edit on the canvas

| To                      | Do                                                                         |
| ----------------------- | -------------------------------------------------------------------------- |
| Zoom                    | Ctrl + scroll, pinch, `+` `-`, `0` for 100%, `1` everything, `2` one slide |
| Move around             | Scroll, Space + drag, middle-button drag, or drag an empty place           |
| Move a layer            | Drag it. Shift keeps it straight, Alt stops it settling on the middle      |
| Resize, stretch, turn   | Drag a corner, a side (words and shapes) or the round handle               |
| Change words            | Double-click them. Enter finishes, Shift + Enter starts a new line         |
| Nudge, hide             | Arrow keys (Shift for ten pixels), Delete                                  |
| Change what covers what | Drag rows in Layers, or Alt + up and down on a row                         |

Screenshots in the 3D templates sit on solid devices. Pick another device or angle in the bar above the canvas, or drag
the round cube handle to turn it freely (Shift moves in steps of 15°). Any phone or window in the other templates can be
made solid the same way. A logo can become a tile too.

Each kit offers the devices that belong in it: iPhones and iPads for the App Store, Macs for the Mac App Store, Android
phones for Play, laptops, monitors and windows for extensions and the desktop stores. Launch kits, mockups and films
follow the platform a screenshot came from.

A narrow capture, such as an extension's popup, takes the place of a window without being cut or stretched: it is as tall
as the window would be. Google Play's tablet pictures appear as soon as there is a screenshot from a tablet, upright or
sideways, and show it without devices or words, as Google asks. If the product also has a website, a wide screenshot
counts as the website's until you choose **Android screenshot** below it.

A logo can be an SVG, which is sharp at every size. It is kept as it is and drawn without its movement, its colours for
dark desktops or anything it links to.

A logo that is an app icon already fills its place; one without a ground of its own gets a plate, whose colour is in the
bar above the canvas.

**Device frames** can be switched off for a whole kit, in the panel on the right. The same template then shows only the
screenshots, each exactly where it was on its device: same place, size and angle. So one template makes both packs.
Mockups and cinematics keep their devices. Google Play recommends screenshots without devices, and Apple's marketing
guidelines object to drawn or 3D ones like ours, so the app says so while they are on. None of the pages we read says
that a phone or desktop listing is rejected for them. The kits for Google Play and the App Stores name the pages.

Background shapes move only once selected, so dragging a background moves the canvas. "Save as new template" keeps the
layout, colours and font for every product, in `~/Storelit/_templates/<kit>/`. Words and screenshots stay with the
product. Your own templates can be updated, renamed and deleted beside their name on the left.

## Mockups

**Mockups**, the third button on the left in any kit, puts your screenshots on 3D devices for a website, a post or a
press kit. Pick a preset and press **Export mockup**: it is written in three sizes (2400×1350, 2000×2000, 1600×2000) to
`exports/mockups/`, beside the mockups you exported before. Phones, tablets and desktop screens are filled with
screenshots of that kind; presets you have no screenshots for come last. Devices, angles, colours and positions are
changed on the canvas like anything else, and "Save as new template" keeps the result as a preset.

These pictures are not checked against any store's rules, and no store kit uses them.

## Cinematics

**Cinematics**, the fourth button, plays your screen recordings and screenshots on 3D devices with a moving camera. Pick
a film and it plays; recordings go on the screens first, then screenshots. You can change the light, the colours, the
devices, what is on each screen and where a recording starts. The preview shows every picture and waits for each, so on a slower
computer it plays slower than the film, never with gaps. It is small while it moves and full size once it rests; the
exported film always runs at full speed. **Save this moment as PNG** keeps the picture on show as a
still, twice the size. **Export film** writes MP4 files (H.264, 30 frames a second, no sound) in
1920×1080, 1080×1080 and 1080×1920 to `exports/cinematics/`, beside the films you exported before.

"Save as new film" keeps a film with your light, colours and devices for every product, in
`~/Storelit/_templates/cinematics/`. The file also holds the camera moves, so you or an agent can write new ones: see
`skill/SKILL.md`.

They are for YouTube, which Play and Chrome Web Store listings link to, and for websites and posts. They are not App
Store previews: Apple wants only footage of the app itself there. A GIF does not move in a film.

`STORELIT_HOME` changes where new projects go, and `STORELIT_PORT` changes the port. "Remove from list" never
deletes a folder. A backup from the first version can be brought in with "Import old backup".

## Add a kit or a template

Both are JSON files. No code changes are needed; rebuild and they appear.

- **Kit** (`packages/kits/data/<kit>.json`): the product types it serves (ids of the files in
  `packages/kits/data/types/`, or `any` for a launch site) and each artifact the store takes:
  group, size, count, alpha, byte limit, text and device rules, file name, `source` URL and `checkedOn` date.
  `packages/kits/src/schema.ts` lists every field.
- **Mockup preset** (`packages/templates/data/mockups/<name>.json`): a template with one scene per size, made of `screen`
  layers with a `device` and a `pose`, and `shape` layers. Slots are named after the kind of screen: `phone.1`, `desktop.2`.
- **Film** (`packages/films/data/<name>.json`): colours, a stage and its light (`look`), plain props, devices with a place, and shots. A shot's
  camera is told by what it looks at and how much of the picture that fills, never by distances, so a film holds for every
  picture format, capture and device. `packages/films/src/schema.ts` lists every field.
- **Template** (`packages/templates/data/<kit>/<name>.json`): theme colours and headline font, and for every artifact of the kit a
  list of scenes made of `screen`, `text`, `logo` and `shape` layers. A scene with `span: 2` is one picture cut
  into two frames. `head.2` and `sub.2` are about the capture in `screen.2`, so keep them on one picture.
  `packages/templates/src/schema.ts` lists every field.

`pnpm test` checks every kit and template file. To judge a template by eye:

```sh
node scripts/contact-sheets.ts                      # every template with the sample products, in out/sheets/
node scripts/contact-sheets.ts play-store/press     # only some
node scripts/contact-sheets.ts --awkward            # long and tiny headlines, plain white and black screens
node scripts/contact-sheets.ts --shape=tall         # the tallest screenshots a store takes; also --shape=short
node scripts/contact-sheets.ts --brand=penmark      # with a sample's logo colours
node scripts/contact-sheets.ts --swap               # phone screens of another product
node scripts/contact-sheets.ts --font=fraunces      # every headline in another font
node scripts/contact-sheets.ts mockups/ --size=420  # the mockup presets, larger
node scripts/contact-sheets.ts link-previews/ --bytes  # also how close files come to the store's size limit
```

Eight styles in `scripts/templates/styles.ts` are laid out for any kit, as a start for a new one. This replaces the kit's
files of the same names:

```sh
node scripts/build-templates.ts product-hunt gumroad
node scripts/tablet-scenes.ts                       # the tablet pictures of every Play template
```

Films are drawn as strips of frames, and with `--make` as the MP4 files the app would write:

```sh
node scripts/films.ts                               # every film in every format, in out/films/
node scripts/films.ts hero --format=tall --every=0.1  # one film, closer in time
node scripts/films.ts hero --make --steady          # also the files, and whether frames repeat exactly
node scripts/films.ts hero --look=dark              # one film in another light
STORELIT_BROWSER=/usr/bin/brave node scripts/films.ts   # with the graphics card, much quicker
STORELIT_BROWSER=/usr/bin/brave node scripts/films.ts hero --traced   # with traced light, about a second a frame
```

Traced light follows real light round the set. It needs a graphics card with WebGPU. The app uses it for exported films,
for stills and for a paused film where the browser offers WebGPU, and draws the quick way otherwise. On Linux Brave
only offers it when started with `--enable-unsafe-webgpu --enable-features=Vulkan,WebGPU --use-angle=vulkan`. The lamps are data in
`packages/render/src/lamps.ts`.

The contact sheets also list text that is hard to read, text that does not fit, and frames that break a store rule.

## Fonts

Headlines can use nine fonts, chosen per template and changeable in the editor under Theme: Inter, Fraunces,
Newsreader, Big Shoulders, Bricolage Grotesque, Space Grotesk, Unbounded, Nunito and JetBrains Mono. All are open
source under the SIL Open Font License 1.1 and bundled, so nothing is downloaded while the app runs. The build puts
their licence texts in `licences.txt`. Sublines and taglines are always Inter. Only Latin letters are covered.

To add one: install its `@fontsource-variable` package in `apps/web`, then add it to
`packages/templates/src/fonts.ts` and `apps/web/src/worker/fonts.ts`.

## Sample products

`fixtures/samples/` holds three invented products, drawn by us, with a logo, screenshots and words:

| Product  | For                                  | Screens              |
| -------- | ------------------------------------ | -------------------- |
| Loam     | Play Store                           | 8 phone              |
| Halfpace | App Store                            | 8 phone and 8 tablet |
| Penmark  | Chrome Web Store and Firefox Add-ons | 8 desktop            |

Drop a folder's PNG files into a new product, or run `node scripts/add-samples.ts` to add all three to the app
with their words filled in. `node scripts/make-samples.ts` draws them again. `fixtures/recordings/` holds a recording of
each in use, made by `node scripts/make-recordings.ts`.

## Develop

```sh
pnpm check                       # lint, types, unit tests, build, browser tests
pnpm exec playwright install chromium   # once, for the browser tests
node scripts/make-fixtures.ts    # redraw the sample files in fixtures/
```

| Folder               | Holds                                                |
| -------------------- | ---------------------------------------------------- |
| `packages/schema`    | Product records, validation, migration               |
| `packages/kits`      | Store rules as data, and the validator               |
| `packages/templates` | Templates as data                                    |
| `packages/films`     | Films as data, and their camera and timing           |
| `packages/core`      | Which file goes where, and which frames are exported |
| `packages/render`    | Canvas 2D renderer, 3D devices and the film stage    |
| `packages/export`    | RGB PNG writer, reading recordings, writing MP4      |
| `apps/server`        | Local server and project folders                     |
| `apps/web`           | Interface and render worker                          |

## Status

`PLAN.md` section 0 has every milestone. There are eleven kits with 8 to 18 templates each, twelve mockup presets, eleven
films, and a command line with a skill for agents.

- Approved by eye: the mockups, traced light, and the styles Press, Cutout, Ledger, Signal, Toybox, Horizon, Arcade and
  Close Up.
- Waiting for approval by eye: the styles Billboard, Blueprint, Gumdrop, Groove and Ticket, the new fonts in Cutout,
  Ledger, Arcade and Field Notes, the seven newer kits, the films, the command line, the work on projects,
  assets and presets, headlines on screenshots, the tablet pictures of Google Play, and SVG logos.

- Not built: stills from recordings, sound and titles in films, WebM where a browser cannot write MP4.
- The Apple and Firefox rules were confirmed through summaries of the official pages, not their exact text.
  What Google Play and Apple say about device frames was read on their pages on 2026-12-23.
- Not tested: Safari, Windows, macOS, and installing as an app. The check on GitHub passes since
  2026-12-23 and takes about 15 minutes, since 3D is slow there without a graphics card.

## Licence

MIT, see `LICENSE`. The bundled fonts, libraries and the weights of the noise remover keep their own licences, which come
with the build in `licences.txt` and stand in `packages/render/weights/LICENSE`.
