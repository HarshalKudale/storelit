# Storelit

Ask your coding agent for store images, device mockups and 3D product films. It takes the screenshots from your app, and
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
project in Storelit with them and your logo. The agent then designs templates for your app alone, from its colours, shapes, icons and
cards, or takes one of ours if you prefer. It writes the headlines, looks at the result and exports it.

**Every later request** uses the same project. The agent adds only what is missing, such as a screen recording for a film,
and keeps what you changed by hand.

Files land in `~/Storelit/<your app>/exports/`.

## Without installing

[The web version](https://storelit.github.io/storelit/) makes the store and launch kits in your browser: add screenshots and a
logo, pick a template, change what you like, and download a ZIP. Mockups, films, the command line and agents need the app.

Your projects stay in that browser, on that computer, and nothing is uploaded. Clearing the data of the site deletes them, and so
does closing a private window. The app keeps them as ordinary files instead. More in [browser support](docs/browser-support.md#the-web-version).

## What it makes

| For        | You get                                                                                                                                                          |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stores     | The images that Google Play, the App Store, the Mac App Store, Chrome, Firefox, Edge, Microsoft and Snap ask for, in their sizes and checked against their rules |
| Launches   | Product Hunt and Gumroad galleries, link previews and social images                                                                                              |
| Mockups    | Your screens on phones, folding phones, tablets, laptops and monitors: flat and colourful, or as if photographed on stone, wood or marble, up to 3840×2160       |
| Cinematics | Promo films with your words and logo, and 3D films without words, as MP4 in three shapes                                                                         |

**A browser extension on the Chrome Web Store**, in its own colours:

![Four Chrome Web Store screenshots of a highlighting extension, on laptops, a window and a monitor](docs/images/chrome-web-store.webp)

**Mockups** for a website, a post or a press kit:

![Three mockups: phones lying on a striped ground, a phone before a sunlit wall, and a laptop](docs/images/mockups.webp)

**Realistic mockups**, in real light, for the top of a page or an advert:

![Four realistic mockups: a laptop on a concrete block, a phone in the shade of leaves, a laptop close up in the dark, and three phones among terracotta blocks](docs/images/studio.webp)

The devices are our own drawings of phones, tablets and computers that were on sale in December 2026, without logos, so no picture
or film needs a credit. A device keeps its real shape whatever is on its screen. The two folding phones, drawn after the iPhone Duo and
the Galaxy Z Fold8, open and close as far as you like, with a screenshot of its own on each screen, and have mockups and films made for them. Apple's marketing guidelines ask for Apple's own device pictures and
object to 3D models, so the app says so wherever one is used. Store and launch kits can also be made without devices.

## Change things yourself

Type `storelit` and your projects open in the browser. Words, colours, devices and positions can all be changed there, and your
agent sees the changes. See [the editor](docs/editor.md).

![The editor: the areas of a project and the templates on the left, the whole Google Play kit on the canvas, colours and layers on the right, and the app's screenshots along the bottom](docs/images/editor.webp)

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
storelit export Loam mockups/iphone-pro/leaf-shade    # a mockup in real light, in three sizes
storelit export Loam cinematics/samsung-fold/unfold --format wide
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
pnpm start:web    # build the web version and serve it at http://127.0.0.1:4180/storelit/
```

A release is that file on GitHub, under the tag `v<version>`. The version is in `package.json` and in `skills/storelit/SKILL.md`; a
test keeps them equal. Publish the release first and push to `main` after it: `npx skills` reads `main`, and the skill
there asks for the release it names. How to add kits, designs, templates, films and fonts: [docs/extending.md](docs/extending.md).

The web version is the same code: `vite build --mode web` takes `x.web.ts` where there is one beside `x.ts`. A push does not publish
it. `gh workflow run pages.yml` does, from `main`, or with `-f from=v<version>` from a release. Projects belong to the address, so
another address starts with none.

```sh
pnpm check                       # lint, types, unit tests, build, browser tests
pnpm exec playwright install chromium firefox   # once, for the browser tests
pnpm test:web                    # only the browser tests of the web version
node scripts/make-fixtures.ts    # redraw the sample files in fixtures/
```

GitHub checks only lint, types, unit tests and the build. The browser tests draw 3D and films, which is slow without a
graphics card, so run `pnpm check` on your own computer before a merge.

| Folder               | Holds                                                |
| -------------------- | ---------------------------------------------------- |
| `packages/schema`    | Product records, validation, migration               |
| `packages/kits`      | Store rules as data, and the validator               |
| `packages/templates` | Templates as data                                    |
| `packages/films`     | Films and realistic mockups as data, camera, timing  |
| `packages/core`      | Which file goes where, and which frames are exported |
| `packages/render`    | Canvas 2D renderer, 3D devices and the film stage    |
| `packages/export`    | RGB PNG writer, reading recordings, writing MP4      |
| `apps/server`        | Local server and project folders                     |
| `apps/web`           | Interface and render worker                          |

## Status

`PLAN.md` section 0 has every milestone. There are eleven kits with 19 to 29 templates each, 30 mockups, 14 of
them realistic, six promo films, 17 films without words, and a command line with a skill and an MCP server for agents.

- Approved by eye: the mockups, traced light, and the styles Press, Cutout, Ledger, Signal, Toybox, Horizon, Arcade and
  Close Up.
- Waiting for approval by eye: the eleven designs with photographed sets, the styles Billboard, Blueprint, Gumdrop, Groove and Ticket, the new fonts in Cutout,
  Ledger, Arcade and Field Notes, the seven newer kits, the films and promo films, the command line, the MCP server, the work on projects,
  assets and presets, headlines on screenshots, the tablet pictures of Google Play, and SVG logos.

- Not built: stills from recordings, sound in films, WebM where a browser cannot write MP4.
- The Apple and Firefox rules were confirmed through summaries of the official pages, not their exact text.
  What Google Play and Apple say about device frames was read on their pages on 2026-12-23.
- Not tested: Safari (also not for the web version), Windows, macOS, and installing as an app.

## Licence

MIT, see `LICENSE`. That includes the 3D models of the devices, which we drew ourselves. The bundled fonts, libraries and the weights
of the noise remover keep their own licences, which come with the build in `licences.txt` and stand in
`packages/render/weights/LICENSE`.

The devices show products of their makers, who have nothing to do with Storelit. Apple, iPhone, iPad, MacBook and iMac are trademarks
of Apple Inc., Pixel of Google LLC, Samsung and Galaxy of Samsung Electronics, Dell and XPS of Dell Inc., and Razer and Blade of Razer Inc.
