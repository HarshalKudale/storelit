import { sceneryLoader } from '@storelit/render/scenery'
import { isWeb } from '../edition'

const files = import.meta.glob<string>('../../../../packages/render/sets/*.avif', {
  query: '?url',
  import: 'default',
  eager: true,
})
/** The photographed sets and things that a picture shows, read when the first one asks for them. */
export const sceneryFor = sceneryLoader(async (file) => {
  const found = await fetch(files[`../../../../packages/render/sets/${file}`]!)
  if (!found.ok)
    throw new Error(
      `A part of Storelit is missing: the set “${file}”. ${isWeb ? 'Reload the page.' : 'Install it again.'}`,
    )
  return found.blob()
})
