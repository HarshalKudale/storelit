# assetkit

- Read PLAN.md before starting. Work on one milestone at a time and stop at its "Done when".
- Stop and show Harshal where the plan says so. Do not continue on your own.
- No network requests at runtime. No accounts, analytics or server code.
- packages/render, export, schema and store-specs must not import React, the DOM or storage.
- render() is deterministic: no clock, no unseeded randomness.
- Store rules live only in packages/store-specs, each with a source URL and checkedOn date.
- Never export screenshots through canvas.toBlob. Use the RGB PNG writer.
- No Apple device details, brand logos, or models and fonts without a clear licence.
- Do not copy code or designs from similar tools.
- Ask before adding a dependency that is not in PLAN.md section 4.
- If the plan turns out to be wrong, say so and propose a change to PLAN.md first.
