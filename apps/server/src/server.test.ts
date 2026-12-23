import { mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { createServer, request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApi } from './api'
import { createStore } from './store'

let home: string
let port: number
let server: ReturnType<typeof createServer>

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), 'assetkit-test-'))
  const api = createApi(createStore(join(home, 'root')), 'secret')
  server = createServer((req, res) => void api(req, res, port))
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  port = (server.address() as AddressInfo).port
})
afterAll(async () => {
  server.close()
  await rm(home, { recursive: true, force: true })
})

/** node:http, so that Host and Origin can be forged. */
function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  // biome-ignore lint/suspicious/noExplicitAny: test responses have no fixed shape
  return new Promise<{ status: number; data: any }>((resolve, reject) => {
    const req = request(
      { host: '127.0.0.1', port, method, path: `/api/${path}`, headers: { 'x-assetkit-token': 'secret', ...headers } },
      (res) => {
        const parts: Buffer[] = []
        res.on('data', (d) => parts.push(d))
        res.on('end', () => {
          const text = Buffer.concat(parts).toString()
          let data: unknown = text
          try {
            data = JSON.parse(text)
          } catch {}
          resolve({ status: res.statusCode!, data })
        })
      },
    )
    req.on('error', reject)
    req.end(Buffer.isBuffer(body) ? body : body === undefined ? undefined : JSON.stringify(body))
  })
}
const create = async (name: string) => (await call('POST', 'projects', { name, tagline: '', types: ['android'] })).data

describe('guard', () => {
  it('refuses a missing or wrong token', async () => {
    expect((await call('GET', 'projects', undefined, { 'x-assetkit-token': 'nope' })).status).toBe(401)
  })
  it('refuses another site and a rebound host name', async () => {
    expect((await call('GET', 'projects', undefined, { origin: 'https://evil.example' })).status).toBe(403)
    expect((await call('GET', 'projects', undefined, { host: `evil.example:${port}` })).status).toBe(403)
  })
  it('accepts its own page', async () =>
    expect((await call('GET', 'projects', undefined, { origin: `http://127.0.0.1:${port}` })).status).toBe(200))
})

