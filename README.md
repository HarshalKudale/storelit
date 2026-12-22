# assetkit (working name)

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

Each product is a folder, by default `~/Assetkit/<name>`:

```
project.json        names, choices, words, position changes
assets/             your original files
exports/<kit>/      the finished store images
```

## Give it to someone

```sh
pnpm pack:app     # writes out/assetkit-<version>.tgz, one file of about 1.3 MB
```

They need Node 22 or newer and nothing else. `npm install -g ./assetkit-<version>.tgz` adds the command `assetkit`, which
starts the app and opens it. It is not on npm: the name and licence come first, and the package is marked private so it
cannot be published by accident.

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
made solid the same way. Templates start with plain devices; Apple-style ones are in the menu, and Apple's marketing
guidelines object to 3D imitations of its products, so check them before publishing one. A logo can become a tile too.
The App Store kit has no devices, because Apple does not allow pictures of them there.

Background shapes move only once selected, so dragging a background moves the canvas. "Save as new template" keeps the
layout, colours and font for every product, in `~/Assetkit/_templates/<kit>/`. Words and screenshots stay with the
product.

`ASSETKIT_HOME` changes where new projects go, and `ASSETKIT_PORT` changes the port. "Remove from list" never
deletes a folder. A backup from the first version can be brought in with "Import old backup".

## Add a kit or a template

Both are JSON files. No code changes are needed; rebuild and they appear.

- **Kit** (`packages/kits/data/<kit>.json`): the product types it serves (ids of the files in
  `packages/kits/data/types/`, or `any` for a launch site) and each artifact the store takes:
  group, size, count, alpha, byte limit, text and device rules, file name, `source` URL and `checkedOn` date.
  `packages/kits/src/schema.ts` lists every field.
- **Template** (`packages/templates/data/<kit>/<name>.json`): theme colours and headline font, and for every artifact of the kit a
  list of scenes made of `screen`, `text`, `logo` and `shape` layers. A scene with `span: 2` is one picture cut
  into two frames. `packages/templates/src/schema.ts` lists every field.

`pnpm test` checks every kit and template file. To judge a template by eye:

```sh
node scripts/contact-sheets.ts                      # every template with the sample products, in out/sheets/
node scripts/contact-sheets.ts play-store/press     # only some
node scripts/contact-sheets.ts --awkward            # long and tiny headlines, plain white and black screens
node scripts/contact-sheets.ts --shape=tall         # the tallest screenshots a store takes; also --shape=short
node scripts/contact-sheets.ts --brand=penmark      # with a sample's logo colours
node scripts/contact-sheets.ts --swap               # phone screens of another product
node scripts/contact-sheets.ts --font=fraunces      # every headline in another font
```

It also lists text that is hard to read, text that does not fit, and frames that break a store rule.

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
with their words filled in. `node scripts/make-samples.ts` draws them again.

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
| `packages/core`      | Which file goes where, and which frames are exported |
| `packages/render`    | Canvas 2D renderer                                   |
| `packages/export`    | RGB PNG writer                                       |
| `apps/server`        | Local server and project folders                     |
| `apps/web`           | Interface and render worker                          |

## Status

`PLAN.md` section 0, milestone B3 for the four kits there are: Play Store (15 templates), App Store, Chrome Web
Store and Firefox Add-ons (14 each). Thirteen styles run through all four kits. Press, Cutout, Ledger, Signal, Toybox,
Horizon, Arcade and Close Up are approved. Billboard, Blueprint, Gumdrop, Groove and Ticket, and the new fonts in
Cutout, Ledger, Arcade and Field Notes, wait for approval by eye. The other kits (B2) come next.

- Not built: stills from recordings, SVG logos.
- The Apple and Firefox rules were confirmed through summaries of the official pages, not their exact text.
  Apple's marketing guidelines page was not read again, although the specs carry that date.
- Not tested: Safari, Windows, macOS, and installing as an app. CI has not run.
- Name and licence are not decided.
