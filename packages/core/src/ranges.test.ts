/** A capture works on every screen that takes its shape, and by itself it is only on devices of the kind it came from. */
import { allFilms, type Film, scenes } from '@storelit/films'
import { kitById, MOCKUPS } from '@storelit/kits'
import {
  type Asset,
  DEVICE_IDS,
  DEVICES,
  type DeviceId,
  foldingOf,
  LISTED,
  type Product,
  parseProduct,
  recordOf,
  SCHEMA_VERSION,
  shapeOf,
  takesShape,
} from '@storelit/schema'
import { type Template, templatesFor } from '@storelit/templates'
import { describe, expect, it } from 'vitest'
import {
  capturesLent,
  capturesToPick,
  deviceIn,
  emptyDocument,
  filmDocument,
  inside,
  isForEither,
  listFilms,
  listScenes,
  type Made,
  plan,
  planFilm,
  studioDocument,
  templatesOf,
} from './index'

let made = 0
const file = (device: DeviceId, more: Partial<Asset> = {}): Asset => {
  const [width, height] = recordOf(device).screen ?? [1600, 1200]
  const id = String(++made)
  const hash = id.padStart(64, '0')
  const orientation = width > height ? 'landscape' : 'portrait'
  return {
    ...{ id, hash, width, height, device, orientation },
    ...{ kind: 'screenshot', mime: 'image/png', file: `${hash}.png`, name: `${device} ${id}` },
    ...more,
  }
}
/** `n` captures from a device, as a phone's own screenshots would be. */
const from = (device: DeviceId, n = 1, more: Partial<Asset> = {}) => Array.from({ length: n }, () => file(device, more))
const project = (types: string[], ...assets: Asset[]): Product =>
  parseProduct({
    ...{ id: 'p', schemaVersion: SCHEMA_VERSION, revision: 0, name: 'N', tagline: 'T', types, assets },
    ...{ brand: { primary: '#112233', accent: '#445566' }, documents: {}, cinematics: {} },
  })
interface On {
  device: DeviceId
  shown: Asset | undefined
}
/** What is on every screen of a film or a mockup, as its page for a device shows it. */
function screensAt(
  p: Product,
  made: Made,
  device: DeviceId,
): { on: On[]; rules: string[]; missing?: string | undefined } {
  const isFilm = 'shots' in made
  const there = inside(p, { kit: isFilm && !made.kit ? 'cinematics' : 'mockups', device, made })
  if (isFilm) {
    const { job, media, issues, missing } = planFilm(
      there,
      made,
      made.kit ? studioDocument(there) : filmDocument(there),
    )
    const on = job.film.shots.flatMap((shot) =>
      job.film.devices
        .filter((d) => !shot.hide.includes(d.id))
        .map((d) => ({ device: d.device, shown: media[shot.slots[d.id] ?? d.slot] })),
    )
    return { on, rules: issues.map((i) => i.rule), missing }
  }
  const { artifacts, issues } = plan(there, MOCKUPS, made, there.documents[MOCKUPS.id] ?? emptyDocument(made.id))
  const all = artifacts.flatMap((a) => a.scenes)
  return {
    on: all.flatMap(({ job }) =>
      job.scene.layers.flatMap((l) =>
        l.type === 'screen' ? [{ device: deviceIn(l), shown: p.assets.find((a) => a.hash === job.screens[l.id]) }] : [],
      ),
    ),
    rules: issues.map((i) => i.rule),
    missing: all.flatMap((s) => s.frames).find((f) => f.missing)?.missing,
  }
}
const presets: readonly { made: Film | Template; name: string }[] = [
  ...allFilms.map((made) => ({ made, name: `film ${made.id}` })),
  ...scenes.map((made) => ({ made, name: `scene ${made.id}` })),
  ...templatesFor(MOCKUPS.id).map((made) => ({ made, name: `mockup ${made.id}` })),
]
const each = (p: Product, look: (seen: ReturnType<typeof screensAt>, where: string, device: DeviceId) => void) => {
  for (const { made, name } of presets)
    for (const device of LISTED)
      if (isForEither(made, device)) look(screensAt(p, made, device), `${name} @${device}`, device)
}
const phones = LISTED.filter((id) => shapeOf(id) === 'phone')

describe('the shape that a screen takes', () => {
  it('is that of every other device of its size', () => {
    const takes = (a: DeviceId, b: DeviceId) => takesShape(a, recordOf(b).screen![0] / recordOf(b).screen![1])
    for (const one of DEVICE_IDS.filter((id) => recordOf(id).screen))
      for (const two of DEVICE_IDS.filter((id) => recordOf(id).screen && shapeOf(id) === shapeOf(one)))
        expect(takes(one, two), `${two} on ${one}`).toBe(true)
  })
  it('of a phone is never that of a tablet, a foldable or a computer, nor the other way round', () => {
    for (const phone of phones)
      for (const other of LISTED.flatMap((id) => [id, ...(foldingOf(id) ? [foldingOf(id)!.open] : [])])) {
        const [one, two] = [recordOf(phone).screen!, recordOf(other).screen]
        if (!two || shapeOf(other) === 'phone') continue
        expect(takesShape(other, one[0] / one[1]), `${phone} on ${other}`).toBe(false)
        // On its side a phone's own capture is as wide as a page on a computer, which phones do show.
        if (shapeOf(other) !== 'desktop') expect(takesShape(phone, two[0] / two[1]), `${other} on ${phone}`).toBe(false)
      }
  })
  it('of an old phone fits every phone', () => {
    for (const phone of phones) expect(takesShape(phone, 1080 / 1920), phone).toBe(true)
  })
})