describe('projects on disk', () => {
  it('writes a folder and refuses a stale save', async () => {
    const { product, folder } = await create('One')
    expect(JSON.parse(await readFile(join(folder, 'project.json'), 'utf8')).name).toBe('One')
    expect((await call('PUT', `projects/${product.id}`, { ...product, name: 'Two' })).data).toEqual({ revision: 1 })
    expect((await call('PUT', `projects/${product.id}`, { ...product, name: 'Stale' })).status).toBe(409)
    expect(JSON.parse(await readFile(join(folder, 'project.json'), 'utf8')).name).toBe('Two')
  })
  it('says which save is on disk', async () => {
    const { product } = await create('Watched')
    const at = async () => (await call('GET', `projects/${product.id}/revision`)).data
    expect(await at()).toEqual({ revision: 0 })
    await call('PUT', `projects/${product.id}`, { ...product, tagline: 'x' })
    expect(await at()).toEqual({ revision: 1 })
  })
  it('gives a second project of the same name its own folder, and says when it opens an old one', async () => {
    const first = await create('Same')
    const second = await create('Same')
    expect(second.product.id).not.toBe(first.product.id)
    expect(second.folder).toBe(`${first.folder} 2`)
    const reopened = (await call('POST', 'projects', { name: 'Other', tagline: '', types: [], folder: first.folder }))
      .data
    expect(reopened).toMatchObject({ existing: true, product: { id: first.product.id, name: 'Same' } })
  })
  it('refuses a folder that already has other files', async () => {
    await writeFile(join(home, 'other.txt'), 'x')
    expect((await call('POST', 'projects', { name: 'x', tagline: '', types: [], folder: home })).status).toBe(400)
    expect((await call('POST', 'projects', { name: 'x', tagline: '', types: [], folder: 'relative' })).status).toBe(400)
  })
  it('keeps every file inside the project', async () => {
    const { product, folder } = await create('Three')
    for (const path of [`assets/..%2f..%2fregistry.json`, 'assets/project.json'])
      expect((await call('GET', `projects/${product.id}/${path}`)).status).toBe(400)
    expect((await call('PUT', `projects/${product.id}/exports/play-store/..%2fx.png`, Buffer.from('x'))).status).toBe(
      400,
    )
    expect((await call('PUT', `projects/${product.id}/exports/..%2f../x.png`, Buffer.from('x'))).status).toBe(400)
    await symlink(home, join(folder, 'exports'))
    expect((await call('PUT', `projects/${product.id}/exports/play-store/x.png`, Buffer.from('x'))).status).toBe(403)
    await expect(readFile(join(home, 'play-store', 'x.png'))).rejects.toThrow()
  })
  it('replaces what a kit exported and leaves videos alone', async () => {
    const { product, folder } = await create('Films')
    const at = `projects/${product.id}/exports/play-store`
    for (const name of ['old.png', 'promo.mp4']) await call('PUT', `${at}/${name}`, Buffer.from('x'))
    const left = async () => (await readdir(join(folder, 'exports', 'play-store'))).sort()
    // Without new files on disk the old ones stay.
    for (const files of [[], undefined, ['new.png'], '../x'])
      expect((await call('POST', at, { files })).status).toBe(400)
    expect(await left()).toEqual(['old.png', 'promo.mp4'])
    await call('PUT', `${at}/new.png`, Buffer.from('y'))
    expect((await call('POST', at, { files: ['new.png'] })).status).toBe(200)
    expect(await left()).toEqual(['new.png', 'promo.mp4'])
  })
  it('stores an asset by its hash and reads it back', async () => {
    const { product } = await create('Four')
    const { data } = await call('POST', `projects/${product.id}/assets?ext=png`, Buffer.from('abc'))
    expect(data.file).toMatch(/^ba7816bf.*\.png$/)
    expect((await call('GET', `projects/${product.id}/assets/${data.file}`)).data).toBe('abc')
    expect((await call('POST', `projects/${product.id}/assets?ext=sh`, Buffer.from('abc'))).status).toBe(400)
  })
})

describe('saved templates', () => {
  const theme = { ground: '#ffffff', ink: '#000000', accent: '#ff0000', alt: '#00ff00' }
  const mine = (id: string, kit = 'play-store') => ({ id, kit, name: 'Mine', theme, artifacts: {} })
  it('saves, lists, replaces and deletes', async () => {
    expect((await call('PUT', 'templates/play-store/my-a', mine('my-a'))).status).toBe(200)
    await call('PUT', 'templates/play-store/my-a', { ...mine('my-a'), name: 'Renamed' })
    expect((await call('GET', 'templates')).data).toMatchObject({
      templates: [{ id: 'my-a', name: 'Renamed' }],
      problems: [],
    })
    await call('DELETE', 'templates/play-store/my-a')
    expect((await call('GET', 'templates')).data.templates).toEqual([])
  })
  it('refuses a name that is not its own, leaves the folder, or holds something else', async () => {
    expect((await call('PUT', 'templates/play-store/press', mine('press'))).status).toBe(400)
    expect((await call('PUT', 'templates/play-store/my-b', mine('my-c'))).status).toBe(400)
    expect((await call('PUT', 'templates/..%2F../my-b', mine('my-b', '../..'))).status).toBe(400)
    expect((await call('DELETE', 'templates/play-store/..%2Fmy-b')).status).toBe(400)
    expect((await call('PUT', 'templates/play-store/my-b', { ...mine('my-b'), theme: 'x' })).status).toBe(400)
  })
  it('names a damaged file instead of failing', async () => {
    await call('PUT', 'templates/play-store/my-d', mine('my-d'))
    await writeFile(join(home, 'root', '_templates', 'play-store', 'my-e.json'), '{')
    const { data } = await call('GET', 'templates')
    expect(data.templates).toHaveLength(1)
    expect(data.problems).toEqual(['_templates/play-store/my-e.json'])
  })
})
