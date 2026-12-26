/** Mockups and films are not part of the web version. Whoever asks first is told so, and nothing of them is loaded. */
import type { PlannedFilm } from '@storelit/core'
import type { Product } from '@storelit/schema'
import type { Studio } from './studio'

export type { Studio }

const nothing = (): never => {
  throw new Error('Mockups and films are made in the desktop app.')
}
export const canStage = () => false
export const canTrace = async () => false
export const shown = (): Studio => nothing()
export const filmWorker = (): Studio['draw'] => nothing()
export const supplyFilm = (_product: Product, _planned: PlannedFilm): Promise<void> => nothing()
export const apart = (): Studio & { close(): void } => nothing()
