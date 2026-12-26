import type { PlannedFilm } from '@storelit/core'
import type { Product } from '@storelit/schema'
import type { Remote } from 'comlink'
import type { FilmApi } from './film.worker'

/** Something that draws films by itself, with the files that it was given for that. */
export interface Studio {
  draw: Remote<FilmApi>
  /** Makes sure it holds everything that plays in a film. */
  supply(product: Product, planned: PlannedFilm): Promise<void>
}
