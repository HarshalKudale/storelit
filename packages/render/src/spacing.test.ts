/** Nothing goes through anything: every film, scene and promo film with every device that can be chosen in it. */
import { alikeIn3d } from '@storelit/core'
import { type Film, films, parseFilm, scenes, stories } from '@storelit/films'
import { anglesOf, type DeviceId, foldingOf, isFolding, screenOf, shapeOf } from '@storelit/schema'
import { describe, expect, it, vi } from 'vitest'
import { modelsFromDisk } from '../../../scripts/models/read'
import { touchesIn } from './spacing'

vi.mock('./surfaces', async (original) => {
  const paper = { map: null, roughnessMap: null, bumpScale: 1, metalness: 0, mean: 1, tile: 1, edge: 0.03 }
  return { ...(await original<object>()), surfaceOf: () => paper }
})
vi.stubGlobal(
  'OffscreenCanvas',
  class {
    constructor(
      public width: number,
      public height: number,
    ) {}
    getContext = () => ({ createLinearGradient: () => ({ addColorStop() {} }), fillRect() {}, drawImage() {} })
  },
)
await modelsFromDisk()

/** Shut, flat and between: the angles that a folding phone can be at with this screen on. */
function anglesFor(id: DeviceId): (number | undefined)[] {
  const angles = anglesOf(id)
  if (!angles) return [undefined]
  const [least, most] = angles
  return [0, 1 / 3, 2 / 3, 1].map((part) => Math.round(least + (most - least) * part))
}
type Cast = { name: string; film: Film; turned: boolean }
/** A film with every device it can have: all alike, and each beside every other one. */
function castsOf(film: Film): Cast[] {
  const choices = film.devices.map((d) =>
    alikeIn3d(d.device).flatMap((device) => anglesFor(device).map((fold) => ({ device, fold }))),
  )
  const most = Math.max(...choices.map((c) => c.length))
  const casts = new Map<string, Cast>()
  const add = (at: (place: number) => number, turned = false) => {
    const devices = film.devices.map((d, i) => {
      const { device, fold } = choices[i]![at(i) % choices[i]!.length]!
      return { ...d, device, ...(fold === undefined ? {} : { fold }) }
    })
    const name = devices.map((d) => `${d.device}${d.fold === undefined ? '' : ` ${d.fold}°`}`).join(', ')
    casts.set(name + turned, { name: `${name}${turned ? ', on its side' : ''}`, film: { ...film, devices }, turned })
  }
  for (let n = 0; n < most; n++) {
    add(() => n)
    if (film.devices.length > 1) for (let step = 1; step < most; step++) add((place) => n + place * step)
    // Its captures can be the other way up. Phones and tablets keep to how the films were made.
    if (film.devices.some((d) => isFolding(shapeOf(d.device)))) add(() => n, true)
  }
  return [...casts.values()]
}
const touches = ({ film, turned }: Cast) =>
  touchesIn(
    film,
    Object.fromEntries(
      film.devices.map((d) => [d.id, turned && foldingOf(d.device) ? 1 / screenOf(d.device) : screenOf(d.device)]),
    ),
    2,
  ).map((t) => `${t.device} is ${t.deep} in ${t.other} from ${t.from} to ${t.until} s`)

describe.each([...films, ...stories, ...scenes].map((f) => [f.id, f] as const))('in %s', (_, film) => {
  it('no device goes into another one, a prop, the floor or the wall', { timeout: 120_000 }, () => {
    const casts = castsOf(film)
    expect(casts.length).toBeGreaterThan(film.devices.some((d) => d.device === 'window') ? 0 : 1)
    const wrong = casts.flatMap((c) => touches(c).map((t) => `${c.name}: ${t}`))
    expect(wrong).toEqual([])
  })
})
it('finds what does: open foldables where three phones were', () => {
  const trio = films.find((f) => f.id === 'trio')!
  const devices = trio.devices.map((d, i) => ({ ...d, device: 'iphone-duo-open', slot: `inner.${i + 1}` }))
  const film = parseFilm({ ...trio, devices })
  const found = touchesIn(film, Object.fromEntries(devices.map((d) => [d.id, screenOf('iphone-duo-open')])))
  expect(found.map((t) => [t.device, t.other])).toEqual([
    ['first', 'second'],
    ['second', 'third'],
  ])
  for (const t of found) expect(t.deep).toBeGreaterThan(0.2)
})
