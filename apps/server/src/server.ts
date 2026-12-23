/** The one server there is: bound to this computer, for the editor and for the hidden page that draws for the command line. */
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { type Agent, createApi, guard } from './api'
import { CSP } from './csp'
import type { Store } from './store'

export const WEB = process.env.STORELIT_WEB
  ? resolve(process.env.STORELIT_WEB) + sep
  : fileURLToPath(new URL('../../web/dist/', import.meta.url))

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
}

/** Starts listening. Port 0 takes any free one. */
export async function serve(store: Store, wanted: number, agent?: Agent): Promise<{ server: Server; port: number }> {
  const token = randomBytes(24).toString('hex')
  const api = createApi(store, token, agent)
  let port = wanted
  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url ?? '/', 'http://127.0.0.1')
    if (pathname.startsWith('/api/')) return api(req, res, port)
    if (!guard(req, port)) return void res.writeHead(403).end()
    const path = normalize(join(WEB, pathname === '/' ? 'index.html' : pathname))
    if (!path.startsWith(WEB)) return void res.writeHead(403).end()
    try {
      let data: Buffer | string = await readFile(path)
      const page = path.endsWith('.html')
      if (page) data = data.toString().replace('__STORELIT_TOKEN__', token)
      res.writeHead(200, {
        'content-type': TYPES[extname(path)] ?? 'application/octet-stream',
        'content-security-policy': CSP,
        'cache-control': page ? 'no-store' : 'no-cache',
        'x-content-type-options': 'nosniff',
      })
      res.end(data)
    } catch {
      res.writeHead(404).end('Not found')
    }
  })
  await new Promise<void>((done, fail) => {
    server.once('error', fail)
    server.listen(wanted, '127.0.0.1', done)
  })
  port = (server.address() as AddressInfo).port
  return { server, port }
}
