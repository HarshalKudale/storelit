import { parseFilm } from '@storelit/films'
import {
  type Asset,
  DEVICE_IDS,
  DEVICES,
  type DeviceId,
  FilmDocument,
  type Product,
  parseProduct,
} from '@storelit/schema'
import { describe, expect, it } from 'vitest'
import {
  filmOf,
  isFilmChanged,
  listFilms,
  planFilm,
  planPortrait,
  savedFilm,
  withFilmKept,
  withoutFilmChanges,
} from './index'

const asset = (n: number, width: number, height: number, mime = 'image/png'): Asset => ({
  id: `a${n}`,
  kind: mime === 'image/png' ? 'screenshot' : 'recording',
  orientation: width > height ? 'landscape' : 'portrait',
  hash: String(n).padStart(64, '0'),
  file: `${String(n).padStart(64, '0')}.${mime.split('/')[1]}`,
  name: `${n}`,
  mime,
  width,
  height,
})
const product = (assets: Asset[]): Product =>
  parseProduct({
    id: 'p',
    schemaVersion: 3,
    revision: 0,
    name: 'P',
    tagline: '',
    types: ['android', 'web'],
    brand: { primary: '#111111', accent: '#222222' },
    assets,
    documents: {},
    cinematics: {},
  })
const film = parseFilm({
  id: 'f',
  name: 'F',
  theme: { ground: '#ffffff', ink: '#000000', accent: '#ff0000', alt: '#00ff00' },
  stage: {},
  devices: [
    { id: 'one', device: 'phone', slot: 'phone.1', place: {} },
    { id: 'two', device: 'phone', slot: 'phone.2', place: {} },
    { id: 'big', device: 'laptop', slot: 'desktop.1', place: {} },
  ],
  shots: [{ id: 's', seconds: 5, from: {}, slots: { one: 'phone.3' } }],
})
const doc = (d: Partial<FilmDocument> = {}) => FilmDocument.parse(d)
const shot = asset(1, 1080, 2400)
const video = asset(2, 1080, 2400, 'video/mp4')
const gif = asset(3, 1080, 2400, 'image/gif')
const desk = asset(4, 1600, 1000)

describe('planFilm', () => {
  it('puts recordings on screens first, then screenshots, and starts again', () => {
    const { job, missing, files } = planFilm(product([shot, gif, video, desk]), film, doc())
    expect(job.slots).toEqual({
      'phone.1': video.hash,
      'phone.2': shot.hash,
      'phone.3': video.hash,
      'desktop.1': desk.hash,
    })
    expect(missing).toBeUndefined()
    expect(files.map((f) => f.name)).toEqual(['f-wide.mp4', 'f-square.mp4', 'f-tall.mp4'])
  })
  it('says what is missing', () =>
    expect(planFilm(product([shot]), film, doc()).missing).toMatch(
      /^needs a computer recording or screenshot, ideally \d+ × \d+$/,
    ))
  it('keeps to what was chosen', () => {
    const { job } = planFilm(
      product([shot, gif, video, desk]),
      film,
      doc({
        slots: { 'phone.1@f': gif.id, 'phone.2@f': null, 'phone.3@f': 'gone', 'desktop.1@other': shot.id },
        starts: { 'phone.1@f': { asset: gif.id, at: 3 }, 'phone.3@f': { asset: video.id, at: 2 } },
        looks: { f: 'dark' },
      }),
    )
    expect(job.slots).toEqual({ 'phone.1': gif.hash, 'phone.3': video.hash, 'desktop.1': desk.hash })
    // Only a recording has a start.
    expect(job.starts).toEqual({ 'phone.3': 2 })
  })
  it('forgets a start when another recording takes the place', () => {
    const starts = { 'phone.1@f': { asset: 'gone', at: 20 } }
    expect(planFilm(product([video, desk]), film, doc({ starts })).job.starts).toEqual({})
  })
  it('lights the stage as chosen, and knows no other ways', () => {
    const look = (id: string) => planFilm(product([]), film, doc({ looks: { f: id } })).job.film.stage.look
    expect([look('dark'), look('nonsense')]).toEqual(['dark', 'soft'])
  })
  it('refuses names of things that are not there', () => {
    const wrong = (shot: object) => () => parseFilm({ ...film, shots: [{ id: 's', seconds: 5, from: {}, ...shot }] })
    expect(wrong({ from: { on: 'nonsense' } })).toThrow(/nonsense/)
    expect(wrong({ moves: { typo: {} } })).toThrow(/typo/)
    expect(wrong({ slots: { one: 'bogus' } })).toThrow()
  })
  it('swaps a device only for one that stands the same way', () => {
    const { film: made } = planFilm(
      product([]),
      film,
      doc({
        devices: { 'one@f': { device: 'iphone' }, 'big@f': { device: 'monitor', body: '#123456' } },
        theme: { f: { accent: '#0000ff' } },
      }),
    ).job
    expect(made.devices.map((d) => d.device)).toEqual(['iphone', 'phone', 'laptop'])
    expect(made.devices[2]!.body).toBe('#123456')
    expect(made.theme).toMatchObject({ accent: '#0000ff', ink: '#000000' })
  })
})

