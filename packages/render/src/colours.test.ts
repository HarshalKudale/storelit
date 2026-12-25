/** The colours that the editor offers for a scene or film are those that are seen in it, and no others. */
import {
  allFilms,
  BLACK_BEHIND,
  coloursOf,
  DARK_AROUND,
  type Film,
  looksOf,
  parseFilm,
  scenes,
  TINTED,
} from '@storelit/films'
import { shapeOf } from '@storelit/schema'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { modelsFromDisk } from '../../../scripts/models/read'
import { TRACED } from './lamps'
import { LOOKS } from './looks'
import { createSets } from './sets'

await modelsFromDisk()
vi.mock('./surfaces', async (original) => {
  const paper = { map: null, roughnessMap: null, bumpScale: 1, metalness: 0, mean: 1, tile: 1, edge: 0.03 }
  return { ...(await original<object>()), surfaceOf: () => paper }
})
/** Remembers what a gradient or a picture was painted in. */
vi.stubGlobal(
  'OffscreenCanvas',
  class {
    painted: string[] = []
    getContext = () => ({
      createLinearGradient: () => ({ addColorStop: (_: number, c: string) => this.painted.push(c) }),
      fillRect() {},
      drawImage() {},
    })
  },
)
const KEYS = ['ground', 'ink', 'accent', 'alt'] as const
const ASPECT = { phone: 0.46, tablet: 0.75, desktop: 1.6, cover: 0.67, inner: 1.31 }
/** Every colour on a set: what things are made of, the lamps, and what is behind them. */
function onSet(film: Film) {
  const sets = createSets(() => new THREE.Texture(), 1)
  const aspects = Object.fromEntries(film.devices.map((d) => [d.id, ASPECT[shapeOf(d.device)]]))
  const { scene } = sets.pose(film, aspects, 0, 1, {}).set
  const found: string[] = []
  const add = (o: unknown) => {
    if (o instanceof THREE.Color) found.push(o.getHexString())
    if (o instanceof THREE.Texture) found.push(...((o.image as { painted?: string[] } | undefined)?.painted ?? []))
  }
  add(scene.background)
  scene.traverse((o) => {
    if (o instanceof THREE.Light) add(o.color)
    if (!(o instanceof THREE.Mesh)) return
    // The floor and what is behind have theirs at each corner.
    const corners = o.geometry.getAttribute('color')
    for (let n = 0; n < (corners?.count ?? 0); n++) add(new THREE.Color().fromBufferAttribute(corners, n))
    for (const m of [o.material].flat()) {
      add(m.color)
      add(m.map)
      for (const u of Object.values((m as THREE.ShaderMaterial).uniforms ?? {})) add(u.value)
    }
  })
  sets.clear()
  return found.join()
}

const inEveryLight = (scene: Film) =>
  looksOf(scene).flatMap((look) =>
    look === scene.stage.look ? [] : [parseFilm({ ...scene, stage: { ...scene.stage, look } })],
  )

describe('the colours of a scene or film', () => {
  it.each(
    [...scenes, ...scenes.flatMap(inEveryLight), ...allFilms].map((f) => [`${f.id}, ${f.stage.look}`, f] as const),
  )('are those that are seen in %s', (_, made) => {
    const own = coloursOf(made)
    expect(own.length).toBeGreaterThan(0)
    expect(new Set(own.map((c) => c.key)).size).toBe(own.length)
    const before = onSet(made)
    const wrong: string[] = []
    for (const key of KEYS) {
      const after = onSet(parseFilm({ ...made, theme: { ...made.theme, [key]: '#12fe34' } }))
      const name = own.find((c) => c.key === key)?.name
      // Words and what crosses the picture lie over the set. So does the sky of a shot, which is put on it as it is drawn.
      const over = made.shots.some((s) => s.sky === key || s.enter?.color === key || (key === 'ink' && s.words))
      if (!name && after !== before) wrong.push(`${key} is seen and not offered`)
      if (name && !over && after === before) wrong.push(`${key} is offered as ${name} and not seen`)
    }
    expect(wrong).toEqual([])
  })
  it('have names that say what they paint', () => {
    const names = (id: string) =>
      Object.fromEntries(coloursOf(scenes.find((s) => s.id === id)!).map((c) => [c.key, c.name]))
    expect(names('fold-clay')).toEqual({ ground: 'Backdrop, floor and blocks', ink: 'Devices' })
    expect(names('white-desk')).toEqual({ ground: 'Backdrop and floor', ink: 'Phone' })
    expect(names('blinds')).toEqual({ ground: 'Wall', alt: 'Floor', accent: 'Book', ink: 'Cup' })
  })
  it('know what the lamps of each light do, quick and traced', () => {
    const quick = Object.entries(LOOKS)
    const traced = Object.entries(TRACED)
    const those = (all: string[]) => all.sort()
    expect(those(quick.flatMap(([id, l]) => (l.back ? [] : [id])))).toEqual([BLACK_BEHIND])
    expect(those(quick.flatMap(([id, l]) => (l.tint ? [id] : [])))).toEqual([...TINTED].sort())
    expect(those(traced.flatMap(([id, l]) => (l.halo.tint || l.lamps.some((x) => x.tint) ? [id] : [])))).toEqual(
      [...TINTED].sort(),
    )
    expect(those(traced.flatMap(([id, l]) => (l.fill < 0.01 ? [id] : [])))).toEqual([...DARK_AROUND].sort())
  })
})
