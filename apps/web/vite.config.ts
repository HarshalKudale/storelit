import { readdirSync, readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** What ends up in the built app and its server, besides the fonts. react's text also covers scheduler. */
const LIBRARIES = [
  './node_modules/comlink',
  './node_modules/react',
  './node_modules/react-dom',
  './node_modules/zustand',
  '../../packages/export/node_modules/fflate',
  '../../packages/export/node_modules/mediabunny',
  '../../packages/render/node_modules/oidn-webgpu',
  '../../packages/render/node_modules/three',
  '../../packages/render/node_modules/three-gpu-pathtracer',
  '../../packages/render/node_modules/three-mesh-bvh',
  '../../packages/render/weights',
  '../../packages/schema/node_modules/zod',
]

/** A library that only another one of ours uses lies beside it in pnpm's store. */
const oidn = realpathSync(fileURLToPath(new URL('../../packages/render/node_modules/oidn-webgpu', import.meta.url)))
const FLOAT16 = new URL('./@petamoriken/float16', pathToFileURL(oidn)).href
/** Name in the list, where the folder's does not say it. */
const NAMES: Record<string, string> = { weights: 'Open Image Denoise weights' }
/** Who made the 3D models of the devices, which their licence asks to say. */
const MODELS = new URL('../../packages/render/models/CREDITS.md', import.meta.url)

/** The licences of the fonts, libraries and models ask that their text goes wherever they go. */
const licences = (): Plugin => ({
  name: 'licences',
  apply: 'build',
  generateBundle() {
    const fonts = new URL('./node_modules/@fontsource-variable/', import.meta.url)
    const source = [
      ...readdirSync(fonts)
        .sort()
        .map((name) => [name, new URL(`${name}/LICENSE`, fonts)] as const),
      ...[...LIBRARIES, FLOAT16].map(
        (path) =>
          [
            NAMES[path.split('/').at(-1)!] ?? path.split('/').at(-1),
            new URL(`${path}/LICENSE`, import.meta.url),
          ] as const,
      ),
      ['3D models of devices', MODELS] as const,
    ]
      .map(([name, file]) => `${name}\n\n${readFileSync(file, 'utf8').trim()}\n`)
      .join(`\n${'='.repeat(80)}\n\n`)
    this.emitFile({ type: 'asset', fileName: 'licences.txt', source })
  },
})

export default defineConfig({
  base: '/',
  plugins: [react(), tailwindcss(), licences()],
  worker: { format: 'es' },
  build: {
    assetsInlineLimit: 0,
    rollupOptions: { input: ['index.html', 'hidden.html'].map((f) => fileURLToPath(new URL(f, import.meta.url))) },
  },
})
