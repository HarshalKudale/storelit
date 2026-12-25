/** What a change says of single scenes of a film, for an agent. The rows of the editor do the same with `timeline.ts`. */
import { aloneIn, type Film, type FilmDevice, sideOf, slotBy, slotShared } from '@storelit/films'
import { foldingOf, type Product, SIDES, type Side } from '@storelit/schema'
import { assetNamed, screenFor, suitsDevice } from './change'
import { type FilmChanges, isVideo, onScreen, type PlannedFilm, placeOfSlot, planFilm, screensOf } from './film'
import { known, stop } from './refuse'
import {
  chosenOn,
  type Screen,
  scenesIn,
  whichIn,
  withScreenIn,
  withScreenInAll,
  withSlot,
  withStartIn,
} from './timeline'

/** As a change names the sides of a folding phone. */
const SIDE_NAMES = { outer: 'cover', inner: 'inner' } as const satisfies Record<string, Side>
const nameOfSide = (side: Side) => (side === 'cover' ? 'outer' : 'inner')
/**
 * The screens that a name in a change is for. A slot is that of the whole film, as in `phone.1`. In a film, `two.phone` is
 * what the phone shows in that scene alone, and `phone` what it shows in every one.
 */
function screensNamed(
  film: Film,
  doc: FilmChanges,
  name: string,
): { slot: string } | { slot?: undefined; own: FilmDevice; scene: string | undefined; side: Side | undefined } {
  const slots = screensOf(film)
  if (film.kit || slots.includes(name)) return { slot: known(`screen in ${film.id}`, name, slots, (s) => s) }
  const parts = name.split('.')
  // A scene may be called like a device, as "low" in Clay steps.
  const isAll = !film.devices.some((d) => d.id === parts[1]) && film.devices.some((d) => d.id === parts[0])
  const [scene, device, part] = isAll ? [undefined, ...parts] : parts
  const own = film.devices.find((d) => d.id === device)
  const side = part === undefined ? undefined : (SIDE_NAMES as Record<string, Side>)[part]
  const all = whichIn(film, doc)
  const isThere = own && (isAll || film.shots.some((s) => s.id === scene))
  if (!isThere || (part !== undefined && !side) || (side && !foldingOf(own.device))) {
    const named = [...new Set(all.map(({ scene, device }) => `${scene}.${device}`))]
    return stop(`There is no screen "${name}" in ${film.id}. There are: ${[...slots, ...named].join(', ')}.`)
  }
  if (isAll && film.story)
    stop(`${name}: Each scene of ${film.id} is about a capture of its own. Name the scene, as in "one.${device}".`)
  const its = all.filter((w) => w.device === own.id && (isAll || w.scene === scene))
  if (!its.length)
    stop(
      `${name}: "${own.id}" is not seen in "${scene}". It is in ${[...new Set(all.filter((w) => w.device === own.id).map((w) => w.scene))].join(', ')}.`,
    )
  return { own: own!, scene, side }
}
/** The captures of a change on their screens, and where recordings start. */
export function withScreens(
  product: Product,
  film: Film,
  was: FilmChanges,
  change: { screens?: Record<string, string | null> | undefined; starts?: Record<string, number> | undefined },
): FilmChanges {
  let doc = was
  for (const [name, file] of Object.entries(change.screens ?? {})) {
    const named = screensNamed(film, doc, name)
    const asset = file === null || file === 'auto' ? undefined : assetNamed(product, file)
    const id = file === 'auto' ? undefined : (asset?.id ?? null)
    if (named.slot !== undefined) {
      const { slot } = named
      if (asset) suitsDevice(product, asset, placeOfSlot(film, doc, slot), slot)
      doc = withSlot(film, doc, slot, id)
      continue
    }
    const { own, scene, side } = named
    const seen = scenesIn(film, doc, planFilm(product, film, doc)).flatMap((s) => s.screens)
    const its = seen.filter((s) => s.device === own.id && (scene === undefined || s.scene === scene))
    // A capture goes on the screen that it is from. Without one it is about those that are seen.
    const from = side ?? screenFor(product, asset)
    const folds = !!foldingOf(own.device)
    const sides: readonly (Side | undefined)[] = !folds
      ? [undefined]
      : from
        ? [from]
        : asset || id === null
          ? its.map((s) => s.side)
          : SIDES
    for (const side of new Set(sides)) {
      const on = its.find((s) => s.side === side)?.slot ?? its[0]!.slot
      if (asset) suitsDevice(product, asset, placeOfSlot(film, doc, side ? slotBy(on, side) : on), name)
      const which = { device: own.id, ...(side ? { side } : {}) }
      doc =
        scene === undefined ? withScreenInAll(film, doc, which, id) : withScreenIn(film, doc, { ...which, scene }, id)
    }
  }
  for (const [name, at] of Object.entries(change.starts ?? {})) {
    const named = screensNamed(film, doc, name)
    const planned = planFilm(product, film, doc)
    // In a story someone may have chosen it for the scene that it is of.
    const which = named.slot === undefined ? { ...named, device: named.own.id } : chosenOn(film, doc, named.slot)
    if (!which) {
      const slot = named.slot!
      const asset = planned.media[slot] ?? planned.behind[slot]
      if (!asset || !isVideo(asset)) return stop(`"${slot}" shows no recording, so it has no start.`)
      doc = { ...doc, starts: { ...doc.starts, [onScreen(film, slot)]: { asset: asset.id, at } } }
      continue
    }
    const { device, scene, side } = which
    const its = scenesIn(film, doc, planned)
      .flatMap((s) => s.screens)
      .filter((s) => s.device === device && (scene === undefined || s.scene === scene) && (!side || s.side === side))
    const on = its.find((s) => s.asset && isVideo(s.asset))
    if (!on) return stop(`"${name}" shows no recording, so it has no start.`)
    const start = { asset: on.asset!.id, at }
    if (scene !== undefined) {
      doc = withStartIn(film, doc, on, start)
      continue
    }
    // Without a scene it is where the recording starts that runs through all of them.
    const keys = its.flatMap((s) =>
      s.asset?.id !== start.asset || (s.by === 'scene' && s.runs)
        ? []
        : [onScreen(film, s.by === 'scene' ? s.slot : slotShared(s.slot))],
    )
    doc = { ...doc, starts: { ...doc.starts, ...Object.fromEntries(keys.map((key) => [key, start])) } }
  }
  return doc
}

