/**
 * The commands as tools for an agent's program, over the Model Context Protocol: one message a line on standard input
 * and output. Its revision of 2026-07-28 has no handshake and says who is asking in every request; the older ones begin
 * with `initialize`. Both are served. See https://modelcontextprotocol.io/specification/2026-07-28.
 */
import type { Readable, Writable } from 'node:stream'
import { problemsOf } from '@storelit/core'
import { version } from '../../../package.json'
import { type Hidden, openHidden } from './browser'
import { perform } from './cli'
import { createStore } from './store'
import { INSTRUCTIONS, type Tool, tools } from './tools'

const MODERN = '2026-07-28'
/** Newest first. */
const OLDER = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']
const VERSIONS = [MODERN, ...OLDER]
const SERVER = { name: 'storelit', title: 'Storelit', version }
/** The list only changes with the app. */
const LASTS = { ttlMs: 3_600_000, cacheScope: 'public' }

const INVALID_REQUEST = -32600
const UNKNOWN_METHOD = -32601
const INVALID_PARAMS = -32602
const INTERNAL = -32603
const NOT_JSON = -32700
const UNKNOWN_VERSION = -32022

class Refusal extends Error {
  constructor(
    public code: number,
    message: string,
    public data?: unknown,
  ) {
    super(message)
  }
}

/**
 * Characters of pictures in one answer. Programs do not say what they take, but Claude is known to refuse a result of
 * more than 1,048,576 characters, and an agent without the pictures sees nothing.
 */
const PICTURES = 900_000

type Content = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }
interface Result {
  content: Content[]
  isError: boolean
}
const text = (value: unknown): Content => ({
  type: 'text',
  text: typeof value === 'string' ? value : JSON.stringify(value),
})

/** A tool at work. It goes on when nobody waits for it any more, until it is stopped. */
interface Work {
  id: string
  what: string
  /** What it did last. */
  now: string
  /** Hears each step while someone waits. */
  tell?: (line: string) => void
  ended: boolean
  done: Promise<Result>
  stop(): void
}

export interface Streams {
  input: Readable
  output: Writable
  /** How long an answer may take, in milliseconds. After that it says that the work goes on. */
  patience: number
}

