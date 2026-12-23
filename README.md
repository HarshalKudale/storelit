# Storelit

Ask your coding agent for store images, device mockups, studio pictures and 3D product films. It takes the screenshots from your app, and
Storelit turns them into files you can upload.

## Install

```sh
npx skills add https://github.com/storelit/storelit --skill storelit -g
```

That is the only command. It gives your agent (Claude Code, Codex, Cursor and others) the `/storelit` skill. The first time you
use it, the agent installs the Storelit app on your computer by itself; it may ask you to allow that.

You need Node 22 or newer and Chrome, Chromium, Brave or Edge. Tested on Linux; not yet on macOS or Windows.

## Use

Open your agent in your app's folder and say what you want:

```
/storelit create Play Store mockups for our app
```

![Four Google Play pictures of a tide app: its screens on 3D phones, with headlines, in the app's own colours](docs/images/play-store.webp)

```
/storelit get me 3D cinematics for our app
```

![A film: the camera glides round a phone that shows the same app in use, in a dark teal studio](docs/images/cinematics.webp)

Both were made that way, for a small test app of ours. The film is an MP4 in 1920×1080 or 4K; this is a small copy.

**The first request** reads your app's name, colours and font from its code, takes screenshots of the running app, and makes a
project in Storelit with them and your logo. The agent picks a template, or writes one that suits your app, writes the headlines,
looks at the result and exports it.

**Every later request** uses the same project. The agent adds only what is missing, such as a screen recording for a film,
and keeps what you changed by hand.

Files land in `~/Storelit/<your app>/exports/`.

## What it makes

| For        | You get                                                                                                                                                          |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stores     | The images that Google Play, the App Store, the Mac App Store, Chrome, Firefox, Edge, Microsoft and Snap ask for, in their sizes and checked against their rules |
| Launches   | Product Hunt and Gumroad galleries, link previews and social images                                                                                              |
| Mockups    | Your screens on 3D phones, tablets, laptops and monitors                                                                                                         |
| Studio     | Pictures that look photographed: a device on stone, wood or marble, in real light, up to 3840×2160                                                               |
| Cinematics | 3D films of your app as MP4, wide, square and tall                                                                                                               |

**A browser extension on the Chrome Web Store**, in its own colours:

![Four Chrome Web Store screenshots of a highlighting extension, on laptops, a window and a monitor](docs/images/chrome-web-store.webp)

**Mockups** for a website, a post or a press kit:

![Three mockups: phones lying on a striped ground, a phone before a sunlit wall, and a laptop](docs/images/mockups.webp)

**Studio pictures** for the top of a page or an advert:

![Four studio pictures: a laptop on a concrete block, a phone in the shade of leaves, a laptop close up in the dark, and three phones among terracotta blocks](docs/images/studio.webp)

The devices are 3D models by artists on Sketchfab, without logos; only the Android tablet and the browser window are drawn by us.
A device keeps its real shape whatever is on its screen. Apple's marketing guidelines ask for Apple's own device pictures and
object to 3D models, so the app says so wherever one is used. Store and launch kits can also be made without devices.

## Change things yourself

Type `storelit` and your projects open in the browser. Words, colours, devices and positions can all be changed there, and your
agent sees the changes. See [the editor](docs/editor.md).

![The editor: templates on the left, the whole Google Play kit on the canvas, colours and layers on the right](docs/images/editor.webp)

Storelit runs only on your computer: no account, no upload, no analytics. The `skills` installer is a separate tool that counts
installs anonymously; `DISABLE_TELEMETRY=1` in front of the command turns that off.

## The command line

It is what your agent uses, and it works for you too:

```sh
storelit create "Loam" --type android --tagline "Know your soil"
storelit add Loam ./captures                         # reads what each file is
storelit preview Loam product-hunt --all             # one picture with every template
storelit set Loam '{"kits":{"product-hunt":{"template":"orbit","words":{"head.1":"Know your soil"}}}}'
storelit export Loam product-hunt mockups
storelit export Loam studio --template leaf-shade     # a picture in real light, in three sizes
storelit export Loam cinematics --film turntable --format wide
```

`storelit help` lists everything. `--json` gives results for programs, and the exit code is 1 when something asked for
was not made. In this repository, run `node apps/server/dist/main.js <command>` after `pnpm build`.

For agents without a terminal the same commands are tools: `storelit mcp` is an MCP server, see [docs/mcp.md](docs/mcp.md).

It draws with an installed Chrome, Chromium, Brave or Edge, hidden, on a throwaway profile that can reach only this
computer. `STORELIT_BROWSER` names another one, and `storelit doctor` says what it can do. Tested on Linux with Brave and
Chromium, also without a display; not yet on macOS or Windows.

## Develop

```sh
pnpm install
pnpm start        # build, start and open the app
pnpm serve        # start without rebuilding
pnpm pack:app     # writes out/storelit-<version>.tgz, the file that the skill installs
```

A release is that file on GitHub, under the tag `v<version>`. The version is in `package.json` and in `skills/storelit/SKILL.md`; a
test keeps them equal. Publish the release first and push to `main` after it: `npx skills` reads `main`, and the skill
there asks for the release it names. How to add kits, templates, scenes, films and fonts: [docs/extending.md](docs/extending.md).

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
| `packages/films`     | Films and studio scenes as data, camera and timing   |
| `packages/core`      | Which file goes where, and which frames are exported |
| `packages/render`    | Canvas 2D renderer, 3D devices and the film stage    |
| `packages/export`    | RGB PNG writer, reading recordings, writing MP4      |
| `apps/server`        | Local server and project folders                     |
| `apps/web`           | Interface and render worker                          |

## Status

`PLAN.md` section 0 has every milestone. There are eleven kits with 8 to 18 templates each, twelve mockup presets, ten
studio scenes, eleven films, and a command line with a skill and an MCP server for agents.

- Approved by eye: the mockups, traced light, and the styles Press, Cutout, Ledger, Signal, Toybox, Horizon, Arcade and
  Close Up.
- Waiting for approval by eye: the styles Billboard, Blueprint, Gumdrop, Groove and Ticket, the new fonts in Cutout,
  Ledger, Arcade and Field Notes, the seven newer kits, the films, the command line, the MCP server, the work on projects,
  assets and presets, headlines on screenshots, the tablet pictures of Google Play, and SVG logos.

- Not built: stills from recordings, sound and titles in films, WebM where a browser cannot write MP4.
- The Apple and Firefox rules were confirmed through summaries of the official pages, not their exact text.
  What Google Play and Apple say about device frames was read on their pages on 2026-12-23.
- Not tested: Safari, Windows, macOS, and installing as an app. The check on GitHub passes since
  2026-12-23 and takes about 15 minutes, since 3D is slow there without a graphics card.

## Licence

MIT, see `LICENSE`. The bundled fonts, libraries, 3D models and the weights of the noise remover keep their own licences, which
come with the build in `licences.txt` and stand in `packages/render/weights/LICENSE`.

The device models are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Their authors and originals are named in
[CREDITS.md](packages/render/models/CREDITS.md). The licence asks for that credit wherever a model is shared, which may include
pictures and films that show one. If you publish some, name the authors where you can, for example in the description.
