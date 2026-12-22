// Serves the built spike and launches a real installed browser headless against it.
// usage: node run.mjs <out-dir> <browser-binary> <firefox|chromium>
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'

const [out, bin, kind] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
let last = {}
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x')
  if (req.method === 'POST') {
    const parts = []
    req.on('data', (d) => parts.push(d))
    req.on('end', () => {
      const body = Buffer.concat(parts)
      res.end()
      if (url.pathname === '/save') writeFileSync(join(out, url.searchParams.get('name').replace(/[^a-z.0-9]/g, '')), body)
      else {
        last = JSON.parse(body)
        if (last.done) finish()
      }
    })
    return
  }
  try {
    const file = join('dist', url.pathname === '/' ? 'index.html' : url.pathname)
    res.setHeader('content-type', { '.js': 'text/javascript', '.html': 'text/html' }[extname(file)] ?? 'application/octet-stream')
    res.end(readFileSync(file))
  } catch {
    res.statusCode = 404
    res.end()
  }
})
let child
function finish() {
  console.log(JSON.stringify(last, null, 2))
  child.kill()
  server.close()
  process.exit(0)
}
server.listen(0, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${server.address().port}/`
  const profile = mkdtempSync(join(tmpdir(), 'spike-'))
  const args = kind === 'firefox' ? ['--headless', '--no-remote', '--profile', profile, url] : ['--headless=new', ...(process.env.GLFLAGS?.split(' ') ?? []), `--user-data-dir=${profile}`, '--no-first-run', url]
  child = spawn(bin, args, { stdio: 'ignore' })
  setTimeout(() => {
    console.log('TIMEOUT')
    finish()
  }, 120000)
})
