# assetkit (working name)

Makes a matching set of store images from your screenshots and logo. It runs in the browser.
No account, no server, no upload.

```sh
pnpm install
pnpm dev                 # development server
pnpm build               # static site in apps/web/dist
pnpm check               # lint, types, unit tests, build, browser tests
node scripts/make-fixtures.ts   # redraw the sample files in fixtures/
```

Browser tests need `pnpm exec playwright install chromium` once. After a deliberate visual change, run
`pnpm test:e2e --update-snapshots` and look at the new images.

## Status

Milestones M0 to M2 of `PLAN.md`: Chrome Web Store and Firefox Add-ons, one style (Dusk).
Waiting for review before M3 (Google Play and Apple).

| Folder                 | Holds                                                       |
| ---------------------- | ----------------------------------------------------------- |
| `packages/schema`      | Records, validation, migrations                             |
| `packages/store-specs` | Store rules with source and date checked, and the validator |
| `packages/templates`   | Styles and layouts as JSON                                  |
| `packages/render`      | Canvas 2D renderer                                          |
| `packages/export`      | PNG writer, kit builder, ZIP and backup                     |
| `apps/web`             | React app, storage, render worker                           |

## Open points

- Name and licence are not decided, so there is no `LICENSE` file yet.
- Store rules, checked 2026-12-22: Google only advises against device imagery in the feature graphic
  (the spec forbids it, as planned). Chrome advises avoiding text on promo images; the tile and marquee
  show name and tagline.
- Recheck before M3: the Apple and Firefox rules were confirmed through a summary of each page, not its exact
  text, and Apple's marketing guidelines page was not fetched again, although the specs carry that date.
- Proposed changes to `PLAN.md`: `render()` returns `{ bitmap, report }` so text fit can be checked;
  every record carries `schemaVersion`; output specs also hold role, file name, padding and text policy.
- Not built yet: 3D stills, single-image adjustments, stills from recordings, SVG logos, styles two and three.
- CI (`.github/workflows/ci.yml`) has not run. Image snapshots may need regenerating on the CI machine.
