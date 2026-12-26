import { loadModels } from '@storelit/render/models'
import { isWeb } from '../edition'

const files = import.meta.glob<string>('../../../../packages/render/models/*.glb', {
  query: '?url',
  import: 'default',
  eager: true,
})
/** Resolves once every device can be drawn. */
export const modelsReady = () =>
  loadModels(async (id) => {
    const found = await fetch(files[`../../../../packages/render/models/${id}.glb`]!)
    if (!found.ok)
      throw new Error(
        `A part of Storelit is missing: the 3D devices. ${isWeb ? 'Reload the page.' : 'Install it again.'}`,
      )
    return found.arrayBuffer()
  })