describe('one set of captures', () => {
  it.each(phones)('from %s fills every phone in every mockup and film', (device) => {
    const p = project(['android', 'ios'], ...from(device, 3))
    let places = 0
    each(p, ({ on }, where) => {
      for (const { device, shown } of on)
        if (shapeOf(device) === 'phone') {
          expect(shown, where).toBeDefined()
          places++
        }
    })
    expect(places).toBeGreaterThan(100)
  })
  it('from a folding phone fills the other one of its size, shut and open', () => {
    const folding = LISTED.filter((id) => foldingOf(id))
    expect(folding.length).toBe(2)
    for (const device of folding) {
      const p = project(['android', 'ios'], ...from(device, 3), ...from(foldingOf(device)!.open, 3))
      each(p, ({ on, missing }, where, at) => {
        if (!folding.includes(at)) return
        expect(missing, where).toBeUndefined()
        for (const { device, shown } of on) expect(shown && shapeOf(shown.device!), where).toBe(shapeOf(device))
      })
    }
  })
  it('is by itself only on devices of its own kind', () => {
    // Several of these have the same shape: a tablet on its side and a laptop, a small tablet and a wide foldable.
    for (const types of [['android'], ['ios'], ['android', 'ios', 'web']])
      for (const id of DEVICE_IDS) {
        const p = project(types, ...from(id, 2))
        each(p, ({ on }, where) => {
          for (const { device, shown } of on) if (shown) expect(shapeOf(device), `${id} in ${where}`).toBe(shapeOf(id))
        })
      }
  })
  it('of one device is shown where there are several, first of the same system and then the closest', () => {
    const lent = (device: DeviceId, ...has: DeviceId[]) => [
      ...new Set(capturesLent(project([], ...has.flatMap((id) => from(id, 2))), device).map((a) => a.device)),
    ]
    expect(lent('android-round', 'iphone', 'android-square')).toEqual(['android-square'])
    expect(lent('iphone', 'android-round', 'iphone-notch', 'iphone-pro')).toEqual(['iphone-pro'])
    expect(lent('iphone', 'android-round', 'android-square')).toEqual(['android-square'])
    expect(lent('iphone', 'iphone', 'iphone-pro')).toEqual([])
    expect(lent('ipad', 'iphone', 'iphone-duo')).toEqual([])
  })
})

describe('captures of another system', () => {
  it('are told about in mockups and films', () => {
    const p = project(['android'], ...from('android-square', 3))
    each(p, ({ on, rules }, where) => {
      const other = on.some(
        ({ device, shown }) => shown && DEVICES[device].of === 'apple' && shapeOf(device) !== 'desktop',
      )
      expect(rules.includes('other-system'), where).toBe(other)
    })
  })
  it('never get into a store', () => {
    const p = project(
      ['android', 'ios'],
      ...from('android-round', 3, { platform: 'android' }),
      ...from('iphone', 3, { platform: 'ios' }),
      ...from('ipad', 3, { platform: 'ios' }),
      ...from('android-tablet', 3, { platform: 'android' }),
    )
    for (const [id, platform] of [
      ['app-store', 'ios'],
      ['play-store', 'android'],
    ] as const) {
      const kit = kitById(id)!
      for (const t of templatesFor(id)) {
        const { artifacts } = plan(p, kit, t, emptyDocument(t.id))
        const hashes = new Set(artifacts.flatMap((a) => a.scenes.flatMap((s) => Object.values(s.job.screens))))
        expect(hashes.size, t.id).toBeGreaterThan(0)
        for (const a of p.assets) if (hashes.has(a.hash)) expect(a.platform, `${a.name} in ${t.id}`).toBe(platform)
      }
    }
  })
})

describe('the captures to pick from', () => {
  it('are all that the screen takes, its own first and those of another kind of device last', () => {
    const p = project(
      ['android', 'ios'],
      ...(['ipad', 'android-fold', 'iphone-duo', 'iphone'] as const).map((id) => file(id)),
    )
    const at = (id: DeviceId) =>
      capturesToPick(p, p.assets, { own: id, choices: [id], chosen: id }).map((a) => a.device)
    expect(at('iphone-duo')).toEqual(['iphone-duo', 'android-fold'])
    expect(at('android-fold')).toEqual(['android-fold', 'iphone-duo'])
    expect(at('android-round')).toEqual(['iphone'])
    // The Duo is nearly as wide as a tablet. Nothing puts it there, but someone may.
    expect(at('ipad')).toEqual(['ipad', 'android-fold', 'iphone-duo'])
  })
})

it('presets that show captures of their own device come before those that borrow, and then those that lack some', () => {
  const p = project(['android'], ...from('monitor', 2))
  const rank = (one: { missing?: string | undefined; lent: boolean }) => (one.missing ? 2 : Number(one.lent))
  for (const ranks of [listFilms(p).map(rank), listScenes(p).map(rank)]) {
    expect(ranks).toEqual(ranks.toSorted())
    expect(new Set(ranks)).toEqual(new Set([0, 1, 2]))
  }
  const flat = templatesOf(p, MOCKUPS).map((t) => {
    const [scene] = plan(p, MOCKUPS, t, emptyDocument(t.id)).artifacts[0]!.scenes
    return rank({ missing: scene!.frames[0]!.missing, lent: scene!.lent })
  })
  expect([flat[0], flat.at(-1), flat.includes(1)]).toEqual([0, 2, true])
})
