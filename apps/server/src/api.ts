import { timingSafeEqual } from 'node:crypto'
import { createReadStream } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { pipeline } from 'node:stream/promises'
import { Fail, type FileAt, type Store } from './store'

const LIMIT = 500 * 1024 * 1024

async function body(req: IncomingMessage) {
  const parts: Buffer[] = []
  let size = 0
  for await (const part of req) {
    size += (part as Buffer).length
    if (size > LIMIT) throw new Fail(413, 'That file is larger than 500 MB.')
    parts.push(part as Buffer)
  }
  return Buffer.concat(parts)
}
const json = async (req: IncomingMessage) => JSON.parse((await body(req)).toString('utf8'))

/** Only this computer, only our own page. Stops other websites, including through DNS rebinding. */
export function guard(req: IncomingMessage, port: number) {
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`]
  const origin = req.headers.origin
  return hosts.includes(req.headers.host ?? '') && (!origin || hosts.some((h) => origin === `http://${h}`))
}

function sameToken(given: unknown, token: string) {
  const a = Buffer.from(typeof given === 'string' ? given : '')
  const b = Buffer.from(token)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** The way to the hidden page, which asks for work and hands back what came of it. */
export interface Agent {
  next(): Promise<unknown>
  /** A file the page is asked to look at. */
  file(id: string): Uint8Array | undefined
  /** Hears how far it is. */
  step(progress: unknown): void
  done(answer: { result?: unknown; error?: string }): void
}

/** An answer that is a file on the disk. */
class Sent {
  constructor(readonly file: FileAt) {}
}

export function createApi(store: Store, token: string, agent?: Agent) {
  async function route(req: IncomingMessage, url: URL): Promise<unknown> {
    const [, first, id, section, a, b] = url.pathname.split('/').map(decodeURIComponent)
    const method = req.method
    if (first !== 'api') throw new Fail(404, 'Not found.')
    if (id === 'ping') return { app: 'storelit' }
    if (!sameToken(req.headers['x-storelit-token'], token)) throw new Fail(401, 'This page is out of date. Reload it.')
    if (id === 'agent' && agent) {
      if (section === 'next' && method === 'GET') return agent.next()
      if (section === 'step' && method === 'POST') return agent.step(await json(req))
      if (section === 'done' && method === 'POST') return agent.done(await json(req))
      const file = section === 'file' && method === 'GET' && agent.file(a ?? '')
      if (file) return Buffer.from(file)
    }
    if (id === 'import' && method === 'POST') return store.importBackup(await body(req))
    if (id === 'templates') {
      if (!section && method === 'GET') return store.listTemplates()
      if (section && a && method === 'PUT') return store.saveTemplate(section, a, await json(req))
      if (section && a && method === 'DELETE') return store.deleteTemplate(section, a)
    }
    if (id !== 'projects') throw new Fail(404, 'Not found.')
    const project = section
    if (!project) {
      if (method === 'GET') return store.list()
      if (method === 'POST') return store.create(await json(req))
    } else if (project === 'adopt' && method === 'POST') {
      return store.adopt(String((await json(req)).folder ?? ''))
    } else if (!a) {
      if (method === 'GET') return store.open(project)
      if (method === 'PUT') return store.save(project, await json(req))
      if (method === 'DELETE') return store.forget(project)
    } else if (a === 'folder' && method === 'PUT') {
      return store.relocate(project, String((await json(req)).folder ?? ''))
    } else if (a === 'copy' && method === 'POST') {
      return store.copy(project)
    } else if (a === 'revision' && method === 'GET') {
      return store.revision(project)
    } else if (a === 'assets') {
      if (method === 'POST') return store.addAsset(project, url.searchParams.get('ext') ?? '', await body(req))
      if (method === 'GET' && b) return store.asset(project, b)
    } else if (a === 'exports' && !b && method === 'GET') {
      return store.exported(project)
    } else if (a === 'exports' && b) {
      // The folder may be one in another: `mockups/iphone`.
      const path = url.pathname.split('/').slice(5).map(decodeURIComponent)
      const file = path.length > 1 ? path.pop() : undefined
      if (method === 'POST') return store.finishExport(project, b, (await json(req)).files)
      if (method === 'PUT' && file) return store.writeExport(project, path.join('/'), file, req)
      if (method === 'GET' && file) return new Sent(await store.exportedFile(project, path.join('/'), file))
    }
    throw new Fail(404, 'Not found.')
  }

  return async function handle(req: IncomingMessage, res: ServerResponse, port: number) {
    const send = async (status: number, value: unknown) => {
      const raw = Buffer.isBuffer(value) || value instanceof Sent
      res.writeHead(status, {
        'content-type': raw ? 'application/octet-stream' : 'application/json',
        ...(value instanceof Sent ? { 'content-length': value.file.size } : {}),
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      })
      // Whoever asked may leave in the middle of it, which is no failure.
      if (value instanceof Sent) await pipeline(createReadStream(value.file.path), res).catch(() => res.destroy())
      else res.end(raw ? value : JSON.stringify(value ?? {}))
    }
    try {
      if (!guard(req, port)) throw new Fail(403, 'Refused.')
      await send(200, await route(req, new URL(req.url ?? '/', 'http://127.0.0.1')))
    } catch (e) {
      const status = e instanceof Fail ? e.status : e instanceof SyntaxError ? 400 : 500
      if (status === 500) console.error(e)
      await send(status, { error: e instanceof Error ? e.message : String(e) })
    }
  }
}
