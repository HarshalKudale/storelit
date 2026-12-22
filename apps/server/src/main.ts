import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { homedir } from 'node:os'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApi, guard } from './api'
import { CSP } from './csp'
import { createStore } from './store'

const home = resolve(process.env.ASSETKIT_HOME || join(homedir(), 'Assetkit'))
const port = Number(process.env.ASSETKIT_PORT || 4178)
const url = `http://127.0.0.1:${port}/`
const web = process.env.ASSETKIT_WEB
  ? resolve(process.env.ASSETKIT_WEB) + sep
  : fileURLToPath(new URL('../../web/dist/', import.meta.url))
const token = randomBytes(24).toString('hex')
const api = createApi(createStore(home), token)

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
}

function openBrowser() {
  if (process.env.ASSETKIT_NO_OPEN) return
  const [command, args] =
    process.platform === 'darwin'
      ? ['open', [url]]
      : process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '', url]]
        : ['xdg-open', [url]]
  spawn(command as string, args as string[], { stdio: 'ignore', detached: true })
    .on('error', () => {})
    .unref()
}

const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url ?? '/', url)
  if (pathname.startsWith('/api/')) return api(req, res, port)
  if (!guard(req, port)) return void res.writeHead(403).end()
  const path = normalize(join(web, pathname === '/' ? 'index.html' : pathname))
  if (!path.startsWith(web.endsWith(sep) ? web : web + sep)) return void res.writeHead(403).end()
  try {
    let data: Buffer | string = await readFile(path)
    if (path.endsWith('index.html')) data = data.toString().replace('__ASSETKIT_TOKEN__', token)
    res.writeHead(200, {
      'content-type': TYPES[extname(path)] ?? 'application/octet-stream',
      'content-security-policy': CSP,
      'cache-control': path.endsWith('index.html') ? 'no-store' : 'no-cache',
      'x-content-type-options': 'nosniff',
    })
    res.end(data)
  } catch {
    res.writeHead(404).end('Not found')
  }
})

server.on('error', async (e: NodeJS.ErrnoException) => {
  if (e.code !== 'EADDRINUSE') throw e
  const running = await fetch(`${url}api/ping`)
    .then((r) => r.json() as Promise<{ app?: string }>)
    .catch(() => null)
  if (running?.app !== 'assetkit') {
    console.error(`Port ${port} is used by another program. Set ASSETKIT_PORT to another number.`)
    process.exit(1)
  }
  console.log(`assetkit is already running at ${url}`)
  openBrowser()
})
server.listen(port, '127.0.0.1', () => {
  console.log(`assetkit is running at ${url}\nProjects are kept in ${home}\nPress Ctrl+C to stop.`)
  openBrowser()
})
