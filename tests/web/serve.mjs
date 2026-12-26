// Builds the web version, and the desktop app to compare its exports with, then sends the files of the first as they are:
// no headers but their type, as on GitHub Pages, and nothing outside /storelit/.
import { spawn } from 'node:child_process'
import { readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'

const out = resolve('test-results-web')
const site = join(out, 'site')
const run = (...args) =>
  new Promise((done, fail) =>
    spawn('pnpm', args, { stdio: 'inherit' }).on('exit', (code) =>
      code ? fail(new Error(`pnpm ${args.join(' ')}`)) : done(),
    ),
  )
await rm(out, { recursive: true, force: true })
const web = (...args) => run('--filter', '@storelit/web', 'exec', 'vite', 'build', '--logLevel', 'warn', ...args)
await Promise.all([
  web('--mode', 'web', '--outDir', `${site}/storelit`, '--emptyOutDir'),
  web('--outDir', `${out}/desktop/web`, '--emptyOutDir'),
  run(
    'exec',
    'vite',
    'build',
    'apps/server',
    '--logLevel',
    'warn',
    '--outDir',
    `${out}/desktop/server`,
    '--emptyOutDir',
  ),
])

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
}
createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://127.0.0.1')
  const path = join(site, pathname.endsWith('/') ? `${pathname}index.html` : pathname)
  const data = path.startsWith(site + sep) && (await readFile(path).catch(() => null))
  if (!data) return res.writeHead(404).end('Not found')
  res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(data)
}).listen(4196, '127.0.0.1')
