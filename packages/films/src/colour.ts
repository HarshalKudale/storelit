import { shapeOf } from '@storelit/schema'
import type { Film, FilmDevice, FilmTheme, LookId, Shot } from './schema'

/** A theme colour by its name, or the fixed one itself. */
export const colourIn = (film: Film, name: string) =>
  name.startsWith('#') ? name : film.theme[name as keyof Film['theme']]
/** What words stand on: the wall where a lit stage has one, or else what is behind everything. */
export const groundOf = (film: Film, shot?: Pick<Shot, 'sky'>) =>
  colourIn(film, film.stage.wall?.color ?? shot?.sky ?? film.stage.sky)

/** Ids that say where a device stands and not what it is. */
const PLACES = /^(left|right|middle|front|back|first|second|third|low|high)$/
/** Ids that say what the film was made with, where another kind of device can be too: a tablet in Hero. */
const KINDS = /^(phone|tablet|laptop)$/
/** A device of a film as people call it: "phone", "left phone". */
export function calledIn({ id, device }: Pick<FilmDevice, 'id' | 'device'>): string {
  const shape = shapeOf(device)
  const kind = shape === 'tablet' ? 'tablet' : shape === 'desktop' ? 'computer' : 'phone'
  if (PLACES.test(id)) return `${id} ${kind}`
  if (KINDS.test(id)) return device === 'imac' || device === 'monitor' ? 'display' : kind === 'computer' ? id : kind
  return id.replace(/-/g, ' ')
}
/** Lights whose lamps have some of the accent colour in them. */
export const TINTED: readonly LookId[] = ['dark', 'glow']
/** Lights in which nothing comes from what is around the set. */
export const DARK_AROUND: readonly LookId[] = ['dark', 'glow', 'black']
/** The light in which what is behind everything stays black, whatever its colour is. */
export const BLACK_BEHIND: LookId = 'black'
/** The theme's colours that a film uses, each named by what it paints: "Backdrop, floor and blocks". */
export function coloursOf({ kit, stage, props, devices, shots }: Film): { key: keyof FilmTheme; name: string }[] {
  const { sky, low, floor, wall, look } = stage
  /** Things of several colours are told apart by their names, as far as those are few. */
  const things = (key: string) => {
    const names = [...new Set(props.filter((p) => p.color === key).map((p) => p.id.replace(/-.*/, '')))]
    return !names.length || (kit && names.length < 3 && props.some((p) => p.color !== key)) ? names : ['blocks']
  }
  const bodies = (key: string) => {
    const ids = devices.filter((d) => d.body === key).map(calledIn)
    if (ids.length < devices.length) return ids
    return [ids.length > 1 ? 'devices' : 'device']
  }
  return (['ground', 'alt', 'accent', 'ink'] as const).flatMap((key) => {
    const lit = look !== BLACK_BEHIND
    const behind = lit && !wall && (shots.some((s) => (s.sky ?? sky) === key) || low === key)
    const paints = [
      ...(behind ? ['backdrop'] : []),
      ...(lit && wall?.color === key ? ['wall'] : []),
      // A wall is all that is seen of what is behind. The rest of it still gives light.
      ...(wall && sky === key && wall.color !== key && !DARK_AROUND.includes(look) ? ['light around'] : []),
      ...(floor === key ? ['floor'] : []),
      ...things(key),
      ...bodies(key),
      ...(!behind && shots.some((s) => s.enter?.by === 'sweep' && s.enter.color === key) ? ['changes of scene'] : []),
      ...(key === 'ink' && shots.some((s) => s.words) ? ['words'] : []),
      ...(key === 'accent' && TINTED.includes(look) ? ['edge light'] : []),
    ]
    if (!paints.length) return []
    const name = [paints.slice(0, -1).join(', '), paints.at(-1)!].filter(Boolean).join(' and ')
    return [{ key, name: `${name.charAt(0).toUpperCase()}${name.slice(1)}` }]
  })
}
