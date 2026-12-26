# Storelit

- Read PLAN.md before starting. Section 0 overrides older sections. Work on one milestone at a time and stop at its "Done when".
- Stop and show Harshal where the plan says so. Do not continue on your own.
- The only server is the local one, bound to 127.0.0.1. No requests to other machines, no accounts, no analytics. The web version (`*.web.ts` in apps/web) is static files on GitHub Pages: no server of ours, and nothing is uploaded.
- packages/render, export, schema, kits and templates must not import React, the DOM or storage.
- render() is deterministic: no clock, no unseeded randomness.
- Store rules live only in packages/kits, each with a source URL and checkedOn date.
- Never export screenshots through canvas.toBlob. Use the RGB PNG writer.
- No brand logos, and no models or fonts without a clear licence.
- Devices are our own drawings of real ones, each with one fixed shape (a folding phone also opens and closes at its hinge), made by `scripts/models/` from the sizes in the makers' public specifications. No capture ever changes a device's shape. No logos, maker's names, wallpapers or screen art on a model or in a picture, no file or technical drawing that a maker published, and no model by anyone else. Names in the app and in ids may say which maker's device a model follows ("Samsung Fold Style"). Each kit shows only devices that belong there, listed as `devices` in its data: App Store iPhones, the folding one and iPads (upright, facing front), Mac App Store Macs, Play Android phones, foldables and tablets, Microsoft, Snap and browser extensions laptops, monitors and windows. Launch kits, mockups and films follow the platform the capture came from; in mockups and films a device without any from its own platform may show one from the other. Never an Android device in an Apple store. Show the note about Apple's marketing guidelines wherever an Apple device is shown.
- Sets and things (`packages/render/sets/`) are our own too: built and lit in Blender by `scripts/sets/`, without downloaded models, textures or lights, and stored as light, not as colours. No logos and no likeness of a real product in them.
- Do not copy code or designs from similar tools.
- Ask before adding a dependency that is not in PLAN.md section 4.
- If the plan turns out to be wrong, say so and propose a change to PLAN.md first.
