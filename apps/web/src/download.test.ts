import { expect, it, vi } from 'vitest'
import { zipName } from './download'

// It looks for its key in the page.
vi.mock('./api', () => ({ api: {} }))

it('names a ZIP after the product and what is in it', () => {
  expect(zipName('Trail Two', ['play-store'])).toBe('trail-two-play-store.zip')
  expect(zipName('Trail: “Maps”!', ['play-store', 'app-store'])).toBe('trail-maps-store-kits.zip')
  expect(zipName('हिमालय नक्शा', ['play-store'])).toBe('हिमालय-नक्शा-play-store.zip')
  expect(zipName('../../?', ['play-store'])).toBe('storelit-play-store.zip')
})
