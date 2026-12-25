/** For tests: how far the folding phones of a picture can be open. Each layout is there for some of it. */
import { choicesAt } from '@storelit/core'
import { atRest, type Film, hingedWithin } from '@storelit/films'
import { type DeviceId, foldingOf, screenOf } from '@storelit/schema'

/** Up to 90 degrees the outer screen is on, and past that the inner one. */
export const SHUT = [0, 30, 60, 90] as const
export const OPEN = [91, 110, 130, 180] as const
/** In a picture of several: shut, at the turn on both sides of it, and flat. */
const MIXED = [0, 90, 110, 180] as const
/** Every way to give each of `count` places one of these. */
const every = <T>(of: readonly T[], count: number): T[][] =>
  Array.from({ length: of.length ** count }, (_, n) =>
    Array.from({ length: count }, (_, i) => of[Math.floor(n / of.length ** i) % of.length]!),
  )
const isAlike = (all: readonly unknown[]) => new Set(all).size < 2
/**
 * The angles of the phones of one picture, one list for each way they can be. The layout for shut phones is there while
 * all of them are, the other one as soon as one is open. A film without a second layout has all of it.
 */
export function anglesOfAll(layout: 'shut' | 'open' | 'only', count: number): number[][] {
  const alike = [...(layout === 'open' ? [] : SHUT), ...(layout === 'shut' ? [] : OPEN)].map((fold) =>
    Array<number>(count).fill(fold),
  )
  const isHere = (all: readonly number[]) => layout === 'only' || all.some((fold) => fold > 90) === (layout === 'open')
  return [...alike, ...every(MIXED, count).filter((all) => !isAlike(all) && isHere(all))]
}
export const layoutOf = (made: { id: string; otherScreen?: string | undefined }) =>
  !made.otherScreen ? 'only' : made.id.endsWith('-open') ? 'open' : 'shut'

/**
 * On its way to a right angle a phone turns its outer screen from the viewer, before its inner one comes on. What is on it
 * can hardly be seen then, which is no fault of the picture.
 */
export const isHalfway = (fold: number) => fold >= 60 && fold <= 90

export interface HingeCast {
  name: string
  film: Film
  /** Width / height of what is on each phone, which says how it is held. */
  aspects: Record<string, number>
}
/** A film as it is planned with these phones, that far open. Every capture is upright, or `turned` the other way. */
export function castWith(
  film: Film,
  device: DeviceId,
  folds: readonly number[],
  turned: readonly boolean[],
): HingeCast {
  const devices = film.devices.map((d, i) => ({ ...d, device, fold: folds[i]! }))
  const cast = hingedWithin(atRest({ ...film, devices }), () => [0, 180])
  const name = cast.devices.map((d, i) => `${d.device} ${d.fold}°${turned[i] ? ' on its side' : ''}`).join(', ')
  const aspects = cast.devices.map((d, i) => [d.id, turned[i] ? 1 / screenOf(d.device) : screenOf(d.device)] as const)
  return { name, film: cast, aspects: Object.fromEntries(aspects) }
}
/** A film of folding phones in every way that it can be, with either maker's. */
export function hingeCasts(film: Film): HingeCast[] {
  const count = film.devices.length
  const [none, all] = [Array<boolean>(count).fill(false), Array<boolean>(count).fill(true)]
  // One that is held on its side beside others that are not.
  const some = count > 1 ? [none.map((_, i) => i % 2 === 0), none.map((_, i) => i % 2 === 1)] : []
  return choicesAt(film.devices[0]!)
    .filter((id) => foldingOf(id))
    .flatMap((device) =>
      anglesOfAll(layoutOf(film), count).flatMap((folds) =>
        (isAlike(folds) ? [none, all] : [none, all, ...some]).map((turned) => castWith(film, device, folds, turned)),
      ),
    )
}
