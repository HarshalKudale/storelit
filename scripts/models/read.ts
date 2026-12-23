import { readFile } from 'node:fs/promises'
import { loadModels } from '../../packages/render/src/models'

/** Loads the device models in Node, for tests. */
export const modelsFromDisk = () =>
  loadModels(
    async (id) =>
      new Uint8Array(await readFile(new URL(`../../packages/render/models/${id}.glb`, import.meta.url))).buffer,
  )
