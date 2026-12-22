/** The editor: serves it and opens it in the user's own browser. */
import { spawn } from 'node:child_process'
import { serve } from './server'
import { createStore } from './store'

export async function openApp(home: string) {
  const port = Number(process.env.ASSETKIT_PORT || 4178)
  const url = `http://127.0.0.1:${port}/`
  const openBrowser = () => {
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
  try {
    await serve(createStore(home), port)
    console.log(`assetkit is running at ${url}\nProjects are kept in ${home}\nPress Ctrl+C to stop.`)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw e
    const running = await fetch(`${url}api/ping`)
      .then((r) => r.json() as Promise<{ app?: string }>)
      .catch(() => null)
    if (running?.app !== 'assetkit') {
      console.error(`Port ${port} is used by another program. Set ASSETKIT_PORT to another number.`)
      process.exit(1)
    }
    console.log(`assetkit is already running at ${url}`)
  }
  openBrowser()
}
