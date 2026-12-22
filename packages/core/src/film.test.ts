import { parseFilm } from '@assetkit/films'
import { type Asset, FilmDocument, type Product, parseProduct } from '@assetkit/schema'
import { describe, expect, it } from 'vitest'
import { planFilm } from './index'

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
  it('says what is missing', () => expect(planFilm(product([shot]), film, doc()).missing).toMatch(/desktop/))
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
