import { readdirSync, readFileSync } from 'node:fs'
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
  '../../packages/render/node_modules/three',
  '../../packages/schema/node_modules/zod',
]

/** The licences of the fonts and libraries ask that their text goes wherever they go. */
const licences = (): Plugin => ({
  name: 'licences',
  apply: 'build',
  generateBundle() {
    const fonts = new URL('./node_modules/@fontsource-variable/', import.meta.url)
    const source = [
      ...readdirSync(fonts)
        .sort()
        .map((name) => [name, new URL(`${name}/LICENSE`, fonts)] as const),
      ...LIBRARIES.map((path) => [path.split('/').at(-1), new URL(`${path}/LICENSE`, import.meta.url)] as const),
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
  build: { assetsInlineLimit: 0 },
})