/** What a change calls a slot: `phone.1` where it is that of the film, and `close.phone` for a scene's own. */
export function nameOfSlot(slot: string): string {
  const [alone, side] = [aloneIn(slot), sideOf(slot)]
  return alone ? [alone.scene, alone.device, ...(side ? [nameOfSide(side)] : [])].join('.') : slot
}
/** The scenes of a film for an agent, with the names that a change takes. */
export const describeScenes = (film: Film, doc: FilmChanges, planned: PlannedFilm) =>
  scenesIn(film, doc, planned).map(({ id, at, seconds, screens }) => {
    const nameOf = ({ device, side }: Screen) => [device, ...(side ? [nameOfSide(side)] : [])].join('.')
    const named = <T>(of: (s: Screen) => T | undefined) =>
      Object.fromEntries(
        screens.flatMap((s) => {
          const value = of(s)
          return value === undefined ? [] : [[nameOf(s), value]]
        }),
      )
    const [starts, own] = [named((s) => s.start), screens.filter((s) => s.by === 'scene').map(nameOf)]
    return {
      id,
      ...(seconds ? { at: Math.round(at * 100) / 100, seconds } : { leftOut: true }),
      screens: named((s) => s.asset?.name ?? null),
      ...(Object.keys(starts).length ? { starts } : {}),
      // Chosen for this scene alone.
      ...(own.length ? { own } : {}),
    }
  })
