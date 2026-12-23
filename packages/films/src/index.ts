import { type Film, FilmSchema } from './schema'

export * from './schema'
export * from './time'

// Adding a film means adding a file in data/. Nothing else.
const files = import.meta.glob('../data/*.json', { eager: true, import: 'default' })
export const parseFilm = (data: unknown): Film => FilmSchema.parse(data)
const read = (all: Record<string, unknown>) =>
  Object.keys(all)
    .sort()
    .map((path) => parseFilm(all[path]))
    .sort((a, b) => a.order - b.order)
export const films: Film[] = read(files)
/** Adding a studio scene means adding a file in studio/. */
export const scenes: Film[] = read(import.meta.glob('../studio/*.json', { eager: true, import: 'default' }))