/** Offers the tools until the input ends. */
export async function serveMcp(
  home: string,
  { input, output, patience }: Streams = {
    input: process.stdin,
    output: process.stdout,
    // Many programs give up after 60 seconds.
    patience: (Number(process.env.STORELIT_WAIT) || 45) * 1000,
  },
): Promise<void> {
  const store = createStore(home)
  const drawer = createDrawer(() => openHidden(store))
  const works = new Map<string, Work>()
  const all = tools()
  let count = 0

  function begin(tool: Tool, given: Record<string, unknown>): Work {
    const content: Content[] = []
    const pictures: Content[] = []
    const remarks: string[] = []
    let stopped = false
    let halt = () => {}
    const halted = new Promise<never>((_, reject) => {
      halt = () => reject(new Error('Stopped.'))
    })
    const step = (line: string) => {
      work.now = line
      work.tell?.(line)
    }
    const turn = drawer.turn(() => stopped)
    const command = async () => {
      try {
        await perform(tool.command(given), store, {
          give: (value) => content.push(text(value)),
          text: (words) => content.push(text((tool.preface?.(given) ?? '') + words)),
          say(line) {
            remarks.push(line)
            step(line)
          },
          step,
          browser: turn.take,
          room: PICTURES,
          show: (jpegs) =>
            pictures.push(...jpegs.map((data) => ({ type: 'image' as const, data, mimeType: 'image/jpeg' }))),
        })
      } finally {
        turn.end()
      }
    }
    const work: Work = {
      id: String(++count),
      what: tool.name,
      now: 'waiting for its turn',
      ended: false,
      done: Promise.race([command(), halted]).then(
        () => ({ content: [...content, ...remarks.map(text), ...pictures], isError: false }),
        (e) => ({ content: [text(e instanceof Error ? e.message : String(e))], isError: true }),
      ),
      stop() {
        stopped = true
        halt()
        turn.stop()
      },
    }
    void work.done.then(() => {
      work.ended = true
    })
    works.set(work.id, work)
    // A result nobody came for is kept for a while, not for ever. Work that still goes on can always be found.
    const old = works.size > 20 && [...works.values()].find((w) => w.ended)
    if (old) works.delete(old.id)
    return work
  }

  /** The result, or, when it takes too long, how far it is. A result that its asker no longer wants stays for the next one. */
  async function wait(work: Work, tell: Work['tell'], wanted: () => boolean): Promise<Result> {
    work.tell = tell
    let late: NodeJS.Timeout | undefined
    const working = new Promise<Result>((done) => {
      late = setTimeout(() => {
        const next = `It goes on by itself. Call "job" with this id to wait for the result.`
        done({ content: [text({ working: work.what, job: work.id, now: work.now, next })], isError: false })
      }, patience)
    })
    const result = await Promise.race([work.done.then((r) => ({ ...r, ended: true })), working])
    clearTimeout(late)
    if (work.tell === tell) work.tell = undefined
    if ('ended' in result && wanted()) works.delete(work.id)
    return { content: result.content, isError: result.isError }
  }

  /** What each open request does when its asker takes it back. */
  const open = new Map<string | number, () => void>()

  async function callTool(id: string | number, params: Record<string, unknown>, tell: (line: string) => void) {
    const tool = all.find((t) => t.name === params.name)
    if (!tool) throw new Refusal(INVALID_PARAMS, `Unknown tool: ${params.name}`)
    const read = tool.input.safeParse(params.arguments ?? {})
    if (!read.success) return { content: [text(problemsOf(read.error))], isError: true }
    if (tool.name === 'job') {
      const { id: job, stop } = read.data as { id: string; stop?: boolean }
      const work = works.get(job)
      if (!work) return { content: [text(`There is no job "${job}" any more.`)], isError: true }
      if (stop) {
        work.stop()
        works.delete(job)
        return { content: [text(`Stopped ${work.what}.`)], isError: false }
      }
      // Who stops waiting does not stop the work.
      return wait(work, tell, () => open.has(id))
    }
    const work = begin(tool, read.data)
    open.set(id, () => {
      work.stop()
      works.delete(work.id)
    })
    return wait(work, tell, () => open.has(id))
  }

  /** Set by `initialize`: requests then need not say which revision they follow. */
  let greeted = false

  async function answer(id: string | number, method: string, params: Record<string, unknown>): Promise<unknown> {
    const meta = (params._meta ?? {}) as Record<string, unknown>
    if (method === 'initialize') {
      greeted = true
      const asked = params.protocolVersion as string
      return {
        protocolVersion: OLDER.includes(asked) ? asked : OLDER[0],
        capabilities: { tools: {} },
        serverInfo: SERVER,
        instructions: INSTRUCTIONS,
      }
    }
    if (method === 'ping') return {}
    const asked = meta['io.modelcontextprotocol/protocolVersion']
    if (asked === undefined && !greeted)
      throw new Refusal(INVALID_PARAMS, `A request needs its protocol version in _meta, or "initialize" before it.`)
    if (asked !== undefined && asked !== MODERN)
      throw new Refusal(UNKNOWN_VERSION, 'Unsupported protocol version', { supported: VERSIONS, requested: asked })
    if (asked === MODERN && typeof meta['io.modelcontextprotocol/clientCapabilities'] !== 'object')
      throw new Refusal(INVALID_PARAMS, 'A request needs the capabilities of its client in _meta.')
    const modern = (result: object, more: object = {}) =>
      asked === MODERN
        ? { resultType: 'complete', ...result, ...more, _meta: { 'io.modelcontextprotocol/serverInfo': SERVER } }
        : result
    if (method === 'server/discover' && asked === MODERN)
      return modern({ supportedVersions: VERSIONS, capabilities: { tools: {} }, instructions: INSTRUCTIONS }, LASTS)
    if (method === 'tools/list') return modern({ tools: all.map(described) }, LASTS)
    if (method === 'tools/call') {
      const token = meta.progressToken
      let progress = 0
      const tell = (message: string) => {
        if (token === undefined || !open.has(id)) return
        write({
          jsonrpc: '2.0',
          method: 'notifications/progress',
          params: { progressToken: token, progress: ++progress, message },
        })
      }
      return modern(await callTool(id, params, tell))
    }
    throw new Refusal(UNKNOWN_METHOD, `Method not found: ${method}`)
  }

  const write = (message: unknown) => void output.write(`${JSON.stringify(message)}\n`)

  /** The reply to a message, or nothing for one that wants none. */
  async function handle(message: unknown): Promise<object | undefined> {
    const { id, method, params = {} } = (message ?? {}) as { id?: string | number; method?: string; params?: object }
    if (typeof method !== 'string') {
      // An answer to a question we never ask.
      if (message && typeof message === 'object' && ('result' in message || 'error' in message)) return
      return { jsonrpc: '2.0', error: { code: INVALID_REQUEST, message: 'That is not a request.' } }
    }
    if (id === undefined || id === null) {
      const { requestId } = params as { requestId?: string | number }
      const back = method === 'notifications/cancelled' && requestId !== undefined && open.get(requestId)
      if (back) {
        open.delete(requestId)
        back()
      }
      return
    }
    open.set(id, () => {})
    try {
      const result = await answer(id, method, params as Record<string, unknown>)
      // Nothing more may be said to a request that was taken back.
      return open.has(id) ? { jsonrpc: '2.0', id, result } : undefined
    } catch (e) {
      const { code, data } = e instanceof Refusal ? e : { code: INTERNAL, data: undefined }
      const error = { code, message: e instanceof Error ? e.message : String(e), ...(data ? { data } : {}) }
      return open.has(id) ? { jsonrpc: '2.0', id, error } : undefined
    } finally {
      open.delete(id)
    }
  }

  // A stray line would break the conversation.
  if (output === process.stdout) console.log = console.error
  output.on('error', () => input.destroy())
  async function read(line: string) {
    if (!line.trim()) return
    let message: unknown
    try {
      message = JSON.parse(line)
    } catch {
      return write({ jsonrpc: '2.0', error: { code: NOT_JSON, message: 'That line is not JSON.' } })
    }
    // Only the revision of 2025-03-26 has several in one line.
    if (Array.isArray(message)) {
      const replies = (await Promise.all(message.map(handle))).filter((r) => r)
      if (replies.length) write(replies)
      return
    }
    const reply = await handle(message)
    if (reply) write(reply)
  }
  // Not `readline`: it also ends a line at two characters that JSON may hold as they are.
  let rest = ''
  input.setEncoding('utf8')
  input.on('data', (part: string) => {
    const lines = (rest + part).split('\n')
    rest = lines.pop()!
    for (const line of lines) void read(line)
  })
  await new Promise<void>((done) => input.once('close', done).once('end', done))
  for (const work of works.values()) work.stop()
  await drawer.close()
}

