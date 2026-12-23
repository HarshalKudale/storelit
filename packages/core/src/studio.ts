/**
 * Mockups in real light: scenes that stand still. A scene is a film of one shot, so what a user changes in one is kept
 * beside the changes to films, by the scene's id. Only which one is chosen, and which sizes are off, stands with the
 * kits. For people and agents they are mockups like the simple ones, on one list.
 */
import { type Film, type FormatId, STUDIO, scenes } from '@storelit/films'
import { MOCKUPS } from '@storelit/kits'
import type { FilmDocument, Product } from '@storelit/schema'
import { type PlannedFilm, planFilm } from './film'
import { emptyDocument } from './index'

/** How a device is seen in a picture, measured on the set by the page that draws it. */
export interface Seen {
  format: FormatId
  device: string
  /** Part of its screen that lies within the picture, 0 to 1. */
  inside: number
  /** Part of that which something else hides. */
  hidden: number
  /** Part of the picture that its screen takes up. */
  size: number
  /** Degrees that its screen is turned away from the camera. */
  turned: number
}
export interface Faults {
  seen: Seen[]
  /** In words, the ones worth changing something for. */
  problems: string[]
}

/** The user's changes as a film's are: the chosen scene is its film. */
export const studioDocument = (product: Product): FilmDocument => ({
  ...product.cinematics,
  filmId: product.documents[STUDIO]?.templateId ?? '',
  skip: product.documents[STUDIO]?.disabled ?? [],
  // The settings of films, which a picture has nothing of.
  quality: 'traced',
  resolution: '1080p',
  fps: 30,
})
/** The product with such a document kept, and its scene as the mockup on show. Films stay as they are. */
export function withStudioDocument(product: Product, doc: FilmDocument): Product {
  const { theme, looks, devices, slots, starts } = doc
  return {
    ...product,
    cinematics: { ...product.cinematics, theme, looks, devices, slots, starts },
    documents: {
      ...product.documents,
      [STUDIO]: {
        ...emptyDocument(doc.filmId),
        ...product.documents[STUDIO],
        templateId: doc.filmId,
        disabled: doc.skip,
      },
      [MOCKUPS.id]: {
        ...emptyDocument(doc.filmId),
        ...product.documents[MOCKUPS.id],
        templateId: doc.filmId,
      },
    },
  }
}

export const planScene = (product: Product, scene: Film): PlannedFilm =>
  planFilm(product, scene, studioDocument(product))

/** Every scene, ours and the user's own, with what this product lacks for it; those that lack nothing come first. */
export const listScenes = (product: Product, mine: readonly Film[] = []) =>
  [...scenes, ...mine]
    .map((film) => ({ film, missing: planFilm(product, film, { ...studioDocument(product), slots: {} }).missing }))
    .sort((a, b) => Number(!!a.missing) - Number(!!b.missing))
/** The scene that is the mockup on show. None when that is a simple one. */
export function sceneOf(product: Product, mine: readonly Film[] = []): Film | undefined {
  // Scenes used to have a place of their own, with its own choice.
  const chosen = product.documents[MOCKUPS.id] ?? product.documents[STUDIO]
  return [...scenes, ...mine].find((f) => f.id === chosen?.templateId)
}
