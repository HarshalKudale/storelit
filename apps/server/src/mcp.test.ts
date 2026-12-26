import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { PassThrough } from 'node:stream'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { version } from '../../../package.json'
import { SKILL } from './cli'
import { serveMcp } from './mcp'
import { createStore } from './store'
import { tools } from './tools'

let home: string
beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), 'storelit-mcp-test-'))
})
afterAll(() => rm(home, { recursive: true, force: true }))

// biome-ignore lint/suspicious/noExplicitAny: messages have no fixed shape
type Any = any
const NOW = {
  'io.modelcontextprotocol/protocolVersion': '2026-07-28',
  'io.modelcontextprotocol/clientCapabilities': {},
}
/** An agent's program. `greet` begins as the older ones do. */
async function connect({ greet = true, folder = home } = {}) {
  const input = new PassThrough()
  const output = new PassThrough()
  const ended = serveMcp(folder, { input, output, patience: 5000 })
  const said: Any[] = []
  const waiting = new Map<unknown, (m: Any) => void>()
  let rest = ''
  output.setEncoding('utf8').on('data', (part: string) => {
    const lines = (rest + part).split('\n')
    rest = lines.pop()!
    for (const line of lines) {
      // Throws when anything but a message comes out.
      const message = JSON.parse(line)
      said.push(message)
      waiting.get(message.id)?.(message)
    }
  })
  let n = 0
  const send = (message: object) => input.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
  const ask = (method: string, params: object = {}): Promise<Any> => {
    const id = ++n
    const reply = new Promise((done) => waiting.set(id, done))
    send({ id, method, params })
    return reply
  }
  const call = async (name: string, given: object = {}) => {
    const { result, error } = await ask('tools/call', { name, arguments: given })
    if (error) throw new Error(error.message)
    const text = result.content[0].text as string
    return { text, wrong: result.isError as boolean, data: /^[[{]/.test(text) ? JSON.parse(text) : undefined }
  }
  const greeting = greet && (await ask('initialize', { protocolVersion: '2025-11-25', capabilities: {} }))
  const end = () => {
    input.end()
    return ended
  }
  return { input, said, send, ask, call, end, greeting }
}

describe('the protocol', () => {
  it('greets programs of the older revisions in theirs, or in the newest of them', async () => {
    const { greeting, ask, end } = await connect()
    expect(greeting.result).toMatchObject({
      protocolVersion: '2025-11-25',
      capabilities: { tools: {} },
      serverInfo: { name: 'storelit', version },
    })
    expect(greeting.result.instructions).toContain('guide')
    expect((await ask('initialize', { protocolVersion: '2024-11-05' })).result.protocolVersion).toBe('2024-11-05')
    expect((await ask('initialize', { protocolVersion: '1999-01-01' })).result.protocolVersion).toBe('2025-11-25')
    expect((await ask('ping')).result).toEqual({})
    // Nothing of the newer revision reaches them.
    expect(Object.keys((await ask('tools/list')).result)).toEqual(['tools'])
    await end()
  })
  it('serves the revision without a greeting, which names itself in every request', async () => {
    const { ask, end } = await connect({ greet: false })
    const found = (await ask('server/discover', { _meta: NOW })).result
    expect(found).toMatchObject({ resultType: 'complete', capabilities: { tools: {} }, cacheScope: 'public' })
    expect(found.supportedVersions[0]).toBe('2026-07-28')
    const listed = (await ask('tools/list', { _meta: NOW })).result
    expect(listed).toMatchObject({ resultType: 'complete', cacheScope: 'public' })
    expect(listed.ttlMs).toBeGreaterThan(0)
    const called = (await ask('tools/call', { name: 'list', arguments: { what: 'looks' }, _meta: NOW })).result
    expect(called).toMatchObject({ resultType: 'complete', isError: false })
    expect(called._meta['io.modelcontextprotocol/serverInfo'].name).toBe('storelit')

    const old = { ...NOW, 'io.modelcontextprotocol/protocolVersion': '1900-01-01' }
    const { error } = await ask('tools/list', { _meta: old })
    expect(error).toMatchObject({ code: -32022, data: { requested: '1900-01-01' } })
    expect(error.data.supported).toContain('2026-07-28')
    expect((await ask('tools/list')).error.code).toBe(-32602)
    await end()
  })
  it('answers what is not a request, an unknown method and an unknown tool with the right error', async () => {
    const { input, said, ask, end } = await connect()
    input.write('not json\n')
    input.write('{"jsonrpc":"2.0"}\n')
    expect((await ask('resources/list')).error.code).toBe(-32601)
    expect((await ask('tools/call', { name: 'nope' })).error.code).toBe(-32602)
    expect(said.flatMap((m) => (m.id === undefined ? [m.error.code] : []))).toEqual([-32700, -32600])
    await end()
  })
  it('takes several messages in one line, and a message in several parts', async () => {
    const { input, said, ask, end } = await connect()
    input.write('[{"jsonrpc":"2.0","id":"a","method":"ping"},{"jsonrpc":"2.0","id":"b","method":"ping"}]\n')
    input.write('{"jsonrpc":"2.0","id":"c",')
    input.write('"method":"ping"}\n')
    await ask('ping')
    expect(said).toContainEqual([
      { jsonrpc: '2.0', id: 'a', result: {} },
      { jsonrpc: '2.0', id: 'b', result: {} },
    ])
    expect(said).toContainEqual({ jsonrpc: '2.0', id: 'c', result: {} })
    await end()
  })
})

describe('the tools', () => {
  it('has one for every command that the guide uses', () => {
    const names = tools().map((t) => t.name)
    const used = new Set<string>()
    for (const text of Object.values(SKILL))
      for (const [, command, second] of text.matchAll(/storelit (template )?([a-z]+)\b(?= |`|$)/gm))
        used.add(command ? `template_${second}` : second!)
    // Opening the editor and reading the version need no tool, and "is", "in" and the like are no commands.
    const commands = [...used].filter((n) =>
      /^(create|add|open|copy|show|set|check|preview|export|list|doctor|skill|template_)/.test(n),
    )
    expect(commands.length).toBeGreaterThan(7)
    for (const name of commands) expect(names).toContain(name)
  })
  it('describes each with a schema and says what it may do', async () => {
    const { ask, end } = await connect()
    const listed = (await ask('tools/list')).result.tools as Any[]
    expect(new Set(listed.map((t) => t.name)).size).toBe(listed.length)
    for (const t of listed) {
      expect(t.name).toMatch(/^[a-z_]+$/)
      expect(t.description.length).toBeGreaterThan(20)
      expect(t.inputSchema).toMatchObject({ type: 'object', additionalProperties: false })
      expect(t.annotations.openWorldHint).toBe(false)
    }
    const set = listed.find((t) => t.name === 'set')
    // The data that a project really takes, not a copy of its description.
    expect(Object.keys(set.inputSchema.properties.change.properties)).toContain('captures')
    // Every session of an agent carries this list, so the names of the devices are in it once.
    expect(JSON.stringify(listed).split('"samsung-ultra"')).toHaveLength(2)
    expect(JSON.stringify(listed).length).toBeLessThan(19_000)
    await end()
  })
  it('makes a project and changes it, with words that look like options', async () => {
    const { call, end } = await connect()
    const made = await call('create', { name: '--json', type: ['android', 'web'], tagline: '--all' })
    expect(made.data).toMatchObject({ name: '--json', tagline: '--all', types: ['android', 'web'] })
    // A line separator is allowed in JSON and must not end the message.
    const change = { name: 'Line\u2028break', brand: { primary: '#112233' } }
    expect((await call('set', { project: '--json', change })).data.project).toMatchObject(change)
    expect((await call('show', { project: made.data.id })).data.name).toBe('Line\u2028break')
    await end()
  })
  it('tells which devices a mockup and a film are for, and refuses any other', async () => {
    const { call, end } = await connect()
    const of = async (args: object, id: string) => (await call('list', args)).data.find((m: Any) => m.id === id)
    const mockups = { what: 'templates', kit: 'mockups' }
    expect(await of(mockups, 'solo')).toMatchObject({
      kind: 'simple',
      for: ['google-pixel', 'samsung-ultra', 'samsung-base', 'iphone-pro', 'iphone', 'iphone-air', 'iphone-notch'],
    })
    expect((await of(mockups, 'every-screen')).for).toEqual(expect.arrayContaining(['iphone', 'ipad', 'dell-xps']))
    expect(await of(mockups, 'fold-night-open')).toMatchObject({
      kind: 'realistic',
      for: ['apple-duo', 'samsung-fold'],
      layout: 'for open phones; with none past 90 degrees it is fold-night',
    })
    expect(await of({ what: 'films' }, 'fold-podium')).toMatchObject({
      for: ['apple-duo', 'samsung-fold'],
      layout: 'for shut phones; once one is past 90 degrees it is fold-podium-open',
    })
    expect(await of({ what: 'devices' }, 'ipad')).toMatchObject({
      captures: '2064×2752',
      shares: ['samsung-tab'],
    })
    const { data: made } = await call('create', { name: 'Kinds', type: ['android'] })
    const set = (kits: object) => call('set', { project: made.id, change: { kits } })
    expect((await set({ mockups: { template: 'solo', use: { phone: 'iphone-pro' } } })).wrong).toBeFalsy()
    for (const device of ['android-fold', 'android-tablet', 'laptop', 'samsung-fold', 'samsung-tab', 'dell-xps']) {
      const refused = await set({ mockups: { template: 'solo', use: { phone: device } } })
      expect(refused, device).toMatchObject({ wrong: true })
    }
    await end()
  })
  it('takes a mockup’s tall canvas by the name that the editor has for it as well', async () => {
    const { call, end } = await connect()
    await call('create', { name: 'Shapes', type: ['android'] })
    const shaped = { project: 'Shapes', kits: ['mockups'], template: 'solo' }
    const [portrait, tall] = [
      await call('check', { ...shaped, format: ['portrait'] }),
      await call('check', { ...shaped, format: ['tall'] }),
    ]
    expect(portrait.wrong).toBeFalsy()
    expect(portrait.data).toEqual(tall.data)
    expect(portrait.data[0].pictures.map((k: Any) => k.id)).toEqual(['tall'])
    await end()
  })
  it('changes a mockup or film on one device, and leaves it alone on every other', async () => {
    const { call, end } = await connect()
    const { data: made } = await call('create', { name: 'Two', type: ['android'] })
    // Put in by hand, as "add" would open a browser to read them.
    const store = createStore(home)
    const { product } = await store.open(made.id)
    const assets = await Promise.all(
      (
        [
          ['phone-1-today.png', 'android-square'],
          ['phone-2-plants.png', 'android-round'],
        ] as const
      ).map(async ([name, device]) => {
        const kept = await store.addAsset(made.id, 'png', await readFile(join('fixtures/samples/loam', name)))
        const shot = {
          kind: 'screenshot',
          orientation: 'portrait',
          mime: 'image/png',
          width: 1080,
          height: 2400,
        } as const
        return { ...shot, ...kept, id: name, name, device }
      }),
    )
    await store.save(made.id, { ...product, assets })
    const on = (device: string) => `mockups/${device}/leaf-shade`
    const set = (address: string, change: object) => call('set', { project: 'Two', address, change })
    const { data: before } = await call('show', { project: 'Two' })
    expect((await set(on('samsung-ultra'), { look: 'dark', phone: { turn: -12 } })).wrong).toBeFalsy()
    expect((await set(on('google-pixel'), { theme: { ground: '#123456' } })).wrong).toBeFalsy()
    // Without a change it only says what is there. "show" would open a browser to measure how much room there is.
    const at = async (address: string) => (await set(address, {})).data.now
    const [ultra, pixel] = [await at(on('samsung-ultra')), await at(on('google-pixel'))]
    expect([ultra.look.now, pixel.look.now]).toEqual(['dark', 'sun'])
    expect([ultra.devices.phone.turn.now, pixel.devices.phone.turn.now]).toEqual([-12, expect.any(Number)])
    expect(pixel.devices.phone.turn.now).not.toBe(-12)
    expect(pixel.theme.ground).toBe('#123456')
    expect(ultra.theme.ground).not.toBe('#123456')
    expect([ultra.screens['phone.1'], pixel.screens['phone.1']]).toEqual(['phone-1-today.png', 'phone-2-plants.png'])
    // Both would be written, each into the folder of its device.
    expect([ultra.folder, pixel.folder]).toEqual(['exports/mockups/samsung-ultra', 'exports/mockups/google-pixel'])
    expect(ultra.files).toEqual(pixel.files)
    // The older way chooses for the whole project, which an address never does.
    expect((await call('show', { project: 'Two' })).data.kits).toEqual(before.kits)
    // Names that lead nowhere are answered with the right ones.
    expect((await set('mockups/samsung-ultra/leaf-shadow', {})).text).toContain('leaf-shade')
    expect((await set('mockups/nokia/leaf-shade', {})).text).toContain('samsung-ultra')
    const wrong = await set(on('samsung-ultra'), { phone: { turn: 400 } })
    expect(wrong.text).toContain('phone.turn goes from')
    await end()
  })
  it('keeps every one of many changes made at once', async () => {
    const { call, end } = await connect()
    await call('create', { name: 'Busy', type: ['android'] })
    const kits = ['play-store', 'product-hunt', 'gumroad', 'link-previews', 'mockups']
    const { data } = await call('list', { what: 'templates', kit: 'play-store' })
    const all = await Promise.all([
      ...data.slice(0, 8).map((t: Any) =>
        call('set', {
          project: 'Busy',
          change: { kits: { 'play-store': { template: t.id, theme: { textScale: 0.9 } } } },
        }),
      ),
      ...kits.slice(1).map((k) => call('set', { project: 'Busy', change: { kits: { [k]: {} } } })),
    ])
    expect(all.filter((r) => r.wrong)).toEqual([])
    const { data: checked } = await call('check', { project: 'Busy', kits })
    expect(checked.map((k: Any) => k.kit)).toEqual(kits)
    expect(checked[0].theme.textScale).toBe(0.9)
    await end()
  })
  it('says what is wrong with what it was given, and what would be right', async () => {
    const { call, end } = await connect()
    await call('create', { name: 'Wrong', type: ['android'] })
    const unknown = await call('set', { project: 'Wrong', change: { colour: 'red' } })
    expect(unknown).toMatchObject({ wrong: true })
    expect(unknown.text).toContain('captures')
    const nobody = await call('show', { project: 'Nobody' })
    expect(nobody).toMatchObject({ wrong: true })
    expect(nobody.text).toContain('There is no project "Nobody"')
    // The server runs wherever the agent's program does.
    expect((await call('add', { project: 'Wrong', files: ['logo.png'] })).text).toContain('full path')
    expect((await call('list', { what: 'projects', knd: 1 })).text).toContain('what, kit')
    expect((await call('job', { id: '99' })).wrong).toBe(true)
    await end()
  })
  it('gives and takes templates as data', async () => {
    const { call, end } = await connect()
    const { data } = await call('template_show', { kit: 'gumroad', id: 'orbit' })
    expect((await call('template_save', { template: { ...data, id: 'orbit' } })).text).toContain('my-')
    expect((await call('template_save', { template: { ...data, id: 'my-orbit' } })).data.saved).toBe('my-orbit')
    const { data: listed } = await call('list', { what: 'templates', kit: 'gumroad' })
    expect(listed.map((t: Any) => t.id)).toContain('my-orbit')
    await end()
  })
  it('takes a design, and gives it back as it was written', async () => {
    const { call, end } = await connect()
    const { data } = await call('template_show', { kit: 'design', id: 'loud' })
    expect((await call('template_save', { template: { ...data, id: 'loud' } })).text).toContain('my-')
    const mine = { id: 'my-loam', name: 'Loam', theme: data.theme }
    expect((await call('template_save', { template: mine })).data).toMatchObject({ saved: 'my-loam', notes: [] })
    for (const kit of ['play-store', 'link-previews'])
      expect((await call('list', { what: 'templates', kit })).data.map((t: Any) => t.id)).toContain('my-loam')
    expect((await call('template_show', { kit: 'design', id: 'my-loam' })).data).toEqual(mine)
    // Its own folder is no kit.
    expect((await call('list', { what: 'projects' })).wrong).toBeFalsy()
    const dull = {
      ...mine,
      id: 'my-dull',
      grounds: ['#808080'],
      theme: { ...mine.theme, ink: '#606060', ground: '#a0a0a0' },
    }
    expect((await call('template_save', { template: dull })).text).toContain('hard to read')
    await end()
  })
  it('tells in the guide how commands become tools', async () => {
    const { call, end } = await connect()
    const { text } = await call('guide')
    expect(text).toContain('call the tool of that name')
    expect(text).toContain(SKILL['SKILL.md'])
    expect((await call('guide', { file: 'films.md' })).text).toBe(SKILL['films.md'])
    await end()
  })
  it('ends when its input ends', async () => {
    const { end } = await connect({ folder: resolve(home, 'none') })
    await end()
  })
})
