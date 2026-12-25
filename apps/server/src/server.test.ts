import { cp, mkdtemp, readdir, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { createServer, request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MOCKUPS } from '@storelit/kits'
import { templatesFor } from '@storelit/templates'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApi } from './api'
import { createStore } from './store'

let home: string
let port: number
let server: ReturnType<typeof createServer>

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), 'storelit-test-'))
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
      { host: '127.0.0.1', port, method, path: `/api/${path}`, headers: { 'x-storelit-token': 'secret', ...headers } },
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
    expect((await call('GET', 'projects', undefined, { 'x-storelit-token': 'nope' })).status).toBe(401)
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
  it('gives every project a folder of its own, also when several are made at the same moment', async () => {
    const made = await Promise.all([1, 2, 3, 4, 5, 6].map(() => create('Rush')))
    expect(new Set(made.map((m) => m.folder)).size).toBe(6)
    const listed = (await call('GET', 'projects')).data as { id: string; missing: boolean }[]
    for (const { product } of made) expect(listed.find((l) => l.id === product.id)?.missing).toBe(false)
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
  it('leaves nothing at the old place of a project that was moved, and finds it again', async () => {
    const { product, folder } = await create('Moved')
    const other = await create('Not moved')
    const at = `projects/${product.id}`
    const to = join(home, 'elsewhere')
    await rename(folder, to)
    const entry = async () =>
      (await call('GET', 'projects')).data.find((p: { id: string }) => p.id === product.id) as Record<string, unknown>
    expect(await entry()).toMatchObject({ missing: true, name: 'Moved' })
    for (const [method, path, body] of [
      ['GET', at],
      ['GET', `${at}/revision`],
      ['PUT', at, product],
      ['POST', `${at}/assets?ext=png`, Buffer.from('abc')],
      ['PUT', `${at}/exports/play-store/x.png`, Buffer.from('x')],
    ] as const)
      expect((await call(method, path, body)).status, `${method} ${path}`).toBe(410)
    await expect(readdir(folder)).rejects.toThrow()

    expect((await call('PUT', `${at}/folder`, { folder: other.folder })).data.error).toContain('another project')
    expect((await call('PUT', `${at}/folder`, { folder: join(home, 'nowhere') })).status).toBe(410)
    expect((await call('PUT', `${at}/folder`, { folder: to })).status).toBe(200)
    expect(await entry()).toMatchObject({ missing: false, folder: to })
    expect((await call('GET', at)).data.product.name).toBe('Moved')
  })
  it('says that a project is damaged, not that it is gone', async () => {
    const { product, folder } = await create('Damaged')
    await writeFile(join(folder, 'project.json'), '{ "id": ')
    const { data } = await call('GET', 'projects')
    const entry = data.find((p: { id: string }) => p.id === product.id)
    expect(entry).toMatchObject({ missing: false, problem: expect.stringContaining('damaged') })
    expect((await call('GET', `projects/${product.id}`)).status).toBe(422)
  })
  it('opens a folder from elsewhere, and keeps a copy made by hand apart from the first', async () => {
    const { product, folder } = await create('Twice')
    const second = join(home, 'by hand')
    await cp(folder, second, { recursive: true })
    const { data } = await call('POST', 'projects/adopt', { folder: second })
    expect(data).toMatchObject({ copied: true, folder: second, product: { name: 'Twice' } })
    expect(data.product.id).not.toBe(product.id)
    const listed = (await call('GET', 'projects')).data.map((p: { folder: string }) => p.folder)
    expect(listed).toEqual(expect.arrayContaining([folder, second]))
    // Again, and after it was taken off the list, it is the same project.
    expect((await call('POST', 'projects/adopt', { folder: second })).data).toMatchObject({
      copied: false,
      product: { id: data.product.id },
    })
    await call('DELETE', `projects/${product.id}`)
    expect((await call('POST', 'projects/adopt', { folder })).data.product.id).toBe(product.id)
    expect((await call('POST', 'projects/adopt', { folder: home })).status).toBe(410)
    expect((await call('POST', 'projects/adopt', { folder: 'relative' })).status).toBe(400)
  })
  it('copies a project with its files and without its exports', async () => {
    const { product, folder } = await create('Original')
    const at = `projects/${product.id}`
    const { hash, file } = (await call('POST', `${at}/assets?ext=png`, Buffer.from('abc'))).data
    const shot = { kind: 'screenshot', orientation: 'portrait', mime: 'image/png', width: 1, height: 2 }
    const assets = [{ id: 'a', name: 'a.png', hash, file, ...shot }]
    await call('PUT', at, { ...product, assets })
    await call('PUT', `${at}/exports/play-store/x.png`, Buffer.from('x'))
    const { data } = await call('POST', `${at}/copy`)
    expect(data.folder).toBe(`${folder} copy`)
    expect((await call('POST', `${at}/copy`)).data.folder).toBe(`${folder} copy 2`)
    expect((await readdir(data.folder)).sort()).toEqual(['assets', 'project.json'])
    const copy = (await call('GET', `projects/${data.id}`)).data.product
    expect(copy).toEqual({ ...product, assets, id: data.id, revision: 0 })
    expect((await call('GET', `projects/${data.id}/assets/${file}`)).data).toBe('abc')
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
    const { data } = await call('GET', `projects/${product.id}/exports`)
    expect(data).toEqual({
      'play-store': {
        files: 2,
        at: expect.any(String),
        list: [
          { name: 'new.png', size: 1, at: expect.any(String) },
          { name: 'promo.mp4', size: 1, at: expect.any(String) },
        ],
      },
    })
    expect(Math.abs(Date.now() - Date.parse(data['play-store'].at))).toBeLessThan(60_000)
    expect((await call('GET', `projects/${(await create('Fresh')).product.id}/exports`)).data).toEqual({})
  })
  it('gives back what was exported, and nothing else', async () => {
    const { product, folder } = await create('Given')
    const at = `projects/${product.id}/exports`
    const read = (path: string) => call('GET', `${at}/${path}`)
    await call('PUT', `${at}/cinematics/iphone-pro/hero-wide.mp4`, Buffer.from('a film'))
    const film = 'cinematics/iphone-pro/hero-wide.mp4'
    expect(await read(film)).toEqual({ status: 200, data: 'a film' })
    expect((await call('GET', `${at}/${film}`, undefined, { 'x-storelit-token': 'nope' })).status).toBe(401)
    for (const [path, status] of [
      ['cinematics/iphone-pro/other.mp4', 404],
      ['cinematics/iphone/hero-wide.mp4', 404],
      ['cinematics/..%2f..%2fproject.json', 400],
      ['cinematics/..%2f..%2fx.png', 400],
      ['cinematics/iphone-pro/a/b.png', 400],
    ] as const)
      expect((await read(path)).status, path).toBe(status)
    // Asking makes no folders.
    expect(await readdir(join(folder, 'exports/cinematics'))).toEqual(['iphone-pro'])
    await symlink(join(folder, 'project.json'), join(folder, 'exports/cinematics/iphone-pro/link.png'))
    expect((await read('cinematics/iphone-pro/link.png')).status).toBe(403)
    await symlink(home, join(folder, 'exports/play-store'))
    expect((await read('play-store/registry.png')).status).toBe(403)
  })
  it('keeps the files of each device in a folder of its own, and goes no deeper', async () => {
    const { product, folder } = await create('By device')
    const at = `projects/${product.id}/exports`
    for (const where of ['mockups/samsung-ultra', 'mockups/iphone-pro', 'cinematics/iphone-pro'])
      expect((await call('PUT', `${at}/${where}/leaf-shade-wide.png`, Buffer.from(where))).status).toBe(200)
    expect(await readFile(join(folder, 'exports/mockups/iphone-pro/leaf-shade-wide.png'), 'utf8')).toBe(
      'mockups/iphone-pro',
    )
    const { data } = await call('GET', at)
    expect(
      Object.fromEntries(Object.entries<{ files: number }>(data).map(([where, { files }]) => [where, files])),
    ).toEqual({
      mockups: 2,
      'mockups/samsung-ultra': 1,
      'mockups/iphone-pro': 1,
      cinematics: 1,
      'cinematics/iphone-pro': 1,
    })
    for (const where of [
      'mockups/a/b',
      'mockups/..',
      'mockups/%2e%2e',
      'mockups/..%2f..',
      'mockups/a%2fb%2fc',
      'mockups/A%20b',
    ])
      expect((await call('PUT', `${at}/${where}/x.png`, Buffer.from('x'))).status, where).toBeGreaterThanOrEqual(400)
    expect((await readdir(join(folder, 'exports'))).sort()).toEqual(['cinematics', 'mockups'])
    expect((await readdir(join(folder, 'exports/mockups'))).sort()).toEqual(['iphone-pro', 'samsung-ultra'])
  })
  it('keeps nothing of an exported file that came only in part', async () => {
    const { product, folder } = await create('Broken off')
    const at = join(folder, 'exports', 'cinematics')
    const film = `projects/${product.id}/exports/cinematics/film.mp4`
    await call('PUT', film, Buffer.from('the last one'))
    const headers = { 'x-storelit-token': 'secret', 'content-length': '1000000' }
    const req = request({ host: '127.0.0.1', port, method: 'PUT', path: `/api/${film}`, headers })
    req.on('error', () => {})
    req.write(Buffer.alloc(200_000))
    // It is written as it comes in, beside the one that is there.
    await expect.poll(async () => (await readdir(at)).length).toBe(2)
    req.destroy()
    await expect.poll(() => readdir(at)).toEqual(['film.mp4'])
    expect(await readFile(join(at, 'film.mp4'), 'utf8')).toBe('the last one')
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
  it('keeps films apart from templates, each held to its own rules', async () => {
    const film = {
      id: 'my-film',
      name: 'Push',
      theme,
      stage: {},
      devices: [{ id: 'one', device: 'phone', slot: 'phone.1', place: {} }],
      shots: [{ id: 'in', seconds: 3, from: {} }],
    }
    const put = async (id: string, body: unknown) => (await call('PUT', `templates/cinematics/${id}`, body)).status
    expect(await put('my-film', film)).toBe(200)
    expect(await put('my-other', film)).toBe(400)
    expect(await put('hero', { ...film, id: 'hero' })).toBe(400)
    expect(await put('my-flat', mine('my-flat', 'cinematics'))).toBe(400)
    expect(await put('my-long', { ...film, id: 'my-long', shots: [] })).toBe(400)
    await writeFile(join(home, 'root', '_templates', 'cinematics', 'my-bad.json'), JSON.stringify(mine('my-bad')))
    const { data } = await call('GET', 'templates')
    expect(data.films).toMatchObject([{ id: 'my-film', name: 'Push' }])
    expect(data.problems).toContain('_templates/cinematics/my-bad.json')
    expect(data.templates.map((t: { id: string }) => t.id)).not.toContain('my-film')
    await call('DELETE', 'templates/cinematics/my-film')
    expect((await call('GET', 'templates')).data.films).toEqual([])
  })
  it('gives a realistic mockup an id that no film and no simple mockup has', async () => {
    const scene = {
      id: 'my-still',
      name: 'Still',
      kit: 'studio',
      theme,
      stage: { look: 'clean' },
      devices: [{ id: 'one', device: 'phone', slot: 'phone.1', place: {} }],
      shots: [{ id: 'still', seconds: 1, from: {} }],
    }
    const { kit: _, ...rest } = scene
    const film = { ...rest, stage: {} }
    const put = async (kit: string, body: { id: string }) =>
      (await call('PUT', `templates/${kit}/${body.id}`, body)).status
    expect(await put('cinematics', scene)).toBe(400)
    expect(await put('studio', film)).toBe(400)
    expect(await put('studio', scene)).toBe(200)
    expect(await put('cinematics', film)).toBe(409)
    expect((await call('GET', 'templates')).data).toMatchObject({ scenes: [{ id: 'my-still' }], films: [] })
    const [solo] = templatesFor(MOCKUPS.id)
    const simple = { ...solo!, id: 'my-still' }
    expect(await put('mockups', simple)).toBe(409)
    await call('DELETE', 'templates/studio/my-still')
    expect(await put('cinematics', film)).toBe(200)
    // Those two never met, so a saved one can still be updated.
    expect(await put('mockups', simple)).toBe(200)
    expect(await put('cinematics', film)).toBe(200)
    expect(await put('studio', scene)).toBe(409)
  })
})
