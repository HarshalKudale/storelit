# Plan: local, open-source store asset generator

Name: **Storelit** (Harshal, 2026-12-23; it was called assetkit before). The command and the npm package are `storelit`, projects are kept in `~/Storelit`.
Written 22 December 2026. For: Harshal, and the Claude Code session that will implement it.

## 0. Direction change (2026-12-22)

This section replaces anything below that disagrees with it (sections 2, 5, 6 and 10 above all).

- **A local desktop app whose UI opens in a browser or installed PWA.** A small Node program bound to 127.0.0.1 serves the UI and owns the files. No Electron, no Tauri, no hosted service, no requests to other machines. The one exception is the web version below: static files on GitHub Pages, without a server of ours.
- **Projects are folders** (default `~/Storelit/<name>`): `project.json`, `assets/` (originals), `exports/<kit>/`. Nothing important is kept in browser storage, except in the web version, which has nothing else.
- **Web version (Harshal, 2026-12-25):** a static build of the same app on GitHub Pages, for kits only: no mockups, cinematics, command line or agents. Projects stay in the browser's storage, and the user is told that clearing site data deletes them. Exports are downloaded as a ZIP. No files are uploaded, and there are no accounts or analytics. The desktop app stays the main version. Built as W1.
- **Flow:** product (name, line, what kind of app) → drop assets (type and orientation detected, no dropdowns; separate Android and iOS drop areas only when the product ships both) → kits for that product → editor.
- **Kit:** data file for one store or launch platform listing every artifact it asks for, with exact specs, source and date checked.
- **Template:** data file belonging to one kit. A theme plus a distinct layout for every screenshot slot and artifact. A scene may span several frames (split view).
- **Editor (Harshal, 2026-12-24, with R):** sidebar, path, canvas, and a panel for what is selected. The tray of assets stays in store kits. In mockups and cinematics the selected device shows its own captures. _Before R:_ neutral, image-editor style. Section rail, child panel (templates), canvas with the whole kit, right panel with theme, layers and properties, and the assets in a tray along the bottom. The rail holds only what can be made (kits, mockups, cinematics; the last two are the project's own pages since P3); the assets are what it is made from, so they are in sight in every place (Harshal, 2026-12-24; before that they were a section of the rail).
- **Direct editing (2026-12-22, asked for by Harshal):** the canvas pans and zooms, and the layers a template provides are moved, resized, turned, recoloured and reordered on the slide. No layers can be added. The right panel holds only whole-kit settings and layers. A changed layout can be saved as the user's own template in `~/Storelit/_templates/<kit>/`; it holds layout and theme, never words or files. This replaces "The user changes content, not design" in section 1.
- **Screenshots stay in one piece:** they may run off a slide's edge, but are never cropped, sliced or shown as separate halves on one slide. One exception (Harshal, 2026-12-25; built with S3): up to 5% of a screenshot may be trimmed so that it fills a device's screen, at most 2.5% from each of two opposite edges.
- **3D devices (2026-12-22, asked for by Harshal; M4 of section 10, done before B2):** devices are frames inside kit templates. A template sets the device and its angle (`device` and `pose` on a screenshot layer; the logo can be a solid tile), and the user can swap and turn them on the canvas. Flat and angled are poses of one model, so there are no prerendered frames. Without WebGL the flat drawing is used and the user is told.
- **Device list (chosen by Harshal):** three Android phones, three iPhones, an Android tablet, an iPad, two MacBooks, two other laptops, an iMac, a monitor, and a browser window. Which of them a template starts with is settled by the next point.
- **Real models, fixed shapes (Harshal, 2026-12-23: "Let's use a set of models and constrains to use proper stuff instead of dynamics. We can use actual iphone and android models without LOGO … download some from internet with proper CC licenses"; drawn by ourselves since 2026-12-24):** see milestone M1. A device has one shape, its own (a folding phone opens and closes at its hinge, since P1). A capture never changes it: one that does not fit is shown whole with bars, and that is said. Only the browser window still takes the shape of its page.
- **Devices belong to kits (Harshal, 2026-12-22; replaces every older line here about devices on the App Store or the Mac App Store, and "never a default"):** each kit lists the devices that look right in it, best first (`devices` in `packages/kits/data`, read by `packages/core/src/devices.ts`). App Store: iPhone and iPad styles, upright and facing front. Mac App Store: Macs. Play: Android phones. Microsoft, Snap, Chrome, Edge, Firefox: laptops, monitors, windows. Launch kits, mockups and films follow the platform of the capture. Apple's ban on 3D, drawn and tilted devices is in its marketing guidelines, which do not say whether they cover App Store Connect uploads; App Review 2.3.3 does not mention frames, and 2.3.10 bars images of other mobile platforms. So a note is shown, and the "No device" template stays.
- **Devices can be switched off (Harshal, 2026-12-23):** every kit has a switch, "Device frames", in its settings. Off, the same template shows only the screenshots, each exactly where it is on its device: same place, size and angle, without the body around it. So one template makes both packs. It is kept per kit (`devices` in its record), is on until switched off, and never touches mockups or cinematics. What the stores say, read again on their own pages on 2026-12-23: Play lists device imagery among things to avoid in screenshots and the feature graphic, as a recommendation that can cost promotion and not as a requirement; only Wear OS screenshots must not have frames. Apple has no sentence about frames in its review rules or screenshot specifications: 2.3.3 wants the app in use, and its help page says not to show only the hardware. Its marketing guidelines do not permit drawn or 3D Apple products in marketing materials, and do not say whether screenshots in App Store Connect are meant. Microsoft bars device imagery only in the super hero art. The kit's file holds this as `deviceNote`, shown beside the switch.
- **Store rules stay:** no device on Play's feature graphic, where only the logo tile may be solid. The Play kit offers no Apple devices, the App Store kits no Android ones.
- **What the product is (Harshal, 2026-12-22):** everything is already set up. The user brings assets, picks a preset and exports. Moving things, turning devices and changing templates are optional. So every default (2D templates, 3D devices in templates, 3D mockups, 3D cinematics) must be production quality as it comes.
- **Endgame (Harshal, 2026-12-22):** a tool for agents, as Remotion and similar tools are for video. It becomes an npm package under the MIT licence with a skill: one command (now H1), and the agent sets up a project, brings in captures and recordings, picks or writes templates, mockups and cinematics, and renders media the user can upload. Devices, presets, store rules and rendering are ours, so the agent decides what goes where and never fights a 3D pipeline. The interface then mostly shows previews of what the agent will export; people can still make things by hand. Order: the visible parts first (D1, D2, kits), then the CLI or MCP server and the skill.
- **Everything is data (Harshal, 2026-12-22):** kit templates, mockup presets and films alike, and what a project changes in them. There are two ways to change that data, the interface for people and the command line with its skill for agents, and one pipeline that previews and exports it for both. So everything is validated JSON; no default or rule lives only in the interface; anything the interface can export, a script can render without it. Still to move out of `apps/web` for this: the steps of a kit export (`exportKit.ts`) and of a film export (`exportFilm.ts`), and reading what a dropped file is (`ingest.ts`). That is part of A1.
- **Goal:** 10 kits, at least 5 templates each. Infrastructure first, content after review.

- **Mockups work like a kit (2026-12-22):** they are planned, edited, saved and drawn by the same code as store pictures, in three sizes of our own: 2400×1350, 2000×2000 and 1600×2000. They are not a store kit: `packages/kits/src/mockups.ts` holds no store rules and they never appear in the list of kits. Each device is filled with captures that are for it (P3). They need no kit, and the files go to `exports/mockups/` and never into a kit. Presets are written with Android or plain devices; a capture from iOS gets an iPhone or iPad style in their place.

### Milestones from here

- **B1 Base:** local server, schema v2 with migration, kit and template formats, renderer, editor, export to the project folder. Four kits and a few templates as proof. **Stop and show Harshal.**
- **B2 Kits (built 2026-12-22, waiting for Harshal's eye):** seven more kits, eleven in all: Edge Add-ons, Mac App Store, Microsoft Store, Snap Store, Product Hunt, Gumroad, and Links and social (GitHub preview, website link preview, LinkedIn post and page cover). Every size is from an official page, named in the kit's file.
  - Product types `web` and `desktop` were added. Product Hunt, Gumroad and Links and social are for every product. Their templates are drawn for wide captures; a phone's or tablet's capture gets a phone or tablet in the same place.
  - Looked at and left out: Opera (its largest screenshot is 800×600), JetBrains (its logo must be SVG), Flathub (it forbids any added design), VS Code (only an icon), Steam (it asks for game artwork), X (its official pages could not be read). Possible later: Shopify, Slack, WordPress plugins, Raycast, Figma, itch.io, and tablet screenshots for Play.
  - Microsoft allows no added logos or marketing on screenshots, so those have no words. The Mac kit shows Macs (see "Devices belong to kits").
- **B3 Templates:** at least five per kit, each approved by eye. The new kits have eight each, from `scripts/build-templates.ts`: a style (colours, type, shapes, how devices stand) is described once in `scripts/templates/styles.ts` and laid out for every size. The files it writes are ordinary templates, but running it again replaces them.
- **C1 What other tools charge for (Harshal, 2026-12-22):** look at existing tools and build what they lock, our own way. Findings and the list are in `docs/existing-tools.md`. Done: films in 4K and at 60 frames a second, and new versions of captures that take the old one's place by file name.
- **D1 3D mockups (done, all twelve presets approved by Harshal 2026-12-22):** a third section in the left rail beside Templates and Assets. The user puts their screenshots on the screens of the devices, chooses models, angles and poses from presets, and exports still pictures. Reuses the devices of `packages/render/src/solid.ts` and the angle presets. **Stop and show Harshal.**
- **D2 3D cinematics (built 2026-12-22, waiting for Harshal's eye):** the same models and assets with preset camera moves, exported as video. **Stop and show Harshal.**
  - A film is JSON: devices standing in one shared 3D scene, and shots whose camera is described by what it looks at and how much of the frame that fills, never by raw distances, so it survives another picture format, capture or device.
  - **Studio look (Harshal, 2026-12-22):** flat light and plain backdrops are not good enough on their own. Films, and stills of 3D scenes, also need cinematic settings: dark scenes, devices that turn all the way round, real shading and reflections. three.js can do this, so no other engine: area lights, reflections of soft lights on metal and glass, glossy floors, light from the screens, rim light. A look is data in the film like everything else, and the user can choose another. Captures keep their own colours in every look. Turning all the way round needs backs for the devices, drawn by us, without logos.
    - Built: four looks, `soft` (bright studio), `dark`, `glow` (lit by the screens) and `flat` (the first version), in `packages/render/src/looks.ts`. A film names one in `stage.look`; the project can choose another. Darkness comes from the light and not from the theme, so any film works in any look and the colours can still be changed.
    - Phones and tablets have backs with cameras; laptops have a plain lid. Monitors and browser windows are only shown from the front.
    - A lit still is one moment of a film, saved as a PNG at twice the film's size. The twelve approved mockup presets are not lit this way: they draw each device alone. Moving them to this stage would change approved pictures, so that is Harshal's choice.
  - **Traced light (Harshal, 2026-12-22):** the studio look still reads as flat, and three.js is not a fixed choice. Tried outside the repo the same day: the same scenes, camera and lamps in `three-gpu-pathtracer` 0.0.31 (MIT, WebGPU, on three.js) and in Blender 5.3 Cycles. The two look nearly the same, and both have what is missing now: bounced light, soft contact shadows, light that falls off, focus blur. So the engine is not the limit; light that is traced, and a set lit with contrast, are.
    - Built and merged (approved 2026-12-22). `sets.ts` builds and poses a film's set; `stage.ts` draws it the quick way for playing, `trace.ts` follows light through it for exports, stills and a paused player. Same films, same devices. Lamps are data in `lamps.ts`, one set for each look, placed by where devices rest. Blender is not used, since everyone would have to install it.
    - Each frame has 32 samples a pixel (more since Q1) and is then cleaned by `oidn-webgpu` (MIT; its weights are Apache-2.0, in `packages/render/weights/`, same hash as the official ones). Screens skip the cleaning and take no reflections, so captures keep their exact colours and small text stays sharp.
    - Measured on an RTX 4080 SUPER, 1920×1080: 1.1 s a frame. The 7 s Turntable film took 3 to 4 minutes (192 and 234 s). In two scenes the cleaned 32 samples differed from 1024 by less than 0.5 of 255 on average. No more flicker than the quick drawing. In one film, frames repeated value for value, drawn in order, twice and backwards.
    - **Faster (Harshal, 2026-12-24: "keep what we have and optimize"):** other engines were compared first, and none is small, finished and proven on NVIDIA, AMD, Intel and Apple. What changed, with the same 32 samples:
      - The tracer has two ways to work. One takes all paths one step further at a time, the other (`megakernel`) follows each path to its end in one go. The first takes the same time in any set, the second is faster where most light is soon lost. So the look decides (`DIM` in `trace.ts`): dark, glow and black get the second. Using the second everywhere was tried and made large bright mockups a third slower.
      - The card itself turns light into colours, so finished pixels come back in place of three pictures in full precision. `tests/e2e/develop.spec.ts` checks it without a graphics card, all 256 greys of a screen included.
      - Measured on an RTX 4080 SUPER, nine frames spread over each film at 1920×1080: 0.88 s a frame in place of 1.16 on average over the eleven films. The dark ones and Desk take 22 to 37 % less time, Family, Steps and Glide 8 to 11 %. A realistic mockup of 2880×2880 from the command line: Night edge 10.9 s in place of 17.2, Leaf shade the same as before (22 to 23 s).
      - On the same computer's small AMD Radeon a dark frame takes about a quarter less time, with the same picture. Not tried: Intel, Apple, Windows.
      - Pictures differ from the old ones no more than two runs of the old one do. Frames do not always repeat value for value, neither now nor before.
      - The library is fixed to exactly 0.0.31, since the switch between the two ways is not public, and switching brings back the library's own settings. Its next version was tried before its release: slower one way, faster the other, and one trial drew only black. Test it before taking it.
      - Tried and dropped: 16 samples, which take a third to almost half less time but flicker about 40 % more on small text and thin edges; and 16 with 64 cheap ones for the screens alone, which took as long as 32. Harshal found 32 too low as well, which led to Q1.
    - Without WebGPU the app exports the quick drawing and says so. That is common on Linux: Brave offers it here only when started with extra flags. Firefox, Safari and other graphics cards are not tested with it.
    - Also tried: Bob 1.1.1 (`Bndrwe/bob`, MIT, one 1.2 MB program that traces on the processor, first published 2026-12-18). It drew the same scenes with the same light, 10 to 12 s a frame at 1920×1080 and 64 samples with its denoiser on 16 cores. For comparison, Cycles took about 5 s at 64 samples with its denoiser on the graphics card. Bob needs no browser and no graphics card, which would suit the command line (A1). Against it: natively only 64-bit Linux (macOS through Docker, Windows through WSL), a camera that cannot roll or shift, and it is days old. Small text on the screens also came out soft and the captures slightly too light, where the tracer and Cycles kept both exact; part of that may be the way the test scene was converted. So it is a second candidate, not the first.
    - **Without opening a browser (Harshal, 2026-12-22):** agents must be able to export without anyone opening the editor. Two ways were tried, both with no display. The tracer alone runs in plain Node with the `webgpu` package (137 MB unpacked). And the whole pipeline, recordings and H.264 included, runs in a hidden browser of 291 MB, unchanged. Proposal for A1: the hidden one, started by the command line and by the local server, which would also give traced exports to people whose own browser has no WebGPU. Plain Node would need other libraries for text, pictures, video and the kits' devices, and would draw text differently from the editor. Not decided.
  - **Preview (Harshal, 2026-12-22):** it does not chase the clock. It shows every picture in turn and waits for each, half size while it moves (a third where that is too slow), full size at rest, then with traced light. It says when it loads, and how fast it plays when that is below the film's speed. Traced light that nobody waits for any more is stopped, and the cards in the list wait until the player rests.
  - Recordings and screenshots play on the screens. Files are MP4 (H.264) in 1920×1080, 1080×1080 and 1080×1920, in `exports/cinematics/`.
  - Taking pictures off the graphics card: a WebGL canvas drawn straight onto a 2D canvas lost parts of the picture on Brave with OpenGL (NVIDIA, Linux), 85 of 135 repeats. So finished drawings are read as pixels (`packages/render/src/pixels.ts`), captures are handed over from ordinary memory, and the film stage smooths edges in a buffer of its own, since the canvas's own smoothing now and then gave other edges. `node scripts/films.ts --steady` checks that frames repeat, `--make --check` that a written file shows the same as its frames. Keep it so.
  - H.264 only for now; a browser that cannot write it says so. WebM as a fallback is not built.
  - Needs `mediabunny` only. No sound yet, so not the AAC package. No titles, props or path editor yet.
  - These are promo films, for YouTube (which Play and Chrome link to), websites and posts. They are not App Store previews: Apple wants footage from inside the app there, without 3D (section 12).
- **A1 Agents (started 2026-12-22, asked for by Harshal; built, waiting for Harshal's eye):** a command line over the same data and pipeline, for kits, mockups and films, and the skill (`skills/storelit/`). MCP later (now J1). **Done when** a fresh agent that has only the skill, the package and raw captures makes a kit, a mockup and a film without opening the editor. **Stop and show Harshal.**
  - `storelit` alone opens the editor; with a command it does the work and ends (`apps/server/src/cli.ts`). It owns the project files. A change is plain JSON checked in one place, `packages/core/src/change.ts`, which refuses unknown names and lists the right ones.
  - Drawing happens in a page nobody sees (`apps/web/hidden.html`), with the editor's own export code, in an installed Chrome, Chromium, Brave or Edge started hidden (`apps/server/src/browser.ts`). It has a throwaway profile, can reach only our server on a free port, and ends with the command. This settles "Without opening a browser" above; no new dependency. If no such browser is installed the command says so. **Not built:** downloading one, which would be a request to another machine and needs Harshal's yes.
  - Tried with Brave and no display on Linux: WebGL, traced light and H.264 all work. WebGPU answers no for about the first second after a start, so it is asked again. macOS and Windows are not tested.
  - Traced light is never swapped for quick light in silence: the command stops and says to add `--quality quick`.
  - Tried on 2026-12-22 with an agent that had only the skill, the package and raw captures: it made App Store pictures, a Product Hunt gallery, a mockup, a film and a traced still without the editor. What it found was fixed: stairs on the round corners of flat screens (Chrome does not smooth `clip()` on a canvas that is read back, so screens are cut with a mask), a seam between two boxes, specks in films (every picture is now stored whole), and unclear messages.
  - Not yet: the editor using the hidden browser for traced exports. Films written by an agent came with E1.
- **E1 Work is kept, and easy to manage (Harshal, 2026-12-23: "keep improving the UI, project management, asset upload and management, proper kits, templates and presets and their extensibility, custom changes properly saved, export and render pipeline"):** found by using the built app on copies of real projects. In this order:
  1. _Nothing is lost._ Found: when the command line changed a project that was open in the editor, the editor did not notice, every later save was refused, and the work was dropped without a word on leaving. Now an open editor takes in changes from outside; if both sides changed something, both are kept (`packages/core/src/merge.ts`), and where they changed the same value the person's stays and they are told. Undo takes back only one's own changes. A save that fails is tried again, survives a restart of the local server, and is never dropped without asking. An export replaces old files only once the new ones are written.
  2. _Assets._ Undo on the assets screen; order by dragging or keys, since the order decides which slide a capture lands on; a wrong guess (logo, platform) can be put right; a file can be replaced by another; whole folders can be dropped.
  3. _Projects._ The list shows pictures and what changed last. Rename, change the description, open a folder, find one that was moved, make a copy.
  4. _Kits._ The page shows the kit's own pictures, what is missing and when it was exported; the product's own stores come first; all kits can be exported in one go.
  5. _Presets._ One's own templates can be renamed. Films get the same as kits: keep a changed film as one's own preset, in `~/Storelit/_templates/cinematics/`, for every product. The command line can show and save films too, so an agent can write camera moves; they are checked like any film.
  - **Done when** each point has a test, all checks pass, and the app was used once more from an empty project to exported files. **Stop and show Harshal.**
  - _Built 2026-12-23, waits for Harshal._ The run from an empty product to 50 files for five kits took 45 seconds. It showed the same remark 43 times in the result, which now says each once.
- **F1 Kits that are ready to upload (Harshal, 2026-12-23: "start adding. Our app's end goal is to create usable asset kits for store listings, publications and launches"):** the test for every feature is whether its result can be uploaded as it is. In this order:
  1. _The check on GitHub passes._ It failed since the first push: Ubuntu blocks the hidden browser's sandbox there, and 3D without a graphics card is too slow for the waiting times. The sandbox is allowed on that machine only, never switched off in the app. No test is skipped or repeated to hide a failure. _Passes since 2026-12-23._ _Changed 2026-12-24 (Harshal: no heavy work on GitHub's machines): the check there is lint, types, unit tests and build. The browser tests run on one's own computer, with `pnpm check`, before a merge._
  2. _A real release._ The GTA 6 extension of section 1, from fresh captures of the running extension (its older store pictures have their words baked in, so they are only the comparison): Chrome, Firefox, Edge and Product Hunt. Nothing in the extension's own folders is changed. What is in the way of uploading the result is what gets built next.
  3. _Headlines are written once._ Today each kit has its own words, so the same headline is typed again for every store. A capture can carry a headline and a line below it, and every kit that shows the capture uses them until the kit has words of its own.
  4. _Whatever else point 2 shows_ that stops an upload.
  5. _Tablet screenshots for Google Play_, optional, without devices or added words, as Google's page asks for large screens.
  - _Built and shown 2026-12-23. Harshal: "Looks good"._ What the release showed, and what was made of it:
    - A headline and a line below it are kept on the capture (`headline`, `subline`). A kit's own words win, also empty ones. A capture without words borrows none from its neighbour: the picture says "no headline" instead.
    - An extension's popup ran off the picture, so extensions could not show it. A narrow capture in place of a window is now as tall as the window, whole, and is placed automatically after the wide ones.
    - A logo that is an app icon was framed twice. Its plate is now part of the logo layer (`plate`), and is drawn only for a logo without a ground of its own.
    - A 128 pixel logo was enlarged to 300 without a word. That is named now.
    - Point 5 became two kinds of picture, upright and sideways (1440×2560 and 2560×1440), since tablet apps are mostly used sideways. They are left out until a capture from a tablet is there (`whenCaptured`), so a phone app sees nothing new. A wide capture of a product that also has a website counts as the website's until it is marked as Android's. Google takes 8 for each tablet size, both ways together; the export says so.
    - Left as it is: words such as "before" and "after" on two windows, since a template's texts are fixed. The line below the headline says it.
  - **Done when** the extension's pictures lie beside its present ones at full size, each point has a test and all checks pass. **Stop and show Harshal**, who decides whether they would upload them (test 3 of section 1).
  - Added on Harshal's word after that: spinners where a preview is still being drawn. The list of films had waited for the player, which repeats a film without end; missing previews now come first.
- **G1 SVG logos (Harshal, 2026-12-23: "continue with new things from plan"; taken first because it is first in the list below):** a logo can be brought in as an SVG and is sharp in every picture.
  - The file is kept as it is in `assets/`. Whenever it is read it is drawn, 2048 pixels on its longer side (`apps/web/src/svg.ts`), and is a picture like any other from there on. The largest place a template has for a logo is 922 pixels.
  - Drawn the same everywhere: a file's own dark colours and its movement are left out, and nothing in it can run or fetch anything. One that draws nothing, or does not say how large it is, is refused with the reason.
  - Words in an SVG that are not outlines are drawn with this computer's fonts, so that is said when it is added.
  - An SVG is always taken for a logo. That can be changed like any wrong guess. Of files that come together, the product's logo is the first one named as a logo or icon, an SVG before pixels, so a folder's `arrow.svg` never takes the place of its `logo.png`.
  - **Done when** an SVG goes through the editor and the command line to exported files that are sharp and carry no warning about a small logo, with a test for each point above. **Stop and show Harshal.**
  - _Built 2026-12-23, waits for Harshal._ Edge's 300 pixel logo, Product Hunt's thumbnail and Microsoft's hero art are sharp from an SVG where the same logo at 128 pixels was named as soft. Drawing one takes less than a tenth of a second. Tried in Chromium and Firefox. The extension of F1 is not helped by it: its folder holds the logo only as PNG files up to 128 pixels, so it still needs a larger one or an SVG.
- **H1 One command, then `/storelit` (Harshal, 2026-12-23: "we want it to be a single skill command using npx and it installs global app and we have /storelit command where user will pass prompt on what to do"):** people do not install or learn the app. They give their agent the skill, and ask.
  - The one command is `npx skills add https://github.com/storelit/storelit --skill storelit -g`. That tool only copies the skill's files and runs nothing of ours, so the skill installs the app itself, the first time `/storelit` is used: `npm install -g` of the packed file from this repository's GitHub release. This replaces every other way to install in the README. An npm package can replace the release file later: it needs Harshal's npm account and only changes one address.
  - The skill names the version of the app it was written for, and a test keeps the two equal. An older app is brought up to date by the skill.
  - `/storelit create me Play Store mockups for our app`: the agent reads the product's code for its name, colours and font, takes the screenshots itself from the running app, makes the project in the app, chooses a template or writes one, writes the words, looks at the result and exports. `/storelit get me 3D cinematics for our app` finds the same project, adds only what is missing (recordings) and makes films. Later requests never undo what is already in the project.
  - How to take captures is in the skill (`capture.md`): Android with `adb`, iOS with `simctl`, websites and extensions with a browser. Nothing is written to the user's own repository and none of its dependencies change. The app itself still takes no captures and asks no other machine for anything.
  - Found while planning this: the colours of a logo never reached a template or film without a press of a button in the editor, though the skill said so. The skill now has the agent set them.
  - The README starts with the command and the two requests. How to use the editor is in `docs/editor.md`, how to add kits, templates and films in `docs/extending.md`.
  - **Done when** the skill is found and installed by `npx skills` from this repository, the packed app installs itself into an empty place by following only the skill, and both requests above were carried out that way on a small app made for the test, the second in the project of the first. **Stop and show Harshal**, who decides about the release and the push that make the command work for others.
  - _Built and tried 2026-12-23, waits for Harshal._ In an empty place, with a small Android app made for it: the skill was installed by `npx skills` from this folder, the app from the packed file by following the skill, and both requests ran from start to end. The second found the project of the first, added a recording and left the store kit and its words as they were. A template of the agent's own was saved and drawn too. The trial showed that an emulator which has just started ignores the commands for a clean status bar; the guide says so now. npm 12 refuses a package from a web address unless told otherwise; with the flag in the guide it installs with npm 10, 11 and 12 (tried from a local web server). Claude Code lists `/storelit` once the skill is installed.
  - _Released 2026-12-23 on Harshal's word:_ v0.1.0, merged into `main`. The README's command was run from the public address in a clean home, and the app installed from the release with npm 11 and 12.
  - Not tried: another agent than the one that wrote the skill; iOS captures (no Mac here) and extension captures with this guide; a product that is not Android from start to end.
- **J1 The app as an MCP server (Harshal, 2026-12-23: "Look at this https://appshots.co/mcp/ and previewed.app and start implementing their features"):** what both have was compared with what is here (`docs/existing-tools.md`, "AppShots and Previewed"). Most of it is built already. This is the first thing that is not, it is the page Harshal pointed to, and A1 put it off for later. The other gaps are in "Next" below.
  - `storelit mcp` speaks the Model Context Protocol over its standard input and output. The agent's program starts it and ends it. So there is no new port, no token, nothing to switch on, and the editor need not be open. If it is open, it takes in what the agent changes, as it does for the command line.
  - The tools are the commands of the command line, by the same names and through the same code, so there is one guide, one set of checks and one way to draw. Not the tools of AppShots: theirs edit one layer at a time, ours take a whole change as data.
  - Better than the command line in one way: `preview` hands the agent the picture itself, so an agent that cannot open files sees what it made.
  - Written by us, without a package: the part of the protocol that is needed is small, and the official package is not in section 4. It serves the revision of 2026-07-28, which has no handshake, and the older ones with one.
  - Work that takes longer than an agent's program may wait, such as a traced film, goes on by itself: the answer names the job, and a tool waits for it or stops it.
  - _Built 2026-12-23, waits for Harshal._ Claude Code with nothing but these tools (the small Haiku model, no terminal, no skill) made the ten Play Store files of the sample app from its captures in 22 turns, and put its headlines right after looking at its previews. The official client (SDK 1.32.3) connects, sees the pictures, and can take a call back in the middle of a film. That SDK still begins with the older handshake; the revision without one was only tried with our own test client.
    - An answer waits 45 seconds at most, then names a job. Many programs give up after 60. A short film with traced light arrived that way.
    - The pictures of one answer share 900,000 characters, since Claude is reported to refuse a result above 1,048,576. No program was found that documents its limit for pictures. Without this, showing every template of five of the kits would have been too much.
    - Found on the way, and older than this: about one command in forty left the hidden browser's profile behind in the temporary folder, since a helper of the browser wrote its cache once more after the profile was deleted. The browser is now ended with all its helpers first. Folders left by earlier versions (`storelit-…` in the temporary folder) stay until they are deleted by hand or by the system.
    - Not tried: Claude Desktop, Cursor and other programs; macOS and Windows.
  - **Done when** an agent's program that has only this server gets from raw captures to an exported kit and sees its previews, changes show up in an open editor, a film longer than the waiting time arrives, stopping leaves no browser behind, and each point has a test. **Stop and show Harshal**, who decides about the release: `/storelit` installs a released version, and 0.1.0 has no `mcp`.
- **K1 Studio mockups (Harshal, 2026-12-23: "This https://www.ultramock.io/templates … has proper mocks and templates with production quality. if we can add templates and functionality for agents to create such good mocks we should be set", then "we are adding templates from there refs not replacing ours. Ours are still good"):** stills of devices in a lit set, as good as product photographs, beside the twelve mockups and the films, which stay exactly as they are.
  - Their templates were looked at in a browser (`docs/existing-tools.md`, "Ultramock"). What makes them good is not their engine: quiet sets of one colour, soft light that falls off, a true black, shallow focus, close crops, and one real material under the device. We take these ideas. Compositions, names and screen art are ours.
  - Tried before any code: four neutral sets as one-shot films with traced light. They already looked better than our mockups. So nothing new draws them; what is missing is looks, focus, surfaces and detail.
  - **A scene is a film with one shot that stands still**, marked `"kit": "studio"`, in `packages/films/studio/`. So devices, colours, light, captures, own presets and checks work as they do for films. What a project changes is kept with the films' changes, under the scene's own id, and the chosen scene like a kit's template. The project file keeps its version, so older apps still open it.
  - _(Changed by K2.)_ Its own place in the rail and its own name for agents, `studio`, since a set cannot be taken apart into layers like a mockup. Sizes: 3840×2160, 2880×2880 and 2400×3000, in `exports/studio/`.
  - Light: a clean studio without dark corners, a true black with bright edges, and sun through a window. Named looks, not lamps, so nobody has to light a set.
  - Focus: a scene says how much is blurred and what stays sharp. Screens in focus keep their exact colours and small print.
  - Surfaces for floors and things: concrete, plaster, stone, marble, wood and brushed metal, matte and gloss. All computed from a fixed seed. No downloaded textures or light maps.
  - Devices get detail that only shows close up. Films and mockups keep the devices they have.
  - Agents: the same commands and tools as for films. A preview of a scene is drawn with traced light, since that is what will be exported. `check` names what can be measured: a screen that is mostly hidden or out of the picture, devices that stand in each other or in a thing. A page of the skill says how to build a scene.
  - Not in it: hands and watches. They would need modelled files, or devices we do not have: ask first. (Folding phones came with P1.)
  - **Done when** at least eight scenes hold up at full size beside the reference in all three sizes, with bright and dark captures, Android and iOS; the twelve mockups and all films are unchanged pixel for pixel; an agent with nothing but the tools makes a good scene of its own from one sentence; and each point has a test. **Stop and show Harshal.**
  - _Built 2026-12-23, on the branch `studio-mockups` (from `mcp`), waiting for Harshal's eye._ Ten scenes: Concrete plinth, Dark boulder, Edge of night, Close at night, Leaf shade, On marble, White desk, Behind blinds, Stone steps, Clay trio.
  - A clean studio shows the ground in the colour that was asked for. The lamp on the backdrop of films lifts dark colours, which turned a brand's green into mint.
  - `check` and `preview` name faults that can be measured: a screen hidden, turned away, too small or out of the picture; devices in each other or in a thing; devices that float. It takes half a second.
  - _Films and mockups:_ all twelve mockups in every size and a still of all eleven films in quick light are byte for byte the same as before. Stills with traced light cannot be compared like that: the older version, run twice, differs from itself by as much as it differs from this one (2 to 8 % of all values, nearly all by 1 of 255). So a test compares every shape, place, material and lamp of the films and every device instead, against a record made with the older code.
  - _Agent trial, 2026-12-23:_ two fresh agents on a small model, each with nothing but the MCP tools, raw captures and one or two sentences, made a scene of their own: a phone on a dark rock in evening sun, and a laptop on a slab of white marble. Each looked at its picture, improved it, and exported it at full size in about a minute and a half, for about one cent. An earlier trial showed what the guide lacked: where the sun stands, and how much to show of the thing under the device.
  - _Found by the trial:_ after a restart of the computer nothing could be drawn. The hidden browser asked the desktop's keyring for a key and waited while it was locked. It no longer asks. **0.1.0 has this fault too**, on Linux.
- **K2 One place for mockups (Harshal, 2026-12-23: "I think we can merge mockups and studio. its doing the same thing studio just has props as extra."):** changes what K1 says about a place and a name of its own.
  - One button in the rail and one name for agents: `mockups`. One list holds the ten scenes ("Realistic"), the twelve presets ("Simple") and the user's own of both kinds. None of the 22 is dropped or changed.
  - Choosing one shows what can be changed in it: light, colours, screens and devices of a realistic one; every layer, on the canvas, of a simple one. What was changed in either stays when the other is chosen, and undo goes across.
  - `documents.mockups` holds the choice, for both. What is changed in a scene stays where K1 put it, so projects need no migration and 0.1.0 still opens them. A project that only has a choice from the time of K1 opens on that scene. The name `studio` was never released. It stays inside the code and in saved scenes, as the mark of a scene.
  - Both kinds are exported to `exports/mockups/`, in their own sizes. A new project starts with a simple one: that needs no graphics card, so `export mockups` works everywhere, as in 0.1.0. Without WebGL the list says that realistic ones cannot be drawn, and shows the simple ones.
  - **Done when** the list, the commands and the tools offer all 22 under one name, changes and exports of both kinds work side by side, and each point has a test. **Show Harshal.**
  - _Built 2026-12-23 and merged into `main` on Harshal's word ("go ahead"), not pushed._ What is on show is drawn before the cards of the list. Drawn by the processor, the first realistic picture comes after 6 to 7 seconds, 2 more than in K1, as one card may be under way; later ones come sooner than before. On a graphics card nothing got slower.
- **M1 Real device models (Harshal, 2026-12-23; done, merged 2026-12-24):** found by Harshal: a square picture in a film made a square iPhone.
  1. _Fixed shapes._ Every device has the proportions of a real one: body, screen and corners. The capture only decides whether a phone or tablet is held upright or sideways. It is never cut or stretched; where it does not fill the screen there are dark bars, as on a real device. When the difference is large the plan says which screen the device has.
  2. _Models (changed by Harshal, 2026-12-24: "Yes draw the devices correctly, printable examples look bad. Create proper latest versions and use those")._ All fourteen are drawn by us, in `scripts/models/`, after devices on sale in December 2026. So nobody has to be named beside a picture or film, and the models are under the app's own MIT licence. No logos, no maker's names, no wallpapers, no screen art. Screen, glass and the camera's cut-out are added when drawing, so captures keep their exact colours. The script needs Blender, and only someone who changes a device runs it.
  3. _What they are drawn after._ iPhone 18 Pro Max, iPhone 17, iPhone 17e (the notch), Pixel 11 Pro (round corners), Galaxy S26 Ultra (square corners), REDMAGIC 11S Pro with a plain back (no camera to be seen), iPad Pro 13 inch M5, Galaxy Tab S12+, MacBook Pro 16 inch of October 2026, MacBook Air 13 inch M5, XPS 14 of 2026 (silver), Razer Blade 16 of 2026 (black), iMac 24 inch M6, Dell S2725QC. The names in the app stay general ("iPhone Pro style"), and so do the ids, so saved projects open as before. **Replaced by R:** devices are named after what they are drawn from ("Samsung Fold Style"). Ids of 0.1.0 stay valid. Nothing on a model or in a picture names a maker.
  4. _Where the measures come from._ Width, height, depth, resolution and pixel density from the makers' public specifications, and where those could not be read, from shops and testers (REDMAGIC 11S Pro, Razer Blade 16, partly Galaxy S26 Ultra). The edge round the screen follows from them. Where cameras, buttons, ports, keys and stands sit, and how a laptop's lid is divided, is judged from product photos and from photos in iFixit's repair guides. The deck of the black laptop and the back of the phone without a camera are our own. The lower edge of the iPhone 17 is that of the Pro. Apple also publishes measured drawings for makers of accessories, which forbid copying, so they are not a source here. One of them, of the iPhone 18 Pro Max, was opened on 2026-12-24 before its terms were read, and all were deleted. In the first version of that day a few small values (speaker holes, screws and port on the iPhones' lower edge, height of the buttons) had not been judged from a photo and were too close to that sheet; an earlier commit says wrongly that no number came from it. They were then judged anew from photos.
  5. _Macs have a camera in the screen._ Their screens keep their real shape, with the strip beside the camera (`strip` in `DEVICES`). A 16:10 capture, as the Mac App Store wants them, fills everything below the strip pixel for pixel, and the strip goes on in the colour of the capture's upper edge, like a menu bar. A capture of the whole screen fills all of it.
  - **Done when** no capture can bend a device, each device was looked at from the front and the back at full size, mockups, films, studio scenes and kits were looked at with the new devices, and each point has a test. **Stop and show Harshal.**
  - _Built 2026-12-23 with models under CC BY, drawn anew on 2026-12-24, shown to Harshal and merged at his word that day ("good merge it", pull request 2)._ Fourteen models, 4.8 MB together (13 with 6 MB before). In the scene "Behind blinds" the book and the cup were moved, as the new monitor's foot is larger. No template had to change. All ten realistic scenes were looked at in traced light. The pictures in `docs/images` were made anew with these devices. The website has its own copies of the device code and is brought up to date in its own repository. `main` with the promo films, the tray and dropping anywhere was merged into the branch on 2026-12-24: no word of a promo film touches a new device, and a blank screen has the shape of its device.
  - _Looked at before and not used:_ models under CC BY (Sketchfab, older devices, need a credit), and CC0 ones (BlenderKit, Printables, GitHub), which covered phones only and which Harshal found not good enough.
- **L1 Promo films (Harshal, 2026-12-23: "Once you are done search for other similar apps … just screenshot in video out things. See what features we can take from them.", then "yes merge and go ahead"):** screenshots in, a finished film out. Every tool of that kind tells a story in scenes (`docs/existing-tools.md`, "Screenshots in, video out"); our films show devices and say nothing.
  - An opening line, the product's screens one after another with their own headlines, a close look at one of them, and an end card with logo and name. The words are there already: each capture has a headline and a line below it. So a project with screenshots gives a finished film in all three sizes without any further work. Every word can be changed for the film alone.
  - They are films like the others, in the same place, with the same export, commands and tools. A shot may now also have words, the logo, colours of its own, a way it comes in, and marks where someone taps. The eleven films and the studio scenes have none of that and stay exactly as they are.
  - A film has as many scenes as there are captures, up to five. No capture is shown twice, and no scene is empty. Words that are missing are left out, and `check` names them. Nothing is made up.
  - Colours follow the product's brand until someone chooses others. One film shows one platform.
  - A scene comes in with the next screen sliding over the last one, or behind a sweep of colour. Not by fading one scene into another: traced light would have to draw both.
  - Changed words are kept with the kits' documents, not in the cinematics. So 0.1.0 can still open a project that has them.
  - Not in it: sound (needs a package: ask first), store badges (brand logos), hands and watches, App Store previews (they show only the app), languages.
  - **Done when** one command turns captures and a logo into a finished film in all three sizes, for a phone app and for a desktop one, in at least two clearly different styles; words never touch a device and are never cut off; it holds with one capture, without headlines, tagline or logo, with a very long headline, with Android and iOS captures, and with an SVG logo; the films, mockups and scenes there are stay as they were; an agent with nothing but the tools makes one from one sentence; and each point has a test. **Stop and show Harshal.**
  - _Built 2026-12-23, on the branch `promo-films`, waiting for Harshal's eye._ Four films in two styles. Story (phone, laptop) is dark and calm: a device turning in the light, words beside it. Poster (phone, browser window) is flat and loud: very large capitals, a colour of the brand for each scene, a sweep between them. Both are data, like all films.
  - `packages/core/src/story.ts` fits a film to the captures there are: scenes nobody has a capture for go, later captures move up, long words get more time (7 seconds at most), and a film whose captures have no headlines keeps its devices in the middle, as does a single scene of Poster. Its colours are made from the brand's two and are readable for any pair.
  - Words are kept away from devices by measuring, not by eye: a test moves every film through its whole length, a tenth of a second at a time, in all three sizes, against the place its words have, with one to five captures, each one left out, long words, none, narrow and wide captures. `check` and `preview` name the same fault in a film that a user or an agent writes. Films spoiled on purpose show that the test finds it.
  - A logo that would partly vanish on its ground gets a plate behind it (an app icon whose whole edge goes over into the ground does not need one), and one with empty margins is cut to what is seen of it (tiles for the Microsoft Store are more than half empty). A film whose scenes have colours of their own stands in plain light only: other light darkened the colour under the words (found by the agent trial).
  - _Time:_ about 15 to 20 seconds for a film in one size in quick light on a graphics card. Traced light took 7 minutes for 12 seconds of Story in one size, with other work going on beside it.
  - _What was there:_ drawn by `main` and by this branch, a still of all eleven films, all twelve simple mockups in every size and the ten realistic ones in quick light are byte for byte the same. The released 0.1.0 opened, changed and saved a project with promo words, a font and a tap in it, and nothing was lost. It shows Turntable instead of the promo film.
  - _Agent trial, 2026-12-23:_ two fresh agents on a small model, each with nothing but the MCP tools, raw captures and one sentence ("Make a launch video for my iPhone app …", "I want a loud promo video for …"), chose Story and Poster, wrote the headlines, looked at the preview and exported all three sizes, in under two minutes and for about one cent each.
  - _Not in it, and seen while building:_ a film begins on an empty ground, so a cover picture has to be taken with `--still`. Taps can be set by command and tools, not yet in the editor.
- **K3 Moving devices in realistic mockups (Harshal, 2026-12-23: "we can not edit phone position in studio in some realistic presets but can do that in some other stuff", then 2026-12-24: "find its branch and continue building"):** every device of a realistic mockup can be turned, leaned and moved in the editor. The ten scenes themselves stay as they are.
  - Controls for each device: turn, lean, left and right, further and nearer, and Reset. Left and right are meant as the picture shows them, also where the camera stands to one side. Things that stand on a base (laptops, monitors) do not lean, as they would tip up on an edge, and neither does a phone that lies on its back.
  - **A device stays on what it stands on.** The part of it that touches never leaves the top of its block, step or rock, and never goes into the wall. This is measured on the set when it is drawn, so it also holds after the device, the capture or the angle changes. The controls end where the surface does, or where something is in the way.
  - Camera, lamps and backdrop stay where the scene has them. They are placed by where devices stand, so they would otherwise follow the device, and moving a lone phone would seem to do nothing. The focus goes along with the device.
  - A scene's device gets `moved` for this, beside its `place`. An own mockup keeps both, so it looks the same after saving. Films do not have it: their shots move devices already.
  - What a project changes is kept with the kits' documents, like the taps of L1, so 0.1.0 can still open it.
  - The editor shows what `check` tells agents (hidden, cut off, turned away, one thing inside another), in words for people. Agents can set the same values, for scenes only.
  - Not in it: dragging on the picture, and moving the camera, blocks or lamps. **Dragging came with R3,** and took the place of the sliders.
  - **Done when** every device of the ten scenes can be moved as far as the controls go, on Android and Apple devices, without leaving its surface; the ten scenes, the films and the simple mockups are unchanged; saving, undo, reset and discard keep or drop the position as they do colours; 0.1.0 opens such a project; and each point has a test. **Stop and show Harshal.**
  - _Built 2026-12-24, on the branch `position-controls` (from `main`), waiting for Harshal's eye._ The last section but one on the right, "Position". `packages/render/src/footing.ts` measures what touches and what it stands on; a test pushes every device of every scene, ours and Apple style, as far as it goes at several angles, and looks at the shapes below it.
  - The laptops on the plinth and the boulder stuck out over them already (2 and 8 cm). So a device may stick out as far as it does in its scene, on every side, in centimetres and as a part of its length, and no further. Turned across a narrow block, it sticks out as little as it can.
  - A device goes 30 cm each way at most, and comes back to where it was when a turn that pushed it is taken back.
  - On an RTX 4080 SUPER a drag is seen in quick light about ten times a second, and in real light one to two seconds after it ends. Measuring takes less than a twentieth of a second after each change. The last rocks carved are kept, so that measuring does not carve the boulder once more.
  - `check` also names a lone device that is partly outside the picture, which it did not before.
  - _What was there:_ all ten scenes and twelve simple mockups in every size, and a still of all fifteen films, in quick light are byte for byte the same as from `main` before. The record of shapes, places, materials and lamps is unchanged. The released 0.1.0 opened, changed and saved a project with a moved phone, and nothing was lost.
  - _Not tried:_ macOS and Windows.
- **N1 Drop anywhere in the editor (Harshal, 2026-12-24: "we can drag and drop assets like video and images any time on editor screen and it will get added to asset of the current project. and become the current selected asset for selected slide / mockup / cinematic", and "the blanks on mockup show up as gray they can have something like drag and drop placeholder image"):**
  - Files dropped anywhere in the kit editor, the mockups or the cinematics join the project's assets. The first one that fits is shown on the device under the pointer, or else on the selected one; the others are only added. While something is dragged, the editor marks the device and names the picture or screen. Adding and showing are one step to undo, and each drop is a step of its own.
  - What goes where is decided in `packages/core/src/drop.ts`. A file that cannot be shown there (a recording in a store kit, a logo on a screen, a screenshot from the other platform) is still added, and the editor says why. A file that is there already is not added twice. Which template, mockup or film is on show never changes by a drop.
  - In 3D the device under the pointer comes from the outlines that the words of films are kept away from (`outliner` in `packages/render/src/clash.ts`). They take up to a second or two to be known, so a file that is let go sooner waits for them and then goes on the device it was dropped on. A film rests while something is dragged over it.
  - Captures of the tray can be dragged the same way.
  - A screen without a capture shows a dashed frame with "Drop a screenshot here" in place of plain grey, flat, posed and in 3D, in quick and in traced light (`packages/render/src/blank.ts`). Only previews have it: files are drawn without the option, and a picture or film that needs a capture is refused. A story only leaves out what it has nothing for, as before.
  - _Seen while building:_ places that nobody chose something for still fill themselves in the order of the assets. So the first file of an empty kit, dropped on slide 3, is on slide 1 too, until there are more.
  - **Done when** each point has a test and all checks pass. **Stop and show Harshal.**
  - _Built 2026-12-24 and merged at Harshal's word. Tried with drags made by a test, not yet by hand from a file manager._
- **P1 Folding phones (Harshal, 2026-12-24: "adding 2 new phones 1. Iphone Duo, 2. Galaxy fold 8 … treat them 2 screens with 2 resolutions on same device … angle parameter for 3d stuff", then: "we want to be on same page with app store policies so generated assets never get rejected on technical params"; on the branch `foldables`):** replaces the last point of K1 and "one fixed shape" for these two.
  1. _One phone, two screens, one of them on._ Closed, the outer screen is lit; open, the inner one. In the data each is a device of its own (`iphone-duo` and `iphone-duo-open`, `android-fold` and `android-fold-open`), so everything that asks for a device's screen gets the right one. Both are drawn from one model, and people see one phone with a choice of screen. Each screen keeps a capture of its own.
  2. _An angle for the hinge:_ `fold`, from 0 (shut) to 180 (flat), beside a layer's `pose` and on a film's device, in a project's changes, and in the moves of a shot. The two halves turn about the hinge and the inner capture bends with them. The other screen stays dark. Nothing else about the shape can change. Absent, a phone is shut or flat, so nothing that is saved changes.
  3. _Which capture came from which screen._ The inner screen of the Duo has the proportions of an iPad, the outer one of the Fold those of an Android tablet. Only the exact size in pixels tells them apart, so known sizes are listed in `packages/schema/src/devices.ts`, and a wrong guess can be put right on the asset. A foldable's capture never fills a tablet's or a phone's picture by itself, and theirs never fill a foldable's. **Changed by S (S2, S7):** the two wide foldables share captures, and a phone's go on the outer screen of a tall foldable.
  4. _The stores' own pictures for them._ App Store Connect takes 1398×2034 (outer) and 2007×2853 (inner), either way up, and will ask for them from April 2027 on. Google Play has a section "Foldable screenshots": 3 to 8, one square, one 4:3 on its side and one upright 10:16 among them, each side 960 to 3840 pixels. Both kits make them once there are such captures. Every file is checked against the store's numbers, and a test holds all pictures of both kits to a list of what the stores print.
  5. _Mix and match._ Each kit has a choice of device for all its pictures and for each one: the Play kit all Android phones, foldables and tablets, the App Store kit all iPhones, the Duo and iPads. In films and mockups a foldable takes a phone's place. Templates, films and mockups stay as they are, tablet pictures too. **Replaced by P2 on 2026-12-24:** a foldable is a category of its own.
  - Drawn after the iPhone Duo and the Galaxy Z Fold8, with the sizes, resolutions and densities that the makers print (for the Fold8 also from Wikipedia and shops). Cameras, buttons, holes and the hinge are judged from press photos. The names stay general: "iPhone Duo style", "Android foldable".
  - Not in it: other foldables (flip phones, squarer ones), and a project with a foldable cannot be opened by 0.1.0, which does not know the device.
  - _Built 2026-12-24 and merged with P3 at Harshal's word._ The kits have a section "Devices" with one choice for each kind of picture. All 33 store templates of the two kits got pictures for foldables, written by `scripts/fold-scenes.ts` from their own scenes. The 13,110 pictures and films planned before for all templates and samples are planned the same as before. Exported files of both kits were read back by another program: exact sizes, RGB without transparency (Google's icon keeps its own, as Google asks), under 1 MB, none twice.
    - Looked at with a foldable: the store pictures of all 33 templates; all nine films that have a phone, in three formats, but on sheets too small to see the faults that P2 lists; the five realistic mockups that have a phone, in quick light, and three of them in traced light; the simple mockups solo, duo, lineup, flat lay, tablet and phone, laptop and phone, every screen. Not every device at every angle in each.
    - An open foldable is up to three times as wide as a phone, so in the two promo films for phones it stood in the words. **Replaced by P2:** foldables have promo films of their own.
    - In a simple mockup a foldable that stands upright keeps its foot where the phone's was. The shadow on the wall behind "Solo" is painted, and keeps the shape of a phone.
    - Apple's page says "up to 10 screenshots" for the iPhone Duo and does not say whether both displays share them, so each gets five. Google takes eight for all three shapes together: two square, three wide, three upright.
    - A phone's store picture could show a foldable, and the other way round. **Replaced by P2:** neither can be chosen any more.
    - The recipe for captures in the skill was tried on an ordinary emulator set to the three sizes. The one for the iPhone Duo's simulator could not be tried without a Mac.
  - **Done when** both phones were looked at from all sides at several angles; captures land on the right screen by themselves; every kit picture passes the stores' numbers; films, mockups, kits and the other devices are unchanged; and each point has a test. **Stop and show Harshal.** Nothing is merged before.
- **P2 Categories of devices (Harshal, 2026-12-24: "treat foldables as seperate category for 3d mockups and cinematics … trying to put foldables in bar phone area is breaking it since the props, scenes and device spacings are not created for them … manage device types / categories and their store templates / Mockups / Cinematics seperately we alow only switching devices in that cateogory so we know stuff won't break"; on the branch `device-categories`):** Replaces point 5 of P1 and "a foldable takes a phone's place" wherever it is written.
  - **Replaced by P3 the same day:** points 1 and 3. There are no categories any more; the mockups, scenes, films and measuring tests stay.
  1. _Categories._ Phones, foldables, tablets and computers (`categoryOf` in `packages/schema/src/devices.ts`). Each has store pictures, mockups and films of its own, and a device gives way only to one of the same category: in the editor, for agents, in the command line and in the data. In films and realistic mockups a laptop also stays a laptop and a monitor a monitor, as before. (Store pictures had scenes for each category already. Those of the foldables come from `scripts/fold-scenes.ts`.)
  2. _Foldables: one category, two layouts (Harshal, 2026-12-24)._ An open one is about twice as wide as a shut one, so each mockup and film for them comes for the outer screen (`fold-podium`) and for the inner one (`fold-podium-open`). They name each other in `otherScreen`. People see one card, and "Outer screen" and "Inner screen" change the layout. **Replaced by R (R4):** a foldable is one device with one hinge. Up to 90° the outer screen is on, past it the inner one, and the layout follows. Nobody chooses a screen.
  3. _Same category only, for all (Harshal, 2026-12-24)._ A swap across categories that 0.1.0 saved is still opened and drawn as it was, until another device is chosen there.
  4. _Mockups, scenes and films for foldables,_ made for their width: six films without words ("Unfold", which opens the phone, "Revolve", "Podium", "Cascade", "Drift" and "Terraces"), two promo films, four realistic mockups and four simple ones. The ones for phones, tablets and computers are unchanged.
  5. _Nothing goes through anything._ `packages/render/src/spacing.*test.ts` measure every film, promo film and realistic mockup with every device that can be chosen in it, at every moment, foldables at four angles and with captures either way up: no device goes into another one, a prop, the floor or the wall. `ends.test.ts` holds, for foldables, that a film ends with every phone whole, that a promo film cuts none off at the side as it usually stands (half open or with a turned capture up to 5% of the picture's width may be missing), and that all of a phone stands on its block at every angle. `mockups.test.ts` holds that simple mockups for foldables are whole and that no screen hides more than a fifth of another.
  - _Seen while building, not changed:_ simple mockups for computers let any computer take another's place, as in 0.1.0. A laptop in place of a window or a monitor runs out of the picture there (measured flat out: up to 44% of the width in "Window", 19% in "Monitor", 41% in "Two windows"). "Duo" runs out on purpose. **Settled by P3:** it cannot be chosen any more.
  - _Built 2026-12-24 and merged with P3 at Harshal's word._ The 7,740 pictures and films planned before without the new mockups, and 37,500 device swaps as 0.1.0 saves them, are planned the same as before.
  - Taken out as needless: `withRoom` and `standing`, which made room for a foldable in a phone's place.
  - The faults that led to this (open foldables going up to 3 cm into each other in "Trio", touching in "Steps", sinking into the block of "Glide") cannot be chosen any more.
  - Not in it: mockups that show a foldable beside another kind of device. Nobody asked for them yet.
  - **Done when** each category has its mockups, scenes and films, only its devices can be chosen there, the measuring test passes for all of them, and pictures and films without a foldable are planned as before. **Stop and show Harshal.**
- **P3 Every device its own (Harshal, 2026-12-24: "treat each device as its own. no need to group … let users bring their assets tailored to each devices resolution and use those in cinematics … almost all bar phones can share same cinematics … Tabs can share it laptops can share it, monitors and imacs … foldables will need their own 2 layouts"; "if you want to use devices in mockup and cinematics you have to bring assets for that size"; "decouple mocks from Kits so show all mocks at all time"; on the branch `device-categories`):** Replaces the categories of P2 for people and in the data. Its mockups, scenes and films for foldables stay.
  1. _Captures belong to a device._ An asset has an optional `device`. The exact pixels of a screen say which (`devicesOfSize`, also for iPhone models whose screens are not in our list); a file of another size goes to the device on show when it is added, or to the usual one of its kind. It can be changed below the file in Assets, in `captures.<file>.device` and with `add --device`.
  2. _Nothing is borrowed._ In mockups and films a device shows only its own captures, and without any it says which size to bring. Two devices share captures only where their screens have exactly the same proportions (the two plain laptops; iMac and monitor), and a browser window takes any computer's. Among those a device shows its own first. Store pictures follow the stores' rules as before. **Replaced by S (S2):** a screen takes every capture whose shape is in its range, its own first.
  3. _Mockups and films are shared by devices of about the same size_ (`familyOf`): six bar phones, two tablets, four laptops, monitor and iMac, and each screen of the two foldables. A film's place can name more in `also`, once they were measured and looked at: tablets in "Hero", "Turntable", "Leaf shade", "On marble" and "Edge of night"; monitor and iMac in "Studio", "Story, laptop", "White desk" and "Night screen".
  4. _Mockups and cinematics are no part of a kit._ They are pages of the project (`#/p/<id>/mockups`, `/cinematics`), open as soon as it exists, with all of them always on the list. "Made for" above the list keeps those for one device, shows them with it and says how many captures it has. **Replaced by R (R2):** mockups and cinematics open on devices; a device's page lists only its own presets. No device can be switched in the editor.
  5. _Projects from before_ open and look the same. Their captures have no device and go by their kind as in 0.1.0; new files of the same size beside them do too.
  - _Measured 2026-12-24:_ all 48 films and scenes, each place with every device of its sort (handheld or on a desk). Those that share here do so without a fault. A shut foldable is no phone: it fails in "Glide", "Hero" and "Story, phone". The measuring tests run over exactly what can be chosen, `also` included.
  - _Tried and left out after looking:_ tablets in "Poster, phone" (the words touch it) and "Clay trio" (they hide each other); the iMac on "Concrete plinth" and "Boulder" (its foot hangs over). So tablets have no promo film yet.
  - _Settled by this:_ simple mockups go by the same families, so a laptop no longer takes a window's or a monitor's place, where it ran out of the picture (see P2).
  - _Built 2026-12-24, shown to Harshal with a project that has captures for all 18 devices, and merged at their word that day ("Go ahead PR and merge the stuff")._ 40,920 device swaps as 0.1.0 saves them and 8,838 of the 8,892 pictures and films planned before are planned the same (apart from the words for what is missing). The other 54 are the nine with `also`, where only that list was added.
  - Not in it: a film or mockup made for a single device alone, and one layout that shows several sizes of captures of the same screen.
  - **Done when** each device has its captures, mockups and films in the editor, for agents and in the command line; what can be chosen is held by the tests and was looked at; and projects from 0.1.0 are planned as before. **Stop and show Harshal.**
- **Q1 How good an export is, chosen by whoever makes it (Harshal, 2026-12-24: "I checked both I feel both are are low. so how about this we let user decide … Let user / agent (thorugh CLI) decide the export settings like resolution, samples, fps", "upgrade export workflow to be a popup in editor and accept config in CLI mode for agents to have these quality presets and a custom preset", "a preview button to render single frame on those export settings", "use first frames timing to caculate esitmated time and show proper loader"):**
  - Presets, for films: `quick` (quick light), `standard` (1080p, 64 samples), `high` (1080p, 128) and `best` (4K, 128), all at 30 frames a second. For realistic mockups, all in full size: `quick`, `standard` (128 samples, as they always had), `high` (256) and `best` (512). `custom` is any light, size (720p, 1080p, 1440p, 4K), 8 to 1024 samples and 24, 30 or 60 frames a second. They are data in `packages/core/src/quality.ts`.
  - The usual one is `standard`, so a film has twice the samples it had, and takes almost twice as long. An older project keeps its size and speed, and gets 64 samples too.
  - Why these: over four frames at 1080p against 640 samples, what flickers from picture to picture was 0.62 of 255 at 32 samples, 0.50 at 64, 0.40 at 128 and 0.30 at 256 (Family), and 0.37, 0.29, 0.23 and 0.18 (Desk). Four times the samples halve it.
  - The editor asks in a popup, for films and realistic mockups. It draws one frame exactly as the export will, shown whole or pixel for pixel, and says how long the whole takes. Then it shows the frames as they are made, how far it is and the time left. Cancel also ends it in the middle of a frame.
  - The command line and the tools take `--quality`, `--samples`, `--resolution` and `--fps`, and `set` keeps them in the project. `preview --still <second>` draws the one frame and gives the time. `traced` still works and means `standard`.
  - The time left (`packages/core/src/pace.ts`) leaves out the first picture, which holds the loading, counts pixels, and knows which frames of a promo film are drawn and which only move words over a resting picture.
  - The settings are kept in `documents.export`, and the nearest that 0.1.0 knows in `cinematics`, so that it can still open the project.
  - Exported files are written to the disk as they come in. Before, the local server refused more than 500 MB, which a 4K film can reach in under half a minute of film, and only said so once the whole film was drawn.
  - **Done when** each point has a test and all checks pass. **Stop and show Harshal.**
- **R Devices first (Harshal, 2026-12-24, who approved the UX plan and its clickable prototype of that day; on the branch `devices-first`):** Mockups and cinematics asked for the device three times, a folding phone was two devices, and what was changed on one device changed every other. Now a device is chosen once, before the preset. Each step below can be merged on its own and leaves a working app. **Stop and show Harshal after R2, R4 and R6.**
  - _What it is for (Harshal, 2026-12-25):_ "to have a proper set of presets and a setup where agents can build good looking cinematics". Whoever makes such a film in Blender spends most of the time on the scene, the assets and everything around them. Storelit does that part, so that an agent or a person only makes the film. Whatever an agent can set has its place in the editor as well, and the other way round. A change that makes the app better is welcome, as long as it is kept in order.
  - _For the session that goes on:_ R1 to R6 are built, shown to Harshal and merged at their word on 2026-12-25 (pull requests 9, 10, 13 and 14), and released as 0.2.0 the same day. R7 is only built if Harshal asks for it. The approved plan and its prototype are Harshal's own page: ask for the link if it is not in the first message.
  - _Decided by Harshal the same day:_ all of it is part of 0.2.0, which is not released before the overhaul is done. The iPhone with a notch and the plain phone leave the lists. Laptops and displays are named by maker, as phones are. Pictures with several kinds of device stand under one tile, Device Sets. A foldable changes screens at 90°. The tray of files stays in store kits only. Keyframes begin with the start and end of each movement.
  - _One address for everything:_ project, then `mockups` or `cinematics`, then device, then preset, as in `Loam mockups/samsung-fold/under-leaves`. The path in the window, the browser's address, the command line, the MCP tools and the export folder all use it. Store kits keep their own ids.
  - _Replaces:_ the Editor line of this section, point 2 of P2, point 4 of P3 and the last sentence of M1's point 3, each marked where it stands. Also "one folder for all" of K2 and D2 (R1), "Not in it: dragging on the picture" of K3 (R3), and the export window of Q1 (R6).
  1. **R1 Addresses and names.** New ids beside the old ones; changes and exports kept for each device; the address in `show`, `set`, `preview` and `export`, in the tools and in the skill. The website has its own copy of the devices and gets the new names there.
     - _Ids:_ the new ones are for people and agents. Files go on holding the old ones, so nothing that is saved changes, and every old id is still understood wherever a new one is. Captures of the iPhones with a notch (1170×2532, 1284×2778, 1242×2688, 1125×2436, 1080×2340, 828×1792) go to the iPhone Base Model, where less than 0.5 % of the screen stays empty.
     - _Changes from before_ count for every device that has none of its own yet. The first change on a device starts its own set. The project file keeps its version.
     - _Several kinds of device in one preset:_ nothing changes them any more, but what a project already has there stays, such as an iMac on White desk.
     - _Foldables until R4:_ one address stands for both layouts. The one that has captures is shown, and an angle above 90° picks the open one.
     - _Exports_ of mockups and films go to the folder of their device, also from commands without an address. One preset never deletes the files of another. Files that are in `exports/` already stay where they are.
     - _By command:_ `turn`, `lean`, `right` and `near` are what the panel will show, in degrees and centimetres. `moved` keeps its meaning. Keyframes and moving a device in a film are refused with the reason until the second half of R5.
     - **Done when** the same preset on two devices keeps two sets of changes and writes two files; projects saved by the released versions open and draw as before; and every old command and id still passes its test.
     - _Built 2026-12-24_, except the website's names: its text follows when 0.2.0 is released.
  2. **R2 Devices first.** Sidebar, path, Overview, the page of devices, the page of one device, and Device Sets. The old menus go. **Done when** any preset is at most four clicks from the project list, no menu in Mockups or Cinematics changes a device, and all of it works with the keyboard and at phone width. **Stop and show Harshal.**
     - _Built 2026-12-24._ `tests/e2e/browse.spec.ts` holds the three conditions. Light and dark follow the system, as in the prototype. Which preset a project had chosen before is left alone: what was open last is kept in the browser, and the Overview shows it.
     - _Left as it is:_ Assets is ordered by dragging as before and not yet grouped by device, kits keep their cards and their menus of devices, and the prototype's list of what an agent changed is in no step. Both halves of a foldable still have their own layout and captures behind the one hinge until R4.
     - The picture of the editor in the README is made anew after R6, when it stops changing.
  3. **R3 Handles on the canvas.** Move, turn and lean on the device itself, and a panel that follows the selection. Realistic mockups first; films follow with the timeline. **Done when** every device in every realistic mockup can be moved exactly as far as with the old sliders, Clay steps never shows more than 10 controls, and one undo takes back one drag.
     - _In it:_ realistic mockups. The device itself moves, a ring on the ground turns it and a knob above it leans it. Nothing selected: light, colours, devices. A device selected: its captures, its hinge, four numbers and a reset. Everything that can be dragged can also be done with arrow keys and by typing.
     - _Colours_ are named by what they paint (Backdrop, Floor, Wall, Blocks, Device, Words), and only those in use are there. In films too, as they share that part.
     - _Limits:_ the ones of K3, measured in the same place. A drag goes any way and not only along two sliders, so what stands in the way is known for the whole surface. A device slides along it and never jumps over it.
     - _Counted as controls:_ everything in the panel that can be clicked or typed in. The captures of the device are one, as they are as many as the project has.
     - _Not in it:_ the handle for the hinge, which stays a slider in the panel until R4; films, until R5; Portrait as the name of 4:5 and one canvas at a time for flat mockups, which go with the export sheet of R6. A device of a mockup cannot be switched off, as a studio scene has no such setting and nobody asked for it.
     - _Built 2026-12-24._ `packages/render/src/go.test.ts` pushes every device of every scene against its limits, and `tests/e2e/handles.spec.ts` holds the other two conditions. Compared with the old sliders once, all 90 pairs of scene and device reach at least as far; where another object ends the way it is up to 3 mm more, as the place is now found and no longer stepped to.
     - _Unlike the prototype:_ the knob is pulled down to lean a device back, the way its upper end goes. A colour is offered only where it is seen, so Black studio has none for its backdrop.
     - _Counted,_ Clay steps shows 7 to 9 controls in any light, and 9 with a device selected that plays a recording. With every capture on its own it is as many more as there are captures of that device.
     - _A foldable_ still keeps position and captures for each of its two layouts. "Reset this device" gives back both, and the angle.
  4. **R4 One hinge.** A foldable is one device in the data. The angle picks screen, capture and layout. Unfold opens from 0° in one take. **Done when** both phones open from 0 to 180° in one drag, by command and in a film; the tests that measure distances pass over the whole range; and ids ending in `-open` open as before. **Stop and show Harshal.**
     - _What there was:_ each foldable is two devices in the files (`android-fold` and `android-fold-open`, the same for `iphone-duo`), and each of its presets is two files that name each other in `otherScreen`: 7 films with Story and Poster, 4 realistic scenes and 4 flat mockups. `laidOut` in `packages/core/src/address.ts` picks one by the angle kept with the shut one (`OPENS` = 90), and `applyChangeAt` in `change.ts` goes over to the other. `filmOnOther` and `mockupOnOther` in `choose.ts` say what goes along: colours, light and words, but no position and no capture. Angles are limited per half in `packages/schema/src/devices.ts`: outer 0 to 150°, inner 40 to 180°.
     - _One take:_ `foldedAt` in `packages/render/src/fold.ts` faces the outer screen to the viewer when shut and the inner one when open, by a flag. At 90° that is a jump, so the phone has to turn from one to the other over some degrees, and the inner screen fades in between 84 and 96°. The prototype did it between 95 and 135°. Look at it at 80, 90, 100 and 130° in quick and in traced light before anything else is built on it.
     - _Handle:_ a knob at the free edge, in `apps/web/src/ui/Handles.tsx` beside those for turning and leaning. `marksOf` in `packages/render/src/marks.ts` has to give the free edge and the hinge. The slider in the panel becomes a number.
     - _If one capture is missing:_ with only an outer one the phone opens to 90° and stops, and the panel says which size to add. With only an inner one it starts at 90°.
     - _Presets that change:_ Unfold (`packages/films/data/fold-open.json`) starts at 45° with the inner screen on and is to start at 0°. Story for the open phone (`packages/films/stories/fold-story-open.json`) starts at 50°. Shut ones rest at 0° and open ones at 130 to 180°, so nothing else is near the switch.
     - **Settled with Harshal 2026-12-25,** after every one of its 23 films and scenes was measured from 0 to 180°, all phones alike and mixed, with captures either way up:
       1. _Two layouts stay, and the angle chooses._ The layout for the open phone is there as soon as any phone in the picture is past 90°. That the picture then changes at once while someone drags (blocks of Clay steps by 3.5 to 5 cm, the phone of Night by 14°) is accepted. Gliding from one to the other worked in the four realistic mockups only: Story, Cascade and the row of square ones cannot become one.
       2. _One position for each phone, used in both layouts._ A turn that someone sets keeps its number at every angle. A phone nobody touched takes the turn that each layout has for it. What older projects have in each layout stays until that phone is moved again; nothing is converted.
       3. _Phones of one picture may have different screens on._ What `applyChangeAt` refused is allowed. Cascade needs 5 mm more room for it.
       4. _At exactly 90° the outer screen is on, and from just past it the inner one._ With only an inner capture a phone starts at 91°. With only an outer one it opens to 90° and stops, and the panel says which size to add.
       5. _The screens fade into each other from 84 to 96° only while the hinge moves:_ in a film, or under a hand. At rest one screen is fully on. A capture that is alone never dims.
       6. _"Opens as before" cannot hold for phones that were saved partly open._ Upright ones look the same at 0° and from 130° on, lying ones at 0° and 180°. Between those the phone now stands the way the one movement has it. Among Harshal's own projects that is one film, Terraces, at 48° and 66°.
     - _Goes with it:_ just below 90° the outer screen looks away from the viewer and the inner one is still off, so Night shows no lit screen from about 60 to 90°. Store kits keep today's drawing and today's limits (outer 0 to 150°, inner 40 to 180°), as their phones face front. Films keep their format: a slot `inner.n` stands for `cover.n` as well, for a phone that opens on camera.
     - _Checks:_ `spacing.*` in `packages/render/src` measures at four angles of each half (`anglesFor` in `spacing.casts.ts`) and must cover 0 to 180°, with the turn at 90° as well. Projects saved by 0.1.0 and by this branch open as before.
     - _Built 2026-12-25._ The knob for the hinge is beside the free edge, and follows the hand from where that edge is when shut to where it is when flat. While it is held the set stays as it is, so a picture takes no longer than while turning. `tests/e2e/handles.spec.ts` opens a phone in one drag, and to 90° without an inner capture; `packages/render/src/hinges.casts.ts` has the angles, alike and mixed, that `spacing`, `faults`, `ends`, `stories` and `mockups` measure.
     - _In the files_ a foldable is still two devices, one for each screen, and each of its presets two, so nothing saved had to be converted. Everything that people and agents see has one.
     - _Presets that got more room_ for a phone at any angle: Cascade (open) and Terraces (both layouts) by 5 mm to 2 cm, the last view of Revolve and the shots of Poster in the tall size (2 to 4 % smaller), and the phones of From above (open) in the wide and square sizes (7 to 8 % smaller). Unfold and Story (open) start shut; in Story the phone is already half open when it comes into the picture. Whoever has a project with one of these sees that much of a change.
     - _Counted again,_ Clay steps shows 10 controls with a phone selected that plays a recording, one more than before as both screens have their captures. That is the limit of R3.
     - _In a simple mockup_ (flat colour) the hinge is a number and not a knob, as its devices are layers of a canvas.
  5. **R5 Timeline.** Scenes, screens, camera, devices and words. Values and times of both ends of each movement, saved in the project by scene and keyframe, and limits measured for each film. **Done when** every screen of every scene can be given its own capture, every film shows all its movements, no change can push a device through another one or a prop, a changed keyframe looks the same in the preview and in the exported file, and an agent can set the same keyframe by command.
     - _What there is:_ a scene of a film is a `Shot` in `packages/films/src/schema.ts`: a camera `from` and `to`, and for each device at most one movement in `moves` with `from`, `to`, `ease`, `start` and `end`. Position, rotation and hinge share it. So keyframes are the two ends of what is there, and the film format stays. `packages/films/src/time.ts` works out every moment. A project keeps nothing of it yet (`FilmDocument` in `packages/schema/src/index.ts`), and `NOT_AT` in `packages/core/src/change.ts` refuses `keys` and a capture for one scene, with the reason.
     - _Order:_ first the data, with the command and the limits, then the row of screens, then the keyframes. The first is what an agent needs, and can be tested without the interface.
     - _Saved_ by scene and by end, under the scene's id and never its number. So scenes can later be added, reordered and trimmed without a new format.
     - _By command,_ as the approved plan has it: `{"screens":{"two.phone":"budget.png"}}` and `{"keys":{"unfold.end":{"phone":{"fold":120}}}}`, at the address of the film. `show --json` gives the limits of each.
     - _Rows, from the top:_ scenes, screens, camera, one for each device, words. Every row lines up with the time. A bar says what moves (Turn, Lean, Move, Hinge) and its ends are the keyframes. Clicking one goes to that moment, and what is dragged on the picture then changes that keyframe only. The first version also moves the ends of a bar in time, which the prototype did not.
     - _Screens:_ what is chosen counts for that scene only, "Use in All Scenes" spreads it, and "Automatic" gives it back. A foldable that opens in a scene has two. Scenes share a capture today when they use the same slot, and `follows` takes over those of the scene before, so both have to be told apart from a choice of one's own.
     - _Panel:_ a screen, a keyframe (its numbers, and how it moves: Steady, Speeds up, Slows down, Smooth, Settles), the camera (orbit, height, zoom, roll), or with nothing selected light, colours, the devices of the scene with a switch each, and its words. Handles and panel are those of R3: `Handles.tsx`, `ScenePanel.tsx`, `standing.ts`. Films still use `Settings` in `Staged.tsx`.
     - _Limits,_ measured on 2026-12-25 over all films: looking whether one changed device goes into anything, over a whole scene, takes about 3 ms, and a whole film with every pair of devices at every frame 16 to 137 ms. So the limits hold while something is dragged. The steps between two looks go by how far a device gets, not by frames, or a quick one passes through something thin.
     - _Settled with Harshal, 2026-12-25:_
       1. _A device that stands still in a scene_ (70 of 146 times that one is seen) can be moved too, which moves it for that whole scene. "Add Movement" gives it a start and an end.
       2. _Where a film runs on without a cut_ (the stories, Glide and Drift) the end of one scene and the start of the next are one keyframe, for the camera and the devices. A device then stays as it was left until the next cut, or its own next keyframe. Otherwise a change would make it jump.
       3. _What stands on something_ stays on it and keeps its foot down when it leans. What is in the air is free until it touches something. Turning is free. The camera stays above the floor, in front of the backdrop and out of things. If a device that is chosen later no longer fits a keyframe, that goes back to the nearest place that is free, and the panel says so.
       4. _The camera_ is changed for all three canvases at once: by the same angle, and closer by the same part. The numbers are those of the canvas on show, and by command those of the wide one.
       5. _Screens:_ a choice for one scene lies over the one for the whole film, so what is saved looks the same. A recording that was chosen for a scene starts with it, and runs on where the next scene shows it too. A scene that a story leaves out for want of a capture is an empty cell, to be filled.
       6. _Up and Spin_ are numbers in the panel, without handles: Hero, Podium, the stories and the posters move that way.
       7. _A phone that opens past 90° in one scene_ gives the whole film the layout for open phones, as the hinge of the whole film does. In the layout for shut ones it would reach past the sides of the tall picture by up to 70 %.
       8. _Not in it:_ how long a scene is, their order, new scenes, when words come and go, and more than two keyframes in a movement. Words have a row, and clicking it leads to their text.
     - _Harshal has seen the row of screens_ (2026-12-25) and wants the rest without a stop in between: "keep working until the last (6th one) is completed". So both this step and R6 were shown at the end of R6.
     - _Where it is kept:_ captures of one scene beside those of the film, in `cinematics.slots`, under `scene.device`. Everything else in a document of its own, `timeline`, one entry for each keyframe with only the numbers that were changed: angles and places as the difference from the preset, the hinge as its angle, zoom as a ratio. Both layouts of a foldable share them. 0.1.0 opens such a project, shows its films without them and keeps them (tried on a copy with its own code). The project file keeps its version.
     - _Built, the first half (2026-12-25):_ what each scene shows is worked out in `packages/core/src/timeline.ts`, which the rows (`Timeline.tsx`, `FilmScreen.tsx`) and the command (`perscene.ts`) both use. `show` lists the scenes with the names that `screens` and `starts` take: `close.phone` for one scene, `phone` for all of them, `phone.1` for the film as before.
     - _Changed on the way:_ the panel of a film no longer lists its screens, as the cells have taken that over. Save Frame, meant for R6, stands beside the time already, because the panel it was in is gone. A device is called by what stands in its place: an iPad in Hero is the tablet.
     - _Built, the second half (2026-12-25):_ keyframes kept as differences (`keys.ts`), the change by command and what `show` says of it (`moves.ts`), the limits (`packages/render/src/limits.ts`), what the rows show (`rows.ts`), and the editor: `Movements` in `Timeline.tsx`, `Movement.tsx` for the numbers, `CameraHold.tsx` for the camera and `keyframes.ts`, which all changes go through. The ring and the knobs are those of R3.
     - _How the limits work:_ a project keeps what was asked for, and `fit` brings back what does not fit when the film is drawn, for the screen and the file alike. So a capture of another shape or another device never needs the project to be repaired. By hand and by number one gets no further than there is room, so there is nothing to bring back; a film that is saved as one's own keeps it as it is drawn. What touches in the preset may go on touching.
     - _Changed on the way:_ a device is switched on by the "+" in its row and off in its own panel, rather than by a list of switches when nothing is selected: the row already shows in which scenes it is. Screen and Movement are two sides of one panel. A keyframe is dragged in time in its row, and only for devices, as the camera takes its whole scene in the film format.
     - _"Done when", and where each is tested:_ captures for every screen (`timeline.spec.ts`), a bar for all that moves, frame by frame, in every film (`rows.test.ts`), nothing through anything after random changes to every film and after what a hand leaves behind (`limits.*.test.ts`), the preview against the last frame of an exported MP4 (`keyframes.spec.ts`), and the same keyframe by command (`cli.spec.ts`).
     - _In front of the user:_ the preview plays while the light waits. A keyframe looks the same in the preview and in the file because both come from the same `Shot`; a test compares one frame of each.
  6. **R6 Export sheet and Exports page.** One sheet for kits, mockups and films, and one page for what is running. **Done when** the three old windows are gone, the time shown is within a fifth of the time taken, and leaving the page does not stop an export. **Stop and show Harshal.**
     - _What there is:_ films and realistic mockups ask in `ExportDialog.tsx` and end in `ExportResult` of `parts.tsx`; kits and flat mockups are written at once from `Editor.tsx` and `Kits.tsx` and end in the same result. The work itself is in `exportFilm.ts` and `exportKit.ts`, which the hidden page for commands uses too (`apps/web/src/hidden.ts`), so change what asks and what shows, and leave what draws. How long it takes is in `packages/core/src/pace.ts`, and what can be chosen in `quality.ts`.
     - _The sheet:_ what, which canvases, which quality (Quick, Standard, High, Best, the rest under Custom), how long, and the folder it goes to. Kits choose nothing, as their stores set the sizes. From inside a preset it takes that one, from the page of a device all of its presets.
     - _Exports_ is a page in the sidebar: what is running, with its progress and a way to stop it, and what is finished, with a link to the file. An export goes on while one works elsewhere, so it belongs to the app and no longer to the page that started it. Today the editor is held meanwhile, because both need the graphics card: `inTurn` in `film.worker.ts` puts one behind the other. Pictures for the screen have to come between those of an export, and an export must draw the project as it was when it was started.
     - _Leaving the page_ means another page of the app. Whether an export also survives closing the window is to be settled first: the browser draws it, so that would need the hidden browser that commands use.
     - _Settled before the code (2026-12-25):_
       - Closing the window ends an export, and the browser asks first. To survive that, the hidden browser would have to draw for the editor too, which is a step of its own. An export that has to run without a window is what the command is for.
       - Films and realistic mockups are exported by a second drawing thread with files of its own. Measured on an RTX 4080 while a film is traced beside it: a picture for the editor takes 11 ms, as it does alone, and the export is less than one percent slower, in 1080p and in 4K. One thread for both would lose the captures of a running export as soon as another project is opened, and trace every resting picture again.
       - Two queues: films and realistic mockups one after another, and kits and flat mockups beside them, as they do not wait for a film that takes an hour.
       - The time is found out by timing a few pictures of the film itself while the sheet is open, along the way that an export takes. Real light at 720p with 8 and with 24 samples says what a picture and what a sample costs; that holds for any size, canvas and number of samples.
       - 4:5 is called Portrait in mockups. Films are 9:16 and stay Tall. Both are `tall` for commands, which also understand `portrait`.
     - _Also here:_ the canvas is chosen above the picture and nowhere else; 4:5 is called Portrait, and `--format tall` goes on working; flat mockups show one canvas at a time; "Save Frame" stands beside the time of a film.
     - _With it,_ as the interface stops changing: the README's picture of the editor anew, `docs/editor.md` and the skill read once from start to end, and the new device names on the website, which go out with 0.2.0.
     - _Built and shown to Harshal (2026-12-25):_ `ExportSheet.tsx` asks and `Exports.tsx` shows, with `ExportsNow.tsx` for the progress in the sidebar. What runs is kept in `apps/web/src/exports.ts`, apart from the project that is open: each export holds the project as it was, what is to be drawn and the folder. `exportFilm.ts` and `exportKit.ts` do the work, for the editor and for the command. `ExportDialog.tsx`, `ExportResult` and the holding of the editor are gone.
     - _Changed on the way:_ which canvases are left out is one choice for all films and one for all mockups of a project, as the sheet can be about several presets. Kits show small pictures of all that will be written in the sheet, as there is nothing else to see there. Finished files stand on the page as pictures, with "New" on what nobody has looked at. An export of another project is told of on the page until it was seen. Save Frame writes to the same folder and says so.
     - _The time that is said,_ against what it took, from the sheet on an RTX 4080 SUPER: Hero in simple light 30 and 32 to 33 seconds, later that day 40 and 47, Poster 70 and 76, Story 120 and 131, two photographed mockups 55 and 52 to 53, all 24 pictures of the mockups for one phone 3 min 30 s and 3 min 18 s; by command a film in real light and Full HD 392 and 441. So it is up to 14 % off. The first count from the sheet was 25 % off, and rightly so: the small live picture, taken from the film's canvas once a second, made every frame after it a quarter slower. Drawn on a canvas of its own it costs nothing, and exports from the editor are that much faster than before. Nothing is timed while another export runs, as both would be slower for it; the time is then said once the export has begun.
     - _"Done when", and where each is tested:_ the project as it was when it started, going on beside other work and in another project, one after another, stopping, and all presets of a device (`exports.spec.ts`); what the time is worked out from (`pace.test.ts`). The times themselves were measured by hand, as they depend on the computer.
     - _Where Apple's note stands:_ on the page of an Apple device, in the sheet also for several presets at once, and on the Exports page for as long as the files are there, worked out from what they show and not from what the last export said.
     - _Not in it:_ an export that goes on after the window is closed. The browser asks before it closes.
  7. **R7 Free keyframes.** Own rows for position, rotation and hinge, with any number of keyframes. Only if Harshal has used the timeline on a real film and asks for more.
  - _After that, not now:_ cinematics grow into a small video editor for device films only.
- **S Current devices, and one rule for all screenshots (Harshal, 2026-12-25; release 0.3.0; issue 12, which has the reasons, the sources and the measures):** a screenshot from one phone works on every phone, and likewise for tablets and laptops, without ever looking stretched. And the devices are the ones on sale: 25 to choose from instead of 15.
  - _Decided by Harshal:_ phones and tablets only from Samsung (S series, Tab S), Apple and Google; laptops only from Apple and Microsoft (Surface), and one from Samsung; the Dell monitor stays, the Dell and Razer laptops go. Models that look alike share one drawing, scaled where the size differs. That a screenshot looks less perfect than one taken on that device is accepted.
  - _The rule:_ every screen has a smallest and a largest width / height that it takes. A capture inside this range can be used there, whatever device it came from; its pixels do not matter. Width and height are always scaled by the same amount. Up to 5% off, it fills the screen and the rest is trimmed. Further off, it is shown whole, with bars in the colour of its own edge. Outside the range it is not offered, and the app says which shape is needed. The file itself is never changed. "Whole" or "Fill" can be chosen for each.

    | Screens, held upright (computers and wide inner screens as they stand) | Takes from – to |
    | ---------------------------------------------------------------------- | --------------- |
    | All phones, and the outer screen of the tall foldables                 | 0.42 – 0.57     |
    | Outer screen of the wide foldables                                     | 0.60 – 0.72     |
    | Inner screen of the tall foldables                                     | 0.85 – 1.05     |
    | Inner screen of the wide foldables                                     | 1.25 – 1.50     |
    | Tablets                                                                | 0.60 – 0.80     |
    | Laptops                                                                | 1.45 – 1.80     |
    | iMac, monitor                                                          | 1.45 – 1.90     |
    | Browser window                                                         | any             |

  - _What is chosen by itself,_ the first of these that there is: the capture picked by hand for this place; one taken on this device; one inside the range from the same kind of device and the same platform, the closest in shape first; the same from the other platform, in mockups and films only; none, with a blank screen that names the shape it needs. A capture from another kind of device, such as an iPad's on the Duo, can be picked by hand and is never put there by itself, as some different devices have the same shape.
  - _What stays strict:_ an Android capture never goes into the App Store kit, nor an iPhone's into the Play kit. The stores' sizes and limits stay exact. A phone's capture is never offered for a tablet.
  - Each step can be merged on its own, in this order. **Stop and show Harshal after S3, S5 and S6.**
  - **Status, 2026-12-26: S1 to S4 are built and merged. S5 (tablets) is next and waits: Harshal wants it another time, so start it only when asked.** S6 to S8 are not started, and 0.3.0 is not released. One question is open: whether phones on marble should tip (see S4).
  1. **S1 One record per device.** Everything about a device stands in one place, `DEVICES` in `packages/schema/src/devices.ts`: names, platform, kind, size family, place on the list, screen, other sizes known to come from it, its drawing, colours and camera, and whether it is still offered. The drawing (`.glb`) and its measures stay as the Blender script writes them. **Done when** nothing looks different, no rule names a device in the code, and a test fails when a record lacks something.
     - _Built 2026-12-26._ Of 0.2.0 and this, 3,708 answers about devices, 10,560 planned pictures and films, and 54 drawings of all models from three sides are the same. The scale of a drawing and the range of a screen join the record with the steps that use them (S5, S2). `devices.test.ts` holds what a record must have, and that no rule names a device; `apps` had none. A new device still has to be put in the lists of the kits it belongs in, which are data, and a test says where it is missing.
  2. **S2 Ranges.** **Done when** one set of phone captures fills every phone in every mockup and film, the two wide foldables share theirs, no tablet capture lands on a foldable or a laptop by itself, projects from before keep the captures they show, and stores still refuse the other platform.
     - _Built 2026-12-26._ `takes` stands in each record, and `takesShape`, `fitsOn` and `capturesOn` in `packages/core/src/devices.ts` are the whole rule. Of 0.2.0 and this, 10,560 planned pictures and films were compared: no place that showed a capture shows another one, 4,465 places that were empty are filled, and the default film, mockup and scene of a product are the same. `ranges.test.ts` holds the "Done when".
     - _What a device borrows_ comes from one other device, the closest of its kind, as two of them often have the same pages. The page of a device and `list` say whose captures it shows. Presets with captures of their own device still come first in every list, then those that borrow, then those that lack something.
     - _A pick from before_ was made for one device but saved for all. Where another device has captures of its own, it goes on showing those. One case changes: if someone picked a capture and later put another device in the same preset with `use`, which only commands do, the picked one is now seen there, as it comes first in the rule.
     - _Found on the way:_ a capture of the other system on a phone or tablet gets a note in mockups and films. A file that is dropped on a device is for it only if its screen takes the shape: a 9:16 one that is dropped on a tablet is a phone's now, and a 16:10 one that is dropped on an open foldable is a tablet's.
  3. **S3 Trim or bars.** One function decides it for flat pictures, 3D, films and recordings, and the marks of taps move with it. The app says when a capture is drawn clearly larger than it is, and never refuses. **Done when** a test with circles proves that nothing is stretched on any device, flat, in 3D and in films, and the preview equals the exported file. **Stop and show Harshal:** one Galaxy S26 capture on every phone.
     - _Built 2026-12-26._ `placeOn` in `packages/render/src/whole.ts` is the one function: within 5% of the screen's shape a capture fills it and is trimmed, otherwise it is whole with bars. `circles.spec.ts` draws circles on every device, flat, in 3D and in films, and measures them; `devices.test.ts` has every size on every device in numbers. Of S2 and this, the same capture is on every screen of 10,560 planned pictures and films. Mockups in 3D with a device's own capture are the same to the last pixel, but for the two MacBooks, where it now keeps its own pixels and is a little sharper. In films, and on the phone that is drawn flat, letters move by a fraction of a pixel: the picture on a screen has whole pixels, and a capture used to be stretched by up to 0.03% to match them. `placeOn` keeps its shape instead.
     - _The strips_ beside a capture go on in the colours of its outermost 0.3%. Until 0.2.0 it was 1%, which reached the clock and the battery of a phone and left faint marks.
     - _By hand:_ each screenshot and recording has a choice on the Assets page, and `fit` in `captures` for agents: by its shape, always whole, or always filling the screen. The last one may trim far more than 5%, as someone asked for it. Without a device's frame a capture is always whole.
     - _Taps_ are places on the capture, and stay on what is tapped however it lies, also while pages change.
     - _Drawn larger than it is:_ a note from 1.5 times on, in the editor, in the export sheet, in what an export says and in `check`, which now opens the hidden browser for a film without words too, and goes on without the note where there is none. Pictures of kits and simple mockups are estimated when they are planned; films and realistic mockups are measured in the sizes they are exported in. Captures from phones, tablets and laptops in the usual sizes never get it in kits, in mockups or in films at 1080p. A browser window of 1440 × 900 does in the film “Windows”, where it is 1.9 times as large. In 4K one film file in six has a close-up that does: “Hero”, “Glide”, “Steps” and some of those for foldables.
  4. **S4 Phones:** Galaxy S26, iPhone Air, and the iPhone 17e back on the list. **Done when** each was looked at from every side and in every phone preset.
     - _Built 2026-12-26._ “Samsung Base Style” (`samsung-base`) and “iPhone Air Model” (`iphone-air`) are new drawings. “iPhone Notch Model” (`iphone-notch`, the 17e) is offered again. Each was looked at from eight sides, in the 8 mockups for phones and the 4 with several devices, in the 9 films with a phone, and in all 18 templates of the Play kit or all 15 of the App Store kit. Of S3 and this, 12,104 planned pictures and films are the same for the devices that were there before.
     - _Sizes that moved:_ 1260 × 2736 to the iPhone Air. 1170 × 2532 and those of older iPhones with a notch (1284 × 2778, 1242 × 2688, 1125 × 2436, 1080 × 2340, 828 × 1792) to the iPhone Notch Model. 1080 × 2340 from Android to the Samsung Base. 1440 × 3120 stays with the Samsung Ultra. The larger S26 has it too.
     - _Projects from before_ keep the device that each capture was saved with. With captures in exactly the sizes that moved, as 0.1.0 and 0.2.0 saved them, 9,480 plans are the same as before. A new capture joins those of its size where all of them are for another device, so an iPhone 17 set of 1170 × 2532 stays one set. It goes by its size again once one of them does, or when it is dropped on that very device.
     - _Where the measures come from:_ sizes, resolution and pixel density from the makers' own pages for the [iPhone Air](https://www.apple.com/iphone-air/specs/), the [iPhone 17e](https://support.apple.com/en-us/126470) and the [Galaxy S26](https://www.samsung.com/latin_en/smartphones/galaxy-s26/specs/). Where cameras, buttons and holes sit is judged from photos by reviewers and from iFixit's guide. No picture, file or drawing of a maker was used.
     - _The tools for agents_ list the devices once, in `captures`, and refer to that elsewhere. The list that each session carries has 17,557 characters with the new phones. It would have had 18,130, and its limit is 18,000.
     - _Test times:_ the ten slowest files of unit tests take 5 to 16% longer with three more phones, measured one after the other on a computer that was also doing something else.
     - _Found on the way, not changed:_ a phone that lies on its back rests on its cameras, and its lower end hovers over the stone: 2.2 mm for the iPhone Notch Model, 4.3 for the iPhone Pro, 5.5 for the iPhone Air. A real one tips until both touch. That is about 2 degrees for the Air, and would change “On marble” for every phone, so Harshal decides.
  5. **S5 Tablets:** iPad 11, then iPad mini and Tab S12 Ultra, each at its real size beside the others. The 13-inch iPad stays as it is. **Done when** all tablet presets were looked at with each, and nothing touches or floats. **Stop and show Harshal.**
  6. **S6 Laptops:** Galaxy Book6, to which 9 films and scenes, 3 mockups and 43 store templates move; then the Dell and Razer laptops are hidden and not deleted, so projects open as before. Then Surface Laptop, Surface Pro and MacBook Neo. **Stop and show Harshal.**
  7. **S7 Tall foldables:** Pixel Fold and Samsung Fold8 Ultra together. Presets that do not suit them do not offer them.
  8. **S8 Skill, docs and website.** The skill is installed from `main` while people have the last release, so it says nothing of this before 0.3.0 is out. The skill of T1 (`real-kits-skill`) is merged then too.
  - _Sizes from web searches are to be checked on the makers' own pages before a device is drawn._ The list is in the issue.
- **W1 Web version (issue 11, on the branch `web-version`):** kits in the browser, with nothing to install, at `https://storelit.github.io/storelit/`. What was decided is at the top of this section.
  - _One codebase._ `vite build --mode web` takes `x.web.ts` where there is one beside `x.ts`, and `tsc` follows the same files with `moduleSuffixes`. So what only the desktop has is not in the web build, rather than hidden in it, and calling it there is a type error. `isWeb` is for words and links only.
  - _Storage:_ projects, their files, exports and own templates are all in IndexedDB. The first version of the app had the files in OPFS. Here deleting a project and the files that no other project uses has to be one step, or a file that another tab is just adding could go with them. OPFS is also missing in Firefox's private windows, and Safari could not write to it from a page for a long time.
  - _Export:_ `exportKit.ts` draws, checks and writes as on the desktop, only into the browser's storage. Once all kits of one export are written they are downloaded as one ZIP. So the Exports page works as it does, also after a reload, and can give the ZIP again.
  - _Publishing:_ `pages.yml` puts it at that address, from `main` or from a release, only when it is started by hand (Harshal, 2026-12-26).
  - _Checked (2026-12-26):_ `pnpm test:web` serves the built files under `/storelit/` in Chromium and Firefox and compares every file of the ZIP with what the desktop app writes there. The policy in the page does not cover its worker, so the tests also watch what the worker asks for. Safari was not tried. See `docs/browser-support.md`.
  - **Done when** the list in the issue is ticked. **Stop and show Harshal** before anything is published.
- **T1 Kits that feel real (Harshal, 2026-12-26: "we need more creative templates, current templates for all the kits are very bland … Kits that feel real not just a phone + text on random abstract SVG background. Also we need to upgrade skill so that Agent can properly take screenshots, properly craete app specific templates based on app's own UX kit … Our templates are just starting point but that does not mean they are supposed to be that generic and bland"), on the branch `real-kits`:** the store kits get what the realistic mockups have, and an agent makes a template for the one app it works on.
  - _What was wrong:_ a template could only place devices, words, the logo and flat shapes. So all of them are a phone, a headline and a shape, and an agent could change four colours. Nothing of the app but its screenshots could be in a picture.
  - _Sets:_ photographed scenery behind and in front of the devices: dunes, plaster rooms, cut paper, a table seen from above, a hall with lights, balloons, leaves, a lake, a window. We build and light them ourselves in Blender (`scripts/sets/`), without any downloaded model, picture or light. One set is as wide as eight phone pictures, so a row of store pictures is one place that goes on from picture to picture.
  - _Any palette:_ a set is not stored in colours. It is stored as how much light falls on what is painted `ground`, `accent`, `alt`, white and `ink`, and the theme's colours are laid in when a picture is drawn. So the same photograph is lit in the colours of any brand.
  - _Baked, not traced:_ kits must also be drawn in the web version and without a graphics card, so nothing is traced while a kit is made. A set is a picture file of ours. Devices stay layers that can be moved and exchanged, with a shadow that goes with them.
  - _Things:_ single objects of the same kind (a paper sign, a ball, a star, a drop, a map pin …), each with its shadow, to place anywhere.
  - _The app's own material:_ a new kind of file, `art`: a card or button of the app, an illustration, an icon. A template of one's own places it by name. A piece that was cut from a screenshot (`storelit cut`) knows where it was, so any template can lift it off the screen, larger, right above its place.
  - _"Screenshots stay in one piece" holds:_ a screen on a device is still whole. A lifted piece is a file of its own and stands beside or above the whole screen that it is from, never instead of it. Harshal saw it and agreed (2026-12-26).
  - _Words:_ `*one word*` of a headline can stand out. How it does is up to the template.
  - _Templates:_ eleven designs (`packages/templates/designs/`), first in the list of every kit. A design is a short file without sizes, which `layOut` turns into the template of any kit when the app starts, so there are no files for each kit. The old templates stay behind them, as saved projects use them. A project that has chosen a template keeps it. One that never chose shows the first, which is now Dunes. Harshal agreed (2026-12-26).
  - _A design of one's own:_ `storelit template save` takes a design and saves a template for every kit. With `row`, the product's own drawing runs along all pictures in place of a set.
  - _The skill:_ reads how the app is designed, takes better captures and pieces of the interface, and makes a design for that app as the usual way, not as the last resort (`design.md`). The picture is judged against a list, and made again.
  - _Built 2026-12-26:_ nine sets and 39 things, eleven designs in each of the eleven kits, `art`, `cut`, `*word*`, designs of one's own, and the skill. Tried with three made-up apps (Loam, Halfpace, Penmark), each with a design of its own, its own drawings and pieces of its screens. Long names, one screenshot, plain and dark captures and small sizes were looked at for every design.
  - _Known limits:_ in the editor pieces can be moved and hidden, but cutting one is a command (`storelit cut`). Headlines use the bundled fonts.
  - Not in it: hands and people (ask first), the app's own font (point 5 of "Next"), sets made by users.
  - **Done when** every kit has new templates that hold up at full size beside the realistic mockups, in light and dark palettes and with awkward captures; every file keeps to the store's limits; the web version writes the same files; an agent with only the skill makes a kit for an app that could not be any other app's; and each point has a test. **Stop and show Harshal.**
  - **Status, 2026-12-26:** shown to Harshal ("Looks good. We keep building and 0.3.0 will get it"), so it is released with S. The skill must not reach `main` before that, as `/storelit` is read from `main` and installs the last release. It therefore waits on a branch of its own, `real-kits-skill`, to be merged with S8 when 0.3.0 comes out. Still open: an agent that has nothing but the skill.
- **Next (proposed 2026-12-23; Harshal picks, each is a milestone of its own):**
  1. _SVG logos._ Now G1.
  2. _Labels on pictures:_ "Before" and "After" on two windows, and a short line above the headline. The extension's present pictures have both, templates have no place for them. With it, a part of a headline in another colour or weight (AppShots).
  3. _Languages:_ a translation under each headline and the line below it, and one export folder for each language. The nine bundled font packages all write Western and Central European languages and Turkish; Inter and JetBrains Mono also Russian and Greek, Nunito and Unbounded also Russian. `apps/web/src/worker/fonts.ts` loads only the Latin files, so the others must be added there. Hindi, Japanese, Chinese, Korean and Arabic need new fonts: ask first.
  4. _App Store preview videos_ (section 12), trimmed from a real recording, without devices.
  5. _Own fonts and brand colours_ for all projects.
  6. _Listing preview:_ the pictures as they would look on the store's page. With it, the listing's texts, checked for length and for words that are there twice (AppShots).
  7. _Films:_ zooms into a part of a screen, and taps set in the editor or read from the agent's own recording script (Previewed, Screen Studio). Sound needs a new package: ask first. Words that move are L1.
  8. _More kits,_ such as Shopify, WordPress, Slack or Figma, each from its official page.
  9. _Films for other tools:_ without a background, as WebM or as a row of PNG files (Previewed). WebM would also serve browsers that cannot write MP4.
  10. _App pictures on their side_ for phones, for games and video apps (AppShots).
  11. _Looks:_ backgrounds of soft blended colours (AppShots), and devices in one plain colour in kits and mockups (Previewed).
  - Suggested order after J1: languages (3) first, since the big stores show each country its own pictures, and an agent can write the translations here without any service. Then labels (2), films for other tools (9), the listing (6), films (7), and the others.
  - Still open: whether the App Store template "No device" stays now that devices can be switched off, a larger logo for the extension, and trials on macOS and Windows.

## 1. What we are building

A developer creates a project, adds screenshots, recordings and a logo once, and gets a finished, matching set of store images for the stores they ship to. Everything runs on their machine. No account, no server, no upload.

It is not a design editor. Layouts are fixed and good-looking. The user changes content, not design.

### MVP scope

| In                                                       | Out for now (section 12)                         |
| -------------------------------------------------------- | ------------------------------------------------ |
| Google Play: icon, feature graphic, phone screenshots    | Tablets, foldables, Wear, TV, Auto, XR           |
| Chrome Web Store: icon, screenshots, small tile, marquee | Edge, Opera                                      |
| Firefox Add-ons: icons, screenshots                      |                                                  |
| Apple App Store: iPhone and iPad screenshots             | iPhone Duo, Mac, Watch, TV, Vision, app previews |
| 2D layouts, and 3D still images                          | 3D video and MP4 export                          |
| Storing recordings and grabbing a still from them        | Placing recordings inside devices                |
| Browser app                                              | Desktop app, CLI                                 |

Video waits because no MVP store accepts a 3D video as a direct upload: Play and Chrome take YouTube links, Firefox lists no video, and Apple wants footage from inside the app. The renderer is still built so that video can be added without a rewrite (section 7).

### The MVP works if

1. A new user gets from an empty project to a downloaded ZIP in under 5 minutes, with 5 screenshots and a logo.
2. Every file in the ZIP passes its store's written format rules, checked automatically by reading the exported file back.
3. Harshal would use the output for his own release without opening another design tool.

Number 3 decides whether it is worth continuing. Test it with the GTA 6 spoiler extension, which needs both the Chrome and Firefox kits.

## 2. User flow

1. **Create.** Name, one-line tagline, and where it ships: Android, iPhone, iPad, Chrome, Firefox (choose any).
2. **Add assets.** One drop zone for everything. The app reads dimensions and guesses what each file is (logo, phone, tablet or desktop screenshot, recording). The user corrects wrong guesses. Brand colours are suggested from the logo.
3. **Order the shots.** One ordered list per screen type (phone, tablet, desktop). Each shot is a screenshot plus a headline and optional subline. The stores that use that screen type all read from this list.
4. **See the kit.** Every image for the chosen stores, already filled in. Nothing is shown for stores they did not choose. A Chrome project never mentions Android.
5. **Adjust.** Switch the style for the whole kit. On a single image: drop in another asset, edit text, move the crop, pick another layout, reset.
6. **Export.** Problems are listed first. Then one ZIP, a folder per store, files named in upload order.

Replacing a screenshot in the library updates every image that uses it.

## 3. Main decisions

| Question                    | Decision                                                                  | Why                                                                                                                                                                |
| --------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 3D engine                   | **Three.js**, plain `WebGLRenderer`                                       | MIT, runs in the browser, enough for product shots. Blender would mean a large install or a server.                                                                |
| React wrapper for 3D        | **No React Three Fiber**                                                  | Scenes are fixed presets, and export must render exact frames outside the UI. Plain Three.js is simpler for that and avoids tying us to R3F's React version range. |
| What draws the final images | **Our own small renderer on Canvas 2D**                                   | Layouts need about six node types. The same code draws preview and export, and it runs in a worker.                                                                |
| Konva or Fabric             | **Not in the MVP**                                                        | They are for interactive editing. If free positioning is added later, use Konva as an overlay for handles; the renderer stays the same.                            |
| HTML/CSS to image           | **No**                                                                    | Results vary by browser, and reliable export needs a headless browser.                                                                                             |
| How 2D and 3D combine       | 3D renders to a transparent image that becomes one layer in the 2D layout | One pipeline, one export path.                                                                                                                                     |
| Where data lives            | **IndexedDB** for records, **OPFS** for files                             | Section 5.                                                                                                                                                         |
| App form                    | **Static web app, browser first**                                         | No install. System webviews differ in video encoding support, so choose a desktop shell only after testing it.                                                     |
| Server                      | **None**                                                                  | Promise: nothing leaves the machine.                                                                                                                               |

## 4. Libraries

Versions and licences were read from npm on 22 December 2026. Use these or newer compatible ones, and commit the lockfile.

| Package                                                                                                                         | Version                | Licence           | Used for                                             |
| ------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ----------------- | ---------------------------------------------------- |
| typescript                                                                                                                      | 7.1.2                  | Apache-2.0        | Language, strict mode                                |
| react, react-dom                                                                                                                | 19.3.1 (react checked) | MIT               | UI only                                              |
| vite                                                                                                                            | 8.4.5                  | MIT               | Build and dev server                                 |
| tailwindcss                                                                                                                     | 4.3.5                  | MIT               | UI styling                                           |
| zustand                                                                                                                         | 5.1.1                  | MIT               | UI state                                             |
| zod                                                                                                                             | 4.6.7                  | MIT               | Schemas for projects, templates and store specs      |
| dexie                                                                                                                           | 4.4.7                  | Apache-2.0        | IndexedDB                                            |
| three                                                                                                                           | 0.188.0                | MIT               | 3D stills                                            |
| three-gpu-pathtracer, three-mesh-bvh                                                                                            | 0.0.31, 0.10.1         | MIT               | Traced light (added 2026-12-22, approved)            |
| oidn-webgpu                                                                                                                     | 0.7.1                  | MIT               | Cleaning traced frames (added 2026-12-22)            |
| comlink                                                                                                                         | 4.4.2                  | Apache-2.0        | Calling the render worker                            |
| fflate                                                                                                                          | 0.8.4                  | MIT               | ZIP, and compression inside our PNG writer           |
| @fontsource-variable/inter                                                                                                      | 5.3.2                  | OFL-1.1           | Default font, bundled                                |
| @fontsource-variable/fraunces, newsreader, big-shoulders, bricolage-grotesque, space-grotesk, unbounded, nunito, jetbrains-mono | 5.3.x                  | OFL-1.1           | Headline fonts, bundled (added 2026-12-22, approved) |
| vitest                                                                                                                          | 5.1.2                  | MIT               | Unit tests                                           |
| @playwright/test                                                                                                                | 1.66.1                 | Apache-2.0        | Browser and image tests                              |
| @biomejs/biome                                                                                                                  | 2.6.11                 | MIT or Apache-2.0 | Lint and format                                      |
| pnpm                                                                                                                            | 12.30.1                | MIT               | Workspaces                                           |
| @types/react, @types/react-dom, @types/three                                                                                    | latest                 | MIT               | Type definitions (added 2026-12-22, approved)        |
| @tailwindcss/vite                                                                                                               | 4.3.5                  | MIT               | Tailwind build plugin (added 2026-12-22, approved)   |
| @vitejs/plugin-react                                                                                                            | 6.x                    | MIT               | React fast refresh (added 2026-12-22, approved)      |

Video phase only: `mediabunny` 1.66.8 and `@mediabunny/aac-encoder` 1.66.8 (both MPL-2.0).

Not needed: a router (four screens, use the URL hash), a component library, a drag-and-drop library (native drag and drop, plus tap to pick for touch and keyboard).

## 5. Storage

- **IndexedDB through Dexie:** projects, asset records, shots, kit items, settings.
- **OPFS (the browser's private file system):** original files, named by SHA-256 hash, so duplicates are stored once.
- All file access goes through a `BlobStore` interface with `put`, `get`, `delete` and `usage`. A desktop app or a real project folder can replace OPFS later without touching anything else.
- Originals are never modified. Thumbnails and renders are cache and can be rebuilt.
- Call `navigator.storage.persist()` after the first import, and show the result and space used in settings.
- Browser storage can still be cleared by the user or the browser. So **project backup is an MVP feature**: export and import one `.storelit.zip` holding `project.json` and the original files. Remind the user after the first export.
- Every record has a `schemaVersion`. Every schema change ships with a migration and a test that opens an old backup.
- Deleting an asset that is in use lists where it is used and asks first. Unreferenced files are cleaned up on project open.

### Data model

```ts
type Platform = 'android' | 'iphone' | 'ipad' | 'chrome' | 'firefox'
type Surface = 'phone' | 'tablet' | 'desktop'
type Localized = Record<string, string> // { en: '…' }; MVP UI edits 'en' only

interface Project {
  id: string
  schemaVersion: number
  name: string
  tagline: Localized
  platforms: Platform[]
  brand: { primary: string; accent: string; logoAssetId?: string }
  styleId: string
}

interface Asset {
  id: string
  projectId: string
  kind: 'logo' | 'screenshot' | 'recording'
  surface?: Surface
  platform?: Platform // guessed, user can correct
  fileHash: string // replacing a file changes only this
  name: string
  mime: string
  width: number
  height: number
  durationMs?: number
}

interface Shot {
  id: string
  projectId: string
  surface: Surface
  order: number
  headline: Localized
  subline?: Localized
  // One screenshot per platform: an Android screen must not appear in an App Store image
  assets: { platform?: Platform; assetId: string; focus: { x: number; y: number } }[]
}

interface KitItem {
  id: string
  projectId: string
  outputId: string // 'google-play/feature-graphic'
  shotId?: string
  layoutId: string
  enabled: boolean
  overrides: { headline?: Localized; subline?: Localized; assetId?: string; focus?: { x: number; y: number } }
}
```

Overrides hold only what the user changed. Everything else follows the project, so later changes still reach the image.

## 6. Repository

```
apps/web/              React app: screens, state, drop zones
packages/schema/       zod schemas, types, migrations
packages/store-specs/  one JSON file per store + validator
packages/templates/    styles and layouts as JSON + preview images
packages/render/       layout engine, Canvas 2D drawing, Three.js scenes
packages/export/       PNG writer, file checks, ZIP
fixtures/              sample projects and screenshots we own
```

Rules:

- `render`, `export`, `schema` and `store-specs` never import React or touch the DOM or storage. They take data and return images. This is what allows a CLI and a desktop app later.
- Store rules never appear in templates or UI code. They live only in `store-specs`.
- Adding a store must need only a spec file and layouts, never a change to `render` or the UI. If it does, the design is wrong.

## 7. Rendering

One function does everything, for preview and export:

```ts
render(layout, content, { width, height, scale, timeMs: 0 }): Promise<ImageBitmap>
```

`timeMs` is always 0 in the MVP. It exists so that a video is later the same function called once per frame. **Never read the clock or use unseeded random numbers inside `render`.**

### Layouts

A **style** is a family of layouts, one or more per output, that look like they belong together. The user picks a style, never thirty templates.

A layout is JSON, validated by zod, with these node types:

| Node         | Purpose                                                       |
| ------------ | ------------------------------------------------------------- |
| `background` | Solid, gradient or pattern, from brand colours                |
| `shape`      | Rounded rectangle, circle, line                               |
| `text`       | Bound to headline, subline, name or tagline                   |
| `image`      | Bound to screenshot or logo; cover or contain, radius, shadow |
| `scene3d`    | Named 3D scene, bound to a screenshot, with a camera preset   |
| `group`      | Position and clipping                                         |

- Positions are fractions of the canvas. Each layout declares the aspect ratios it supports. Do not stretch one layout across very different shapes; make another.
- Text declares a maximum and minimum size and a line limit. It shrinks to fit. If it still does not fit at the minimum, that is an export error, never silent clipping.
- Text colour is chosen for contrast against the background behind it (target 4.5:1).
- Fonts are bundled and must be loaded inside the worker before the first draw.

### 3D

- Two scenes: `phone` and `browser-window`. Camera presets: `front`, `tilt-left`, `tilt-right`, `lying`.
- _(Replaced by M1 in section 0: devices are our own drawings of real ones, without logos.)_ Geometry is built in code as an original, generic design.
- Light comes from Three.js's procedural `RoomEnvironment`, so there are no HDR files to license.
- The screenshot uses an unlit material with tone mapping off, so its colours stay true. Turn on mipmaps and anisotropic filtering so tilted text stays readable.
- Reuse one WebGL context and dispose of textures after each render.
- Run in a worker with `OffscreenCanvas`. If WebGL is missing, use the style's 2D layout and tell the user.

### PNG export

**Do not use `canvas.toBlob` or `convertToBlob` for screenshots.** Tested in Chrome 158: an opaque canvas created with `{ alpha: false }` still saves as an RGBA PNG. Apple and Google Play do not accept an alpha channel in screenshots.

Write the RGB PNG ourselves: image data, drop alpha, compress with fflate's `zlibSync`, write IHDR (colour type 2), IDAT and IEND with checksums. A prototype of this produced a valid 1024×500 RGB file that the browser read back. It used no row filtering, so add standard PNG row filters to keep files small.

Icons that need transparency use the normal RGBA path.

## 8. Store rules

Read from the official pages on 20–22 December 2026. Each goes into `store-specs` with its source URL and `checkedOn` date. Recheck before release.

```json
{
  "id": "google-play/feature-graphic",
  "platform": "android",
  "source": "https://support.google.com/googleplay/android-developer/answer/9866151",
  "checkedOn": "2026-12-20",
  "required": true,
  "count": { "min": 1, "max": 1 },
  "size": { "width": 1024, "height": 500 },
  "format": { "type": "png", "alpha": false },
  "forbid": ["device"],
  "advice": ["Keep key visuals near the centre", "Do not repeat the icon as heavy branding"]
}
```

The validator has three levels: **error** (blocks export of that file), **warning** (can export), **reminder** (a person must check it).

### Google Play

Source: https://support.google.com/googleplay/android-developer/answer/9866151

| Output            | We export                               | Count       | Rules                                                                                      |
| ----------------- | --------------------------------------- | ----------- | ------------------------------------------------------------------------------------------ |
| Icon              | 512×512 PNG with alpha, at most 1024 KB | 1, required | No ranking, price or category text                                                         |
| Feature graphic   | 1024×500 PNG, no alpha                  | 1, required | **No device imagery**, no Play badges                                                      |
| Phone screenshots | 1080×1920 PNG, no alpha, at most 8 MB   | 2–8         | Real app screens. Tagline at most 20% of the image: measure the text box and warn above it |

The store accepts other phone sizes: 320–3840 px per side, 9:16 or 16:9. The feature graphic must use a layout without `scene3d`, enforced by the spec's `forbid` list.

### Chrome Web Store

Sources: https://developer.chrome.com/docs/webstore/images and https://developer.chrome.com/docs/webstore/cws-dashboard-listing

| Output           | We export   | Count       | Rules                                                                       |
| ---------------- | ----------- | ----------- | --------------------------------------------------------------------------- |
| Icon             | 128×128 PNG | 1, required | Artwork 96×96 with 16 px transparent padding                                |
| Screenshots      | 1280×800    | 1–5         | Square corners, full bleed                                                  |
| Small promo tile | 440×280     | 1, optional | Extensions without one rank below those with one, so generate it by default |
| Marquee          | 1400×560    | 1, optional | Needed to be featured in the marquee, so generate it by default             |

### Firefox Add-ons

Source: https://extensionworkshop.com/documentation/develop/create-an-appealing-listing/

| Output      | We export           | Count              | Rules                                         |
| ----------- | ------------------- | ------------------ | --------------------------------------------- |
| Icons       | 32×32 and 64×64 PNG | 1 each             |                                               |
| Screenshots | 1280×800            | No practical limit | **Mozilla advises against text on the image** |

So Firefox gets its own text-free layouts. Reusing the Chrome screenshots would be wrong. Headlines go into a text file in the ZIP for the listing description.

### Apple App Store

Sources: https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/ and https://developer.apple.com/app-store/marketing/guidelines/

| Output                        | We export               | Count | Rules                                 |
| ----------------------------- | ----------------------- | ----- | ------------------------------------- |
| iPhone, large Dynamic Island  | 1320×2868 PNG, no alpha | 1–10  | Avoids needing the large Face ID size |
| iPhone, medium Dynamic Island | 1206×2622 PNG, no alpha | 1–10  | Listed as required                    |
| iPad 13-inch                  | 2064×2752 PNG, no alpha | 1–10  | Required if the app supports iPad     |

Apple's marketing guidelines forbid rendering or simulating Apple products in 3D, and tilting, cropping, animating or adding shadows to its product images. Therefore:

- Replaced by section 0, "Devices belong to kits": App Store templates show iPhone and iPad styles, upright and facing front, with a note about these guidelines. One template, "No device", keeps to the plain rounded frame.
- Do not bundle Apple's official bezels. We have not checked whether they may be redistributed.
- Never show an Android screenshot in an App Store output. `Shot.assets` is per platform for this reason; a missing iPhone screenshot is an error, not a silent fallback.

The App Store icon is not generated. It normally ships inside the app build (not rechecked for this plan).

## 9. Making the presets look good

Free tools with the right sizes already exist. Quality is the reason to choose this one, so treat it as a feature with its own acceptance check.

- Ship **three** styles, all excellent, rather than ten average ones.
- Each style needs at least three phone-shot layouts, so a row of screenshots has rhythm instead of one design repeated.
- Test every style with awkward content: a very long headline, a two-letter app name, a white screenshot on a light brand colour, a dark screenshot on a dark one, a logo with no transparency.
- Judge screenshots at real store thumbnail size, not zoomed in. The headline must be readable there.
- Harshal approves each style by eye. Tests cannot decide this.

## 10. Milestones

Finish and check each one before starting the next. Commit at each checkpoint.

### M0. Prove the risky parts (throwaway code)

- In a worker: render a Three.js scene to `OffscreenCanvas`, use it in a Canvas 2D image, export an RGB PNG.
- Render 60 frames at 1920×1080 and encode them to H.264 MP4 with mediabunny.
- Write and read a 200 MB file through OPFS.
- Try all three in Chrome, Firefox and Safari where available. Record results in `docs/browser-support.md`.

**Done when** the PNG has colour type 2, the MP4 plays, and the results are written down. _Known so far, on a cloud machine without a GPU: the PNG writer worked, H.264 was reported as supported at 1080p and 4K, and a Three.js frame rendered in a worker. The browser then crashed during the MP4 step, so video export is **unproven**. If MP4 fails here too, the MVP can continue, because it does not need video._

### M1. Foundations

- Workspace, strict TypeScript, lint, tests, CI.
- Schemas, all four store specs, validator.
- `BlobStore`, Dexie tables, project backup and restore.

**Done when** a project with files survives a page reload, and a backup restores into a clean browser profile unchanged.

### M2. One store, end to end

- Canvas 2D renderer with every node type except `scene3d`.
- One style, for Chrome and Firefox only.
- Plain but usable UI: create, add assets, order shots, see the kit, export the ZIP.

**Done when** the GTA 6 spoiler extension's screenshots become a complete Chrome and Firefox kit, and every file passes the validator after being read back from the ZIP. **Stop and show Harshal.**

### M3. Google Play and Apple

- Phone and tablet layouts for the first style, icon outputs, per-platform assets.

**Done when** choosing Android and iPhone gives both kits from one shot list, and tests confirm no output breaks its spec's `forbid` list.

### M4. 3D stills

- Phone and browser-window scenes, camera presets, 2D fallback.
- Used only in Play phone screenshots, Chrome screenshots, the Chrome tile and the marquee.

**Done when** screenshot text stays readable when tilted, and a full kit exports without the tab running out of memory. **Stop and show Harshal.**

### M5. Finish and release

- Styles two and three, single-image adjustments, stills from recordings, empty and error states, keyboard use.
- README with real output, contributor guides for "fix a store rule" and "add a style", licence notices, hosted static build.

**Done when** the three tests in section 1 pass with someone who has never seen the app.

## 11. Testing

- **Specs:** a passing and a failing case for each rule.
- **Exported files:** parse the bytes. Check dimensions, colour type and size. Never trust the canvas.
- **Images:** snapshot tests for every layout with normal and awkward content, on one pinned Chromium, with a small tolerance. 3D varies by GPU, so run those with software rendering in CI and a looser tolerance.
- **Flow:** one Playwright test from empty project to ZIP per store.
- **Privacy:** a test that fails on any request to another origin. Ship a Content Security Policy that blocks them too.
- **Migrations:** keep one old backup per schema version and open it in tests.

## 12. After the MVP

In order, only if the MVP passes its three tests:

1. **Video.** `render` called per frame, encoded by mediabunny. Check `canEncodeVideo` first; H.264 goes in MP4, WebM is the fallback. Two separate products:
   - _Promo video_ with 3D and camera moves, for YouTube (then linked from Play and Chrome), websites and social media.
   - _App Store preview_: trims and converts a real recording, with **no 3D**. Apple's rules: 15–30 s, up to 30 fps, at most 500 MB, 886×1920 for current large iPhones, up to 3 per device size. Check the iPad size on Apple's page.
2. **More outputs:** Play tablets, iPhone Duo, Microsoft Store and Xbox, Product Hunt, website and social images.
3. **Languages:** translated headlines, one folder per language. The data model already supports it. Needs fonts beyond Inter.
4. **CLI:** regenerate the kit in CI when screenshots change. Needs a Canvas and WebGL solution outside the browser.
5. **Desktop app:** pick the shell after testing its webview against M0.
6. **Free positioning:** Konva handles over the same renderer.

## 13. Risks

| Risk                                                | Response                                                                                                         |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Presets look generic                                | Stop points at M2 and M4. Fewer, better styles.                                                                  |
| Store rules change                                  | Rules are data with a source and date. The app shows when each was last checked.                                 |
| Similar free tools (MockMyApp, mockreel and others) | Do not compete on number of sizes. Compete on one drop, only the relevant kit, checked files and better presets. |
| Browser clears storage                              | Persistence request, backup file, reminder.                                                                      |
| Firefox or Safari lack a feature                    | Chromium is the main target. Detect features, show a clear message, use 2D fallback.                             |
| Large recordings fill storage                       | Show size and remaining space before import.                                                                     |
| Scope creep into an editor                          | If a request needs free positioning, it goes to section 12.                                                      |

## 14. Decisions for Harshal

1. **Name.** Storelit (Harshal, 2026-12-23). `storelit` was free on npm that day; domains and trademarks were not looked at.
2. **Licence.** MIT (Harshal, 2026-12-22). In since the repository was made public, 2026-12-23.
3. **Style direction.** Collect 5–10 store listings you think look great before M2. This helps more than any written description.

## 15. Instructions for Claude Code

Put this in `CLAUDE.md`:

```md
- Read PLAN.md before starting. Work on one milestone at a time and stop at its "Done when".
- Stop and show Harshal where the plan says so. Do not continue on your own.
- No network requests at runtime. No accounts, analytics or server code.
- packages/render, export, schema and store-specs must not import React, the DOM or storage.
- render() is deterministic: no clock, no unseeded randomness.
- Store rules live only in packages/store-specs, each with a source URL and checkedOn date.
- Never export screenshots through canvas.toBlob. Use the RGB PNG writer.
- No brand logos, and no models or fonts without a clear licence.
- Devices are our own drawings of real ones: no logos, no files or drawings that a maker published, and no one else's models. Each kit shows only devices that belong there (section 0).
- Do not copy code or designs from similar tools.
- Ask before adding a dependency that is not in PLAN.md section 4.
- If the plan turns out to be wrong, say so and propose a change to PLAN.md first.
```

First prompt:

> Read PLAN.md. Create CLAUDE.md from section 15, then do milestone M0 only. Keep the spike code in `spikes/`. Report what worked in each browser and anything that changes the plan, then stop.
