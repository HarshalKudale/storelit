/**
 * Folding phones in a film. Its file names one half of each and that half's screen, and the angle says which screen is on:
 * the outer one up to 90 degrees, and past that the inner one.
 */
import { deviceBy, hingeOf, OPENS, SIDES, type Side, sideAt } from '@storelit/schema'
import type { Film, FilmDevice, Shot } from './schema'

type Folding = Pick<FilmDevice, 'id' | 'device' | 'fold'>
/** The angles between which the hinge of a folding phone goes in a shot, the lower one first. */
export function hingeIn(shot: Shot, own: Folding): readonly [number, number] | undefined {
  const rest = hingeOf(own.device, own.fold)
  if (rest === undefined) return undefined
  const { from, to } = shot.moves[own.id] ?? {}
  const ends = [from, to].map((end) => hingeOf(own.device, rest + (end?.fold ?? 0))!)
  return [Math.min(...ends), Math.max(...ends)]
}
/** Between these angles one screen of a folding phone gives way to the other, while its hinge moves. */
const FADES = [84, 96] as const
/**
 * How bright the inner screen is, from 0 to 1, on a hinge that goes from one angle to another. The outer one has the rest.
 * Where the hinge rests, or stays on one side, one of them is fully on.
 */
export function innerAt(fold: number, [least, most]: readonly [number, number] = [fold, fold]): number {
  if (least > OPENS) return 1
  if (most <= OPENS) return 0
  const [from, to] = [Math.max(FADES[0], least), Math.min(FADES[1], most)]
  const t = Math.min(1, Math.max(0, (fold - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
/** The screens of a folding phone that are on in a shot. Undefined for any other device. */
export function sidesIn(shot: Shot, own: Folding): Side[] | undefined {
  const ends = hingeIn(shot, own)
  return ends && [...(ends[0] <= OPENS ? (['cover'] as const) : []), ...(ends[1] > OPENS ? (['inner'] as const) : [])]
}

/** The screen of a folding phone that a slot is on. Undefined for a slot of any other device. */
export const sideOf = (slot: string): Side | undefined => SIDES.find((side) => slot.startsWith(`${side}.`))
/** The same place on one of a folding phone's screens: `cover.2` for `inner.2`. Any other slot is itself. */
export const slotBy = (slot: string, side: Side) => (sideOf(slot) ? `${side}.${slot.split('.')[1]}` : slot)
/**
 * The screen of a device in one scene alone, where someone chose what it shows there. It is named after the slot whose
 * place it takes, so that everything else picks and draws it like that one: `phone.1:close/phone`.
 */
export const slotAlone = (slot: string, scene: string, device: string) => `${slotShared(slot)}:${scene}/${device}`
/** The slot whose place it takes, or the slot itself. */
export const slotShared = (slot: string) => slot.split(':')[0]!
export function aloneIn(slot: string): { scene: string; device: string } | undefined {
  const [scene, device] = slot.split(':')[1]?.split('/') ?? []
  return scene && device ? { scene, device } : undefined
}
/** Which of its kind a slot is, from 1. */
export const nthOf = (slot: string) => Number.parseInt(slot.split('.')[1]!, 10)
/** A slot, and for one of a folding phone the one on its other screen too, the outer first. */
export const bothBy = (slot: string) => (sideOf(slot) ? SIDES.map((side) => slotBy(slot, side)) : [slot])
type Shown = Pick<Film, 'devices' | 'shots'>
/** The slots that a film names, in the order they first appear. */
export const slotsNamed = (film: Shown): string[] => [
  ...new Set([...film.devices.map((d) => d.slot), ...film.shots.flatMap((s) => Object.values(s.slots))]),
]
/**
 * The slots of a film in the order they first appear. A folding phone that opens or closes on camera has two in one
 * place, the outer screen first.
 */
export function slotsOf(film: Shown): string[] {
  const isOn = (slot: string) =>
    film.shots.some((s) =>
      film.devices.some(
        (d) =>
          slotBy(s.slots[d.id] ?? d.slot, sideOf(slot)!) === slot &&
          !s.hide.includes(d.id) &&
          sidesIn(s, d)?.includes(sideOf(slot)!),
      ),
    )
  const named = slotsNamed(film)
  return [...new Set(named.flatMap((slot) => bothBy(slot).filter((s) => named.includes(s) || isOn(s))))]
}

/**
 * The film with every folding phone named by the screen that is on where it rests. Someone may have opened or shut it
 * since the film was made.
 */
export function atRest<T extends Shown>(film: T): T {
  const sides = new Map(
    film.devices.flatMap((d) => {
      const rest = hingeOf(d.device, d.fold)
      const side = rest === undefined ? undefined : sideAt(rest)
      return side && deviceBy(d.device, side) !== d.device ? [[d.id, side] as const] : []
    }),
  )
  if (!sides.size) return film
  return {
    ...film,
    devices: film.devices.map((d) => {
      const side = sides.get(d.id)
      if (!side) return d
      const also = d.also && { also: d.also.map((id) => deviceBy(id, side)) }
      return { ...d, device: deviceBy(d.device, side), slot: slotBy(d.slot, side), ...also }
    }),
    shots: film.shots.map((s) => ({
      ...s,
      slots: Object.fromEntries(
        Object.entries(s.slots).map(([id, slot]) => [id, sides.has(id) ? slotBy(slot, sides.get(id)!) : slot]),
      ),
    })),
  }
}
/** The film with the hinge of a phone going no further than from `least` to `most` where it moves. */
export function hingedWithin(film: Film, limits: (shot: Shot, own: FilmDevice) => readonly [number, number]): Film {
  const shots = film.shots.map((shot) => {
    const moves = { ...shot.moves }
    for (const d of film.devices) {
      const [rest, move] = [hingeOf(d.device, d.fold), moves[d.id]]
      if (rest === undefined || !(move?.from?.fold || move?.to?.fold)) continue
      const [least, most] = limits(shot, d)
      // Measured from where it rests, so that it sets out at once and does not wait at an end.
      const end = <T extends { fold?: number | undefined }>(at: T | undefined) =>
        at?.fold ? { ...at, fold: Math.min(most, Math.max(least, rest + at.fold)) - rest } : at
      moves[d.id] = { ...move, from: end(move.from), to: end(move.to) }
    }
    return { ...shot, moves }
  })
  return { ...film, shots }
}
