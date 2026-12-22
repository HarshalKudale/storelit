import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// Nothing may leave the machine. The same policy goes in the page and in the response headers,
// because workers take their policy from headers, not from the page's meta tag.
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' blob: data:",
  "media-src 'self' blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

const csp = (): Plugin => ({
  name: 'csp',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
  ],
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: '_headers', source: `/*\n  Content-Security-Policy: ${CSP}\n` })
  },
})

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), csp()],
  worker: { format: 'es' },
  preview: { headers: { 'Content-Security-Policy': CSP }, port: 4173, strictPort: true },
  build: {
    assetsInlineLimit: 0,
    // The render harness exists for image tests and is left out of a normal build.
    rollupOptions: { input: process.env.HARNESS ? [here('index.html'), here('harness.html')] : here('index.html') },
  },
})
