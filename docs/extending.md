# Kits, templates, scenes, films and fonts

All but the fonts are JSON files. No code changes are needed; rebuild and they appear.

- **Kit** (`packages/kits/data/<kit>.json`): the product types it serves (ids of the files in
  `packages/kits/data/types/`, or `any` for a launch site) and each artifact the store takes:
  group, size, count, alpha, byte limit, text and device rules, file name, `source` URL and `checkedOn` date.
  `packages/kits/src/schema.ts` lists every field.
- **Simple mockup** (`packages/templates/data/mockups/<name>.json`): a template with one scene per size, made of `screen`
  layers with a `device` and a `pose`, and `shape` layers. Slots are named after the kind of screen: `phone.1`, `desktop.2`.
- **Film** (`packages/films/data/<name>.json`): colours, a stage and its light (`look`), plain props, devices with a place, and shots. A shot's
  camera is told by what it looks at and how much of the picture that fills, never by distances, so a film holds for every
  picture format, capture and device. `packages/films/src/schema.ts` lists every field.
- **Realistic mockup** (`packages/films/studio/<name>.json`): a film of one shot that stands still, marked `"kit": "studio"`, with
  real materials, focus and looks that films do not have. How to build one: `skills/storelit/mockups.md`.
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

Realistic mockups are drawn with traced light, which needs the graphics card:

```sh
STORELIT_BROWSER=/usr/bin/brave node scripts/studio.ts              # every scene, in out/studio/
STORELIT_BROWSER=/usr/bin/brave node scripts/studio.ts plinth --format=wide,tall --captures=bright   # also dark, ios
STORELIT_BROWSER=/usr/bin/brave node scripts/studio.ts --file=mine.json --width=3840 --samples=128   # as it is exported
```

Their materials are computed in `packages/render/src/surfaces.ts` from fixed seeds: no picture files. `kept.test.ts` there
holds what films and mockups consist of, so that work on scenes never changes them. If you change a film or a device on
purpose, run `pnpm vitest run packages/render/src/kept.test.ts -u`. Traced pictures of one scene differ very slightly from run to
run, in noise that cannot be seen, so they cannot be compared byte by byte.

Traced light follows real light round the set. It needs a graphics card with WebGPU. The app uses it for exported films,
for stills and for a paused film where the browser offers WebGPU, and draws the quick way otherwise. On Linux Brave
only offers it when started with `--enable-unsafe-webgpu --enable-features=Vulkan,WebGPU --use-angle=vulkan`. The lamps are data in
`packages/render/src/lamps.ts`.

The contact sheets also list text that is hard to read, text that does not fit, and frames that break a store rule.

## Device models

The devices in `packages/render/models/` are made from downloaded files by `scripts/models/prepare.py`, which needs
[Blender](https://www.blender.org/) and runs only when a device is added or changed:

    blender -b --factory-startup --disable-autoexec --python scripts/models/prepare.py -- <folder> [device ...]

The folder holds one `<uid>/model.glb` for each entry of `scripts/models/recipes.py`, which says what every part becomes. The script
leaves out logos, pictures and screen art, gives the device its real size, and writes the model, its measures
(`packages/render/src/shapes.ts`) and `CREDITS.md`. Then give the device its screen in `packages/schema/src/devices.ts` and its colours in
`packages/render/src/devices.ts`. The downloaded files stay out of the repository.

Take only files under CC BY 4.0 or CC0 that their uploader made. An upload of a maker's own file is not theirs to license, whatever
its page says: scrambled part names and words like "converted from usdz" give it away.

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
