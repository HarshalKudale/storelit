import { type Film, FilmSchema } from './schema'

export * from './schema'
export * from './time'

// Adding a film means adding a file in data/. Nothing else.
const files = import.meta.glob('../data/*.json', { eager: true, import: 'default' })
export const parseFilm = (data: unknown): Film => FilmSchema.parse(data)
export const films: Film[] = Object.keys(files)
  .sort()
  .map((path) => parseFilm(files[path]))
  .sort((a, b) => a.order - b.order)
