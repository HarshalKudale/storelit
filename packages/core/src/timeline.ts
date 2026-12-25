/**
 * What a film shows, scene by scene: how long each one is, and what is on every screen in it. The rows of the editor and
 * an agent read the same, and both choose a capture for one scene, or for all of them, with what is here.
 */
import {
  beginsAt,
  type Film,
  type FilmDevice,
  type Shot,
  sideOf,
  sidesIn,
  slotAlone,
  slotBy,
  slotShared,
  startsOf,
} from '@storelit/films'
import type { Asset, Side } from '@storelit/schema'
import { type FilmChanges, isVideo, onScreen, type PlannedFilm } from './film'
import { keysIn, withSwitches } from './keys'
import { screenKey, sidesOf } from './scenes'

/** One screen in one scene. A folding phone has one for each side that is seen there. */
export interface Screen {
  scene: string
  device: string
  side?: Side
  /** The screen in this scene alone, as `onScreen` and `placeOfSlot` take it. */
  slot: string
  asset?: Asset
  /** Who chose it: someone for this scene, someone for the whole film, or nobody, and the film took the one that is next. */
  by: 'scene' | 'film' | 'itself'
  /** Second of its recording that the scene begins with. */
  start?: number
  /** The recording goes on from the scene before. */
  runs?: true
}
export interface SceneShown {
  id: string
  /** Seconds in the film. One that a story leaves out has none, and stands where it would come in. */
  at: number
  seconds: number
  screens: Screen[]
}
type Choices = Pick<FilmChanges, 'slots' | 'starts' | 'keys'>
/** With the devices of each scene that someone switched on or off. */
const seenIn = (film: Film, doc: Choices) => withSwitches(film, keysIn(film, doc))

const byOf = (film: Film, doc: Choices, slot: string, alone: string) =>
  onScreen(film, alone) in doc.slots || onScreen(film, alone) in doc.starts
    ? 'scene'
    : onScreen(film, slotShared(slot)) in doc.slots
      ? 'film'
      : 'itself'
/** The sides that count of a device in a scene: those that are seen, or the one that is on where nothing says so. */
const sidesFor = (shot: Shot, own: FilmDevice): (Side | undefined)[] => sidesIn(shot, own) ?? [undefined]

/** Every scene of a film as it is planned, also those that a story leaves out. */
export function scenesIn(film: Film, doc: Choices, planned: PlannedFilm): SceneShown[] {
  const drawn = planned.job.film
  const starts = startsOf(drawn)
  const last = new Map<string, string>()
  const seen = new Map(
    drawn.shots.map((shot, nth) => {
      const at = starts[nth]!
      const screens = drawn.devices.flatMap((d) => {
        if (shot.hide.includes(d.id)) return []
        const slot = shot.slots[d.id] ?? d.slot
        return sidesFor(shot, d).map((side): Screen => {
          const on = side ? slotBy(slot, side) : slot
          const alone = slotAlone(on, shot.id, d.id)
          const asset = planned.media[on] ?? planned.behind[on]
          const key = `${d.id}/${side ?? ''}`
          const runs = last.get(key) === on
          last.set(key, on)
          return {
            scene: shot.id,
            device: d.id,
            ...(side ? { side } : {}),
            slot: alone,
            ...(asset ? { asset } : {}),
            by: byOf(film, doc, on, alone),
            ...(asset && isVideo(asset)
              ? {
                  start: Math.round(((planned.job.starts[on] ?? 0) + at - beginsAt(drawn, on)) * 100) / 100,
                  ...(runs ? { runs } : {}),
                }
              : {}),
          }
        })
      })
      return [shot.id, { id: shot.id, at, seconds: shot.seconds, screens }] as const
    }),
  )
  let at = 0
  return seenIn(film, doc).shots.map((shot): SceneShown => {
    const own = seen.get(shot.id)
    if (own) {
      at = own.at + own.seconds
      return own
    }
    const screens = drawn.devices.flatMap((d) => {
      if (shot.hide.includes(d.id)) return []
      const place = film.devices.find((x) => x.id === d.id)!
      const slot = shot.slots[d.id] ?? place.slot
      // Of a folding phone the screen that is on where it rests, as nothing moves it here.
      return sidesFor({ ...shot, moves: {} }, d).map((side): Screen => {
        const on = side ? slotBy(slot, side) : slot
        const alone = slotAlone(on, shot.id, d.id)
        return { scene: shot.id, device: d.id, ...(side ? { side } : {}), slot: alone, by: byOf(film, doc, on, alone) }
      })
    })
    return { id: shot.id, at, seconds: 0, screens }
  })
}

/** Which screen of a film is meant: that of a device in a scene. */
export type Which = Pick<Screen, 'scene' | 'device' | 'side'>
const less = <T>(all: Record<string, T>, keys: readonly string[]) =>
  Object.fromEntries(Object.entries(all).filter(([k]) => !keys.includes(k)))
