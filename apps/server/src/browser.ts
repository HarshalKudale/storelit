/** Draws without a window: an installed Chromium browser, started hidden on a profile of its own that is thrown away. */
import { type ChildProcess, spawn } from 'node:child_process'
import { accessSync, constants, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { delimiter, isAbsolute, join } from 'node:path'
import type { Progress } from '@storelit/core'
import type { Agent } from './api'
import { serve } from './server'
import type { Store } from './store'

const usable = (path: string) => {
  try {
    accessSync(path, constants.X_OK)
    return true
  } catch {
    return false
  }
}
const inPath = (name: string) =>
  (process.env.PATH ?? '')
    .split(delimiter)
    .filter(isAbsolute)
    .map((dir) => join(dir, name))
    .find(usable)

/** An installed browser that can draw, or undefined. Firefox and Safari have no hidden mode that fits. */
export function findBrowser(): string | undefined {
  const own = process.env.STORELIT_BROWSER
  if (own) {
    if (usable(own)) return own
    throw new Error(`STORELIT_BROWSER is "${own}", which is not a program that can be started.`)
  }
  if (process.platform === 'darwin')
    return ['Google Chrome', 'Brave Browser', 'Microsoft Edge', 'Chromium']
      .flatMap((n) =>
        ['/Applications', join(homedir(), 'Applications')].map((d) => `${d}/${n}.app/Contents/MacOS/${n}`),
      )
      .find(usable)
  if (process.platform === 'win32')
    return [
      'Google\\Chrome\\Application\\chrome.exe',
      'BraveSoftware\\Brave-Browser\\Application\\brave.exe',
      'Microsoft\\Edge\\Application\\msedge.exe',
    ]
      .flatMap((p) =>
        [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]
          .filter((d) => d !== undefined)
          .map((d) => join(d, p)),
      )
      .find(usable)
  for (const name of [
    'google-chrome-stable',
    'google-chrome',
    'chromium',
    'chromium-browser',
    'brave',
    'brave-browser',
    'microsoft-edge-stable',
    'microsoft-edge',
  ]) {
    const found = inPath(name)
    if (found) return found
  }
  return undefined
}

const ALWAYS = [
  '--headless=new',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--disable-sync',
  '--disable-background-networking',
  '--disable-component-update',
  '--disable-breakpad',
  '--metrics-recording-only',
  '--mute-audio',
  '--force-color-profile=srgb',
  // The profile keeps no passwords. Without these, the browser asks the desktop's keyring for a key first, and while
  // that is locked, as after a restart, no page opens.
  '--password-store=basic',
  '--use-mock-keychain',
  // Nothing but our own server can be reached, whatever the browser would like to look up.
  '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1',
  '--proxy-server=direct://',
  // A page nobody looks at would otherwise be slowed down.
  '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows',
]
const CARD = [
  '--ignore-gpu-blocklist',
  '--enable-unsafe-webgpu',
  ...(process.platform === 'linux' ? ['--enable-features=Vulkan,WebGPU', '--use-angle=vulkan'] : []),
]
/** Without a graphics card the processor draws, slowly but the same. */
const SOFTWARE = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']

export interface Able {
  webgl: boolean
  trace: boolean
  h264: boolean
}
export interface Hidden {
  browser: string
  /** What it can do. `software` means that the processor draws. */
  able: Able & { software: boolean }
  ask<T>(task: object, step?: (progress: Progress) => void): Promise<T>
  /** Keeps a file for the page and gives the name to ask for it by. */
  lend(data: Uint8Array): string
  /** Whether it ended by itself, so that a new one is needed. */
  readonly gone: boolean
  /** Ends it, also in the middle of a task, which then fails. */
  close(): Promise<void>
}

const GROUPS = process.platform !== 'win32'
/** Ends a browser with all of its helpers at once. Says whether there was anything left to end. */
function endGroup(browser: ChildProcess): boolean {
  if (!browser.pid) return false
  // Windows has no groups. There the helpers end with the browser.
  if (!GROUPS) return browser.kill('SIGKILL')
  try {
    return process.kill(-browser.pid, 'SIGKILL')
  } catch {
    return false
  }
}

export async function openHidden(store: Store): Promise<Hidden> {
  const browser = findBrowser()
  if (!browser)
    throw new Error(
      'Drawing needs Chrome, Chromium, Brave or Edge, and none was found. Install one of them, or set STORELIT_BROWSER to the program.',
    )
  const files = new Map<string, Uint8Array>()
  let waiting: ((task: unknown) => void) | undefined
  let queued: object | undefined
  let current: { resolve(v: unknown): void; reject(e: Error): void; step?: (progress: Progress) => void } | undefined
  const agent: Agent = {
    next: () =>
      new Promise((resolve) => {
        waiting = resolve
        if (!queued) return
        resolve(queued)
        waiting = queued = undefined
      }),
    file: (id) => files.get(id),
    step: (progress) => current?.step?.(progress as Progress),
    done({ result, error }) {
      const task = current
      current = undefined
      if (error === undefined) task?.resolve(result)
      else task?.reject(new Error(error))
    },
  }
  let ended = false
  const ask = <T>(task: object, step?: (progress: Progress) => void) =>
    new Promise<T>((resolve, reject) => {
      if (ended) return reject(new Error('The hidden browser stopped.'))
      current = { resolve: resolve as (v: unknown) => void, reject, step }
      if (waiting) waiting(task)
      else queued = task
      waiting = undefined
    })

  const { server, port } = await serve(store, 0, agent)
  const profile = mkdtempSync(join(tmpdir(), 'storelit-'))
  // Brave changes a few pixels of what a page reads back, against tracking. Our own page needs them as they are.
  mkdirSync(join(profile, 'Default'))
  writeFileSync(
    join(profile, 'Default', 'Preferences'),
    JSON.stringify({
      profile: { content_settings: { exceptions: { fingerprintingV2: { 'http://127.0.0.1,*': { setting: 1 } } } } },
    }),
  )
  let child: ChildProcess | undefined
  /** The browser until nothing of it is left, so also while it is being ended. */
  let alive: ChildProcess | undefined
  const stop = async () => {
    const old = child
    child = undefined
    if (!old?.pid) return
    if (old.exitCode === null && old.signalCode === null)
      await new Promise<void>((done) => {
        const force = setTimeout(() => old.kill('SIGKILL'), 3000)
        old.once('exit', () => {
          clearTimeout(force)
          done()
        })
        old.kill()
      })
    // Its helpers live a moment longer, and one of them would write its cache into the profile that is taken away.
    for (let n = 0; n < 100 && endGroup(old); n++) await new Promise((done) => setTimeout(done, 10))
    alive = undefined
  }
  const clean = () => {
    // The app may end while the browser is still being ended. It would then go on, and write its profile again.
    if (alive) endGroup(alive)
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
  // Also when the command is cut short.
  process.once('exit', clean)
  const cut = (signal: NodeJS.Signals) => process.exit({ SIGINT: 130, SIGHUP: 129 }[signal as string] ?? 143)
  // The browser does not hear these itself, not even a terminal that is closed.
  const CUTS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const
  for (const signal of CUTS) process.once(signal, cut)
  const close = async () => {
    ended = true
    current?.reject(new Error('Stopped.'))
    current = undefined
    await stop()
    server.closeAllConnections()
    server.close()
    process.off('exit', clean)
    for (const signal of CUTS) process.off(signal, cut)
    clean()
  }

  const start = (flags: string[]) => {
    let said = ''
    const own = spawn(
      browser,
      [...ALWAYS, ...flags, `--user-data-dir=${profile}`, `http://127.0.0.1:${port}/hidden.html`],
      {
        stdio: ['ignore', 'ignore', 'pipe'],
        // A group of its own, so that it can be ended as a whole.
        detached: GROUPS,
      },
    )
    child = alive = own
    own.stderr.on('data', (d) => {
      said = (said + d).slice(-2000)
    })
    const gone = (why: string) => {
      if (child !== own) return
      ended = true
      current?.reject(new Error(`${why}\n${said.trim()}`.trim()))
      current = undefined
    }
    own.on('error', (e) => gone(`${browser} could not be started: ${e.message}`))
    own.on('exit', () => gone('The hidden browser stopped.'))
  }
  const able = async (flags: string[]) => {
    await stop()
    waiting = queued = undefined
    start(flags)
    const late = setTimeout(() => {
      current?.reject(new Error(`${browser} started but did not open Storelit's page within 30 seconds.`))
      current = undefined
    }, 30_000)
    try {
      return await ask<Able>({ do: 'able' })
    } finally {
      clearTimeout(late)
    }
  }
  try {
    let can = await able(CARD)
    const software = !can.webgl
    if (software) can = await able(SOFTWARE)
    let n = 0
    return {
      browser,
      able: { ...can, software },
      ask,
      lend(data) {
        files.clear()
        files.set(String(++n), data)
        return String(n)
      },
      get gone() {
        return ended
      },
      close,
    }
  } catch (e) {
    await close()
    throw e
  }
}
