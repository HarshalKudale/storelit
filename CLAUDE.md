# Storelit

- Read PLAN.md before starting. Section 0 overrides older sections. Work on one milestone at a time and stop at its "Done when".
- Stop and show Harshal where the plan says so. Do not continue on your own.
- The only server is the local one, bound to 127.0.0.1. No requests to other machines, no accounts, no analytics.
- packages/render, export, schema, kits and templates must not import React, the DOM or storage.
- render() is deterministic: no clock, no unseeded randomness.
- Store rules live only in packages/kits, each with a source URL and checkedOn date.
- Never export screenshots through canvas.toBlob. Use the RGB PNG writer.
- No brand logos, and no models or fonts without a clear licence.
- Devices are real models with one fixed shape, prepared by `scripts/models/` from files under CC BY or CC0. No capture ever changes a device's shape. No logos, maker's names, wallpapers or screen art, and no file that a maker published itself, whatever licence an upload claims. Every model is named in `packages/render/models/CREDITS.md`. Each kit shows only devices that belong there, listed as `devices` in its data: App Store iPhones and iPads (upright, facing front), Mac App Store Macs, Play Android phones, Microsoft, Snap and browser extensions laptops, monitors and windows. Launch kits, mockups and films follow the platform the capture came from. Never an Android device in an Apple store. Show the note about Apple's marketing guidelines wherever an Apple device is shown.
- Do not copy code or designs from similar tools.
- Ask before adding a dependency that is not in PLAN.md section 4.
- If the plan turns out to be wrong, say so and propose a change to PLAN.md first.