/** The slot that the film itself has for a device in a scene. */
function namedIn(film: Film, shot: Shot, device: string, side: Side | undefined) {
  const slot = shot.slots[device] ?? film.devices.find((d) => d.id === device)!.slot
  return side ? slotBy(slot, side) : slot
}

/**
 * Puts a capture on a screen in one scene, and in no other. null leaves it empty, and with undefined the film takes the
 * one that is next again, also where another was chosen for the whole film: the other scenes then keep that.
 */
export function withScreenIn<D extends Choices>(
  film: Film,
  doc: D,
  { scene, device, side }: Which,
  id: string | null | undefined,
): D {
  const key = screenKey(film, scene, device, side)
  const starts = less(doc.starts, [key])
  if (id !== undefined) return { ...doc, starts, slots: { ...doc.slots, [key]: id } }
  const shared = namedIn(film, film.shots.find((s) => s.id === scene)!, device, side)
  const whole = onScreen(film, shared)
  const chosen = doc.slots[whole]
  if (chosen === undefined) return { ...doc, starts, slots: less(doc.slots, [key]) }
  const others = screensOn(film, doc, shared, side).filter((own) => own !== key)
  const start = doc.starts[whole]
  return {
    ...doc,
    slots: { ...Object.fromEntries(others.map((own) => [own, chosen])), ...less(doc.slots, [key, whole]) },
    // A recording goes on by itself where the next scene shows it too.
    starts: { ...(start && others[0] ? { [others[0]]: start } : {}), ...less(starts, [whole]) },
  }
}
/**
 * Puts a capture on a slot of the film, wherever nobody chose one for a scene. In a story each slot is the capture of one
 * scene, so both are the same choice and the later one counts.
 */
export function withSlot<D extends Choices>(film: Film, doc: D, slot: string, id: string | null | undefined): D {
  const key = onScreen(film, slot)
  const own = film.story ? screensOn(film, doc, slot, sideOf(slot)) : []
  const slots = less(doc.slots, [key, ...own])
  return { ...doc, slots: id === undefined ? slots : { ...slots, [key]: id }, starts: less(doc.starts, own) }
}
/** Where a slot of a story was chosen for its scene. */
export const chosenOn = (film: Film, doc: Choices, slot: string): Which | undefined =>
  film.story
    ? whichIn(film, doc).find(({ scene, device, side }) => {
        const key = screenKey(film, scene, device, side)
        const shot = film.shots.find((s) => s.id === scene)!
        return (key in doc.slots || key in doc.starts) && namedIn(film, shot, device, side) === slot
      })
    : undefined
/** The keys of every scene and device that a slot of the film is on. */
const screensOn = (film: Film, doc: Choices, slot: string, side: Side | undefined) =>
  seenIn(film, doc).shots.flatMap((s) =>
    film.devices
      .filter((d) => !s.hide.includes(d.id) && namedIn(film, s, d.id, side) === slot)
      .map((d) => screenKey(film, s.id, d.id, side)),
  )
/** Puts a capture on a device in every scene that it is seen in. A recording then runs through all of them. */
export function withScreenInAll<D extends Choices>(
  film: Film,
  doc: D,
  { device, side }: Omit<Which, 'scene'>,
  id: string | null | undefined,
  start?: D['starts'][string],
): D {
  const own = film.shots.map((s) => screenKey(film, s.id, device, side))
  const named = [
    ...new Set(
      seenIn(film, doc).shots.flatMap((s) => (s.hide.includes(device) ? [] : [namedIn(film, s, device, side)])),
    ),
  ]
  // One that another device shows as well is left to that one.
  const keys = named.flatMap((slot) => {
    const on = screensOn(film, doc, slot, side)
    return on.every((key) => own.includes(key)) ? [onScreen(film, slot)] : on.filter((key) => own.includes(key))
  })
  const [slots, starts] = [less(doc.slots, [...own, ...keys]), less(doc.starts, [...own, ...keys])]
  if (id === undefined) return { ...doc, slots, starts }
  return {
    ...doc,
    slots: { ...slots, ...Object.fromEntries(keys.map((key) => [key, id])) },
    starts: { ...starts, ...(start ? Object.fromEntries(keys.map((key) => [key, start])) : {}) },
  }
}
/** Lets the recording on a screen start at a second of its own when a scene does. */
export const withStartIn = <D extends Choices>(
  film: Film,
  doc: D,
  { scene, device, side }: Which,
  start: FilmChanges['starts'][string],
): D => ({ ...doc, starts: { ...doc.starts, [screenKey(film, scene, device, side)]: start } })
/** Every screen there is in a film: each device in each scene it is seen in, with both sides of a folding phone. */
export const whichIn = (film: Film, doc: Choices): Which[] =>
  seenIn(film, doc).shots.flatMap((s) =>
    film.devices.flatMap((d) =>
      s.hide.includes(d.id) ? [] : sidesOf(d).map((side) => ({ scene: s.id, device: d.id, ...(side ? { side } : {}) })),
    ),
  )
