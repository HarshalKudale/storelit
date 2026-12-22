import { readdirSync, readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** The fonts' licence asks that its text goes wherever the fonts go. */
const fontLicences = (): Plugin => ({
  name: 'font-licences',
  apply: 'build',
  generateBundle() {
    const fonts = new URL('./node_modules/@fontsource-variable/', import.meta.url)
    const source = readdirSync(fonts)
      .sort()
      .map((name) => `${name}\n\n${readFileSync(new URL(`${name}/LICENSE`, fonts), 'utf8').trim()}\n`)
      .join(`\n${'='.repeat(80)}\n\n`)
    this.emitFile({ type: 'asset', fileName: 'font-licences.txt', source })
  },
})

export default defineConfig({
  base: '/',
  plugins: [react(), tailwindcss(), fontLicences()],
  worker: { format: 'es' },
  build: { assetsInlineLimit: 0 },
})
