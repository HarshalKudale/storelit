import type { Film, Shot } from './schema'

/** A theme colour by its name, or the fixed one itself. */
export const colourIn = (film: Film, name: string) =>
  name.startsWith('#') ? name : film.theme[name as keyof Film['theme']]
/** What words stand on: the wall where a lit stage has one, or else what is behind everything. */
export const groundOf = (film: Film, shot?: Pick<Shot, 'sky'>) =>
  colourIn(film, film.stage.wall?.color ?? shot?.sky ?? film.stage.sky)
