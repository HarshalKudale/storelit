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