const described = ({ name, title, description, schema, reads, replaces }: Tool) => ({
  name,
  title,
  description,
  inputSchema: schema,
  annotations: { title, readOnlyHint: !!reads, destructiveHint: !!replaces, openWorldHint: false },
})

/** How long the hidden browser is kept for the next picture. Starting one takes a second or two. */
const IDLE = 60_000

/** One hidden browser for all tools, which use it one after the other: it does one thing at a time. */
function createDrawer(start: () => Promise<Hidden>) {
  let hidden: Hidden | undefined
  let idle: NodeJS.Timeout | undefined
  let line: Promise<void> = Promise.resolve()
  let closing: Promise<unknown> = Promise.resolve()
  /** Also waits for one that is closing already, or the program would end first and leave its profile behind. */
  const close = async () => {
    clearTimeout(idle)
    const old = hidden
    hidden = undefined
    if (old) closing = Promise.all([closing, old.close()])
    await closing
  }
  return {
    close,
    /** A place in the line, taken when a command first wants to draw. */
    turn(stopped: () => boolean) {
      let free: (() => void) | undefined
      let mine = false
      return {
        async take(): Promise<Hidden> {
          if (!free) {
            const before = line
            line = new Promise((done) => {
              free = done
            })
            await before
            mine = true
            clearTimeout(idle)
          }
          if (stopped()) throw new Error('Stopped.')
          if (hidden?.gone) await close()
          hidden ??= await start()
          if (stopped()) throw new Error('Stopped.')
          return hidden
        },
        /** Ends what is being drawn, and the browser with it: it cannot be told to leave off. */
        stop() {
          if (mine) void close()
        },
        end() {
          if (mine) {
            mine = false
            idle = setTimeout(() => void close(), IDLE)
            idle.unref()
          }
          free?.()
        },
      }
    },
  }
}
