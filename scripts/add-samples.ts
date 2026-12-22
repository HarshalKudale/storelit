// Puts the sample products into the app as ordinary projects, with their words filled in for every kit they fit.
// Run: node scripts/add-samples.ts   (ASSETKIT_HOME chooses the folder, as for the app)
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import { readSample, sampleIds } from './samples/read.ts'

const home = process.env.ASSETKIT_HOME ?? join(homedir(), 'Assetkit')
const vite = await createServer({
  configFile: false,
  root: '.',
  logLevel: 'error',
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true },
})
try {
  const { createStore } = (await vite.ssrLoadModule(
    '/apps/server/src/store.ts',
  )) as typeof import('../apps/server/src/store.ts')
  const { kitsFor } = (await vite.ssrLoadModule(
    '/packages/kits/src/index.ts',
  )) as typeof import('../packages/kits/src/index.ts')
  const { templatesFor } = (await vite.ssrLoadModule(
    '/packages/templates/src/index.ts',
  )) as typeof import('../packages/templates/src/index.ts')

  const store = createStore(home)
  const present = (await store.list()).map((p) => p.name)
  for (const id of sampleIds()) {
    const { product, files, document } = readSample(id)
    if (present.includes(product.name)) {
      console.log(`${product.name} is already there.`)
      continue
    }
    const made = await store.create({ name: product.name, tagline: product.tagline, types: product.types })
    for (const f of files) await store.addAsset(made.product.id, 'png', f.data)
    const documents = Object.fromEntries(kitsFor(product.types).map((k) => [k.id, document(templatesFor(k.id)[0]!.id)]))
    await store.save(made.product.id, { ...product, id: made.product.id, revision: made.product.revision, documents })
    console.log(`${product.name}: ${made.folder}`)
  }
} finally {
  await vite.close()
}
