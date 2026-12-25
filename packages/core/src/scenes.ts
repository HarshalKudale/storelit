/**
 * What someone changed in one scene of a film and in no other: first of all what its screens show. It is kept under the
 * scene's id, never its place in the film, and both layouts of a folding phone share it.
 */
import { aloneIn, type Film, type FilmDevice, runsOn, type Shot, slotAlone, slotBy, slotShared } from '@storelit/films'
import { foldingOf, SIDES, type Side } from '@storelit/schema'
import { type FilmChanges, inFilm } from './film'

/** The id under which both layouts of a pair keep what they share: that of the one for shut phones. */
export const pairOf = ({ id, otherScreen }: Pick<Film, 'id' | 'otherScreen'>) =>
  otherScreen && otherScreen < id ? otherScreen : id
/** Key of what a device shows in one scene. A folding phone has one for each of its screens. */
export const screenKey = (film: Pick<Film, 'id' | 'otherScreen'>, scene: string, device: string, side?: Side) =>
  inFilm({ id: pairOf(film) }, [scene, device, ...(side ? [side] : [])].join('.'))
/** The screens that a device has: two on a folding phone. */
export const sidesOf = ({ device }: Pick<FilmDevice, 'device'>): readonly (Side | undefined)[] =>
  foldingOf(device) ? SIDES : [undefined]

/** Whether someone chose what a device shows in a scene, or where a recording starts there. */
export const isChosenIn = (film: Film, doc: Pick<FilmChanges, 'slots' | 'starts'>, shot: Shot, own: FilmDevice) =>
  sidesOf(own).some((side) => {
    const key = screenKey(film, shot.id, own.id, side)
    return key in doc.slots || key in doc.starts
  })

/** Whether a device shows in a shot what it did in the one before, as the film was made. */
export const goesAlong = (shot: Shot, own: Pick<FilmDevice, 'id' | 'slot'>) => {
  const slot = shot.slots[own.id]
  return !!shot.follows && (!slot || (!!aloneIn(slot) && slotShared(slot) === slotShared(own.slot)))
}

/**
 * The film with a slot of its own for every screen that someone gave a capture in one scene alone. `made` is the film as
 * it stands, `film` the preset, and `shows` says what is on a slot. A scene that goes on without a cut shows what the one
 * before does, and so does one that was given the same: then a recording runs on.
 */
export function withOwnScreens(
  film: Film,
  made: Film,
  doc: Pick<FilmChanges, 'slots' | 'starts'>,
  shows: (slot: string) => string | undefined,
): Film {
  if (film.kit || !made.shots.some((s) => made.devices.some((d) => isChosenIn(film, doc, s, d)))) return made
  const last = new Map<string, string>()
  const shots = made.shots.map((shot, nth) => {
    const slots = { ...shot.slots }
    for (const d of made.devices) {
      const named = shot.slots[d.id]
      const [base, before] = [named ?? d.slot, last.get(d.id)]
      const on = () => {
        if (isChosenIn(film, doc, shot, d)) {
          const own = slotAlone(base, shot.id, d.id)
          const starts = sidesOf(d).some((side) => screenKey(film, shot.id, d.id, side) in doc.starts)
          const isSame = (side: Side | undefined) =>
            side ? shows(slotBy(own, side)) === shows(slotBy(before!, side)) : shows(own) === shows(before!)
          return before && !starts && sidesOf(d).every(isSame) ? before : own
        }
        if (shot.follows && !named) return undefined
        return before && base === slotShared(before) && runsOn(made, nth) ? before : base
      }
      const slot = on()
      if (slot) slots[d.id] = slot
      if (shot.hide.includes(d.id)) last.delete(d.id)
      else last.set(d.id, slot ?? before ?? base)
    }
    return { ...shot, slots }
  })
  return {
    ...made,
    shots,
    // It is held the way that the first capture on it needs. A story sees to that itself, once it knows its scenes.
    devices: made.devices.map((d) => {
      const seen = shots.filter((s) => !s.hide.includes(d.id)).flatMap((s) => s.slots[d.id] ?? [])
      const slot = film.story ? undefined : seen.find((slot) => shows(slot))
      return { ...d, slot: slot ?? seen[0] ?? d.slot }
    }),
  }
}
