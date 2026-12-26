import { readdirSync, readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { CSP } from '../server/src/csp.ts'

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
/** What only films are drawn with, so it is not in the web version. */
const FOR_FILMS = ['mediabunny', 'oidn-webgpu', 'three-gpu-pathtracer', 'three-mesh-bvh', 'weights', 'float16']
/** Name in the list, where the folder's does not say it. */
const NAMES: Record<string, string> = { weights: 'Open Image Denoise weights' }

/** The licences of the fonts and libraries ask that their text goes wherever they go. */
const licences = (without: readonly string[] = []): Plugin => ({
  name: 'licences',
  apply: 'build',
  generateBundle() {
    const fonts = new URL('./node_modules/@fontsource-variable/', import.meta.url)
    const source = [
      ...readdirSync(fonts)
        .sort()
        .map((name) => [name, new URL(`${name}/LICENSE`, fonts)] as const),
      ...[...LIBRARIES, FLOAT16]
        .map((path) => ({ path, folder: path.split('/').at(-1)! }))
        .filter(({ folder }) => !without.includes(folder))
        .map(({ path, folder }) => [NAMES[folder] ?? folder, new URL(`${path}/LICENSE`, import.meta.url)] as const),
    ]
      .map(([name, file]) => `${name}\n\n${readFileSync(file, 'utf8').trim()}\n`)
      .join(`\n${'='.repeat(80)}\n\n`)
    this.emitFile({ type: 'asset', fileName: 'licences.txt', source })
  },
})

/**
 * The web version is served by GitHub Pages, which sends no headers of ours: its policy is in the page instead. There is
 * no server to have a key for. In a page `frame-ancestors` means nothing.
 */
const policyInPage = (): Plugin => ({
  name: 'policy-in-page',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => {
      const token = /<meta name="storelit-token"[^>]*>/
      if (!token.test(html)) throw new Error('index.html has no place for the content policy.')
      const policy = CSP.split('; ').filter((rule) => !rule.startsWith('frame-ancestors'))
      return html.replace(token, `<meta http-equiv="Content-Security-Policy" content="${policy.join('; ')}" />`)
    },
  },
})

const pages = (...names: string[]) => names.map((name) => fileURLToPath(new URL(name, import.meta.url)))

export default defineConfig(({ mode }) => {
  // See src/edition.ts.
  const isWeb = mode === 'web'
  return {
    base: isWeb ? '/storelit/' : '/',
    plugins: [react(), tailwindcss(), licences(isWeb ? FOR_FILMS : []), ...(isWeb ? [policyInPage()] : [])],
    ...(isWeb ? { resolve: { extensions: ['.web.tsx', '.web.ts', '.tsx', '.ts', '.mjs', '.js', '.json'] } } : {}),
    worker: { format: 'es' },
    build: {
      assetsInlineLimit: 0,
      ...(isWeb ? { outDir: '../../out/web', emptyOutDir: true } : {}),
      rollupOptions: { input: isWeb ? pages('index.html') : pages('index.html', 'hidden.html') },
    },
  }
})