describe('a film kept as one’s own', () => {
  const changed = doc({
    filmId: 'f',
    looks: { f: 'glow', other: 'dark' },
    theme: { f: { ground: '#101010' } },
    devices: {
      'one@f': { device: 'iphone', body: '#333333' },
      'two@f': { body: '#444444' },
      'one@ff': { device: 'phone' },
    },
    slots: { 'phone.1@f': 'a1' },
    starts: { 'phone.2@f': { asset: 'a2', at: 1.5 } },
  })
  const own = savedFilm(film, changed, { id: 'my-f', name: 'Mine' })
  const all = product([shot, video, desk])
  const drawn = (f: typeof film, d: FilmDocument) => {
    const { job } = planFilm(all, f, d)
    return { ...job, film: { ...job.film, id: '', name: '' } }
  }

  it('is a valid film that holds light, colours and devices', () => {
    expect(parseFilm(JSON.parse(JSON.stringify(own)))).toEqual(own)
    expect(own.stage.look).toBe('glow')
    expect(own.theme).toEqual({ ...film.theme, ground: '#101010' })
    expect(own.devices.map((d) => [d.device, d.body])).toEqual([
      ['iphone', '#333333'],
      ['phone', '#444444'],
      ['laptop', undefined],
    ])
  })
  it('looks the same as before it was kept, and the first film goes back to how it came', () => {
    const kept = withFilmKept(changed, film, own)
    expect(drawn(own, kept)).toEqual(drawn(film, changed))
    expect([isFilmChanged(film, changed), isFilmChanged(film, kept), isFilmChanged(own, kept)]).toEqual([
      true,
      false,
      false,
    ])
    // Nothing of another film is touched, also not of one whose name ends the same.
    expect(kept.looks).toEqual({ other: 'dark' })
    expect(kept.devices['one@ff']).toEqual({ device: 'phone' })
    expect(kept.slots).toEqual({ 'phone.1@f': 'a1', 'phone.1@my-f': 'a1' })
  })
  it('can be changed again and updated in place', () => {
    const again = { ...withFilmKept(changed, film, own), looks: { 'my-f': 'soft' } }
    expect(isFilmChanged(own, again)).toBe(true)
    const updated = savedFilm(own, again, own)
    const settled = withFilmKept(again, own, own)
    expect(isFilmChanged(updated, settled)).toBe(false)
    expect(drawn(updated, settled)).toEqual(drawn(own, again))
  })
  it('loses its changes when they are discarded, and keeps what is on its screens', () => {
    const back = withoutFilmChanges(changed, film)
    expect(isFilmChanged(film, back)).toBe(false)
    expect([back.slots, back.starts]).toEqual([changed.slots, changed.starts])
  })
  it('is found among ours, and another one is used once it is gone', () => {
    const chosen = { ...all, cinematics: doc({ filmId: 'my-f' }) }
    expect(filmOf(chosen, [own])).toBe(own)
    expect(listFilms(chosen, [own]).map((f) => f.film)).toContain(own)
    expect(filmOf(chosen).id).not.toBe('my-f')
  })
})

describe('planPortrait', () => {
  const on = (device: DeviceId, n: number, mime?: string): Asset => {
    const it = DEVICES[device]
    const [w, h] = 'screen' in it ? it.screen : [1600, 1000]
    return { ...asset(n, w, h, mime), device }
  }
  const every = product(DEVICE_IDS.map((id, i) => on(id, i + 1)))
  it.each(DEVICE_IDS)('is of %s with a capture of its own, whatever comes first', (id) => {
    for (const p of [every, { ...every, assets: every.assets.toReversed() }]) {
      const { job, media } = planPortrait(p, id, '#ffffff')
      expect(job.film.devices.map((d) => d.device)).toEqual([id])
      expect(Object.values(media).map((a) => a?.device)).toEqual([id])
    }
  })
  it.each(DEVICE_IDS)('is of %s when only others have captures', (id) => {
    // Where the proportions are exactly the same, theirs help out.
    const others = every.assets.filter((a) => a.device !== id)
    expect(planPortrait({ ...every, assets: others }, id, '#ffffff').job.film.devices[0]!.device).toBe(id)
  })
  it('shows what another one of its kind has, and nothing of any other kind', () => {
    const shown = (from: DeviceId) => {
      const { job, media } = planPortrait(product([on(from, 1)]), 'android-round', '#ffffff')
      expect(job.film.devices[0]!.device).toBe('android-round')
      return Object.values(media).map((a) => a?.device)
    }
    expect(shown('iphone-pro')).toEqual(['iphone-pro'])
    expect(shown('android-tablet')).toEqual([undefined])
  })
  it('shows a screenshot rather than a recording, which may begin on an empty screen', () => {
    const both = product([on('iphone', 1, 'video/mp4'), on('iphone', 2)])
    expect(Object.values(planPortrait(both, 'iphone', '#ffffff').media).map((a) => a?.id)).toEqual(['a2'])
    const one = product([on('iphone', 1, 'video/mp4')])
    expect(Object.values(planPortrait(one, 'iphone', '#ffffff').media).map((a) => a?.id)).toEqual(['a1'])
  })
})
