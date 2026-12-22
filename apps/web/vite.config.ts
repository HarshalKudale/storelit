import { readdirSync, readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** The licences of the fonts and of three.js ask that their text goes wherever they go. */
const licences = (): Plugin => ({
  name: 'licences',
  apply: 'build',
  generateBundle() {
    const fonts = new URL('./node_modules/@fontsource-variable/', import.meta.url)
    const three = new URL('../../packages/render/node_modules/three/LICENSE', import.meta.url)
    const source = [
      ...readdirSync(fonts)
        .sort()
        .map((name) => [name, new URL(`${name}/LICENSE`, fonts)] as const),
      ['three.js', three] as const,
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
