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

`ASSETKIT_HOME` changes where new projects go, and `ASSETKIT_PORT` changes the port. "Remove from list" never
deletes a folder. A backup from the first version can be brought in with "Import old backup".

## Add a kit or a template

Both are JSON files. No code changes are needed; rebuild and they appear.

- **Kit** (`packages/kits/data/<kit>.json`): the product types it serves (ids of the files in
  `packages/kits/data/types/`, or `any` for a launch site) and each artifact the store takes:
  group, size, count, alpha, byte limit, text and device rules, file name, `source` URL and `checkedOn` date.
  `packages/kits/src/schema.ts` lists every field.
- **Template** (`packages/templates/data/<kit>/<name>.json`): theme colours, and for every artifact of the kit a
  list of scenes made of `screen`, `text`, `logo` and `shape` layers. A scene with `span: 2` is one picture cut
  into two frames. `packages/templates/src/schema.ts` lists every field.

`pnpm test` checks every kit and template file.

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

`PLAN.md` section 0, milestone B1: base app and infrastructure. Four kits (Play Store, App Store, Chrome Web
Store, Firefox Add-ons) and a few templates to prove it. More kits and templates come next.

- Not built: dragging on the canvas (position is set with sliders), 3D, stills from recordings, SVG logos,
  a serif font for Field Notes.
- The Apple and Firefox rules were confirmed through summaries of the official pages, not their exact text.
  Apple's marketing guidelines page was not read again, although the specs carry that date.
- Not tested: Safari, Windows, macOS, and installing as an app. CI has not run.
- Name and licence are not decided.
