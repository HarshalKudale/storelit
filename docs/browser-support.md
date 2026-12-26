# Browser support (M0 spike, 2026-12-22)

Linux x86_64, run headless against a production build of `spikes/`.

| Check                                                                         | Brave 159 (installed)  | Firefox 162.0.1 (installed) | Playwright Chromium 161 | Safari     |
| ----------------------------------------------------------------------------- | ---------------------- | --------------------------- | ----------------------- | ---------- |
| Three.js on OffscreenCanvas in a worker → 2D canvas → RGB PNG (colour type 2) | pass with GL flags     | pass                        | not rerun with GL flags | not tested |
| 60 frames 1920×1080 → H.264 MP4 (mediabunny)                                  | pass, 60 frames decode | pass, 60 frames             | pass                    | not tested |
| 200 MB write + read through OPFS                                              | pass                   | pass                        | pass                    | not tested |

Notes

- Headless Brave/Chromium gave no WebGL context until started with `--use-angle=gl-egl` or SwiftShader
  (`--use-angle=swiftshader --enable-unsafe-swiftshader`). CI needs the SwiftShader flags. It also shows
  that "no WebGL" is a real case, so the 2D fallback planned for M4 is needed.
- Google Chrome itself is not installed here. Brave stands in for it.
- 2026-12-22, films: in Brave with OpenGL (`--use-angle=gl-egl`, NVIDIA) copying a WebGL canvas with `drawImage` could happen
  before the drawing was done, and whole parts were missing. Vulkan and software drawing were fine. The renderers now
  read the pixels instead. Lit films (look `glow`) may differ by 1 of 255 in about 0.1 % of values once a card has drawn a few frames, most likely because its driver swaps in an optimised shader. Films were exported in Brave 159, Firefox 162 and Playwright Chromium; not yet in Safari.
- 2026-12-22, traced light: works in Brave 159 with `--enable-unsafe-webgpu --enable-features=Vulkan,WebGPU --use-angle=vulkan`, not
  without them, and in Playwright's headless shell 161 with no display at all. Not tested in Firefox or Safari.
- Safari is unavailable on Linux.

Run again: `cd spikes && npx vite build --base=/ && node run.mjs <out-dir> <browser> <firefox|chromium>`

## The web version

Checked on 2026-12-26 on Linux with the built files under `/storelit/` on a server that only sends files, by
`pnpm test:web`:

| Check                                                                         | Playwright Chromium 161 | Firefox 162 (Playwright) | Safari     |
| ----------------------------------------------------------------------------- | ----------------------- | ------------------------ | ---------- |
| Create, add captures and a logo, edit, reload, export a ZIP                   | pass                    | pass                     | not tested |
| Every file in the ZIP is the one that the desktop app writes in this browser  | pass                    | pass                     | not tested |
| Two tabs on one project: the second to save is told, nothing is lost silently | pass                    | pass                     | not tested |
| No room left: it says so, keeps what was there and goes on with what fits     | pass                    | pass                     | not tested |
| No request to another address, also from the worker                           | pass                    | pass                     | not tested |

Its limits

- It makes store and launch kits. Mockups, films, the command line and agents need the app.
- Projects, their files, exports and your own templates are in the storage (IndexedDB) of one browser on one computer, for one address.
  Another browser, another profile or another address does not see them, and there is no backup: the exported ZIP is what you keep.
- Clearing the data of the site deletes them, and so does closing a private window. A browser may also delete the data of sites on its
  own when the disk is almost full, and Safari does so after seven days of using Safari without touching the site.
- Exports are kept too, so that they can be downloaded again, and take up room until the project is deleted.
- A single file can be 500 MB at most.
- It is made for a computer. In a window as narrow as a phone everything is there, but the editor is cramped. Not tried on a phone.

Notes

- The policy against requests to other addresses is in a `<meta>` tag, since GitHub Pages sends no headers of ours. In both browsers it
  covers the page but not its worker, which takes its policy only from the headers of its own file. The worker asks for nothing but the
  device models beside it, and the tests watch the requests of both.
- Firefox refuses OPFS in a private window and allows IndexedDB, one reason why the files are there.
- When Chromium has refused something for want of room it goes on counting it, and then refuses even the smallest change until something is
  deleted. `storage/disk.ts` therefore deletes nothing at all, which is enough.
